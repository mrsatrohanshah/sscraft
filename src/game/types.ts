export type GameMode = 'survival' | 'creative' | 'hardcore' | 'adventure' | 'spectator';
export type Difficulty = 'peaceful' | 'easy' | 'normal' | 'hard';
export type WeatherType = 'clear' | 'rain' | 'storm' | 'snow' | 'fog' | 'dust';
export type CameraPerspective = 'first' | 'third-back' | 'third-front';
export type RenderMode = 'vanilla_plus' | 'realistic' | 'pathtracing';
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra' | 'cinematic';
export type BiomeId = 'plains' | 'forest' | 'desert' | 'taiga' | 'mountains' | 'ocean' | 'mesa';
export type DimensionId = 'overworld' | 'nether' | 'end';

export type EnchantmentId = 'sharpness' | 'efficiency' | 'unbreaking' | 'protection' | 'fortune' | 'power' | 'looting' | 'feather_falling';

export type EffectType = 'speed' | 'slowness' | 'strength' | 'regeneration' | 'healing' | 'night_vision' | 'fire_resistance' | 'jump_boost' | 'haste' | 'resistance' | 'poison';

export interface ActiveEffect {
  id: EffectType;
  name: string;
  amplifier: number; // 0 = I, 1 = II, etc.
  remaining: number; // seconds
  duration: number;
  color: string;
}

export interface KeyBindings {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  sneak: string;
  sprint: string;
  inventory: string;
  drop: string;
  swapOffhand: string;
  chat: string;
  command: string;
  perspective: string;
  hideHud: string;
  screenshot: string;
  debug: string;
  playerList: string;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sneak: 'ShiftLeft',
  sprint: 'ControlLeft',
  inventory: 'KeyE',
  drop: 'KeyQ',
  swapOffhand: 'KeyF',
  chat: 'KeyT',
  command: 'Slash',
  perspective: 'F5',
  hideHud: 'F1',
  screenshot: 'F2',
  debug: 'F3',
  playerList: 'Tab',
};

export interface MobileHudConfig {
  handedness: 'right' | 'left';
  joystickMode: 'fixed' | 'floating';
  joystickSize: number; // 0.7..1.4
  buttonSize: number; // 0.7..1.4
  opacity: number; // 0.25..1.0
  touchCameraSensitivity: number; // 0.4..2.0
  joystickSensitivity: number; // 0.5..1.6
  doubleTapSprint: boolean;
  showHotbarShortcuts: boolean;
}

export const DEFAULT_MOBILE_HUD: MobileHudConfig = {
  handedness: 'right',
  joystickMode: 'fixed',
  joystickSize: 1.0,
  buttonSize: 1.0,
  opacity: 0.72,
  touchCameraSensitivity: 1.0,
  joystickSensitivity: 1.0,
  doubleTapSprint: true,
  showHotbarShortcuts: true,
};

export interface GameRules {
  keepInventory: boolean;
  doDaylightCycle: boolean;
  doWeatherCycle: boolean;
  doMobSpawning: boolean;
  mobGriefing: boolean;
  fallDamage: boolean;
  pvp: boolean;
  naturalRegeneration: boolean;
  showCoordinates: boolean;
  randomTickSpeed: number;
}

export const DEFAULT_GAME_RULES: GameRules = {
  keepInventory: false,
  doDaylightCycle: true,
  doWeatherCycle: true,
  doMobSpawning: true,
  mobGriefing: true,
  fallDamage: true,
  pvp: true,
  naturalRegeneration: true,
  showCoordinates: true,
  randomTickSpeed: 3,
};

export interface BlockDef {
  id: number;
  key: string;
  name: string;
  solid: boolean;
  transparent: boolean;
  liquid?: boolean;
  replaceable?: boolean;
  hardness: number;
  toolType?: 'pickaxe' | 'axe' | 'shovel' | 'hoe' | 'shears' | 'none';
  minTier?: number;
  drops?: string;
  dropCount?: number;
  emissive?: number;
  color: string;
  topColor?: string;
  sideColor?: string;
  bottomColor?: string;
  roughness: number;
  metalness: number;
  shape?: 'cube' | 'slab' | 'cross' | 'flat' | 'torch' | 'fence' | 'door' | 'door_open' | 'stairs' | 'dust' | 'lever' | 'lever_on' | 'wall' | 'rail' | 'bed' | 'trapdoor' | 'trapdoor_open' | 'sign' | 'banner' | 'crop' | 'portal';
  redstone?: 'source' | 'wire' | 'repeater' | 'comparator' | 'lamp' | 'piston' | 'sticky_piston' | 'observer' | 'hopper' | 'dispenser' | 'dropper' | 'note_block' | 'target' | 'door' | 'tnt' | 'plate' | 'button' | 'lever' | 'rail' | 'powered_rail' | 'detector_rail';
  interactive?: 'crafting' | 'furnace' | 'blast_furnace' | 'smoker' | 'anvil' | 'enchanting' | 'brewing' | 'smithing' | 'stonecutter' | 'chest' | 'barrel' | 'shulker' | 'dispenser' | 'dropper' | 'note_block' | 'door' | 'trapdoor' | 'lever' | 'button' | 'tnt' | 'bed' | 'sign' | 'portal_nether' | 'portal_end';
  tileTop: number;
  tileSide: number;
  tileBottom: number;
  flammable?: boolean;
  sound: 'grass' | 'stone' | 'wood' | 'sand' | 'glass' | 'metal' | 'snow' | 'water' | 'leaves';
  customPackId?: string;
}

export interface ItemDef {
  key: string;
  name: string;
  category: 'block' | 'tool' | 'weapon' | 'armor' | 'food' | 'material' | 'redstone' | 'potion' | 'spawn_egg' | 'misc';
  stackSize: number;
  color: string;
  accent?: string;
  blockId?: number;
  toolType?: 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe' | 'shield' | 'fishing_rod' | 'bow';
  tier?: number;
  miningSpeed?: number;
  damage?: number;
  durability?: number;
  armorSlot?: 'helmet' | 'chestplate' | 'leggings' | 'boots';
  armorPoints?: number;
  hungerRestore?: number;
  saturationRestore?: number;
  effectType?: EffectType;
  effectDuration?: number;
  effectAmplifier?: number;
  spawnMobKind?: MobKind;
  description: string;
  smeltOutput?: string;
  fuelValue?: number;
  customPackId?: string;
}

export interface ItemStack {
  key: string;
  count: number;
  durability?: number;
  enchantments?: Partial<Record<EnchantmentId, number>>;
  customName?: string;
  lore?: string[];
}

export interface Recipe {
  id: string;
  station: 'hand' | 'crafting' | 'furnace' | 'blast_furnace' | 'smoker' | 'smithing' | 'stonecutter' | 'anvil' | 'brewing' | 'enchanting';
  ingredients: { key: string; count: number }[];
  output: { key: string; count: number };
  description?: string;
  customPackId?: string;
}

export interface GameSettings {
  renderMode: RenderMode;
  preset: GraphicsPreset;
  renderDistance: number;
  shadowQuality: 'off' | 'low' | 'medium' | 'high';
  textureQuality: 16 | 32 | 64;
  antiAliasing: boolean;
  anisotropicFiltering: boolean;
  ambientOcclusion: boolean;
  reflections: boolean;
  volumetricLighting: boolean;
  bloom: boolean;
  dynamicResolution: boolean;
  fogDensity: number;
  exposure: number;
  fpsLimit: number;
  fov: number;
  mouseSensitivity: number;
  invertMouse: boolean;
  autoJump: boolean;
  perspective: CameraPerspective;
  soundVolume: number;
  muted: boolean;
  uiScale: number;
  reducedMotion: boolean;
  subtitles: boolean;
  highContrast: boolean;
  mobileControls: boolean;
  colorblindMode: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
  keyBindings: KeyBindings;
  mobileHud: MobileHudConfig;
  autoSaveMinutes: number;
  hideHud: boolean;
  showDebug: boolean;
}

export interface PlayerVitals {
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  saturation: number;
  armor: number;
  oxygen: number;
  level: number;
  xp: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  biome: BiomeId;
  dimension: DimensionId;
  inWater: boolean;
  onGround: boolean;
  flying: boolean;
  sneaking: boolean;
  sprinting: boolean;
  dead: boolean;
}

export interface WorldMetadata {
  id: string;
  name: string;
  seed: number;
  mode: GameMode;
  difficulty: Difficulty;
  dimension: DimensionId;
  createdAt: number;
  lastPlayed: number;
  worldTime: number;
  weather: WeatherType;
  modificationCount: number;
  importedFrom?: string;
  compatibilityNotes?: string[];
  playerPos?: { x: number; y: number; z: number };
  spawnPoint?: { x: number; y: number; z: number };
  enabledPackIds?: string[];
  gameRules?: GameRules;
  formatVersion?: number;
  seedProfileId?: string;
}

export interface CustomEntityDef {
  id: string;
  name: string;
  packId: string;
  health: number;
  speed: number;
  scale: number;
  color: string;
  accentColor?: string;
  category: 'passive' | 'hostile' | 'neutral' | 'boss';
  attackDamage?: number;
  lootItem?: string;
  hasComponents: string[];
}

export interface PackManifest {
  id: string;
  uuid: string;
  name: string;
  description: string;
  version: string;
  type: 'resource' | 'behavior' | 'addon' | 'world' | 'structure' | 'template';
  edition: 'bedrock' | 'java' | 'aethercraft' | 'unknown';
  enabled: boolean;
  order: number;
  installedAt: number;
  fileName: string;
  fileSize: number;
  dependencies: string[];
  missingDependencies: string[];
  textureOverrides: Record<string, string>;
  customBlocks: { key: string; name: string; color: string; hardness?: number; emissive?: number }[];
  customRecipes: Recipe[];
  customEntities?: CustomEntityDef[];
  scripts?: { path: string; code: string }[];
  functions?: Record<string, string>;
  lootTables?: Record<string, unknown>;
  spawnRules?: Record<string, unknown>;
  tradeTables?: Record<string, unknown>;
  geoModels?: Record<string, unknown>;
  scriptApiVersion?: string;
  warnings: string[];
  errors: string[];
  stats: {
    fileCount: number;
    texturesLoaded: number;
    recipesLoaded: number;
    entitiesDetected: number;
    structuresDetected: number;
    chunksDetected: number;
    scriptsDetected?: number;
    functionsDetected?: number;
  };
  rawManifest?: Record<string, unknown>;
}

export interface AddonConflict {
  severity: 'warn' | 'error';
  subject: string;
  packNames: string[];
  detail: string;
}

export interface ImportReport {
  success: boolean;
  fileName: string;
  detectedType: PackManifest['type'];
  edition: PackManifest['edition'];
  pack?: PackManifest;
  worldCreated?: WorldMetadata;
  summary: string[];
  warnings: string[];
  errors: string[];
  unsupported: string[];
  backupCreated?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  color: string;
  timestamp: number;
  system?: boolean;
}

export interface RemotePlayer {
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
  dimension?: DimensionId;
}

export interface MultiplayerRoomInfo {
  id: string;
  name: string;
  seed: number;
  playerCount: number;
  maxPlayers: number;
  weather: WeatherType;
  worldTime: number;
  modifications: number;
  addons?: string[];
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  category: 'story' | 'mining' | 'combat' | 'redstone' | 'dimensions' | 'addons';
  color: string;
  xpReward: number;
}

export interface VillagerTrade {
  id: string;
  profession: 'farmer' | 'blacksmith' | 'librarian' | 'cleric' | 'toolsmith';
  costKey: string;
  costCount: number;
  outputKey: string;
  outputCount: number;
  maxUses: number;
  xpReward: number;
}

export interface BossInfo {
  id: string;
  name: string;
  health: number;
  maxHealth: number;
  kind: 'aether_dragon' | 'warden';
}

export interface ScoreboardState {
  objective: string;
  entries: { name: string; score: number }[];
}

export type ActivePanel =
  | null
  | 'inventory'
  | 'crafting'
  | 'furnace'
  | 'chest'
  | 'barrel'
  | 'shulker'
  | 'station'
  | 'pause'
  | 'settings'
  | 'controls'
  | 'import'
  | 'worlds'
  | 'multiplayer'
  | 'servers'
  | 'packs'
  | 'library'
  | 'storage'
  | 'achievements'
  | 'trading'
  | 'character'
  | 'players'
  | 'chat';

export interface HudSnapshot {
  vitals: PlayerVitals;
  worldTime: number;
  weather: WeatherType;
  fps: number;
  loadedChunks: number;
  entityCount: number;
  targetBlock: { key: string; name: string; x: number; y: number; z: number; power: number } | null;
  miningProgress: number;
  activeSlot: number;
  subtitle: string;
  hitFlash: number;
  lightningFlash: number;
  pointerLocked: boolean;
  mpConnected: boolean;
  mpPlayerCount: number;
  mpRoomName: string;
  activeEffects: ActiveEffect[];
  boss: BossInfo | null;
  titleBanner: { title: string; subtitle: string; alpha: number } | null;
  sleeping: boolean;
  spawnPoint: { x: number; y: number; z: number };
  fishingCast: boolean;
  scoreboard: ScoreboardState | null;
  temperature: string;
  xpToNext: number;
  offhandKey: string | null;
  holdingShield: boolean;
}

export type MobKind =
  | 'pig'
  | 'cow'
  | 'sheep'
  | 'chicken'
  | 'villager'
  | 'zombie'
  | 'skeleton'
  | 'creeper'
  | 'spider'
  | 'squid'
  | 'bird'
  | 'golem'
  | 'aether_dragon'
  | 'warden'
  | 'custom';

export interface MobInfo {
  id: string;
  kind: MobKind;
  name: string;
  category: 'passive' | 'hostile' | 'neutral' | 'villager' | 'aquatic' | 'flying' | 'boss';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  health: number;
  maxHealth: number;
  hurtTimer: number;
  fuseTimer: number;
  attackWindup: number;
  wanderTimer: number;
  targetYaw: number;
  state: 'idle' | 'wander' | 'chase' | 'flee' | 'windup';
  profession?: VillagerTrade['profession'];
  customDef?: CustomEntityDef;
  breedCooldown?: number;
}

