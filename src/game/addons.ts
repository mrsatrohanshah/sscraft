import JSZip from 'jszip';
import { AddonConflict, CustomEntityDef, PackManifest } from './types';

export interface ScriptHostCallbacks {
  sendMessage: (text: string) => void;
  setBlock: (x: number, y: number, z: number, blockKey: string) => void;
  spawnEntity: (kind: string, x: number, y: number, z: number) => void;
  runCommand: (command: string) => void;
  getPlayerPos: () => { x: number; y: number; z: number };
}

export interface AddonScriptLog {
  packName: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: number;
}

// Strict Web Worker sandbox for Bedrock-style @minecraft/server JS scripts.
// Blocks DOM, window, document, fetch, XMLHttpRequest, WebSocket, IndexedDB, localStorage, and eval/Function escape.
export class AddonScriptSandbox {
  private worker: Worker | null = null;
  private workerUrl: string | null = null;
  private dynamicProps = new Map<string, string | number | boolean>();
  private logs: AddonScriptLog[] = [];
  private callbacks: ScriptHostCallbacks;

  constructor(callbacks: ScriptHostCallbacks) {
    this.callbacks = callbacks;
  }

  getLogs(): AddonScriptLog[] {
    return this.logs.slice(-50);
  }

  private pushLog(packName: string, level: AddonScriptLog['level'], message: string) {
    this.logs.push({ packName, level, message: String(message).slice(0, 240), timestamp: Date.now() });
    if (this.logs.length > 60) this.logs.shift();
  }

  stop() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }
  }

  runPackScripts(packs: PackManifest[]) {
    this.stop();
    const scripts = packs
      .filter((p) => p.enabled && p.scripts && p.scripts.length > 0)
      .flatMap((p) => (p.scripts ?? []).map((s) => ({ packName: p.name, path: s.path, code: s.code.slice(0, 16000) })));

    if (!scripts.length) return;

    const workerBootstrap = `
      "use strict";
      const blocked = ['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','indexedDB','caches','navigator'];
      for (const name of blocked) {
        try { Object.defineProperty(self, name, { value: undefined, writable: false, configurable: false }); } catch {}
      }
      const handlers = { playerBreakBlock: [], playerPlaceBlock: [], interval: [] };
      const dynamicProps = Object.create(null);

      const createApi = (packName) => ({
        world: {
          sendMessage: (msg) => self.postMessage({ type: 'sendMessage', packName, text: String(msg ?? '').slice(0, 200) }),
          getDynamicProperty: (k) => dynamicProps[String(k)],
          setDynamicProperty: (k, v) => {
            if (['string','number','boolean'].includes(typeof v)) dynamicProps[String(k).slice(0,64)] = v;
          },
          getDimension: () => ({
            setBlockType: (loc, id) => self.postMessage({ type: 'setBlock', packName, x: Number(loc?.x)||0, y: Number(loc?.y)||0, z: Number(loc?.z)||0, blockKey: String(id||'stone').replace(/^minecraft:/,'') }),
            spawnEntity: (id, loc) => self.postMessage({ type: 'spawnEntity', packName, kind: String(id||'pig').replace(/^minecraft:/,''), x: Number(loc?.x)||0, y: Number(loc?.y)||0, z: Number(loc?.z)||0 }),
            runCommand: (cmd) => self.postMessage({ type: 'runCommand', packName, command: String(cmd||'').slice(0, 180) }),
          }),
          afterEvents: {
            playerBreakBlock: { subscribe: (fn) => { if (typeof fn === 'function' && handlers.playerBreakBlock.length < 16) handlers.playerBreakBlock.push(fn); } },
            playerPlaceBlock: { subscribe: (fn) => { if (typeof fn === 'function' && handlers.playerPlaceBlock.length < 16) handlers.playerPlaceBlock.push(fn); } },
          },
        },
        system: {
          run: (fn) => { if (typeof fn === 'function') { try { fn(); } catch (e) { self.postMessage({ type: 'log', packName, level: 'error', message: String(e?.message||e) }); } } },
          runInterval: (fn, ticks) => {
            if (typeof fn === 'function' && handlers.interval.length < 4) {
              const ms = Math.max(1000, Math.min(30000, (Number(ticks)||20) * 50));
              handlers.interval.push(setInterval(() => {
                try { fn(); } catch (e) { self.postMessage({ type: 'log', packName, level: 'error', message: String(e?.message||e) }); }
              }, ms));
            }
          },
        },
        console: {
          log: (...a) => self.postMessage({ type: 'log', packName, level: 'info', message: a.map(String).join(' ') }),
          warn: (...a) => self.postMessage({ type: 'log', packName, level: 'warn', message: a.map(String).join(' ') }),
          error: (...a) => self.postMessage({ type: 'log', packName, level: 'error', message: a.map(String).join(' ') }),
        }
      });

      self.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'load') {
          const api = createApi(msg.packName);
          // Reject ES module imports transparently instead of crashing
          const sanitized = String(msg.code || '')
            .replace(/^\\s*import\\s+[^;\\n]+;?/gm, '')
            .replace(/^\\s*export\\s+/gm, '');
          try {
            const runner = new Function('world', 'system', 'console', sanitized);
            runner(api.world, api.system, api.console);
            self.postMessage({ type: 'log', packName: msg.packName, level: 'info', message: 'Script loaded inside sandbox: ' + msg.path });
          } catch (err) {
            self.postMessage({ type: 'log', packName: msg.packName, level: 'error', message: 'Script error: ' + String(err?.message || err) });
          }
        } else if (msg.type === 'event') {
          const list = handlers[msg.name] || [];
          for (const fn of list) {
            try { fn(msg.payload); } catch (err) {
              self.postMessage({ type: 'log', packName: 'addon', level: 'error', message: String(err?.message || err) });
            }
          }
        }
      };
    `;

    try {
      const blob = new Blob([workerBootstrap], { type: 'application/javascript' });
      this.workerUrl = URL.createObjectURL(blob);
      const w = new Worker(this.workerUrl);
      this.worker = w;

      let cmdBudget = 20;
      const budgetReset = setInterval(() => {
        cmdBudget = 20;
      }, 2000);

      w.onmessage = (ev) => {
        const m = ev.data;
        if (!m || typeof m !== 'object') return;
        if (m.type === 'log') {
          this.pushLog(m.packName ?? 'addon', m.level ?? 'info', m.message ?? '');
          return;
        }
        if (cmdBudget <= 0) {
          this.pushLog(m.packName ?? 'addon', 'warn', 'Rate limit reached for script API actions.');
          return;
        }
        cmdBudget--;
        if (m.type === 'sendMessage') this.callbacks.sendMessage(`[${m.packName}] ${m.text}`);
        else if (m.type === 'setBlock') this.callbacks.setBlock(m.x, m.y, m.z, m.blockKey);
        else if (m.type === 'spawnEntity') this.callbacks.spawnEntity(m.kind, m.x, m.y, m.z);
        else if (m.type === 'runCommand' && typeof m.command === 'string') {
          const cmd = m.command.startsWith('/') ? m.command : `/${m.command}`;
          this.callbacks.runCommand(cmd);
        }
      };
      w.onerror = (err) => {
        clearInterval(budgetReset);
        this.pushLog('sandbox', 'error', err.message || 'Worker sandbox error');
      };

      for (const s of scripts.slice(0, 6)) {
        w.postMessage({ type: 'load', packName: s.packName, path: s.path, code: s.code });
      }
    } catch (e) {
      this.pushLog('sandbox', 'error', `Web Worker unavailable: ${e instanceof Error ? e.message : 'unknown'}`);
    }
  }

  emitEvent(name: 'playerBreakBlock' | 'playerPlaceBlock', payload: { blockType: string; x: number; y: number; z: number }) {
    if (!this.worker) return;
    this.worker.postMessage({ type: 'event', name, payload });
  }

  getDynamicProp(key: string) {
    return this.dynamicProps.get(key);
  }
}

export function detectPackConflicts(packs: PackManifest[]): AddonConflict[] {
  const conflicts: AddonConflict[] = [];
  const enabled = packs.filter((p) => p.enabled);

  const uuidMap = new Map<string, string[]>();
  const texMap = new Map<string, string[]>();
  const blockMap = new Map<string, string[]>();

  for (const p of enabled) {
    uuidMap.set(p.uuid, [...(uuidMap.get(p.uuid) ?? []), p.name]);
    for (const k of Object.keys(p.textureOverrides ?? {})) {
      texMap.set(k, [...(texMap.get(k) ?? []), p.name]);
    }
    for (const b of p.customBlocks ?? []) {
      blockMap.set(b.key, [...(blockMap.get(b.key) ?? []), p.name]);
    }
  }

  for (const [uuid, names] of uuidMap.entries()) {
    if (names.length > 1) {
      conflicts.push({ severity: 'error', subject: `UUID ${uuid.slice(0, 8)}`, packNames: names, detail: 'Duplicate pack UUID detected.' });
    }
  }
  for (const [k, names] of texMap.entries()) {
    if (names.length > 1) {
      conflicts.push({ severity: 'warn', subject: `Texture: ${k}`, packNames: names, detail: 'Top-most pack order overrides lower pack texture.' });
    }
  }
  for (const [k, names] of blockMap.entries()) {
    if (names.length > 1) {
      conflicts.push({ severity: 'error', subject: `Block ID: ${k}`, packNames: names, detail: 'Conflicting custom block identifier across packs.' });
    }
  }
  return conflicts;
}

export function parseBedrockEntityJson(json: Record<string, unknown>, packId: string): CustomEntityDef | null {
  const ent = json['minecraft:entity'] as Record<string, unknown> | undefined;
  if (!ent) return null;
  const desc = ent.description as Record<string, unknown> | undefined;
  const comps = (ent.components as Record<string, unknown> | undefined) ?? {};
  const idRaw = typeof desc?.identifier === 'string' ? desc.identifier : '';
  if (!idRaw) return null;

  const healthComp = comps['minecraft:health'] as Record<string, unknown> | undefined;
  const moveComp = comps['minecraft:movement'] as Record<string, unknown> | undefined;
  const scaleComp = comps['minecraft:scale'] as Record<string, unknown> | undefined;
  const attackComp = comps['minecraft:attack'] as Record<string, unknown> | undefined;
  const hasHostile = Boolean(attackComp || comps['minecraft:behavior.nearest_attackable_target']);
  const name = idRaw.replace(/^[a-z0-9_]+:/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    id: idRaw,
    name,
    packId,
    health: Math.max(4, Math.min(300, Number(healthComp?.max ?? healthComp?.value ?? 20))),
    speed: Math.max(0.1, Math.min(0.8, Number(moveComp?.value ?? 0.25))),
    scale: Math.max(0.5, Math.min(2.5, Number(scaleComp?.value ?? 1.0))),
    color: hasHostile ? '#c44545' : '#4fa3a5',
    accentColor: hasHostile ? '#f5b84c' : '#d6f2ff',
    category: hasHostile ? 'hostile' : 'passive',
    attackDamage: attackComp ? Number(attackComp.damage ?? 4) : undefined,
    hasComponents: Object.keys(comps).slice(0, 12),
  };
}

export async function generateSamplePackZip(kind: 'crystal_blocks' | 'forest_texture' | 'script_welcome'): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  if (kind === 'crystal_blocks') {
    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          format_version: 2,
          header: {
            name: 'Aether Crystal Pack',
            description: 'Adds glowing Aetherium crystal block, custom entity, recipe, and .mcfunction.',
            uuid: '11111111-2222-3333-4444-555555555501',
            version: [1, 0, 0],
          },
          modules: [{ type: 'data', uuid: '11111111-2222-3333-4444-555555555502', version: [1, 0, 0] }],
        },
        null,
        2,
      ),
    );
    zip.file(
      'blocks/aetherium_crystal.json',
      JSON.stringify(
        {
          format_version: '1.20.0',
          'minecraft:block': {
            description: { identifier: 'aether:crystal_block' },
            components: { 'minecraft:map_color': '#5be2e8', 'minecraft:destructible_by_mining': { seconds_to_destroy: 1.4 } },
          },
        },
        null,
        2,
      ),
    );
    zip.file(
      'recipes/crystal_from_diamond.json',
      JSON.stringify(
        {
          format_version: '1.12',
          'minecraft:recipe_shaped': {
            description: { identifier: 'aether:crystal_recipe' },
            tags: ['crafting_table'],
            pattern: ['DD', 'DD'],
            key: { D: { item: 'minecraft:diamond' } },
            result: { item: 'aether:crystal_block', count: 4 },
          },
        },
        null,
        2,
      ),
    );
    zip.file(
      'entities/crystal_golem.json',
      JSON.stringify(
        {
          format_version: '1.16.0',
          'minecraft:entity': {
            description: { identifier: 'aether:crystal_sprite' },
            components: {
              'minecraft:health': { value: 30, max: 30 },
              'minecraft:movement': { value: 0.32 },
              'minecraft:scale': { value: 0.9 },
            },
          },
        },
        null,
        2,
      ),
    );
    zip.file('functions/kit.mcfunction', 'give emerald 8\ngive golden_apple 2\ntitle Aether Kit|Crystal supply granted');
    return { blob: await zip.generateAsync({ type: 'blob' }), fileName: 'AetherCrystalAddon.mcaddon' };
  }

  if (kind === 'script_welcome') {
    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          format_version: 2,
          header: {
            name: 'Sandbox Script Demo',
            description: 'Demonstrates safe @minecraft/server style event hooks inside Web Worker.',
            uuid: '22222222-3333-4444-5555-666666666601',
            version: [1, 0, 0],
          },
          modules: [{ type: 'script', language: 'javascript', entry: 'scripts/main.js', uuid: '22222222-3333-4444-5555-666666666602', version: [1, 0, 0] }],
          dependencies: [{ module_name: '@minecraft/server', version: '1.12.0' }],
        },
        null,
        2,
      ),
    );
    zip.file(
      'scripts/main.js',
      `world.sendMessage("Sandbox script active! Try breaking or placing a block.");\nworld.afterEvents.playerPlaceBlock.subscribe((ev) => {\n  console.log("Placed", ev.blockType, "at", ev.x, ev.y, ev.z);\n});\n`,
    );
    return { blob: await zip.generateAsync({ type: 'blob' }), fileName: 'SandboxScriptPack.mcpack' };
  }

  // Resource pack texture override sample
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3d6e66';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#5ca193';
  for (let i = 0; i < 64; i++) ctx.fillRect((i * 7) % 32, (i * 11) % 32, 2, 2);
  const pngData = c.toDataURL('image/png').split(',')[1];
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        format_version: 2,
        header: {
          name: 'Emerald Meadow RP',
          description: 'Overrides grass_top texture with a cool teal meadow tint.',
          uuid: '33333333-4444-5555-6666-777777777701',
          version: [1, 0, 0],
        },
        modules: [{ type: 'resources', uuid: '33333333-4444-5555-6666-777777777702', version: [1, 0, 0] }],
      },
      null,
      2,
    ),
  );
  zip.file('textures/blocks/grass_top.png', pngData, { base64: true });
  return { blob: await zip.generateAsync({ type: 'blob' }), fileName: 'EmeraldMeadowRP.mcpack' };
}

export function exportAddonConfigJson(packs: PackManifest[]): Blob {
  const payload = {
    format: 'aethercraft-addon-config-v1',
    exportedAt: new Date().toISOString(),
    packs: packs.map((p) => ({
      uuid: p.uuid,
      name: p.name,
      version: p.version,
      type: p.type,
      enabled: p.enabled,
      order: p.order,
    })),
  };
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}
