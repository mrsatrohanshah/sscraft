import * as THREE from 'three';
import { TILE_INDEX } from './registry';

const GRID = 16; // 16x16 tiles in atlas

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export interface PBRAtlasSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  metalness: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  tileSize: number;
  gridSize: number;
  patchTileFromDataUrl: (tileIndex: number, dataUrl: string) => Promise<void>;
  dispose: () => void;
}

export function getTileUV(tileIndex: number): [number, number, number, number] {
  const col = tileIndex % GRID;
  const row = Math.floor(tileIndex / GRID);
  const eps = 0.0012; // prevents texture bleed at mip edges
  const u0 = col / GRID + eps;
  const u1 = (col + 1) / GRID - eps;
  // Canvas Y=0 is top; Three.js V=1 is top
  const v1 = 1 - row / GRID - eps;
  const v0 = 1 - (row + 1) / GRID + eps;
  return [u0, v0, u1, v1];
}

export function generatePBRAtlas(tileSize: 16 | 32 | 64 = 32, maxAnisotropy = 8): PBRAtlasSet {
  const size = tileSize * GRID;
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  };

  const albedoC = makeCanvas();
  const heightC = makeCanvas();
  const normalC = makeCanvas();
  const roughC = makeCanvas();
  const metalC = makeCanvas();
  const emitC = makeCanvas();

  const aCtx = albedoC.getContext('2d')!;
  const hCtx = heightC.getContext('2d')!;
  const nCtx = normalC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const mCtx = metalC.getContext('2d')!;
  const eCtx = emitC.getContext('2d')!;

  // Base defaults
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const aImg = aCtx.getImageData(0, 0, size, size);
  const hImg = hCtx.getImageData(0, 0, size, size);
  const rImg = rCtx.getImageData(0, 0, size, size);
  const mImg = mCtx.getImageData(0, 0, size, size);
  const eImg = eCtx.getImageData(0, 0, size, size);

  const setPx = (
    tile: number,
    px: number,
    py: number,
    r: number,
    g: number,
    b: number,
    a = 255,
    h = 128,
    rough = 215,
    metal = 0,
    er = 0,
    eg = 0,
    eb = 0,
  ) => {
    const ox = (tile % GRID) * tileSize;
    const oy = Math.floor(tile / GRID) * tileSize;
    const idx = ((oy + py) * size + (ox + px)) * 4;
    aImg.data[idx] = clampByte(r);
    aImg.data[idx + 1] = clampByte(g);
    aImg.data[idx + 2] = clampByte(b);
    aImg.data[idx + 3] = clampByte(a);

    const hb = clampByte(h);
    hImg.data[idx] = hb;
    hImg.data[idx + 1] = hb;
    hImg.data[idx + 2] = hb;
    hImg.data[idx + 3] = 255;

    const rb = clampByte(rough);
    rImg.data[idx] = rb;
    rImg.data[idx + 1] = rb;
    rImg.data[idx + 2] = rb;
    rImg.data[idx + 3] = 255;

    const mb = clampByte(metal);
    mImg.data[idx] = mb;
    mImg.data[idx + 1] = mb;
    mImg.data[idx + 2] = mb;
    mImg.data[idx + 3] = 255;

    eImg.data[idx] = clampByte(er);
    eImg.data[idx + 1] = clampByte(eg);
    eImg.data[idx + 2] = clampByte(eb);
    eImg.data[idx + 3] = 255;
  };

  const paintNoise = (
    tile: number,
    baseHex: string,
    variance: number,
    roughBase: number,
    metalBase = 0,
    seed = tile,
    microGrid = 1,
  ) => {
    const [br, bg, bb] = hexToRgb(baseHex);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const n1 = hash2(Math.floor(x / microGrid), Math.floor(y / microGrid), seed);
        const n2 = hash2(x, y, seed + 17) * 0.4;
        const f = n1 * 0.7 + n2 - 0.5;
        const edge = x === 0 || y === 0 || x === tileSize - 1 || y === tileSize - 1 ? -8 : 0;
        setPx(
          tile,
          x,
          y,
          br + f * variance + edge * 0.4,
          bg + f * variance + edge * 0.4,
          bb + f * variance + edge * 0.4,
          255,
          128 + f * 90 + edge * 2,
          roughBase - f * 35,
          metalBase,
        );
      }
    }
  };

  // --- Organic terrain ---
  paintNoise(TILE_INDEX.GRASS_TOP, '#5ca043', 42, 232, 0, 11);
  // Add grass blade tufts on top
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const n = hash2(x, y, 91);
      if (n > 0.72) {
        setPx(TILE_INDEX.GRASS_TOP, x, y, 76, 138, 52, 255, 175, 224);
      } else if (n < 0.14) {
        setPx(TILE_INDEX.GRASS_TOP, x, y, 112, 174, 72, 255, 195, 210);
      }
    }
  }

  paintNoise(TILE_INDEX.DIRT, '#785537', 40, 242, 0, 22);
  // Small pebbles in dirt
  for (let i = 0; i < Math.floor((tileSize * tileSize) / 28); i++) {
    const px = Math.floor(hash2(i, 1, 23) * tileSize);
    const py = Math.floor(hash2(i, 2, 24) * tileSize);
    setPx(TILE_INDEX.DIRT, px, py, 102, 92, 82, 255, 170, 220);
  }

  // Grass side (rich overhanging turf edge)
  paintNoise(TILE_INDEX.GRASS_SIDE, '#785537', 38, 242, 0, 25);
  for (let x = 0; x < tileSize; x++) {
    const drop = Math.floor(tileSize * 0.22 + hash2(x, 0, 31) * tileSize * 0.18);
    for (let y = 0; y < drop; y++) {
      const f = hash2(x, y, 33) - 0.5;
      const isTip = y === drop - 1;
      setPx(
        TILE_INDEX.GRASS_SIDE,
        x,
        y,
        (isTip ? 74 : 96) + f * 30,
        (isTip ? 128 : 162) + f * 34,
        (isTip ? 50 : 68) + f * 20,
        255,
        180 - y * 4,
        228,
      );
    }
  }

  // Snow & snowy grass
  paintNoise(TILE_INDEX.SNOW, '#eaf2f7', 22, 190, 0, 41);
  for (let i = 0; i < tileSize; i++) {
    const px = Math.floor(hash2(i, 3, 42) * tileSize);
    const py = Math.floor(hash2(i, 4, 43) * tileSize);
    setPx(TILE_INDEX.SNOW, px, py, 255, 255, 255, 255, 200, 90, 10);
  }
  paintNoise(TILE_INDEX.SNOW_GRASS_SIDE, '#785537', 34, 240, 0, 44);
  for (let x = 0; x < tileSize; x++) {
    const drop = Math.floor(tileSize * 0.28 + hash2(x, 0, 45) * tileSize * 0.16);
    for (let y = 0; y < drop; y++) {
      const f = hash2(x, y, 46) - 0.5;
      setPx(TILE_INDEX.SNOW_GRASS_SIDE, x, y, 232 + f * 18, 242 + f * 14, 248 + f * 10, 255, 192, 185);
    }
  }

  // Stone with subtle stratified bands
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const band = Math.sin((y / tileSize) * Math.PI * 3 + hash2(x, y, 50) * 0.5) * 10;
      const n = (hash2(x, y, 51) - 0.5) * 32;
      const n2 = (hash2(Math.floor(x / 2), Math.floor(y / 2), 52) - 0.5) * 18;
      const base = 128 + band + n + n2;
      setPx(TILE_INDEX.STONE, x, y, base, base + 3, base + 6, 255, 128 + band * 2 + n * 2, 220 - n);
    }
  }

  // Granite
  paintNoise(TILE_INDEX.GRANITE, '#9b705d', 44, 212, 8, 55);
  // Netherrack
  paintNoise(TILE_INDEX.NETHERRACK, '#6c2b29', 48, 242, 0, 56);

  // Cobblestone & Mossy Cobble (mortar grid)
  const paintCobble = (tile: number, mossy: boolean) => {
    const rows = 4;
    const rowH = tileSize / rows;
    for (let y = 0; y < tileSize; y++) {
      const rIdx = Math.floor(y / rowH);
      const offset = rIdx % 2 === 0 ? 0 : Math.floor(tileSize / 6);
      const yMod = y % rowH;
      for (let x = 0; x < tileSize; x++) {
        const colW = tileSize / 3;
        const xOff = (x + offset) % tileSize;
        const cIdx = Math.floor(xOff / colW);
        const xMod = xOff % colW;
        const mortar = yMod < 1 || xMod < 1;
        const shade = (hash2(cIdx, rIdx, 60) - 0.5) * 36 + (hash2(x, y, 61) - 0.5) * 18;
        if (mortar) {
          if (mossy && hash2(x, y, 62) > 0.35) {
            setPx(tile, x, y, 64, 98, 52, 255, 58, 238);
          } else {
            setPx(tile, x, y, 68, 72, 76, 255, 42, 245);
          }
        } else {
          const isMoss = mossy && hash2(cIdx + x * 0.2, rIdx + y * 0.2, 63) > 0.68;
          if (isMoss) {
            setPx(tile, x, y, 82 + shade * 0.5, 118 + shade * 0.5, 68 + shade * 0.5, 255, 160, 232);
          } else {
            setPx(tile, x, y, 120 + shade, 124 + shade, 128 + shade, 255, 168 + shade, 205);
          }
        }
      }
    }
  };
  paintCobble(TILE_INDEX.COBBLESTONE, false);
  paintCobble(TILE_INDEX.MOSSY_COBBLE, true);

  // Sand & Gravel
  paintNoise(TILE_INDEX.SAND, '#dbc68c', 26, 238, 0, 70);
  paintNoise(TILE_INDEX.GRAVEL, '#827e7b', 52, 235, 6, 71);
  paintNoise(TILE_INDEX.SANDSTONE_TOP, '#d8c084', 22, 224, 0, 72);
  paintNoise(TILE_INDEX.TERRACOTTA, '#b56343', 28, 214, 0, 73);
  for (let y = 0; y < tileSize; y++) {
    const band = Math.sin((y / tileSize) * Math.PI * 5) * 16;
    for (let x = 0; x < tileSize; x++) {
      const n = (hash2(x, y, 74) - 0.5) * 20;
      setPx(TILE_INDEX.SANDSTONE_SIDE, x, y, 212 + band + n, 186 + band + n, 126 + band * 0.8 + n, 255, 128 + band * 2.5, 226);
    }
  }

  // Wood Logs & Planks
  const paintLogSide = (tile: number, baseHex: string, darkHex: string, seed: number) => {
    const [br, bg, bb] = hexToRgb(baseHex);
    const [dr, dg, db] = hexToRgb(darkHex);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const ridge = Math.sin((x / tileSize) * Math.PI * 10 + hash2(x, Math.floor(y / 3), seed) * 1.4);
        const t = (ridge + 1) * 0.5;
        const n = (hash2(x, y, seed + 5) - 0.5) * 16;
        setPx(
          tile,
          x,
          y,
          dr + (br - dr) * t + n,
          dg + (bg - dg) * t + n,
          db + (bb - db) * t + n,
          255,
          90 + t * 120,
          230,
        );
      }
    }
  };
  paintLogSide(TILE_INDEX.OAK_LOG_SIDE, '#7a5939', '#49331e', 80);
  paintLogSide(TILE_INDEX.SPRUCE_LOG_SIDE, '#523a25', '#2e1f12', 81);
  paintLogSide(TILE_INDEX.BIRCH_LOG_SIDE, '#ebe8df', '#c4c0b6', 82);
  // Birch dark knots
  for (let i = 0; i < 6; i++) {
    const y0 = Math.floor(hash2(i, 1, 83) * (tileSize - 2));
    const x0 = Math.floor(hash2(i, 2, 84) * (tileSize - 5));
    for (let dx = 0; dx < 4 + (i % 3); dx++) {
      setPx(TILE_INDEX.BIRCH_LOG_SIDE, x0 + dx, y0, 46, 42, 38, 255, 70, 240);
      if (dx % 2 === 0 && y0 + 1 < tileSize) setPx(TILE_INDEX.BIRCH_LOG_SIDE, x0 + dx, y0 + 1, 66, 60, 56, 255, 85, 240);
    }
  }

  // Log Top (concentric growth rings)
  const cx = tileSize * 0.5;
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const dist = Math.hypot(x - cx + 0.5, y - cx + 0.5);
      const isBark = dist > tileSize * 0.44;
      const ring = Math.sin(dist * 1.45) * 14;
      if (isBark) {
        setPx(TILE_INDEX.OAK_LOG_TOP, x, y, 88, 62, 38, 255, 160, 238);
      } else {
        setPx(TILE_INDEX.OAK_LOG_TOP, x, y, 164 + ring, 128 + ring * 0.8, 82 + ring * 0.5, 255, 128 + ring * 2, 210);
      }
    }
  }

  const paintPlanks = (tile: number, baseHex: string, seamHex: string, seed: number) => {
    const [br, bg, bb] = hexToRgb(baseHex);
    const [sr, sg, sb] = hexToRgb(seamHex);
    const plankH = tileSize / 4;
    for (let y = 0; y < tileSize; y++) {
      const pIdx = Math.floor(y / plankH);
      const isSeam = y % plankH === 0;
      const pVar = (hash2(pIdx, 0, seed) - 0.5) * 20;
      for (let x = 0; x < tileSize; x++) {
        const isEnd = (x + pIdx * 9) % tileSize === 0;
        const grain = Math.sin(y * 1.9 + hash2(Math.floor(x / 3), y, seed + 1) * 1.2) * 9;
        if (isSeam || isEnd) {
          setPx(tile, x, y, sr, sg, sb, 255, 62, 240);
        } else {
          setPx(tile, x, y, br + pVar + grain, bg + pVar + grain, bb + pVar + grain, 255, 145 + grain * 2, 200);
        }
      }
    }
  };
  paintPlanks(TILE_INDEX.OAK_PLANKS, '#b0864f', '#6b4d29', 90);
  paintPlanks(TILE_INDEX.BIRCH_PLANKS, '#d8c592', '#9e8b5f', 91);

  // Leaves (alpha-cutout realistic foliage)
  const paintLeaves = (tile: number, c1: string, c2: string, seed: number) => {
    const [r1, g1, b1] = hexToRgb(c1);
    const [r2, g2, b2] = hexToRgb(c2);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const n = hash2(x, y, seed);
        if (n < 0.14) {
          setPx(tile, x, y, r1, g1, b1, 0, 100, 230); // transparent sky peek
        } else {
          const t = (n - 0.14) / 0.86;
          setPx(tile, x, y, r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t, 255, 110 + t * 120, 224);
        }
      }
    }
  };
  paintLeaves(TILE_INDEX.OAK_LEAVES, '#2f5e28', '#5e9e42', 100);
  paintLeaves(TILE_INDEX.SPRUCE_LEAVES, '#1c3e2a', '#356a47', 101);

  // Water & Ice & Glass
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const wave = Math.sin((x / tileSize) * Math.PI * 4 + (y / tileSize) * Math.PI * 2) * 14;
      setPx(TILE_INDEX.WATER, x, y, 42 + wave * 0.5, 142 + wave, 198 + wave * 0.8, 195, 128 + wave * 2, 24, 15);
      const iceN = (hash2(x, y, 105) - 0.5) * 18;
      const crack = Math.abs(x - y) < 1 || (x + y === tileSize - 1) ? 28 : 0;
      setPx(TILE_INDEX.ICE, x, y, 158 + iceN + crack, 214 + iceN + crack, 244 + iceN, 200, 140 + crack, 34, 22);
      const border = x === 0 || y === 0 || x === tileSize - 1 || y === tileSize - 1;
      const glint = x + y === 4 || x + y === 5;
      if (border) {
        setPx(TILE_INDEX.GLASS, x, y, 212, 232, 240, 215, 190, 22, 30);
      } else if (glint) {
        setPx(TILE_INDEX.GLASS, x, y, 240, 250, 255, 130, 130, 12, 20);
      } else {
        setPx(TILE_INDEX.GLASS, x, y, 180, 220, 238, 42, 128, 12, 20);
      }
    }
  }

  // Bricks & Stone Bricks & Concrete
  const paintBricks = (tile: number, bHex: string, mHex: string, seed: number) => {
    const [br, bg, bb] = hexToRgb(bHex);
    const [mr, mg, mb] = hexToRgb(mHex);
    const rh = tileSize / 4;
    const cw = tileSize / 2;
    for (let y = 0; y < tileSize; y++) {
      const row = Math.floor(y / rh);
      const off = row % 2 === 0 ? 0 : Math.floor(cw / 2);
      for (let x = 0; x < tileSize; x++) {
        const mortar = y % rh === 0 || (x + off) % cw === 0;
        const v = (hash2(row, Math.floor((x + off) / cw), seed) - 0.5) * 26 + (hash2(x, y, seed + 2) - 0.5) * 14;
        if (mortar) setPx(tile, x, y, mr, mg, mb, 255, 58, 245);
        else setPx(tile, x, y, br + v, bg + v, bb + v, 255, 178, 212);
      }
    }
  };
  paintBricks(TILE_INDEX.BRICKS, '#a24a3e', '#c9c2b8', 110);
  paintBricks(TILE_INDEX.STONE_BRICKS, '#82868a', '#575b5f', 111);
  paintNoise(TILE_INDEX.CONCRETE_WHITE, '#dde2e6', 12, 182, 5, 112);
  paintNoise(TILE_INDEX.CONCRETE_DARK, '#343c44', 14, 170, 12, 113);

  // Ores (stone base + gleaming mineral veins)
  const paintOre = (tile: number, veinHex: string, metal: number, rough: number, emitHex?: string, seed = 120) => {
    const [vr, vg, vb] = hexToRgb(veinHex);
    const [er, eg, eb] = emitHex ? hexToRgb(emitHex) : [0, 0, 0];
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const base = 122 + (hash2(x, y, seed) - 0.5) * 32;
        const cx2 = hash2(Math.floor(x / 2), Math.floor(y / 2), seed + 9);
        const edgeDist = Math.min(x, y, tileSize - 1 - x, tileSize - 1 - y);
        const isVein = cx2 > 0.78 && edgeDist >= 1;
        if (isVein) {
          const sp = 0.85 + hash2(x, y, seed + 12) * 0.35;
          setPx(tile, x, y, vr * sp, vg * sp, vb * sp, 255, 205, rough, metal, er * 0.55, eg * 0.55, eb * 0.55);
        } else {
          setPx(tile, x, y, base, base + 2, base + 5, 255, 120, 224, 10);
        }
      }
    }
  };
  paintOre(TILE_INDEX.COAL_ORE, '#25282c', 20, 185, undefined, 120);
  paintOre(TILE_INDEX.IRON_ORE, '#d4b494', 140, 130, undefined, 121);
  paintOre(TILE_INDEX.GOLD_ORE, '#f5c742', 220, 72, undefined, 122);
  paintOre(TILE_INDEX.DIAMOND_ORE, '#5ae8f2', 120, 50, '#28b8c4', 123);
  paintOre(TILE_INDEX.REDSTONE_ORE, '#df2929', 90, 95, '#ff2a2a', 124);
  paintOre(TILE_INDEX.EMERALD_ORE, '#2ee07e', 110, 62, '#189e52', 125);

  // Polished Metal & Gem Blocks (high metalness + bevel frame)
  const paintMetalBlock = (tile: number, hex: string, rough: number, metal: number, emit?: string) => {
    const [r, g, b] = hexToRgb(hex);
    const [er, eg, eb] = emit ? hexToRgb(emit) : [0, 0, 0];
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const edge = Math.min(x, y, tileSize - 1 - x, tileSize - 1 - y);
        const bevel = edge === 0 ? -36 : edge === 1 ? 26 : 0;
        const brush = Math.sin(x * 0.6 + y * 0.2) * 8 + (hash2(x, y, tile) - 0.5) * 10;
        setPx(tile, x, y, r + bevel + brush, g + bevel + brush, b + bevel + brush, 255, edge === 0 ? 75 : edge === 1 ? 185 : 145, rough, metal, er * 0.25, eg * 0.25, eb * 0.25);
      }
    }
  };
  paintMetalBlock(TILE_INDEX.IRON_BLOCK, '#d2d8de', 68, 228);
  paintMetalBlock(TILE_INDEX.GOLD_BLOCK, '#f2be3d', 46, 245);
  paintMetalBlock(TILE_INDEX.DIAMOND_BLOCK, '#61ebf0', 28, 130, '#36b5c4');
  paintMetalBlock(TILE_INDEX.COPPER_BLOCK, '#c9744f', 82, 218);

  // Glowstone (emissive golden crystal clusters)
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const n = hash2(Math.floor(x / 2), Math.floor(y / 2), 130);
      const bright = n > 0.35;
      if (bright) setPx(TILE_INDEX.GLOWSTONE, x, y, 255, 226, 132, 255, 195, 110, 0, 255, 196, 84);
      else setPx(TILE_INDEX.GLOWSTONE, x, y, 168, 118, 48, 255, 92, 180, 0, 120, 72, 20);
    }
  }

  // Lava (incandescent magma channels)
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const f = Math.sin(x * 0.35) * Math.cos(y * 0.35) + (hash2(x, y, 135) - 0.5) * 0.6;
      if (f > 0.1) setPx(TILE_INDEX.LAVA, x, y, 255, 168, 38, 255, 160, 80, 0, 255, 130, 18);
      else setPx(TILE_INDEX.LAVA, x, y, 204, 56, 18, 255, 100, 130, 0, 190, 42, 8);
    }
  }

  // Bedrock & Obsidian
  paintNoise(TILE_INDEX.BEDROCK, '#2f3136', 65, 248, 25, 140, 2);
  paintNoise(TILE_INDEX.OBSIDIAN, '#1d1629', 26, 70, 45, 141);

  // Crafting Table
  paintPlanks(TILE_INDEX.CRAFTING_SIDE, '#9c7040', '#5a3d20', 142);
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const gLine = x % Math.floor(tileSize / 3) === 0 || y % Math.floor(tileSize / 3) === 0;
      const border = x === 0 || y === 0 || x === tileSize - 1 || y === tileSize - 1;
      if (border) setPx(TILE_INDEX.CRAFTING_TOP, x, y, 92, 60, 32, 255, 150, 210);
      else if (gLine) setPx(TILE_INDEX.CRAFTING_TOP, x, y, 68, 46, 26, 255, 70, 230);
      else setPx(TILE_INDEX.CRAFTING_TOP, x, y, 178, 130, 74, 255, 140, 198);
    }
  }

  // Furnace / Smoker / Blast Furnace
  paintNoise(TILE_INDEX.FURNACE_SIDE, '#707478', 32, 224, 25, 145);
  const paintOvenFront = (tile: number, baseHex: string, fireHex: string) => {
    paintNoise(tile, baseHex, 28, 210, 40, tile);
    for (let y = Math.floor(tileSize * 0.56); y < Math.floor(tileSize * 0.86); y++) {
      for (let x = Math.floor(tileSize * 0.22); x < Math.floor(tileSize * 0.78); x++) {
        const inner = y > Math.floor(tileSize * 0.62) && x > Math.floor(tileSize * 0.28) && x < Math.floor(tileSize * 0.72);
        if (inner) {
          const [fr, fg, fb] = hexToRgb(fireHex);
          setPx(tile, x, y, fr, fg, fb, 255, 40, 140, 0, fr, fg * 0.8, fb * 0.4);
        } else {
          setPx(tile, x, y, 32, 34, 38, 255, 65, 180, 60);
        }
      }
    }
  };
  paintOvenFront(TILE_INDEX.FURNACE_FRONT, '#707478', '#ff8c24');
  paintOvenFront(TILE_INDEX.SMOKER_FRONT, '#5e5042', '#ff741a');
  paintOvenFront(TILE_INDEX.BLAST_FURNACE_FRONT, '#565c63', '#ffb838');

  // Chest
  paintPlanks(TILE_INDEX.CHEST_SIDE, '#a27034', '#4e3315', 148);
  paintPlanks(TILE_INDEX.CHEST_FRONT, '#a27034', '#4e3315', 149);
  for (let y = Math.floor(tileSize * 0.35); y < Math.floor(tileSize * 0.56); y++) {
    for (let x = Math.floor(tileSize * 0.42); x < Math.floor(tileSize * 0.58); x++) {
      setPx(TILE_INDEX.CHEST_FRONT, x, y, 218, 224, 232, 255, 220, 60, 230);
    }
  }

  // TNT
  paintNoise(TILE_INDEX.TNT_TOP, '#c93c2e', 24, 210, 0, 150);
  for (let y = 0; y < tileSize; y++) {
    const isBand = y > tileSize * 0.33 && y < tileSize * 0.67;
    for (let x = 0; x < tileSize; x++) {
      if (isBand) {
        const stripe = Math.abs(Math.sin(x * 0.9)) > 0.72 && y > tileSize * 0.42 && y < tileSize * 0.58;
        if (stripe) setPx(TILE_INDEX.TNT_SIDE, x, y, 26, 26, 28, 255, 160, 190);
        else setPx(TILE_INDEX.TNT_SIDE, x, y, 236, 232, 224, 255, 155, 200);
      } else {
        const col = Math.floor(x / (tileSize / 4)) % 2 === 0 ? 196 : 168;
        setPx(TILE_INDEX.TNT_SIDE, x, y, col, 48, 38, 255, 130 + (col - 168), 220);
      }
    }
  }

  // Bookshelf
  paintPlanks(TILE_INDEX.BOOKSHELF, '#9b7240', '#543818', 152);
  const bookColors = ['#a83232', '#2e5d9e', '#328a52', '#c48f2d', '#6e3a8c', '#c95c2d'];
  for (let shelf = 0; shelf < 2; shelf++) {
    const y0 = Math.floor(tileSize * (shelf === 0 ? 0.12 : 0.58));
    const y1 = Math.floor(tileSize * (shelf === 0 ? 0.42 : 0.88));
    for (let x = 1; x < tileSize - 1; x++) {
      const bCol = bookColors[(Math.floor(x / Math.max(2, Math.floor(tileSize / 8))) + shelf * 3) % bookColors.length];
      const [br, bg, bb] = hexToRgb(bCol);
      for (let y = y0; y < y1; y++) {
        setPx(TILE_INDEX.BOOKSHELF, x, y, br, bg, bb, 255, 175, 210);
      }
    }
  }

  // Cactus
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const rib = Math.sin((x / tileSize) * Math.PI * 6) * 18;
      const spine = x % Math.max(3, Math.floor(tileSize / 4)) === 1 && y % Math.max(3, Math.floor(tileSize / 4)) === 1;
      if (spine) setPx(TILE_INDEX.CACTUS_SIDE, x, y, 226, 224, 200, 255, 220, 190);
      else setPx(TILE_INDEX.CACTUS_SIDE, x, y, 72 + rib * 0.6, 130 + rib, 58 + rib * 0.4, 255, 128 + rib * 2, 225);
      setPx(TILE_INDEX.CACTUS_TOP, x, y, 80 + rib * 0.4, 140 + rib * 0.6, 62, 255, 130, 225);
    }
  }

  // Redstone Components
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const border = x <= 1 || y <= 1 || x >= tileSize - 2 || y >= tileSize - 2;
      const diag = Math.abs(x - y) <= 1 || Math.abs(x + y - (tileSize - 1)) <= 1;
      if (border || diag) {
        setPx(TILE_INDEX.REDSTONE_LAMP_OFF, x, y, 64, 42, 26, 255, 165, 190, 40);
        setPx(TILE_INDEX.REDSTONE_LAMP_ON, x, y, 112, 68, 30, 255, 165, 150, 30, 120, 72, 20);
      } else {
        setPx(TILE_INDEX.REDSTONE_LAMP_OFF, x, y, 128, 86, 44, 255, 130, 95, 20);
        setPx(TILE_INDEX.REDSTONE_LAMP_ON, x, y, 255, 224, 132, 255, 140, 75, 0, 255, 208, 92);
      }
      // Redstone dust cross
      const c = tileSize / 2;
      const inCross = Math.abs(x - c + 0.5) < tileSize * 0.14 || Math.abs(y - c + 0.5) < tileSize * 0.14;
      setPx(TILE_INDEX.REDSTONE_DUST, x, y, 224, 28, 28, inCross ? 255 : 0, 150, 120, 40, 240, 24, 24);
    }
  }

  // Piston / Sticky / Repeater / Observer / Hopper / Lantern / Door / Anvil / Enchanting / Smithing / Stonecutter / Brewing
  paintPlanks(TILE_INDEX.PISTON_TOP, '#bc955e', '#7a5a2e', 160);
  paintNoise(TILE_INDEX.PISTON_SIDE, '#7c8085', 24, 180, 75, 161);
  for (let x = 0; x < tileSize; x++) {
    for (let y = 0; y < Math.floor(tileSize * 0.25); y++) {
      setPx(TILE_INDEX.PISTON_SIDE, x, y, 178, 136, 82, 255, 170, 200);
    }
  }
  paintPlanks(TILE_INDEX.STICKY_PISTON_TOP, '#78b85a', '#4f8538', 162);
  paintNoise(TILE_INDEX.REPEATER_TOP, '#9c9690', 22, 188, 25, 163);
  paintNoise(TILE_INDEX.OBSERVER_SIDE, '#5e6268', 24, 200, 30, 164);
  paintNoise(TILE_INDEX.OBSERVER_FRONT, '#585c62', 22, 200, 35, 165);
  paintMetalBlock(TILE_INDEX.HOPPER_TOP, '#464b52', 110, 205);
  paintMetalBlock(TILE_INDEX.ANVIL, '#3a3e44', 96, 225);
  paintMetalBlock(TILE_INDEX.ENCHANTING_TOP, '#8c2e38', 90, 40, '#6248ff');
  paintMetalBlock(TILE_INDEX.ENCHANTING_SIDE, '#2a1f36', 80, 50, '#4432a8');
  paintMetalBlock(TILE_INDEX.SMITHING_TOP, '#3b424c', 120, 185);
  paintNoise(TILE_INDEX.STONECUTTER_TOP, '#8c8882', 26, 170, 60, 166);
  paintMetalBlock(TILE_INDEX.BREWING_STAND, '#c89b44', 85, 200, '#e68c2e');
  paintPlanks(TILE_INDEX.DOOR_WOOD, '#92663a', '#4d3218', 167);
  // Lantern glowing amber core
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const core = x > tileSize * 0.25 && x < tileSize * 0.75 && y > tileSize * 0.25 && y < tileSize * 0.75;
      if (core) setPx(TILE_INDEX.LANTERN, x, y, 255, 206, 98, 255, 160, 70, 0, 255, 184, 62);
      else setPx(TILE_INDEX.LANTERN, x, y, 48, 56, 66, 255, 210, 100, 220);
    }
  }
  // Torch
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const isFlame = y < tileSize * 0.35 && Math.abs(x - tileSize / 2) < tileSize * 0.16;
      const isStick = y >= tileSize * 0.35 && Math.abs(x - tileSize / 2) < tileSize * 0.11;
      if (isFlame) setPx(TILE_INDEX.TORCH, x, y, 255, 212, 82, 255, 180, 60, 0, 255, 186, 48);
      else if (isStick) setPx(TILE_INDEX.TORCH, x, y, 138, 96, 52, 255, 140, 210);
      else setPx(TILE_INDEX.TORCH, x, y, 0, 0, 0, 0, 128, 200);
    }
  }
  paintNoise(TILE_INDEX.LEVER, '#8b7a68', 22, 195, 20, 170);

  // Cross plants (flowers & tall grass)
  const paintPlant = (tile: number, petalHex: string, stemHex: string, isGrass = false) => {
    const [pr, pg, pb] = hexToRgb(petalHex);
    const [sr, sg, sb] = hexToRgb(stemHex);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const cx2 = Math.abs(x - tileSize * 0.5 + 0.5);
        if (isGrass) {
          const blade = (x % Math.max(2, Math.floor(tileSize / 6)) === 0) && y > tileSize * (0.2 + hash2(x, 0, 175) * 0.3);
          setPx(tile, x, y, sr, sg + (tileSize - y) * 1.4, sb, blade ? 255 : 0, 150, 218);
        } else {
          const head = Math.hypot(x - tileSize * 0.5 + 0.5, y - tileSize * 0.32) < tileSize * 0.2;
          const stem = cx2 < tileSize * 0.08 && y >= tileSize * 0.42;
          if (head) setPx(tile, x, y, pr, pg, pb, 255, 180, 195);
          else if (stem) setPx(tile, x, y, sr, sg, sb, 255, 145, 220);
          else setPx(tile, x, y, 0, 0, 0, 0, 128, 200);
        }
      }
    }
  };
  paintPlant(TILE_INDEX.FLOWER_RED, '#e03131', '#3b7a35', false);
  paintPlant(TILE_INDEX.FLOWER_YELLOW, '#facc15', '#428238', false);
  paintPlant(TILE_INDEX.TALL_GRASS, '#5ea148', '#468236', true);

  // Fill custom placeholder tiles with subtle neutral tones (patched dynamically on pack import)
  for (let t = TILE_INDEX.CUSTOM_BASE; t < 256; t++) {
    paintNoise(t, '#5a9486', 28, 190, 25, t);
  }

  aCtx.putImageData(aImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);

  // Compute genuine tangent-space Normal Map from Height Field using Sobel operator
  const nImg = nCtx.createImageData(size, size);
  const sampleH = (x: number, y: number) => {
    const cx3 = (x + size) % size;
    const cy3 = (y + size) % size;
    return hImg.data[(cy3 * size + cx3) * 4] / 255;
  };
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.max(1, maxAnisotropy);
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = configureTex(albedoC, true);
  const normal = configureTex(normalC, false);
  const roughness = configureTex(roughC, false);
  const metalness = configureTex(metalC, false);
  const emissive = configureTex(emitC, true);

  // Live patching from imported Minecraft Resource Packs (.mcpack / .zip)
  const patchTileFromDataUrl = (tileIndex: number, dataUrl: string): Promise<void> => {
    return new Promise((resolve) => {
      if (!dataUrl.startsWith('data:image/')) {
        resolve();
        return;
      }
      const img = new Image();
      img.onload = () => {
        const ox = (tileIndex % GRID) * tileSize;
        const oy = Math.floor(tileIndex / GRID) * tileSize;
        aCtx.imageSmoothingEnabled = false;
        aCtx.clearRect(ox, oy, tileSize, tileSize);
        aCtx.drawImage(img, ox, oy, tileSize, tileSize);
        albedo.needsUpdate = true;
        resolve();
      };
      img.onerror = () => resolve();
      img.src = dataUrl;
    });
  };

  return {
    albedo,
    normal,
    roughness,
    metalness,
    emissive,
    tileSize,
    gridSize: GRID,
    patchTileFromDataUrl,
    dispose: () => {
      albedo.dispose();
      normal.dispose();
      roughness.dispose();
      metalness.dispose();
      emissive.dispose();
    },
  };
}
