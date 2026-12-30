import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Backpack,
  Camera,
  HardDrive,
  Heart,
  Keyboard,
  Library,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Save,
  Settings,
  Shield,
  Sparkles,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AchievementsModal,
  ControlsModal,
  LibraryModal,
  PlayersListOverlay,
  StorageModal,
  TradingModal,
} from './components/ExtraModals';
import { ImportModal } from './components/ImportModal';
import { InventoryModal } from './components/InventoryModal';
import { ItemIcon } from './components/ItemIcon';
import { MobileControls } from './components/MobileControls';
import { ServerBrowserModal } from './components/ServerBrowserModal';
import { SettingsModal } from './components/SettingsModal';
import { MultiplayerModal, WorldsModal } from './components/WorldsMultiplayerModals';
import { AddonScriptSandbox } from './game/addons';
import { soundEngine } from './game/audio';
import { executeCommand, getCommandSuggestions } from './game/commands';
import { VoxelGameEngine } from './game/engine';
import {
  ACHIEVEMENTS,
  formatRoman,
  loadUnlockedAchievements,
  saveUnlockedAchievements,
} from './game/gameplay';
import { importMinecraftPackage } from './game/importer';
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
  DEFAULT_GAME_RULES,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_MOBILE_HUD,
  Difficulty,
  DimensionId,
  GameMode,
  GameRules,
  GameSettings,
  HudSnapshot,
  ItemStack,
  MultiplayerRoomInfo,
  PackManifest,
  Recipe,
  RemotePlayer,
  RenderMode,
  VillagerTrade,
  WeatherType,
  WorldMetadata,
} from './game/types';

const DEFAULT_SETTINGS: GameSettings = {
  renderMode: 'realistic',
  preset: 'high',
  renderDistance: 4,
  shadowQuality: 'high',
  textureQuality: 64,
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
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
  mobileHud: { ...DEFAULT_MOBILE_HUD },
  autoSaveMinutes: 2,
  hideHud: false,
  showDebug: false,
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
  activeEffects: [],
  boss: null,
  titleBanner: null,
  sleeping: false,
  spawnPoint: { x: 8, y: 36, z: 15 },
  fishingCast: false,
  scoreboard: null,
  temperature: '21°C',
  xpToNext: 100,
  offhandKey: null,
  holdingShield: false,
};

function mergeSettings(raw: Partial<GameSettings> | null): GameSettings {
  if (!raw) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    keyBindings: { ...DEFAULT_KEY_BINDINGS, ...(raw.keyBindings ?? {}) },
    mobileHud: { ...DEFAULT_MOBILE_HUD, ...(raw.mobileHud ?? {}) },
    autoSaveMinutes: typeof raw.autoSaveMinutes === 'number' ? raw.autoSaveMinutes : 2,
    hideHud: false,
    showDebug: false,
  };
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0 ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent),
  );
}

function getInitialSettings(): GameSettings {
  const isTouch = detectTouchDevice();
  const base: GameSettings = { ...DEFAULT_SETTINGS, mobileControls: isTouch };
  try {
    const raw = localStorage.getItem('aethercraft_settings');
    if (raw) {
      const merged = mergeSettings(JSON.parse(raw) as Partial<GameSettings>);
      // Auto-enable touch controls once for returning mobile users who previously loaded with default false
      if (isTouch && !localStorage.getItem('aethercraft_touch_init_v1')) {
        localStorage.setItem('aethercraft_touch_init_v1', '1');
        merged.mobileControls = true;
      }
      return merged;
    }
    if (isTouch) localStorage.setItem('aethercraft_touch_init_v1', '1');
  } catch {
    // ignore
  }
  return base;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<VoxelGameEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const sandboxRef = useRef<AddonScriptSandbox | null>(null);
  const tagsRef = useRef<Set<string>>(new Set());

  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [stationType, setStationType] = useState<Recipe['station'] | 'chest' | 'barrel' | 'shulker' | 'inventory'>('inventory');
  const [activeChestKey, setActiveChestKey] = useState<string>('default');
  const [tradeProfession, setTradeProfession] = useState<VillagerTrade['profession']>('farmer');
  const [showPlayersTab, setShowPlayersTab] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isTouchRef = useRef<boolean>(detectTouchDevice());

  const [settings, setSettings] = useState<GameSettings>(getInitialSettings);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
      setTimeout(() => engineRef.current?.handleResize(), 60);
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs as EventListener);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs as EventListener);
    };
  }, []);

  const enterFullscreen = useCallback(async () => {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (document.fullscreenElement || doc.webkitFullscreenElement) return;
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // Gracefully ignore when iframe or iOS Safari blocks programmatic fullscreen
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        await enterFullscreen();
      }
    } catch {
      // ignore
    }
  }, [enterFullscreen]);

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
  const [unlockedAchievements, setUnlockedAchievements] = useState<Set<string>>(() => loadUnlockedAchievements());
  const [scriptLogCount, setScriptLogCount] = useState(0);

  // Inventory & Containers (mirrored in refs for zero-stale callbacks from Three.js engine loop)
  const [inventory, setInventory] = useState<(ItemStack | null)[]>(() => createStarterInventory('survival'));
  const [armor, setArmor] = useState<(ItemStack | null)[]>([null, null, null, null]);
  const [offhand, setOffhand] = useState<ItemStack | null>(null);
  const [chests, setChests] = useState<Record<string, (ItemStack | null)[]>>({});
  const [activeSlot, setActiveSlot] = useState(0);

  const invRef = useRef(inventory);
  const offhandRef = useRef(offhand);
  const slotRef = useRef(activeSlot);
  const packsRef = useRef(packs);
  const modeRef = useRef(mode);
  const settingsRef = useRef(settings);
  const achRef = useRef(unlockedAchievements);
  const playerNameRef = useRef('Explorer');
  const hudRef = useRef(hud);

  invRef.current = inventory;
  offhandRef.current = offhand;
  slotRef.current = activeSlot;
  packsRef.current = packs;
  modeRef.current = mode;
  settingsRef.current = settings;
  achRef.current = unlockedAchievements;
  hudRef.current = hud;

  // Multiplayer & Character Customization
  const [mpConnected, setMpConnected] = useState(false);
  const [mpRoomName, setMpRoomName] = useState('');
  const [mpRooms, setMpRooms] = useState<MultiplayerRoomInfo[]>([]);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayer[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [playerName, setPlayerName] = useState('Explorer');
  const [playerColor, setPlayerColor] = useState('#2f9e66');
  const [skinColor, setSkinColor] = useState('#e0ac84');
  const [pantsColor, setPantsColor] = useState('#2b476b');
  const [toast, setToast] = useState('');
  playerNameRef.current = playerName;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  }, []);

  const pushChatSystem = useCallback((text: string, color = '#93c5fd') => {
    setChatMessages((prev) => [
      ...prev.slice(-60),
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sender: 'System',
        text,
        color,
        timestamp: Date.now(),
        system: true,
      },
    ]);
  }, []);

  const unlockAchievement = useCallback(
    (id: string) => {
      if (achRef.current.has(id)) return;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (!def) return;
      const next = new Set(achRef.current);
      next.add(id);
      achRef.current = next;
      setUnlockedAchievements(next);
      saveUnlockedAchievements(next);
      engineRef.current?.addXp(def.xpReward);
      soundEngine.playAchievement();
      showToast(`Achievement: ${def.title} (+${def.xpReward} XP)`);
    },
    [showToast],
  );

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

  const handleDropHeld = useCallback(() => {
    const idx = slotRef.current;
    const cur = invRef.current[idx];
    if (!cur) return;
    engineRef.current?.dropItemToWorld(cur.key, 1);
    const next = [...invRef.current];
    next[idx] = cur.count <= 1 ? null : { ...cur, count: cur.count - 1 };
    invRef.current = next;
    setInventory(next);
  }, []);

  const handleSwapOffhand = useCallback(() => {
    const idx = slotRef.current;
    const next = [...invRef.current];
    const curHeld = next[idx];
    next[idx] = offhandRef.current;
    invRef.current = next;
    offhandRef.current = curHeld;
    setInventory(next);
    setOffhand(curHeld);
    soundEngine.playClick();
  }, []);

  const handleSwapSlots = useCallback((fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const next = [...invRef.current];
    const tmp = next[toIdx];
    next[toIdx] = next[fromIdx];
    next[fromIdx] = tmp;
    invRef.current = next;
    setInventory(next);
  }, []);

  const handleSplitStack = useCallback((idx: number) => {
    const next = [...invRef.current];
    const st = next[idx];
    if (!st || st.count < 2) return;
    const empty = next.findIndex((s) => !s);
    if (empty < 0) return;
    const half = Math.ceil(st.count / 2);
    next[idx] = { ...st, count: st.count - half };
    next[empty] = { ...st, count: half };
    invRef.current = next;
    setInventory(next);
  }, []);

  const handleMergeStack = useCallback((idx: number) => {
    const next = [...invRef.current];
    const target = next[idx];
    if (!target) return;
    const maxStack = registry.getItem(target.key)?.stackSize ?? 64;
    let total = target.count;
    for (let i = 0; i < next.length && total < maxStack; i++) {
      if (i === idx) continue;
      const other = next[i];
      const targetHasEnch = target.enchantments && Object.keys(target.enchantments).length > 0;
      const otherHasEnch = other?.enchantments && Object.keys(other.enchantments).length > 0;
      if (other && other.key === target.key && !targetHasEnch && !otherHasEnch) {
        const take = Math.min(maxStack - total, other.count);
        total += take;
        next[i] = other.count - take <= 0 ? null : { ...other, count: other.count - take };
      }
    }
    next[idx] = { ...target, count: total };
    invRef.current = next;
    setInventory(next);
  }, []);

  const handleSortBackpack = useCallback(() => {
    const next = [...invRef.current];
    const bp = next.slice(9, 36).filter((s): s is ItemStack => s !== null);
    const merged: ItemStack[] = [];
    for (const st of bp) {
      const maxStack = registry.getItem(st.key)?.stackSize ?? 64;
      const stHasEnch = st.enchantments && Object.keys(st.enchantments).length > 0;
      const existing = merged.find((m) => {
        const mHasEnch = m.enchantments && Object.keys(m.enchantments).length > 0;
        return m.key === st.key && !mHasEnch && !stHasEnch && m.count < maxStack;
      });
      if (existing) {
        const add = Math.min(maxStack - existing.count, st.count);
        existing.count += add;
        if (st.count - add > 0) merged.push({ ...st, count: st.count - add });
      } else {
        merged.push({ ...st });
      }
    }
    merged.sort((a, b) => {
      const na = registry.getItem(a.key)?.name ?? a.key;
      const nb = registry.getItem(b.key)?.name ?? b.key;
      return na.localeCompare(nb);
    });
    for (let i = 0; i < 27; i++) {
      next[9 + i] = merged[i] ?? null;
    }
    invRef.current = next;
    setInventory(next);
    showToast('Backpack sorted');
  }, [showToast]);

  // Execute slash commands / imported .mcfunction scripts
  const runCommandString = useCallback(
    (rawText: string) => {
      const eng = engineRef.current;
      if (!eng) return;
      const fnMap: Record<string, string> = {};
      for (const p of packsRef.current) {
        if (!p.enabled || !p.functions) continue;
        Object.assign(fnMap, p.functions);
      }
      const curHud = hudRef.current;
      const result = executeCommand(rawText, {
        playerName: playerNameRef.current,
        playerPos: { x: curHud.vitals.x, y: curHud.vitals.y, z: curHud.vitals.z },
        dimension: curHud.vitals.dimension,
        gameRules: eng.getGameRules(),
        scoreboard: curHud.scoreboard,
        tags: tagsRef.current,
        functions: fnMap,
        isAdmin: true,
        setMode: (m) => {
          setMode(m);
          eng.setMode(m);
        },
        setDifficulty: (d) => {
          setDifficulty(d);
          eng.setDifficulty(d);
        },
        setTime: (t) => eng.setTime(t),
        setWeather: (w) => {
          eng.setWeather(w);
          if (mpRef.current?.connected) mpRef.current.sendEnv(w, curHud.worldTime);
        },
        setDimension: (d) => eng.setDimension(d),
        giveItem: (key, count) => collectItem(key, count),
        clearInventory: (key) => {
          let removed = 0;
          const next = invRef.current.map((s) => {
            if (!s) return null;
            if (!key || s.key === key) {
              removed += s.count;
              return null;
            }
            return s;
          });
          invRef.current = next;
          setInventory(next);
          return removed;
        },
        teleport: (x, y, z) => eng.teleport(x, y, z),
        setSpawnPoint: (x, y, z) => eng.setSpawnPoint(x, y, z),
        summonMob: (kind, x, y, z) => eng.summonMob(kind, x, y, z),
        killEntities: (target) => eng.killEntities(target),
        fillBlocks: (x1, y1, z1, x2, y2, z2, blockKey) => eng.fillBlocks(x1, y1, z1, x2, y2, z2, blockKey),
        setBlockAt: (x, y, z, blockKey) => eng.setBlockAt(x, y, z, blockKey),
        cloneBlocks: (x1, y1, z1, x2, y2, z2, dx, dy, dz) => eng.cloneBlocks(x1, y1, z1, x2, y2, z2, dx, dy, dz),
        applyEffect: (eff, dur, amp) => eng.applyEffect(eff, dur, amp),
        clearEffects: () => eng.clearEffects(),
        enchantHeld: (enchId, level) => {
          const idx = slotRef.current;
          const cur = invRef.current[idx];
          if (!cur) return false;
          const next = [...invRef.current];
          next[idx] = { ...cur, enchantments: { ...(cur.enchantments ?? {}), [enchId]: level } };
          invRef.current = next;
          setInventory(next);
          soundEngine.playEnchant();
          unlockAchievement('enchanter');
          return true;
        },
        addXp: (amt, levels) => eng.addXp(amt, levels),
        updateGameRule: (rule: keyof GameRules, value: boolean | number) => {
          const gr = eng.getGameRules();
          eng.setGameRules({ ...gr, [rule]: value } as GameRules);
        },
        setScoreboard: (sb) => eng.setScoreboard(sb),
        playSound: (kind) => eng.playNamedSound(kind),
        spawnParticles: (x, y, z, color) => eng.spawnPublicParticles(x, y, z, color),
        showTitle: (title, subtitle) => eng.showTitle(title, subtitle),
        broadcast: (text, color) => pushChatSystem(text, color),
        locateNearest: (q) => eng.locateNearest(q),
      });

      if (result.message) {
        pushChatSystem(result.message, result.ok ? '#86efac' : '#fda4af');
      }
    },
    [collectItem, pushChatSystem, unlockAchievement],
  );

  // Command autocomplete suggestions
  const commandSuggestions = useMemo(() => {
    if (!chatInput.startsWith('/')) return [];
    const fnNames = packs.filter((p) => p.enabled && p.functions).flatMap((p) => Object.keys(p.functions ?? {}));
    return getCommandSuggestions(chatInput, fnNames);
  }, [chatInput, packs]);

  // Save settings changes & sync to engine
  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    settingsRef.current = next;
    engineRef.current?.applySettings(next);
    try {
      localStorage.setItem('aethercraft_settings', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  // Load saved worlds, backups & packs on boot + sync custom blocks/entities/sandbox
  const refreshStorage = useCallback(async () => {
    try {
      const [w, b, p] = await Promise.all([listWorlds(), listBackups(), listPacks()]);
      setWorlds(w);
      setBackups(b);
      setPacks(p);
      packsRef.current = p;

      const customEntities = [];
      for (const pack of p) {
        if (!pack.enabled) continue;
        for (const cb of pack.customBlocks) {
          registry.registerCustomBlock({ ...cb, packId: pack.id });
        }
        for (const rec of pack.customRecipes) {
          recipeBook.registerCustom(rec);
        }
        if (pack.customEntities) {
          customEntities.push(...pack.customEntities);
        }
      }
      if (engineRef.current) {
        engineRef.current.registerCustomEntities(customEntities);
        await engineRef.current.applyResourcePackTextures(p);
      }
      sandboxRef.current?.runPackScripts(p);
      setScriptLogCount(sandboxRef.current?.getLogs().length ?? 0);
    } catch {
      // IndexedDB unavailable in restricted mode
    }
  }, []);

  // Save active world state to IndexedDB
  const persistCurrentWorld = useCallback(
    async (silent = false) => {
      if (!engineRef.current) return;
      const st = engineRef.current.getStateForSave();
      const deltasByDim = engineRef.current.getDeltasByDim();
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
        spawnPoint: engineRef.current.getSpawnPoint(),
        gameRules: engineRef.current.getGameRules(),
        enabledPackIds: packsRef.current.filter((p) => p.enabled).map((p) => p.id),
      };
      const saveData: WorldSaveData = {
        meta,
        deltas: st.deltas,
        deltasByDim,
        inventory: invRef.current,
        armor,
        offhand: offhandRef.current,
        chests,
        playerPos: st.playerPos,
        spawnPoint: engineRef.current.getSpawnPoint(),
        health: st.health,
        hunger: st.hunger,
        saturation: st.saturation,
        xp: hudRef.current.vitals.xp,
        level: hudRef.current.vitals.level,
      };
      try {
        await saveWorld(saveData);
        setActiveWorld(meta);
        setWorlds(await listWorlds());
        if (!silent) showToast('World saved');
      } catch {
        if (!silent) showToast('Could not save world');
      }
    },
    [activeWorld, armor, chests, difficulty, mode, showToast],
  );

  // Auto-save timer when actively playing
  useEffect(() => {
    if (screen !== 'playing' || settings.autoSaveMinutes <= 0) return;
    const ms = settings.autoSaveMinutes * 60 * 1000;
    const timer = window.setInterval(() => {
      persistCurrentWorld(true);
    }, ms);
    return () => clearInterval(timer);
  }, [screen, settings.autoSaveMinutes, persistCurrentWorld]);

  // Initialize Three.js Voxel Engine, Multiplayer Client & Sandboxed Addon Worker ONCE
  useEffect(() => {
    const sandbox = new AddonScriptSandbox({
      sendMessage: (text) => {
        pushChatSystem(text, '#c084fc');
        setScriptLogCount(sandbox.getLogs().length);
      },
      setBlock: (x, y, z, blockKey) => {
        engineRef.current?.setBlockAt(x, y, z, blockKey);
      },
      spawnEntity: (kind, x, y, z) => {
        engineRef.current?.summonMob(kind as Parameters<VoxelGameEngine['summonMob']>[0], x, y, z);
      },
      runCommand: (command) => {
        runCommandString(command);
      },
      getPlayerPos: () => ({ x: hudRef.current.vitals.x, y: hudRef.current.vitals.y, z: hudRef.current.vitals.z }),
    });
    sandboxRef.current = sandbox;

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
        setRemotePlayers([]);
        engineRef.current?.setMultiplayerMeta(false, '');
      },
      onPlayersSync: (players) => {
        setRemotePlayers(players);
        engineRef.current?.syncRemotePlayers(players);
      },
      onPlayerJoin: (p) => {
        setRemotePlayers((prev) => [...prev.filter((x) => x.id !== p.id), p]);
        engineRef.current?.upsertRemotePlayer(p);
      },
      onPlayerMove: (id, data) => {
        setRemotePlayers((prev) => prev.map((p) => (p.id === id ? { ...p, ...data } : p)));
        engineRef.current?.updateRemotePlayer(id, data);
      },
      onPlayerLeave: (id) => {
        setRemotePlayers((prev) => prev.filter((x) => x.id !== id));
        engineRef.current?.removeRemotePlayer(id);
      },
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
    void mp.fetchRooms().then((rooms) => setMpRooms(rooms));

    if (!mountRef.current) return;
    const engine = new VoxelGameEngine(
      mountRef.current,
      settings,
      {
        onHudUpdate: (snap) => setHud(snap),
        onBlockInteract: (kind, x, y, z) => {
          setActivePanel('station');
          if (kind === 'chest' || kind === 'barrel' || kind === 'shulker') {
            setStationType(kind);
            setActiveChestKey(`${kind}:${x},${y},${z}`);
          } else {
            setStationType(kind as Recipe['station']);
          }
          engine.setPaused(true);
        },
        onCollectItem: collectItem,
        onConsumeActiveItem: consumeActiveItem,
        onGetActiveItemKey: () => invRef.current[slotRef.current]?.key ?? null,
        onGetOffhandKey: () => offhandRef.current?.key ?? null,
        onBlockMutated: (x, y, z, blockId, sync) => {
          if (sync && mpRef.current?.connected) {
            mpRef.current.sendBlockSet(x, y, z, blockId);
          }
        },
        onPointerLockChange: () => {},
        onHotbarWheel: (delta) => {
          setActiveSlot((cur) => (cur + delta + 9) % 9);
        },
        onDropHeld: handleDropHeld,
        onSwapOffhand: handleSwapOffhand,
        onOpenInventory: () => {
          setStationType('inventory');
          setActivePanel((cur) => (cur === 'inventory' || cur === 'station' ? null : 'inventory'));
        },
        onOpenChat: (withSlash) => {
          if (withSlash) setChatInput('/');
          setActivePanel('chat');
        },
        onToggleHideHud: () => {
          const next = { ...settingsRef.current, hideHud: !settingsRef.current.hideHud };
          handleSettingsChange(next);
        },
        onToggleDebug: () => {
          const next = { ...settingsRef.current, showDebug: !settingsRef.current.showDebug };
          handleSettingsChange(next);
        },
        onTogglePlayerList: (open) => {
          setShowPlayersTab((cur) => (open === undefined ? !cur : open));
        },
        onOpenTrade: (profession) => {
          setTradeProfession(profession);
          setActivePanel('trading');
        },
        onAchievement: unlockAchievement,
        onBreakBlockEvent: (blockKey, x, y, z) => {
          sandboxRef.current?.emitEvent('playerBreakBlock', { blockType: blockKey, x, y, z });
        },
        onPlaceBlockEvent: (blockKey, x, y, z) => {
          sandboxRef.current?.emitEvent('playerPlaceBlock', { blockType: blockKey, x, y, z });
        },
        onMoveBroadcast: (st) =>
          mpRef.current?.sendMove({ ...st, dimension: hudRef.current.vitals.dimension }),
      },
      20260719,
    );
    engineRef.current = engine;
    refreshStorage();

    return () => {
      sandbox.stop();
      mp.disconnect();
      engine.dispose();
      engineRef.current = null;
      mpRef.current = null;
      sandboxRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Global keyboard shortcuts respecting custom remappable key bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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

      const kb = settingsRef.current.keyBindings;
      if (e.code === 'Escape') {
        e.preventDefault();
        setActivePanel((cur) => (cur ? null : 'pause'));
      } else if (e.code === kb.inventory) {
        e.preventDefault();
        setStationType('inventory');
        setActivePanel((cur) => (cur === 'inventory' || cur === 'station' ? null : 'inventory'));
      } else if (e.code === kb.chat && !activePanel) {
        e.preventDefault();
        setActivePanel('chat');
      } else if (e.code === kb.command && !activePanel) {
        e.preventDefault();
        setChatInput('/');
        setActivePanel('chat');
      } else if (e.code === kb.hideHud) {
        e.preventDefault();
        handleSettingsChange({ ...settingsRef.current, hideHud: !settingsRef.current.hideHud });
      } else if (e.code === kb.debug) {
        e.preventDefault();
        handleSettingsChange({ ...settingsRef.current, showDebug: !settingsRef.current.showDebug });
      } else if (e.code === kb.screenshot) {
        e.preventDefault();
        engineRef.current?.captureScreenshot();
      } else if (e.code === kb.playerList) {
        e.preventDefault();
        setShowPlayersTab(true);
      } else if (e.code.startsWith('Digit') && !activePanel) {
        const n = parseInt(e.code.replace('Digit', ''), 10);
        if (n >= 1 && n <= 9) setActiveSlot(n - 1);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === settingsRef.current.keyBindings.playerList) {
        setShowPlayersTab(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activePanel, screen, handleSettingsChange]);

  const startGame = () => {
    enterFullscreen();
    setScreen('playing');
    setActivePanel(null);
    engineRef.current?.enterPlayMode();
    setTimeout(() => engineRef.current?.handleResize(), 120);
  };

  const refreshLiveRooms = useCallback(async () => {
    if (!mpRef.current) return;
    const rooms = await mpRef.current.fetchRooms();
    setMpRooms(rooms);
  }, []);

  const handleJoinLiveRoom = useCallback(
    (roomId: string, name: string, seed: number) => {
      const targetMode: GameMode = roomId === 'creative-lab' ? 'creative' : mode;
      if (seed !== activeWorld.seed || targetMode !== mode) {
        setMode(targetMode);
        setActiveWorld((prev) => ({ ...prev, id: `live-${roomId}`, name, seed, mode: targetMode }));
        engineRef.current?.loadWorldState(seed, 'overworld', targetMode, difficulty, [], 0.28, 'clear');
      }
      mpRef.current?.connect(roomId, playerName, playerColor, { x: 8, y: 36, z: 15 }, seed);
      setActivePanel(null);
      enterFullscreen();
      setScreen('playing');
      engineRef.current?.enterPlayMode();
      setTimeout(() => engineRef.current?.handleResize(), 120);
      showToast(`Connecting to ${name}...`);
    },
    [activeWorld.seed, difficulty, enterFullscreen, mode, playerColor, playerName, showToast],
  );

  // Crafting logic
  const handleCraft = (recipe: Recipe) => {
    const next = [...inventory];
    for (const ing of recipe.ingredients) {
      let need = ing.count;
      for (const s of next) {
        if (s && s.key === ing.key) need -= s.count;
      }
      if (need > 0) return;
    }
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
    soundEngine.playClick();
    if (recipe.output.key === 'crafting_table') unlockAchievement('bench_builder');
    if (recipe.output.key === 'furnace') unlockAchievement('furnace_master');
    if (recipe.output.key === 'enchanted_book') unlockAchievement('enchanter');
    if (recipe.output.key.startsWith('potion_')) unlockAchievement('potion_brewer');
    showToast(`Crafted ${registry.getItem(recipe.output.key)?.name ?? recipe.output.key}`);
  };

  const handleVillagerTrade = (trade: VillagerTrade) => {
    const next = [...invRef.current];
    let need = trade.costCount;
    const totalHave = next.reduce((s, st) => s + (st && st.key === trade.costKey ? st.count : 0), 0);
    if (totalHave < need) return;
    for (let i = 0; i < next.length && need > 0; i++) {
      const s = next[i];
      if (!s || s.key !== trade.costKey) continue;
      const take = Math.min(s.count, need);
      need -= take;
      next[i] = s.count - take <= 0 ? null : { ...s, count: s.count - take };
    }
    invRef.current = next;
    setInventory(next);
    collectItem(trade.outputKey, trade.outputCount);
    engineRef.current?.addXp(trade.xpReward);
    soundEngine.playTrade();
    unlockAchievement('trader');
    showToast(`Traded for ${trade.outputCount}× ${registry.getItem(trade.outputKey)?.name ?? trade.outputKey}`);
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
    if (slotIdx < 4 && armor[slotIdx]) {
      if (collectItem(armor[slotIdx]!.key, 1)) {
        const nextArmor = [...armor];
        nextArmor[slotIdx] = null;
        setArmor(nextArmor);
      }
    }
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
  const handleCreateWorld = async (name: string, seed: number, m: GameMode, d: Difficulty, seedProfileId?: string) => {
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
      gameRules: { ...DEFAULT_GAME_RULES },
      seedProfileId,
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
    setOffhand(null);
    setChests({});
    engineRef.current?.loadDeltasByDim({ overworld: [], nether: [], end: [] });
    engineRef.current?.setGameRules({ ...DEFAULT_GAME_RULES });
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
    engineRef.current?.loadDeltasByDim(data.deltasByDim);
    if (data.spawnPoint) {
      engineRef.current?.setSpawnPoint(data.spawnPoint.x, data.spawnPoint.y, data.spawnPoint.z);
    }
    if (data.meta.gameRules) {
      engineRef.current?.setGameRules(data.meta.gameRules);
    }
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

  const handleInstallSamplePack = async (file: File) => {
    const report = await importMinecraftPackage(file, activeWorld.id);
    await refreshStorage();
    if (report.success) {
      unlockAchievement('addon_installer');
      showToast(`Installed ${report.pack?.name ?? file.name}`);
    } else {
      showToast(report.errors[0] ?? 'Sample install failed');
    }
  };

  const timeLabel = `${Math.floor(hud.worldTime * 24).toString().padStart(2, '0')}:${Math.floor(((hud.worldTime * 24) % 1) * 60)
    .toString()
    .padStart(2, '0')}`;

  const facingLabel = (() => {
    const deg = (((hud.vitals.yaw * 180) / Math.PI) % 360 + 360) % 360;
    if (deg >= 315 || deg < 45) return 'South (+Z)';
    if (deg < 135) return 'East (+X)';
    if (deg < 225) return 'North (-Z)';
    return 'West (-X)';
  })();

  const offhandItem = offhand ? registry.getItem(offhand.key) : undefined;
  const activeInvStack = inventory[activeSlot];

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-[#0b0e11] text-[#eef2f0]">
      {/* Isolated WebGL2 Canvas Mount (zero React re-render churn) */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />

      {/* Damage / Lightning / Sleep Overlays */}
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
      {hud.sleeping && (
        <div className="pointer-events-none absolute inset-0 z-30 bg-[#050811]/75 flex items-center justify-center">
          <div className="text-sm font-display tracking-widest uppercase text-slate-200">
            Resting until dawn...
          </div>
        </div>
      )}

      {/* Subtle Underwater Tint */}
      {screen === 'playing' && hud.vitals.inWater && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-[#0d4a6e]/35" />
      )}

      {/* ================================================================= */}
      {/* TITLE SCREEN (Live World Camera Orbit + Bespoke SVG Title Lockup) */}
      {/* ================================================================= */}
      {screen === 'title' && activePanel === null && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto safe-pad-hud sm:p-10 bg-gradient-to-b from-black/45 via-transparent to-black/65">
          {/* Top Quiet Context + Fullscreen */}
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-200/85 shrink-0">
            <span className="truncate">{activeWorld.name} · Seed {activeWorld.seed}</span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline">
                {packs.filter((p) => p.enabled).length} Packs · {unlockedAchievements.size}/{ACHIEVEMENTS.length} Achievements
              </span>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="pointer-events-auto flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 bg-[#0b0e11]/75 hover:bg-[#19212a] text-slate-100 cursor-pointer"
                title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
              </button>
            </div>
          </div>

          {/* Center Lockup & Primary Actions */}
          <div className="pointer-events-auto flex flex-col items-center text-center gap-3 sm:gap-5 my-auto py-3">
            <svg viewBox="0 0 640 132" className="w-[min(560px,86vw)] h-auto drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]" aria-label="SS Craft">
              <defs>
                <linearGradient id="acMetal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="55%" stopColor="#d8e3df" />
                  <stop offset="100%" stopColor="#7b968a" />
                </linearGradient>
                <linearGradient id="acTop" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
              <g transform="translate(320, 26)">
                <polygon points="0,-20 22,-8 0,4 -22,-8" fill="url(#acTop)" />
                <polygon points="-22,-8 0,4 0,24 -22,12" fill="#0f766e" />
                <polygon points="22,-8 0,4 0,24 22,12" fill="#0c4a6e" />
                <polygon points="0,-20 22,-8 0,4 -22,-8" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1" />
              </g>
              <text
                x="320"
                y="102"
                textAnchor="middle"
                fill="url(#acMetal)"
                stroke="#0f1713"
                strokeWidth="3"
                paintOrder="stroke"
                style={{ fontFamily: "'Chakra Petch', sans-serif", fontWeight: 700, fontSize: '74px', letterSpacing: '0.14em' }}
              >
                SS CRAFT
              </text>
            </svg>

            <p className="text-xs sm:text-sm text-cyan-50/90 max-w-md drop-shadow">
              Next-gen PBR voxel sandbox with dimensions, bosses, redstone, instant live multiplayer, and Bedrock addon importing.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
              <button
                onClick={startGame}
                className="px-7 sm:px-9 py-3 sm:py-3.5 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-[#041a10] font-display font-bold text-sm sm:text-base tracking-wide rounded-xl shadow-[0_8px_28px_rgba(16,185,129,0.38)] transition-all cursor-pointer"
              >
                Play World
              </button>
              <button
                onClick={() => handleJoinLiveRoom('global-hub', 'Aether Valley Survival', 20260719)}
                className="px-6 sm:px-8 py-3 sm:py-3.5 bg-[#0a1a26]/92 hover:bg-[#0e2636] active:scale-[0.98] border border-cyan-400/60 text-cyan-200 font-display font-semibold text-sm sm:text-base tracking-wide rounded-xl shadow-[0_8px_26px_rgba(56,189,248,0.28)] transition-all cursor-pointer"
              >
                Play Live Hub
              </button>
            </div>

            {/* Instant Render Style Switcher */}
            <div className="flex flex-wrap justify-center items-center gap-1 bg-[#0b0e11]/82 border border-white/12 p-1 rounded-lg max-w-[96vw]">
              {(
                [
                  { id: 'vanilla_plus', label: 'Vanilla+', short: 'Vanilla+' },
                  { id: 'realistic', label: 'Realistic', short: 'Realistic' },
                  { id: 'pathtracing', label: 'Path Tracing / Cinematic', short: 'Cinematic' },
                ] as { id: RenderMode; label: string; short: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    const nextTex: 16 | 32 | 64 = m.id === 'vanilla_plus' ? 16 : m.id === 'realistic' ? 32 : 64;
                    const nextExp = m.id === 'vanilla_plus' ? 1.0 : m.id === 'realistic' ? 1.1 : 1.24;
                    handleSettingsChange({ ...settings, renderMode: m.id, textureQuality: nextTex, exposure: nextExp });
                    engineRef.current?.setRenderMode(m.id);
                  }}
                  className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.renderMode === m.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{m.short}</span>
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              ))}
            </div>

            {/* Secondary Menu Bar */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[96vw]">
              <button onClick={() => setActivePanel('worlds')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Worlds
              </button>
              <button onClick={() => setActivePanel('servers')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Servers
              </button>
              <button onClick={() => setActivePanel('multiplayer')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Rooms
              </button>
              <button onClick={() => setActivePanel('import')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Add-ons
              </button>
              <button onClick={() => setActivePanel('library')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Library
              </button>
              <button onClick={() => setActivePanel('achievements')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Goals
              </button>
              <button onClick={() => setActivePanel('controls')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Controls
              </button>
              <button onClick={() => setActivePanel('settings')} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-[#11161c]/88 hover:bg-[#1a222b] border border-white/15 text-slate-100 text-xs font-medium rounded-lg transition-colors cursor-pointer">
                Settings
              </button>
            </div>
          </div>

          <div className="hidden sm:block text-center text-xs text-slate-200/80 tracking-wide shrink-0">
            WASD Move · Q Drop · F Offhand · E Inventory · T Chat · / Command · F1 HUD · F3 Debug · F5 View · Tab Players
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ACTIVE GAMEPLAY HUD (Respects F1 hideHud, Zero backdrop-blur)     */}
      {/* ================================================================= */}
      {screen === 'playing' && !settings.hideHud && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-pad-hud sm:p-4">
          {/* Top Row */}
          <div className="flex items-start justify-between gap-2">
            {/* Compact Top-Left World Readout */}
            <div className="space-y-2 min-w-0 max-w-[calc(100vw-200px)] sm:max-w-none">
              <div className="bg-[#0b0e11]/72 border border-white/10 rounded-lg px-2 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs text-slate-200 font-mono tabular-nums truncate">
                <span>
                  {Math.floor(hud.vitals.x)}, {Math.floor(hud.vitals.y)}, {Math.floor(hud.vitals.z)}
                </span>
                <span className="hidden sm:inline">
                  <span className="mx-1.5 text-slate-500">·</span>
                  <span className="capitalize">{hud.vitals.biome}</span>
                  <span className="mx-1.5 text-slate-500">·</span>
                  <span>{hud.temperature}</span>
                  <span className="mx-1.5 text-slate-500">·</span>
                  <span>{timeLabel}</span>
                  <span className="mx-1.5 text-slate-500">·</span>
                  <span className="capitalize">{hud.weather}</span>
                </span>
                <span className="mx-1 sm:mx-1.5 text-slate-500">·</span>
                <span>{hud.fps} FPS</span>
                {mpConnected && (
                  <>
                    <span className="mx-1 sm:mx-1.5 text-slate-500">·</span>
                    <span className="text-emerald-400">{hud.mpPlayerCount}</span>
                  </>
                )}
              </div>

              {/* F3 Debug Overlay */}
              {settings.showDebug && (
                <div className="bg-[#0b0e11]/82 border border-white/12 rounded-lg p-3 text-[11px] font-mono tabular-nums text-slate-200 space-y-0.5 max-w-[280px]">
                  <div className="text-emerald-400 font-semibold mb-1">SS Craft Debug (F3)</div>
                  <div>Dimension: {hud.vitals.dimension} · Seed: {activeWorld.seed}</div>
                  <div>Facing: {facingLabel}</div>
                  <div>Chunks: {hud.loadedChunks} · Entities: {hud.entityCount}</div>
                  <div>Spawn: {hud.spawnPoint.x}, {hud.spawnPoint.y}, {hud.spawnPoint.z}</div>
                  <div>Flying: {String(hud.vitals.flying)} · Ground: {String(hud.vitals.onGround)}</div>
                  <div>Fishing: {hud.fishingCast ? 'Cast' : 'Idle'} · Shield: {hud.holdingShield ? 'Raised' : 'Off'}</div>
                </div>
              )}

              {/* Active Potion Effects */}
              {hud.activeEffects.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {hud.activeEffects.map((eff) => (
                    <div
                      key={eff.id}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-white/12 bg-[#0b0e11]/80 text-[11px] font-mono tabular-nums"
                    >
                      <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: eff.color }} />
                      <span className="text-white">{eff.name} {formatRoman(eff.amplifier + 1)}</span>
                      <span className="text-slate-400">{Math.ceil(eff.remaining)}s</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Boss Health Bar (Top Center) */}
            {hud.boss && (
              <div className="flex-1 max-w-md mx-auto bg-[#0b0e11]/82 border border-purple-400/40 rounded-lg px-4 py-2">
                <div className="flex justify-between text-xs font-semibold text-purple-200 mb-1">
                  <span>{hud.boss.name}</span>
                  <span className="font-mono tabular-nums">
                    {Math.ceil(hud.boss.health)}/{hud.boss.maxHealth}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-600 to-fuchsia-400 transition-all"
                    style={{ width: `${Math.max(0, Math.min(100, (hud.boss.health / hud.boss.maxHealth) * 100))}%` }}
                  />
                </div>
              </div>
            )}

            {/* Right Utility Buttons & Scoreboard */}
            <div className="flex flex-col items-end gap-2 shrink-0">
              <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
                <button
                  onClick={toggleFullscreen}
                  className="p-1.5 sm:p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                  title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                </button>
                <button
                  onClick={() => {
                    setStationType('inventory');
                    setActivePanel('inventory');
                  }}
                  className="p-1.5 sm:p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                  title="Inventory (E)"
                >
                  <Backpack className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <button
                  onClick={() => engineRef.current?.cyclePerspective()}
                  className="hidden sm:inline-flex p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                  title="Camera Perspective (F5)"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setActivePanel('chat')}
                  className="p-1.5 sm:p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                  title="Chat & Commands (T / /)"
                >
                  <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <button
                  onClick={() => handleSettingsChange({ ...settings, muted: !settings.muted })}
                  className="p-1.5 sm:p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                  title="Toggle Audio"
                >
                  {settings.muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                </button>
                <button
                  onClick={() => setActivePanel('pause')}
                  className="p-1.5 sm:p-2 bg-[#0b0e11]/75 hover:bg-[#19212a] border border-white/12 rounded-lg text-slate-200 cursor-pointer"
                  title="Pause (Esc)"
                >
                  <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>

              {hud.scoreboard && (
                <div className="bg-[#0b0e11]/80 border border-white/12 rounded-lg px-3 py-2 text-xs min-w-[160px]">
                  <div className="font-semibold text-amber-300 border-b border-white/10 pb-1 mb-1">
                    {hud.scoreboard.objective}
                  </div>
                  {hud.scoreboard.entries.map((entry) => (
                    <div key={entry.name} className="flex justify-between gap-4 font-mono tabular-nums">
                      <span className="text-slate-200">{entry.name}</span>
                      <span className="text-emerald-400">{entry.score}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center Title Banner (/title) */}
          {hud.titleBanner && (
            <div
              className="pointer-events-none fixed inset-x-0 top-[28%] text-center"
              style={{ opacity: hud.titleBanner.alpha }}
            >
              <div className="font-display text-3xl sm:text-5xl font-bold tracking-wider text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]">
                {hud.titleBanner.title}
              </div>
              {hud.titleBanner.subtitle && (
                <div className="text-sm sm:text-base text-amber-200 mt-1 drop-shadow">
                  {hud.titleBanner.subtitle}
                </div>
              )}
            </div>
          )}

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
                    <span className="ml-1.5 text-red-400 font-mono tabular-nums">P{hud.targetBlock.power}</span>
                  )}
                </div>
              )}
              {!hud.pointerLocked && !settings.mobileControls && !isTouchRef.current && (
                <button
                  onClick={() => engineRef.current?.requestPointerLock()}
                  className="pointer-events-auto absolute top-[62%] px-4 py-1.5 bg-[#0b0e11]/82 hover:bg-emerald-600 border border-white/20 text-xs text-white rounded-md cursor-pointer"
                >
                  Click to capture mouse look
                </button>
              )}
            </div>
          )}

          {/* Bottom HUD Stack: Status / Vitals / XP Bar / Offhand + Hotbar */}
          <div className="flex flex-col items-center gap-1.5">
            {(toast || (settings.subtitles && hud.subtitle)) && (
              <div className="text-xs text-white bg-[#0b0e11]/80 border border-white/12 px-3 py-1 rounded-md">
                {toast || hud.subtitle}
              </div>
            )}

            {mode !== 'creative' && mode !== 'spectator' && (
              <div className="w-[min(480px,92vw)] space-y-1">
                <div className="flex items-center justify-between px-1 text-xs font-mono tabular-nums">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 text-rose-400 bg-[#0b0e11]/75 px-2 py-0.5 rounded border border-white/8">
                      <Heart className="w-3.5 h-3.5 fill-rose-500" />
                      {Math.ceil(hud.vitals.health)}/{hud.vitals.maxHealth}
                    </span>
                    {hud.vitals.armor > 0 && (
                      <span className="flex items-center gap-1 text-sky-300 bg-[#0b0e11]/75 px-2 py-0.5 rounded border border-white/8">
                        <Shield className="w-3.5 h-3.5" />
                        {hud.vitals.armor}
                      </span>
                    )}
                    {hud.holdingShield && (
                      <span className="text-emerald-300 bg-[#0b0e11]/75 px-2 py-0.5 rounded border border-emerald-400/35">
                        Blocking
                      </span>
                    )}
                    {hud.vitals.oxygen < 20 && (
                      <span className="text-cyan-300 bg-[#0b0e11]/75 px-2 py-0.5 rounded border border-white/8">
                        O2 {Math.ceil(hud.vitals.oxygen)}
                      </span>
                    )}
                  </div>
                  <span className="text-emerald-400">Lv.{hud.vitals.level}</span>
                  <span className="text-amber-300 bg-[#0b0e11]/75 px-2 py-0.5 rounded border border-white/8">
                    Food {Math.ceil(hud.vitals.hunger)}/20
                  </span>
                </div>
                <div className="h-1 rounded-full bg-[#0b0e11]/85 border border-white/10 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${Math.min(100, (hud.vitals.xp / Math.max(1, hud.xpToNext)) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Offhand + 9-Slot Responsive Hotbar (fits 320px+ portrait & full PC) */}
            <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 max-w-full">
              {offhand && (
                <button
                  onClick={handleSwapOffhand}
                  className="relative w-[clamp(30px,8.5vw,44px)] h-[clamp(30px,8.5vw,44px)] rounded-lg border border-sky-400/45 bg-[#0b0e11]/85 flex items-center justify-center shrink-0 cursor-pointer"
                  title={`Offhand: ${offhandItem?.name ?? offhand.key} (F to swap)`}
                >
                  <span className="absolute top-0.5 left-0.5 text-[7px] sm:text-[8px] font-mono text-sky-300">F</span>
                  <ItemIcon itemKey={offhand.key} size={24} className="w-[70%] h-[70%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]" />
                </button>
              )}
              <div className="flex items-center gap-0.5 sm:gap-1 bg-[#0b0e11]/82 border border-white/12 p-0.5 sm:p-1 rounded-xl shadow-xl">
                {inventory.slice(0, 9).map((st, idx) => {
                  const item = st ? registry.getItem(st.key) : undefined;
                  const active = activeSlot === idx;
                  const hasEnch = Boolean(st?.enchantments && Object.keys(st.enchantments).length > 0);
                  return (
                    <button
                      key={idx}
                      onClick={() => setActiveSlot(idx)}
                      className={`relative w-[clamp(30px,9.2vw,48px)] h-[clamp(30px,9.2vw,48px)] rounded-md sm:rounded-lg border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                        active
                          ? 'bg-emerald-500/22 border-emerald-400 scale-[1.04]'
                          : hasEnch
                            ? 'bg-[#1c1330]/80 border-purple-400/45'
                            : 'bg-black/35 border-white/8 hover:border-white/25'
                      }`}
                      title={item?.name ?? `Slot ${idx + 1}`}
                    >
                      <span className="hidden sm:inline absolute top-0.5 left-1 text-[9px] font-mono text-slate-400">{idx + 1}</span>
                      {hasEnch && <Sparkles className="absolute top-0.5 right-0.5 w-2 h-2 sm:w-2.5 sm:h-2.5 text-purple-300" />}
                      {item && (
                        <ItemIcon itemKey={item.key} size={32} className="w-[72%] h-[72%] drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]" />
                      )}
                      {st && st.count > 1 && (
                        <span className="absolute bottom-0 right-0.5 sm:bottom-0.5 sm:right-1 text-[9px] sm:text-[10px] font-mono tabular-nums font-bold text-white drop-shadow">
                          {st.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {activeInvStack && (
              <div className="hidden sm:block text-[11px] text-slate-300/85">
                {activeInvStack.customName ?? registry.getItem(activeInvStack.key)?.name ?? activeInvStack.key}
              </div>
            )}
          </div>

          {/* Customizable Android / Mobile Multi-Touch Controls */}
          {settings.mobileControls && activePanel === null && (
            <MobileControls
              config={settings.mobileHud}
              sneaking={hud.vitals.sneaking}
              sprinting={hud.vitals.sprinting}
              onMove={(x, y) => engineRef.current?.setTouchInput(x, y)}
              onLook={(dx, dy) => engineRef.current?.addTouchLook(dx, dy)}
              onJumpStart={() => engineRef.current?.setTouchJump(true)}
              onJumpEnd={() => engineRef.current?.setTouchJump(false)}
              onBreakStart={() => {
                engineRef.current?.triggerPrimaryAction();
                engineRef.current?.setTouchMining(true);
              }}
              onBreakEnd={() => engineRef.current?.setTouchMining(false)}
              onPlace={() => engineRef.current?.triggerSecondaryAction()}
              onToggleSneak={() => engineRef.current?.setTouchSneak(!hud.vitals.sneaking)}
              onToggleSprint={() => engineRef.current?.setTouchSprint(!hud.vitals.sprinting)}
              onDrop={handleDropHeld}
              onOpenInventory={() => {
                setStationType('inventory');
                setActivePanel('inventory');
              }}
              onCyclePerspective={() => engineRef.current?.cyclePerspective()}
            />
          )}
        </div>
      )}

      {/* Tab Multiplayer Player List Overlay */}
      {screen === 'playing' && showPlayersTab && (
        <PlayersListOverlay
          roomName={mpRoomName}
          localName={playerName}
          localHealth={Math.ceil(hud.vitals.health)}
          localMode={mode}
          remotePlayers={remotePlayers}
          packs={packs}
        />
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
                : `Respawn at ${hud.spawnPoint.x}, ${hud.spawnPoint.y}, ${hud.spawnPoint.z}.`}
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/78 safe-pad-modal">
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#11161c] border border-white/12 rounded-xl p-5 sm:p-6 space-y-3 shadow-2xl">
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
              <button onClick={() => persistCurrentWorld(false)} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Save className="w-3.5 h-3.5" /> Save World
              </button>
              <button onClick={() => engineRef.current?.captureScreenshot()} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" /> Screenshot (F2)
              </button>
              <button onClick={() => setActivePanel('worlds')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg cursor-pointer">
                Worlds
              </button>
              <button onClick={() => setActivePanel('servers')} className="py-2 bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Users className="w-3.5 h-3.5" /> Servers
              </button>
              <button onClick={() => setActivePanel('multiplayer')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Users className="w-3.5 h-3.5" /> Rooms
              </button>
              <button onClick={() => setActivePanel('import')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Add-ons
              </button>
              <button onClick={() => setActivePanel('library')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Library className="w-3.5 h-3.5" /> Library
              </button>
              <button onClick={() => setActivePanel('achievements')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Award className="w-3.5 h-3.5" /> Achievements
              </button>
              <button onClick={() => setActivePanel('controls')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Keyboard className="w-3.5 h-3.5" /> Controls
              </button>
              <button onClick={() => setActivePanel('storage')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <HardDrive className="w-3.5 h-3.5" /> Storage
              </button>
              <button onClick={() => setActivePanel('settings')} className="py-2 bg-white/8 hover:bg-white/14 border border-white/10 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Settings className="w-3.5 h-3.5" /> Settings
              </button>
              <button onClick={toggleFullscreen} className="col-span-2 py-2 bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-100 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer">
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              </button>
            </div>
            <button
              onClick={() => {
                persistCurrentWorld(false);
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
      {/* CHAT & COMMAND PANEL (Live Autocomplete)                          */}
      {/* ================================================================= */}
      {activePanel === 'chat' && (
        <div className="fixed top-14 sm:top-auto sm:bottom-24 left-2 right-2 sm:left-4 sm:right-auto z-40 sm:w-[min(460px,92vw)] bg-[#0b0e11]/94 border border-white/15 rounded-xl overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 text-xs text-slate-300">
            <span>{mpConnected ? `Room: ${mpRoomName}` : 'Chat & Commands (/help for list)'}</span>
            <button onClick={() => setActivePanel(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-52 overflow-y-auto p-3 space-y-1.5 text-xs">
            {chatMessages.length === 0 ? (
              <p className="text-slate-500">Type a message or try /help, /give diamond 8, /summon warden, /dimension end.</p>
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
          {commandSuggestions.length > 0 && (
            <div className="flex flex-wrap gap-1 px-3 py-2 border-t border-white/8 bg-black/50">
              {commandSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setChatInput(s)}
                  className="px-2 py-0.5 rounded bg-white/8 hover:bg-emerald-600/40 text-[11px] font-mono text-emerald-200 cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const text = chatInput.trim();
              if (!text) return;
              if (text.startsWith('/')) {
                runCommandString(text);
                if (mpRef.current?.connected && (/^\/(weather|time)\s/i.test(text))) {
                  mpRef.current.sendChat(text);
                }
              } else if (mpRef.current?.connected) {
                mpRef.current.sendChat(text);
              } else {
                setChatMessages((p) => [
                  ...p,
                  { id: String(Date.now()), sender: playerName, text, color: playerColor, timestamp: Date.now() },
                ]);
              }
              setChatInput('');
            }}
            className="flex border-t border-white/10"
          >
            <input
              autoFocus
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab' && commandSuggestions.length > 0) {
                  e.preventDefault();
                  setChatInput(commandSuggestions[0]);
                } else if (e.key === 'Escape') {
                  setActivePanel(null);
                }
              }}
              placeholder="Say something or type /command (Tab completes)..."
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
          chestTitle={`${stationType === 'shulker' ? 'Shulker Box' : stationType === 'barrel' ? 'Barrel' : 'Chest'} (${activeChestKey})`}
          onClose={() => setActivePanel(null)}
          onCraft={handleCraft}
          onEquipArmor={handleEquipArmor}
          onSwapSlots={handleSwapSlots}
          onSplitStack={handleSplitStack}
          onMergeStack={handleMergeStack}
          onSortBackpack={handleSortBackpack}
          onSwapOffhand={handleSwapOffhand}
          onMoveChest={handleMoveChest}
          onSetActiveSlot={setActiveSlot}
          activeSlot={activeSlot}
        />
      )}

      {activePanel === 'import' && (
        <ImportModal
          activeWorldId={activeWorld.id}
          packs={packs}
          scriptLogCount={scriptLogCount}
          onClose={() => setActivePanel(null)}
          onOpenLibrary={() => setActivePanel('library')}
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
            registry.clearPackBlocks(id);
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
          onOpenControls={() => setActivePanel('controls')}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'controls' && (
        <ControlsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'achievements' && (
        <AchievementsModal
          unlocked={unlockedAchievements}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'trading' && (
        <TradingModal
          profession={tradeProfession}
          inventory={inventory}
          onTrade={handleVillagerTrade}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'storage' && (
        <StorageModal onClose={() => setActivePanel(null)} />
      )}

      {activePanel === 'library' && (
        <LibraryModal
          onInstallSample={handleInstallSamplePack}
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

      {activePanel === 'servers' && (
        <ServerBrowserModal
          defaultUsername={playerName}
          liveRooms={mpRooms}
          onRefreshLiveRooms={refreshLiveRooms}
          onJoinLiveRoom={handleJoinLiveRoom}
          onClose={() => setActivePanel(null)}
          onOpenPrivateRooms={() => setActivePanel('multiplayer')}
          onInstallResourcePack={handleInstallSamplePack}
          onLaunchSeedWorld={(name, seed, profileId) => {
            handleCreateWorld(name, seed, mode, difficulty, profileId);
          }}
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
            const addonNames = packs.filter((p) => p.enabled).map((p) => p.name);
            const room = await mpRef.current?.createRoom(roomNameInput, activeWorld.seed, addonNames);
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
