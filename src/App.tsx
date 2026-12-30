import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Camera,
  Heart,
  MessageSquare,
  Pause,
  Save,
  Settings,
  Shield,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ImportModal } from './components/ImportModal';
import { InventoryModal } from './components/InventoryModal';
import { SettingsModal } from './components/SettingsModal';
import { MultiplayerModal, WorldsModal } from './components/WorldsMultiplayerModals';
import { VoxelGameEngine } from './game/engine';
import { MultiplayerClient } from './game/multiplayer';
import { recipeBook } from './game/recipes';
import { createStarterInventory, registry } from './game/registry';
import {
  createWorldBackup,
  deletePack,
  deleteWorld,
  duplicateWorld,
  exportWorldAsZip,
  listBackups,
  listPacks,
  listWorlds,
  loadWorld,
  renameWorld,
  restoreBackup,
  savePack,
  saveWorld,
  triggerDownload,
  WorldBackupRecord,
  WorldSaveData,
} from './game/storage';
import {
  ActivePanel,
  ChatMessage,
  Difficulty,
  DimensionId,
  GameMode,
  GameSettings,
  HudSnapshot,
  ItemStack,
  MultiplayerRoomInfo,
  PackManifest,
  Recipe,
  RenderMode,
  WeatherType,
  WorldMetadata,
} from './game/types';

const DEFAULT_SETTINGS: GameSettings = {
  renderMode: 'realistic',
  preset: 'high',
  renderDistance: 4,
  shadowQuality: 'medium',
  textureQuality: 32,
  antiAliasing: true,
  anisotropicFiltering: true,
  ambientOcclusion: true,
  reflections: true,
  volumetricLighting: true,
  bloom: true,
  dynamicResolution: false,
  fogDensity: 0.011,
  exposure: 1.08,
  fpsLimit: 60,
  fov: 74,
  mouseSensitivity: 1.0,
  invertMouse: false,
  autoJump: true,
  perspective: 'first',
  soundVolume: 0.65,
  muted: false,
  uiScale: 1,
  reducedMotion: false,
  subtitles: true,
  highContrast: false,
  mobileControls: false,
  colorblindMode: 'none',
};

const INITIAL_HUD: HudSnapshot = {
  vitals: {
    health: 20,
    maxHealth: 20,
    hunger: 20,
    maxHunger: 20,
    saturation: 5,
    armor: 0,
    oxygen: 20,
    level: 1,
    xp: 0,
    x: 8,
    y: 35,
    z: 14,
    yaw: Math.PI,
    pitch: -0.1,
    biome: 'plains',
    dimension: 'overworld',
    inWater: false,
    onGround: true,
    flying: false,
    sneaking: false,
    sprinting: false,
    dead: false,
  },
  worldTime: 0.28,
  weather: 'clear',
  fps: 60,
  loadedChunks: 0,
  entityCount: 0,
  targetBlock: null,
  miningProgress: 0,
  activeSlot: 0,
  subtitle: '',
  hitFlash: 0,
  lightningFlash: 0,
  pointerLocked: false,
  mpConnected: false,
  mpPlayerCount: 0,
  mpRoomName: '',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VoxelGameEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [stationType, setStationType] = useState<Recipe['station'] | 'chest' | 'inventory'>('inventory');
  const [activeChestKey, setActiveChestKey] = useState<string>('default');

  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      const raw = localStorage.getItem('aethercraft_settings');
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mode, setMode] = useState<GameMode>('survival');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [activeWorld, setActiveWorld] = useState<WorldMetadata>({
    id: 'default_valley',
    name: 'Aether Valley',
    seed: 20260719,
    mode: 'survival',
    difficulty: 'normal',
    dimension: 'overworld',
    createdAt: Date.now(),
    lastPlayed: Date.now(),
    worldTime: 0.28,
    weather: 'clear',
    modificationCount: 0,
  });

  const [worlds, setWorlds] = useState<WorldMetadata[]>([]);
  const [backups, setBackups] = useState<WorldBackupRecord[]>([]);
  const [packs, setPacks] = useState<PackManifest[]>([]);

  // Inventory & Containers (mirrored in refs for zero-stale callbacks from Three.js engine loop)
  const [inventory, setInventory] = useState<(ItemStack | null)[]>(() => createStarterInventory('survival'));
  const [armor, setArmor] = useState<(ItemStack | null)[]>([null, null, null, null]);
  const [offhand, setOffhand] = useState<ItemStack | null>(null);
  const [chests, setChests] = useState<Record<string, (ItemStack | null)[]>>({});
  const [activeSlot, setActiveSlot] = useState(0);

  const invRef = useRef(inventory);
  const slotRef = useRef(activeSlot);
  invRef.current = inventory;
  slotRef.current = activeSlot;

  // Multiplayer & Character Customization
  const [mpConnected, setMpConnected] = useState(false);
  const [mpRoomName, setMpRoomName] = useState('');
  const [mpRooms, setMpRooms] = useState<MultiplayerRoomInfo[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [playerName, setPlayerName] = useState('Explorer');
  const [playerColor, setPlayerColor] = useState('#2f9e66');
  const [skinColor, setSkinColor] = useState('#e0ac84');
  const [pantsColor, setPantsColor] = useState('#2b476b');
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800);
  }, []);

  // Load saved worlds, backups & packs on boot
  const refreshStorage = useCallback(async () => {
    try {
      const [w, b, p] = await Promise.all([listWorlds(), listBackups(), listPacks()]);
      setWorlds(w);
      setBackups(b);
      setPacks(p);
      // Register custom blocks/recipes from enabled packs
      for (const pack of p) {
        if (!pack.enabled) continue;
        for (const cb of pack.customBlocks) {
          registry.registerCustomBlock({ ...cb, packId: pack.id });
        }
        for (const rec of pack.customRecipes) {
          recipeBook.registerCustom(rec);
        }
      }
      if (engineRef.current) {
        await engineRef.current.applyResourcePackTextures(p);
      }
    } catch {
      // IndexedDB unavailable in restricted mode
    }
  }, []);

  // Save active world state to IndexedDB
  const persistCurrentWorld = useCallback(async () => {
    if (!engineRef.current) return;
    const st = engineRef.current.getStateForSave();
    const meta: WorldMetadata = {
      ...activeWorld,
      seed: st.seed,
      mode,
      difficulty,
      dimension: st.dimension,
      worldTime: st.worldTime,
      weather: st.weather,
      lastPlayed: Date.now(),
      modificationCount: st.deltas.length,
      playerPos: { x: st.playerPos.x, y: st.playerPos.y, z: st.playerPos.z },
    };
    const saveData: WorldSaveData = {
      meta,
      deltas: st.deltas,
      inventory,
      armor,
      offhand,
      chests,
      playerPos: st.playerPos,
      health: st.health,
      hunger: st.hunger,
      saturation: st.saturation,
    };
    try {
      await saveWorld(saveData);
      setActiveWorld(meta);
      setWorlds(await listWorlds());
      showToast('World saved');
    } catch {
      showToast('Could not save world');
    }
  }, [activeWorld, armor, chests, difficulty, inventory, mode, offhand, showToast]);

  // Inventory helpers
  const collectItem = useCallback((key: string, count: number): boolean => {
    const item = registry.getItem(key);
    const maxStack = item?.stackSize ?? 64;
    let remaining = count;
    const next = [...invRef.current];

    for (let i = 0; i < next.length && remaining > 0; i++) {
      const s = next[i];
      if (s && s.key === key && s.count < maxStack) {
        const add = Math.min(remaining, maxStack - s.count);
        next[i] = { ...s, count: s.count + add };
        remaining -= add;
      }
    }
    for (let i = 0; i < next.length && remaining > 0; i++) {
      if (!next[i]) {
        const add = Math.min(remaining, maxStack);
        next[i] = { key, count: add, durability: item?.durability };
        remaining -= add;
      }
    }
    if (remaining < count) {
      invRef.current = next;
      setInventory(next);
      return true;
    }
    return false;
  }, []);

  const consumeActiveItem = useCallback((): string | null => {
    const idx = slotRef.current;
    const next = [...invRef.current];
    const cur = next[idx];
    if (!cur) return null;
    const usedKey = cur.key;
    if (cur.count <= 1) next[idx] = null;
    else next[idx] = { ...cur, count: cur.count - 1 };
    invRef.current = next;
    setInventory(next);
    return usedKey;
  }, []);

  // Initialize Three.js Voxel Engine & WebSocket Multiplayer Client ONCE
  useEffect(() => {
    const mp = new MultiplayerClient({
      onConnect: (_selfId, _role, room) => {
        setMpConnected(true);
        setMpRoomName(room.name);
        engineRef.current?.setMultiplayerMeta(true, room.name);
        engineRef.current?.setWeather(room.weather);
        engineRef.current?.setTime(room.worldTime);
        showToast(`Joined ${room.name}`);
      },
      onDisconnect: () => {
        setMpConnected(false);
        engineRef.current?.setMultiplayerMeta(false, '');
      },
      onPlayersSync: (players) => engineRef.current?.syncRemotePlayers(players),
      onPlayerJoin: (p) => engineRef.current?.upsertRemotePlayer(p),
      onPlayerMove: (id, data) => engineRef.current?.updateRemotePlayer(id, data),
      onPlayerLeave: (id) => engineRef.current?.removeRemotePlayer(id),
      onBlockDelta: (x, y, z, blockId) => engineRef.current?.applyRemoteBlockDelta(x, y, z, blockId),
      onChatHistory: (msgs) => setChatMessages(msgs),
      onChatMessage: (msg) => setChatMessages((prev) => [...prev.slice(-60), msg]),
      onEnv: (w, t) => {
        engineRef.current?.setWeather(w);
        engineRef.current?.setTime(t);
      },
      onError: (msg) => showToast(msg),
    });
    mpRef.current = mp;

    if (!mountRef.current) return;
    const engine = new VoxelGameEngine(
      mountRef.current,
      settings,
      {
        onHudUpdate: (snap) => setHud(snap),
        onBlockInteract: (kind, x, y, z) => {
          setActivePanel('station');
          if (kind === 'chest') {
            setStationType('chest');
            setActiveChestKey(`${x},${y},${z}`);
          } else {
            setStationType(kind as Recipe['station']);
          }
          engine.setPaused(true);
        },
        onCollectItem: collectItem,
        onConsumeActiveItem: consumeActiveItem,
        onGetActiveItemKey: () => invRef.current[slotRef.current]?.key ?? null,
        onBlockMutated: (x, y, z, blockId, sync) => {
          if (sync && mpRef.current?.connected) {
            mpRef.current.sendBlockSet(x, y, z, blockId);
          }
        },
        onPointerLockChange: () => {},
        onMoveBroadcast: (st) => mpRef.current?.sendMove(st),
      },
      20260719,
    );
    engineRef.current = engine;
    refreshStorage();

    return () => {
      mp.disconnect();
      engine.dispose();
      engineRef.current = null;
      mpRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save settings changes & sync to engine
  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.applySettings(next);
    try {
      localStorage.setItem('aethercraft_settings', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  // Pause engine when modal panels are open
  useEffect(() => {
    if (screen === 'playing') {
      engineRef.current?.setPaused(activePanel !== null);
    }
  }, [activePanel, screen]);

  // Sync equipped armor defense total to engine vitals
  useEffect(() => {
    const total = armor.reduce((sum, st) => sum + (st ? registry.getItem(st.key)?.armorPoints ?? 0 : 0), 0);
    engineRef.current?.setArmorPoints(total);
  }, [armor]);

  // Global keyboard shortcuts (hotbar 1-9, E inventory, Esc pause, T chat, Enter start on title)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;

      if (screen === 'title') {
        if (activePanel === null && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          startGame();
        } else if (e.code === 'Escape' && activePanel !== null) {
          setActivePanel(null);
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        setActivePanel((cur) => (cur ? null : 'pause'));
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        setStationType('inventory');
        setActivePanel((cur) => (cur === 'inventory' || cur === 'station' ? null : 'inventory'));
      } else if (e.code === 'KeyT' && !activePanel) {
        e.preventDefault();
        setActivePanel('chat');
      } else if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.replace('Digit', ''), 10);
        if (n >= 1 && n <= 9) setActiveSlot(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const startGame = () => {
    setScreen('playing');
    setActivePanel(null);
    engineRef.current?.enterPlayMode();
  };

  // Crafting logic
  const handleCraft = (recipe: Recipe) => {
    const next = [...inventory];
    // Verify ingredients
    for (const ing of recipe.ingredients) {
      let need = ing.count;
      for (const s of next) {
        if (s && s.key === ing.key) need -= s.count;
      }
      if (need > 0) return;
    }
    // Consume ingredients
    for (const ing of recipe.ingredients) {
      let need = ing.count;
      for (let i = 0; i < next.length && need > 0; i++) {
        const s = next[i];
        if (!s || s.key !== ing.key) continue;
        const take = Math.min(s.count, need);
        need -= take;
        next[i] = s.count - take <= 0 ? null : { ...s, count: s.count - take };
      }
    }
    invRef.current = next;
    setInventory(next);
    collectItem(recipe.output.key, recipe.output.count);
    showToast(`Crafted ${registry.getItem(recipe.output.key)?.name ?? recipe.output.key}`);
  };

  const handleEquipArmor = (slotIdx: number) => {
    const st = inventory[slotIdx];
    const item = st ? registry.getItem(st.key) : undefined;
    if (st && item?.armorSlot) {
      const aMap = { helmet: 0, chestplate: 1, leggings: 2, boots: 3 };
      const aIdx = aMap[item.armorSlot];
      const nextArmor = [...armor];
      const nextInv = [...inventory];
      const prev = nextArmor[aIdx];
      nextArmor[aIdx] = st;
      nextInv[slotIdx] = prev;
      setArmor(nextArmor);
      setInventory(nextInv);
      return;
    }
    // Otherwise unequip armor slot index
    if (slotIdx < 4 && armor[slotIdx]) {
      if (collectItem(armor[slotIdx]!.key, 1)) {
        const nextArmor = [...armor];
        nextArmor[slotIdx] = null;
        setArmor(nextArmor);
      }
    }
  };

  const handleSwapToHotbar = (invIdx: number, hotbarIdx: number) => {
    const next = [...inventory];
    const tmp = next[hotbarIdx];
    next[hotbarIdx] = next[invIdx];
    next[invIdx] = tmp;
    setInventory(next);
  };

  const handleMoveChest = (from: 'inv' | 'chest', idx: number) => {
    const curChest = chests[activeChestKey] ? [...chests[activeChestKey]] : new Array(27).fill(null);
    const nextInv = [...inventory];
    if (from === 'inv') {
      const st = nextInv[idx];
      if (!st) return;
      const empty = curChest.findIndex((s) => !s);
      if (empty < 0) return;
      curChest[empty] = st;
      nextInv[idx] = null;
    } else {
      const st = curChest[idx];
      if (!st) return;
      const empty = nextInv.findIndex((s) => !s);
      if (empty < 0) return;
      nextInv[empty] = st;
      curChest[idx] = null;
    }
    setInventory(nextInv);
    setChests({ ...chests, [activeChestKey]: curChest });
  };

  // World management actions
  const handleCreateWorld = async (name: string, seed: number, m: GameMode, d: Difficulty) => {
    const id = `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const starter = createStarterInventory(m);
    const meta: WorldMetadata = {
      id,
      name,
      seed,
      mode: m,
      difficulty: d,
      dimension: 'overworld',
      createdAt: Date.now(),
      lastPlayed: Date.now(),
      worldTime: 0.28,
      weather: 'clear',
      modificationCount: 0,
    };
    const data: WorldSaveData = {
      meta,
      deltas: [],
      inventory: starter,
      armor: [null, null, null, null],
      offhand: null,
      chests: {},
      playerPos: { x: 8, y: 36, z: 16, yaw: Math.PI, pitch: -0.08 },
      health: 20,
      hunger: 20,
      saturation: 5,
    };
    await saveWorld(data);
    setActiveWorld(meta);
    setMode(m);
    setDifficulty(d);
    setInventory(starter);
    setArmor([null, null, null, null]);
    setChests({});
    engineRef.current?.loadWorldState(seed, 'overworld', m, d, [], 0.28, 'clear');
    await refreshStorage();
    startGame();
  };

  const handleLoadWorld = async (id: string) => {
    const data = await loadWorld(id);
    if (!data) return;
    setActiveWorld(data.meta);
    setMode(data.meta.mode);
    setDifficulty(data.meta.difficulty);
    const inv = data.inventory.length === 36 ? data.inventory : createStarterInventory(data.meta.mode);
    setInventory(inv);
    setArmor(data.armor || [null, null, null, null]);
    setOffhand(data.offhand || null);
    setChests(data.chests || {});
    engineRef.current?.loadWorldState(
      data.meta.seed,
      data.meta.dimension,
      data.meta.mode,
      data.meta.difficulty,
      data.deltas,
      data.meta.worldTime,
      data.meta.weather,
      data.playerPos,
      data.health,
      data.hunger,
      data.saturation,
    );
    startGame();
  };

  const handleExportWorld = async (id: string) => {
    const data = await loadWorld(id);
    if (!data) return;
    const blob = await exportWorldAsZip(data);
    triggerDownload(blob, `${data.meta.name.replace(/[^a-z0-9-_]/gi, '_')}.mcworld`);
    showToast('Exported .mcworld archive');
  };

  const timeLabel = `${Math.floor(hud.worldTime * 24).toString().padStart(2, '0')}:${Math.floor((hud.worldTime * 24 % 1) * 60)
    .toString()
    .padStart(2, '0')}`;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0e11] text-[#eef2f0]">
      {/* Isolated WebGL2 Canvas Mount (zero React re-render churn) */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Damage / Lightning Screen Flashes */}
      {hud.hitFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 border-[18px] border-red-600/70"
          style={{ opacity: hud.hitFlash * 0.7 }}
        />
      )}
      {hud.lightningFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 bg-sky-100"
          style={{ opacity: hud.lightningFlash * 0.35 }}
        />
      )}

      {/* Subtle Underwater Tint */}
      {screen === 'playing' && hud.vitals.inWater && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-[#0d4a6e]/35" />
      )}

      {/* ================================================================= */}
      {/* TITLE SCREEN (Live World Camera Orbit + Bespoke SVG Title Lockup) */}
      {/* ================================================================= */}
      {screen === 'title' && activePanel === null && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-8 sm:p-12 bg-gradient-to-b from-black/45 via-transparent to-black/65">
          {/* Top Quiet Context */}
          <div className="flex items-center justify-between text-xs text-slate-200/85">
            <span>{activeWorld.name} · Seed {activeWorld.seed}</span>
            <span>{packs.filter((p) => p.enabled).length} Packs Active</span>
          </div>

          {/* Center Lockup & Primary Actions */}
          <div className="pointer-events-auto flex flex-col items-center text-center gap-6 my-auto">
            {/* Bespoke Inline SVG Title Lockup */}
            <svg viewBox="0 0 640 132" className="w-[min(560px,86vw)] h-auto drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]" aria-label="Aethercraft">
              <defs>
                <linearGradient id="acMetal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="55%" stopColor="#d8e3df" />
                  <stop offset="100%" stopColor="#7b968a" />
                </linearGradient>
                <linearGradient id="acTop" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6ee7a0" />
                  <stop offset="100%" stopColor="#22a65a" />
                </linearGradient>
              </defs>
              {/* Isometric Voxel Emblem */}
              <g transform="translate(320, 26)">
                <polygon points="0,-20 22,-8 0,4 -22,-8" fill="url(#acTop)" />
                <polygon points="-22,-8 0,4 0,24 -22,12" fill="#2c6f46" />
                <polygon points="22,-8 0,4 0,24 22,12" fill="#1b472d" />
                <polygon points="0,-20 22,-8 0,4 -22,-8" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" />
              </g>
              <text
                x="320"
                y="102"
                textAnchor="middle"
                fill="url(#acMetal)"
                stroke="#0f1713"
                strokeWidth="3"
                paintOrder="stroke"
                style={{ fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: '68px', letterSpacing: '0.12em' }}
              >
                AETHERCRAFT
              </text>
            </svg>

            <p className="text-sm text-slate-200/90 max-w-md drop-shadow">
              Procedural PBR voxel sandbox with redstone automation, weather, live multiplayer, and Minecraft package importing.
            </p>

            {/* Primary CTA */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                onClick={startGame}
                className="px-10 py-3.5 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-display font-semibold text-base tracking-wide rounded-lg shadow-[0_8px_28px_rgba(16,185,129,0.35)] transition-all cursor-pointer"
              >
                Play World
              </button>
            </div>

            {/* Instant Render Style Switcher */}
            <div className="flex items-center gap-1 bg-[#0b0e11]/82 border border-white/12 p-1 rounded-lg">
              {(
                [
                  { id: 'vanilla_plus', label: 'Vanilla+' },
                  { id: 'realistic', label: 'Realistic' },
                  { id: 'pathtracing', label: 'Path Tracing / Cinematic' },
                ] as { id: RenderMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    const nextTex: 16 | 32 | 64 = m.id === 'vanilla_plus' ? 16 : m.id === 'realistic' ? 32 : 64;
                    const nextExp = m.id === 'vanilla_plus' ? 1.0 : m.id === 'realistic' ? 1.1 : 1.24;
                    handleSettingsChange({ ...settings, renderMode: m.id, textureQuality: nextTex, exposure: nextExp });
                    engineRef.current?.setRenderMode(m.id);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.renderMode === m.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Secondary Menu Bar */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => setActivePanel('worlds')}
                className="px-4 py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              >
                Worlds
              </button>
              <button
                onClick={() => setActivePanel('multiplayer')}
                className="px-4 py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              >
                Multiplayer
              </button>
              <button
                onClick={() => setActivePanel('import')}
                className="px-4 py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              >
                Import Content
              </button>
              <button
                onClick={() => setActivePanel('character')}
                className="px-4 py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              >
                Character
              </button>
              <button
                onClick={() => setActivePanel('settings')}
                className="px-4 py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              >
                Settings
              </button>
            </div>
          </div>

          {/* Flat Control Hint Footer */}
          <div className="text-center text-xs text-slate-200/80 tracking-wide">
            WASD Move · Space Jump · Left Click Mine · Right Click Place · E Inventory · F5 View · Esc Pause
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ACTIVE GAMEPLAY HUD (Minimal, Zero Occlusion, No backdrop-blur)    */}
      {/* ================================================================= */}
      {screen === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-4">
          {/* Top Row */}
          <div className="flex items-start justify-between gap-4">
            {/* Compact Top-Left World Readout */}
            <div className="bg-[#0b0e11]/72 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-slate-200 font-mono-num">
              <span>
                {Math.floor(hud.vitals.x)}, {Math.floor(hud.vitals.y)}, {Math.floor(hud.vitals.z)}
              </span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span className="capitalize">{hud.vitals.biome}</span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span>{timeLabel}</span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span className="capitalize">{hud.weather}</span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span>{hud.fps} FPS</span>
              {mpConnected && (
                <>
                  <span className="mx-1.5 text-slate-500">·</span>
                  <span className="text-emerald-400">{hud.mpPlayerCount} Online</span>
                </>
              )}
            </div>

            {/* Compact Top-Right Utility Buttons */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                onClick={() => {
                  setStationType('inventory');
                  setActivePanel('inventory');
                }}
                className="p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                title="Inventory (E)"
              >
                <Backpack className="w-4 h-4" />
              </button>
              <button
                onClick={() => engineRef.current?.cyclePerspective()}
                className="p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                title="Camera Perspective (F5)"
              >
                <Camera className="w-4 h-4" />
              </button>
              <button
                onClick={() => setActivePanel('chat')}
                className="p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                title="Multiplayer Chat (T)"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleSettingsChange({ ...settings, muted: !settings.muted })}
                className="p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                title="Toggle Audio"
              >
                {settings.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setActivePanel('pause')}
                className="p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                title="Pause (Esc)"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Center Crosshair & Target Readout */}
          {activePanel === null && !hud.vitals.dead && (
            <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
              <div className="relative">
                <div className="w-4 h-[2px] bg-white/85 shadow" />
                <div className="h-4 w-[2px] bg-white/85 shadow absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              {hud.targetBlock && (
                <div className="absolute top-[54%] text-xs text-slate-100 bg-[#0b0e11]/72 border border-white/10 px-2.5 py-1 rounded-md font-medium">
                  {hud.targetBlock.name}
                  {hud.targetBlock.power > 0 && (
                    <span className="ml-1.5 text-red-400 font-mono-num">P{hud.targetBlock.power}</span>
                  )}
                </div>
              )}
              {!hud.pointerLocked && !settings.mobileControls && (
                <button
                  onClick={() => engineRef.current?.requestPointerLock()}
                  className="pointer-events-auto absolute top-[62%] px-4 py-1.5 bg-[#0b0e11]/82 hover:bg-emerald-600 border border-white/20 text-xs text-white rounded-md cursor-pointer"
                >
                  Click to capture mouse look
                </button>
              )}
            </div>
          )}

          {/* Subtitle / Status Line */}
          <div className="flex flex-col items-center gap-2">
            {(toast || (settings.subtitles && hud.subtitle)) && (
              <div className="text-xs text-white bg-[#0b0e11]/78 border border-white/12 px-3 py-1 rounded-md">
                {toast || hud.subtitle}
              </div>
            )}

            {/* Survival Vitals */}
            {mode !== 'creative' && mode !== 'spectator' && (
              <div className="flex items-center justify-between w-[min(460px,92vw)] px-1 text-xs font-mono-num">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-rose-400 bg-[#0b0e11]/72 px-2 py-0.5 rounded border border-white/8">
                    <Heart className="w-3.5 h-3.5 fill-rose-500" />
                    {Math.ceil(hud.vitals.health)}/{hud.vitals.maxHealth}
                  </span>
                  {hud.vitals.armor > 0 && (
                    <span className="flex items-center gap-1 text-sky-300 bg-[#0b0e11]/72 px-2 py-0.5 rounded border border-white/8">
                      <Shield className="w-3.5 h-3.5" />
                      {hud.vitals.armor}
                    </span>
                  )}
                </div>
                <span className="text-emerald-400">Lv.{hud.vitals.level}</span>
                <span className="text-amber-300 bg-[#0b0e11]/72 px-2 py-0.5 rounded border border-white/8">
                  Food {Math.ceil(hud.vitals.hunger)}/20
                </span>
              </div>
            )}

            {/* 9-Slot Interactive Hotbar */}
            <div className="pointer-events-auto flex items-center gap-1 bg-[#0b0e11]/82 border border-white/12 p-1 rounded-xl shadow-xl">
              {inventory.slice(0, 9).map((st, idx) => {
                const item = st ? registry.getItem(st.key) : undefined;
                const active = activeSlot === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => setActiveSlot(idx)}
                    className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500/22 border-emerald-400 scale-[1.04]'
                        : 'bg-black/35 border-white/8 hover:border-white/25'
                    }`}
                    title={item?.name ?? `Slot ${idx + 1}`}
                  >
                    <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-slate-400">{idx + 1}</span>
                    {item && (
                      <span
                        className="w-6 h-6 sm:w-7 sm:h-7 rounded-sm border border-black/35"
                        style={{
                          background: item.accent
                            ? `linear-gradient(135deg, ${item.color} 55%, ${item.accent} 100%)`
                            : item.color,
                        }}
                      />
                    )}
                    {st && st.count > 1 && (
                      <span className="absolute bottom-0.5 right-1 text-[10px] font-mono-num font-bold text-white drop-shadow">
                        {st.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Touch Controls Overlay */}
          {settings.mobileControls && activePanel === null && (
            <div className="pointer-events-none fixed inset-x-4 bottom-24 flex items-end justify-between z-20">
              <div className="pointer-events-auto grid grid-cols-3 gap-1.5">
                <div />
                <button
                  onPointerDown={() => engineRef.current?.setTouchInput(0, -1)}
                  onPointerUp={() => engineRef.current?.setTouchInput(0, 0)}
                  onPointerLeave={() => engineRef.current?.setTouchInput(0, 0)}
                  className="w-12 h-12 bg-[#0b0e11]/75 border border-white/20 rounded-lg text-white text-sm"
                >
                  ▲
                </button>
                <div />
                <button
                  onPointerDown={() => engineRef.current?.setTouchInput(-1, 0)}
                  onPointerUp={() => engineRef.current?.setTouchInput(0, 0)}
                  className="w-12 h-12 bg-[#0b0e11]/75 border border-white/20 rounded-lg text-white text-sm"
                >
                  ◀
                </button>
                <button
                  onPointerDown={() => engineRef.current?.setTouchInput(0, 1)}
                  onPointerUp={() => engineRef.current?.setTouchInput(0, 0)}
                  className="w-12 h-12 bg-[#0b0e11]/75 border border-white/20 rounded-lg text-white text-sm"
                >
                  ▼
                </button>
                <button
                  onPointerDown={() => engineRef.current?.setTouchInput(1, 0)}
                  onPointerUp={() => engineRef.current?.setTouchInput(0, 0)}
                  className="w-12 h-12 bg-[#0b0e11]/75 border border-white/20 rounded-lg text-white text-sm"
                >
                  ▶
                </button>
              </div>
              <div className="pointer-events-auto flex flex-col gap-2">
                <button
                  onClick={() => engineRef.current?.triggerJump()}
                  className="px-4 py-3 bg-[#0b0e11]/75 border border-white/20 rounded-lg text-xs text-white"
                >
                  Jump
                </button>
                <div className="flex gap-2">
                  <button
                    onClick={() => engineRef.current?.triggerPrimaryAction()}
                    className="px-4 py-3 bg-red-600/80 border border-white/20 rounded-lg text-xs text-white"
                  >
                    Break
                  </button>
                  <button
                    onClick={() => engineRef.current?.triggerSecondaryAction()}
                    className="px-4 py-3 bg-emerald-600/80 border border-white/20 rounded-lg text-xs text-white"
                  >
                    Place
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* DEATH / RESPAWN OVERLAY                                           */}
      {/* ================================================================= */}
      {screen === 'playing' && hud.vitals.dead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b0909]/80 p-4">
          <div className="text-center space-y-5 bg-[#11161c] border border-red-500/40 rounded-xl p-8 max-w-sm w-full shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-red-400">
              {mode === 'hardcore' ? 'Game Over' : 'You Died'}
            </h2>
            <p className="text-xs text-slate-300">
              {mode === 'hardcore'
                ? 'Hardcore worlds end on death. You can start a new world or switch mode.'
                : 'Return to spawn with fresh vitality.'}
            </p>
            <div className="flex flex-col gap-2">
              {mode !== 'hardcore' && (
                <button
                  onClick={() => engineRef.current?.respawnPlayer()}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Respawn
                </button>
              )}
              <button
                onClick={() => {
                  setScreen('title');
                  setActivePanel('worlds');
                }}
                className="w-full py-2.5 bg-white/10 hover:bg-white/15 text-white text-sm rounded-lg cursor-pointer"
              >
                World Manager
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PAUSE MENU                                                        */}
      {/* ================================================================= */}
      {activePanel === 'pause' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/78 p-4">
          <div className="w-full max-w-md bg-[#11161c] border border-white/12 rounded-xl p-6 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">Game Paused</h2>
                <p className="text-xs text-slate-400">
                  {activeWorld.name} · {mode} · Seed {activeWorld.seed}
                </p>
              </div>
              <button onClick={() => setActivePanel(null)} className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <button onClick={() => setActivePanel(null)} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg cursor-pointer">
              Resume Game
            </button>
            <div className="flex items-center gap-1 bg-black/40 border border-white/10 p-1 rounded-lg">
              {(
                [
                  { id: 'vanilla_plus', label: 'Vanilla+' },
                  { id: 'realistic', label: 'Realistic' },
                  { id: 'pathtracing', label: 'Cinematic' },
                ] as { id: RenderMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    const nextTex: 16 | 32 | 64 = m.id === 'vanilla_plus' ? 16 : m.id === 'realistic' ? 32 : 64;
                    const nextExp = m.id === 'vanilla_plus' ? 1.0 : m.id === 'realistic' ? 1.1 : 1.24;
                    handleSettingsChange({ ...settings, renderMode: m.id, textureQuality: nextTex, exposure: nextExp });
                    engineRef.current?.setRenderMode(m.id);
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    settings.renderMode === m.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={persistCurrentWorld} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Save className="w-3.5 h-3.5" /> Save World
              </button>
              <button onClick={() => setActivePanel('worlds')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg cursor-pointer">
                Worlds
              </button>
              <button onClick={() => setActivePanel('import')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Import Content
              </button>
              <button onClick={() => setActivePanel('multiplayer')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Users className="w-3.5 h-3.5" /> Multiplayer
              </button>
              <button onClick={() => setActivePanel('character')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg cursor-pointer">
                Character
              </button>
              <button onClick={() => setActivePanel('settings')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Settings className="w-3.5 h-3.5" /> Settings
              </button>
            </div>
            <button
              onClick={() => {
                persistCurrentWorld();
                setActivePanel(null);
                setScreen('title');
              }}
              className="w-full py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Save & Return to Title
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHAT PANEL                                                        */}
      {/* ================================================================= */}
      {activePanel === 'chat' && (
        <div className="fixed bottom-24 left-4 z-40 w-[min(420px,92vw)] bg-[#0b0e11]/92 border border-white/15 rounded-xl overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 text-xs text-slate-300">
            <span>{mpConnected ? `Room: ${mpRoomName}` : 'Local Chat (Join Multiplayer to sync)'}</span>
            <button onClick={() => setActivePanel(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-52 overflow-y-auto p-3 space-y-1.5 text-xs">
            {chatMessages.length === 0 ? (
              <p className="text-slate-500">No messages yet.</p>
            ) : (
              chatMessages.map((m) => (
                <div key={m.id}>
                  <span className="font-semibold" style={{ color: m.color }}>
                    {m.sender}:{' '}
                  </span>
                  <span className="text-slate-200">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const text = chatInput.trim();
              if (!text) return;
              if (mpRef.current?.connected) {
                mpRef.current.sendChat(text);
              } else {
                setChatMessages((p) => [...p, { id: String(Date.now()), sender: playerName, text, color: playerColor, timestamp: Date.now() }]);
              }
              setChatInput('');
            }}
            className="flex border-t border-white/10"
          >
            <input
              autoFocus
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say something or /weather storm..."
              className="flex-1 bg-transparent px-3 py-2 text-xs text-white focus:outline-none"
            />
            <button type="submit" className="px-4 py-2 bg-emerald-600 text-xs font-medium text-white cursor-pointer">
              Send
            </button>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHARACTER CUSTOMIZATION                                           */}
      {/* ================================================================= */}
      {activePanel === 'character' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 p-4">
          <div className="w-full max-w-md bg-[#11161c] border border-white/12 rounded-xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">Character Appearance</h2>
              <button onClick={() => setActivePanel(null)} className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Player Name</span>
              <input value={playerName} onChange={(e) => setPlayerName(e.target.value)} className="w-full bg-black/45 border border-white/15 rounded-lg px-3 py-2 text-sm text-white" />
            </label>
            <div className="space-y-2">
              <span className="text-xs text-slate-400">Jacket / Tunic</span>
              <div className="flex gap-2">
                {['#2f9e66', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#0891b2'].map((c) => (
                  <button key={c} onClick={() => setPlayerColor(c)} className={`w-8 h-8 rounded-md border-2 cursor-pointer ${playerColor === c ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <span className="text-xs text-slate-400">Skin Tone</span>
              <div className="flex gap-2">
                {['#f2d0b6', '#e0ac84', '#c6865c', '#8d5524', '#5c3818'].map((c) => (
                  <button key={c} onClick={() => setSkinColor(c)} className={`w-8 h-8 rounded-md border-2 cursor-pointer ${skinColor === c ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <span className="text-xs text-slate-400">Trousers</span>
              <div className="flex gap-2">
                {['#2b476b', '#333b42', '#4a3628', '#2f4538', '#522f4b'].map((c) => (
                  <button key={c} onClick={() => setPantsColor(c)} className={`w-8 h-8 rounded-md border-2 cursor-pointer ${pantsColor === c ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <button
              onClick={() => {
                engineRef.current?.setCharacterColors(playerColor, skinColor, pantsColor);
                setActivePanel(null);
                showToast('Character appearance updated');
              }}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Apply Appearance
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULAR SYSTEM MODALS                                             */}
      {/* ================================================================= */}
      {(activePanel === 'inventory' || activePanel === 'station') && (
        <InventoryModal
          station={stationType}
          inventory={inventory}
          armor={armor}
          offhand={offhand}
          chestSlots={chests[activeChestKey] || new Array(27).fill(null)}
          chestTitle={`Chest (${activeChestKey})`}
          onClose={() => setActivePanel(null)}
          onCraft={handleCraft}
          onEquipArmor={handleEquipArmor}
          onSwapToHotbar={handleSwapToHotbar}
          onMoveChest={handleMoveChest}
          onSetActiveSlot={setActiveSlot}
          activeSlot={activeSlot}
        />
      )}

      {activePanel === 'import' && (
        <ImportModal
          activeWorldId={activeWorld.id}
          packs={packs}
          onClose={() => setActivePanel(null)}
          onPacksChanged={refreshStorage}
          onWorldImported={async (w) => {
            await refreshStorage();
            showToast(`Imported world "${w.name}"`);
          }}
          onTogglePack={async (id) => {
            const p = packs.find((x) => x.id === id);
            if (!p) return;
            await savePack({ ...p, enabled: !p.enabled });
            await refreshStorage();
          }}
          onMovePack={async (id, dir) => {
            const idx = packs.findIndex((p) => p.id === id);
            const target = idx + dir;
            if (idx < 0 || target < 0 || target >= packs.length) return;
            const copy = [...packs];
            [copy[idx], copy[target]] = [copy[target], copy[idx]];
            await Promise.all(copy.map((p, i) => savePack({ ...p, order: i })));
            await refreshStorage();
          }}
          onDeletePack={async (id) => {
            recipeBook.clearPack(id);
            await deletePack(id);
            await refreshStorage();
          }}
        />
      )}

      {activePanel === 'settings' && (
        <SettingsModal
          settings={settings}
          mode={mode}
          difficulty={difficulty}
          weather={hud.weather}
          worldTime={hud.worldTime}
          dimension={hud.vitals.dimension}
          onChange={handleSettingsChange}
          onChangeMode={(m) => {
            setMode(m);
            engineRef.current?.setMode(m);
          }}
          onChangeDifficulty={(d) => {
            setDifficulty(d);
            engineRef.current?.setDifficulty(d);
          }}
          onChangeWeather={(w: WeatherType) => {
            engineRef.current?.setWeather(w);
            if (mpRef.current?.connected) mpRef.current.sendEnv(w, hud.worldTime);
          }}
          onChangeTime={(t) => engineRef.current?.setTime(t)}
          onChangeDimension={(dim: DimensionId) => engineRef.current?.setDimension(dim)}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'worlds' && (
        <WorldsModal
          worlds={worlds}
          backups={backups}
          activeWorldId={activeWorld.id}
          onClose={() => setActivePanel(null)}
          onCreateWorld={handleCreateWorld}
          onLoadWorld={handleLoadWorld}
          onDuplicateWorld={async (id) => {
            await duplicateWorld(id);
            await refreshStorage();
            showToast('World duplicated');
          }}
          onDeleteWorld={async (id) => {
            await deleteWorld(id);
            await refreshStorage();
            showToast('World deleted');
          }}
          onRenameWorld={async (id, nextName) => {
            await renameWorld(id, nextName);
            await refreshStorage();
          }}
          onBackupWorld={async (id) => {
            await createWorldBackup(id, 'Manual Backup');
            await refreshStorage();
            showToast('Backup created');
          }}
          onRestoreBackup={async (bid) => {
            const meta = await restoreBackup(bid);
            if (meta) {
              await refreshStorage();
              await handleLoadWorld(meta.id);
              showToast(`Restored "${meta.name}"`);
            }
          }}
          onExportWorld={handleExportWorld}
        />
      )}

      {activePanel === 'multiplayer' && (
        <MultiplayerModal
          connected={mpConnected}
          roomName={mpRoomName}
          playerName={playerName}
          playerColor={playerColor}
          rooms={mpRooms}
          onRefreshRooms={async () => {
            if (mpRef.current) setMpRooms(await mpRef.current.fetchRooms());
          }}
          onJoinRoom={(roomId, name, color) => {
            mpRef.current?.connect(roomId, name, color, { x: hud.vitals.x, y: hud.vitals.y, z: hud.vitals.z }, activeWorld.seed);
            setActivePanel(null);
            startGame();
          }}
          onCreateRoom={async (roomNameInput, name, color) => {
            const room = await mpRef.current?.createRoom(roomNameInput, activeWorld.seed);
            if (room) {
              mpRef.current?.connect(room.id, name, color, { x: hud.vitals.x, y: hud.vitals.y, z: hud.vitals.z }, room.seed);
              setActivePanel(null);
              startGame();
            }
          }}
          onDisconnect={() => mpRef.current?.disconnect()}
          onChangeName={setPlayerName}
          onChangeColor={setPlayerColor}
          onClose={() => setActivePanel(null)}
        />
      )}
    </div>
  );
}
