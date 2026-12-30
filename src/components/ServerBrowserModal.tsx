import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  Globe,
  Layers,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  findAdapter,
  inspectJavaModArchive,
  PROTOCOL_ADAPTERS,
  SEED_VERSION_PROFILES,
} from '../game/mc/adapters';
import {
  exportCommunityListJson,
  fetchServerResourcePack,
  JavaBridgeClient,
  loadSavedServers,
  mergeDefaultServers,
  parseCommunityListJson,
  pingMinecraftServer,
  probeRakNetServer,
  saveSavedServers,
} from '../game/mc/client';
import {
  BridgeStatusEvent,
  JavaModInspection,
  RakNetProbeResult,
  ResourcePackOffer,
  SavedServer,
  ServerPingResult,
} from '../game/mc/types';
import { triggerDownload } from '../game/storage';
import { MultiplayerRoomInfo } from '../game/types';

interface ServerBrowserModalProps {
  defaultUsername: string;
  liveRooms?: MultiplayerRoomInfo[];
  onRefreshLiveRooms?: () => void;
  onJoinLiveRoom?: (roomId: string, name: string, seed: number) => void;
  onClose: () => void;
  onOpenPrivateRooms: () => void;
  onInstallResourcePack: (file: File) => Promise<void>;
  onLaunchSeedWorld: (name: string, seed: number, profileId: string) => void;
}

type BrowserTab = 'servers' | 'diagnostics' | 'seed_mods' | 'auth' | 'adapters';

export const ServerBrowserModal: React.FC<ServerBrowserModalProps> = ({
  defaultUsername,
  liveRooms = [],
  onRefreshLiveRooms,
  onJoinLiveRoom,
  onClose,
  onOpenPrivateRooms,
  onInstallResourcePack,
  onLaunchSeedWorld,
}) => {
  const [tab, setTab] = useState<BrowserTab>('servers');
  useEffect(() => {
    onRefreshLiveRooms?.();
  }, [onRefreshLiveRooms]);
  const [servers, setServers] = useState<SavedServer[]>(() => loadSavedServers());
  const [pings, setPings] = useState<Record<string, ServerPingResult>>({});
  const [pingingIds, setPingingIds] = useState<Set<string>>(new Set());
  const [raknetProbes, setRaknetProbes] = useState<Record<string, RakNetProbeResult>>({});

  // Search & Filters
  const [search, setSearch] = useState('');
  const [editionFilter, setEditionFilter] = useState<'all' | 'java' | 'bedrock'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  // Add Server / Direct Connect Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newHost, setNewHost] = useState('');
  const [newPort, setNewPort] = useState('25565');
  const [newEdition, setNewEdition] = useState<'java' | 'bedrock'>('java');
  const [newGameMode, setNewGameMode] = useState('');
  const [connectUsername, setConnectUsername] = useState(defaultUsername || 'Explorer');

  // Selected Diagnostics & Live Bridge State
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [bridgeEvents, setBridgeEvents] = useState<BridgeStatusEvent[]>([]);
  const [bridgeChat, setBridgeChat] = useState<{ sender: string; text: string }[]>([]);
  const [bridgeChatInput, setBridgeChatInput] = useState('');
  const [bridgeActive, setBridgeActive] = useState(false);
  const [packetStats, setPacketStats] = useState({ count: 0, compression: null as number | null });
  const [packOffers, setPackOffers] = useState<ResourcePackOffer[]>([]);
  const [manualPackUrl, setManualPackUrl] = useState('');
  const [manualPackSha1, setManualPackSha1] = useState('');
  const [packBusy, setPackBusy] = useState(false);
  const [packStatusMsg, setPackStatusMsg] = useState('');
  const bridgeRef = useRef<JavaBridgeClient | null>(null);
  const communityFileRef = useRef<HTMLInputElement>(null);
  const modFileRef = useRef<HTMLInputElement>(null);

  // Seed & Mod Lab
  const [seedInput, setSeedInput] = useState('20260719');
  const [seedWorldName, setSeedWorldName] = useState('Matched Seed World');
  const [seedProfileId, setSeedProfileId] = useState(SEED_VERSION_PROFILES[0].id);
  const [modReport, setModReport] = useState<JavaModInspection | null>(null);
  const [modError, setModError] = useState('');

  // Persist server list helper
  const updateServers = (next: SavedServer[]) => {
    setServers(next);
    saveSavedServers(next);
  };

  const handlePingOne = async (srv: SavedServer) => {
    setPingingIds((prev) => new Set(prev).add(srv.id));
    try {
      const res = await pingMinecraftServer(srv.host, srv.port, srv.edition);
      setPings((prev) => ({ ...prev, [srv.id]: res }));
    } catch (err) {
      setPings((prev) => ({
        ...prev,
        [srv.id]: {
          online: false,
          edition: srv.edition,
          host: srv.host,
          resolvedIp: '',
          port: srv.port,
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
          error: err instanceof Error ? err.message : 'Ping error',
          checkedAt: Date.now(),
        },
      }));
    } finally {
      setPingingIds((prev) => {
        const n = new Set(prev);
        n.delete(srv.id);
        return n;
      });
    }
  };

  const handleRefreshAll = async () => {
    await Promise.all(servers.map((s) => handlePingOne(s)));
  };

  const handleAddServer = (e: React.FormEvent) => {
    e.preventDefault();
    const host = newHost.trim();
    if (!host) return;
    const defaultPort = newEdition === 'bedrock' ? 19132 : 25565;
    const port = Math.max(1, Math.min(65535, parseInt(newPort, 10) || defaultPort));
    const entry: SavedServer = {
      id: `srv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: newName.trim() || host,
      host,
      port,
      edition: newEdition,
      favorite: false,
      addedAt: Date.now(),
      gameModeTag: newGameMode.trim() || undefined,
    };
    const next = [entry, ...servers];
    updateServers(next);
    setShowAddForm(false);
    setNewName('');
    setNewHost('');
    setNewGameMode('');
    handlePingOne(entry);
  };

  const handleConnectServer = async (srv: SavedServer) => {
    setSelectedServerId(srv.id);
    setTab('diagnostics');
    const updated = servers.map((x) => (x.id === srv.id ? { ...x, lastJoinedAt: Date.now() } : x));
    updateServers(updated);

    let ping = pings[srv.id];
    if (!ping) {
      await handlePingOne(srv);
    }

    if (srv.edition === 'bedrock') {
      setBridgeEvents([
        { phase: 'connecting', detail: `Sending real UDP RakNet Open Connection Request 1 to ${srv.host}:${srv.port}...`, timestamp: Date.now() },
      ]);
      try {
        const probe = await probeRakNetServer(srv.host, srv.port);
        setRaknetProbes((prev) => ({ ...prev, [srv.id]: probe }));
        setBridgeEvents((prev) => [
          ...prev,
          {
            phase: probe.ok ? 'auth_required' : 'error',
            detail: probe.ok
              ? `${probe.message} Joining encrypted Bedrock worlds requires Xbox Live / PlayFab authentication tokens.`
              : probe.message,
            timestamp: Date.now(),
          },
        ]);
      } catch (err) {
        setBridgeEvents((prev) => [
          ...prev,
          { phase: 'error', detail: err instanceof Error ? err.message : 'RakNet probe failed', timestamp: Date.now() },
        ]);
      }
      return;
    }

    // Java Edition: Open real TCP session through /ws-mc WebSocket bridge
    bridgeRef.current?.disconnect();
    setBridgeEvents([]);
    setBridgeChat([]);
    setPackOffers([]);
    setPacketStats({ count: 0, compression: null });
    setBridgeActive(true);

    const client = new JavaBridgeClient({
      onStatus: (ev) => {
        setBridgeEvents((prev) => [...prev.slice(-30), ev]);
        if (ev.phase === 'disconnected' || ev.phase === 'error' || ev.phase === 'auth_required') {
          setBridgeActive(false);
        }
      },
      onChat: (sender, text) => {
        setBridgeChat((prev) => [...prev.slice(-40), { sender, text }]);
      },
      onResourcePackOffer: (offer) => {
        setPackOffers((prev) => [...prev.filter((o) => o.url !== offer.url), offer]);
      },
      onServerEvent: (kind, data) => {
        if (kind === 'compression') {
          setPacketStats((s) => ({ ...s, compression: Number(data.threshold ?? 0) }));
        } else if (kind === 'packet') {
          setPacketStats((s) => ({ ...s, count: s.count + 1 }));
        }
      },
      onClose: () => setBridgeActive(false),
    });
    bridgeRef.current = client;
    const proto = ping?.protocolVersion ?? 767;
    client.connect(srv.host, srv.port, connectUsername.trim() || 'Explorer', proto);
  };

  const handleDownloadPack = async (url: string, sha1?: string) => {
    if (!url.trim()) return;
    setPackBusy(true);
    setPackStatusMsg('Downloading & verifying resource pack...');
    try {
      const file = await fetchServerResourcePack(url.trim(), sha1?.trim() || undefined);
      await onInstallResourcePack(file);
      setPackStatusMsg(`Installed "${file.name}" into PBR texture atlas & pack list.`);
    } catch (err) {
      setPackStatusMsg(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setPackBusy(false);
    }
  };

  const filteredServers = useMemo(() => {
    return servers.filter((s) => {
      if (editionFilter !== 'all' && s.edition !== editionFilter) return false;
      if (favoritesOnly && !s.favorite) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const motd = pings[s.id]?.motd?.toLowerCase() ?? '';
        return s.name.toLowerCase().includes(q) || s.host.toLowerCase().includes(q) || motd.includes(q);
      }
      return true;
    });
  }, [servers, editionFilter, favoritesOnly, search, pings]);

  const selectedServer = servers.find((s) => s.id === selectedServerId) ?? null;
  const selectedPing = selectedServer ? pings[selectedServer.id] : null;
  const selectedAdapter = selectedPing ? findAdapter(selectedPing.edition, selectedPing.protocolVersion) : undefined;
  const selectedProbe = selectedServer ? raknetProbes[selectedServer.id] : undefined;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/84 safe-pad-modal">
      <div className="w-full max-w-5xl max-h-[92dvh] flex flex-col bg-[#10161c] border border-white/14 rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-semibold text-white leading-tight">Universal Minecraft Server Browser</h2>
              <p className="text-[11px] text-slate-400">Real Java TCP & Bedrock RakNet UDP ping, diagnostics & protocol bridge</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenPrivateRooms}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
            >
              SS Craft Rooms
            </button>
            <button
              type="button"
              onClick={() => {
                bridgeRef.current?.disconnect();
                onClose();
              }}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              aria-label="Close server browser"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 px-5 py-2 border-b border-white/8 bg-black/25">
          {(
            [
              { id: 'servers', label: `Servers (${servers.length})` },
              { id: 'diagnostics', label: 'Diagnostics & Bridge' },
              { id: 'seed_mods', label: 'Seed & Mod Lab' },
              { id: 'auth', label: 'Accounts & Security' },
              { id: 'adapters', label: 'Protocol Adapters' },
            ] as { id: BrowserTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'servers' && (
            <>
              {/* Instant-Play Live SS Craft Multiplayer Worlds */}
              {onJoinLiveRoom && (
                <div className="rounded-xl border border-cyan-400/35 bg-[#0a1720] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      <div>
                        <h3 className="text-sm font-semibold text-white">Live Playable Worlds — Instant Join (PC &amp; Mobile)</h3>
                        <p className="text-[11px] text-cyan-200/75">Real-time synced multiplayer rooms with zero Microsoft login required.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRefreshLiveRooms?.()}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-lg border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Refresh Rooms
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(liveRooms.length > 0
                      ? liveRooms
                      : [
                          { id: 'global-hub', name: 'Aether Valley Survival', seed: 20260719, playerCount: 0, maxPlayers: 24 },
                          { id: 'neon-smp', name: 'Neon Frontier SMP', seed: 77889911, playerCount: 0, maxPlayers: 24 },
                          { id: 'creative-lab', name: 'Skyline Builders (Creative)', seed: 44019283, playerCount: 0, maxPlayers: 24 },
                          { id: 'boss-arena', name: 'Void Citadel Arena', seed: 90124455, playerCount: 0, maxPlayers: 24 },
                        ]
                    ).map((room) => (
                      <div
                        key={room.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-lg border border-cyan-400/20 bg-[#0f202c]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-white truncate">{room.name}</div>
                          <div className="flex items-center gap-2 text-[11px] font-mono text-cyan-200/75 mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              LIVE
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              {room.playerCount}/{room.maxPlayers}
                            </span>
                            <span className="text-slate-400 truncate">#{room.seed}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinLiveRoom(room.id, room.name, room.seed)}
                          className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-[#04131c] text-xs font-bold cursor-pointer transition-colors"
                        >
                          <Play className="w-3.5 h-3.5" /> Play Now
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Honest Notice About External Online-Mode Servers */}
              <div className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-400/30 bg-amber-500/10 text-[11px] text-amber-100/90">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-200">External Minecraft Servers (Hypixel, Hive, CubeCraft, etc.):</strong> Live ping, MOTD &amp; protocol analysis work here. Official online-mode servers require Microsoft / Xbox Live OAuth encryption and cannot be joined directly from a browser without external authentication — use <strong className="text-cyan-300">Live Playable Worlds</strong> above to play multiplayer instantly, or connect to offline-mode Java LAN servers via the Bridge.
                </div>
              </div>

              {/* Toolbar */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search saved servers or MOTD..."
                    className="w-full bg-black/45 border border-white/12 rounded-lg pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <select
                  value={editionFilter}
                  onChange={(e) => setEditionFilter(e.target.value as 'all' | 'java' | 'bedrock')}
                  className="bg-black/45 border border-white/12 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  <option value="all">All Editions</option>
                  <option value="java">Java Edition</option>
                  <option value="bedrock">Bedrock Edition</option>
                </select>
                <button
                  type="button"
                  onClick={() => setFavoritesOnly((v) => !v)}
                  className={`px-2.5 py-2 text-xs rounded-lg border cursor-pointer ${favoritesOnly ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-white/12 bg-black/45 text-slate-300'}`}
                >
                  Favorites
                </button>
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Server
                </button>
              </div>

              {/* Add / Direct Connect Form */}
              {showAddForm && (
                <form onSubmit={handleAddServer} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-4 rounded-xl border border-emerald-500/35 bg-black/35">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Server Name (optional)"
                    className="sm:col-span-3 bg-black/55 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    value={newHost}
                    onChange={(e) => setNewHost(e.target.value)}
                    placeholder="IP or Domain (e.g. play.example.net)"
                    className="sm:col-span-4 bg-black/55 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={newPort}
                    onChange={(e) => setNewPort(e.target.value)}
                    placeholder="Port"
                    className="sm:col-span-1 bg-black/55 border border-white/12 rounded-lg px-2 py-2 text-xs text-white font-mono"
                  />
                  <select
                    value={newEdition}
                    onChange={(e) => {
                      const ed = e.target.value as 'java' | 'bedrock';
                      setNewEdition(ed);
                      setNewPort(ed === 'bedrock' ? '19132' : '25565');
                    }}
                    className="sm:col-span-2 bg-black/55 border border-white/12 rounded-lg px-2 py-2 text-xs text-white"
                  >
                    <option value="java">Java (TCP)</option>
                    <option value="bedrock">Bedrock (UDP)</option>
                  </select>
                  <button
                    type="submit"
                    className="sm:col-span-2 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white rounded-lg cursor-pointer"
                  >
                    Save & Ping
                  </button>
                  <input
                    value={newGameMode}
                    onChange={(e) => setNewGameMode(e.target.value)}
                    placeholder="Game mode tag (optional, e.g. Survival, SMP)"
                    className="sm:col-span-6 bg-black/55 border border-white/12 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <input
                    value={connectUsername}
                    onChange={(e) => setConnectUsername(e.target.value)}
                    placeholder="Username for login"
                    className="sm:col-span-6 bg-black/55 border border-white/12 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                </form>
              )}

              {/* Community List Import / Export */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>12 real public Java & Bedrock server addresses are pre-loaded. Click <strong className="text-slate-200">Refresh</strong> to ping live status & player counts.</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateServers(mergeDefaultServers(servers))}
                    className="flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 cursor-pointer"
                  >
                    <Globe className="w-3 h-3" /> Load Presets
                  </button>
                  <input
                    ref={communityFileRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const imported = parseCommunityListJson(await f.text());
                        updateServers([...imported, ...servers]);
                      } catch {
                        // ignore invalid json
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => communityFileRef.current?.click()}
                    className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" /> Import List JSON
                  </button>
                  <button
                    type="button"
                    disabled={servers.length === 0}
                    onClick={() => {
                      const json = exportCommunityListJson(servers);
                      triggerDownload(new Blob([json], { type: 'application/json' }), 'minecraft-servers.json');
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded border border-white/12 bg-white/5 hover:bg-white/10 text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Export List
                  </button>
                </div>
              </div>

              {/* Server List */}
              {filteredServers.length === 0 ? (
                <div className="text-center py-14 rounded-xl border border-dashed border-white/15 bg-black/20">
                  <Server className="w-9 h-9 text-slate-500 mx-auto mb-3" />
                  <p className="text-sm font-medium text-white">No servers added yet</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    Click <strong className="text-emerald-300">Load Presets</strong> to restore 12 real Java & Bedrock public servers, or <strong className="text-emerald-300">Add Server</strong> to enter your own IP or domain.
                  </p>
                  <button
                    type="button"
                    onClick={() => updateServers(mergeDefaultServers(servers))}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" /> Load Public Servers (12)
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredServers.map((srv) => {
                    const p = pings[srv.id];
                    const busy = pingingIds.has(srv.id);
                    return (
                      <div
                        key={srv.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-white/12 bg-[#161e26]"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="w-12 h-12 rounded-lg bg-black/50 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                            {p?.iconDataUrl ? (
                              <img src={p.iconDataUrl} alt={srv.name} className="w-full h-full object-cover" />
                            ) : (
                              <Server className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-white truncate">{srv.name}</span>
                              <span className="text-[11px] font-mono uppercase text-slate-400">{srv.edition}</span>
                              {srv.gameModeTag && <span className="text-[11px] text-emerald-300">{srv.gameModeTag}</span>}
                              {p?.online && (
                                <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                                  {p.latencyMs}ms · {p.playersOnline ?? '?'}/{p.playersMax ?? '?'}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-slate-400 truncate">
                              {srv.host}:{srv.port}
                              {p?.versionName && p.online ? ` · ${p.versionName} (proto ${p.protocolVersion ?? '?'})` : ''}
                            </div>
                            {busy ? (
                              <div className="text-xs text-sky-300 mt-1 flex items-center gap-1.5">
                                <Loader2 className="w-3 h-3 animate-spin" /> Pinging server...
                              </div>
                            ) : p?.online ? (
                              <p className="text-xs text-slate-200 mt-1 truncate">{p.motd || 'Online (no description)'}</p>
                            ) : p ? (
                              <p className="text-xs text-rose-300 mt-1 truncate">{p.error || 'Offline / Unreachable'}</p>
                            ) : (
                              <p className="text-xs text-slate-500 mt-1">Not pinged yet</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateServers(servers.map((x) => (x.id === srv.id ? { ...x, favorite: !x.favorite } : x)))}
                            className={`p-2 rounded-lg border cursor-pointer ${srv.favorite ? 'border-amber-400/50 text-amber-300 bg-amber-500/10' : 'border-white/10 text-slate-400 hover:text-white'}`}
                            title="Favorite"
                          >
                            <Star className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePingOne(srv)}
                            className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                            title="Ping server"
                          >
                            {p?.online ? <Wifi className="w-4 h-4 text-emerald-400" /> : <WifiOff className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedServerId(srv.id);
                              setTab('diagnostics');
                            }}
                            className="px-3 py-2 rounded-lg border border-white/12 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
                          >
                            Analyze
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConnectServer(srv)}
                            className="flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" /> Connect
                          </button>
                          <button
                            type="button"
                            onClick={() => updateServers(servers.filter((x) => x.id !== srv.id))}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            title="Remove server"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'diagnostics' && (
            <div className="space-y-4">
              {selectedServer ? (
                <div className="p-4 rounded-xl border border-white/12 bg-black/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">{selectedServer.name} ({selectedServer.host}:{selectedServer.port})</h3>
                      <p className="text-xs text-slate-400">
                        Edition: {selectedServer.edition.toUpperCase()}
                        {selectedPing?.protocolVersion ? ` · Protocol ${selectedPing.protocolVersion}` : ''}
                        {selectedAdapter ? ` · Adapter ${selectedAdapter.id} (${selectedAdapter.versionRange})` : ''}
                        {selectedPing?.srvUsed ? ' · SRV resolved' : ''}
                      </p>
                    </div>
                    {bridgeActive && (
                      <button
                        type="button"
                        onClick={() => bridgeRef.current?.disconnect()}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                  {selectedPing?.warnings && selectedPing.warnings.length > 0 && (
                    <div className="space-y-1 pt-2 border-t border-white/10">
                      {selectedPing.warnings.map((w, i) => (
                        <p key={i} className="text-xs text-amber-200 flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {w}
                        </p>
                      ))}
                    </div>
                  )}
                  {selectedProbe && (
                    <div className="text-xs text-sky-200 pt-2 border-t border-white/10">
                      RakNet Probe: {selectedProbe.message} ({selectedProbe.latencyMs}ms)
                    </div>
                  )}
                  <div className="flex flex-wrap gap-4 text-[11px] font-mono tabular-nums text-slate-300 pt-2 border-t border-white/10">
                    <span>Packets received: {packetStats.count}</span>
                    <span>Compression: {packetStats.compression === null ? 'none' : `${packetStats.compression}B`}</span>
                    <span>Resource pack offers: {packOffers.length}</span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-white/10 bg-black/25 text-xs text-slate-400">
                  Select any server from the Servers tab and click <strong>Analyze</strong> or <strong>Connect</strong> to inspect live handshake, encryption, compression, and resource-pack diagnostics.
                </div>
              )}

              {/* Live Connection Log */}
              <div className="rounded-xl border border-white/12 bg-black/40 p-3.5 space-y-1.5 max-h-48 overflow-y-auto">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" /> Protocol Session Log
                </div>
                {bridgeEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">No active connection log yet.</p>
                ) : (
                  bridgeEvents.map((ev, i) => (
                    <div key={i} className="text-xs font-mono">
                      <span className={ev.phase === 'error' ? 'text-rose-400' : ev.phase === 'auth_required' ? 'text-amber-300' : ev.phase === 'play' ? 'text-emerald-400' : 'text-sky-300'}>
                        [{ev.phase}]
                      </span>{' '}
                      <span className="text-slate-200">{ev.detail}</span>
                    </div>
                  ))
                )}
              </div>

              {/* Bridge Chat (when connected to offline/LAN Java Play stream) */}
              {bridgeActive && (
                <div className="rounded-xl border border-white/12 bg-black/40 overflow-hidden">
                  <div className="max-h-32 overflow-y-auto p-3 space-y-1 text-xs">
                    {bridgeChat.length === 0 ? (
                      <span className="text-slate-500">Send a chat message or /command to the connected Java server.</span>
                    ) : (
                      bridgeChat.map((m, i) => (
                        <div key={i}><strong className="text-emerald-300">{m.sender}:</strong> {m.text}</div>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!bridgeChatInput.trim()) return;
                      bridgeRef.current?.sendChat(bridgeChatInput.trim());
                      setBridgeChatInput('');
                    }}
                    className="flex border-t border-white/10"
                  >
                    <input
                      value={bridgeChatInput}
                      onChange={(e) => setBridgeChatInput(e.target.value)}
                      placeholder="Send chat / command..."
                      className="flex-1 bg-transparent px-3 py-2 text-xs text-white focus:outline-none"
                    />
                    <button type="submit" className="px-4 py-2 bg-emerald-600 text-xs font-semibold text-white cursor-pointer">Send</button>
                  </form>
                </div>
              )}

              {/* Server Resource Pack Downloader & SHA-1 Validator */}
              <div className="p-4 rounded-xl border border-white/12 bg-black/30 space-y-3">
                <div className="text-xs font-semibold text-white">Server Resource-Pack Downloader & Validator</div>
                {packOffers.map((offer) => (
                  <div key={offer.url} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-amber-400/30 bg-amber-950/20 text-xs">
                    <div className="min-w-0">
                      <div className="text-amber-200 font-medium truncate">{offer.url}</div>
                      <div className="text-[11px] text-slate-400">
                        {offer.required ? 'Required by server' : 'Optional'} {offer.hash ? `· SHA-1 ${offer.hash.slice(0, 12)}...` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={packBusy}
                      onClick={() => handleDownloadPack(offer.url, offer.hash)}
                      className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold shrink-0 cursor-pointer"
                    >
                      Download & Activate
                    </button>
                  </div>
                ))}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    value={manualPackUrl}
                    onChange={(e) => setManualPackUrl(e.target.value)}
                    placeholder="https://example.com/resource-pack.zip"
                    className="sm:col-span-6 bg-black/50 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={manualPackSha1}
                    onChange={(e) => setManualPackSha1(e.target.value)}
                    placeholder="Optional SHA-1 (40 hex)"
                    className="sm:col-span-3 bg-black/50 border border-white/12 rounded-lg px-3 py-2 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    disabled={packBusy || !manualPackUrl.trim()}
                    onClick={() => handleDownloadPack(manualPackUrl, manualPackSha1)}
                    className="sm:col-span-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    {packBusy ? 'Fetching...' : 'Fetch & Install'}
                  </button>
                </div>
                {packStatusMsg && <p className="text-xs text-emerald-300">{packStatusMsg}</p>}
              </div>
            </div>
          )}

          {tab === 'seed_mods' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Version-Aware Seed Compatibility */}
              <div className="p-4 rounded-xl border border-white/12 bg-black/30 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Layers className="w-4 h-4 text-emerald-400" /> Version-Aware Seed Launcher
                </div>
                <input
                  value={seedWorldName}
                  onChange={(e) => setSeedWorldName(e.target.value)}
                  placeholder="World Name"
                  className="w-full bg-black/50 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                />
                <input
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  placeholder="Numeric or text seed"
                  className="w-full bg-black/50 border border-white/12 rounded-lg px-3 py-2 text-xs font-mono text-white"
                />
                <div className="space-y-2">
                  {SEED_VERSION_PROFILES.map((prof) => (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => setSeedProfileId(prof.id)}
                      className={`w-full text-left p-3 rounded-lg border text-xs cursor-pointer ${
                        seedProfileId === prof.id ? 'border-emerald-400 bg-emerald-500/15' : 'border-white/10 bg-black/25'
                      }`}
                    >
                      <div className="font-semibold text-white">{prof.label}</div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{prof.parityNote}</p>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const num = Number(seedInput);
                    const hashed = Number.isFinite(num)
                      ? Math.floor(num)
                      : Array.from(seedInput).reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
                    onLaunchSeedWorld(seedWorldName.trim() || 'Seed World', hashed, seedProfileId);
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                >
                  Create Matched Seed World
                </button>
              </div>

              {/* Java Mod Ecosystem Inspector */}
              <div className="p-4 rounded-xl border border-white/12 bg-black/30 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <FileCode2 className="w-4 h-4 text-sky-400" /> Java Mod Compatibility Inspector
                </div>
                <p className="text-xs text-slate-400">
                  Inspect real Forge (`mods.toml`), Fabric (`fabric.mod.json`), NeoForge, or Resource Pack archives honestly without executing untrusted JVM bytecode.
                </p>
                <input
                  ref={modFileRef}
                  type="file"
                  accept=".jar,.zip"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setModError('');
                    try {
                      setModReport(await inspectJavaModArchive(f));
                    } catch (err) {
                      setModError(err instanceof Error ? err.message : 'Inspection failed.');
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => modFileRef.current?.click()}
                  className="w-full py-3 rounded-lg border border-dashed border-sky-400/50 bg-sky-950/20 hover:bg-sky-950/35 text-xs font-medium text-sky-200 cursor-pointer"
                >
                  Select .jar or .zip to Inspect
                </button>
                {modError && <p className="text-xs text-rose-300">{modError}</p>}
                {modReport && (
                  <div className="p-3.5 rounded-lg border border-white/10 bg-black/45 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold text-white">{modReport.name}</span>
                      <span className="font-mono uppercase text-sky-300">{modReport.loader}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      ID: {modReport.modId} · v{modReport.version} · MC {modReport.mcVersion} · Assets: {modReport.extractedAssets}
                    </div>
                    {modReport.report.map((line, i) => (
                      <p key={i} className="text-[11px] text-slate-200">• {line}</p>
                    ))}
                    <div className="text-[11px] font-medium pt-1">
                      Browser Runnable: {modReport.runnableInBrowser ? <span className="text-emerald-400">Assets usable</span> : <span className="text-amber-300">Requires JVM / Native Loader</span>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'auth' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-950/15 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                  <ShieldCheck className="w-4 h-4" /> Security & Legitimate Authentication Policy
                </div>
                <p className="text-slate-200 leading-relaxed">
                  SS Craft never stores account passwords in plain text, never bypasses Microsoft/Xbox Live authentication, and never disables server encryption, whitelists, or anti-cheat checks.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl border border-white/10 bg-black/30 space-y-2">
                  <div className="font-semibold text-white">Offline / LAN / Community Java Servers</div>
                  <p className="text-slate-400">Connect directly using a chosen player name over the live TCP WebSocket bridge (`/ws-mc`).</p>
                  <input
                    value={connectUsername}
                    onChange={(e) => setConnectUsername(e.target.value)}
                    placeholder="Player username (max 16 chars)"
                    className="w-full bg-black/50 border border-white/12 rounded-lg px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="p-4 rounded-xl border border-white/10 bg-black/30 space-y-2">
                  <div className="font-semibold text-white">Online-Mode Java & Bedrock Servers</div>
                  <p className="text-slate-400">
                    Official online-mode Java servers require Microsoft OAuth device-code auth + AES-128-CFB8 stream encryption; Bedrock servers require Xbox Live / PlayFab tokens + encrypted RakNet reliability. When detected, SS Craft honestly reports the requirement rather than spoofing authentication.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'adapters' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-400 mb-2">
                Version-aware protocol adapters matched automatically from real server ping protocol numbers.
              </p>
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-black/50 text-slate-300 border-b border-white/10">
                    <tr>
                      <th className="px-3 py-2">Adapter</th>
                      <th className="px-3 py-2">Edition</th>
                      <th className="px-3 py-2">Versions</th>
                      <th className="px-3 py-2">Proto</th>
                      <th className="px-3 py-2">Transport</th>
                      <th className="px-3 py-2">Capability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {PROTOCOL_ADAPTERS.map((a) => (
                      <tr key={a.id} className="bg-black/20">
                        <td className="px-3 py-2 font-mono text-white">{a.id}</td>
                        <td className="px-3 py-2 uppercase text-slate-300">{a.edition}</td>
                        <td className="px-3 py-2 text-slate-200">{a.versionRange}</td>
                        <td className="px-3 py-2 font-mono tabular-nums text-emerald-300">{a.protocolVersion}</td>
                        <td className="px-3 py-2 text-slate-400">{a.transport}</td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1 text-slate-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            {a.status === 'live_probe_and_bridge' ? 'Live Ping + TCP Bridge' : 'Live RakNet UDP Probe'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
