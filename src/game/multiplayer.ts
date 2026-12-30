import { ChatMessage, MultiplayerRoomInfo, RemotePlayer, WeatherType } from './types';

export interface MultiplayerCallbacks {
  onConnect: (selfId: string, role: 'admin' | 'member', room: { id: string; name: string; seed: number; weather: WeatherType; worldTime: number; addons?: string[] }) => void;
  onDisconnect: () => void;
  onPlayersSync: (players: RemotePlayer[]) => void;
  onPlayerJoin: (player: RemotePlayer) => void;
  onPlayerMove: (id: string, data: Partial<RemotePlayer>) => void;
  onPlayerLeave: (id: string) => void;
  onBlockDelta: (x: number, y: number, z: number, blockId: number) => void;
  onChatHistory: (messages: ChatMessage[]) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onEnv: (weather: WeatherType, worldTime: number) => void;
  onError: (msg: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerCallbacks;
  private selfId: string | null = null;
  private roomId = 'global-hub';
  private playerName = 'Explorer';
  private playerColor = '#4ade80';
  private reconnectTimer: number | null = null;
  private manualClose = false;
  private lastSendAt = 0;

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  get id(): string | null {
    return this.selfId;
  }

  async fetchRooms(): Promise<MultiplayerRoomInfo[]> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: MultiplayerRoomInfo[] };
      return data.rooms ?? [];
    } catch {
      return [];
    }
  }

  async createRoom(name: string, seed?: number, addons?: string[]): Promise<MultiplayerRoomInfo | null> {
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, seed, addons }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { room?: MultiplayerRoomInfo };
      return data.room ?? null;
    } catch {
      return null;
    }
  }

  connect(roomId: string, playerName: string, playerColor: string, spawn: { x: number; y: number; z: number }, seed?: number) {
    this.disconnect();
    this.manualClose = false;
    this.roomId = roomId;
    this.playerName = playerName || 'Explorer';
    this.playerColor = playerColor || '#4ade80';

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      this.ws = new WebSocket(url);
    } catch (e) {
      this.cb.onError(`WebSocket error: ${e instanceof Error ? e.message : 'connection failed'}`);
      return;
    }

    this.ws.onopen = () => {
      this.ws?.send(
        JSON.stringify({
          type: 'join',
          roomId: this.roomId,
          name: this.playerName,
          color: this.playerColor,
          x: spawn.x,
          y: spawn.y,
          z: spawn.z,
          seed,
        }),
      );
    };

    this.ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const type = String(msg.type || '');
      if (type === 'init') {
        this.selfId = String(msg.selfId);
        const room = msg.room as { id: string; name: string; seed: number; weather: WeatherType; worldTime: number };
        this.cb.onConnect(this.selfId, msg.role === 'admin' ? 'admin' : 'member', room);
        const others = ((msg.players as RemotePlayer[]) || []).filter((p) => p.id !== this.selfId);
        this.cb.onPlayersSync(others);
        this.cb.onChatHistory((msg.chatHistory as ChatMessage[]) || []);
        const deltas = (msg.blockDeltas as { x: number; y: number; z: number; blockId: number }[]) || [];
        for (const d of deltas) {
          this.cb.onBlockDelta(d.x, d.y, d.z, d.blockId);
        }
      } else if (type === 'player:join') {
        const p = msg.player as RemotePlayer;
        if (p && p.id !== this.selfId) this.cb.onPlayerJoin(p);
      } else if (type === 'player:move') {
        const id = String(msg.id);
        if (id !== this.selfId) {
          this.cb.onPlayerMove(id, msg as Partial<RemotePlayer>);
        }
      } else if (type === 'player:leave') {
        this.cb.onPlayerLeave(String(msg.id));
      } else if (type === 'block:set') {
        this.cb.onBlockDelta(Number(msg.x), Number(msg.y), Number(msg.z), Number(msg.blockId));
      } else if (type === 'chat') {
        this.cb.onChatMessage(msg.message as ChatMessage);
      } else if (type === 'env') {
        this.cb.onEnv(msg.weather as WeatherType, Number(msg.worldTime));
      } else if (type === 'error') {
        this.cb.onError(String(msg.message || 'Server error'));
      }
    };

    this.ws.onclose = () => {
      this.selfId = null;
      this.cb.onDisconnect();
      if (!this.manualClose) {
        this.reconnectTimer = window.setTimeout(() => {
          this.connect(this.roomId, this.playerName, this.playerColor, spawn, seed);
        }, 4000);
      }
    };

    this.ws.onerror = () => {
      this.cb.onError('Lost connection to multiplayer server.');
    };
  }

  disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.selfId = null;
  }

  sendMove(state: { x: number; y: number; z: number; yaw: number; pitch: number; heldItemId: string; sneaking: boolean; swinging: boolean; health: number; dimension?: string }) {
    if (!this.connected) return;
    const now = performance.now();
    if (now - this.lastSendAt < 55) return; // ~18Hz throttle
    this.lastSendAt = now;
    this.ws?.send(JSON.stringify({ type: 'move', ...state }));
  }

  sendBlockSet(x: number, y: number, z: number, blockId: number) {
    if (!this.connected) return;
    this.ws?.send(JSON.stringify({ type: 'block:set', x, y, z, blockId }));
  }

  sendChat(text: string) {
    if (!this.connected) return;
    this.ws?.send(JSON.stringify({ type: 'chat', text }));
  }

  sendEnv(weather: WeatherType, worldTime: number) {
    if (!this.connected) return;
    this.ws?.send(JSON.stringify({ type: 'env', weather, worldTime }));
  }
}
