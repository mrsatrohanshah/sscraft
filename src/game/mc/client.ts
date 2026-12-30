import {
  BridgeStatusEvent,
  RakNetProbeResult,
  ResourcePackOffer,
  SavedServer,
  ServerPingResult,
} from './types';

const STORAGE_KEY = 'aethercraft_mc_servers_v2';
const LEGACY_STORAGE_KEY = 'aethercraft_mc_servers_v1';

// Real, well-known public Minecraft Java & Bedrock server addresses.
// ZERO fake player counts, latency, icons, or MOTDs — status is always fetched live via /api/mc/ping.
export const DEFAULT_PUBLIC_SERVERS: Omit<SavedServer, 'id' | 'addedAt'>[] = [
  // Java Edition (TCP 25565)
  { name: 'Hypixel', host: 'mc.hypixel.net', port: 25565, edition: 'java', favorite: true, gameModeTag: 'Minigames', notes: 'Public Java network (online-mode).' },
  { name: 'CubeCraft Java', host: 'play.cubecraft.net', port: 25565, edition: 'java', favorite: false, gameModeTag: 'Minigames', notes: 'SkyWars, EggWars & Lucky Islands.' },
  { name: 'Wynncraft', host: 'play.wynncraft.com', port: 25565, edition: 'java', favorite: false, gameModeTag: 'MMORPG', notes: 'Large fantasy RPG server.' },
  { name: 'DonutSMP', host: 'donutsmp.net', port: 25565, edition: 'java', favorite: false, gameModeTag: 'SMP', notes: 'Public hardcore survival SMP.' },
  { name: 'JartexNetwork', host: 'play.jartexnetwork.com', port: 25565, edition: 'java', favorite: false, gameModeTag: 'Survival', notes: 'Community network supporting multiple versions.' },
  { name: '2b2t', host: '2b2t.org', port: 25565, edition: 'java', favorite: false, gameModeTag: 'Anarchy', notes: 'Oldest anarchy server in Minecraft.' },
  // Bedrock Edition (UDP 19132)
  { name: 'CubeCraft Bedrock', host: 'mco.cubecraft.net', port: 19132, edition: 'bedrock', favorite: true, gameModeTag: 'Minigames', notes: 'Official featured Bedrock partner server.' },
  { name: 'The Hive', host: 'geo.hivebedrock.network', port: 19132, edition: 'bedrock', favorite: true, gameModeTag: 'Minigames', notes: 'Featured Bedrock minigames network.' },
  { name: 'Lifeboat Network', host: 'mco.lbsg.net', port: 19132, edition: 'bedrock', favorite: false, gameModeTag: 'Survival', notes: 'Featured Bedrock survival & minigames.' },
  { name: 'Galaxite', host: 'play.galaxite.net', port: 19132, edition: 'bedrock', favorite: false, gameModeTag: 'Minigames', notes: 'Featured Bedrock arcade server.' },
  { name: 'Mineville', host: 'play.mineville.org', port: 19132, edition: 'bedrock', favorite: false, gameModeTag: 'Survival', notes: 'Featured Bedrock city & skyblock server.' },
  { name: 'Pixel Paradise', host: 'play.pixelparadise.gg', port: 19132, edition: 'bedrock', favorite: false, gameModeTag: 'Survival', notes: 'Featured Bedrock adventure & survival.' },
];

export function buildDefaultPresetServers(now = Date.now()): SavedServer[] {
  return DEFAULT_PUBLIC_SERVERS.map((s, idx) => ({
    ...s,
    id: `preset_${s.edition}_${idx}_${s.host.replace(/[^a-z0-9]/gi, '_')}`,
    addedAt: now,
  }));
}

export function mergeDefaultServers(existing: SavedServer[]): SavedServer[] {
  const seen = new Set(existing.map((s) => `${s.edition}:${s.host.toLowerCase()}:${s.port}`));
  const additions = buildDefaultPresetServers().filter(
    (s) => !seen.has(`${s.edition}:${s.host.toLowerCase()}:${s.port}`),
  );
  return [...existing, ...additions];
}

function normalizeServerArray(raw: string | null): SavedServer[] {
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((s): s is SavedServer => Boolean(s && typeof s.host === 'string' && typeof s.id === 'string'))
    .map((s) => ({
      id: s.id,
      name: String(s.name || s.host).slice(0, 60),
      host: String(s.host).trim().slice(0, 253),
      port: Math.max(1, Math.min(65535, Math.floor(Number(s.port) || (s.edition === 'bedrock' ? 19132 : 25565)))),
      edition: s.edition === 'bedrock' ? 'bedrock' : 'java',
      favorite: Boolean(s.favorite),
      lastJoinedAt: typeof s.lastJoinedAt === 'number' ? s.lastJoinedAt : undefined,
      addedAt: typeof s.addedAt === 'number' ? s.addedAt : Date.now(),
      preferredUsername: typeof s.preferredUsername === 'string' ? s.preferredUsername.slice(0, 16) : undefined,
      notes: typeof s.notes === 'string' ? s.notes.slice(0, 180) : undefined,
      gameModeTag: typeof s.gameModeTag === 'string' ? s.gameModeTag.slice(0, 32) : undefined,
    }));
}

// ZERO plain-text passwords! Seeds real public server addresses on first visit or v1->v2 upgrade.
export function loadSavedServers(): SavedServer[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const legacy = normalizeServerArray(localStorage.getItem(LEGACY_STORAGE_KEY));
      const seeded = mergeDefaultServers(legacy);
      saveSavedServers(seeded);
      return seeded;
    }
    return normalizeServerArray(raw);
  } catch {
    return buildDefaultPresetServers();
  }
}

export function saveSavedServers(list: SavedServer[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

export function exportCommunityListJson(list: SavedServer[]): string {
  return JSON.stringify(
    {
      format: 'aethercraft-community-servers',
      version: 1,
      exportedAt: new Date().toISOString(),
      servers: list.map((s) => ({
        name: s.name,
        host: s.host,
        port: s.port,
        edition: s.edition,
        gameModeTag: s.gameModeTag ?? '',
        notes: s.notes ?? '',
      })),
    },
    null,
    2,
  );
}

export function parseCommunityListJson(raw: string): SavedServer[] {
  const parsed = JSON.parse(raw) as { servers?: unknown[] };
  if (!Array.isArray(parsed?.servers)) throw new Error('Expected JSON object with a "servers" array.');
  const now = Date.now();
  return parsed.servers
    .map((entry, idx): SavedServer | null => {
      if (!entry || typeof entry !== 'object') return null;
      const o = entry as Record<string, unknown>;
      const host = String(o.host ?? '').trim();
      if (!host) return null;
      const edition: 'java' | 'bedrock' = o.edition === 'bedrock' ? 'bedrock' : 'java';
      const defaultPort = edition === 'bedrock' ? 19132 : 25565;
      return {
        id: `srv_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        name: String(o.name ?? host).slice(0, 60),
        host: host.slice(0, 253),
        port: Math.max(1, Math.min(65535, Math.floor(Number(o.port) || defaultPort))),
        edition,
        favorite: false,
        addedAt: now,
        gameModeTag: typeof o.gameModeTag === 'string' ? o.gameModeTag.slice(0, 32) : undefined,
        notes: typeof o.notes === 'string' ? o.notes.slice(0, 180) : undefined,
      };
    })
    .filter((x): x is SavedServer => x !== null);
}

export async function pingMinecraftServer(
  host: string,
  port: number,
  edition: 'java' | 'bedrock',
): Promise<ServerPingResult> {
  const res = await fetch('/api/mc/ping', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ host, port, edition }),
  });
  const data = (await res.json()) as ServerPingResult & { error?: string };
  if (!res.ok && data.error && data.online === undefined) {
    throw new Error(data.error);
  }
  return data;
}

export async function probeRakNetServer(host: string, port: number): Promise<RakNetProbeResult> {
  const res = await fetch('/api/mc/probe-raknet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ host, port }),
  });
  const data = (await res.json()) as RakNetProbeResult & { error?: string };
  if (!res.ok) throw new Error(data.error || 'RakNet probe failed');
  return data;
}

export async function fetchServerResourcePack(url: string, expectedSha1?: string): Promise<File> {
  const res = await fetch('/api/mc/resource-pack', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, sha1: expectedSha1 }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Resource pack download failed (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const safeName = url.split('/').pop()?.split('?')[0]?.replace(/[^a-zA-Z0-9._-]/g, '_') || 'server-resource-pack.zip';
  const fileName = /\.(zip|mcpack|mcaddon)$/i.test(safeName) ? safeName : `${safeName}.mcpack`;
  return new File([blob], fileName, { type: 'application/zip' });
}

export interface BridgeClientCallbacks {
  onStatus: (ev: BridgeStatusEvent) => void;
  onChat: (sender: string, text: string) => void;
  onResourcePackOffer: (offer: ResourcePackOffer) => void;
  onServerEvent: (kind: string, data: Record<string, unknown>) => void;
  onClose: () => void;
}

export class JavaBridgeClient {
  private ws: WebSocket | null = null;
  private cb: BridgeClientCallbacks;

  constructor(cb: BridgeClientCallbacks) {
    this.cb = cb;
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  connect(host: string, port: number, username: string, protocolVersion: number) {
    this.disconnect();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws-mc`);
    this.ws = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'connect', host, port, username, protocolVersion }));
    };
    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg.type === 'status') {
        this.cb.onStatus({
          phase: msg.phase as BridgeStatusEvent['phase'],
          detail: String(msg.detail ?? ''),
          timestamp: Date.now(),
        });
      } else if (msg.type === 'chat') {
        this.cb.onChat(String(msg.sender ?? 'Server'), String(msg.text ?? ''));
      } else if (msg.type === 'resource_pack') {
        this.cb.onResourcePackOffer(msg.offer as ResourcePackOffer);
      } else if (msg.type === 'event') {
        this.cb.onServerEvent(String(msg.kind ?? ''), (msg.data as Record<string, unknown>) ?? {});
      }
    };
    ws.onerror = () => {
      this.cb.onStatus({ phase: 'error', detail: 'WebSocket bridge error.', timestamp: Date.now() });
    };
    ws.onclose = () => {
      this.cb.onClose();
    };
  }

  sendChat(text: string) {
    if (!this.connected) return;
    this.ws?.send(JSON.stringify({ type: 'chat', text }));
  }

  disconnect() {
    if (this.ws) {
      try {
        this.ws.send(JSON.stringify({ type: 'disconnect' }));
      } catch {
        // ignore
      }
      this.ws.close();
      this.ws = null;
    }
  }
}
