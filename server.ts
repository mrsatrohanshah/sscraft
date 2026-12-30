import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { randomUUID } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// ============================================================================
// Server-Authoritative Multiplayer Room State
// ============================================================================
interface PlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  heldItemId: string;
  sneaking: boolean;
  swinging: boolean;
  health: number;
  mode: string;
  role: 'admin' | 'member';
  lastActionAt: number;
  lastMoveAt: number;
  actionCountWindow: number;
  windowStart: number;
}

interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  color: string;
  timestamp: number;
  system?: boolean;
}

interface BlockMutation {
  x: number;
  y: number;
  z: number;
  blockId: number;
  meta: number;
  by: string;
  ts: number;
}

interface RoomState {
  id: string;
  name: string;
  seed: number;
  maxPlayers: number;
  createdAt: number;
  worldTime: number; // 0..1 day cycle
  weather: 'clear' | 'rain' | 'storm' | 'snow' | 'fog' | 'dust';
  players: Map<string, { state: PlayerState; ws: WebSocket }>;
  blockDeltas: Map<string, BlockMutation>; // key: "x,y,z"
  chatHistory: ChatMessage[];
}

const rooms = new Map<string, RoomState>();

function getOrCreateRoom(roomId: string, name?: string, seed?: number): RoomState {
  const safeId = sanitizeRoomId(roomId);
  let room = rooms.get(safeId);
  if (!room) {
    room = {
      id: safeId,
      name: sanitizeText(name || (safeId === 'global-hub' ? 'Aether Valley Survival' : `Room ${safeId}`), 40),
      seed: Number.isFinite(seed) ? Math.floor(seed!) : 20260719,
      maxPlayers: 24,
      createdAt: Date.now(),
      worldTime: 0.28, // crisp morning light
      weather: 'clear',
      players: new Map(),
      blockDeltas: new Map(),
      chatHistory: [
        {
          id: randomUUID(),
          sender: 'Server',
          text: 'Connected to multiplayer room. Block changes and player positions sync live.',
          color: '#4ade80',
          timestamp: Date.now(),
          system: true,
        },
      ],
    };
    rooms.set(safeId, room);
  }
  return room;
}

// Seed default rooms
getOrCreateRoom('global-hub', 'Aether Valley Survival', 20260719);
getOrCreateRoom('creative-lab', 'Skyline Builders (Creative)', 44019283);

// Advance server world clock gently every 250ms
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;
    room.worldTime = (room.worldTime + 0.00018) % 1;
  }
}, 250);

// Validation helpers
function sanitizeRoomId(raw: unknown): string {
  const s = String(raw || 'global-hub')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 32);
  return s || 'global-hub';
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeColor(raw: unknown): string {
  const s = String(raw ?? '');
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#4ade80';
}

function isFiniteCoord(v: unknown, limit = 100000): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;
}

function broadcast(room: RoomState, payload: unknown, excludeId?: string) {
  const data = JSON.stringify(payload);
  for (const [id, entry] of room.players.entries()) {
    if (id === excludeId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(data);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & Multiplayer Room Directory API
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, uptime: Math.floor(process.uptime()) });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      id: r.id,
      name: r.name,
      seed: r.seed,
      playerCount: r.players.size,
      maxPlayers: r.maxPlayers,
      weather: r.weather,
      worldTime: r.worldTime,
      modifications: r.blockDeltas.size,
    }));
    res.json({ rooms: list });
  });

  app.post('/api/rooms', (req, res) => {
    const rawName = sanitizeText(req.body?.name, 40);
    const rawId = sanitizeRoomId(req.body?.id || rawName.replace(/\s+/g, '-') || randomUUID().slice(0, 8));
    const seed = Number.isFinite(Number(req.body?.seed)) ? Math.floor(Number(req.body.seed)) : Math.floor(Math.random() * 99999999);
    if (rooms.size >= 50 && !rooms.has(rawId)) {
      res.status(429).json({ error: 'Maximum room capacity reached' });
      return;
    }
    const room = getOrCreateRoom(rawId, rawName || `World ${rawId}`, seed);
    res.json({
      room: {
        id: room.id,
        name: room.name,
        seed: room.seed,
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
        weather: room.weather,
      },
    });
  });

  // Mount Vite middleware in dev, static dist in prod
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);

  // Attach WebSocket multiplayer server on same port at /ws
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 64 * 1024, // 64 KB safety cap
  });

  wss.on('connection', (ws) => {
    let activeRoom: RoomState | null = null;
    let playerId: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
        if (!msg || typeof msg !== 'object') return;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'join') {
        const roomId = sanitizeRoomId(msg.roomId);
        const seed = Number.isFinite(Number(msg.seed)) ? Math.floor(Number(msg.seed)) : undefined;
        const room = getOrCreateRoom(roomId, undefined, seed);

        if (room.players.size >= room.maxPlayers) {
          ws.send(JSON.stringify({ type: 'error', message: 'Room is full.' }));
          return;
        }

        // Leave previous room if switching
        if (activeRoom && playerId && activeRoom.players.has(playerId)) {
          activeRoom.players.delete(playerId);
          broadcast(activeRoom, { type: 'player:leave', id: playerId });
        }

        playerId = randomUUID().slice(0, 12);
        const isFirst = room.players.size === 0;
        const state: PlayerState = {
          id: playerId,
          name: sanitizeText(msg.name || 'Explorer', 20) || 'Explorer',
          color: sanitizeColor(msg.color),
          x: isFiniteCoord(msg.x) ? Number(msg.x) : 8,
          y: isFiniteCoord(msg.y) ? Number(msg.y) : 34,
          z: isFiniteCoord(msg.z) ? Number(msg.z) : 8,
          yaw: Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0,
          pitch: Number.isFinite(Number(msg.pitch)) ? Number(msg.pitch) : 0,
          heldItemId: sanitizeText(msg.heldItemId || 'grass', 40),
          sneaking: Boolean(msg.sneaking),
          swinging: false,
          health: 20,
          mode: sanitizeText(msg.mode || 'survival', 16),
          role: isFirst ? 'admin' : 'member',
          lastActionAt: Date.now(),
          lastMoveAt: Date.now(),
          actionCountWindow: 0,
          windowStart: Date.now(),
        };

        activeRoom = room;
        room.players.set(playerId, { state, ws });

        // Send initial authoritative snapshot
        ws.send(
          JSON.stringify({
            type: 'init',
            selfId: playerId,
            role: state.role,
            room: {
              id: room.id,
              name: room.name,
              seed: room.seed,
              weather: room.weather,
              worldTime: room.worldTime,
            },
            players: Array.from(room.players.values()).map((p) => p.state),
            blockDeltas: Array.from(room.blockDeltas.values()),
            chatHistory: room.chatHistory.slice(-40),
          }),
        );

        broadcast(room, { type: 'player:join', player: state }, playerId);
        const joinMsg: ChatMessage = {
          id: randomUUID(),
          sender: 'Server',
          text: `${state.name} joined the world.`,
          color: '#93c5fd',
          timestamp: Date.now(),
          system: true,
        };
        room.chatHistory.push(joinMsg);
        if (room.chatHistory.length > 100) room.chatHistory.shift();
        broadcast(room, { type: 'chat', message: joinMsg });
        return;
      }

      if (!activeRoom || !playerId) return;
      const entry = activeRoom.players.get(playerId);
      if (!entry) return;
      const now = Date.now();

      // Basic rate limiting window (anti-spam / anti-cheat)
      if (now - entry.state.windowStart > 1000) {
        entry.state.windowStart = now;
        entry.state.actionCountWindow = 0;
      }

      if (type === 'move') {
        const dt = Math.max(10, now - entry.state.lastMoveAt);
        const nx = Number(msg.x);
        const ny = Number(msg.y);
        const nz = Number(msg.z);
        if (!isFiniteCoord(nx) || !isFiniteCoord(ny, 512) || !isFiniteCoord(nz)) return;

        // Basic anti-cheat: cap teleport speed unless far spawn snap
        const dx = nx - entry.state.x;
        const dy = ny - entry.state.y;
        const dz = nz - entry.state.z;
        const dist = Math.hypot(dx, dy, dz);
        const maxAllowedDist = (dt / 1000) * 48 + 4; // generous for creative flight & lag
        if (dist > maxAllowedDist && dt < 2000) {
          // Gently accept only small snaps to avoid desync; ignore blatant speedhacks
          return;
        }

        entry.state.x = nx;
        entry.state.y = ny;
        entry.state.z = nz;
        entry.state.yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : entry.state.yaw;
        entry.state.pitch = Number.isFinite(Number(msg.pitch)) ? Number(msg.pitch) : entry.state.pitch;
        entry.state.heldItemId = sanitizeText(msg.heldItemId || entry.state.heldItemId, 40);
        entry.state.sneaking = Boolean(msg.sneaking);
        entry.state.swinging = Boolean(msg.swinging);
        entry.state.health = Number.isFinite(Number(msg.health))
          ? Math.max(0, Math.min(20, Number(msg.health)))
          : entry.state.health;
        entry.state.lastMoveAt = now;

        broadcast(
          activeRoom,
          {
            type: 'player:move',
            id: playerId,
            x: entry.state.x,
            y: entry.state.y,
            z: entry.state.z,
            yaw: entry.state.yaw,
            pitch: entry.state.pitch,
            heldItemId: entry.state.heldItemId,
            sneaking: entry.state.sneaking,
            swinging: entry.state.swinging,
            health: entry.state.health,
          },
          playerId,
        );
        return;
      }

      if (type === 'block:set') {
        entry.state.actionCountWindow++;
        if (entry.state.actionCountWindow > 25) return; // rate limit

        const x = Math.floor(Number(msg.x));
        const y = Math.floor(Number(msg.y));
        const z = Math.floor(Number(msg.z));
        const blockId = Math.floor(Number(msg.blockId));
        const meta = Math.floor(Number(msg.meta) || 0);

        if (!isFiniteCoord(x) || !isFiniteCoord(z) || y < 0 || y >= 128) return;
        if (!Number.isFinite(blockId) || blockId < 0 || blockId > 255) return;

        // Basic reach check (18 blocks generous allowance for creative/lag)
        const reach = Math.hypot(x + 0.5 - entry.state.x, y + 0.5 - entry.state.y, z + 0.5 - entry.state.z);
        if (reach > 24) return;

        const key = `${x},${y},${z}`;
        const mutation: BlockMutation = {
          x,
          y,
          z,
          blockId,
          meta,
          by: entry.state.name,
          ts: now,
        };
        if (activeRoom.blockDeltas.size < 25000 || activeRoom.blockDeltas.has(key)) {
          activeRoom.blockDeltas.set(key, mutation);
        }

        broadcast(activeRoom, { type: 'block:set', ...mutation });
        return;
      }

      if (type === 'chat') {
        const text = sanitizeText(msg.text, 240);
        if (!text) return;
        entry.state.actionCountWindow++;
        if (entry.state.actionCountWindow > 6) return;

        // Admin slash commands for real server administration
        if (text.startsWith('/') && entry.state.role === 'admin') {
          const parts = text.slice(1).split(/\s+/);
          const cmd = parts[0].toLowerCase();
          if (cmd === 'weather' && ['clear', 'rain', 'storm', 'snow', 'fog', 'dust'].includes(parts[1])) {
            activeRoom.weather = parts[1] as RoomState['weather'];
            broadcast(activeRoom, { type: 'env', weather: activeRoom.weather, worldTime: activeRoom.worldTime });
            const sysMsg: ChatMessage = {
              id: randomUUID(),
              sender: 'Server',
              text: `${entry.state.name} set weather to ${activeRoom.weather}.`,
              color: '#facc15',
              timestamp: now,
              system: true,
            };
            activeRoom.chatHistory.push(sysMsg);
            broadcast(activeRoom, { type: 'chat', message: sysMsg });
            return;
          }
          if (cmd === 'time' && ['day', 'noon', 'sunset', 'night'].includes(parts[1])) {
            const presets: Record<string, number> = { day: 0.28, noon: 0.5, sunset: 0.74, night: 0.02 };
            activeRoom.worldTime = presets[parts[1]];
            broadcast(activeRoom, { type: 'env', weather: activeRoom.weather, worldTime: activeRoom.worldTime });
            const sysMsg: ChatMessage = {
              id: randomUUID(),
              sender: 'Server',
              text: `${entry.state.name} set time to ${parts[1]}.`,
              color: '#facc15',
              timestamp: now,
              system: true,
            };
            activeRoom.chatHistory.push(sysMsg);
            broadcast(activeRoom, { type: 'chat', message: sysMsg });
            return;
          }
        }

        const chatMsg: ChatMessage = {
          id: randomUUID(),
          sender: entry.state.name,
          text,
          color: entry.state.color,
          timestamp: now,
        };
        activeRoom.chatHistory.push(chatMsg);
        if (activeRoom.chatHistory.length > 100) activeRoom.chatHistory.shift();
        broadcast(activeRoom, { type: 'chat', message: chatMsg });
        return;
      }

      if (type === 'env' && entry.state.role === 'admin') {
        const w = String(msg.weather || '');
        if (['clear', 'rain', 'storm', 'snow', 'fog', 'dust'].includes(w)) {
          activeRoom.weather = w as RoomState['weather'];
        }
        if (Number.isFinite(Number(msg.worldTime))) {
          activeRoom.worldTime = ((Number(msg.worldTime) % 1) + 1) % 1;
        }
        broadcast(activeRoom, { type: 'env', weather: activeRoom.weather, worldTime: activeRoom.worldTime });
      }
    });

    ws.on('close', () => {
      if (activeRoom && playerId && activeRoom.players.has(playerId)) {
        const leaver = activeRoom.players.get(playerId)?.state;
        activeRoom.players.delete(playerId);
        broadcast(activeRoom, { type: 'player:leave', id: playerId });
        if (leaver) {
          const leaveMsg: ChatMessage = {
            id: randomUUID(),
            sender: 'Server',
            text: `${leaver.name} left the world.`,
            color: '#94a3b8',
            timestamp: Date.now(),
            system: true,
          };
          activeRoom.chatHistory.push(leaveMsg);
          if (activeRoom.chatHistory.length > 100) activeRoom.chatHistory.shift();
          broadcast(activeRoom, { type: 'chat', message: leaveMsg });
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Aethercraft server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
