import JSZip from 'jszip';
import { JavaModInspection, ProtocolAdapterSpec, SeedVersionProfile } from './types';

// Version-aware protocol adapters (never assume every Minecraft version shares identical packets)
export const PROTOCOL_ADAPTERS: ProtocolAdapterSpec[] = [
  { id: 'java-769', edition: 'java', protocolVersion: 769, versionRange: '1.21.4', transport: 'TCP', hasConfigurationPhase: true, compressionSupported: true, chatSigning: true, status: 'live_probe_and_bridge', notes: 'Full SLP ping + SRV + zlib compression + Config/Play phase.' },
  { id: 'java-768', edition: 'java', protocolVersion: 768, versionRange: '1.21.2 – 1.21.3', transport: 'TCP', hasConfigurationPhase: true, compressionSupported: true, chatSigning: true, status: 'live_probe_and_bridge', notes: 'Configuration phase & modern keep-alive mapping.' },
  { id: 'java-767', edition: 'java', protocolVersion: 767, versionRange: '1.21 – 1.21.1', transport: 'TCP', hasConfigurationPhase: true, compressionSupported: true, chatSigning: true, status: 'live_probe_and_bridge', notes: 'Primary Java 1.21 baseline adapter.' },
  { id: 'java-766', edition: 'java', protocolVersion: 766, versionRange: '1.20.5 – 1.20.6', transport: 'TCP', hasConfigurationPhase: true, compressionSupported: true, chatSigning: true, status: 'live_probe_and_bridge', notes: 'Component-item era Java adapter.' },
  { id: 'java-765', edition: 'java', protocolVersion: 765, versionRange: '1.20.3 – 1.20.4', transport: 'TCP', hasConfigurationPhase: true, compressionSupported: true, chatSigning: true, status: 'live_probe_and_bridge', notes: 'Supports UUID resource-pack push.' },
  { id: 'java-764', edition: 'java', protocolVersion: 764, versionRange: '1.20.2', transport: 'TCP', hasConfigurationPhase: true, compressionSupported: true, chatSigning: true, status: 'live_probe_and_bridge', notes: 'First Java release with Configuration phase.' },
  { id: 'java-763', edition: 'java', protocolVersion: 763, versionRange: '1.20 – 1.20.1', transport: 'TCP', hasConfigurationPhase: false, compressionSupported: true, chatSigning: true, status: 'live_probe_and_bridge', notes: 'Direct Login → Play transition.' },
  { id: 'java-754', edition: 'java', protocolVersion: 754, versionRange: '1.16.4 – 1.16.5', transport: 'TCP', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_and_bridge', notes: 'Legacy non-signed chat era.' },
  { id: 'java-340', edition: 'java', protocolVersion: 340, versionRange: '1.12.2', transport: 'TCP', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_and_bridge', notes: 'Classic pre-flattening ID adapter.' },
  { id: 'java-47', edition: 'java', protocolVersion: 47, versionRange: '1.8.9', transport: 'TCP', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_and_bridge', notes: 'Classic PvP / minigame status & login probe.' },
  { id: 'bedrock-766', edition: 'bedrock', protocolVersion: 766, versionRange: '1.21.50', transport: 'UDP / RakNet', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_only', notes: 'Live RakNet UDP ping + MTU Open Connection Request 1 probe. Full encrypted gameplay requires Xbox Live auth.' },
  { id: 'bedrock-748', edition: 'bedrock', protocolVersion: 748, versionRange: '1.21.40', transport: 'UDP / RakNet', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_only', notes: 'RakNet v11 UDP probe verified.' },
  { id: 'bedrock-712', edition: 'bedrock', protocolVersion: 712, versionRange: '1.21.20', transport: 'UDP / RakNet', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_only', notes: 'RakNet v11 UDP probe verified.' },
  { id: 'bedrock-686', edition: 'bedrock', protocolVersion: 686, versionRange: '1.21.0', transport: 'UDP / RakNet', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_only', notes: 'Bedrock 1.21 baseline RakNet adapter.' },
  { id: 'bedrock-671', edition: 'bedrock', protocolVersion: 671, versionRange: '1.20.80', transport: 'UDP / RakNet', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_only', notes: 'Bedrock 1.20.80 RakNet adapter.' },
  { id: 'bedrock-589', edition: 'bedrock', protocolVersion: 589, versionRange: '1.20.0', transport: 'UDP / RakNet', hasConfigurationPhase: false, compressionSupported: true, chatSigning: false, status: 'live_probe_only', notes: 'Bedrock 1.20 baseline adapter.' },
];

export function findAdapter(edition: 'java' | 'bedrock', protocolVersion: number | null): ProtocolAdapterSpec | undefined {
  if (protocolVersion === null) return undefined;
  return PROTOCOL_ADAPTERS.find((a) => a.edition === edition && a.protocolVersion === protocolVersion);
}

// Version-aware seed compatibility profiles (honest parity rules across versions/editions)
export const SEED_VERSION_PROFILES: SeedVersionProfile[] = [
  {
    id: 'java-1.21',
    edition: 'java',
    label: 'Java 1.18 – 1.21 (Multi-Noise)',
    seaLevel: 26,
    terrainHeightScale: 1.0,
    biomeSpread: 1.0,
    caveDensity: 1.0,
    parityNote: 'Modern Java heightmap & multi-noise biome spacing approximated in Aethercraft chunk height; exact vanilla Java structure/cave RNG differs.',
  },
  {
    id: 'java-1.16',
    edition: 'java',
    label: 'Java 1.13 – 1.17 (Legacy Overworld)',
    seaLevel: 26,
    terrainHeightScale: 0.78,
    biomeSpread: 1.25,
    caveDensity: 0.72,
    parityNote: 'Flatter peaks and wider biome bands matching pre-Caves-&-Cliffs Java era. Use .mcworld/.zip import for exact pre-generated terrain.',
  },
  {
    id: 'bedrock-1.21',
    edition: 'bedrock',
    label: 'Bedrock 1.18 – 1.21 (Seed Parity)',
    seaLevel: 26,
    terrainHeightScale: 0.96,
    biomeSpread: 0.92,
    caveDensity: 0.95,
    parityNote: 'Matches Bedrock-style seed hashing and biome parity profile; exact Bedrock structure placement requires importing the real world file.',
  },
];

// Honest Java Mod Ecosystem Compatibility Inspector (Forge / Fabric / NeoForge / Datapack)
export async function inspectJavaModArchive(file: File): Promise<JavaModInspection> {
  if (file.size > 40 * 1024 * 1024) {
    throw new Error('Archive exceeds 40 MB browser inspection limit.');
  }
  const zip = await JSZip.loadAsync(file);
  const paths = Object.keys(zip.files).filter((p) => !zip.files[p].dir && !p.includes('..'));
  const assetsCount = paths.filter((p) => p.startsWith('assets/') && /\.(png|json|ogg)$/i.test(p)).length;

  const base: JavaModInspection = {
    fileName: file.name,
    loader: 'unknown',
    modId: 'unknown',
    name: file.name.replace(/\.(jar|zip)$/i, ''),
    version: 'unknown',
    mcVersion: 'unknown',
    dependencies: [],
    runnableInBrowser: false,
    extractedAssets: assetsCount,
    report: [],
  };

  if (zip.files['fabric.mod.json']) {
    try {
      const json = JSON.parse(await zip.files['fabric.mod.json'].async('text')) as Record<string, unknown>;
      base.loader = 'fabric';
      base.modId = String(json.id ?? 'fabric_mod');
      base.name = String(json.name ?? base.modId);
      base.version = String(json.version ?? '1.0.0');
      const deps = json.depends && typeof json.depends === 'object' ? Object.keys(json.depends as Record<string, unknown>) : [];
      base.mcVersion = String((json.depends as Record<string, unknown> | undefined)?.minecraft ?? 'unknown');
      base.dependencies = deps;
      base.report.push('Detected Fabric mod descriptor (fabric.mod.json).');
      base.report.push('Compiled JVM bytecode (.class files) cannot execute natively inside a browser sandbox.');
      if (assetsCount > 0) base.report.push(`Found ${assetsCount} extractable texture/model/audio asset(s) under assets/ that can be repackaged as a Resource Pack.`);
      return base;
    } catch {
      base.report.push('Found fabric.mod.json but failed to parse JSON.');
    }
  }

  if (zip.files['META-INF/neoforge.mods.toml']) {
    const txt = await zip.files['META-INF/neoforge.mods.toml'].async('text');
    base.loader = 'neoforge';
    base.modId = txt.match(/modId\s*=\s*"([^"]+)"/)?.[1] ?? 'neoforge_mod';
    base.name = txt.match(/displayName\s*=\s*"([^"]+)"/)?.[1] ?? base.modId;
    base.version = txt.match(/version\s*=\s*"([^"]+)"/)?.[1] ?? '1.0.0';
    base.report.push('Detected NeoForge mod descriptor (META-INF/neoforge.mods.toml).');
    base.report.push('NeoForge mods require a Java 21+ JVM runtime and NeoForge APIs — reported honestly as not directly runnable in WebAssembly/JS.');
    if (assetsCount > 0) base.report.push(`Found ${assetsCount} texture/JSON/audio asset(s) under assets/.`);
    return base;
  }

  if (zip.files['META-INF/mods.toml']) {
    const txt = await zip.files['META-INF/mods.toml'].async('text');
    base.loader = 'forge';
    base.modId = txt.match(/modId\s*=\s*"([^"]+)"/)?.[1] ?? 'forge_mod';
    base.name = txt.match(/displayName\s*=\s*"([^"]+)"/)?.[1] ?? base.modId;
    base.version = txt.match(/version\s*=\s*"([^"]+)"/)?.[1] ?? '1.0.0';
    base.report.push('Detected Minecraft Forge mod descriptor (META-INF/mods.toml).');
    base.report.push('Forge mods require a JVM runtime and Forge hooks — not directly runnable in browser without a server/runtime adapter.');
    if (assetsCount > 0) base.report.push(`Found ${assetsCount} texture/JSON/audio asset(s) under assets/.`);
    return base;
  }

  if (zip.files['pack.mcmeta']) {
    base.loader = 'datapack';
    base.report.push('Detected Java Resource Pack / Datapack (pack.mcmeta). Use the Add-ons Importer to load textures directly into the PBR atlas!');
    base.runnableInBrowser = assetsCount > 0;
    return base;
  }

  base.report.push('No fabric.mod.json, mods.toml, neoforge.mods.toml, or pack.mcmeta descriptor found.');
  return base;
}
