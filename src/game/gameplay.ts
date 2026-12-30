import { AchievementDef, BiomeId, DimensionId, EffectType, EnchantmentId, VillagerTrade } from './types';

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'getting_wood', title: 'Getting Wood', description: 'Harvest your first timber log.', category: 'story', color: '#a8814d', xpReward: 20 },
  { id: 'stone_age', title: 'Stone Age', description: 'Mine stone or cobblestone.', category: 'mining', color: '#8f969c', xpReward: 25 },
  { id: 'iron_age', title: 'Acquire Hardware', description: 'Collect raw iron or forge an iron ingot.', category: 'mining', color: '#d7dce0', xpReward: 40 },
  { id: 'diamonds', title: 'Diamonds!', description: 'Discover rare crystalline diamond.', category: 'mining', color: '#5be2e8', xpReward: 80 },
  { id: 'builder', title: 'Master Builder', description: 'Place 50 blocks in your world.', category: 'story', color: '#6ea159', xpReward: 35 },
  { id: 'crafting_pro', title: 'Benchmarking', description: 'Craft an item or place a crafting station.', category: 'story', color: '#c48358', xpReward: 20 },
  { id: 'redstone_eng', title: 'Redstone Engineer', description: 'Power or wire a redstone device.', category: 'redstone', color: '#e03131', xpReward: 45 },
  { id: 'enchanter', title: 'Enchanter', description: 'Apply an enchantment to gear.', category: 'story', color: '#9c6bb0', xpReward: 60 },
  { id: 'potion_brewer', title: 'Local Brewery', description: 'Drink or brew a status potion.', category: 'story', color: '#58b4e3', xpReward: 45 },
  { id: 'angler', title: 'Fishy Business', description: 'Catch a fish with a fishing rod.', category: 'story', color: '#277da1', xpReward: 30 },
  { id: 'farmer', title: 'A Seedy Place', description: 'Till farmland or harvest wheat.', category: 'story', color: '#d4b24e', xpReward: 30 },
  { id: 'sweet_dreams', title: 'Sweet Dreams', description: 'Sleep in a bed to set spawn and skip night.', category: 'story', color: '#c93838', xpReward: 30 },
  { id: 'trader', title: 'What a Deal!', description: 'Complete a trade with a villager.', category: 'story', color: '#33c778', xpReward: 40 },
  { id: 'monster_hunter', title: 'Monster Hunter', description: 'Defeat a hostile creature.', category: 'combat', color: '#d64545', xpReward: 45 },
  { id: 'nether_visitor', title: 'Into the Nether', description: 'Enter the Nether dimension.', category: 'dimensions', color: '#b8422b', xpReward: 75 },
  { id: 'end_explorer', title: 'The End?', description: 'Enter the End dimension.', category: 'dimensions', color: '#9c6bb0', xpReward: 90 },
  { id: 'boss_slayer', title: 'Free the Skies', description: 'Defeat the Aether Dragon or Warden boss.', category: 'combat', color: '#f5cb42', xpReward: 200 },
  { id: 'addon_creator', title: 'Pack Pioneer', description: 'Import a resource pack, behavior pack, or addon.', category: 'addons', color: '#38bdf8', xpReward: 50 },
];

export interface EnchantmentSpec {
  id: EnchantmentId;
  name: string;
  maxLevel: number;
  appliesTo: string[];
  description: string;
}

export const ENCHANTMENTS: Record<EnchantmentId, EnchantmentSpec> = {
  sharpness: { id: 'sharpness', name: 'Sharpness', maxLevel: 5, appliesTo: ['sword', 'axe'], description: 'Increases melee damage per level.' },
  efficiency: { id: 'efficiency', name: 'Efficiency', maxLevel: 5, appliesTo: ['pickaxe', 'axe', 'shovel', 'hoe'], description: 'Speeds up block mining.' },
  unbreaking: { id: 'unbreaking', name: 'Unbreaking', maxLevel: 3, appliesTo: ['pickaxe', 'axe', 'shovel', 'sword', 'hoe', 'shield', 'fishing_rod'], description: 'Reduces durability loss chance.' },
  protection: { id: 'protection', name: 'Protection', maxLevel: 4, appliesTo: ['armor'], description: 'Reduces incoming damage.' },
  fortune: { id: 'fortune', name: 'Fortune', maxLevel: 3, appliesTo: ['pickaxe'], description: 'Boosts bonus drops from ores.' },
  power: { id: 'power', name: 'Power', maxLevel: 5, appliesTo: ['bow'], description: 'Increases ranged projectile damage.' },
  looting: { id: 'looting', name: 'Looting', maxLevel: 3, appliesTo: ['sword'], description: 'Improves creature loot drops.' },
  feather_falling: { id: 'feather_falling', name: 'Feather Falling', maxLevel: 4, appliesTo: ['boots'], description: 'Reduces fall damage.' },
};

export const EFFECT_META: Record<EffectType, { name: string; color: string }> = {
  speed: { name: 'Speed', color: '#58b4e3' },
  slowness: { name: 'Slowness', color: '#6b7075' },
  strength: { name: 'Strength', color: '#c43e3e' },
  regeneration: { name: 'Regeneration', color: '#e06396' },
  healing: { name: 'Instant Health', color: '#e04f6b' },
  night_vision: { name: 'Night Vision', color: '#5268f0' },
  fire_resistance: { name: 'Fire Resistance', color: '#eb8c34' },
  jump_boost: { name: 'Jump Boost', color: '#63d471' },
  haste: { name: 'Haste', color: '#e8d05a' },
  resistance: { name: 'Resistance', color: '#8d99ae' },
  poison: { name: 'Poison', color: '#4d9c38' },
};

export const VILLAGER_TRADES: VillagerTrade[] = [
  { id: 'farmer_wheat', profession: 'farmer', costKey: 'wheat', costCount: 6, outputKey: 'emerald', outputCount: 2, maxUses: 12, xpReward: 8 },
  { id: 'farmer_bread', profession: 'farmer', costKey: 'emerald', costCount: 1, outputKey: 'bread', outputCount: 6, maxUses: 16, xpReward: 5 },
  { id: 'farmer_apple', profession: 'farmer', costKey: 'emerald', costCount: 2, outputKey: 'golden_apple', outputCount: 1, maxUses: 6, xpReward: 12 },
  { id: 'smith_iron', profession: 'blacksmith', costKey: 'emerald', costCount: 4, outputKey: 'iron_chestplate', outputCount: 1, maxUses: 4, xpReward: 18 },
  { id: 'smith_diamond_sword', profession: 'blacksmith', costKey: 'emerald', costCount: 10, outputKey: 'diamond_sword', outputCount: 1, maxUses: 2, xpReward: 30 },
  { id: 'smith_coal', profession: 'blacksmith', costKey: 'coal', costCount: 10, outputKey: 'emerald', outputCount: 2, maxUses: 12, xpReward: 6 },
  { id: 'tool_pick', profession: 'toolsmith', costKey: 'emerald', costCount: 8, outputKey: 'diamond_pickaxe', outputCount: 1, maxUses: 2, xpReward: 25 },
  { id: 'tool_iron_pick', profession: 'toolsmith', costKey: 'emerald', costCount: 3, outputKey: 'iron_pickaxe', outputCount: 1, maxUses: 6, xpReward: 12 },
  { id: 'lib_book', profession: 'librarian', costKey: 'emerald', costCount: 5, outputKey: 'enchanted_book', outputCount: 1, maxUses: 6, xpReward: 20 },
  { id: 'lib_shelf', profession: 'librarian', costKey: 'emerald', costCount: 3, outputKey: 'bookshelf', outputCount: 3, maxUses: 10, xpReward: 10 },
  { id: 'cleric_pearl', profession: 'cleric', costKey: 'emerald', costCount: 4, outputKey: 'ender_pearl', outputCount: 2, maxUses: 6, xpReward: 16 },
  { id: 'cleric_potion', profession: 'cleric', costKey: 'emerald', costCount: 3, outputKey: 'potion_healing', outputCount: 1, maxUses: 8, xpReward: 14 },
  { id: 'cleric_blaze', profession: 'cleric', costKey: 'emerald', costCount: 5, outputKey: 'blaze_powder', outputCount: 3, maxUses: 6, xpReward: 18 },
];

export function formatRoman(n: number): string {
  const table: [number, string][] = [[5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  let rem = Math.max(1, Math.min(10, Math.floor(n)));
  while (rem > 0) {
    for (const [v, s] of table) {
      if (rem >= v) {
        out += s;
        rem -= v;
        break;
      }
    }
  }
  return out;
}

export function getBiomeTemperature(biome: BiomeId, dimension: DimensionId, worldTime: number): string {
  if (dimension === 'nether') return '62°C';
  if (dimension === 'end') return '-18°C';
  const base: Record<BiomeId, number> = {
    plains: 21,
    forest: 18,
    desert: 36,
    taiga: 2,
    mountains: 4,
    ocean: 16,
    mesa: 33,
  };
  const diurnal = Math.sin((worldTime / 24000) * Math.PI * 2) * 5;
  return `${Math.round((base[biome] ?? 20) + diurnal)}°C`;
}

const ACHIEVEMENTS_STORAGE_KEY = 'aethercraft_achievements_v1';

export function loadUnlockedAchievements(): Set<string> {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveUnlockedAchievements(set: Set<string>) {
  try {
    localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore storage errors
  }
}

export function getKeyLabel(code: string): string {
  if (!code) return '?';
  return code
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace('ShiftLeft', 'LShift')
    .replace('ShiftRight', 'RShift')
    .replace('ControlLeft', 'LCtrl')
    .replace('ControlRight', 'RCtrl')
    .replace('Slash', '/')
    .replace('Space', 'Space');
}
