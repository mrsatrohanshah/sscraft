import * as THREE from 'three';
import { TILE_INDEX } from './registry';

const GRID = 16; // 16x16 tiles in atlas

let cachedAtlasCanvas: HTMLCanvasElement | null = null;
let cachedTileSize = 32;
let atlasVersion = 0;
const atlasListeners = new Set<() => void>();

function notifyAtlasUpdate() {
  atlasVersion += 1;
  atlasListeners.forEach((cb) => cb());
}

export function getAtlasVersion(): number {
  return atlasVersion;
}

export function subscribeAtlasUpdate(cb: () => void): () => void {
  atlasListeners.add(cb);
  return () => {
    atlasListeners.delete(cb);
  };
}

export function getAtlasPreviewCanvas(): { canvas: HTMLCanvasElement; tileSize: number; gridSize: number } | null {
  if (typeof document === 'undefined') return null;
  if (!cachedAtlasCanvas) {
    // Lazily populate a crisp preview canvas before the 3D engine boots (e.g. menu/modal)
    const c = document.createElement('canvas');
    c.width = 32 * GRID;
    c.height = 32 * GRID;
    const ctx = c.getContext('2d');
    if (ctx) {
      paintProceduralAtlasData(c, ctx, null, null, null, null, 32);
      cachedAtlasCanvas = c;
      cachedTileSize = 32;
    }
  }
  return cachedAtlasCanvas
    ? { canvas: cachedAtlasCanvas, tileSize: cachedTileSize, gridSize: GRID }
    : null;
}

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

function paintProceduralAtlasData(
  albedoC: HTMLCanvasElement,
  aCtx: CanvasRenderingContext2D,
  hCtx: CanvasRenderingContext2D | null,
  rCtx: CanvasRenderingContext2D | null,
  mCtx: CanvasRenderingContext2D | null,
  eCtx: CanvasRenderingContext2D | null,
  tileSize: 16 | 32 | 64,
) {
  const size = tileSize * GRID;

  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  if (hCtx) {
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
  }
  if (rCtx) {
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(0, 0, size, size);
  }
  if (mCtx) {
    mCtx.fillStyle = '#000000';
    mCtx.fillRect(0, 0, size, size);
  }
  if (eCtx) {
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);
  }

  const aImg = aCtx.getImageData(0, 0, size, size);
  const hImg = hCtx ? hCtx.getImageData(0, 0, size, size) : null;
  const rImg = rCtx ? rCtx.getImageData(0, 0, size, size) : null;
  const mImg = mCtx ? mCtx.getImageData(0, 0, size, size) : null;
  const eImg = eCtx ? eCtx.getImageData(0, 0, size, size) : null;

  // Logical 16x16 grid coordinate helpers for crisp pixel-art overlays at any atlas resolution
  const unit = tileSize / 16;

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
    if (px < 0 || py < 0 || px >= tileSize || py >= tileSize) return;
    const ox = (tile % GRID) * tileSize;
    const oy = Math.floor(tile / GRID) * tileSize;
    const idx = ((oy + py) * size + (ox + px)) * 4;
    aImg.data[idx] = clampByte(r);
    aImg.data[idx + 1] = clampByte(g);
    aImg.data[idx + 2] = clampByte(b);
    aImg.data[idx + 3] = clampByte(a);

    if (hImg) {
      const hb = clampByte(h);
      hImg.data[idx] = hb;
      hImg.data[idx + 1] = hb;
      hImg.data[idx + 2] = hb;
      hImg.data[idx + 3] = 255;
    }
    if (rImg) {
      const rb = clampByte(rough);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;
    }
    if (mImg) {
      const mb = clampByte(metal);
      mImg.data[idx] = mb;
      mImg.data[idx + 1] = mb;
      mImg.data[idx + 2] = mb;
      mImg.data[idx + 3] = 255;
    }
    if (eImg) {
      eImg.data[idx] = clampByte(er);
      eImg.data[idx + 1] = clampByte(eg);
      eImg.data[idx + 2] = clampByte(eb);
      eImg.data[idx + 3] = 255;
    }
  };

  // Paint a crisp logical 16x16 rect scaled to tileSize
  const fillGrid = (
    tile: number,
    gx: number,
    gy: number,
    gw: number,
    gh: number,
    hex: string,
    h = 135,
    rough = 200,
    metal = 0,
    emitHex?: string,
    alpha = 255,
  ) => {
    const [r, g, b] = hexToRgb(hex);
    const [er, eg, eb] = emitHex ? hexToRgb(emitHex) : [0, 0, 0];
    const x0 = Math.floor(gx * unit);
    const y0 = Math.floor(gy * unit);
    const x1 = Math.ceil((gx + gw) * unit);
    const y1 = Math.ceil((gy + gh) * unit);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const micro = (hash2(x, y, tile + gx * 3 + gy * 7) - 0.5) * 10;
        setPx(tile, x, y, r + micro, g + micro, b + micro, alpha, h + micro, rough, metal, er, eg, eb);
      }
    }
  };

  // Paint a 16x16 ASCII bitmap onto a tile (skipping '.')
  const drawBitmap = (
    tile: number,
    rows: string[],
    palette: Record<string, { hex: string; h?: number; rough?: number; metal?: number; emit?: string; alpha?: number }>,
  ) => {
    for (let gy = 0; gy < Math.min(16, rows.length); gy++) {
      const row = rows[gy];
      for (let gx = 0; gx < Math.min(16, row.length); gx++) {
        const ch = row[gx];
        if (ch === '.' || ch === ' ') continue;
        const spec = palette[ch];
        if (!spec) continue;
        fillGrid(
          tile,
          gx,
          gy,
          1,
          1,
          spec.hex,
          spec.h ?? 150,
          spec.rough ?? 190,
          spec.metal ?? 0,
          spec.emit,
          spec.alpha ?? 255,
        );
      }
    }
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
        const lx = Math.floor(x / microGrid);
        const ly = Math.floor(y / microGrid);
        const n1 = hash2(lx, ly, seed);
        const n2 = hash2(x, y, seed + 17) * 0.35;
        const f = n1 * 0.72 + n2 - 0.52;
        const edge = x === 0 || y === 0 || x === tileSize - 1 || y === tileSize - 1 ? -10 : 0;
        const hi = (x === 1 || y === 1) && x < tileSize - 1 && y < tileSize - 1 ? 5 : 0;
        setPx(
          tile,
          x,
          y,
          br + f * variance + edge * 0.45 + hi,
          bg + f * variance + edge * 0.45 + hi,
          bb + f * variance + edge * 0.45 + hi,
          255,
          128 + f * 96 + edge * 2 + hi * 2,
          roughBase - f * 35,
          metalBase,
        );
      }
    }
  };

  // --- Rich Organic Grass Top (layered clover & blades) ---
  paintNoise(TILE_INDEX.GRASS_TOP, '#5fa843', 38, 228, 0, 11, Math.max(1, Math.floor(unit)));
  for (let gy = 0; gy < 16; gy++) {
    for (let gx = 0; gx < 16; gx++) {
      const n = hash2(gx, gy, 91);
      if (n > 0.74) {
        fillGrid(TILE_INDEX.GRASS_TOP, gx, gy, 1, 1, '#4b8c34', 155, 230);
      } else if (n > 0.62) {
        fillGrid(TILE_INDEX.GRASS_TOP, gx, gy, 1, 1, '#79bd55', 185, 210);
      } else if (n < 0.08) {
        fillGrid(TILE_INDEX.GRASS_TOP, gx, gy, 1, 1, '#85c75c', 195, 204);
      }
    }
  }

  // --- Rich Dirt with pebbles & organic clods ---
  paintNoise(TILE_INDEX.DIRT, '#7d5636', 36, 244, 0, 22, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 18; i++) {
    const gx = Math.floor(hash2(i, 1, 23) * 16);
    const gy = Math.floor(hash2(i, 2, 24) * 16);
    if (i % 3 === 0) fillGrid(TILE_INDEX.DIRT, gx, gy, 1, 1, '#614228', 95, 246);
    else if (i % 3 === 1) fillGrid(TILE_INDEX.DIRT, gx, gy, 1, 1, '#926744', 148, 236);
    else fillGrid(TILE_INDEX.DIRT, gx, gy, 1, 1, '#787169', 175, 218);
  }

  // --- Grass Side (crisp lush overhanging turf with shaded soil lip) ---
  paintNoise(TILE_INDEX.GRASS_SIDE, '#7c5535', 34, 244, 0, 25, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 10; i++) {
    const gx = Math.floor(hash2(i, 4, 29) * 16);
    const gy = 5 + Math.floor(hash2(i, 5, 30) * 10);
    fillGrid(TILE_INDEX.GRASS_SIDE, gx, gy, 1, 1, i % 2 === 0 ? '#604026' : '#8d6442', 110, 240);
  }
  const grassDrop = [4, 5, 3, 4, 6, 5, 3, 4, 5, 6, 4, 3, 5, 4, 3, 5];
  for (let gx = 0; gx < 16; gx++) {
    const d = grassDrop[gx];
    // Cast subtle shadow on dirt directly under turf overhang
    fillGrid(TILE_INDEX.GRASS_SIDE, gx, d, 1, 1, '#4f351e', 88, 250);
    for (let gy = 0; gy < d; gy++) {
      const shade = gy === 0 ? '#84c958' : gy === d - 1 ? '#45802f' : (gx + gy) % 3 === 0 ? '#5ea642' : '#6cb64d';
      fillGrid(TILE_INDEX.GRASS_SIDE, gx, gy, 1, 1, shade, 195 - gy * 14, 218);
    }
  }

  // --- Snow & Snowy Grass ---
  paintNoise(TILE_INDEX.SNOW, '#ecf4fa', 18, 185, 0, 41, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(hash2(i, 3, 42) * 16);
    const gy = Math.floor(hash2(i, 4, 43) * 16);
    fillGrid(TILE_INDEX.SNOW, gx, gy, 1, 1, i % 2 === 0 ? '#ffffff' : '#cfe0ee', 195, 95, 10);
  }
  paintNoise(TILE_INDEX.SNOW_GRASS_SIDE, '#7c5535', 30, 242, 0, 44, Math.max(1, Math.floor(unit)));
  const snowDrop = [4, 5, 4, 6, 5, 3, 4, 6, 5, 4, 5, 6, 4, 3, 4, 5];
  for (let gx = 0; gx < 16; gx++) {
    const d = snowDrop[gx];
    fillGrid(TILE_INDEX.SNOW_GRASS_SIDE, gx, d, 1, 1, '#553a24', 90, 248);
    for (let gy = 0; gy < d; gy++) {
      fillGrid(TILE_INDEX.SNOW_GRASS_SIDE, gx, gy, 1, 1, gy === 0 ? '#ffffff' : gy === d - 1 ? '#bfd6e8' : '#e4f0f8', 200, 175);
    }
  }

  // --- Stratified Stone (subtle crisp pixel rock clusters) ---
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const gx = Math.floor(x / Math.max(1, unit));
      const gy = Math.floor(y / Math.max(1, unit));
      const band = Math.sin((gy / 16) * Math.PI * 3.5 + hash2(gx, Math.floor(gy / 2), 50) * 0.9) * 8;
      const blockN = (hash2(Math.floor(gx / 2), gy, 51) - 0.5) * 20;
      const fine = (hash2(x, y, 52) - 0.5) * 14;
      const base = 132 + band + blockN + fine;
      setPx(TILE_INDEX.STONE, x, y, base, base + 2, base + 5, 255, 130 + band * 2 + blockN * 1.6, 218 - blockN * 0.6);
    }
  }

  // --- Granite (speckled quartz & salmon feldspar) ---
  paintNoise(TILE_INDEX.GRANITE, '#9b6c59', 36, 212, 8, 55, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 24; i++) {
    const gx = Math.floor(hash2(i, 1, 551) * 16);
    const gy = Math.floor(hash2(i, 2, 552) * 16);
    fillGrid(TILE_INDEX.GRANITE, gx, gy, 1, 1, i % 3 === 0 ? '#d2c2b6' : i % 3 === 1 ? '#6e4738' : '#b7816b', 145, 200);
  }

  // --- Netherrack ---
  paintNoise(TILE_INDEX.NETHERRACK, '#6c2928', 42, 242, 0, 56, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 18; i++) {
    const gx = Math.floor(hash2(i, 3, 561) * 16);
    const gy = Math.floor(hash2(i, 4, 562) * 16);
    fillGrid(TILE_INDEX.NETHERRACK, gx, gy, 2, 1, i % 2 === 0 ? '#8c3934' : '#4a1b1b', 110, 244);
  }

  // --- Cobblestone & Mossy Cobble (rounded shaded river stones + dark mortar) ---
  const paintCobble = (tile: number, mossy: boolean) => {
    const stoneMap = [
      'MMMMMMM.MMMMMMMM',
      'MLLLLLM.MLLLLLLM',
      'MLAAALM.MLBBBBBM',
      'MAAAAAM.MBBBBBMM',
      'MMMMMMM.MMMMMMMM',
      '....MLLLLM.MLLLM',
      'LLLM.LAAAM.MBBBM',
      'AAAM.MAAAA.MBBMM',
      'MMMMMMMMMM.MMMMM',
      'MLLLLL.MLLLLLLLM',
      'MLAAAM.MLBBBBBBM',
      'MAAAAM.MBBBBBBBM',
      'MMMMMM.MMMMMMMMM',
      'MLLLLM.MLLLLM.MM',
      'MBBBBM.MLAAAM.LM',
      'MMMMMM.MMMMMM.MM',
    ];
    for (let gy = 0; gy < 16; gy++) {
      for (let gx = 0; gx < 16; gx++) {
        const ch = stoneMap[gy][gx];
        if (ch === '.') {
          if (mossy && hash2(gx, gy, 62) > 0.25) fillGrid(tile, gx, gy, 1, 1, '#3d6b34', 60, 242);
          else fillGrid(tile, gx, gy, 1, 1, '#4b4e54', 44, 248);
        } else if (ch === 'L') {
          fillGrid(tile, gx, gy, 1, 1, mossy && hash2(gx, gy, 63) > 0.65 ? '#6d9b54' : '#a8acb2', 195, 198);
        } else if (ch === 'M') {
          fillGrid(tile, gx, gy, 1, 1, mossy && hash2(gx, gy, 64) > 0.55 ? '#4c7b3c' : '#6c7076', 122, 224);
        } else if (ch === 'B') {
          fillGrid(tile, gx, gy, 1, 1, mossy && hash2(gx, gy, 65) > 0.68 ? '#5d8e47' : '#858a90', 158, 212);
        } else {
          fillGrid(tile, gx, gy, 1, 1, mossy && hash2(gx, gy, 66) > 0.72 ? '#598842' : '#94989e', 174, 206);
        }
      }
    }
  };
  paintCobble(TILE_INDEX.COBBLESTONE, false);
  paintCobble(TILE_INDEX.MOSSY_COBBLE, true);

  // --- Sand, Gravel, Sandstone, Terracotta ---
  paintNoise(TILE_INDEX.SAND, '#e0ca8e', 24, 236, 0, 70, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 14; i++) {
    const gx = Math.floor(hash2(i, 7, 701) * 16);
    const gy = Math.floor(hash2(i, 8, 702) * 16);
    fillGrid(TILE_INDEX.SAND, gx, gy, 2, 1, i % 2 === 0 ? '#ead7a3' : '#ccb274', 136, 234);
  }
  paintNoise(TILE_INDEX.GRAVEL, '#847f7c', 48, 235, 6, 71, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 16; i++) {
    const gx = Math.floor(hash2(i, 1, 711) * 16);
    const gy = Math.floor(hash2(i, 2, 712) * 16);
    fillGrid(TILE_INDEX.GRAVEL, gx, gy, 1, 1, i % 3 === 0 ? '#b2aba6' : '#575250', 156, 224);
  }
  paintNoise(TILE_INDEX.SANDSTONE_TOP, '#dcc488', 20, 220, 0, 72, Math.max(1, Math.floor(unit)));
  fillGrid(TILE_INDEX.SANDSTONE_TOP, 0, 0, 16, 1, '#ebd69e', 165, 212);
  fillGrid(TILE_INDEX.SANDSTONE_TOP, 0, 15, 16, 1, '#c3a96d', 110, 230);
  paintNoise(TILE_INDEX.TERRACOTTA, '#b56343', 24, 214, 0, 73, Math.max(1, Math.floor(unit)));
  for (let gy = 0; gy < 16; gy++) {
    const band = [ '#e4ce94', '#dbc182', '#cca969', '#d8bc7d', '#c6a262', '#e1c98d', '#d3b677', '#c8a666' ][gy % 8];
    for (let gx = 0; gx < 16; gx++) {
      fillGrid(TILE_INDEX.SANDSTONE_SIDE, gx, gy, 1, 1, band, 128 + (gy % 3) * 16, 224);
    }
  }
  // Carved Sandstone frieze band
  for (let gx = 1; gx < 15; gx += 4) {
    fillGrid(TILE_INDEX.SANDSTONE_SIDE, gx, 3, 2, 2, '#b89456', 100, 230);
  }

  // --- Rich Wood Logs & Planks ---
  const paintLogSide = (tile: number, baseHex: string, midHex: string, darkHex: string, seed: number) => {
    for (let gx = 0; gx < 16; gx++) {
      for (let gy = 0; gy < 16; gy++) {
        const n = hash2(gx, Math.floor(gy / 2), seed);
        const col = gx % 4 === 0 ? darkHex : n > 0.65 ? baseHex : n < 0.25 ? darkHex : midHex;
        fillGrid(tile, gx, gy, 1, 1, col, col === darkHex ? 88 : col === baseHex ? 172 : 132, 230);
      }
    }
  };
  paintLogSide(TILE_INDEX.OAK_LOG_SIDE, '#8f673f', '#725030', '#48311b', 80);
  paintLogSide(TILE_INDEX.SPRUCE_LOG_SIDE, '#5d4128', '#46301c', '#2a1c10', 81);
  paintLogSide(TILE_INDEX.BIRCH_LOG_SIDE, '#f4f1ea', '#dedad0', '#c7c2b7', 82);
  // Crisp birch horizontal bark marks
  const birchMarks = [
    [1, 2, 4], [9, 3, 5], [3, 6, 6], [11, 8, 3], [2, 11, 5], [8, 13, 6],
  ];
  for (const [bx, by, bw] of birchMarks) {
    fillGrid(TILE_INDEX.BIRCH_LOG_SIDE, bx, by, bw, 1, '#34302d', 72, 240);
    fillGrid(TILE_INDEX.BIRCH_LOG_SIDE, bx + 1, by + 1, Math.max(1, bw - 2), 1, '#68625b', 95, 236);
  }

  // Concentric Log Top with bark border
  for (let gy = 0; gy < 16; gy++) {
    for (let gx = 0; gx < 16; gx++) {
      const edge = Math.min(gx, gy, 15 - gx, 15 - gy);
      if (edge === 0) fillGrid(TILE_INDEX.OAK_LOG_TOP, gx, gy, 1, 1, '#4f351e', 165, 240);
      else if (edge === 1) fillGrid(TILE_INDEX.OAK_LOG_TOP, gx, gy, 1, 1, '#6c4b2d', 155, 232);
      else {
        const ring = edge % 2 === 0 ? '#bd935c' : '#9c7342';
        fillGrid(TILE_INDEX.OAK_LOG_TOP, gx, gy, 1, 1, ring, edge % 2 === 0 ? 150 : 120, 206);
      }
    }
  }
  fillGrid(TILE_INDEX.OAK_LOG_TOP, 7, 7, 2, 2, '#7d5a32', 110, 215);

  const paintPlanks = (tile: number, lightHex: string, midHex: string, seamHex: string, seed: number) => {
    for (let p = 0; p < 4; p++) {
      const y0 = p * 4;
      // Top bevel highlight
      fillGrid(tile, 0, y0, 16, 1, lightHex, 170, 194);
      fillGrid(tile, 0, y0 + 1, 16, 2, midHex, 140, 204);
      // Dark groove seam
      fillGrid(tile, 0, y0 + 3, 16, 1, seamHex, 64, 242);
      // Subtle wood grain & staggered vertical joint
      const joint = (p * 6 + 3) % 16;
      fillGrid(tile, joint, y0, 1, 3, seamHex, 68, 242);
      for (let gx = 0; gx < 16; gx++) {
        if (gx === joint) continue;
        if (hash2(gx, p, seed) > 0.72) fillGrid(tile, gx, y0 + 1, 1, 1, lightHex, 162, 198);
        if (hash2(gx + 5, p, seed) < 0.22) fillGrid(tile, gx, y0 + 2, 1, 1, seamHex, 110, 224);
      }
    }
  };
  paintPlanks(TILE_INDEX.OAK_PLANKS, '#c99b5e', '#b08249', '#6e4e28', 90);
  paintPlanks(TILE_INDEX.BIRCH_PLANKS, '#e8d7a6', '#d4bf89', '#998558', 91);

  // --- Rich Leaf Cutouts (clustered leaf shapes, alpha cutouts) ---
  const paintLeaves = (tile: number, darkHex: string, midHex: string, lightHex: string, seed: number) => {
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const gx = Math.floor(x / Math.max(1, unit));
        const gy = Math.floor(y / Math.max(1, unit));
        const n = hash2(gx, gy, seed);
        if (n < 0.16) {
          setPx(tile, x, y, 0, 0, 0, 0, 100, 230);
        } else {
          const hex = n > 0.7 ? lightHex : n > 0.4 ? midHex : darkHex;
          const [r, g, b] = hexToRgb(hex);
          const f = (hash2(x, y, seed + 5) - 0.5) * 18;
          setPx(tile, x, y, r + f, g + f, b + f, 255, n > 0.7 ? 195 : n > 0.4 ? 148 : 108, 220);
        }
      }
    }
  };
  paintLeaves(TILE_INDEX.OAK_LEAVES, '#285722', '#448234', '#69ad47', 100);
  paintLeaves(TILE_INDEX.SPRUCE_LEAVES, '#173826', '#2a5a3d', '#447d58', 101);

  // --- Water, Ice & Framed Glass ---
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const wave = Math.sin((x / tileSize) * Math.PI * 4 + (y / tileSize) * Math.PI * 2) * 16;
      const foam = Math.sin((x / tileSize) * Math.PI * 6 - (y / tileSize) * Math.PI * 4) > 0.85 ? 24 : 0;
      setPx(TILE_INDEX.WATER, x, y, 36 + wave * 0.4 + foam, 148 + wave + foam, 212 + wave * 0.7 + foam, 192, 128 + wave * 2, 18, 12);

      const iceN = (hash2(x, y, 105) - 0.5) * 14;
      setPx(TILE_INDEX.ICE, x, y, 154 + iceN, 214 + iceN, 248 + iceN, 204, 140, 28, 20);
    }
  }
  // Crisp diagonal ice & glass highlights
  drawBitmap(
    TILE_INDEX.ICE,
    [
      '................', '..W.............', '.WW.............', '....W...........',
      '...W............', '................', '................', '...........W....',
      '..........W.....', '................', '................', '......W.........',
      '.....W..........', '................', '................', '................',
    ],
    { W: { hex: '#e8f9ff', h: 190, rough: 14, metal: 30, alpha: 230 } },
  );

  // Transparent crisp glass frame with subtle glare
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      setPx(TILE_INDEX.GLASS, x, y, 185, 226, 244, 34, 128, 12, 18);
    }
  }
  drawBitmap(
    TILE_INDEX.GLASS,
    [
      'FFFFFFFFFFFFFFFF',
      'F..............F',
      'F..GG..........F',
      'F.G............F',
      'F..............F',
      'F..............F',
      'F..............F',
      'F..............F',
      'F..............F',
      'F..............F',
      'F..............F',
      'F..........G...F',
      'F.........GG...F',
      'F..............F',
      'F..............F',
      'FFFFFFFFFFFFFFFF',
    ],
    {
      F: { hex: '#d8eef7', h: 205, rough: 20, metal: 32, alpha: 235 },
      G: { hex: '#ffffff', h: 160, rough: 10, metal: 24, alpha: 190 },
    },
  );

  // --- Bricks & Stone Bricks & Concrete ---
  const paintBricks = (tile: number, bLight: string, bMid: string, bDark: string, mortar: string, seed: number) => {
    for (let row = 0; row < 4; row++) {
      const y0 = row * 4;
      const off = row % 2 === 0 ? 0 : 4;
      fillGrid(tile, 0, y0 + 3, 16, 1, mortar, 54, 246);
      for (let gx = 0; gx < 16; gx++) {
        const xm = (gx + off) % 8;
        if (xm === 7) {
          fillGrid(tile, gx, y0, 1, 3, mortar, 54, 246);
        } else {
          const v = hash2(row, Math.floor((gx + off) / 8), seed);
          fillGrid(tile, gx, y0, 1, 1, v > 0.45 ? bLight : bMid, 185, 206);
          fillGrid(tile, gx, y0 + 1, 1, 1, v < 0.25 ? bDark : bMid, 168, 212);
          fillGrid(tile, gx, y0 + 2, 1, 1, bDark, 148, 222);
        }
      }
    }
  };
  paintBricks(TILE_INDEX.BRICKS, '#be5c4d', '#a6483b', '#87382e', '#d2cbc0', 110);
  paintBricks(TILE_INDEX.STONE_BRICKS, '#9da1a6', '#82868c', '#696e73', '#494d52', 111);
  paintNoise(TILE_INDEX.CONCRETE_WHITE, '#e1e6ea', 10, 180, 5, 112, Math.max(1, Math.floor(unit)));
  paintNoise(TILE_INDEX.CONCRETE_DARK, '#313942', 12, 168, 12, 113, Math.max(1, Math.floor(unit)));

  // --- Faceted Sparkling Ores (clear recognizable crystal clusters) ---
  const oreShapes = [
    [
      '................', '..CC.....CC.....', '.CLLC...CLLC....', '.CMMC....MM.....',
      '................', '.........CCC....', '....CC..CLLC....', '...CLLC..CMM....',
      '...CMM..........', '..........CC....', '..CC.....CLLC...', '.CLLC....CMMC...',
      '.CMM............', '.....CC.........', '....CLLC........', '................',
    ],
    [
      '................', '....CC..........', '...CLLC....CC...', '..CMMC....CLLC..',
      '..........CMMC..', '................', '.CCC............', 'CLLLC....CCC....',
      '.CMMC...CLLLC...', '.........CMM....', '....CC..........', '...CLLC...CC....',
      '...CMM...CLLC...', '..........MM....', '................', '................',
    ],
  ];
  const paintOre = (
    tile: number,
    baseHex: string,
    midHex: string,
    lightHex: string,
    darkHex: string,
    metal: number,
    rough: number,
    emitHex?: string,
    shapeIdx = 0,
  ) => {
    paintNoise(tile, baseHex, 26, 224, 10, tile, Math.max(1, Math.floor(unit)));
    drawBitmap(tile, oreShapes[shapeIdx % oreShapes.length], {
      C: { hex: darkHex, h: 118, rough: Math.max(40, rough + 25), metal: Math.min(255, metal * 0.7) },
      M: { hex: midHex, h: 196, rough, metal, emit: emitHex },
      L: { hex: lightHex, h: 228, rough: Math.max(18, rough - 30), metal, emit: emitHex },
    });
  };
  paintOre(TILE_INDEX.COAL_ORE, '#83878c', '#26292e', '#464a52', '#14161a', 20, 180, undefined, 0);
  paintOre(TILE_INDEX.IRON_ORE, '#84888d', '#d8b08d', '#f5dec6', '#8d6647', 145, 118, undefined, 1);
  paintOre(TILE_INDEX.GOLD_ORE, '#83878c', '#f5c233', '#fff08c', '#a87414', 225, 62, undefined, 0);
  paintOre(TILE_INDEX.DIAMOND_ORE, '#7f848a', '#35e0ec', '#b8fdff', '#168794', 135, 38, '#28b8c4', 1);
  paintOre(TILE_INDEX.REDSTONE_ORE, '#83878c', '#e62424', '#ff8c8c', '#7a0f0f', 92, 82, '#ff2626', 0);
  paintOre(TILE_INDEX.EMERALD_ORE, '#80858b', '#1fd672', '#a8ffd0', '#0c6b36', 120, 46, '#149e50', 1);

  // --- Beveled Metal & Gem Blocks ---
  const paintMetalBlock = (tile: number, lightHex: string, midHex: string, darkHex: string, rough: number, metal: number, emit?: string) => {
    fillGrid(tile, 0, 0, 16, 16, midHex, 150, rough, metal, emit);
    fillGrid(tile, 0, 0, 16, 1, lightHex, 200, Math.max(16, rough - 18), metal, emit);
    fillGrid(tile, 0, 0, 1, 16, lightHex, 200, Math.max(16, rough - 18), metal, emit);
    fillGrid(tile, 0, 15, 16, 1, darkHex, 78, rough + 20, metal);
    fillGrid(tile, 15, 0, 1, 16, darkHex, 78, rough + 20, metal);
    // Inner square frame detail
    fillGrid(tile, 2, 2, 12, 1, darkHex, 118, rough, metal);
    fillGrid(tile, 2, 13, 12, 1, lightHex, 185, rough, metal, emit);
    fillGrid(tile, 2, 2, 1, 12, darkHex, 118, rough, metal);
    fillGrid(tile, 13, 2, 1, 12, lightHex, 185, rough, metal, emit);
    // Specular sheen streak
    fillGrid(tile, 4, 4, 2, 1, lightHex, 210, 18, metal, emit);
    fillGrid(tile, 3, 5, 1, 2, lightHex, 210, 18, metal, emit);
  };
  paintMetalBlock(TILE_INDEX.IRON_BLOCK, '#f2f5f8', '#d4dade', '#9aa2ab', 58, 232);
  paintMetalBlock(TILE_INDEX.GOLD_BLOCK, '#fff299', '#f2bd35', '#b57b12', 40, 245);
  paintMetalBlock(TILE_INDEX.DIAMOND_BLOCK, '#c9feff', '#4ce4ee', '#1ba3b5', 24, 135, '#2db0c0');
  paintMetalBlock(TILE_INDEX.COPPER_BLOCK, '#f0a682', '#cb734a', '#8d4628', 74, 220);

  // --- Glowstone (crystalline glowing amber clusters) ---
  for (let gy = 0; gy < 16; gy++) {
    for (let gx = 0; gx < 16; gx++) {
      const n = hash2(Math.floor(gx / 2), Math.floor(gy / 2), 130);
      const edge = gx === 0 || gy === 0 || gx === 15 || gy === 15;
      if (edge) fillGrid(TILE_INDEX.GLOWSTONE, gx, gy, 1, 1, '#8c5f28', 95, 195, 0, '#6b4212');
      else if (n > 0.62) fillGrid(TILE_INDEX.GLOWSTONE, gx, gy, 1, 1, '#fff3b8', 215, 70, 0, '#ffdf78');
      else if (n > 0.3) fillGrid(TILE_INDEX.GLOWSTONE, gx, gy, 1, 1, '#f7be4a', 175, 110, 0, '#e8a228');
      else fillGrid(TILE_INDEX.GLOWSTONE, gx, gy, 1, 1, '#a66b28', 90, 185, 0, '#784610');
    }
  }

  // --- Lava (flowing molten channels) ---
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const f = Math.sin(x * 0.32 + Math.cos(y * 0.25)) + Math.cos(y * 0.35) * 0.8 + (hash2(x, y, 135) - 0.5) * 0.35;
      if (f > 0.65) setPx(TILE_INDEX.LAVA, x, y, 255, 228, 96, 255, 185, 65, 0, 255, 210, 68);
      else if (f > 0.05) setPx(TILE_INDEX.LAVA, x, y, 255, 132, 24, 255, 150, 90, 0, 255, 108, 18);
      else setPx(TILE_INDEX.LAVA, x, y, 186, 44, 14, 255, 100, 135, 0, 170, 32, 8);
    }
  }

  // --- Bedrock & Obsidian ---
  paintNoise(TILE_INDEX.BEDROCK, '#323438', 58, 248, 25, 140, Math.max(1, Math.floor(unit * 1.5)));
  paintNoise(TILE_INDEX.OBSIDIAN, '#1a1226', 22, 62, 48, 141, Math.max(1, Math.floor(unit)));
  for (let i = 0; i < 12; i++) {
    const gx = Math.floor(hash2(i, 9, 1411) * 16);
    const gy = Math.floor(hash2(i, 10, 1412) * 16);
    fillGrid(TILE_INDEX.OBSIDIAN, gx, gy, 1, 2, i % 2 === 0 ? '#3c2559' : '#0f0a17', 148, 52, 60);
  }

  // --- Authentic Crafting Table (top 3x3 grid + side hanging tools!) ---
  paintPlanks(TILE_INDEX.CRAFTING_SIDE, '#bd8e52', '#9c6e3a', '#593b1d', 142);
  fillGrid(TILE_INDEX.CRAFTING_SIDE, 0, 0, 16, 2, '#694321', 150, 215);
  // Hanging saw & hammer silhouette on side
  drawBitmap(
    TILE_INDEX.CRAFTING_SIDE,
    [
      '................', '................', '................', '..BB...MM.......',
      '.BBBBB.MMM......', '.BBHBB..S.......', '..BHB...S.......', '..BHB...S.......',
      '...H....S.......', '...H............', '................', '................',
      '................', '................', '................', '................',
    ],
    {
      B: { hex: '#cfd6dc', h: 195, rough: 75, metal: 210 },
      H: { hex: '#543519', h: 165, rough: 210 },
      M: { hex: '#9ca4ad', h: 195, rough: 80, metal: 220 },
      S: { hex: '#634121', h: 165, rough: 215 },
    },
  );
  // Top 3x3 dark grid
  fillGrid(TILE_INDEX.CRAFTING_TOP, 0, 0, 16, 16, '#5c3b1e', 140, 220);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      fillGrid(TILE_INDEX.CRAFTING_TOP, 1 + c * 5, 1 + r * 5, 4, 4, '#c48f50', 170, 195);
      fillGrid(TILE_INDEX.CRAFTING_TOP, 1 + c * 5, 1 + r * 5, 4, 1, '#d8a668', 185, 188);
    }
  }

  // --- Furnace / Smoker / Blast Furnace ---
  paintNoise(TILE_INDEX.FURNACE_SIDE, '#787c82', 24, 224, 25, 145, Math.max(1, Math.floor(unit)));
  fillGrid(TILE_INDEX.FURNACE_SIDE, 0, 0, 16, 1, '#989ca2', 170, 210);
  fillGrid(TILE_INDEX.FURNACE_SIDE, 0, 15, 16, 1, '#4c5055', 80, 238);
  const paintOvenFront = (tile: number, baseHex: string, rimHex: string, fireHex: string, emberHex: string) => {
    paintNoise(tile, baseHex, 22, 212, 35, tile, Math.max(1, Math.floor(unit)));
    drawBitmap(
      tile,
      [
        'RRRRRRRRRRRRRRRR',
        'R..............R',
        'R..DDDDDDDDDD..R',
        'R..DFFFFFFFFD..R',
        'R..DFFFFFFFFD..R',
        'R..DDDDDDDDDD..R',
        'R..............R',
        'R..DDDDDDDDDD..R',
        'R..DCCCCCCCCD..R',
        'R..DCFEFFEFCD..R',
        'R..DCFFFFFFCD..R',
        'R..DCFEEEEFCD..R',
        'R..DCCCCCCCCD..R',
        'R..DDDDDDDDDD..R',
        'R..............R',
        'RRRRRRRRRRRRRRRR',
      ],
      {
        R: { hex: rimHex, h: 170, rough: 195, metal: 40 },
        D: { hex: '#383c42', h: 72, rough: 185, metal: 65 },
        F: { hex: '#232529', h: 48, rough: 220 },
        C: { hex: emberHex, h: 58, rough: 140, emit: emberHex },
        E: { hex: fireHex, h: 70, rough: 90, emit: fireHex },
      },
    );
  };
  paintOvenFront(TILE_INDEX.FURNACE_FRONT, '#7a7e84', '#585c62', '#ffb838', '#c94c14');
  paintOvenFront(TILE_INDEX.SMOKER_FRONT, '#6b533e', '#473626', '#ff9824', '#a83c10');
  paintOvenFront(TILE_INDEX.BLAST_FURNACE_FRONT, '#5a6068', '#3c4248', '#ffe066', '#d46818');

  // --- Chest (oak planks, dark iron border & shiny latch) ---
  paintPlanks(TILE_INDEX.CHEST_SIDE, '#b57f3d', '#9e6c2f', '#5c3d18', 148);
  fillGrid(TILE_INDEX.CHEST_SIDE, 0, 0, 16, 1, '#3d2810', 180, 220);
  fillGrid(TILE_INDEX.CHEST_SIDE, 0, 15, 16, 1, '#3d2810', 180, 220);
  fillGrid(TILE_INDEX.CHEST_SIDE, 0, 0, 1, 16, '#3d2810', 180, 220);
  fillGrid(TILE_INDEX.CHEST_SIDE, 15, 0, 1, 16, '#3d2810', 180, 220);
  paintPlanks(TILE_INDEX.CHEST_FRONT, '#b57f3d', '#9e6c2f', '#5c3d18', 149);
  fillGrid(TILE_INDEX.CHEST_FRONT, 0, 0, 16, 1, '#3d2810', 180, 220);
  fillGrid(TILE_INDEX.CHEST_FRONT, 0, 15, 16, 1, '#3d2810', 180, 220);
  fillGrid(TILE_INDEX.CHEST_FRONT, 0, 0, 1, 16, '#3d2810', 180, 220);
  fillGrid(TILE_INDEX.CHEST_FRONT, 15, 0, 1, 16, '#3d2810', 180, 220);
  fillGrid(TILE_INDEX.CHEST_FRONT, 0, 5, 16, 1, '#2b1b0a', 60, 240);
  fillGrid(TILE_INDEX.CHEST_FRONT, 6, 4, 4, 4, '#24272c', 180, 160, 180);
  fillGrid(TILE_INDEX.CHEST_FRONT, 7, 5, 2, 2, '#e2e8f0', 235, 42, 240);

  // --- TNT (crisp recognizable "TNT" lettering!) ---
  fillGrid(TILE_INDEX.TNT_TOP, 0, 0, 16, 16, '#c43628', 145, 212);
  for (let gx = 0; gx < 16; gx += 4) fillGrid(TILE_INDEX.TNT_TOP, gx, 0, 2, 16, '#9c251c', 135, 220);
  fillGrid(TILE_INDEX.TNT_TOP, 5, 5, 6, 6, '#363230', 110, 232);
  drawBitmap(
    TILE_INDEX.TNT_SIDE,
    [
      'RDRDRDRDRDRDRDRD',
      'RDRDRDRDRDRDRDRD',
      'RDRDRDRDRDRDRDRD',
      'RDRDRDRDRDRDRDRD',
      'WWWWWWWWWWWWWWWW',
      'WWWWWWWWWWWWWWWW',
      'WTTTWWWNWWWNTTTW',
      'WWTWWWNNWWWNWTWW',
      'WWTWWWNWNWWNWTWW',
      'WWTWWWNWWNNNWTWW',
      'WWTWWWNWWWNNWTWW',
      'WWWWWWWWWWWWWWWW',
      'RDRDRDRDRDRDRDRD',
      'RDRDRDRDRDRDRDRD',
      'RDRDRDRDRDRDRDRD',
      'RDRDRDRDRDRDRDRD',
    ],
    {
      R: { hex: '#d13b2e', h: 165, rough: 210 },
      D: { hex: '#a6261d', h: 132, rough: 222 },
      W: { hex: '#f0ece1', h: 155, rough: 196 },
      T: { hex: '#1a1b1e', h: 185, rough: 165 },
      N: { hex: '#1a1b1e', h: 185, rough: 165 },
    },
  );

  // --- Bookshelf (rich colorful spines with gold bands) ---
  paintPlanks(TILE_INDEX.BOOKSHELF, '#bd8e52', '#a0723b', '#5a3b1b', 152);
  fillGrid(TILE_INDEX.BOOKSHELF, 0, 2, 16, 5, '#2b1e14', 60, 240);
  fillGrid(TILE_INDEX.BOOKSHELF, 0, 9, 16, 5, '#2b1e14', 60, 240);
  const spineColors = ['#b83232', '#2f65a8', '#338f54', '#cc962e', '#763b96', '#cf612d', '#2b8a8e'];
  for (let shelf = 0; shelf < 2; shelf++) {
    const sy = shelf === 0 ? 2 : 9;
    let gx = 0;
    let i = shelf * 3;
    while (gx < 16) {
      const bw = 2 + (i % 2);
      const col = spineColors[i % spineColors.length];
      const bh = 4 + ((i + shelf) % 2);
      fillGrid(TILE_INDEX.BOOKSHELF, gx, sy + (5 - bh), Math.min(bw, 16 - gx), bh, col, 178, 200);
      if (i % 2 === 0 && gx + 1 < 16) {
        fillGrid(TILE_INDEX.BOOKSHELF, gx, sy + (5 - bh) + 1, Math.min(bw, 16 - gx), 1, '#f2d482', 190, 95, 160);
      }
      gx += bw;
      i++;
    }
  }

  // --- Cactus ---
  for (let gx = 0; gx < 16; gx++) {
    const rib = gx % 3 === 0 ? '#3f7d32' : gx % 3 === 1 ? '#579e43' : '#4a8c39';
    fillGrid(TILE_INDEX.CACTUS_SIDE, gx, 0, 1, 16, rib, gx % 3 === 1 ? 168 : 118, 224);
    fillGrid(TILE_INDEX.CACTUS_TOP, gx, 0, 1, 16, rib, 145, 224);
  }
  for (let gy = 2; gy < 16; gy += 4) {
    for (let gx = 1; gx < 16; gx += 4) {
      fillGrid(TILE_INDEX.CACTUS_SIDE, gx, gy, 1, 1, '#ecead0', 220, 185);
    }
  }

  // --- Redstone Lamp, Dust, Piston, Repeater, Observer, Door, Lantern, Torch ---
  for (let gy = 0; gy < 16; gy++) {
    for (let gx = 0; gx < 16; gx++) {
      const frame = gx === 0 || gy === 0 || gx === 15 || gy === 15 || Math.abs(gx - gy) === 0 || gx + gy === 15;
      if (frame) {
        fillGrid(TILE_INDEX.REDSTONE_LAMP_OFF, gx, gy, 1, 1, '#4a2e1a', 175, 185, 45);
        fillGrid(TILE_INDEX.REDSTONE_LAMP_ON, gx, gy, 1, 1, '#78481d', 175, 150, 35, '#8c5418');
      } else {
        fillGrid(TILE_INDEX.REDSTONE_LAMP_OFF, gx, gy, 1, 1, '#8c592a', 132, 95, 20);
        fillGrid(TILE_INDEX.REDSTONE_LAMP_ON, gx, gy, 1, 1, '#ffe48a', 148, 70, 0, '#ffcb52');
      }
      const inCross = Math.abs(gx - 7.5) <= 1.2 || Math.abs(gy - 7.5) <= 1.2;
      if (inCross) fillGrid(TILE_INDEX.REDSTONE_DUST, gx, gy, 1, 1, '#e62424', 165, 110, 40, '#ff1f1f', 255);
      else fillGrid(TILE_INDEX.REDSTONE_DUST, gx, gy, 1, 1, '#000000', 128, 200, 0, undefined, 0);
    }
  }

  paintPlanks(TILE_INDEX.PISTON_TOP, '#d2a96e', '#b58a50', '#6e4e28', 160);
  paintNoise(TILE_INDEX.PISTON_SIDE, '#7c8188', 20, 182, 80, 161, Math.max(1, Math.floor(unit)));
  fillGrid(TILE_INDEX.PISTON_SIDE, 0, 0, 16, 4, '#b88c52', 178, 198);
  fillGrid(TILE_INDEX.PISTON_SIDE, 0, 3, 16, 1, '#583f20', 80, 232);
  fillGrid(TILE_INDEX.PISTON_SIDE, 0, 4, 16, 2, '#5a6068', 185, 120, 180);
  fillGrid(TILE_INDEX.PISTON_SIDE, 0, 14, 16, 2, '#5a6068', 185, 120, 180);
  paintPlanks(TILE_INDEX.STICKY_PISTON_TOP, '#8cd665', '#68b546', '#3d7826', 162);

  // Repeater Top (stone plate + two glowing redstone torches + track)
  paintNoise(TILE_INDEX.REPEATER_TOP, '#a4a09b', 18, 186, 20, 163, Math.max(1, Math.floor(unit)));
  fillGrid(TILE_INDEX.REPEATER_TOP, 7, 2, 2, 12, '#7a7570', 90, 215);
  fillGrid(TILE_INDEX.REPEATER_TOP, 6, 3, 4, 3, '#e02424', 210, 80, 0, '#ff2a2a');
  fillGrid(TILE_INDEX.REPEATER_TOP, 6, 10, 4, 3, '#e02424', 210, 80, 0, '#ff2a2a');

  // Observer Front (iconic stern stone face)
  paintNoise(TILE_INDEX.OBSERVER_SIDE, '#60646b', 20, 200, 35, 164, Math.max(1, Math.floor(unit)));
  paintNoise(TILE_INDEX.OBSERVER_FRONT, '#60646b', 20, 200, 35, 165, Math.max(1, Math.floor(unit)));
  drawBitmap(
    TILE_INDEX.OBSERVER_FRONT,
    [
      '................', '................', '................', '....DDDDDDDD....',
      '..DDWWWWWWWWDD..', '..DWBBWWWWBBDW..', '..DWWWWWWWWWW...', '................',
      '.....RRRRRR.....', '....RDDDDDDR....', '....RDDRRDDR....', '.....RRRRRR.....',
      '................', '................', '................', '................',
    ],
    {
      D: { hex: '#282b30', h: 72, rough: 220 },
      W: { hex: '#cfd4da', h: 175, rough: 170, metal: 40 },
      B: { hex: '#14161a', h: 60, rough: 210 },
      R: { hex: '#a83232', h: 160, rough: 140, emit: '#ff3636' },
    },
  );

  paintMetalBlock(TILE_INDEX.HOPPER_TOP, '#69707a', '#464c54', '#262a30', 105, 210);
  fillGrid(TILE_INDEX.HOPPER_TOP, 4, 4, 8, 8, '#1d2024', 45, 235);
  paintMetalBlock(TILE_INDEX.ANVIL, '#5b626b', '#3a3e44', '#222529', 90, 230);
  paintMetalBlock(TILE_INDEX.ENCHANTING_TOP, '#b83c48', '#8c2832', '#52161c', 88, 35, '#5942ff');
  fillGrid(TILE_INDEX.ENCHANTING_TOP, 3, 3, 10, 10, '#2a2238', 110, 90, 45);
  fillGrid(TILE_INDEX.ENCHANTING_TOP, 4, 4, 8, 8, '#d4af37', 190, 60, 210);
  fillGrid(TILE_INDEX.ENCHANTING_TOP, 5, 5, 6, 6, '#e8e2d0', 200, 175);
  paintMetalBlock(TILE_INDEX.ENCHANTING_SIDE, '#4a3566', '#261938', '#140c21', 75, 50, '#4432a8');
  paintMetalBlock(TILE_INDEX.SMITHING_TOP, '#5a626e', '#3b424c', '#252a32', 115, 190);
  paintNoise(TILE_INDEX.STONECUTTER_TOP, '#96928c', 22, 170, 55, 166, Math.max(1, Math.floor(unit)));
  fillGrid(TILE_INDEX.STONECUTTER_TOP, 2, 6, 12, 3, '#c8d0d8', 210, 60, 225);
  paintMetalBlock(TILE_INDEX.BREWING_STAND, '#e8c264', '#c49638', '#7d5b18', 80, 205, '#e68c2e');

  // Wood Door with framed upper window & brass knob
  paintPlanks(TILE_INDEX.DOOR_WOOD, '#a87846', '#8d6134', '#4d3218', 167);
  fillGrid(TILE_INDEX.DOOR_WOOD, 3, 2, 10, 5, '#422914', 75, 225);
  fillGrid(TILE_INDEX.DOOR_WOOD, 4, 3, 3, 3, '#a4d4e8', 130, 35, 30);
  fillGrid(TILE_INDEX.DOOR_WOOD, 9, 3, 3, 3, '#a4d4e8', 130, 35, 30);
  fillGrid(TILE_INDEX.DOOR_WOOD, 11, 9, 2, 2, '#f2c849', 220, 48, 230);

  // Hanging Lantern (warm golden glowing glass framed by wrought iron)
  fillGrid(TILE_INDEX.LANTERN, 0, 0, 16, 16, '#2d343d', 180, 110, 215);
  fillGrid(TILE_INDEX.LANTERN, 3, 3, 10, 10, '#ffc954', 155, 60, 0, '#ffba38');
  fillGrid(TILE_INDEX.LANTERN, 5, 5, 6, 6, '#fff4b8', 175, 40, 0, '#ffe680');
  fillGrid(TILE_INDEX.LANTERN, 7, 3, 2, 10, '#363d47', 195, 110, 220);

  // Torch (alpha cutout)
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) setPx(TILE_INDEX.TORCH, x, y, 0, 0, 0, 0, 128, 200);
  }
  drawBitmap(
    TILE_INDEX.TORCH,
    [
      '................', '................', '.......WW.......', '......WYYW......',
      '......YOOW......', '......OSSO......', '.......SS.......', '.......SS.......',
      '.......SD.......', '.......SS.......', '.......DS.......', '.......SS.......',
      '.......SD.......', '.......SS.......', '.......DS.......', '................',
    ],
    {
      W: { hex: '#fff7c2', h: 195, rough: 40, emit: '#ffea80' },
      Y: { hex: '#ffca3a', h: 185, rough: 55, emit: '#ffb82e' },
      O: { hex: '#ff7b1c', h: 170, rough: 75, emit: '#ff6610' },
      S: { hex: '#946738', h: 155, rough: 215 },
      D: { hex: '#634120', h: 135, rough: 225 },
    },
  );
  paintNoise(TILE_INDEX.LEVER, '#8b7a68', 22, 195, 20, 170, Math.max(1, Math.floor(unit)));

  // Cross Plants (Poppy, Dandelion, Tall Grass)
  for (const t of [TILE_INDEX.FLOWER_RED, TILE_INDEX.FLOWER_YELLOW, TILE_INDEX.TALL_GRASS]) {
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) setPx(t, x, y, 0, 0, 0, 0, 128, 200);
    }
  }
  drawBitmap(
    TILE_INDEX.FLOWER_RED,
    [
      '................', '................', '......RRRR......', '.....RRLRRR.....',
      '.....RLBBRR.....', '......RRRR......', '.......GG.......', '.......G........',
      '.....G.G.G......', '......GGG.......', '.......G........', '.......G........',
      '......GGG.......', '.......G........', '.......G........', '................',
    ],
    {
      R: { hex: '#d92b2b', h: 175, rough: 190 },
      L: { hex: '#ff6659', h: 190, rough: 180 },
      B: { hex: '#261f24', h: 150, rough: 210 },
      G: { hex: '#3e8734', h: 150, rough: 218 },
    },
  );
  drawBitmap(
    TILE_INDEX.FLOWER_YELLOW,
    [
      '................', '................', '......YYYY......', '.....YYLLYY.....',
      '.....YYOOYY.....', '......YYYY......', '.......GG.......', '.......G........',
      '......GGG.......', '.......G........', '.......G........', '.....G.G.G......',
      '......GGG.......', '.......G........', '.......G........', '................',
    ],
    {
      Y: { hex: '#f7c925', h: 175, rough: 188 },
      L: { hex: '#fff08a', h: 192, rough: 180 },
      O: { hex: '#d48f18', h: 158, rough: 200 },
      G: { hex: '#438f38', h: 150, rough: 218 },
    },
  );
  drawBitmap(
    TILE_INDEX.TALL_GRASS,
    [
      '................', '................', '...L............', '...L......L.....',
      '...G...L..G.....', '..LGG..G..GG..L.', '..G.G..G.LGG..G.', '.LGGG.LGG.GG.LG.',
      '.G.GG.GG..GGGG..', '.G.GGGGGGGGGGG..', '.GGGGGGGGGGGGG..', '..GGGGGGGGGGGG..',
      '..GGGGGGGGGGG...', '..GGGGGGGGGGG...', '...GGGGGGGGG....', '................',
    ],
    {
      L: { hex: '#84cc5c', h: 175, rough: 208 },
      G: { hex: '#4e9139', h: 145, rough: 224 },
    },
  );

  // Realistic Two-Half Oak Door (bottom solid recessed panels + brass handle, top window panes)
  paintPlanks(TILE_INDEX.DOOR_BOTTOM, '#9e6f3d', '#7f542a', '#422813', 201);
  fillGrid(TILE_INDEX.DOOR_BOTTOM, 3, 2, 10, 5, '#5b391c', 92, 222);
  fillGrid(TILE_INDEX.DOOR_BOTTOM, 4, 3, 8, 3, '#8b5e32', 148, 200);
  fillGrid(TILE_INDEX.DOOR_BOTTOM, 3, 9, 10, 5, '#5b391c', 92, 222);
  fillGrid(TILE_INDEX.DOOR_BOTTOM, 4, 10, 8, 3, '#8b5e32', 148, 200);
  fillGrid(TILE_INDEX.DOOR_BOTTOM, 12, 1, 2, 2, '#f5cc45', 235, 38, 240);

  paintPlanks(TILE_INDEX.DOOR_TOP, '#9e6f3d', '#7f542a', '#422813', 202);
  fillGrid(TILE_INDEX.DOOR_TOP, 2, 2, 12, 10, '#4a2d15', 86, 225);
  fillGrid(TILE_INDEX.DOOR_TOP, 3, 3, 4, 4, '#9fd8ee', 110, 28, 35);
  fillGrid(TILE_INDEX.DOOR_TOP, 9, 3, 4, 4, '#9fd8ee', 110, 28, 35);
  fillGrid(TILE_INDEX.DOOR_TOP, 3, 8, 4, 3, '#8ccce6', 110, 28, 35);
  fillGrid(TILE_INDEX.DOOR_TOP, 9, 8, 4, 3, '#8ccce6', 110, 28, 35);
  fillGrid(TILE_INDEX.DOOR_TOP, 12, 13, 2, 2, '#f5cc45', 235, 38, 240);

  // Oak Trapdoor with cross-framed planks and wrought-iron hinges
  paintPlanks(TILE_INDEX.TRAPDOOR, '#a27442', '#82572e', '#402612', 203);
  fillGrid(TILE_INDEX.TRAPDOOR, 3, 3, 4, 4, '#4b2f16', 70, 230);
  fillGrid(TILE_INDEX.TRAPDOOR, 9, 3, 4, 4, '#4b2f16', 70, 230);
  fillGrid(TILE_INDEX.TRAPDOOR, 3, 9, 4, 4, '#4b2f16', 70, 230);
  fillGrid(TILE_INDEX.TRAPDOOR, 9, 9, 4, 4, '#4b2f16', 70, 230);
  fillGrid(TILE_INDEX.TRAPDOOR, 0, 2, 2, 3, '#3b414a', 205, 88, 220);
  fillGrid(TILE_INDEX.TRAPDOOR, 0, 11, 2, 3, '#3b414a', 205, 88, 220);
  fillGrid(TILE_INDEX.TRAPDOOR, 12, 7, 2, 2, '#d8b44c', 225, 45, 225);

  // Red Bed Quilt (woven wool texture) & White Pillow
  paintNoise(TILE_INDEX.BED_TOP, '#c93333', 18, 155, 228, 204, Math.max(1, Math.floor(unit)));
  fillGrid(TILE_INDEX.BED_TOP, 0, 0, 16, 1, '#9e2020', 135, 235);
  fillGrid(TILE_INDEX.BED_TOP, 0, 15, 16, 1, '#9e2020', 135, 235);
  fillGrid(TILE_INDEX.BED_TOP, 0, 0, 1, 16, '#ad2626', 142, 232);
  fillGrid(TILE_INDEX.BED_TOP, 15, 0, 1, 16, '#ad2626', 142, 232);
  paintNoise(TILE_INDEX.BED_PILLOW, '#f0f3f7', 10, 185, 215, 205, Math.max(1, Math.floor(unit)));
  fillGrid(TILE_INDEX.BED_PILLOW, 0, 13, 16, 3, '#c8d0dc', 150, 225);

  // Rail Track (wooden sleepers + steel rails)
  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) setPx(TILE_INDEX.RAIL_TRACK, x, y, 0, 0, 0, 0, 128, 200);
  }
  fillGrid(TILE_INDEX.RAIL_TRACK, 2, 2, 12, 2, '#6b4926', 135, 220);
  fillGrid(TILE_INDEX.RAIL_TRACK, 2, 7, 12, 2, '#6b4926', 135, 220);
  fillGrid(TILE_INDEX.RAIL_TRACK, 2, 12, 12, 2, '#6b4926', 135, 220);
  fillGrid(TILE_INDEX.RAIL_TRACK, 3, 0, 2, 16, '#cfd6de', 225, 42, 235);
  fillGrid(TILE_INDEX.RAIL_TRACK, 11, 0, 2, 16, '#cfd6de', 225, 42, 235);

  // Custom pack placeholder slots
  for (let t = TILE_INDEX.CUSTOM_BASE; t < 256; t++) {
    paintNoise(t, '#5a9486', 26, 190, 25, t, Math.max(1, Math.floor(unit)));
  }

  aCtx.putImageData(aImg, 0, 0);
  if (hCtx && hImg) hCtx.putImageData(hImg, 0, 0);
  if (rCtx && rImg) rCtx.putImageData(rImg, 0, 0);
  if (mCtx && mImg) mCtx.putImageData(mImg, 0, 0);
  if (eCtx && eImg) eCtx.putImageData(eImg, 0, 0);
}

export function generatePBRAtlas(tileSize: 16 | 32 | 64 = 64, maxAnisotropy = 8): PBRAtlasSet {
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

  paintProceduralAtlasData(albedoC, aCtx, hCtx, rCtx, mCtx, eCtx, tileSize);

  // Publish live atlas canvas so inventory isometric 3D block icons use exact active textures
  cachedAtlasCanvas = albedoC;
  cachedTileSize = tileSize;
  notifyAtlasUpdate();

  // Compute genuine tangent-space Normal Map from Height Field using Sobel operator
  const hImg = hCtx.getImageData(0, 0, size, size);
  const nImg = nCtx.createImageData(size, size);
  const sampleH = (x: number, y: number) => {
    const cx3 = (x + size) % size;
    const cy3 = (y + size) % size;
    return hImg.data[(cy3 * size + cx3) * 4] / 255;
  };
  const strength = 4.2;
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
        notifyAtlasUpdate();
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
