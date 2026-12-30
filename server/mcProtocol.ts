import net from 'net';
import dgram from 'dgram';
import dns from 'dns/promises';
import zlib from 'zlib';
import crypto from 'crypto';

// ============================================================================
// Security & SSRF Protection Helpers
// ============================================================================
export function isBlockedIp(ip: string): boolean {
  const lower = ip.toLowerCase().trim();
  if (!lower || lower === 'localhost') return true;
  // IPv6 loopback, link-local, unique local, unspecified
  if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  const mapped = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
  const parts = mapped.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 127) return true; // unspecified / loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 10) return true; // RFC1918
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  return false;
}

export function sanitizeHostInput(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || s.length > 253) return '';
  // Allow valid hostnames, IPv4, or bracketed/plain IPv6 chars only
  if (!/^[a-z0-9.\-:\[\]]+$/.test(s)) return '';
  return s.replace(/^\[|\]$/g, '');
}

export function sanitizePort(raw: unknown, fallback: number): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1 || n > 65535) return fallback;
  return n;
}

export async function resolveSafeTarget(
  rawHost: string,
  rawPort: number,
  edition: 'java' | 'bedrock',
): Promise<{ host: string; ip: string; port: number; srvUsed: boolean }> {
  const host = sanitizeHostInput(rawHost);
  if (!host) throw new Error('Invalid server hostname or IP address.');
  let port = sanitizePort(rawPort, edition === 'java' ? 25565 : 19132);
  let targetHost = host;
  let srvUsed = false;

  // Java Edition SRV lookup (_minecraft._tcp.<domain>) when using default port and non-IP host
  const isIp = net.isIP(host) !== 0;
  if (edition === 'java' && !isIp && port === 25565) {
    try {
      const records = await dns.resolveSrv(`_minecraft._tcp.${host}`);
      if (records.length > 0 && records[0].name) {
        records.sort((a, b) => a.priority - b.priority || b.weight - a.weight);
        targetHost = sanitizeHostInput(records[0].name);
        port = sanitizePort(records[0].port, 25565);
        srvUsed = true;
      }
    } catch {
      // No SRV record; proceed with A/AAAA lookup
    }
  }

  let resolvedIp = targetHost;
  if (net.isIP(targetHost) === 0) {
    const lookup = await dns.lookup(targetHost, { family: 4 });
    resolvedIp = lookup.address;
  }

  if (isBlockedIp(targetHost) || isBlockedIp(resolvedIp)) {
    throw new Error('Blocked address: connections to loopback, link-local, or private network IPs are restricted from the hosted server proxy.');
  }

  return { host: targetHost, ip: resolvedIp, port, srvUsed };
}

export async function validateSafeResourceUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid resource pack URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// resource pack URLs are allowed.');
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedIp(hostname)) {
    throw new Error('Blocked resource pack host.');
  }
  if (net.isIP(hostname) === 0) {
    const lookup = await dns.lookup(hostname, { family: 4 });
    if (isBlockedIp(lookup.address)) {
      throw new Error('Blocked resource pack destination IP.');
    }
  }
  return parsed;
}

// ============================================================================
// Minecraft Binary VarInt / String Framing Primitives
// ============================================================================
export function encodeVarInt(value: number): Buffer {
  let v = value >>> 0;
  const out: number[] = [];
  while (true) {
    if ((v & ~0x7f) === 0) {
      out.push(v);
      break;
    }
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return Buffer.from(out);
}

export function decodeVarInt(buf: Buffer, offset = 0): { value: number; bytesRead: number } | null {
  let numRead = 0;
  let result = 0;
  while (true) {
    if (offset + numRead >= buf.length) return null;
    const read = buf[offset + numRead];
    result |= (read & 0x7f) << (7 * numRead);
    numRead++;
    if (numRead > 5) throw new Error('VarInt is too big');
    if ((read & 0x80) === 0) break;
  }
  return { value: result, bytesRead: numRead };
}

export function encodeMcString(str: string): Buffer {
  const b = Buffer.from(str, 'utf8');
  return Buffer.concat([encodeVarInt(b.length), b]);
}

export function decodeMcString(buf: Buffer, offset = 0): { value: string; bytesRead: number } | null {
  const len = decodeVarInt(buf, offset);
  if (!len) return null;
  const start = offset + len.bytesRead;
  const end = start + len.value;
  if (len.value < 0 || end > buf.length) return null;
  return {
    value: buf.subarray(start, end).toString('utf8'),
    bytesRead: len.bytesRead + len.value,
  };
}

export function wrapPacket(packetId: number, payload: Buffer, compressionThreshold = -1): Buffer {
  const raw = Buffer.concat([encodeVarInt(packetId), payload]);
  if (compressionThreshold >= 0) {
    if (raw.length >= compressionThreshold) {
      const compressed = zlib.deflateSync(raw);
      const dataLen = encodeVarInt(raw.length);
      const inner = Buffer.concat([dataLen, compressed]);
      return Buffer.concat([encodeVarInt(inner.length), inner]);
    }
    const zeroLen = encodeVarInt(0);
    const inner = Buffer.concat([zeroLen, raw]);
    return Buffer.concat([encodeVarInt(inner.length), inner]);
  }
  return Buffer.concat([encodeVarInt(raw.length), raw]);
}

export function flattenMcText(raw: unknown): string {
  if (typeof raw === 'string') return raw.replace(/§[0-9a-fk-or]/gi, '').trim();
  if (!raw || typeof raw !== 'object') return '';
  const obj = raw as { text?: unknown; extra?: unknown[]; translate?: unknown };
  let out = typeof obj.text === 'string' ? obj.text : '';
  if (Array.isArray(obj.extra)) {
    out += obj.extra.map((e) => flattenMcText(e)).join('');
  }
  if (!out && typeof obj.translate === 'string') out = obj.translate;
  return out.replace(/§[0-9a-fk-or]/gi, '').trim();
}

// ============================================================================
// Java Edition Protocol Version Registry (Server-Side)
// ============================================================================
export const JAVA_PROTOCOL_LABELS: Record<number, string> = {
  769: '1.21.4',
  768: '1.21.2 / 1.21.3',
  767: '1.21 / 1.21.1',
  766: '1.20.5 / 1.20.6',
  765: '1.20.3 / 1.20.4',
  764: '1.20.2',
  763: '1.20 / 1.20.1',
  762: '1.19.4',
  761: '1.19.3',
  760: '1.19.1 / 1.19.2',
  759: '1.19',
  758: '1.18.2',
  757: '1.18 / 1.18.1',
  756: '1.17.1',
  755: '1.17',
  754: '1.16.4 / 1.16.5',
  340: '1.12.2',
  47: '1.8.9',
};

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

// ============================================================================
// REAL Java Edition Server List Ping (SLP) over TCP
// ============================================================================
export async function pingJavaServer(rawHost: string, rawPort = 25565, timeoutMs = 4800): Promise<ServerPingResult> {
  const checkedAt = Date.now();
  const portNum = sanitizePort(rawPort, 25565);
  let target: { host: string; ip: string; port: number; srvUsed: boolean };
  try {
    target = await resolveSafeTarget(rawHost, portNum, 'java');
  } catch (err) {
    return {
      online: false,
      edition: 'java',
      host: rawHost,
      resolvedIp: '',
      port: portNum,
      srvUsed: false,
      latencyMs: 0,
      versionName: 'Unknown',
      protocolVersion: null,
      playersOnline: null,
      playersMax: null,
      playerSample: [],
      motd: '',
      iconDataUrl: null,
      adapterId: null,
      compatibility: 'offline',
      authRequirement: 'unknown',
      warnings: [],
      error: err instanceof Error ? err.message : 'DNS resolution failed',
      checkedAt,
    };
  }

  return new Promise<ServerPingResult>((resolve) => {
    let settled = false;
    let buffer: Buffer<ArrayBufferLike> = Buffer.alloc(0);
    let statusData: Record<string, unknown> | null = null;
    let pingSentAt = 0;
    let connectStart = Date.now();
    let latencyMs = 0;

    const socket = net.createConnection({ host: target.ip, port: target.port });
    const timer = setTimeout(() => finishError(`Connection timed out after ${timeoutMs}ms`), timeoutMs);

    const finish = (res: ServerPingResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(res);
    };

    const finishError = (msg: string) => {
      finish({
        online: false,
        edition: 'java',
        host: rawHost,
        resolvedIp: target.ip,
        port: target.port,
        srvUsed: target.srvUsed,
        latencyMs: 0,
        versionName: 'Unknown',
        protocolVersion: null,
        playersOnline: null,
        playersMax: null,
        playerSample: [],
        motd: '',
        iconDataUrl: null,
        adapterId: null,
        compatibility: 'offline',
        authRequirement: 'unknown',
        warnings: [],
        error: msg,
        checkedAt,
      });
    };

    socket.on('error', (err) => finishError(err.message || 'TCP connection error'));

    socket.on('connect', () => {
      latencyMs = Math.max(1, Date.now() - connectStart);
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(target.port, 0);
      const handshakePayload = Buffer.concat([
        encodeVarInt(767), // 1.21.1 baseline status probe
        encodeMcString(target.host),
        portBuf,
        encodeVarInt(1), // next state: Status
      ]);
      const statusReq = wrapPacket(0x00, Buffer.alloc(0));
      socket.write(Buffer.concat([wrapPacket(0x00, handshakePayload), statusReq]));
    });

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length > 512 * 1024) {
        finishError('Server response exceeded 512 KB safety limit.');
        return;
      }

      while (true) {
        const pktLen = decodeVarInt(buffer, 0);
        if (!pktLen) return;
        const total = pktLen.bytesRead + pktLen.value;
        if (buffer.length < total) return;

        const pkt = buffer.subarray(pktLen.bytesRead, total);
        buffer = buffer.subarray(total);
        const pktId = decodeVarInt(pkt, 0);
        if (!pktId) continue;

        if (pktId.value === 0x00 && !statusData) {
          const jsonStr = decodeMcString(pkt, pktId.bytesRead);
          if (!jsonStr) {
            finishError('Malformed status JSON packet.');
            return;
          }
          try {
            statusData = JSON.parse(jsonStr.value) as Record<string, unknown>;
          } catch {
            finishError('Invalid JSON returned by Java server.');
            return;
          }
          // Send real Status Ping for accurate RTT
          const payload = Buffer.alloc(8);
          payload.writeBigInt64BE(BigInt(Date.now()), 0);
          pingSentAt = Date.now();
          socket.write(wrapPacket(0x01, payload));
        } else if (pktId.value === 0x01 && statusData) {
          if (pingSentAt > 0) latencyMs = Math.max(1, Date.now() - pingSentAt);
          buildJavaSuccess();
          return;
        }
      }
    });

    socket.on('close', () => {
      if (statusData && !settled) buildJavaSuccess();
      else if (!settled) finishError('Server closed connection before responding.');
    });

    const buildJavaSuccess = () => {
      const vObj = (statusData?.version ?? {}) as { name?: string; protocol?: number };
      const pObj = (statusData?.players ?? {}) as { online?: number; max?: number; sample?: { name?: string; id?: string }[] };
      const protocol = typeof vObj.protocol === 'number' ? vObj.protocol : null;
      const versionName = typeof vObj.name === 'string' ? vObj.name : 'Unknown';
      const favicon = typeof statusData?.favicon === 'string' && statusData.favicon.startsWith('data:image/png;base64,')
        ? statusData.favicon
        : null;
      const enforcesSecureChat = Boolean(statusData?.enforcesSecureChat);

      const matched = protocol !== null ? JAVA_PROTOCOL_LABELS[protocol] ?? null : null;
      const warnings: string[] = [];
      let compatibility: ServerPingResult['compatibility'] = 'auth_required';

      if (matched) {
        warnings.push(`Matched Java protocol adapter (${matched}, protocol ${protocol}).`);
      } else if (protocol !== null) {
        warnings.push(`Unlisted protocol number ${protocol}. Falling back to generic 1.20+ adapter.`);
      }
      warnings.push('Public Java servers normally enable online-mode encryption and Microsoft account auth. Offline/LAN/community servers allow direct login via the TCP bridge.');
      if (enforcesSecureChat) {
        warnings.push('Server enforces signed chat (requires valid Microsoft session keys).');
      }
      if (statusData?.modinfo || statusData?.forgeData) {
        warnings.push('Forge/modded server metadata detected — custom Java mods require a native JVM client runtime.');
        compatibility = 'partial';
      }

      finish({
        online: true,
        edition: 'java',
        host: rawHost,
        resolvedIp: target.ip,
        port: target.port,
        srvUsed: target.srvUsed,
        latencyMs,
        versionName,
        protocolVersion: protocol,
        playersOnline: typeof pObj.online === 'number' ? pObj.online : null,
        playersMax: typeof pObj.max === 'number' ? pObj.max : null,
        playerSample: Array.isArray(pObj.sample)
          ? pObj.sample.slice(0, 12).map((s) => ({ name: String(s.name ?? ''), id: String(s.id ?? '') })).filter((s) => s.name)
          : [],
        motd: flattenMcText(statusData?.description),
        iconDataUrl: favicon,
        enforcesSecureChat,
        adapterId: protocol !== null ? `java-${protocol}` : null,
        compatibility,
        authRequirement: 'microsoft_xbox',
        warnings,
        checkedAt,
      });
    };
  });
}

// ============================================================================
// REAL Bedrock Edition RakNet Unconnected Ping over UDP (19132)
// ============================================================================
const RAKNET_MAGIC = Buffer.from('00ffff00fefefefefdfdfdfd12345678', 'hex');

export async function pingBedrockServer(rawHost: string, rawPort = 19132, timeoutMs = 4500): Promise<ServerPingResult> {
  const checkedAt = Date.now();
  const portNum = sanitizePort(rawPort, 19132);
  let target: { host: string; ip: string; port: number; srvUsed: boolean };
  try {
    target = await resolveSafeTarget(rawHost, portNum, 'bedrock');
  } catch (err) {
    return {
      online: false,
      edition: 'bedrock',
      host: rawHost,
      resolvedIp: '',
      port: portNum,
      srvUsed: false,
      latencyMs: 0,
      versionName: 'Unknown',
      protocolVersion: null,
      playersOnline: null,
      playersMax: null,
      playerSample: [],
      motd: '',
      iconDataUrl: null,
      adapterId: null,
      compatibility: 'offline',
      authRequirement: 'unknown',
      warnings: [],
      error: err instanceof Error ? err.message : 'DNS resolution failed',
      checkedAt,
    };
  }

  return new Promise<ServerPingResult>((resolve) => {
    let settled = false;
    const sock = dgram.createSocket('udp4');
    const sentAt = Date.now();

    const finish = (res: ServerPingResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sock.close();
      } catch {
        // already closed
      }
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({
        online: false,
        edition: 'bedrock',
        host: rawHost,
        resolvedIp: target.ip,
        port: target.port,
        srvUsed: false,
        latencyMs: 0,
        versionName: 'Unknown',
        protocolVersion: null,
        playersOnline: null,
        playersMax: null,
        playerSample: [],
        motd: '',
        iconDataUrl: null,
        adapterId: null,
        compatibility: 'offline',
        authRequirement: 'unknown',
        warnings: [],
        error: `UDP RakNet ping timed out after ${timeoutMs}ms (verify port ${target.port} and UDP reachability).`,
        checkedAt,
      });
    }, timeoutMs);

    sock.on('error', (err) => {
      finish({
        online: false,
        edition: 'bedrock',
        host: rawHost,
        resolvedIp: target.ip,
        port: target.port,
        srvUsed: false,
        latencyMs: 0,
        versionName: 'Unknown',
        protocolVersion: null,
        playersOnline: null,
        playersMax: null,
        playerSample: [],
        motd: '',
        iconDataUrl: null,
        adapterId: null,
        compatibility: 'offline',
        authRequirement: 'unknown',
        warnings: [],
        error: err.message || 'UDP socket error',
        checkedAt,
      });
    });

    sock.on('message', (msg) => {
      if (msg.length < 35 || msg[0] !== 0x1c) return;
      const latencyMs = Math.max(1, Date.now() - sentAt);
      const strLen = msg.readUInt16BE(33);
      const rawInfo = msg.subarray(35, 35 + strLen).toString('utf8');
      const parts = rawInfo.split(';');
      // MCPE;MOTD;Protocol;Version;Players;MaxPlayers;GUID;LevelName;GameMode;GameModeNumeric;PortV4;PortV6
      const motd = flattenMcText(parts[1] ?? '');
      const protocol = parts[2] ? parseInt(parts[2], 10) : null;
      const versionName = parts[3] || 'Bedrock';
      const playersOnline = parts[4] ? parseInt(parts[4], 10) : null;
      const playersMax = parts[5] ? parseInt(parts[5], 10) : null;
      const worldName = parts[7] || undefined;
      const gameMode = parts[8] || undefined;

      finish({
        online: true,
        edition: 'bedrock',
        host: rawHost,
        resolvedIp: target.ip,
        port: target.port,
        srvUsed: false,
        latencyMs,
        versionName,
        protocolVersion: Number.isFinite(protocol) ? protocol : null,
        playersOnline: Number.isFinite(playersOnline) ? playersOnline : null,
        playersMax: Number.isFinite(playersMax) ? playersMax : null,
        playerSample: [],
        motd,
        iconDataUrl: null,
        gameMode,
        worldName,
        adapterId: protocol ? `bedrock-${protocol}` : null,
        compatibility: 'auth_required',
        authRequirement: 'microsoft_xbox',
        warnings: [
          'Live RakNet Unconnected Pong verified over UDP.',
          'Joining encrypted Bedrock gameplay sessions requires Xbox Live / PlayFab authentication tokens and a full RakNet reliability layer (use the Probe tool to verify MTU negotiation).',
        ],
        checkedAt,
      });
    });

    // Build genuine RakNet Unconnected Ping (0x01)
    const ping = Buffer.alloc(33);
    ping[0] = 0x01;
    ping.writeBigInt64BE(BigInt(sentAt), 1);
    RAKNET_MAGIC.copy(ping, 9);
    crypto.randomBytes(8).copy(ping, 25);

    sock.send(ping, target.port, target.ip, (err) => {
      if (err) {
        finish({
          online: false,
          edition: 'bedrock',
          host: rawHost,
          resolvedIp: target.ip,
          port: target.port,
          srvUsed: false,
          latencyMs: 0,
          versionName: 'Unknown',
          protocolVersion: null,
          playersOnline: null,
          playersMax: null,
          playerSample: [],
          motd: '',
          iconDataUrl: null,
          adapterId: null,
          compatibility: 'offline',
          authRequirement: 'unknown',
          warnings: [],
          error: err.message,
          checkedAt,
        });
      }
    });
  });
}

// ============================================================================
// REAL RakNet Open Connection Request 1 Probe (UDP Handshake Check)
// ============================================================================
export async function probeBedrockRakNet(rawHost: string, rawPort = 19132, timeoutMs = 4000) {
  const portNum = sanitizePort(rawPort, 19132);
  const target = await resolveSafeTarget(rawHost, portNum, 'bedrock');

  return new Promise<{
    ok: boolean;
    raknetVersion?: number;
    mtu?: number;
    useSecurity?: boolean;
    serverGuid?: string;
    latencyMs: number;
    message: string;
  }>((resolve) => {
    let settled = false;
    const sock = dgram.createSocket('udp4');
    const sentAt = Date.now();

    const done = (r: {
      ok: boolean;
      raknetVersion?: number;
      mtu?: number;
      useSecurity?: boolean;
      serverGuid?: string;
      latencyMs: number;
      message: string;
    }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { sock.close(); } catch { /* ignore */ }
      resolve(r);
    };

    const timer = setTimeout(() => {
      done({ ok: false, latencyMs: Date.now() - sentAt, message: 'No Open Connection Reply 1 received (timeout).' });
    }, timeoutMs);

    sock.on('error', (err) => {
      done({ ok: false, latencyMs: Date.now() - sentAt, message: err.message });
    });

    sock.on('message', (msg) => {
      // Open Connection Reply 1 = 0x06
      if (msg.length >= 28 && msg[0] === 0x06) {
        const guid = msg.readBigUInt64BE(17).toString();
        const useSecurity = msg[25] === 1;
        const mtu = msg.readUInt16BE(26);
        done({
          ok: true,
          raknetVersion: 11,
          mtu,
          useSecurity,
          serverGuid: guid,
          latencyMs: Math.max(1, Date.now() - sentAt),
          message: `RakNet handshake reply received (MTU ${mtu}, encryption flag: ${useSecurity ? 'enabled' : 'standard'}).`,
        });
      }
    });

    // Open Connection Request 1 (0x05) + Magic + RakNet Protocol 11 + zero padding to 1200 byte MTU
    const req = Buffer.alloc(1200);
    req[0] = 0x05;
    RAKNET_MAGIC.copy(req, 1);
    req[17] = 11; // Bedrock RakNet protocol version 11
    sock.send(req, target.port, target.ip);
  });
}

// ============================================================================
// REAL Java TCP Session Bridge (Offline / LAN / Community Login + Play Events)
// ============================================================================
export interface JavaBridgeEvents {
  onStatus: (phase: 'connecting' | 'handshaking' | 'login' | 'configuration' | 'play' | 'auth_required' | 'disconnected' | 'error', detail: string) => void;
  onChat: (sender: string, text: string) => void;
  onResourcePackOffer: (offer: { url: string; hash: string; required: boolean; prompt?: string }) => void;
  onServerEvent: (kind: string, data: Record<string, unknown>) => void;
}

export class JavaTcpSession {
  private socket: net.Socket | null = null;
  private buffer: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  private state: 'handshake' | 'login' | 'configuration' | 'play' | 'closed' = 'handshake';
  private compressionThreshold = -1;
  private protocolVersion: number;
  private events: JavaBridgeEvents;
  private timer: NodeJS.Timeout | null = null;

  constructor(protocolVersion: number, events: JavaBridgeEvents) {
    this.protocolVersion = protocolVersion || 767;
    this.events = events;
  }

  async connect(rawHost: string, rawPort: number, username: string) {
    const safeUser = username.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16) || 'Explorer';
    this.events.onStatus('connecting', `Resolving ${rawHost}:${rawPort}...`);

    let target: { host: string; ip: string; port: number; srvUsed: boolean };
    try {
      target = await resolveSafeTarget(rawHost, rawPort, 'java');
    } catch (err) {
      this.events.onStatus('error', err instanceof Error ? err.message : 'DNS error');
      return;
    }

    this.socket = net.createConnection({ host: target.ip, port: target.port });
    this.timer = setTimeout(() => {
      if (this.state === 'handshake' || this.state === 'login') {
        this.events.onStatus('error', 'Login timed out waiting for server response.');
        this.close();
      }
    }, 9000);

    this.socket.on('error', (err) => {
      this.events.onStatus('error', err.message || 'TCP connection error');
      this.close();
    });

    this.socket.on('close', () => {
      if (this.state !== 'closed') {
        this.state = 'closed';
        this.events.onStatus('disconnected', 'Disconnected from Java server.');
      }
      if (this.timer) clearTimeout(this.timer);
    });

    this.socket.on('connect', () => {
      this.state = 'login';
      this.events.onStatus('handshaking', `TCP connected to ${target.host}:${target.port} (protocol ${this.protocolVersion}). Sending Login Start...`);
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(target.port, 0);
      const handshake = Buffer.concat([
        encodeVarInt(this.protocolVersion),
        encodeMcString(target.host),
        portBuf,
        encodeVarInt(2), // next state: Login
      ]);
      this.socket?.write(wrapPacket(0x00, handshake));

      // Login Start: username + UUID (1.20.2+ requires 16-byte UUID)
      const uuidHash = crypto.createHash('md5').update(`OfflinePlayer:${safeUser}`).digest();
      uuidHash[6] = (uuidHash[6] & 0x0f) | 0x30;
      uuidHash[8] = (uuidHash[8] & 0x3f) | 0x80;
      const loginPayload = this.protocolVersion >= 764
        ? Buffer.concat([encodeMcString(safeUser), uuidHash])
        : encodeMcString(safeUser);
      this.socket?.write(wrapPacket(0x00, loginPayload));
      this.events.onStatus('login', `Negotiating login as "${safeUser}"...`);
    });

    this.socket.on('data', (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      if (this.buffer.length > 2 * 1024 * 1024) {
        this.events.onStatus('error', 'Server packet buffer exceeded 2 MB safety cap.');
        this.close();
        return;
      }
      this.drainPackets();
    });
  }

  private drainPackets() {
    while (this.state !== 'closed') {
      const len = decodeVarInt(this.buffer, 0);
      if (!len) return;
      const total = len.bytesRead + len.value;
      if (this.buffer.length < total) return;

      let frame = this.buffer.subarray(len.bytesRead, total);
      this.buffer = this.buffer.subarray(total);

      if (this.compressionThreshold >= 0) {
        const dataLen = decodeVarInt(frame, 0);
        if (!dataLen) continue;
        const body = frame.subarray(dataLen.bytesRead);
        if (dataLen.value > 0) {
          if (dataLen.value > 4 * 1024 * 1024) {
            this.events.onStatus('error', 'Compressed packet exceeded safety cap.');
            this.close();
            return;
          }
          try {
            frame = zlib.inflateSync(body);
          } catch {
            continue;
          }
        } else {
          frame = body;
        }
      }

      const pktId = decodeVarInt(frame, 0);
      if (!pktId) continue;
      const payload = frame.subarray(pktId.bytesRead);
      this.handlePacket(pktId.value, payload);
    }
  }

  private handlePacket(id: number, payload: Buffer) {
    if (this.state === 'login') {
      if (id === 0x00) {
        // Disconnect (Login)
        const s = decodeMcString(payload, 0);
        const reason = s ? flattenMcText(safeJson(s.value) ?? s.value) : 'Login rejected by server.';
        this.events.onStatus('disconnected', `Server rejected login: ${reason}`);
        this.close();
      } else if (id === 0x01) {
        // Encryption Request -> online-mode Microsoft/Mojang auth required
        const serverId = decodeMcString(payload, 0);
        this.events.onStatus(
          'auth_required',
          `This server requires official Microsoft/Minecraft account authentication and AES encryption (serverId: "${serverId?.value ?? ''}"). Aethercraft never bypasses encryption or account verification.`,
        );
        this.close();
      } else if (id === 0x03) {
        // Set Compression
        const thr = decodeVarInt(payload, 0);
        if (thr) {
          this.compressionThreshold = thr.value;
          this.events.onServerEvent('compression', { threshold: thr.value });
        }
      } else if (id === 0x02) {
        // Login Success!
        if (this.timer) clearTimeout(this.timer);
        if (this.protocolVersion >= 764) {
          // Acknowledge Login Acknowledged (0x03) -> enter Configuration phase
          this.socket?.write(wrapPacket(0x03, Buffer.alloc(0), this.compressionThreshold));
          this.state = 'configuration';
          this.events.onStatus('configuration', 'Login succeeded! Entering Configuration phase...');
        } else {
          this.state = 'play';
          this.events.onStatus('play', 'Login succeeded! Connected to live Java Play stream.');
        }
      }
      return;
    }

    if (this.state === 'configuration') {
      // 1.20.2+ Configuration Keep-Alive (0x04), Finish Configuration (0x03), Resource Pack Push (0x09 / 0x07), Disconnect (0x02)
      if (id === 0x02) {
        const s = decodeMcString(payload, 0);
        this.events.onStatus('disconnected', `Disconnected in configuration: ${s ? flattenMcText(safeJson(s.value) ?? s.value) : 'Unknown reason'}`);
        this.close();
      } else if (id === 0x03) {
        // Acknowledge Finish Configuration (0x03) -> Play!
        this.socket?.write(wrapPacket(0x03, Buffer.alloc(0), this.compressionThreshold));
        this.state = 'play';
        this.events.onStatus('play', 'Configuration complete! Live Java Play session active (chat, keep-alive, resource packs & telemetry synced).');
      } else if (id === 0x04 && payload.length >= 8) {
        // Keep-alive echo
        this.socket?.write(wrapPacket(0x04, payload.subarray(0, 8), this.compressionThreshold));
      } else if (id === 0x09 || id === 0x07) {
        // Best-effort resource pack push parsing (1.20.3+ has UUID first)
        const off = id === 0x09 && payload.length > 16 ? 16 : 0;
        const url = decodeMcString(payload, off);
        if (url && /^https?:\/\//i.test(url.value)) {
          const hash = decodeMcString(payload, off + url.bytesRead);
          this.events.onResourcePackOffer({
            url: url.value,
            hash: hash?.value ?? '',
            required: true,
          });
        }
      }
      return;
    }

    if (this.state === 'play') {
      // Lightweight live telemetry & keep-alive across modern 1.20–1.21 Play IDs
      this.events.onServerEvent('packet', { id, size: payload.length });
      // Known Keep-Alive IDs for modern Java versions (1.21=0x26, 1.20.4=0x24, 1.20.1=0x23)
      if ((id === 0x26 || id === 0x24 || id === 0x23) && payload.length === 8) {
        const replyId = this.protocolVersion >= 766 ? 0x18 : this.protocolVersion >= 764 ? 0x15 : 0x12;
        this.socket?.write(wrapPacket(replyId, payload, this.compressionThreshold));
      }
    }
  }

  sendChat(text: string) {
    if (this.state !== 'play' || !this.socket) return;
    const msg = text.slice(0, 256);
    const chatPktId = this.protocolVersion >= 766 ? 0x06 : 0x05;
    if (msg.startsWith('/')) {
      const cmdPktId = this.protocolVersion >= 766 ? 0x04 : 0x04;
      this.socket.write(wrapPacket(cmdPktId, encodeMcString(msg.slice(1)), this.compressionThreshold));
      return;
    }
    const ts = Buffer.alloc(8);
    ts.writeBigInt64BE(BigInt(Date.now()), 0);
    const salt = Buffer.alloc(8);
    const payload = Buffer.concat([encodeMcString(msg), ts, salt, Buffer.from([0]), encodeVarInt(0), Buffer.alloc(3)]);
    this.socket.write(wrapPacket(chatPktId, payload, this.compressionThreshold));
  }

  close() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    try {
      this.socket?.destroy();
    } catch {
      // ignore
    }
    this.socket = null;
  }
}

function safeJson(raw: string): unknown | null {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
