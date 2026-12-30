import { createNoise2D, createNoise3D } from 'simplex-noise';
import { BLOCK_ID } from './registry';
import { BiomeId, DimensionId } from './types';

export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 96;
export const SEA_LEVEL = 28;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashCoord(x: number, z: number, seed: number): number {
  let h = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export class WorldGenerator {
  readonly seed: number;
  readonly dimension: DimensionId;
  private noiseElev: ReturnType<typeof createNoise2D>;
  private noiseDetail: ReturnType<typeof createNoise2D>;
  private noiseTemp: ReturnType<typeof createNoise2D>;
  private noiseMoist: ReturnType<typeof createNoise2D>;
  private noiseRiver: ReturnType<typeof createNoise2D>;
  private noiseCave: ReturnType<typeof createNoise3D>;

  constructor(seed: number, dimension: DimensionId = 'overworld') {
    this.seed = seed | 0;
    this.dimension = dimension;
    this.noiseElev = createNoise2D(mulberry32(this.seed + 1));
    this.noiseDetail = createNoise2D(mulberry32(this.seed + 2));
    this.noiseTemp = createNoise2D(mulberry32(this.seed + 3));
    this.noiseMoist = createNoise2D(mulberry32(this.seed + 4));
    this.noiseRiver = createNoise2D(mulberry32(this.seed + 5));
    this.noiseCave = createNoise3D(mulberry32(this.seed + 6));
  }

  getBiome(wx: number, wz: number): BiomeId {
    if (this.dimension === 'nether') return 'mesa';
    if (this.dimension === 'end') return 'mountains';
    const temp = this.noiseTemp(wx * 0.0045, wz * 0.0045);
    const moist = this.noiseMoist(wx * 0.0045, wz * 0.0045);
    const elev = this.noiseElev(wx * 0.006, wz * 0.006);

    if (elev < -0.35) return 'ocean';
    if (elev > 0.45) return 'mountains';
    if (temp > 0.35 && moist < 0.05) return 'desert';
    if (temp > 0.3 && moist < -0.28) return 'mesa';
    if (temp < -0.25) return 'taiga';
    if (moist > 0.2) return 'forest';
    return 'plains';
  }

  getSurfaceHeight(wx: number, wz: number): number {
    if (this.dimension === 'nether') {
      const n = this.noiseElev(wx * 0.025, wz * 0.025) * 14 + this.noiseDetail(wx * 0.06, wz * 0.06) * 5;
      return Math.max(12, Math.min(72, Math.round(34 + n)));
    }
    if (this.dimension === 'end') {
      const dist = Math.hypot(wx, wz);
      const island = Math.max(0, 1 - dist / 90);
      const n = this.noiseElev(wx * 0.03, wz * 0.03) * 8;
      return island > 0.15 ? Math.round(28 + island * 16 + n) : 0;
    }

    const cont = this.noiseElev(wx * 0.0065, wz * 0.0065);
    const hills = this.noiseDetail(wx * 0.022, wz * 0.022) * 9;
    const micro = this.noiseDetail(wx * 0.075, wz * 0.075) * 2.5;
    const riverNoise = Math.abs(this.noiseRiver(wx * 0.007, wz * 0.007));

    let h = SEA_LEVEL + 4 + cont * 18 + hills + micro;

    // Dramatic mountain ridges
    if (cont > 0.35) {
      const ridge = (cont - 0.35) * 44;
      h += ridge + Math.abs(this.noiseDetail(wx * 0.035, wz * 0.035)) * 12;
    }

    // Carved rivers leading to oceans
    if (riverNoise < 0.055 && h > SEA_LEVEL - 4) {
      const t = riverNoise / 0.055;
      h = Math.min(h, SEA_LEVEL - 5 + t * 9);
    }

    return Math.max(6, Math.min(CHUNK_HEIGHT - 14, Math.round(h)));
  }

  generateChunkData(cx: number, cz: number): Uint8Array {
    const data = new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
    const set = (lx: number, y: number, lz: number, id: number) => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= CHUNK_HEIGHT) return;
      data[lx + lz * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE] = id;
    };
    const get = (lx: number, y: number, lz: number) => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= CHUNK_HEIGHT) return 0;
      return data[lx + lz * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE];
    };

    const ox = cx * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;
    const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomes: BiomeId[] = new Array(CHUNK_SIZE * CHUNK_SIZE);

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = ox + lx;
        const wz = oz + lz;
        const idx = lx + lz * CHUNK_SIZE;
        const h = this.getSurfaceHeight(wx, wz);
        const biome = this.getBiome(wx, wz);
        heights[idx] = h;
        biomes[idx] = biome;

        if (this.dimension === 'nether') {
          set(lx, 0, lz, BLOCK_ID.BEDROCK);
          for (let y = 1; y <= h; y++) {
            set(lx, y, lz, y < 18 && h < 20 ? BLOCK_ID.LAVA : BLOCK_ID.NETHERRACK);
          }
          if (h < 18) {
            for (let y = h + 1; y <= 18; y++) set(lx, y, lz, BLOCK_ID.LAVA);
          }
          if (hashCoord(wx, wz, this.seed + 9) > 0.992) {
            set(lx, h + 1, lz, BLOCK_ID.GLOWSTONE);
          }
          continue;
        }

        if (this.dimension === 'end') {
          for (let y = 18; y <= h; y++) {
            set(lx, y, lz, y === h ? BLOCK_ID.SANDSTONE : BLOCK_ID.OBSIDIAN);
          }
          continue;
        }

        // Bedrock base
        set(lx, 0, lz, BLOCK_ID.BEDROCK);

        for (let y = 1; y <= h; y++) {
          let blockId: number = BLOCK_ID.STONE;

          // Underground granite veins & realistic ore depth bands
          const oreNoise = hashCoord(wx + y * 13, wz - y * 7, this.seed + y);
          if (y < h - 4) {
            if (y < 14 && oreNoise > 0.988) blockId = BLOCK_ID.DIAMOND_ORE;
            else if (y < 20 && oreNoise > 0.982) blockId = BLOCK_ID.REDSTONE_ORE;
            else if (y < 26 && biome === 'mountains' && oreNoise > 0.985) blockId = BLOCK_ID.EMERALD_ORE;
            else if (y < 28 && oreNoise > 0.984) blockId = BLOCK_ID.GOLD_ORE;
            else if (y < 48 && oreNoise > 0.97) blockId = BLOCK_ID.IRON_ORE;
            else if (y < 58 && oreNoise > 0.962) blockId = BLOCK_ID.COAL_ORE;
            else if (this.noiseCave(wx * 0.08, y * 0.08, wz * 0.08) > 0.58) blockId = BLOCK_ID.GRANITE;
          }

          // Top soil layers by biome & altitude
          if (y === h) {
            if (h <= SEA_LEVEL + 1) blockId = biome === 'mesa' ? BLOCK_ID.TERRACOTTA : BLOCK_ID.SAND;
            else if (biome === 'desert') blockId = BLOCK_ID.SAND;
            else if (biome === 'mesa') blockId = BLOCK_ID.TERRACOTTA;
            else if (biome === 'taiga' || h > 52) blockId = BLOCK_ID.SNOWY_GRASS;
            else if (biome === 'mountains' && h > 44) blockId = BLOCK_ID.STONE;
            else blockId = BLOCK_ID.GRASS;
          } else if (y > h - 4) {
            if (h <= SEA_LEVEL + 1) blockId = BLOCK_ID.SAND;
            else if (biome === 'desert') blockId = y === h - 1 ? BLOCK_ID.SAND : BLOCK_ID.SANDSTONE;
            else if (biome === 'mesa') blockId = BLOCK_ID.TERRACOTTA;
            else blockId = BLOCK_ID.DIRT;
          }

          // Carve winding 3D underground caves & ravines
          if (y > 3 && y < h - 1) {
            const c = this.noiseCave(wx * 0.055, y * 0.075, wz * 0.055);
            const ravine = Math.abs(this.noiseElev(wx * 0.032, wz * 0.032));
            if (c > 0.62 || (ravine < 0.015 && y < h - 3 && y > 8)) {
              blockId = y < 9 ? BLOCK_ID.LAVA : BLOCK_ID.AIR;
            }
          }

          set(lx, y, lz, blockId);
        }

        // Fill oceans and rivers with water
        if (h < SEA_LEVEL) {
          for (let y = h + 1; y <= SEA_LEVEL; y++) {
            set(lx, y, lz, biome === 'taiga' && y === SEA_LEVEL ? BLOCK_ID.ICE : BLOCK_ID.WATER);
          }
        }
      }
    }

    if (this.dimension !== 'overworld') return data;

    // Place flora, trees, cacti
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const wx = ox + lx;
        const wz = oz + lz;
        const h = heights[lx + lz * CHUNK_SIZE];
        const biome = biomes[lx + lz * CHUNK_SIZE];
        if (h <= SEA_LEVEL + 1) continue;
        const rnd = hashCoord(wx, wz, this.seed + 77);

        if ((biome === 'forest' && rnd > 0.945) || (biome === 'plains' && rnd > 0.986) || (biome === 'taiga' && rnd > 0.955)) {
          const trunkId = biome === 'taiga' ? BLOCK_ID.SPRUCE_LOG : rnd > 0.982 ? BLOCK_ID.BIRCH_LOG : BLOCK_ID.OAK_LOG;
          const leafId = biome === 'taiga' ? BLOCK_ID.SPRUCE_LEAVES : BLOCK_ID.OAK_LEAVES;
          const treeH = biome === 'taiga' ? 6 : 4 + Math.floor(rnd * 20) % 2;

          for (let ty = 1; ty <= treeH; ty++) set(lx, h + ty, lz, trunkId);

          if (biome === 'taiga') {
            for (let ly = h + 3; ly <= h + treeH + 1; ly++) {
              const rad = Math.max(0, Math.floor((h + treeH + 1 - ly) / 1.5));
              for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                  if (Math.abs(dx) + Math.abs(dz) <= rad + 1 && get(lx + dx, ly, lz + dz) === 0) {
                    set(lx + dx, ly, lz + dz, leafId);
                  }
                }
              }
            }
          } else {
            for (let ly = h + treeH - 1; ly <= h + treeH + 1; ly++) {
              const rad = ly === h + treeH + 1 ? 1 : 2;
              for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                  if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && ly === h + treeH) continue;
                  if (get(lx + dx, ly, lz + dz) === 0) {
                    set(lx + dx, ly, lz + dz, leafId);
                  }
                }
              }
            }
          }
        } else if (biome === 'desert' && rnd > 0.988) {
          const ch = 2 + (Math.floor(rnd * 100) % 2);
          for (let cy = 1; cy <= ch; cy++) set(lx, h + cy, lz, BLOCK_ID.CACTUS);
        } else if ((biome === 'plains' || biome === 'forest') && h > SEA_LEVEL + 1) {
          if (rnd > 0.88 && rnd < 0.91) set(lx, h + 1, lz, BLOCK_ID.TALL_GRASS);
          else if (rnd > 0.91 && rnd < 0.918) set(lx, h + 1, lz, BLOCK_ID.FLOWER_RED);
          else if (rnd > 0.918 && rnd < 0.926) set(lx, h + 1, lz, BLOCK_ID.FLOWER_YELLOW);
        }
      }
    }

    // Starter Valley Village House & Redstone Showcase at spawn chunk (0, 0)
    if (cx === 0 && cz === 0) {
      this.placeStarterHouse(set, heights);
    } else if (cx === 1 && cz === 0) {
      this.placeDesertOrStoneOutpost(set, heights);
    } else if (Math.abs(cx * 31 + cz * 17) % 19 === 0 && Math.abs(cx) + Math.abs(cz) >= 2) {
      this.placeRuinedTower(set, heights);
    }

    return data;
  }

  private placeStarterHouse(set: (x: number, y: number, z: number, id: number) => void, heights: Int16Array) {
    const bx = 5;
    const bz = 5;
    const by = Math.max(SEA_LEVEL + 2, heights[bx + 2 + (bz + 2) * CHUNK_SIZE]);

    // Level terrace foundation
    for (let x = bx - 2; x <= bx + 7; x++) {
      for (let z = bz - 2; z <= bz + 7; z++) {
        for (let y = by - 5; y < by; y++) set(x, y, z, BLOCK_ID.COBBLESTONE);
        set(x, by, z, BLOCK_ID.OAK_PLANKS);
        for (let y = by + 1; y <= by + 6; y++) set(x, y, z, BLOCK_ID.AIR);
      }
    }
    // Cottage walls
    for (let x = bx; x <= bx + 5; x++) {
      for (let z = bz; z <= bz + 5; z++) {
        const edge = x === bx || x === bx + 5 || z === bz || z === bz + 5;
        if (!edge) continue;
        const corner = (x === bx || x === bx + 5) && (z === bz || z === bz + 5);
        for (let y = by + 1; y <= by + 3; y++) {
          set(x, y, z, corner ? BLOCK_ID.OAK_LOG : BLOCK_ID.OAK_PLANKS);
        }
        // Roof overhang
        set(x, by + 4, z, BLOCK_ID.STONE_BRICKS);
      }
    }
    // Pitched roof center
    for (let x = bx + 1; x <= bx + 4; x++) {
      for (let z = bz + 1; z <= bz + 4; z++) {
        set(x, by + 5, z, BLOCK_ID.BRICKS);
      }
    }
    // Windows, Full 2-Block Door, Lantern, Interior crafting stations, bed & chest
    set(bx + 2, by + 1, bz + 5, BLOCK_ID.DOOR);
    set(bx + 2, by + 2, bz + 5, BLOCK_ID.DOOR_TOP);
    set(bx + 2, by + 1, bz + 6, BLOCK_ID.OAK_STAIRS);
    set(bx, by + 2, bz + 2, BLOCK_ID.GLASS);
    set(bx + 5, by + 2, bz + 2, BLOCK_ID.GLASS);
    set(bx + 2, by + 2, bz, BLOCK_ID.GLASS);
    set(bx + 3, by + 2, bz, BLOCK_ID.GLASS);

    set(bx + 1, by + 1, bz + 1, BLOCK_ID.CRAFTING_TABLE);
    set(bx + 2, by + 1, bz + 1, BLOCK_ID.FURNACE);
    set(bx + 3, by + 1, bz + 1, BLOCK_ID.CHEST);
    set(bx + 4, by + 1, bz + 1, BLOCK_ID.ENCHANTING_TABLE);
    set(bx + 1, by + 1, bz + 3, BLOCK_ID.BED);
    set(bx + 4, by + 1, bz + 4, BLOCK_ID.BOOKSHELF);
    set(bx + 3, by + 3, bz + 3, BLOCK_ID.LANTERN);

    // Porch fence, trapdoor planter accent, redstone lamp + lever demo
    set(bx, by + 1, bz + 6, BLOCK_ID.OAK_FENCE);
    set(bx + 1, by + 1, bz + 6, BLOCK_ID.OAK_FENCE);
    set(bx + 4, by + 1, bz + 6, BLOCK_ID.REDSTONE_LAMP);
    set(bx + 3, by + 1, bz + 6, BLOCK_ID.LEVER);
    set(bx + 1, by + 2, bz + 6, BLOCK_ID.TORCH);
    set(bx + 5, by + 1, bz + 6, BLOCK_ID.OAK_SIGN);
    set(bx + 5, by + 2, bz + 5, BLOCK_ID.OAK_TRAPDOOR);
  }

  private placeDesertOrStoneOutpost(set: (x: number, y: number, z: number, id: number) => void, heights: Int16Array) {
    const bx = 6;
    const bz = 6;
    const by = Math.max(SEA_LEVEL + 2, heights[bx + 2 + (bz + 2) * CHUNK_SIZE]);
    for (let x = bx; x <= bx + 4; x++) {
      for (let z = bz; z <= bz + 4; z++) {
        for (let y = by - 3; y <= by; y++) set(x, y, z, BLOCK_ID.MOSSY_COBBLE);
        if ((x === bx || x === bx + 4) && (z === bz || z === bz + 4)) {
          for (let y = by + 1; y <= by + 4; y++) set(x, y, z, BLOCK_ID.STONE_BRICKS);
          set(x, by + 5, z, BLOCK_ID.LANTERN);
        }
      }
    }
    set(bx + 2, by + 1, bz + 2, BLOCK_ID.ANVIL);
    set(bx + 1, by + 1, bz + 2, BLOCK_ID.BLAST_FURNACE);
    set(bx + 3, by + 1, bz + 2, BLOCK_ID.SMITHING_TABLE);
  }

  private placeRuinedTower(set: (x: number, y: number, z: number, id: number) => void, heights: Int16Array) {
    const bx = 5;
    const bz = 5;
    const by = Math.max(SEA_LEVEL + 1, heights[bx + 2 + (bz + 2) * CHUNK_SIZE]);
    for (let y = 0; y <= 9; y++) {
      for (let x = bx; x <= bx + 4; x++) {
        for (let z = bz; z <= bz + 4; z++) {
          const edge = x === bx || x === bx + 4 || z === bz || z === bz + 4;
          if (!edge) continue;
          if (y > 6 && (x + z + y) % 3 === 0) continue; // ruined battlements
          set(x, by + y, z, (x + y) % 3 === 0 ? BLOCK_ID.MOSSY_COBBLE : BLOCK_ID.STONE_BRICKS);
        }
      }
    }
    set(bx + 2, by + 1, bz + 2, BLOCK_ID.CHEST);
    set(bx + 2, by + 5, bz + 2, BLOCK_ID.GLOWSTONE);
  }
}
