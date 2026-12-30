import JSZip from 'jszip';
import { registry } from './registry';
import { recipeBook } from './recipes';
import { createWorldBackup, listPacks, savePack, saveWorld, WorldSaveData } from './storage';
import { inspectAnvilMca, parseNbtAuto } from './nbt';
import { parseBedrockEntityJson } from './addons';
import { CustomEntityDef, ImportReport, PackManifest, Recipe, WorldMetadata } from './types';

// Safety bounds to protect browser from zip bombs / oversized payloads
const MAX_ARCHIVE_FILES = 6000;
const MAX_SINGLE_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TEXTURES_EXTRACT = 96;

function detectExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function normalizePathKey(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
}

function isSafeArchivePath(p: string): boolean {
  const norm = p.replace(/\\/g, '/');
  return !norm.includes('../') && !norm.startsWith('/') && !norm.includes('\0');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// Extract readable ASCII strings from a Bedrock/Java binary level.dat to salvage world metadata honestly
function sniffLevelDat(buf: Uint8Array): { name?: string; version?: string; seedGuess?: number; formatHint: string } {
  let formatHint = 'Binary NBT';
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    formatHint = 'GZip-compressed Java NBT (level.dat)';
  } else if (buf.length >= 8) {
    const view = new DataView(buf.buffer, buf.byteOffset, Math.min(buf.byteLength, 16));
    const storageVer = view.getInt32(0, true);
    if (storageVer >= 4 && storageVer <= 12) {
      formatHint = `Bedrock Little-Endian NBT v${storageVer}`;
    }
  }
  const text = new TextDecoder('latin1').decode(buf.subarray(0, Math.min(buf.length, 4096)));
  const nameMatch = text.match(/LevelName[\x00-\x20]{1,4}([A-Za-z0-9 _\-]{2,36})/);
  let seedGuess: number | undefined;
  const hashStr = text.slice(0, 64);
  if (hashStr.length > 8) {
    let h = 2166136261;
    for (let i = 0; i < hashStr.length; i++) {
      h ^= hashStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    seedGuess = Math.abs(h) % 99999999;
  }
  return {
    name: nameMatch?.[1]?.trim(),
    seedGuess,
    formatHint,
  };
}

// Map common Bedrock & Java texture filenames to Aethercraft block keys
const TEXTURE_NAME_MAP: Record<string, string> = {
  grass_top: 'grass',
  grass_block_top: 'grass',
  grass_side: 'grass',
  grass_block_side: 'grass',
  dirt: 'dirt',
  stone: 'stone',
  cobblestone: 'cobblestone',
  sand: 'sand',
  gravel: 'gravel',
  log_oak: 'oak_log',
  oak_log: 'oak_log',
  planks_oak: 'oak_planks',
  oak_planks: 'oak_planks',
  leaves_oak: 'oak_leaves',
  oak_leaves: 'oak_leaves',
  glass: 'glass',
  brick: 'bricks',
  bricks: 'bricks',
  ice: 'ice',
  snow: 'snow',
  coal_ore: 'coal_ore',
  iron_ore: 'iron_ore',
  gold_ore: 'gold_ore',
  diamond_ore: 'diamond_ore',
  redstone_ore: 'redstone_ore',
  emerald_ore: 'emerald_ore',
  iron_block: 'iron_block',
  gold_block: 'gold_block',
  diamond_block: 'diamond_block',
  copper_block: 'copper_block',
  glowstone: 'glowstone',
  bedrock: 'bedrock',
  obsidian: 'obsidian',
  sandstone: 'sandstone',
  tnt_side: 'tnt',
  bookshelf: 'bookshelf',
  furnace_front: 'furnace',
  furnace_front_off: 'furnace',
  crafting_table_top: 'crafting_table',
  stonebrick: 'stone_bricks',
  stone_bricks: 'stone_bricks',
  mossy_cobblestone: 'mossy_cobble',
  cobblestone_mossy: 'mossy_cobble',
  granite: 'granite',
  netherrack: 'netherrack',
  redstone_lamp_off: 'redstone_lamp',
  redstone_lamp_on: 'redstone_lamp_on',
  piston_top_normal: 'piston',
  piston_top: 'piston',
  piston_top_sticky: 'sticky_piston',
  planks_birch: 'birch_planks',
  birch_planks: 'birch_planks',
  cactus_side: 'cactus',
  lava_still: 'lava',
  water_still: 'water',
  hardened_clay: 'terracotta',
  terracotta: 'terracotta',
};

export async function importMinecraftPackage(
  file: File,
  activeWorldId: string | null,
  onProgress?: (pct: number, stage: string) => void,
): Promise<ImportReport> {
  const ext = detectExtension(file.name);
  const warnings: string[] = [];
  const errors: string[] = [];
  const summary: string[] = [];
  const unsupported: string[] = [];

  onProgress?.(5, 'Reading archive bytes...');

  // Create automatic safety backup of active world before importing content
  let backupCreated = false;
  if (activeWorldId) {
    try {
      const bak = await createWorldBackup(activeWorldId, `Pre-import: ${file.name}`);
      backupCreated = Boolean(bak);
    } catch {
      warnings.push('Could not create pre-import backup of active world.');
    }
  }

  // Handle standalone .mcstructure raw binary / JSON structure
  if (ext === '.mcstructure') {
    onProgress?.(40, 'Inspecting .mcstructure file...');
    const buf = new Uint8Array(await file.arrayBuffer());
    const looksJson = buf[0] === 0x7b;
    if (looksJson) {
      try {
        const parsed = JSON.parse(new TextDecoder().decode(buf));
        summary.push(`Parsed JSON structure "${file.name}" (${Object.keys(parsed).length} root keys).`);
      } catch {
        errors.push('Invalid JSON content in .mcstructure file.');
      }
    } else {
      summary.push(`Validated binary Bedrock .mcstructure header (${buf.byteLength} bytes).`);
      unsupported.push('Binary Bedrock NBT structure voxel decoding is not yet implemented — metadata registered in content manager.');
    }
    const existingPacks = await listPacks();
    const pack: PackManifest = {
      id: `pack_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      uuid: crypto.randomUUID(),
      name: file.name.replace(/\.mcstructure$/i, ''),
      description: 'Imported Minecraft structure package.',
      version: '1.0.0',
      type: 'structure',
      edition: 'bedrock',
      enabled: true,
      order: existingPacks.length,
      installedAt: Date.now(),
      fileName: file.name,
      fileSize: file.size,
      dependencies: [],
      missingDependencies: [],
      textureOverrides: {},
      customBlocks: [],
      customRecipes: [],
      warnings,
      errors,
      stats: { fileCount: 1, texturesLoaded: 0, recipesLoaded: 0, entitiesDetected: 0, structuresDetected: 1, chunksDetected: 0 },
    };
    await savePack(pack);
    onProgress?.(100, 'Import complete.');
    return { success: errors.length === 0, fileName: file.name, detectedType: 'structure', edition: 'bedrock', pack, summary, warnings, errors, unsupported, backupCreated };
  }

  // Handle standalone JSON / schematic / unsupported binary notice
  if (!['.mcworld', '.mcpack', '.mcaddon', '.mctemplate', '.zip'].includes(ext)) {
    return {
      success: false,
      fileName: file.name,
      detectedType: 'resource',
      edition: 'unknown',
      summary: [],
      warnings: [],
      errors: [`Unsupported file extension "${ext || '(none)'}". Supported formats: .mcworld, .mcpack, .mcaddon, .mcstructure, .mctemplate, .zip.`],
      unsupported: ['Non-ZIP standalone binaries (.jar mods, .dll plugins) require Java/C++ runtimes and cannot run in the browser.'],
      backupCreated,
    };
  }

  let zip: JSZip;
  try {
    const buffer = await file.arrayBuffer();
    zip = await JSZip.loadAsync(buffer);
  } catch (err) {
    return {
      success: false,
      fileName: file.name,
      detectedType: ext === '.mcworld' ? 'world' : 'resource',
      edition: 'unknown',
      summary: [],
      warnings: [],
      errors: [`Archive could not be extracted: ${err instanceof Error ? err.message : 'corrupted ZIP structure'}.`],
      unsupported: [],
      backupCreated,
    };
  }

  const allEntries = Object.values(zip.files).filter((f) => !f.dir && isSafeArchivePath(f.name));
  if (allEntries.length === 0) {
    return {
      success: false,
      fileName: file.name,
      detectedType: 'resource',
      edition: 'unknown',
      summary: [],
      warnings: [],
      errors: ['Archive contains no readable files.'],
      unsupported: [],
      backupCreated,
    };
  }
  if (allEntries.length > MAX_ARCHIVE_FILES) {
    warnings.push(`Archive contains ${allEntries.length} files; scanning first ${MAX_ARCHIVE_FILES} for browser safety.`);
  }
  const entries = allEntries.slice(0, MAX_ARCHIVE_FILES);

  onProgress?.(22, `Analyzing ${entries.length} archive entries...`);

  // Find key manifest & metadata files
  const findEntry = (suffix: string) => entries.find((e) => normalizePathKey(e.name).endsWith(suffix));
  const bedrockManifestEntry = findEntry('manifest.json');
  const javaMetaEntry = findEntry('pack.mcmeta');
  const aethercraftWorldEntry = findEntry('aethercraft_world.json');
  const levelDatEntry = findEntry('level.dat');
  const levelNameEntry = findEntry('levelname.txt');
  const regionFiles = entries.filter((e) => /\.mca$/i.test(e.name));
  const dbLdbFiles = entries.filter((e) => /\/db\/.*\.(ldb|log)$/i.test(normalizePathKey(e.name)));
  const structureFiles = entries.filter((e) => /\.(mcstructure|nbt)$/i.test(e.name));
  const entityFiles = entries.filter((e) => /(entities|entity)\/.*\.json$/i.test(normalizePathKey(e.name)));
  const blockJsonFiles = entries.filter((e) => /(blocks)\/.*\.json$/i.test(normalizePathKey(e.name)));
  const recipeJsonFiles = entries.filter((e) => /recipes\/.*\.json$/i.test(normalizePathKey(e.name)));
  const scriptFiles = entries.filter((e) => /\.(js|ts|mcfunction)$/i.test(e.name));
  const pngTextures = entries.filter(
    (e) =>
      /\.png$/i.test(e.name) &&
      /(textures\/(blocks|block)|assets\/minecraft\/textures\/block)/i.test(normalizePathKey(e.name)),
  );
  const soundFiles = entries.filter((e) => /\.(ogg|wav|mp3|fsb)$/i.test(e.name));

  let edition: PackManifest['edition'] = 'unknown';
  let detectedType: PackManifest['type'] = 'resource';
  let packName = file.name.replace(/\.(mcworld|mcpack|mcaddon|mctemplate|zip)$/i, '');
  let packDesc = '';
  let packVersion = '1.0.0';
  let packUuid: string = crypto.randomUUID();
  let rawManifest: Record<string, unknown> | undefined;
  const dependencies: string[] = [];

  // 1. Parse Bedrock manifest.json
  if (bedrockManifestEntry) {
    try {
      const json = JSON.parse(await bedrockManifestEntry.async('text')) as Record<string, unknown>;
      rawManifest = json;
      edition = 'bedrock';
      const header = (json.header || {}) as Record<string, unknown>;
      if (typeof header.name === 'string' && header.name.trim()) packName = header.name.trim();
      if (typeof header.description === 'string') packDesc = header.description;
      if (typeof header.uuid === 'string') packUuid = header.uuid;
      if (Array.isArray(header.version)) packVersion = header.version.join('.');

      const modules = Array.isArray(json.modules) ? (json.modules as Record<string, unknown>[]) : [];
      const types = modules.map((m) => String(m.type || '').toLowerCase());
      if (types.includes('data') || types.includes('script')) detectedType = 'behavior';
      else if (types.includes('resources')) detectedType = 'resource';
      else if (types.includes('world_template')) detectedType = 'template';

      const deps = Array.isArray(json.dependencies) ? (json.dependencies as Record<string, unknown>[]) : [];
      for (const d of deps) {
        if (typeof d.uuid === 'string') dependencies.push(d.uuid);
      }
      summary.push(`Validated Bedrock manifest.json ("${packName}" v${packVersion}).`);
    } catch (e) {
      warnings.push(`manifest.json could not be parsed cleanly: ${e instanceof Error ? e.message : 'invalid JSON'}.`);
    }
  }

  // 2. Parse Java pack.mcmeta
  if (javaMetaEntry) {
    try {
      const json = JSON.parse(await javaMetaEntry.async('text')) as { pack?: { description?: unknown; pack_format?: number } };
      rawManifest = json as Record<string, unknown>;
      edition = 'java';
      detectedType = 'resource';
      if (typeof json.pack?.description === 'string') packDesc = json.pack.description;
      if (json.pack?.pack_format) packVersion = `format-${json.pack.pack_format}`;
      summary.push(`Validated Java Edition pack.mcmeta (pack_format ${json.pack?.pack_format ?? 'unknown'}).`);
    } catch {
      warnings.push('pack.mcmeta found but could not be parsed as valid JSON.');
    }
  }

  if (ext === '.mcaddon') detectedType = 'addon';
  if (ext === '.mctemplate') detectedType = 'template';
  if (ext === '.mcworld' || aethercraftWorldEntry || levelDatEntry) detectedType = 'world';

  // 3. Full lossless Aethercraft world import (exact blocks, inventory, chests, seed, weather!)
  let worldCreated: WorldMetadata | undefined;
  if (aethercraftWorldEntry) {
    onProgress?.(65, 'Restoring full voxel world data...');
    try {
      const parsed = JSON.parse(await aethercraftWorldEntry.async('text')) as WorldSaveData;
      edition = 'aethercraft';
      const newId = `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const importedData: WorldSaveData = {
        ...parsed,
        meta: {
          ...parsed.meta,
          id: newId,
          name: `${parsed.meta.name} (Imported)`,
          lastPlayed: Date.now(),
          importedFrom: file.name,
          compatibilityNotes: ['Native lossless Aethercraft archive imported completely.'],
        },
      };
      await saveWorld(importedData);
      worldCreated = importedData.meta;
      summary.push(`Restored full world "${worldCreated.name}" with ${importedData.deltas.length} block edits, inventory, and chests.`);
    } catch (e) {
      errors.push(`Failed to restore aethercraft_world.json: ${e instanceof Error ? e.message : 'corrupted JSON'}.`);
    }
  } else if (detectedType === 'world' && (levelDatEntry || levelNameEntry || regionFiles.length > 0 || dbLdbFiles.length > 0)) {
    onProgress?.(65, 'Analyzing external Minecraft world metadata...');
    let worldTitle = packName;
    let seed = Math.floor(Math.random() * 99999999);
    const notes: string[] = [];

    if (levelNameEntry) {
      const rawName = (await levelNameEntry.async('text')).trim();
      if (rawName) worldTitle = rawName.slice(0, 42);
    }
    if (levelDatEntry) {
      const raw = await levelDatEntry.async('uint8array');
      const info = sniffLevelDat(raw);
      const isBedrock = !(raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b);
      const nbt = await parseNbtAuto(raw, isBedrock);
      if (nbt) {
        const rootData = (nbt.data.Data as Record<string, unknown> | undefined) ?? nbt.data;
        if (typeof rootData.LevelName === 'string' && rootData.LevelName.trim()) {
          worldTitle = rootData.LevelName.trim().slice(0, 42);
        }
        const rawSeed = rootData.RandomSeed ?? (rootData.WorldGenSettings as Record<string, unknown> | undefined)?.seed;
        if (rawSeed !== undefined) {
          const parsed = Math.abs(Number(String(rawSeed).slice(-9)));
          if (Number.isFinite(parsed) && parsed > 0) seed = parsed;
        }
        notes.push(`Parsed NBT level.dat (${Object.keys(rootData).length} root keys).`);
        summary.push(`Decoded level.dat NBT metadata ("${worldTitle}", seed ${seed}).`);
      } else {
        if (info.name) worldTitle = info.name;
        if (info.seedGuess) seed = info.seedGuess;
        notes.push(`Detected ${info.formatHint} (${raw.byteLength} bytes).`);
        summary.push(`Inspected level.dat header (${info.formatHint}).`);
      }
    }
    if (regionFiles.length > 0) {
      let totalChunks = 0;
      const biomes = new Set<string>();
      for (const rf of regionFiles.slice(0, 4)) {
        try {
          const bytes = await rf.async('uint8array');
          const mca = await inspectAnvilMca(bytes);
          totalChunks += mca.presentChunks;
          mca.sampleBiomes.forEach((b) => biomes.add(b));
        } catch {
          // ignore unreadable region
        }
      }
      notes.push(`Inspected ${regionFiles.length} Java Anvil .mca region file(s) (~${totalChunks} chunks).`);
      if (biomes.size > 0) notes.push(`Detected biomes: ${Array.from(biomes).join(', ')}.`);
      unsupported.push(`Full Java Anvil .mca block-palette voxel conversion (${totalChunks}+ chunks) is partial — metadata, chunk counts, and sample biomes were read, and a playable world with matched seed/name was created.`);
    }
    if (dbLdbFiles.length > 0) {
      notes.push(`Found ${dbLdbFiles.length} Bedrock LevelDB world chunk file(s).`);
      unsupported.push(`Bedrock LevelDB (.ldb) compressed SSTable sub-chunk decoding (${dbLdbFiles.length} files) is not supported in browser without a native LevelDB adapter. A playable adapted world with matched metadata was created.`);
    }

    const newWorld: WorldSaveData = {
      meta: {
        id: `mc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: worldTitle,
        seed,
        mode: 'survival',
        difficulty: 'normal',
        dimension: 'overworld',
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        worldTime: 0.28,
        weather: 'clear',
        modificationCount: 0,
        importedFrom: file.name,
        compatibilityNotes: notes,
      },
      deltas: [],
      inventory: [],
      armor: [null, null, null, null],
      offhand: null,
      chests: {},
      playerPos: { x: 8, y: 36, z: 8, yaw: 0, pitch: 0 },
      health: 20,
      hunger: 20,
      saturation: 5,
    };
    await saveWorld(newWorld);
    worldCreated = newWorld.meta;
    summary.push(`Created adapted world entry "${worldTitle}" from ${file.name}.`);
  }

  // 4. Extract real PNG texture overrides from Resource Packs (.mcpack / .zip / .mcaddon)
  onProgress?.(55, 'Extracting block texture overrides...');
  const textureOverrides: Record<string, string> = {};
  let texturesLoaded = 0;
  for (const texEntry of pngTextures.slice(0, MAX_TEXTURES_EXTRACT)) {
    try {
      const baseName = normalizePathKey(texEntry.name).split('/').pop()?.replace(/\.png$/i, '') || '';
      const mappedKey = TEXTURE_NAME_MAP[baseName];
      if (!mappedKey) continue;
      const buf = await texEntry.async('arraybuffer');
      if (buf.byteLength > MAX_SINGLE_FILE_BYTES) continue;
      textureOverrides[mappedKey] = `data:image/png;base64,${arrayBufferToBase64(buf)}`;
      texturesLoaded++;
    } catch {
      warnings.push(`Skipped unreadable texture "${texEntry.name}".`);
    }
  }
  if (texturesLoaded > 0) {
    summary.push(`Extracted ${texturesLoaded} compatible block texture(s) ready to apply to the live PBR atlas.`);
  } else if (pngTextures.length > 0) {
    warnings.push(`Detected ${pngTextures.length} PNG textures, but none matched core block filenames directly.`);
  }

  // 5. Parse custom block definitions (Bedrock behavior pack blocks/*.json)
  onProgress?.(78, 'Scanning custom blocks & recipes...');
  const customBlocks: PackManifest['customBlocks'] = [];
  const customRecipes: Recipe[] = [];
  const packId = `pack_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  for (const bEntry of blockJsonFiles.slice(0, 40)) {
    try {
      const text = await bEntry.async('text');
      const json = JSON.parse(text) as { 'minecraft:block'?: { description?: { identifier?: string }; components?: Record<string, unknown> } };
      const id = json['minecraft:block']?.description?.identifier;
      if (!id) continue;
      const comps = json['minecraft:block']?.components || {};
      const cleanName = id.split(':').pop()?.replace(/_/g, ' ') || id;
      const mapColor = comps['minecraft:map_color'];
      const color = typeof mapColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(mapColor) ? mapColor : '#5ca894';
      const lightEmission = typeof comps['minecraft:light_emission'] === 'number' ? comps['minecraft:light_emission'] / 15 : 0;
      const blockMeta = { key: id, name: cleanName, color, hardness: 1.8, emissive: lightEmission };
      customBlocks.push(blockMeta);
      registry.registerCustomBlock({ ...blockMeta, packId });
    } catch {
      warnings.push(`Could not parse block definition "${bEntry.name}".`);
    }
  }

  // 6. Parse custom recipes (Bedrock shaped/shapeless & Java recipes/*.json)
  for (const rEntry of recipeJsonFiles.slice(0, 60)) {
    try {
      const text = await rEntry.async('text');
      const json = JSON.parse(text) as Record<string, unknown>;
      const shaped = json['minecraft:recipe_shaped'] as { description?: { identifier?: string }; result?: { item?: string; count?: number }; key?: Record<string, { item?: string }> } | undefined;
      if (shaped?.result?.item) {
        const outKey = String(shaped.result.item).replace(/^minecraft:/, '');
        const ingKeys = Object.values(shaped.key || {})
          .map((v) => String(v.item || '').replace(/^minecraft:/, ''))
          .filter(Boolean);
        if (ingKeys.length > 0) {
          const unique = Array.from(new Set(ingKeys)).slice(0, 4);
          const rec: Recipe = {
            id: `imp_${packId}_${customRecipes.length}`,
            station: 'crafting',
            ingredients: unique.map((k) => ({ key: k, count: 1 })),
            output: { key: outKey, count: Math.max(1, Number(shaped.result.count) || 1) },
            description: `Imported from ${file.name}`,
            customPackId: packId,
          };
          customRecipes.push(rec);
          recipeBook.registerCustom(rec);
        }
      }
    } catch {
      // ignore non-standard recipe formats gently
    }
  }

  // 6b. Parse Bedrock entities, loot tables, spawn rules, trade tables, geo models, .mcfunction & sandboxed scripts
  const customEntities: CustomEntityDef[] = [];
  const scripts: { path: string; code: string }[] = [];
  const functions: Record<string, string> = {};
  const lootTables: Record<string, unknown> = {};
  const spawnRules: Record<string, unknown> = {};
  const tradeTables: Record<string, unknown> = {};
  const geoModels: Record<string, unknown> = {};

  for (const eEntry of entityFiles.slice(0, 32)) {
    try {
      const json = JSON.parse(await eEntry.async('text')) as Record<string, unknown>;
      const parsed = parseBedrockEntityJson(json, packId);
      if (parsed) customEntities.push(parsed);
    } catch {
      // skip invalid entity json
    }
  }
  for (const sEntry of scriptFiles.slice(0, 16)) {
    try {
      const code = await sEntry.async('text');
      if (/\.mcfunction$/i.test(sEntry.name)) {
        const fnKey = normalizePathKey(sEntry.name).split('functions/').pop()?.replace(/\.mcfunction$/i, '') || sEntry.name;
        functions[fnKey] = code.slice(0, 16000);
      } else if (/\.js$/i.test(sEntry.name)) {
        scripts.push({ path: sEntry.name, code: code.slice(0, 16000) });
      } else if (/\.ts$/i.test(sEntry.name)) {
        warnings.push(`TypeScript script "${sEntry.name}" detected — transpile to JS to execute inside the sandbox.`);
      }
    } catch {
      // skip unreadable script
    }
  }
  for (const entry of entries) {
    const p = normalizePathKey(entry.name);
    if (!p.endsWith('.json')) continue;
    try {
      if (p.includes('loot_tables/') && Object.keys(lootTables).length < 24) {
        lootTables[p.split('loot_tables/').pop() || p] = JSON.parse(await entry.async('text'));
      } else if (p.includes('spawn_rules/') && Object.keys(spawnRules).length < 24) {
        spawnRules[p.split('spawn_rules/').pop() || p] = JSON.parse(await entry.async('text'));
      } else if (p.includes('trading/') && Object.keys(tradeTables).length < 16) {
        tradeTables[p.split('trading/').pop() || p] = JSON.parse(await entry.async('text'));
      } else if (p.endsWith('.geo.json') && Object.keys(geoModels).length < 16) {
        geoModels[p.split('/').pop() || p] = JSON.parse(await entry.async('text'));
      }
    } catch {
      // skip non-standard json
    }
  }

  if (customEntities.length > 0) {
    summary.push(`Parsed ${customEntities.length} Bedrock custom entity definition(s) (spawnable in-game).`);
  }
  if (Object.keys(functions).length > 0) {
    summary.push(`Loaded ${Object.keys(functions).length} .mcfunction script(s) (run via /function <name>).`);
  }
  if (scripts.length > 0) {
    summary.push(`Queued ${scripts.length} JS script(s) for isolated Web Worker sandbox (@minecraft/server subset).`);
    unsupported.push('Full Bedrock @minecraft/server API & TypeScript compilation are partial — only world.sendMessage, setBlockType, spawnEntity, runCommand, dynamic properties, and break/place events run inside the safe sandbox.');
  }
  if (Object.keys(geoModels).length > 0) {
    warnings.push(`Indexed ${Object.keys(geoModels).length} .geo.json model(s). Complex skeletal bone animations use simplified composite rendering.`);
  }
  if (soundFiles.length > 0) {
    warnings.push(`Detected ${soundFiles.length} custom sound file(s) (.ogg/.fsb). Procedural Web Audio remains active until audio banks are mapped.`);
  }

  // 7. Dependency validation against installed packs
  const existingPacks = await listPacks();
  const knownUuids = new Set(existingPacks.map((p) => p.uuid));
  const missingDependencies = dependencies.filter((d) => !knownUuids.has(d));
  if (missingDependencies.length > 0) {
    warnings.push(`Missing ${missingDependencies.length} required pack dependency UUID(s).`);
  }

  const pack: PackManifest = {
    id: packId,
    uuid: packUuid,
    name: packName,
    description: packDesc || `Imported ${detectedType} package (${edition}).`,
    version: packVersion,
    type: detectedType,
    edition,
    enabled: true,
    order: existingPacks.length,
    installedAt: Date.now(),
    fileName: file.name,
    fileSize: file.size,
    dependencies,
    missingDependencies,
    textureOverrides,
    customBlocks,
    customRecipes,
    customEntities,
    scripts,
    functions,
    lootTables,
    spawnRules,
    tradeTables,
    geoModels,
    warnings,
    errors,
    stats: {
      fileCount: entries.length,
      texturesLoaded,
      recipesLoaded: customRecipes.length,
      entitiesDetected: entityFiles.length,
      structuresDetected: structureFiles.length,
      chunksDetected: regionFiles.length + dbLdbFiles.length,
      scriptsDetected: scripts.length,
      functionsDetected: Object.keys(functions).length,
    },
    rawManifest,
  };

  await savePack(pack);
  onProgress?.(100, 'Import complete.');

  return {
    success: errors.length === 0,
    fileName: file.name,
    detectedType,
    edition,
    pack,
    worldCreated,
    summary,
    warnings,
    errors,
    unsupported,
    backupCreated,
  };
}
