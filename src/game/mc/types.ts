export type ServerEdition = 'java' | 'bedrock' | 'aethercraft';

export interface SavedServer {
  id: string;
  name: string;
  host: string;
  port: number;
  edition: 'java' | 'bedrock';
  favorite: boolean;
  lastJoinedAt?: number;
  addedAt: number;
  preferredUsername?: string;
  notes?: string;
  gameModeTag?: string;
}

export interface ServerPingResult {
  online: boolean;
  edition: 'java' | 'bedrock';
  host: string;
  resolvedIp: string;
  port: number;
  srvUsed: boolean;
  latencyMs: number;
  versionName: string;
  protocolVersion: number | null;
  playersOnline: number | null;
  playersMax: number | null;
  playerSample: { name: string; id: string }[];
  motd: string;
  iconDataUrl: string | null;
  gameMode?: string;
  worldName?: string;
  enforcesSecureChat?: boolean;
  adapterId: string | null;
  compatibility: 'compatible' | 'partial' | 'auth_required' | 'incompatible' | 'offline';
  authRequirement: 'microsoft_xbox' | 'offline_or_lan' | 'unknown';
  warnings: string[];
  error?: string;
  checkedAt: number;
}

export interface RakNetProbeResult {
  ok: boolean;
  raknetVersion?: number;
  mtu?: number;
  useSecurity?: boolean;
  serverGuid?: string;
  latencyMs: number;
  message: string;
}

export interface ProtocolAdapterSpec {
  id: string;
  edition: 'java' | 'bedrock';
  protocolVersion: number;
  versionRange: string;
  transport: 'TCP' | 'UDP / RakNet';
  hasConfigurationPhase: boolean;
  compressionSupported: boolean;
  chatSigning: boolean;
  status: 'live_probe_and_bridge' | 'live_probe_only';
  notes: string;
}

export interface ResourcePackOffer {
  url: string;
  hash: string;
  required: boolean;
  prompt?: string;
}

export interface BridgeStatusEvent {
  phase: 'connecting' | 'handshaking' | 'login' | 'configuration' | 'play' | 'auth_required' | 'disconnected' | 'error';
  detail: string;
  timestamp: number;
}

export interface CompatibilityDiagnostic {
  serverName: string;
  edition: 'java' | 'bedrock';
  host: string;
  port: number;
  protocolVersion: number | null;
  versionName: string;
  adapterLabel: string;
  compatibility: ServerPingResult['compatibility'];
  authRequirement: ServerPingResult['authRequirement'];
  requiredPacks: ResourcePackOffer[];
  unsupportedFeatures: string[];
  warnings: string[];
  postJoinStats: {
    packetsReceived: number;
    compressionThreshold: number | null;
    missingTextures: number;
    unsupportedEntities: number;
    protocolErrors: number;
  };
}

export interface SeedVersionProfile {
  id: string;
  edition: 'java' | 'bedrock';
  label: string;
  seaLevel: number;
  terrainHeightScale: number;
  biomeSpread: number;
  caveDensity: number;
  parityNote: string;
}

export interface JavaModInspection {
  fileName: string;
  loader: 'fabric' | 'forge' | 'neoforge' | 'datapack' | 'unknown';
  modId: string;
  name: string;
  version: string;
  mcVersion: string;
  dependencies: string[];
  runnableInBrowser: boolean;
  extractedAssets: number;
  report: string[];
}

export interface AcceptanceTestItem {
  id: string;
  label: string;
  status: 'passed' | 'partial' | 'pending' | 'blocked';
  detail: string;
}
