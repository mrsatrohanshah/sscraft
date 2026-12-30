export type GameMode = 'survival' | 'creative' | 'hardcore' | 'adventure' | 'spectator';
export type Difficulty = 'peaceful' | 'easy' | 'normal' | 'hard';
export type WeatherType = 'clear' | 'rain' | 'storm' | 'snow' | 'fog' | 'dust';
export type CameraPerspective = 'first' | 'third-back' | 'third-front';
export type RenderMode = 'vanilla_plus' | 'realistic' | 'pathtracing';
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra' | 'cinematic';
export type BiomeId = 'plains' | 'forest' | 'desert' | 'taiga' | 'mountains' | 'ocean' | 'mesa';
export type DimensionId = 'overworld' | 'nether' | 'end';

export interface BlockDef {
  id: number;
  key: string;
  name: string;
  solid: boolean;
  transparent: boolean;
  liquid?: boolean;
  replaceable?: boolean;
  hardness: number; // seconds with bare hand
  toolType?: 'pickaxe' | 'axe' | 'shovel' | 'hoe' | 'shears' | 'none';
  minTier?: number; // 0=hand, 1=wood, 2=stone, 3=iron, 4=diamond
  drops?: string; // item key
  dropCount?: number;
  emissive?: number; // 0..1
  color: string; // base UI swatch color
  topColor?: string;
  sideColor?: string;
  bottomColor?: string;
  roughness: number;
  metalness: number;
  shape?: 'cube' | 'slab' | 'cross' | 'flat' | 'torch' | 'fence' | 'door' | 'stairs' | 'dust' | 'lever';
  redstone?: 'source' | 'wire' | 'repeater' | 'lamp' | 'piston' | 'sticky_piston' | 'observer' | 'hopper' | 'door' | 'tnt' | 'plate' | 'button' | 'lever';
  interactive?: 'crafting' | 'furnace' | 'blast_furnace' | 'smoker' | 'anvil' | 'enchanting' | 'brewing' | 'smithing' | 'stonecutter' | 'chest' | 'door' | 'lever' | 'button' | 'tnt';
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
  category: 'block' | 'tool' | 'weapon' | 'armor' | 'food' | 'material' | 'redstone';
  stackSize: number;
  color: string;
  accent?: string;
  blockId?: number;
  toolType?: 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe';
  tier?: number;
  miningSpeed?: number;
  damage?: number;
  durability?: number;
  armorSlot?: 'helmet' | 'chestplate' | 'leggings' | 'boots';
  armorPoints?: number;
  hungerRestore?: number;
  saturationRestore?: number;
  description: string;
  smeltOutput?: string;
  fuelValue?: number;
  customPackId?: string;
}

export interface ItemStack {
  key: string;
  count: number;
  durability?: number;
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
  // Graphics
  renderMode: RenderMode;
  preset: GraphicsPreset;
  renderDistance: number; // chunk radius 3..7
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
  // Gameplay
  fov: number;
  mouseSensitivity: number;
  invertMouse: boolean;
  autoJump: boolean;
  perspective: CameraPerspective;
  soundVolume: number;
  muted: boolean;
  uiScale: number;
  // Accessibility
  reducedMotion: boolean;
  subtitles: boolean;
  highContrast: boolean;
  mobileControls: boolean;
  colorblindMode: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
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
  textureOverrides: Record<string, string>; // blockKey -> dataURL
  customBlocks: { key: string; name: string; color: string; hardness?: number; emissive?: number }[];
  customRecipes: Recipe[];
  warnings: string[];
  errors: string[];
  stats: {
    fileCount: number;
    texturesLoaded: number;
    recipesLoaded: number;
    entitiesDetected: number;
    structuresDetected: number;
    chunksDetected: number;
  };
  rawManifest?: Record<string, unknown>;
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
}

export type ActivePanel =
  | null
  | 'inventory'
  | 'crafting'
  | 'furnace'
  | 'chest'
  | 'station'
  | 'pause'
  | 'settings'
  | 'import'
  | 'worlds'
  | 'multiplayer'
  | 'packs'
  | 'character'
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
}

export interface MobInfo {
  id: string;
  kind: 'pig' | 'cow' | 'sheep' | 'chicken' | 'villager' | 'zombie' | 'skeleton' | 'creeper' | 'spider' | 'squid' | 'bird' | 'golem';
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
}
