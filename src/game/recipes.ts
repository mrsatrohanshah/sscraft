import { Recipe } from './types';

export const BASE_RECIPES: Recipe[] = [
  // Basic Timber
  { id: 'planks_oak', station: 'hand', ingredients: [{ key: 'oak_log', count: 1 }], output: { key: 'oak_planks', count: 4 } },
  { id: 'planks_birch', station: 'hand', ingredients: [{ key: 'birch_log', count: 1 }], output: { key: 'birch_planks', count: 4 } },
  { id: 'planks_spruce', station: 'hand', ingredients: [{ key: 'spruce_log', count: 1 }], output: { key: 'oak_planks', count: 4 } },
  { id: 'sticks', station: 'hand', ingredients: [{ key: 'oak_planks', count: 2 }], output: { key: 'stick', count: 4 } },
  { id: 'crafting_table', station: 'hand', ingredients: [{ key: 'oak_planks', count: 4 }], output: { key: 'crafting_table', count: 1 } },
  { id: 'torch', station: 'hand', ingredients: [{ key: 'coal', count: 1 }, { key: 'stick', count: 1 }], output: { key: 'torch', count: 4 } },
  { id: 'redstone_torch', station: 'hand', ingredients: [{ key: 'redstone', count: 1 }, { key: 'stick', count: 1 }], output: { key: 'redstone_torch', count: 2 } },

  // Building Blocks
  { id: 'chest', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 8 }], output: { key: 'chest', count: 1 } },
  { id: 'furnace', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 8 }], output: { key: 'furnace', count: 1 } },
  { id: 'door', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 6 }], output: { key: 'door', count: 3 } },
  { id: 'oak_slab', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 3 }], output: { key: 'oak_slab', count: 6 } },
  { id: 'oak_stairs', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 6 }], output: { key: 'oak_stairs', count: 4 } },
  { id: 'oak_fence', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 4 }, { key: 'stick', count: 2 }], output: { key: 'oak_fence', count: 3 } },
  { id: 'stone_bricks', station: 'crafting', ingredients: [{ key: 'stone', count: 4 }], output: { key: 'stone_bricks', count: 4 } },
  { id: 'bricks', station: 'crafting', ingredients: [{ key: 'terracotta', count: 4 }], output: { key: 'bricks', count: 4 } },
  { id: 'lantern', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 2 }, { key: 'torch', count: 1 }], output: { key: 'lantern', count: 2 } },
  { id: 'bookshelf', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 6 }], output: { key: 'bookshelf', count: 1 } },
  { id: 'concrete_white', station: 'crafting', ingredients: [{ key: 'sand', count: 2 }, { key: 'gravel', count: 2 }], output: { key: 'concrete_white', count: 4 } },
  { id: 'concrete_dark', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 2 }, { key: 'coal', count: 1 }], output: { key: 'concrete_dark', count: 4 } },

  // Tools & Weapons
  { id: 'wood_pick', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 3 }, { key: 'stick', count: 2 }], output: { key: 'wooden_pickaxe', count: 1 } },
  { id: 'stone_pick', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 3 }, { key: 'stick', count: 2 }], output: { key: 'stone_pickaxe', count: 1 } },
  { id: 'iron_pick', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 3 }, { key: 'stick', count: 2 }], output: { key: 'iron_pickaxe', count: 1 } },
  { id: 'diamond_pick', station: 'crafting', ingredients: [{ key: 'diamond', count: 3 }, { key: 'stick', count: 2 }], output: { key: 'diamond_pickaxe', count: 1 } },
  { id: 'iron_axe', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 3 }, { key: 'stick', count: 2 }], output: { key: 'iron_axe', count: 1 } },
  { id: 'iron_shovel', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 1 }, { key: 'stick', count: 2 }], output: { key: 'iron_shovel', count: 1 } },
  { id: 'wood_sword', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 2 }, { key: 'stick', count: 1 }], output: { key: 'wooden_sword', count: 1 } },
  { id: 'stone_sword', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 2 }, { key: 'stick', count: 1 }], output: { key: 'stone_sword', count: 1 } },
  { id: 'iron_sword', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 2 }, { key: 'stick', count: 1 }], output: { key: 'iron_sword', count: 1 } },
  { id: 'diamond_sword', station: 'crafting', ingredients: [{ key: 'diamond', count: 2 }, { key: 'stick', count: 1 }], output: { key: 'diamond_sword', count: 1 } },

  // Armor
  { id: 'iron_helmet', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 5 }], output: { key: 'iron_helmet', count: 1 } },
  { id: 'iron_chestplate', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 8 }], output: { key: 'iron_chestplate', count: 1 } },
  { id: 'iron_leggings', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 7 }], output: { key: 'iron_leggings', count: 1 } },
  { id: 'iron_boots', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 4 }], output: { key: 'iron_boots', count: 1 } },
  { id: 'diamond_chestplate', station: 'crafting', ingredients: [{ key: 'diamond', count: 8 }], output: { key: 'diamond_chestplate', count: 1 } },

  // Storage Blocks
  { id: 'iron_block', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 9 }], output: { key: 'iron_block', count: 1 } },
  { id: 'gold_block', station: 'crafting', ingredients: [{ key: 'gold_ingot', count: 9 }], output: { key: 'gold_block', count: 1 } },
  { id: 'diamond_block', station: 'crafting', ingredients: [{ key: 'diamond', count: 9 }], output: { key: 'diamond_block', count: 1 } },

  // Redstone & Automation
  { id: 'lever', station: 'hand', ingredients: [{ key: 'cobblestone', count: 1 }, { key: 'stick', count: 1 }], output: { key: 'lever', count: 2 } },
  { id: 'button', station: 'hand', ingredients: [{ key: 'stone', count: 1 }], output: { key: 'button', count: 2 } },
  { id: 'pressure_plate', station: 'hand', ingredients: [{ key: 'oak_planks', count: 2 }], output: { key: 'pressure_plate', count: 2 } },
  { id: 'redstone_lamp', station: 'crafting', ingredients: [{ key: 'glowstone', count: 1 }, { key: 'redstone', count: 4 }], output: { key: 'redstone_lamp', count: 1 } },
  { id: 'piston', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 3 }, { key: 'cobblestone', count: 4 }, { key: 'iron_ingot', count: 1 }, { key: 'redstone', count: 1 }], output: { key: 'piston', count: 1 } },
  { id: 'sticky_piston', station: 'crafting', ingredients: [{ key: 'piston', count: 1 }, { key: 'slimeball', count: 1 }], output: { key: 'sticky_piston', count: 1 } },
  { id: 'repeater', station: 'crafting', ingredients: [{ key: 'redstone_torch', count: 2 }, { key: 'redstone', count: 1 }, { key: 'stone', count: 3 }], output: { key: 'repeater', count: 1 } },
  { id: 'observer', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 6 }, { key: 'redstone', count: 2 }, { key: 'quartz', count: 1 }], output: { key: 'observer', count: 1 } },
  { id: 'hopper', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 5 }, { key: 'chest', count: 1 }], output: { key: 'hopper', count: 1 } },
  { id: 'tnt', station: 'crafting', ingredients: [{ key: 'gunpowder', count: 5 }, { key: 'sand', count: 4 }], output: { key: 'tnt', count: 1 } },

  // Utility Stations
  { id: 'anvil', station: 'crafting', ingredients: [{ key: 'iron_block', count: 3 }, { key: 'iron_ingot', count: 4 }], output: { key: 'anvil', count: 1 } },
  { id: 'enchanting_table', station: 'crafting', ingredients: [{ key: 'obsidian', count: 4 }, { key: 'diamond', count: 2 }], output: { key: 'enchanting_table', count: 1 } },
  { id: 'smoker', station: 'crafting', ingredients: [{ key: 'furnace', count: 1 }, { key: 'oak_log', count: 4 }], output: { key: 'smoker', count: 1 } },
  { id: 'blast_furnace', station: 'crafting', ingredients: [{ key: 'furnace', count: 1 }, { key: 'iron_ingot', count: 5 }, { key: 'stone', count: 3 }], output: { key: 'blast_furnace', count: 1 } },
  { id: 'smithing_table', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 2 }, { key: 'oak_planks', count: 4 }], output: { key: 'smithing_table', count: 1 } },
  { id: 'stonecutter', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 1 }, { key: 'stone', count: 3 }], output: { key: 'stonecutter', count: 1 } },
  { id: 'brewing_stand', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 3 }, { key: 'coal', count: 1 }], output: { key: 'brewing_stand', count: 1 } },

  // Smelting (Furnace / Blast Furnace / Smoker)
  { id: 'smelt_iron', station: 'furnace', ingredients: [{ key: 'raw_iron', count: 1 }, { key: 'coal', count: 1 }], output: { key: 'iron_ingot', count: 1 }, description: 'Smelt raw iron ore into an ingot.' },
  { id: 'smelt_gold', station: 'furnace', ingredients: [{ key: 'raw_gold', count: 1 }, { key: 'coal', count: 1 }], output: { key: 'gold_ingot', count: 1 }, description: 'Smelt raw gold ore into an ingot.' },
  { id: 'smelt_glass', station: 'furnace', ingredients: [{ key: 'sand', count: 1 }, { key: 'coal', count: 1 }], output: { key: 'glass', count: 1 }, description: 'Melt sand into clear glass.' },
  { id: 'smelt_stone', station: 'furnace', ingredients: [{ key: 'cobblestone', count: 1 }, { key: 'coal', count: 1 }], output: { key: 'stone', count: 1 }, description: 'Refine cobblestone back into smooth stone.' },
  { id: 'blast_iron', station: 'blast_furnace', ingredients: [{ key: 'raw_iron', count: 1 }], output: { key: 'iron_ingot', count: 1 }, description: 'Fast blast-smelt raw iron.' },
  { id: 'blast_gold', station: 'blast_furnace', ingredients: [{ key: 'raw_gold', count: 1 }], output: { key: 'gold_ingot', count: 1 }, description: 'Fast blast-smelt raw gold.' },
  { id: 'smoke_pork', station: 'smoker', ingredients: [{ key: 'raw_porkchop', count: 1 }], output: { key: 'cooked_porkchop', count: 1 }, description: 'Smoke porkchop quickly.' },
  { id: 'smoke_bread', station: 'furnace', ingredients: [{ key: 'tall_grass', count: 3 }], output: { key: 'bread', count: 2 }, description: 'Bake gathered grain into bread.' },

  // Stonecutter / Smithing / Anvil / Enchanting / Brewing
  { id: 'cut_bricks', station: 'stonecutter', ingredients: [{ key: 'stone', count: 1 }], output: { key: 'stone_bricks', count: 2 } },
  { id: 'cut_granite', station: 'stonecutter', ingredients: [{ key: 'stone', count: 1 }], output: { key: 'granite', count: 1 } },
  { id: 'cut_mossy', station: 'stonecutter', ingredients: [{ key: 'cobblestone', count: 1 }], output: { key: 'mossy_cobble', count: 1 } },
  { id: 'cut_wall', station: 'stonecutter', ingredients: [{ key: 'cobblestone', count: 1 }], output: { key: 'stone_wall', count: 2 } },
  { id: 'smith_diamond_chest', station: 'smithing', ingredients: [{ key: 'iron_chestplate', count: 1 }, { key: 'diamond', count: 4 }], output: { key: 'diamond_chestplate', count: 1 } },
  { id: 'smith_diamond_pick', station: 'smithing', ingredients: [{ key: 'iron_pickaxe', count: 1 }, { key: 'diamond', count: 2 }], output: { key: 'diamond_pickaxe', count: 1 } },
  { id: 'brew_gold_apple', station: 'brewing', ingredients: [{ key: 'apple', count: 1 }, { key: 'gold_ingot', count: 4 }], output: { key: 'golden_apple', count: 1 } },
  { id: 'brew_healing', station: 'brewing', ingredients: [{ key: 'apple', count: 1 }, { key: 'redstone', count: 1 }], output: { key: 'potion_healing', count: 1 } },
  { id: 'brew_speed', station: 'brewing', ingredients: [{ key: 'wheat', count: 1 }, { key: 'redstone', count: 1 }], output: { key: 'potion_speed', count: 1 } },
  { id: 'brew_strength', station: 'brewing', ingredients: [{ key: 'blaze_powder', count: 1 }, { key: 'redstone', count: 1 }], output: { key: 'potion_strength', count: 1 } },
  { id: 'brew_night_vision', station: 'brewing', ingredients: [{ key: 'glowstone', count: 1 }, { key: 'gold_ingot', count: 1 }], output: { key: 'potion_night_vision', count: 1 } },
  { id: 'brew_fire_res', station: 'brewing', ingredients: [{ key: 'obsidian', count: 1 }, { key: 'coal', count: 1 }], output: { key: 'potion_fire_res', count: 1 } },
  { id: 'enchant_sword', station: 'enchanting', ingredients: [{ key: 'iron_sword', count: 1 }, { key: 'diamond', count: 1 }], output: { key: 'diamond_sword', count: 1 } },
  { id: 'enchant_book', station: 'enchanting', ingredients: [{ key: 'bookshelf', count: 1 }, { key: 'emerald', count: 2 }], output: { key: 'enchanted_book', count: 1 } },
  { id: 'anvil_repair', station: 'anvil', ingredients: [{ key: 'iron_pickaxe', count: 1 }, { key: 'iron_ingot', count: 1 }], output: { key: 'iron_pickaxe', count: 1 } },
  // Upgrade: New Bedrock blocks, gear, farming & redstone
  { id: 'bed', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 3 }, { key: 'string', count: 3 }], output: { key: 'bed', count: 1 } },
  { id: 'trapdoor', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 6 }], output: { key: 'oak_trapdoor', count: 2 } },
  { id: 'stone_wall', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 6 }], output: { key: 'stone_wall', count: 6 } },
  { id: 'oak_sign', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 6 }, { key: 'stick', count: 1 }], output: { key: 'oak_sign', count: 3 } },
  { id: 'barrel', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 6 }, { key: 'oak_slab', count: 2 }], output: { key: 'barrel', count: 1 } },
  { id: 'shulker_box', station: 'crafting', ingredients: [{ key: 'chest', count: 1 }, { key: 'ender_pearl', count: 2 }], output: { key: 'shulker_box', count: 1 } },
  { id: 'comparator', station: 'crafting', ingredients: [{ key: 'redstone_torch', count: 3 }, { key: 'quartz', count: 1 }, { key: 'stone', count: 3 }], output: { key: 'comparator', count: 1 } },
  { id: 'dropper', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 7 }, { key: 'redstone', count: 1 }], output: { key: 'dropper', count: 1 } },
  { id: 'dispenser', station: 'crafting', ingredients: [{ key: 'cobblestone', count: 7 }, { key: 'redstone', count: 1 }, { key: 'string', count: 2 }], output: { key: 'dispenser', count: 1 } },
  { id: 'note_block', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 8 }, { key: 'redstone', count: 1 }], output: { key: 'note_block', count: 1 } },
  { id: 'target_block', station: 'crafting', ingredients: [{ key: 'wheat', count: 1 }, { key: 'redstone', count: 4 }], output: { key: 'target_block', count: 1 } },
  { id: 'rail', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 6 }, { key: 'stick', count: 1 }], output: { key: 'rail', count: 16 } },
  { id: 'powered_rail', station: 'crafting', ingredients: [{ key: 'gold_ingot', count: 6 }, { key: 'stick', count: 1 }, { key: 'redstone', count: 1 }], output: { key: 'powered_rail', count: 6 } },
  { id: 'detector_rail', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 6 }, { key: 'pressure_plate', count: 1 }, { key: 'redstone', count: 1 }], output: { key: 'detector_rail', count: 6 } },
  { id: 'bread_wheat', station: 'crafting', ingredients: [{ key: 'wheat', count: 3 }], output: { key: 'bread', count: 1 } },
  { id: 'shield', station: 'crafting', ingredients: [{ key: 'oak_planks', count: 6 }, { key: 'iron_ingot', count: 1 }], output: { key: 'shield', count: 1 } },
  { id: 'fishing_rod', station: 'crafting', ingredients: [{ key: 'stick', count: 3 }, { key: 'string', count: 2 }], output: { key: 'fishing_rod', count: 1 } },
  { id: 'iron_hoe', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 2 }, { key: 'stick', count: 2 }], output: { key: 'iron_hoe', count: 1 } },
  { id: 'compass', station: 'crafting', ingredients: [{ key: 'iron_ingot', count: 4 }, { key: 'redstone', count: 1 }], output: { key: 'compass', count: 1 } },
  { id: 'diamond_axe', station: 'crafting', ingredients: [{ key: 'diamond', count: 3 }, { key: 'stick', count: 2 }], output: { key: 'diamond_axe', count: 1 } },
  { id: 'diamond_helmet', station: 'crafting', ingredients: [{ key: 'diamond', count: 5 }], output: { key: 'diamond_helmet', count: 1 } },
  { id: 'diamond_leggings', station: 'crafting', ingredients: [{ key: 'diamond', count: 7 }], output: { key: 'diamond_leggings', count: 1 } },
  { id: 'diamond_boots', station: 'crafting', ingredients: [{ key: 'diamond', count: 4 }], output: { key: 'diamond_boots', count: 1 } },
];

export class RecipeBook {
  private recipes: Recipe[] = [...BASE_RECIPES];

  getAll(): Recipe[] {
    return this.recipes;
  }

  getByStation(station: Recipe['station']): Recipe[] {
    if (station === 'crafting') {
      return this.recipes.filter((r) => r.station === 'crafting' || r.station === 'hand');
    }
    return this.recipes.filter((r) => r.station === station);
  }

  registerCustom(recipe: Recipe) {
    const idx = this.recipes.findIndex((r) => r.id === recipe.id);
    if (idx >= 0) this.recipes[idx] = recipe;
    else this.recipes.push(recipe);
  }

  clearPack(packId: string) {
    this.recipes = this.recipes.filter((r) => r.customPackId !== packId);
  }
}

export const recipeBook = new RecipeBook();
