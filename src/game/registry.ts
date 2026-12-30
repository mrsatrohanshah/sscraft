import { BlockDef, ItemDef, ItemStack } from './types';

// Atlas grid is 16x16 = 256 tile slots
export const TILE_INDEX = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  SAND: 5,
  GRAVEL: 6,
  OAK_LOG_SIDE: 7,
  OAK_LOG_TOP: 8,
  OAK_PLANKS: 9,
  OAK_LEAVES: 10,
  WATER: 11,
  ICE: 12,
  SNOW: 13,
  SNOW_GRASS_SIDE: 14,
  GLASS: 15,
  BRICKS: 16,
  CONCRETE_WHITE: 17,
  CONCRETE_DARK: 18,
  COAL_ORE: 19,
  IRON_ORE: 20,
  GOLD_ORE: 21,
  DIAMOND_ORE: 22,
  REDSTONE_ORE: 23,
  EMERALD_ORE: 24,
  IRON_BLOCK: 25,
  GOLD_BLOCK: 26,
  DIAMOND_BLOCK: 27,
  COPPER_BLOCK: 28,
  GLOWSTONE: 29,
  BEDROCK: 30,
  OBSIDIAN: 31,
  CRAFTING_TOP: 32,
  CRAFTING_SIDE: 33,
  FURNACE_FRONT: 34,
  FURNACE_SIDE: 35,
  CHEST_FRONT: 36,
  CHEST_SIDE: 37,
  TNT_SIDE: 38,
  TNT_TOP: 39,
  BOOKSHELF: 40,
  SANDSTONE_TOP: 41,
  SANDSTONE_SIDE: 42,
  TERRACOTTA: 43,
  SPRUCE_LOG_SIDE: 44,
  SPRUCE_LEAVES: 45,
  BIRCH_LOG_SIDE: 46,
  BIRCH_PLANKS: 47,
  CACTUS_SIDE: 48,
  CACTUS_TOP: 49,
  REDSTONE_LAMP_OFF: 50,
  REDSTONE_LAMP_ON: 51,
  REDSTONE_DUST: 52,
  PISTON_TOP: 53,
  PISTON_SIDE: 54,
  STICKY_PISTON_TOP: 55,
  REPEATER_TOP: 56,
  OBSERVER_FRONT: 57,
  OBSERVER_SIDE: 58,
  HOPPER_TOP: 59,
  LANTERN: 60,
  DOOR_WOOD: 61,
  ANVIL: 62,
  ENCHANTING_TOP: 63,
  ENCHANTING_SIDE: 64,
  SMOKER_FRONT: 65,
  BLAST_FURNACE_FRONT: 66,
  SMITHING_TOP: 67,
  STONECUTTER_TOP: 68,
  BREWING_STAND: 69,
  TORCH: 70,
  LEVER: 71,
  FLOWER_RED: 72,
  FLOWER_YELLOW: 73,
  TALL_GRASS: 74,
  GRANITE: 75,
  MOSSY_COBBLE: 76,
  STONE_BRICKS: 77,
  LAVA: 78,
  NETHERRACK: 79,
  DOOR_BOTTOM: 80,
  DOOR_TOP: 81,
  TRAPDOOR: 82,
  BED_TOP: 83,
  BED_PILLOW: 84,
  RAIL_TRACK: 85,
  CUSTOM_BASE: 88,
} as const;

export const BLOCK_ID = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  SAND: 5,
  GRAVEL: 6,
  OAK_LOG: 7,
  OAK_PLANKS: 8,
  OAK_LEAVES: 9,
  WATER: 10,
  ICE: 11,
  SNOW: 12,
  GLASS: 13,
  BRICKS: 14,
  CONCRETE_WHITE: 15,
  CONCRETE_DARK: 16,
  COAL_ORE: 17,
  IRON_ORE: 18,
  GOLD_ORE: 19,
  DIAMOND_ORE: 20,
  REDSTONE_ORE: 21,
  EMERALD_ORE: 22,
  IRON_BLOCK: 23,
  GOLD_BLOCK: 24,
  DIAMOND_BLOCK: 25,
  COPPER_BLOCK: 26,
  GLOWSTONE: 27,
  BEDROCK: 28,
  OBSIDIAN: 29,
  CRAFTING_TABLE: 30,
  FURNACE: 31,
  CHEST: 32,
  TNT: 33,
  BOOKSHELF: 34,
  SANDSTONE: 35,
  TERRACOTTA: 36,
  SPRUCE_LOG: 37,
  SPRUCE_LEAVES: 38,
  BIRCH_LOG: 39,
  BIRCH_PLANKS: 40,
  CACTUS: 41,
  REDSTONE_LAMP: 42,
  REDSTONE_LAMP_ON: 43,
  REDSTONE_DUST: 44,
  REDSTONE_TORCH: 45,
  PISTON: 46,
  STICKY_PISTON: 47,
  REPEATER: 48,
  OBSERVER: 49,
  HOPPER: 50,
  LANTERN: 51,
  DOOR: 52,
  LEVER: 53,
  BUTTON: 54,
  PRESSURE_PLATE: 55,
  ANVIL: 56,
  ENCHANTING_TABLE: 57,
  SMOKER: 58,
  BLAST_FURNACE: 59,
  SMITHING_TABLE: 60,
  STONECUTTER: 61,
  BREWING_STAND: 62,
  TORCH: 63,
  FLOWER_RED: 64,
  FLOWER_YELLOW: 65,
  TALL_GRASS: 66,
  GRANITE: 67,
  MOSSY_COBBLE: 68,
  STONE_BRICKS: 69,
  LAVA: 70,
  NETHERRACK: 71,
  SNOWY_GRASS: 72,
  OAK_SLAB: 73,
  OAK_STAIRS: 74,
  OAK_FENCE: 75,
  BED: 76,
  OAK_TRAPDOOR: 77,
  STONE_WALL: 78,
  OAK_SIGN: 79,
  BANNER_RED: 80,
  BARREL: 81,
  SHULKER_BOX: 82,
  COMPARATOR: 83,
  DROPPER: 84,
  DISPENSER: 85,
  NOTE_BLOCK: 86,
  TARGET_BLOCK: 87,
  RAIL: 88,
  POWERED_RAIL: 89,
  DETECTOR_RAIL: 90,
  FARMLAND: 91,
  WHEAT_CROP: 92,
  END_STONE: 93,
  PURPUR_BLOCK: 94,
  END_PORTAL_FRAME: 95,
  SOUL_SAND: 96,
  BASALT: 97,
  NETHER_QUARTZ_ORE: 98,
  NETHER_PORTAL: 99,
  END_PORTAL: 100,
  DOOR_TOP: 101,
  DOOR_OPEN: 102,
  DOOR_TOP_OPEN: 103,
  OAK_TRAPDOOR_OPEN: 104,
  LEVER_ON: 105,
} as const;

const BASE_BLOCKS: BlockDef[] = [
  { id: 0, key: 'air', name: 'Air', solid: false, transparent: true, replaceable: true, hardness: 0, color: '#000000', roughness: 1, metalness: 0, tileTop: 0, tileSide: 0, tileBottom: 0, sound: 'grass' },
  { id: 1, key: 'grass', name: 'Grass Block', solid: true, transparent: false, hardness: 0.7, toolType: 'shovel', drops: 'dirt', color: '#4d8b3f', topColor: '#5ea148', sideColor: '#7b5a3c', roughness: 0.92, metalness: 0.0, tileTop: TILE_INDEX.GRASS_TOP, tileSide: TILE_INDEX.GRASS_SIDE, tileBottom: TILE_INDEX.DIRT, sound: 'grass' },
  { id: 2, key: 'dirt', name: 'Dirt', solid: true, transparent: false, hardness: 0.6, toolType: 'shovel', drops: 'dirt', color: '#7a5738', roughness: 0.95, metalness: 0.0, tileTop: TILE_INDEX.DIRT, tileSide: TILE_INDEX.DIRT, tileBottom: TILE_INDEX.DIRT, sound: 'grass' },
  { id: 3, key: 'stone', name: 'Stone', solid: true, transparent: false, hardness: 1.8, toolType: 'pickaxe', minTier: 1, drops: 'cobblestone', color: '#7c8287', roughness: 0.88, metalness: 0.04, tileTop: TILE_INDEX.STONE, tileSide: TILE_INDEX.STONE, tileBottom: TILE_INDEX.STONE, sound: 'stone' },
  { id: 4, key: 'cobblestone', name: 'Cobblestone', solid: true, transparent: false, hardness: 2.0, toolType: 'pickaxe', minTier: 1, drops: 'cobblestone', color: '#6b7075', roughness: 0.91, metalness: 0.05, tileTop: TILE_INDEX.COBBLESTONE, tileSide: TILE_INDEX.COBBLESTONE, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 5, key: 'sand', name: 'Sand', solid: true, transparent: false, hardness: 0.55, toolType: 'shovel', drops: 'sand', color: '#d8c38a', roughness: 0.94, metalness: 0.0, tileTop: TILE_INDEX.SAND, tileSide: TILE_INDEX.SAND, tileBottom: TILE_INDEX.SAND, sound: 'sand' },
  { id: 6, key: 'gravel', name: 'Gravel', solid: true, transparent: false, hardness: 0.65, toolType: 'shovel', drops: 'gravel', color: '#837f7d', roughness: 0.93, metalness: 0.02, tileTop: TILE_INDEX.GRAVEL, tileSide: TILE_INDEX.GRAVEL, tileBottom: TILE_INDEX.GRAVEL, sound: 'sand' },
  { id: 7, key: 'oak_log', name: 'Oak Log', solid: true, transparent: false, hardness: 1.8, toolType: 'axe', drops: 'oak_log', color: '#6e5033', roughness: 0.89, metalness: 0.0, tileTop: TILE_INDEX.OAK_LOG_TOP, tileSide: TILE_INDEX.OAK_LOG_SIDE, tileBottom: TILE_INDEX.OAK_LOG_TOP, flammable: true, sound: 'wood' },
  { id: 8, key: 'oak_planks', name: 'Oak Planks', solid: true, transparent: false, hardness: 1.5, toolType: 'axe', drops: 'oak_planks', color: '#a8814d', roughness: 0.82, metalness: 0.0, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, flammable: true, sound: 'wood' },
  { id: 9, key: 'oak_leaves', name: 'Oak Leaves', solid: true, transparent: true, hardness: 0.3, toolType: 'shears', drops: 'oak_leaves', color: '#3f7634', roughness: 0.88, metalness: 0.0, tileTop: TILE_INDEX.OAK_LEAVES, tileSide: TILE_INDEX.OAK_LEAVES, tileBottom: TILE_INDEX.OAK_LEAVES, flammable: true, sound: 'leaves' },
  { id: 10, key: 'water', name: 'Water', solid: false, transparent: true, liquid: true, replaceable: true, hardness: 99, color: '#277da1', roughness: 0.08, metalness: 0.05, tileTop: TILE_INDEX.WATER, tileSide: TILE_INDEX.WATER, tileBottom: TILE_INDEX.WATER, sound: 'water' },
  { id: 11, key: 'ice', name: 'Ice', solid: true, transparent: true, hardness: 0.6, toolType: 'pickaxe', drops: 'ice', color: '#9ed2f0', roughness: 0.14, metalness: 0.08, tileTop: TILE_INDEX.ICE, tileSide: TILE_INDEX.ICE, tileBottom: TILE_INDEX.ICE, sound: 'glass' },
  { id: 12, key: 'snow', name: 'Snow Block', solid: true, transparent: false, hardness: 0.4, toolType: 'shovel', drops: 'snow', color: '#eef4f8', roughness: 0.78, metalness: 0.0, tileTop: TILE_INDEX.SNOW, tileSide: TILE_INDEX.SNOW, tileBottom: TILE_INDEX.SNOW, sound: 'snow' },
  { id: 13, key: 'glass', name: 'Glass', solid: true, transparent: true, hardness: 0.4, toolType: 'none', drops: 'glass', color: '#c4e4ef', roughness: 0.06, metalness: 0.12, tileTop: TILE_INDEX.GLASS, tileSide: TILE_INDEX.GLASS, tileBottom: TILE_INDEX.GLASS, sound: 'glass' },
  { id: 14, key: 'bricks', name: 'Bricks', solid: true, transparent: false, hardness: 2.2, toolType: 'pickaxe', minTier: 1, drops: 'bricks', color: '#9c4b3f', roughness: 0.86, metalness: 0.02, tileTop: TILE_INDEX.BRICKS, tileSide: TILE_INDEX.BRICKS, tileBottom: TILE_INDEX.BRICKS, sound: 'stone' },
  { id: 15, key: 'concrete_white', name: 'White Concrete', solid: true, transparent: false, hardness: 1.8, toolType: 'pickaxe', minTier: 1, drops: 'concrete_white', color: '#d7dbdf', roughness: 0.72, metalness: 0.02, tileTop: TILE_INDEX.CONCRETE_WHITE, tileSide: TILE_INDEX.CONCRETE_WHITE, tileBottom: TILE_INDEX.CONCRETE_WHITE, sound: 'stone' },
  { id: 16, key: 'concrete_dark', name: 'Slate Concrete', solid: true, transparent: false, hardness: 1.9, toolType: 'pickaxe', minTier: 1, drops: 'concrete_dark', color: '#333b42', roughness: 0.68, metalness: 0.05, tileTop: TILE_INDEX.CONCRETE_DARK, tileSide: TILE_INDEX.CONCRETE_DARK, tileBottom: TILE_INDEX.CONCRETE_DARK, sound: 'stone' },
  { id: 17, key: 'coal_ore', name: 'Coal Ore', solid: true, transparent: false, hardness: 2.4, toolType: 'pickaxe', minTier: 1, drops: 'coal', color: '#56595e', roughness: 0.85, metalness: 0.08, tileTop: TILE_INDEX.COAL_ORE, tileSide: TILE_INDEX.COAL_ORE, tileBottom: TILE_INDEX.COAL_ORE, sound: 'stone' },
  { id: 18, key: 'iron_ore', name: 'Iron Ore', solid: true, transparent: false, hardness: 2.8, toolType: 'pickaxe', minTier: 2, drops: 'raw_iron', color: '#8f8479', roughness: 0.74, metalness: 0.35, tileTop: TILE_INDEX.IRON_ORE, tileSide: TILE_INDEX.IRON_ORE, tileBottom: TILE_INDEX.IRON_ORE, sound: 'stone' },
  { id: 19, key: 'gold_ore', name: 'Gold Ore', solid: true, transparent: false, hardness: 3.0, toolType: 'pickaxe', minTier: 3, drops: 'raw_gold', color: '#b59d54', roughness: 0.62, metalness: 0.55, tileTop: TILE_INDEX.GOLD_ORE, tileSide: TILE_INDEX.GOLD_ORE, tileBottom: TILE_INDEX.GOLD_ORE, sound: 'stone' },
  { id: 20, key: 'diamond_ore', name: 'Diamond Ore', solid: true, transparent: false, hardness: 3.5, toolType: 'pickaxe', minTier: 3, drops: 'diamond', emissive: 0.18, color: '#55c9d4', roughness: 0.55, metalness: 0.35, tileTop: TILE_INDEX.DIAMOND_ORE, tileSide: TILE_INDEX.DIAMOND_ORE, tileBottom: TILE_INDEX.DIAMOND_ORE, sound: 'stone' },
  { id: 21, key: 'redstone_ore', name: 'Redstone Ore', solid: true, transparent: false, hardness: 2.9, toolType: 'pickaxe', minTier: 3, drops: 'redstone', dropCount: 3, emissive: 0.25, color: '#b83c3c', roughness: 0.68, metalness: 0.22, tileTop: TILE_INDEX.REDSTONE_ORE, tileSide: TILE_INDEX.REDSTONE_ORE, tileBottom: TILE_INDEX.REDSTONE_ORE, sound: 'stone' },
  { id: 22, key: 'emerald_ore', name: 'Emerald Ore', solid: true, transparent: false, hardness: 3.2, toolType: 'pickaxe', minTier: 3, drops: 'emerald', emissive: 0.15, color: '#2ea866', roughness: 0.58, metalness: 0.28, tileTop: TILE_INDEX.EMERALD_ORE, tileSide: TILE_INDEX.EMERALD_ORE, tileBottom: TILE_INDEX.EMERALD_ORE, sound: 'stone' },
  { id: 23, key: 'iron_block', name: 'Block of Iron', solid: true, transparent: false, hardness: 4.0, toolType: 'pickaxe', minTier: 2, drops: 'iron_block', color: '#cfd4d8', roughness: 0.28, metalness: 0.88, tileTop: TILE_INDEX.IRON_BLOCK, tileSide: TILE_INDEX.IRON_BLOCK, tileBottom: TILE_INDEX.IRON_BLOCK, sound: 'metal' },
  { id: 24, key: 'gold_block', name: 'Block of Gold', solid: true, transparent: false, hardness: 3.0, toolType: 'pickaxe', minTier: 3, drops: 'gold_block', color: '#f0be42', roughness: 0.2, metalness: 0.96, tileTop: TILE_INDEX.GOLD_BLOCK, tileSide: TILE_INDEX.GOLD_BLOCK, tileBottom: TILE_INDEX.GOLD_BLOCK, sound: 'metal' },
  { id: 25, key: 'diamond_block', name: 'Block of Diamond', solid: true, transparent: false, hardness: 4.5, toolType: 'pickaxe', minTier: 3, drops: 'diamond_block', emissive: 0.15, color: '#5be2e8', roughness: 0.12, metalness: 0.5, tileTop: TILE_INDEX.DIAMOND_BLOCK, tileSide: TILE_INDEX.DIAMOND_BLOCK, tileBottom: TILE_INDEX.DIAMOND_BLOCK, sound: 'glass' },
  { id: 26, key: 'copper_block', name: 'Block of Copper', solid: true, transparent: false, hardness: 3.2, toolType: 'pickaxe', minTier: 2, drops: 'copper_block', color: '#c4714d', roughness: 0.34, metalness: 0.85, tileTop: TILE_INDEX.COPPER_BLOCK, tileSide: TILE_INDEX.COPPER_BLOCK, tileBottom: TILE_INDEX.COPPER_BLOCK, sound: 'metal' },
  { id: 27, key: 'glowstone', name: 'Glowstone', solid: true, transparent: false, hardness: 0.5, drops: 'glowstone', emissive: 1.0, color: '#f7d279', roughness: 0.48, metalness: 0.05, tileTop: TILE_INDEX.GLOWSTONE, tileSide: TILE_INDEX.GLOWSTONE, tileBottom: TILE_INDEX.GLOWSTONE, sound: 'glass' },
  { id: 28, key: 'bedrock', name: 'Bedrock', solid: true, transparent: false, hardness: 99999, color: '#2b2d30', roughness: 0.96, metalness: 0.1, tileTop: TILE_INDEX.BEDROCK, tileSide: TILE_INDEX.BEDROCK, tileBottom: TILE_INDEX.BEDROCK, sound: 'stone' },
  { id: 29, key: 'obsidian', name: 'Obsidian', solid: true, transparent: false, hardness: 12.0, toolType: 'pickaxe', minTier: 4, drops: 'obsidian', color: '#20192e', roughness: 0.28, metalness: 0.18, tileTop: TILE_INDEX.OBSIDIAN, tileSide: TILE_INDEX.OBSIDIAN, tileBottom: TILE_INDEX.OBSIDIAN, sound: 'stone' },
  { id: 30, key: 'crafting_table', name: 'Crafting Table', solid: true, transparent: false, hardness: 2.0, toolType: 'axe', drops: 'crafting_table', interactive: 'crafting', color: '#8f6538', roughness: 0.82, metalness: 0.05, tileTop: TILE_INDEX.CRAFTING_TOP, tileSide: TILE_INDEX.CRAFTING_SIDE, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 31, key: 'furnace', name: 'Furnace', solid: true, transparent: false, hardness: 2.6, toolType: 'pickaxe', minTier: 1, drops: 'furnace', interactive: 'furnace', color: '#6b7073', roughness: 0.88, metalness: 0.12, tileTop: TILE_INDEX.FURNACE_SIDE, tileSide: TILE_INDEX.FURNACE_FRONT, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 32, key: 'chest', name: 'Chest', solid: true, transparent: false, hardness: 2.0, toolType: 'axe', drops: 'chest', interactive: 'chest', color: '#9f6e33', roughness: 0.72, metalness: 0.14, tileTop: TILE_INDEX.CHEST_SIDE, tileSide: TILE_INDEX.CHEST_FRONT, tileBottom: TILE_INDEX.CHEST_SIDE, sound: 'wood' },
  { id: 33, key: 'tnt', name: 'TNT', solid: true, transparent: false, hardness: 0.2, drops: 'tnt', redstone: 'tnt', interactive: 'tnt', color: '#c43e31', roughness: 0.85, metalness: 0.0, tileTop: TILE_INDEX.TNT_TOP, tileSide: TILE_INDEX.TNT_SIDE, tileBottom: TILE_INDEX.TNT_TOP, sound: 'grass' },
  { id: 34, key: 'bookshelf', name: 'Bookshelf', solid: true, transparent: false, hardness: 1.5, toolType: 'axe', drops: 'bookshelf', color: '#9b7444', roughness: 0.86, metalness: 0.02, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.BOOKSHELF, tileBottom: TILE_INDEX.OAK_PLANKS, flammable: true, sound: 'wood' },
  { id: 35, key: 'sandstone', name: 'Sandstone', solid: true, transparent: false, hardness: 1.2, toolType: 'pickaxe', minTier: 1, drops: 'sandstone', color: '#d5bd84', roughness: 0.9, metalness: 0.0, tileTop: TILE_INDEX.SANDSTONE_TOP, tileSide: TILE_INDEX.SANDSTONE_SIDE, tileBottom: TILE_INDEX.SANDSTONE_TOP, sound: 'stone' },
  { id: 36, key: 'terracotta', name: 'Terracotta', solid: true, transparent: false, hardness: 1.6, toolType: 'pickaxe', minTier: 1, drops: 'terracotta', color: '#b46243', roughness: 0.84, metalness: 0.02, tileTop: TILE_INDEX.TERRACOTTA, tileSide: TILE_INDEX.TERRACOTTA, tileBottom: TILE_INDEX.TERRACOTTA, sound: 'stone' },
  { id: 37, key: 'spruce_log', name: 'Spruce Log', solid: true, transparent: false, hardness: 1.8, toolType: 'axe', drops: 'spruce_log', color: '#4d3623', roughness: 0.9, metalness: 0.0, tileTop: TILE_INDEX.OAK_LOG_TOP, tileSide: TILE_INDEX.SPRUCE_LOG_SIDE, tileBottom: TILE_INDEX.OAK_LOG_TOP, sound: 'wood' },
  { id: 38, key: 'spruce_leaves', name: 'Spruce Leaves', solid: true, transparent: true, hardness: 0.3, toolType: 'shears', drops: 'spruce_leaves', color: '#2b5539', roughness: 0.9, metalness: 0.0, tileTop: TILE_INDEX.SPRUCE_LEAVES, tileSide: TILE_INDEX.SPRUCE_LEAVES, tileBottom: TILE_INDEX.SPRUCE_LEAVES, sound: 'leaves' },
  { id: 39, key: 'birch_log', name: 'Birch Log', solid: true, transparent: false, hardness: 1.8, toolType: 'axe', drops: 'birch_log', color: '#d7d5cd', roughness: 0.84, metalness: 0.0, tileTop: TILE_INDEX.OAK_LOG_TOP, tileSide: TILE_INDEX.BIRCH_LOG_SIDE, tileBottom: TILE_INDEX.OAK_LOG_TOP, sound: 'wood' },
  { id: 40, key: 'birch_planks', name: 'Birch Planks', solid: true, transparent: false, hardness: 1.5, toolType: 'axe', drops: 'birch_planks', color: '#d2bf8c', roughness: 0.8, metalness: 0.0, tileTop: TILE_INDEX.BIRCH_PLANKS, tileSide: TILE_INDEX.BIRCH_PLANKS, tileBottom: TILE_INDEX.BIRCH_PLANKS, sound: 'wood' },
  { id: 41, key: 'cactus', name: 'Cactus', solid: true, transparent: false, hardness: 0.45, drops: 'cactus', color: '#4d823b', roughness: 0.88, metalness: 0.0, tileTop: TILE_INDEX.CACTUS_TOP, tileSide: TILE_INDEX.CACTUS_SIDE, tileBottom: TILE_INDEX.CACTUS_TOP, sound: 'leaves' },
  { id: 42, key: 'redstone_lamp', name: 'Redstone Lamp', solid: true, transparent: false, hardness: 0.5, drops: 'redstone_lamp', redstone: 'lamp', color: '#7a4d2c', roughness: 0.4, metalness: 0.15, tileTop: TILE_INDEX.REDSTONE_LAMP_OFF, tileSide: TILE_INDEX.REDSTONE_LAMP_OFF, tileBottom: TILE_INDEX.REDSTONE_LAMP_OFF, sound: 'glass' },
  { id: 43, key: 'redstone_lamp_on', name: 'Lit Redstone Lamp', solid: true, transparent: false, hardness: 0.5, drops: 'redstone_lamp', redstone: 'lamp', emissive: 1.0, color: '#ffcf6b', roughness: 0.35, metalness: 0.1, tileTop: TILE_INDEX.REDSTONE_LAMP_ON, tileSide: TILE_INDEX.REDSTONE_LAMP_ON, tileBottom: TILE_INDEX.REDSTONE_LAMP_ON, sound: 'glass' },
  { id: 44, key: 'redstone_dust', name: 'Redstone Wire', solid: false, transparent: true, hardness: 0.1, drops: 'redstone', shape: 'flat', redstone: 'wire', emissive: 0.4, color: '#c41f1f', roughness: 0.6, metalness: 0.25, tileTop: TILE_INDEX.REDSTONE_DUST, tileSide: TILE_INDEX.REDSTONE_DUST, tileBottom: TILE_INDEX.REDSTONE_DUST, sound: 'stone' },
  { id: 45, key: 'redstone_torch', name: 'Redstone Torch', solid: false, transparent: true, hardness: 0.1, drops: 'redstone_torch', shape: 'torch', redstone: 'source', emissive: 0.85, color: '#e03131', roughness: 0.5, metalness: 0.1, tileTop: TILE_INDEX.REDSTONE_DUST, tileSide: TILE_INDEX.REDSTONE_DUST, tileBottom: TILE_INDEX.REDSTONE_DUST, sound: 'wood' },
  { id: 46, key: 'piston', name: 'Piston', solid: true, transparent: false, hardness: 1.5, drops: 'piston', redstone: 'piston', color: '#8f8470', roughness: 0.65, metalness: 0.35, tileTop: TILE_INDEX.PISTON_TOP, tileSide: TILE_INDEX.PISTON_SIDE, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 47, key: 'sticky_piston', name: 'Sticky Piston', solid: true, transparent: false, hardness: 1.5, drops: 'sticky_piston', redstone: 'sticky_piston', color: '#6ea159', roughness: 0.62, metalness: 0.3, tileTop: TILE_INDEX.STICKY_PISTON_TOP, tileSide: TILE_INDEX.PISTON_SIDE, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 48, key: 'repeater', name: 'Redstone Repeater', solid: true, transparent: false, hardness: 0.2, drops: 'repeater', shape: 'slab', redstone: 'repeater', color: '#a19b97', roughness: 0.72, metalness: 0.15, tileTop: TILE_INDEX.REPEATER_TOP, tileSide: TILE_INDEX.STONE, tileBottom: TILE_INDEX.STONE, sound: 'stone' },
  { id: 49, key: 'observer', name: 'Observer', solid: true, transparent: false, hardness: 2.2, drops: 'observer', redstone: 'observer', color: '#5c6066', roughness: 0.78, metalness: 0.22, tileTop: TILE_INDEX.OBSERVER_SIDE, tileSide: TILE_INDEX.OBSERVER_FRONT, tileBottom: TILE_INDEX.OBSERVER_SIDE, sound: 'stone' },
  { id: 50, key: 'hopper', name: 'Hopper', solid: true, transparent: false, hardness: 2.5, drops: 'hopper', redstone: 'hopper', color: '#4c5157', roughness: 0.45, metalness: 0.78, tileTop: TILE_INDEX.HOPPER_TOP, tileSide: TILE_INDEX.IRON_BLOCK, tileBottom: TILE_INDEX.IRON_BLOCK, sound: 'metal' },
  { id: 51, key: 'lantern', name: 'Lantern', solid: false, transparent: true, hardness: 1.2, drops: 'lantern', shape: 'torch', emissive: 1.0, color: '#f5b84c', roughness: 0.32, metalness: 0.7, tileTop: TILE_INDEX.LANTERN, tileSide: TILE_INDEX.LANTERN, tileBottom: TILE_INDEX.LANTERN, sound: 'metal' },
  { id: 52, key: 'door', name: 'Oak Door', solid: true, transparent: true, hardness: 1.8, toolType: 'axe', drops: 'door', shape: 'door', redstone: 'door', interactive: 'door', color: '#8f6438', roughness: 0.78, metalness: 0.08, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.DOOR_BOTTOM, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 53, key: 'lever', name: 'Lever', solid: false, transparent: true, hardness: 0.4, drops: 'lever', shape: 'lever', redstone: 'lever', interactive: 'lever', color: '#877865', roughness: 0.75, metalness: 0.12, tileTop: TILE_INDEX.LEVER, tileSide: TILE_INDEX.LEVER, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'wood' },
  { id: 54, key: 'button', name: 'Stone Button', solid: false, transparent: true, hardness: 0.4, drops: 'button', shape: 'flat', redstone: 'button', interactive: 'button', color: '#8c9296', roughness: 0.8, metalness: 0.08, tileTop: TILE_INDEX.STONE, tileSide: TILE_INDEX.STONE, tileBottom: TILE_INDEX.STONE, sound: 'stone' },
  { id: 55, key: 'pressure_plate', name: 'Pressure Plate', solid: false, transparent: true, hardness: 0.4, drops: 'pressure_plate', shape: 'flat', redstone: 'plate', color: '#9c7d4d', roughness: 0.8, metalness: 0.05, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 56, key: 'anvil', name: 'Anvil', solid: true, transparent: false, hardness: 4.5, toolType: 'pickaxe', minTier: 1, drops: 'anvil', interactive: 'anvil', color: '#393d42', roughness: 0.38, metalness: 0.86, tileTop: TILE_INDEX.ANVIL, tileSide: TILE_INDEX.ANVIL, tileBottom: TILE_INDEX.ANVIL, sound: 'metal' },
  { id: 57, key: 'enchanting_table', name: 'Enchanting Table', solid: true, transparent: false, hardness: 4.0, toolType: 'pickaxe', minTier: 1, drops: 'enchanting_table', interactive: 'enchanting', emissive: 0.2, color: '#6b325c', roughness: 0.35, metalness: 0.25, tileTop: TILE_INDEX.ENCHANTING_TOP, tileSide: TILE_INDEX.ENCHANTING_SIDE, tileBottom: TILE_INDEX.OBSIDIAN, sound: 'stone' },
  { id: 58, key: 'smoker', name: 'Smoker', solid: true, transparent: false, hardness: 2.5, toolType: 'pickaxe', minTier: 1, drops: 'smoker', interactive: 'smoker', color: '#5c5349', roughness: 0.88, metalness: 0.1, tileTop: TILE_INDEX.FURNACE_SIDE, tileSide: TILE_INDEX.SMOKER_FRONT, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 59, key: 'blast_furnace', name: 'Blast Furnace', solid: true, transparent: false, hardness: 3.0, toolType: 'pickaxe', minTier: 1, drops: 'blast_furnace', interactive: 'blast_furnace', color: '#555b61', roughness: 0.62, metalness: 0.45, tileTop: TILE_INDEX.IRON_BLOCK, tileSide: TILE_INDEX.BLAST_FURNACE_FRONT, tileBottom: TILE_INDEX.IRON_BLOCK, sound: 'metal' },
  { id: 60, key: 'smithing_table', name: 'Smithing Table', solid: true, transparent: false, hardness: 2.2, toolType: 'axe', drops: 'smithing_table', interactive: 'smithing', color: '#3f454d', roughness: 0.56, metalness: 0.55, tileTop: TILE_INDEX.SMITHING_TOP, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 61, key: 'stonecutter', name: 'Stonecutter', solid: true, transparent: false, hardness: 2.4, toolType: 'pickaxe', minTier: 1, drops: 'stonecutter', interactive: 'stonecutter', shape: 'slab', color: '#8f8c86', roughness: 0.72, metalness: 0.35, tileTop: TILE_INDEX.STONECUTTER_TOP, tileSide: TILE_INDEX.STONE, tileBottom: TILE_INDEX.STONE, sound: 'stone' },
  { id: 62, key: 'brewing_stand', name: 'Brewing Stand', solid: false, transparent: true, hardness: 0.8, drops: 'brewing_stand', interactive: 'brewing', shape: 'torch', emissive: 0.25, color: '#a89259', roughness: 0.45, metalness: 0.6, tileTop: TILE_INDEX.BREWING_STAND, tileSide: TILE_INDEX.BREWING_STAND, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'metal' },
  { id: 63, key: 'torch', name: 'Torch', solid: false, transparent: true, hardness: 0.1, drops: 'torch', shape: 'torch', emissive: 1.0, color: '#f7b955', roughness: 0.6, metalness: 0.0, tileTop: TILE_INDEX.TORCH, tileSide: TILE_INDEX.TORCH, tileBottom: TILE_INDEX.TORCH, sound: 'wood' },
  { id: 64, key: 'flower_red', name: 'Poppy', solid: false, transparent: true, replaceable: true, hardness: 0.05, drops: 'flower_red', shape: 'cross', color: '#d63939', roughness: 0.8, metalness: 0.0, tileTop: TILE_INDEX.FLOWER_RED, tileSide: TILE_INDEX.FLOWER_RED, tileBottom: TILE_INDEX.FLOWER_RED, sound: 'leaves' },
  { id: 65, key: 'flower_yellow', name: 'Dandelion', solid: false, transparent: true, replaceable: true, hardness: 0.05, drops: 'flower_yellow', shape: 'cross', color: '#ecc94b', roughness: 0.8, metalness: 0.0, tileTop: TILE_INDEX.FLOWER_YELLOW, tileSide: TILE_INDEX.FLOWER_YELLOW, tileBottom: TILE_INDEX.FLOWER_YELLOW, sound: 'leaves' },
  { id: 66, key: 'tall_grass', name: 'Tall Grass', solid: false, transparent: true, replaceable: true, hardness: 0.05, drops: 'wheat_seeds', shape: 'cross', color: '#5b9944', roughness: 0.9, metalness: 0.0, tileTop: TILE_INDEX.TALL_GRASS, tileSide: TILE_INDEX.TALL_GRASS, tileBottom: TILE_INDEX.TALL_GRASS, sound: 'leaves' },
  { id: 67, key: 'granite', name: 'Granite', solid: true, transparent: false, hardness: 1.8, toolType: 'pickaxe', minTier: 1, drops: 'granite', color: '#9a6e5b', roughness: 0.85, metalness: 0.04, tileTop: TILE_INDEX.GRANITE, tileSide: TILE_INDEX.GRANITE, tileBottom: TILE_INDEX.GRANITE, sound: 'stone' },
  { id: 68, key: 'mossy_cobble', name: 'Mossy Cobblestone', solid: true, transparent: false, hardness: 2.0, toolType: 'pickaxe', minTier: 1, drops: 'mossy_cobble', color: '#5f7356', roughness: 0.92, metalness: 0.02, tileTop: TILE_INDEX.MOSSY_COBBLE, tileSide: TILE_INDEX.MOSSY_COBBLE, tileBottom: TILE_INDEX.MOSSY_COBBLE, sound: 'stone' },
  { id: 69, key: 'stone_bricks', name: 'Stone Bricks', solid: true, transparent: false, hardness: 2.1, toolType: 'pickaxe', minTier: 1, drops: 'stone_bricks', color: '#7d8082', roughness: 0.82, metalness: 0.04, tileTop: TILE_INDEX.STONE_BRICKS, tileSide: TILE_INDEX.STONE_BRICKS, tileBottom: TILE_INDEX.STONE_BRICKS, sound: 'stone' },
  { id: 70, key: 'lava', name: 'Lava', solid: false, transparent: false, liquid: true, replaceable: true, hardness: 99, emissive: 1.0, color: '#ef6014', roughness: 0.4, metalness: 0.0, tileTop: TILE_INDEX.LAVA, tileSide: TILE_INDEX.LAVA, tileBottom: TILE_INDEX.LAVA, sound: 'water' },
  { id: 71, key: 'netherrack', name: 'Netherrack', solid: true, transparent: false, hardness: 0.7, toolType: 'pickaxe', minTier: 1, drops: 'netherrack', color: '#6e302f', roughness: 0.95, metalness: 0.02, tileTop: TILE_INDEX.NETHERRACK, tileSide: TILE_INDEX.NETHERRACK, tileBottom: TILE_INDEX.NETHERRACK, sound: 'stone' },
  { id: 72, key: 'snowy_grass', name: 'Snowy Grass', solid: true, transparent: false, hardness: 0.65, toolType: 'shovel', drops: 'dirt', color: '#dde8ef', roughness: 0.82, metalness: 0.0, tileTop: TILE_INDEX.SNOW, tileSide: TILE_INDEX.SNOW_GRASS_SIDE, tileBottom: TILE_INDEX.DIRT, sound: 'snow' },
  { id: 73, key: 'oak_slab', name: 'Oak Slab', solid: true, transparent: true, hardness: 1.4, toolType: 'axe', drops: 'oak_slab', shape: 'slab', color: '#a8814d', roughness: 0.82, metalness: 0.0, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 74, key: 'oak_stairs', name: 'Oak Stairs', solid: true, transparent: true, hardness: 1.4, toolType: 'axe', drops: 'oak_stairs', shape: 'stairs', color: '#a8814d', roughness: 0.82, metalness: 0.0, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 75, key: 'oak_fence', name: 'Oak Fence', solid: true, transparent: true, hardness: 1.4, toolType: 'axe', drops: 'oak_fence', shape: 'fence', color: '#9c7544', roughness: 0.82, metalness: 0.0, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  // Upgrade: Complete Bedrock-compatible block registry
  { id: 76, key: 'bed', name: 'Red Bed', solid: true, transparent: true, hardness: 0.4, drops: 'bed', shape: 'bed', interactive: 'bed', color: '#b83232', topColor: '#c93838', sideColor: '#9c7246', roughness: 0.88, metalness: 0.0, tileTop: TILE_INDEX.BED_TOP, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 77, key: 'oak_trapdoor', name: 'Oak Trapdoor', solid: true, transparent: true, hardness: 1.4, toolType: 'axe', drops: 'oak_trapdoor', shape: 'trapdoor', interactive: 'trapdoor', color: '#9a7140', roughness: 0.8, metalness: 0.08, tileTop: TILE_INDEX.TRAPDOOR, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.TRAPDOOR, sound: 'wood' },
  { id: 78, key: 'stone_wall', name: 'Cobblestone Wall', solid: true, transparent: true, hardness: 2.0, toolType: 'pickaxe', minTier: 1, drops: 'stone_wall', shape: 'wall', color: '#70757a', roughness: 0.9, metalness: 0.04, tileTop: TILE_INDEX.COBBLESTONE, tileSide: TILE_INDEX.COBBLESTONE, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 79, key: 'oak_sign', name: 'Oak Sign', solid: false, transparent: true, hardness: 0.6, toolType: 'axe', drops: 'oak_sign', shape: 'sign', interactive: 'sign', color: '#b08954', roughness: 0.82, metalness: 0.0, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 80, key: 'banner_red', name: 'Crimson Banner', solid: false, transparent: true, hardness: 0.6, drops: 'banner_red', shape: 'banner', color: '#a82c2c', roughness: 0.88, metalness: 0.0, tileTop: TILE_INDEX.BED_TOP, tileSide: TILE_INDEX.BED_TOP, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 81, key: 'barrel', name: 'Barrel', solid: true, transparent: false, hardness: 2.0, toolType: 'axe', drops: 'barrel', interactive: 'barrel', color: '#8f6336', roughness: 0.78, metalness: 0.14, tileTop: TILE_INDEX.CHEST_SIDE, tileSide: TILE_INDEX.OAK_LOG_SIDE, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 82, key: 'shulker_box', name: 'Shulker Box', solid: true, transparent: false, hardness: 2.4, toolType: 'pickaxe', drops: 'shulker_box', interactive: 'shulker', color: '#9c6bb0', roughness: 0.62, metalness: 0.15, tileTop: TILE_INDEX.ENCHANTING_SIDE, tileSide: TILE_INDEX.ENCHANTING_SIDE, tileBottom: TILE_INDEX.OBSIDIAN, sound: 'stone' },
  { id: 83, key: 'comparator', name: 'Comparator', solid: true, transparent: false, hardness: 0.2, drops: 'comparator', shape: 'slab', redstone: 'comparator', color: '#b0a6a2', roughness: 0.72, metalness: 0.18, tileTop: TILE_INDEX.REPEATER_TOP, tileSide: TILE_INDEX.STONE, tileBottom: TILE_INDEX.STONE, sound: 'stone' },
  { id: 84, key: 'dropper', name: 'Dropper', solid: true, transparent: false, hardness: 2.6, toolType: 'pickaxe', minTier: 1, drops: 'dropper', redstone: 'dropper', interactive: 'dropper', color: '#696e73', roughness: 0.84, metalness: 0.14, tileTop: TILE_INDEX.STONE, tileSide: TILE_INDEX.OBSERVER_FRONT, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 85, key: 'dispenser', name: 'Dispenser', solid: true, transparent: false, hardness: 2.6, toolType: 'pickaxe', minTier: 1, drops: 'dispenser', redstone: 'dispenser', interactive: 'dispenser', color: '#5c6064', roughness: 0.84, metalness: 0.18, tileTop: TILE_INDEX.STONE, tileSide: TILE_INDEX.FURNACE_FRONT, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'stone' },
  { id: 86, key: 'note_block', name: 'Note Block', solid: true, transparent: false, hardness: 1.0, toolType: 'axe', drops: 'note_block', redstone: 'note_block', interactive: 'note_block', color: '#784c35', roughness: 0.8, metalness: 0.08, tileTop: TILE_INDEX.BOOKSHELF, tileSide: TILE_INDEX.CRAFTING_SIDE, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 87, key: 'target_block', name: 'Target Block', solid: true, transparent: false, hardness: 0.7, drops: 'target_block', redstone: 'target', color: '#d44848', roughness: 0.78, metalness: 0.04, tileTop: TILE_INDEX.TNT_TOP, tileSide: TILE_INDEX.TNT_SIDE, tileBottom: TILE_INDEX.CONCRETE_WHITE, sound: 'grass' },
  { id: 88, key: 'rail', name: 'Rail', solid: false, transparent: true, hardness: 0.6, toolType: 'pickaxe', drops: 'rail', shape: 'rail', redstone: 'rail', color: '#9ca3a8', roughness: 0.45, metalness: 0.72, tileTop: TILE_INDEX.RAIL_TRACK, tileSide: TILE_INDEX.IRON_BLOCK, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'metal' },
  { id: 89, key: 'powered_rail', name: 'Powered Rail', solid: false, transparent: true, hardness: 0.6, toolType: 'pickaxe', drops: 'powered_rail', shape: 'rail', redstone: 'powered_rail', emissive: 0.3, color: '#e6b843', roughness: 0.35, metalness: 0.82, tileTop: TILE_INDEX.GOLD_BLOCK, tileSide: TILE_INDEX.GOLD_BLOCK, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'metal' },
  { id: 90, key: 'detector_rail', name: 'Detector Rail', solid: false, transparent: true, hardness: 0.6, toolType: 'pickaxe', drops: 'detector_rail', shape: 'rail', redstone: 'detector_rail', color: '#c44b4b', roughness: 0.45, metalness: 0.68, tileTop: TILE_INDEX.REDSTONE_ORE, tileSide: TILE_INDEX.IRON_BLOCK, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'metal' },
  { id: 91, key: 'farmland', name: 'Farmland', solid: true, transparent: false, hardness: 0.6, toolType: 'shovel', drops: 'dirt', color: '#593b21', roughness: 0.96, metalness: 0.0, tileTop: TILE_INDEX.DIRT, tileSide: TILE_INDEX.DIRT, tileBottom: TILE_INDEX.DIRT, sound: 'grass' },
  { id: 92, key: 'wheat_crop', name: 'Wheat Crop', solid: false, transparent: true, replaceable: true, hardness: 0.05, drops: 'wheat', dropCount: 2, shape: 'cross', color: '#d4b24e', roughness: 0.88, metalness: 0.0, tileTop: TILE_INDEX.TALL_GRASS, tileSide: TILE_INDEX.FLOWER_YELLOW, tileBottom: TILE_INDEX.TALL_GRASS, sound: 'leaves' },
  { id: 93, key: 'end_stone', name: 'End Stone', solid: true, transparent: false, hardness: 2.8, toolType: 'pickaxe', minTier: 1, drops: 'end_stone', color: '#dddba0', roughness: 0.88, metalness: 0.02, tileTop: TILE_INDEX.SANDSTONE_TOP, tileSide: TILE_INDEX.SANDSTONE_SIDE, tileBottom: TILE_INDEX.SANDSTONE_TOP, sound: 'stone' },
  { id: 94, key: 'purpur_block', name: 'Purpur Block', solid: true, transparent: false, hardness: 1.8, toolType: 'pickaxe', minTier: 1, drops: 'purpur_block', color: '#ab7eb0', roughness: 0.72, metalness: 0.05, tileTop: TILE_INDEX.CONCRETE_WHITE, tileSide: TILE_INDEX.ENCHANTING_SIDE, tileBottom: TILE_INDEX.CONCRETE_WHITE, sound: 'stone' },
  { id: 95, key: 'end_portal_frame', name: 'End Portal Frame', solid: true, transparent: false, hardness: 999, drops: 'end_portal_frame', emissive: 0.35, color: '#3b6e68', roughness: 0.42, metalness: 0.3, tileTop: TILE_INDEX.EMERALD_ORE, tileSide: TILE_INDEX.SANDSTONE_TOP, tileBottom: TILE_INDEX.SANDSTONE_TOP, sound: 'stone' },
  { id: 96, key: 'soul_sand', name: 'Soul Sand', solid: true, transparent: false, hardness: 0.5, toolType: 'shovel', drops: 'soul_sand', color: '#4d3a2f', roughness: 0.96, metalness: 0.0, tileTop: TILE_INDEX.GRAVEL, tileSide: TILE_INDEX.GRAVEL, tileBottom: TILE_INDEX.GRAVEL, sound: 'sand' },
  { id: 97, key: 'basalt', name: 'Basalt', solid: true, transparent: false, hardness: 2.0, toolType: 'pickaxe', minTier: 1, drops: 'basalt', color: '#3f4247', roughness: 0.88, metalness: 0.08, tileTop: TILE_INDEX.CONCRETE_DARK, tileSide: TILE_INDEX.BEDROCK, tileBottom: TILE_INDEX.CONCRETE_DARK, sound: 'stone' },
  { id: 98, key: 'nether_quartz_ore', name: 'Nether Quartz Ore', solid: true, transparent: false, hardness: 2.4, toolType: 'pickaxe', minTier: 1, drops: 'quartz', dropCount: 2, color: '#b8766a', roughness: 0.72, metalness: 0.14, tileTop: TILE_INDEX.NETHERRACK, tileSide: TILE_INDEX.NETHERRACK, tileBottom: TILE_INDEX.NETHERRACK, sound: 'stone' },
  { id: 99, key: 'nether_portal', name: 'Nether Portal', solid: false, transparent: true, hardness: 999, emissive: 0.95, interactive: 'portal_nether', color: '#7d34d1', roughness: 0.2, metalness: 0.2, tileTop: TILE_INDEX.GLASS, tileSide: TILE_INDEX.OBSIDIAN, tileBottom: TILE_INDEX.GLASS, sound: 'glass' },
  { id: 100, key: 'end_portal', name: 'End Portal', solid: false, transparent: true, hardness: 999, emissive: 0.95, interactive: 'portal_end', color: '#1b2838', roughness: 0.1, metalness: 0.4, tileTop: TILE_INDEX.BEDROCK, tileSide: TILE_INDEX.BEDROCK, tileBottom: TILE_INDEX.BEDROCK, sound: 'glass' },
  { id: 101, key: 'door_top', name: 'Oak Door', solid: true, transparent: true, hardness: 1.8, toolType: 'axe', drops: 'door', shape: 'door', redstone: 'door', interactive: 'door', color: '#8f6438', roughness: 0.78, metalness: 0.08, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.DOOR_TOP, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 102, key: 'door_open', name: 'Oak Door (Open)', solid: false, transparent: true, hardness: 1.8, toolType: 'axe', drops: 'door', shape: 'door_open', redstone: 'door', interactive: 'door', color: '#8f6438', roughness: 0.78, metalness: 0.08, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.DOOR_BOTTOM, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 103, key: 'door_top_open', name: 'Oak Door (Open)', solid: false, transparent: true, hardness: 1.8, toolType: 'axe', drops: 'door', shape: 'door_open', redstone: 'door', interactive: 'door', color: '#8f6438', roughness: 0.78, metalness: 0.08, tileTop: TILE_INDEX.OAK_PLANKS, tileSide: TILE_INDEX.DOOR_TOP, tileBottom: TILE_INDEX.OAK_PLANKS, sound: 'wood' },
  { id: 104, key: 'oak_trapdoor_open', name: 'Oak Trapdoor (Open)', solid: false, transparent: true, hardness: 1.4, toolType: 'axe', drops: 'oak_trapdoor', shape: 'trapdoor_open', interactive: 'trapdoor', color: '#9a7140', roughness: 0.8, metalness: 0.08, tileTop: TILE_INDEX.TRAPDOOR, tileSide: TILE_INDEX.OAK_PLANKS, tileBottom: TILE_INDEX.TRAPDOOR, sound: 'wood' },
  { id: 105, key: 'lever_on', name: 'Lever (ON)', solid: false, transparent: true, hardness: 0.4, drops: 'lever', shape: 'lever_on', redstone: 'source', interactive: 'lever', emissive: 0.35, color: '#877865', roughness: 0.75, metalness: 0.12, tileTop: TILE_INDEX.LEVER, tileSide: TILE_INDEX.LEVER, tileBottom: TILE_INDEX.COBBLESTONE, sound: 'wood' },
];

const EXTRA_ITEMS: ItemDef[] = [
  { key: 'stick', name: 'Stick', category: 'material', stackSize: 64, color: '#8f6940', description: 'Basic wooden handle used in tools and torches.', fuelValue: 1 },
  { key: 'coal', name: 'Coal', category: 'material', stackSize: 64, color: '#2b2d30', description: 'Efficient furnace fuel and torch ingredient.', fuelValue: 8 },
  { key: 'raw_iron', name: 'Raw Iron', category: 'material', stackSize: 64, color: '#b59d88', description: 'Smelt in a furnace or blast furnace for Iron Ingots.', smeltOutput: 'iron_ingot' },
  { key: 'iron_ingot', name: 'Iron Ingot', category: 'material', stackSize: 64, color: '#d7dce0', accent: '#ffffff', description: 'Sturdy forged metal for tools, armor, and automation.' },
  { key: 'raw_gold', name: 'Raw Gold', category: 'material', stackSize: 64, color: '#e6b843', description: 'Smelt to refine into pure Gold Ingots.', smeltOutput: 'gold_ingot' },
  { key: 'gold_ingot', name: 'Gold Ingot', category: 'material', stackSize: 64, color: '#f5cb42', accent: '#fff3a1', description: 'Lustrous precious metal.' },
  { key: 'diamond', name: 'Diamond', category: 'material', stackSize: 64, color: '#5be2e8', accent: '#c9fcff', description: 'Rare crystalline gem for top-tier tools and armor.' },
  { key: 'emerald', name: 'Emerald', category: 'material', stackSize: 64, color: '#33c778', accent: '#a7f3c8', description: 'Valued by villagers for trading.' },
  { key: 'redstone', name: 'Redstone Dust', category: 'redstone', stackSize: 64, color: '#d62828', accent: '#ff7070', blockId: BLOCK_ID.REDSTONE_DUST, description: 'Conducts signals across automation circuits.' },
  { key: 'quartz', name: 'Quartz Crystal', category: 'material', stackSize: 64, color: '#ebe6e0', description: 'Used in precision redstone comparators and observers.' },
  { key: 'slimeball', name: 'Slimeball', category: 'material', stackSize: 64, color: '#74c65c', description: 'Binds surfaces for sticky pistons.' },
  { key: 'gunpowder', name: 'Gunpowder', category: 'material', stackSize: 64, color: '#595d62', description: 'Combustible powder used to craft TNT.' },
  { key: 'string', name: 'String', category: 'material', stackSize: 64, color: '#e4e8eb', description: 'Dropped by spiders. Used for fishing rods and bows.' },
  { key: 'bone', name: 'Bone', category: 'material', stackSize: 64, color: '#e8e4d8', description: 'Dropped by skeletons. Bone meal accelerates crops.' },
  { key: 'wheat_seeds', name: 'Wheat Seeds', category: 'material', stackSize: 64, color: '#6ba346', description: 'Plant on farmland to grow wheat.' },
  { key: 'wheat', name: 'Wheat', category: 'material', stackSize: 64, color: '#e0bc55', description: 'Bake into bread or breed farm animals.' },
  { key: 'ender_pearl', name: 'Ender Pearl', category: 'misc', stackSize: 16, color: '#1b8a7a', accent: '#75ffd9', description: 'Throw or use for quick teleportation.' },
  { key: 'blaze_powder', name: 'Blaze Powder', category: 'material', stackSize: 64, color: '#f5a623', description: 'Catalyst for brewing potions and End portals.' },
  { key: 'nether_star', name: 'Aether Star', category: 'material', stackSize: 16, color: '#f5f0c6', accent: '#5be2e8', description: 'Rare trophy dropped by boss creatures.' },
  { key: 'enchanted_book', name: 'Enchanted Book', category: 'misc', stackSize: 1, color: '#9c6bb0', accent: '#f5d27a', description: 'Combine at an anvil or enchanting table.' },
  { key: 'compass', name: 'Compass', category: 'misc', stackSize: 1, color: '#c44545', accent: '#cfd4d8', description: 'Always points toward the world spawn point.' },
  { key: 'rotten_flesh', name: 'Rotten Flesh', category: 'food', stackSize: 64, color: '#8f4736', hungerRestore: 2, saturationRestore: 0.5, description: 'Emergency rations dropped by zombies.' },
  { key: 'raw_porkchop', name: 'Raw Porkchop', category: 'food', stackSize: 64, color: '#e08b84', hungerRestore: 3, saturationRestore: 1.5, smeltOutput: 'cooked_porkchop', description: 'Cook in a smoker or furnace.' },
  { key: 'cooked_porkchop', name: 'Cooked Porkchop', category: 'food', stackSize: 64, color: '#c48358', hungerRestore: 8, saturationRestore: 6.0, description: 'Hearty meal restoring health quickly.' },
  { key: 'raw_fish', name: 'Raw Cod', category: 'food', stackSize: 64, color: '#9bb5c7', hungerRestore: 2, saturationRestore: 1.0, description: 'Fresh catch from fishing near water.' },
  { key: 'bread', name: 'Bread', category: 'food', stackSize: 64, color: '#c99347', hungerRestore: 5, saturationRestore: 3.0, description: 'Baked staple restoring hunger.' },
  { key: 'apple', name: 'Apple', category: 'food', stackSize: 64, color: '#d43b3b', hungerRestore: 4, saturationRestore: 2.0, description: 'Crisp orchard fruit.' },
  { key: 'golden_apple', name: 'Golden Apple', category: 'food', stackSize: 64, color: '#f5cb42', accent: '#fff6b8', hungerRestore: 6, saturationRestore: 9.0, effectType: 'regeneration', effectDuration: 15, effectAmplifier: 1, description: 'Restores health and grants Regeneration.' },
  // Potions
  { key: 'potion_healing', name: 'Potion of Healing', category: 'potion', stackSize: 1, color: '#e04f6b', accent: '#ffc2d1', effectType: 'healing', effectDuration: 1, effectAmplifier: 1, description: 'Instantly restores 8 health points.' },
  { key: 'potion_speed', name: 'Potion of Swiftness', category: 'potion', stackSize: 1, color: '#58b4e3', accent: '#d6f2ff', effectType: 'speed', effectDuration: 90, effectAmplifier: 0, description: 'Increases movement speed for 90s.' },
  { key: 'potion_strength', name: 'Potion of Strength', category: 'potion', stackSize: 1, color: '#c43e3e', accent: '#ffb8b8', effectType: 'strength', effectDuration: 90, effectAmplifier: 0, description: 'Boosts melee attack damage for 90s.' },
  { key: 'potion_night_vision', name: 'Potion of Night Vision', category: 'potion', stackSize: 1, color: '#3b4cc4', accent: '#b8c4ff', effectType: 'night_vision', effectDuration: 120, effectAmplifier: 0, description: 'Brightens dark caves and night skies.' },
  { key: 'potion_fire_res', name: 'Potion of Fire Resistance', category: 'potion', stackSize: 1, color: '#eb8c34', accent: '#ffe1b8', effectType: 'fire_resistance', effectDuration: 120, effectAmplifier: 0, description: 'Protects from lava and fire damage.' },
  // Tools
  { key: 'wooden_pickaxe', name: 'Wooden Pickaxe', category: 'tool', stackSize: 1, color: '#a8814d', toolType: 'pickaxe', tier: 1, miningSpeed: 2.0, damage: 2, durability: 60, description: 'Mines stone and coal ore.' },
  { key: 'stone_pickaxe', name: 'Stone Pickaxe', category: 'tool', stackSize: 1, color: '#7e848a', toolType: 'pickaxe', tier: 2, miningSpeed: 3.8, damage: 3, durability: 132, description: 'Mines iron ore reliably.' },
  { key: 'iron_pickaxe', name: 'Iron Pickaxe', category: 'tool', stackSize: 1, color: '#d7dce0', toolType: 'pickaxe', tier: 3, miningSpeed: 6.0, damage: 4, durability: 251, description: 'Mines gold, redstone, emerald, and diamond.' },
  { key: 'diamond_pickaxe', name: 'Diamond Pickaxe', category: 'tool', stackSize: 1, color: '#5be2e8', toolType: 'pickaxe', tier: 4, miningSpeed: 9.0, damage: 5, durability: 1561, description: 'Top-tier mining pick capable of breaking obsidian.' },
  { key: 'iron_axe', name: 'Iron Axe', category: 'tool', stackSize: 1, color: '#cfd4d8', toolType: 'axe', tier: 3, miningSpeed: 6.5, damage: 6, durability: 251, description: 'Chops timber rapidly.' },
  { key: 'diamond_axe', name: 'Diamond Axe', category: 'tool', stackSize: 1, color: '#5be2e8', toolType: 'axe', tier: 4, miningSpeed: 9.5, damage: 8, durability: 1561, description: 'Master timber axe with heavy strike.' },
  { key: 'iron_shovel', name: 'Iron Shovel', category: 'tool', stackSize: 1, color: '#cfd4d8', toolType: 'shovel', tier: 3, miningSpeed: 6.5, damage: 3, durability: 251, description: 'Excavates dirt, sand, gravel, and snow.' },
  { key: 'iron_hoe', name: 'Iron Hoe', category: 'tool', stackSize: 1, color: '#cfd4d8', toolType: 'hoe', tier: 3, miningSpeed: 4.5, damage: 2, durability: 251, description: 'Tills dirt and grass into farmland.' },
  { key: 'fishing_rod', name: 'Fishing Rod', category: 'tool', stackSize: 1, color: '#8f6940', accent: '#dfe6eb', toolType: 'fishing_rod', durability: 64, description: 'Cast near water to catch fish and treasures.' },
  // Weapons & Defense
  { key: 'wooden_sword', name: 'Wooden Sword', category: 'weapon', stackSize: 1, color: '#a8814d', toolType: 'sword', tier: 1, damage: 4, durability: 60, description: 'Light training blade.' },
  { key: 'stone_sword', name: 'Stone Sword', category: 'weapon', stackSize: 1, color: '#7e848a', toolType: 'sword', tier: 2, damage: 5, durability: 132, description: 'Reliable forged stone blade.' },
  { key: 'iron_sword', name: 'Iron Sword', category: 'weapon', stackSize: 1, color: '#d7dce0', toolType: 'sword', tier: 3, damage: 7, durability: 251, description: 'Sharp steel-like blade for survival.' },
  { key: 'diamond_sword', name: 'Diamond Sword', category: 'weapon', stackSize: 1, color: '#5be2e8', toolType: 'sword', tier: 4, damage: 9, durability: 1561, description: 'Masterwork crystalline sword.' },
  { key: 'shield', name: 'Shield', category: 'armor', stackSize: 1, color: '#9c7246', accent: '#cfd4d8', toolType: 'shield', armorPoints: 2, durability: 336, description: 'Hold in offhand or sneak to block incoming attacks.' },
  // Armor
  { key: 'iron_helmet', name: 'Iron Helmet', category: 'armor', stackSize: 1, color: '#d2d7dc', armorSlot: 'helmet', armorPoints: 2, durability: 165, description: 'Protects head from incoming hits.' },
  { key: 'iron_chestplate', name: 'Iron Chestplate', category: 'armor', stackSize: 1, color: '#cfd4d8', armorSlot: 'chestplate', armorPoints: 6, durability: 240, description: 'Reinforced torso plating.' },
  { key: 'iron_leggings', name: 'Iron Leggings', category: 'armor', stackSize: 1, color: '#c4cad0', armorSlot: 'leggings', armorPoints: 5, durability: 225, description: 'Durable leg armor.' },
  { key: 'iron_boots', name: 'Iron Boots', category: 'armor', stackSize: 1, color: '#bcc2c9', armorSlot: 'boots', armorPoints: 2, durability: 195, description: 'Sturdy iron boots.' },
  { key: 'diamond_helmet', name: 'Diamond Helmet', category: 'armor', stackSize: 1, color: '#5be2e8', armorSlot: 'helmet', armorPoints: 3, durability: 363, description: 'Superior crystalline helm.' },
  { key: 'diamond_chestplate', name: 'Diamond Chestplate', category: 'armor', stackSize: 1, color: '#5be2e8', armorSlot: 'chestplate', armorPoints: 8, durability: 528, description: 'Exceptional crystalline defense.' },
  { key: 'diamond_leggings', name: 'Diamond Leggings', category: 'armor', stackSize: 1, color: '#5be2e8', armorSlot: 'leggings', armorPoints: 6, durability: 495, description: 'Reinforced diamond leg guards.' },
  { key: 'diamond_boots', name: 'Diamond Boots', category: 'armor', stackSize: 1, color: '#5be2e8', armorSlot: 'boots', armorPoints: 3, durability: 429, description: 'Diamond boots with firm grip.' },
  // Spawn Eggs
  { key: 'spawn_villager', name: 'Villager Spawn Egg', category: 'spawn_egg', stackSize: 64, color: '#8f6538', accent: '#33c778', spawnMobKind: 'villager', description: 'Spawns a trading villager.' },
  { key: 'spawn_pig', name: 'Pig Spawn Egg', category: 'spawn_egg', stackSize: 64, color: '#e8a2a8', accent: '#c96f77', spawnMobKind: 'pig', description: 'Spawns a pig.' },
  { key: 'spawn_cow', name: 'Cow Spawn Egg', category: 'spawn_egg', stackSize: 64, color: '#5c4636', accent: '#cfd4d8', spawnMobKind: 'cow', description: 'Spawns a cow.' },
  { key: 'spawn_golem', name: 'Iron Golem Egg', category: 'spawn_egg', stackSize: 64, color: '#d7dce0', accent: '#4d8b3f', spawnMobKind: 'golem', description: 'Spawns a protective Iron Golem.' },
  { key: 'spawn_dragon', name: 'Aether Dragon Egg', category: 'spawn_egg', stackSize: 16, color: '#2b1e3b', accent: '#9c6bb0', spawnMobKind: 'aether_dragon', description: 'Summons the Aether Dragon boss.' },
];

class DataRegistry {
  private blocksById = new Map<number, BlockDef>();
  private blocksByKey = new Map<string, BlockDef>();
  private itemsByKey = new Map<string, ItemDef>();
  private nextCustomId = 110;
  private listeners = new Set<() => void>();

  constructor() {
    for (const b of BASE_BLOCKS) {
      this.registerBlock(b);
      if (b.id > 0 && b.key !== 'redstone_lamp_on' && b.key !== 'redstone_dust' && b.key !== 'nether_portal' && b.key !== 'end_portal') {
        this.registerItem({
          key: b.key,
          name: b.name,
          category: b.redstone ? 'redstone' : 'block',
          stackSize: 64,
          color: b.color,
          accent: b.topColor,
          blockId: b.id,
          description: b.interactive
            ? `Interactive ${b.name.toLowerCase()}. Press right-click to use.`
            : b.redstone
              ? `Redstone component for automation circuits.`
              : `Placeable ${b.name.toLowerCase()} block.`,
        });
      }
    }
    for (const item of EXTRA_ITEMS) {
      this.registerItem(item);
    }
  }

  onChange(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit() {
    this.listeners.forEach((cb) => cb());
  }

  registerBlock(def: BlockDef) {
    this.blocksById.set(def.id, def);
    this.blocksByKey.set(def.key, def);
  }

  registerItem(def: ItemDef) {
    this.itemsByKey.set(def.key, def);
  }

  registerCustomBlock(input: { key: string; name: string; color: string; hardness?: number; emissive?: number; packId: string }): BlockDef {
    const cleanKey = input.key.toLowerCase().replace(/[^a-z0-9_:-]/g, '_');
    const existing = this.blocksByKey.get(cleanKey);
    if (existing) return existing;
    const id = Math.min(250, this.nextCustomId++);
    const tile = Math.min(255, TILE_INDEX.CUSTOM_BASE + (id - 110));
    const def: BlockDef = {
      id,
      key: cleanKey,
      name: input.name,
      solid: true,
      transparent: false,
      hardness: input.hardness ?? 1.5,
      emissive: input.emissive ?? 0,
      color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#68b5a0',
      roughness: 0.72,
      metalness: 0.1,
      tileTop: tile,
      tileSide: tile,
      tileBottom: tile,
      drops: cleanKey,
      sound: 'stone',
      customPackId: input.packId,
    };
    this.registerBlock(def);
    this.registerItem({
      key: cleanKey,
      name: input.name,
      category: 'block',
      stackSize: 64,
      color: def.color,
      blockId: id,
      description: `Custom block imported from pack.`,
      customPackId: input.packId,
    });
    this.emit();
    return def;
  }

  clearPackBlocks(packId: string) {
    for (const [id, b] of Array.from(this.blocksById.entries())) {
      if (b.customPackId === packId) {
        this.blocksById.delete(id);
        this.blocksByKey.delete(b.key);
      }
    }
    for (const [k, it] of Array.from(this.itemsByKey.entries())) {
      if (it.customPackId === packId) this.itemsByKey.delete(k);
    }
    this.emit();
  }

  getBlock(id: number): BlockDef {
    return this.blocksById.get(id) ?? BASE_BLOCKS[0];
  }

  getBlockByKey(key: string): BlockDef | undefined {
    return this.blocksByKey.get(key);
  }

  getAllBlocks(): BlockDef[] {
    return Array.from(this.blocksById.values());
  }

  getItem(key: string): ItemDef | undefined {
    return this.itemsByKey.get(key);
  }

  getAllItems(): ItemDef[] {
    return Array.from(this.itemsByKey.values());
  }

  resolveMinecraftBlockId(rawId: string): number {
    const clean = rawId.replace(/^minecraft:/, '').toLowerCase();
    const direct = this.blocksByKey.get(clean);
    if (direct) return direct.id;
    const aliases: Record<string, number> = {
      grass_block: BLOCK_ID.GRASS,
      podzol: BLOCK_ID.DIRT,
      coarse_dirt: BLOCK_ID.DIRT,
      planks: BLOCK_ID.OAK_PLANKS,
      log: BLOCK_ID.OAK_LOG,
      log2: BLOCK_ID.SPRUCE_LOG,
      leaves: BLOCK_ID.OAK_LEAVES,
      leaves2: BLOCK_ID.SPRUCE_LEAVES,
      flowing_water: BLOCK_ID.WATER,
      flowing_lava: BLOCK_ID.LAVA,
      stonebrick: BLOCK_ID.STONE_BRICKS,
      red_flower: BLOCK_ID.FLOWER_RED,
      yellow_flower: BLOCK_ID.FLOWER_YELLOW,
      tallgrass: BLOCK_ID.TALL_GRASS,
      wooden_door: BLOCK_ID.DOOR,
      oak_door: BLOCK_ID.DOOR,
      trapdoor: BLOCK_ID.OAK_TRAPDOOR,
      wooden_trapdoor: BLOCK_ID.OAK_TRAPDOOR,
      cobblestone_wall: BLOCK_ID.STONE_WALL,
      lit_redstone_lamp: BLOCK_ID.REDSTONE_LAMP_ON,
      redstone_wire: BLOCK_ID.REDSTONE_DUST,
      glass_pane: BLOCK_ID.GLASS,
      concrete: BLOCK_ID.CONCRETE_WHITE,
      sandstone_slab: BLOCK_ID.SANDSTONE,
      snow_layer: BLOCK_ID.SNOW,
      fence: BLOCK_ID.OAK_FENCE,
      wooden_slab: BLOCK_ID.OAK_SLAB,
      brick_block: BLOCK_ID.BRICKS,
      iron_bars: BLOCK_ID.IRON_BLOCK,
      stained_glass: BLOCK_ID.GLASS,
      hardened_clay: BLOCK_ID.TERRACOTTA,
      stained_hardened_clay: BLOCK_ID.TERRACOTTA,
      red_sand: BLOCK_ID.SAND,
      wheat: BLOCK_ID.WHEAT_CROP,
      golden_rail: BLOCK_ID.POWERED_RAIL,
      noteblock: BLOCK_ID.NOTE_BLOCK,
      powered_comparator: BLOCK_ID.COMPARATOR,
      unpowered_comparator: BLOCK_ID.COMPARATOR,
      powered_repeater: BLOCK_ID.REPEATER,
      unpowered_repeater: BLOCK_ID.REPEATER,
      quartz_ore: BLOCK_ID.NETHER_QUARTZ_ORE,
      end_bricks: BLOCK_ID.END_STONE,
      portal: BLOCK_ID.NETHER_PORTAL,
      white_bed: BLOCK_ID.BED,
      red_bed: BLOCK_ID.BED,
    };
    return aliases[clean] ?? BLOCK_ID.STONE;
  }
}

export const registry = new DataRegistry();

export function createStarterInventory(mode: string): (ItemStack | null)[] {
  const slots: (ItemStack | null)[] = new Array(36).fill(null);
  if (mode === 'creative') {
    const hotbar = [
      'grass',
      'stone',
      'oak_planks',
      'glass',
      'bricks',
      'bed',
      'glowstone',
      'redstone_lamp',
      'redstone',
    ];
    hotbar.forEach((k, i) => {
      slots[i] = { key: k, count: 64 };
    });
    const extras = [
      'lever', 'piston', 'sticky_piston', 'repeater', 'comparator', 'dispenser',
      'dropper', 'note_block', 'target_block', 'rail', 'powered_rail', 'tnt',
      'crafting_table', 'furnace', 'barrel', 'shulker_box', 'chest', 'lantern',
      'door', 'oak_trapdoor', 'stone_wall', 'diamond_block', 'gold_block',
      'diamond_pickaxe', 'diamond_sword', 'fishing_rod', 'spawn_villager',
    ];
    extras.forEach((k, i) => {
      if (9 + i < 36) slots[9 + i] = { key: k, count: 64 };
    });
  } else {
    slots[0] = { key: 'iron_pickaxe', count: 1, durability: 251 };
    slots[1] = { key: 'iron_sword', count: 1, durability: 251 };
    slots[2] = { key: 'iron_axe', count: 1, durability: 251 };
    slots[3] = { key: 'oak_planks', count: 32 };
    slots[4] = { key: 'cobblestone', count: 32 };
    slots[5] = { key: 'torch', count: 16 };
    slots[6] = { key: 'bread', count: 8 };
    slots[7] = { key: 'bed', count: 1 };
    slots[8] = { key: 'fishing_rod', count: 1, durability: 64 };
    slots[9] = { key: 'crafting_table', count: 1 };
    slots[10] = { key: 'furnace', count: 1 };
    slots[11] = { key: 'barrel', count: 1 };
    slots[12] = { key: 'redstone', count: 16 };
    slots[13] = { key: 'lever', count: 4 };
    slots[14] = { key: 'redstone_lamp', count: 4 };
    slots[15] = { key: 'piston', count: 2 };
    slots[16] = { key: 'wheat_seeds', count: 8 };
    slots[17] = { key: 'iron_hoe', count: 1, durability: 251 };
    slots[18] = { key: 'emerald', count: 12 };
    slots[19] = { key: 'shield', count: 1, durability: 336 };
  }
  return slots;
}

