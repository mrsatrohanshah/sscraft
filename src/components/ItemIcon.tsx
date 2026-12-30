import React, { useEffect, useMemo, useState } from 'react';
import { registry } from '../game/registry';
import { getAtlasPreviewCanvas, getAtlasVersion, subscribeAtlasUpdate } from '../game/textures';

interface ItemIconProps {
  itemKey: string;
  size?: number;
  className?: string;
}

// Module-level cache of rendered isometric 3D block data URLs keyed by `${atlasVersion}:${tileTop}:${tileSide}:${half}`
const isoCache = new Map<string, string>();
let lastCacheVersion = -1;

function ensureCacheVersion(ver: number) {
  if (ver !== lastCacheVersion) {
    isoCache.clear();
    lastCacheVersion = ver;
  }
}

function renderIsometricCubeUrl(tileTop: number, tileSide: number, isSlab = false): string | null {
  const atlas = getAtlasPreviewCanvas();
  if (!atlas) return null;
  const ver = getAtlasVersion();
  ensureCacheVersion(ver);

  const cacheKey = `${ver}:${tileTop}:${tileSide}:${isSlab ? 's' : 'c'}`;
  const cached = isoCache.get(cacheKey);
  if (cached) return cached;

  const { canvas: src, tileSize, gridSize } = atlas;
  const size = 64;
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  const drawFace = (
    tileIdx: number,
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
    shadeHex?: string,
    shadeAlpha = 0,
  ) => {
    const col = tileIdx % gridSize;
    const row = Math.floor(tileIdx / gridSize);
    ctx.save();
    ctx.transform(a, b, c, d, e, f);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, col * tileSize, row * tileSize, tileSize, tileSize, 0, 0, 1, 1);
    if (shadeHex && shadeAlpha > 0) {
      ctx.fillStyle = shadeHex;
      ctx.globalAlpha = shadeAlpha;
      ctx.fillRect(0, 0, 1, 1);
    }
    ctx.restore();
  };

  // Isometric diamond corners inside 64x64 canvas
  const w = 26;
  const h = 13;
  const cx = 32;
  const sideH = isSlab ? 15 : 28;
  const topY = isSlab ? 19 : 7;

  // Top face: unit square -> diamond (cx, topY), (cx+w, topY+h), (cx, topY+2h), (cx-w, topY+h)
  drawFace(tileTop, w, h, -w, h, cx, topY, '#ffffff', 0.08);
  // Left face: (cx-w, topY+h), (cx, topY+2h), (cx, topY+2h+sideH), (cx-w, topY+h+sideH)
  drawFace(tileSide, w, h, 0, sideH, cx - w, topY + h, '#000000', 0.14);
  // Right face: (cx, topY+2h), (cx+w, topY+h), (cx+w, topY+h+sideH), (cx, topY+2h+sideH)
  drawFace(tileSide, w, -h, 0, sideH, cx, topY + 2 * h, '#000000', 0.3);

  // Subtle crisp outer rim line for readability on dark inventory slots
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx + w, topY + h);
  ctx.lineTo(cx + w, topY + h + sideH);
  ctx.lineTo(cx, topY + 2 * h + sideH);
  ctx.lineTo(cx - w, topY + h + sideH);
  ctx.lineTo(cx - w, topY + h);
  ctx.closePath();
  ctx.stroke();

  const url = out.toDataURL('image/png');
  isoCache.set(cacheKey, url);
  return url;
}

// Helper for crisp 16x16 pixel-art SVG rectangles
type Px = [number, number, number, number, string];

function PixelSvg({ px, size, className }: { px: Px[]; size: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {px.map(([x, y, w, h, fill], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </svg>
  );
}

// Material palettes for tools, weapons & armor
const MAT_PALETTE: Record<string, { main: string; light: string; dark: string }> = {
  wooden: { main: '#b08249', light: '#d6aa6e', dark: '#6b4a25' },
  stone: { main: '#8e949b', light: '#bfc5cc', dark: '#54585e' },
  iron: { main: '#d8dee4', light: '#ffffff', dark: '#7c858f' },
  gold: { main: '#f5c73d', light: '#fff29c', dark: '#a87414' },
  diamond: { main: '#4ce4ee', light: '#c9feff', dark: '#178896' },
};

function getMaterialColors(key: string) {
  const prefix = key.split('_')[0];
  return MAT_PALETTE[prefix] ?? MAT_PALETTE.iron;
}

// Pixel sprite builders on a 16x16 grid
function buildPickaxe(m: { main: string; light: string; dark: string }): Px[] {
  return [
    // Stick handle
    [2, 13, 2, 1, '#5e3d1d'], [3, 12, 2, 1, '#8c6134'], [4, 11, 2, 1, '#5e3d1d'],
    [5, 10, 2, 1, '#8c6134'], [6, 9, 2, 1, '#5e3d1d'], [7, 8, 2, 1, '#8c6134'],
    [8, 7, 2, 1, '#5e3d1d'], [9, 6, 2, 1, '#8c6134'],
    // Head arch
    [4, 2, 6, 1, m.dark], [3, 3, 2, 1, m.dark], [10, 3, 2, 1, m.dark],
    [5, 3, 5, 1, m.light], [6, 4, 5, 1, m.main], [9, 5, 3, 1, m.main],
    [11, 5, 2, 2, m.main], [12, 7, 2, 3, m.main], [13, 9, 1, 2, m.dark],
    [11, 4, 2, 1, m.light], [12, 6, 1, 2, m.light], [10, 6, 2, 2, m.dark],
    [9, 4, 2, 2, m.dark],
  ];
}

function buildSword(m: { main: string; light: string; dark: string }): Px[] {
  return [
    // Blade diagonal
    [12, 1, 3, 3, m.main], [13, 1, 2, 2, m.light], [14, 1, 1, 1, m.light],
    [11, 3, 3, 2, m.main], [10, 4, 3, 2, m.main], [9, 5, 3, 2, m.main],
    [8, 6, 3, 2, m.main], [7, 7, 3, 2, m.main],
    [12, 2, 1, 1, m.light], [11, 3, 1, 1, m.light], [10, 4, 1, 1, m.light], [9, 5, 1, 1, m.light], [8, 6, 1, 1, m.light],
    [13, 4, 1, 1, m.dark], [12, 5, 1, 1, m.dark], [11, 6, 1, 1, m.dark], [10, 7, 1, 1, m.dark], [9, 8, 1, 1, m.dark],
    // Guard
    [4, 7, 2, 2, '#5c3d1e'], [5, 8, 2, 2, '#7d5529'], [6, 9, 2, 2, '#5c3d1e'],
    [7, 10, 2, 2, '#7d5529'], [8, 11, 2, 2, '#5c3d1e'],
    // Grip & Pommel
    [3, 10, 2, 2, '#8c6134'], [2, 11, 2, 2, '#5c3d1e'], [1, 13, 2, 2, m.dark], [2, 13, 1, 1, m.main],
  ];
}

function buildAxe(m: { main: string; light: string; dark: string }): Px[] {
  return [
    [2, 13, 2, 2, '#5e3d1d'], [3, 12, 2, 1, '#8c6134'], [4, 11, 2, 1, '#5e3d1d'],
    [5, 10, 2, 1, '#8c6134'], [6, 9, 2, 1, '#5e3d1d'], [7, 8, 2, 1, '#8c6134'],
    [8, 7, 2, 1, '#5e3d1d'], [9, 6, 2, 1, '#8c6134'], [10, 5, 2, 1, '#5e3d1d'],
    // Blade head
    [6, 2, 5, 1, m.dark], [5, 3, 7, 2, m.main], [4, 5, 5, 2, m.main],
    [5, 7, 3, 1, m.dark], [7, 3, 4, 1, m.light], [6, 4, 2, 2, m.light],
    [11, 3, 1, 3, m.dark], [10, 5, 2, 2, m.main],
  ];
}

function buildShovel(m: { main: string; light: string; dark: string }): Px[] {
  return [
    [2, 13, 2, 2, '#5e3d1d'], [3, 12, 2, 1, '#8c6134'], [4, 11, 2, 1, '#5e3d1d'],
    [5, 10, 2, 1, '#8c6134'], [6, 9, 2, 1, '#5e3d1d'], [7, 8, 2, 1, '#8c6134'],
    [8, 7, 2, 1, '#5e3d1d'],
    // Spade head
    [9, 2, 4, 1, m.dark], [8, 3, 5, 4, m.main], [10, 2, 3, 2, m.light],
    [9, 3, 2, 2, m.light], [9, 7, 4, 1, m.dark], [13, 3, 1, 3, m.dark],
  ];
}

function buildHoe(m: { main: string; light: string; dark: string }): Px[] {
  return [
    [2, 13, 2, 2, '#5e3d1d'], [3, 12, 2, 1, '#8c6134'], [4, 11, 2, 1, '#5e3d1d'],
    [5, 10, 2, 1, '#8c6134'], [6, 9, 2, 1, '#5e3d1d'], [7, 8, 2, 1, '#8c6134'],
    [8, 7, 2, 1, '#5e3d1d'], [9, 6, 2, 1, '#8c6134'],
    // Blade
    [4, 2, 6, 1, m.dark], [3, 3, 8, 2, m.main], [4, 3, 6, 1, m.light], [10, 4, 2, 2, m.dark],
  ];
}

function buildHelmet(m: { main: string; light: string; dark: string }): Px[] {
  return [
    [3, 3, 10, 1, m.dark], [2, 4, 12, 5, m.main], [3, 4, 10, 1, m.light],
    [3, 5, 3, 2, m.light], [2, 9, 3, 3, m.main], [11, 9, 3, 3, m.main],
    [5, 9, 6, 2, m.dark], [6, 7, 4, 2, '#11161c'], [2, 11, 12, 1, m.dark],
  ];
}

function buildChestplate(m: { main: string; light: string; dark: string }): Px[] {
  return [
    [1, 2, 4, 3, m.dark], [11, 2, 4, 3, m.dark], [2, 2, 3, 2, m.main], [11, 2, 3, 2, m.main],
    [2, 5, 12, 8, m.main], [4, 3, 2, 2, m.main], [10, 3, 2, 2, m.main],
    [6, 3, 4, 2, '#11161c'], [3, 5, 3, 2, m.light], [10, 5, 2, 2, m.light],
    [3, 12, 10, 2, m.dark], [5, 7, 6, 1, m.dark], [4, 10, 8, 1, m.light],
  ];
}

function buildLeggings(m: { main: string; light: string; dark: string }): Px[] {
  return [
    [3, 2, 10, 2, m.dark], [3, 3, 10, 2, m.main], [4, 3, 8, 1, m.light],
    [3, 5, 4, 9, m.main], [9, 5, 4, 9, m.main],
    [4, 6, 1, 6, m.light], [10, 6, 1, 6, m.light],
    [3, 13, 4, 1, m.dark], [9, 13, 4, 1, m.dark],
  ];
}

function buildBoots(m: { main: string; light: string; dark: string }): Px[] {
  return [
    [2, 6, 4, 6, m.main], [10, 6, 4, 6, m.main],
    [1, 11, 5, 3, m.dark], [10, 11, 5, 3, m.dark],
    [2, 10, 3, 2, m.light], [11, 10, 3, 2, m.light],
    [2, 6, 4, 1, m.light], [10, 6, 4, 1, m.light],
  ];
}

function buildIngot(main: string, light: string, dark: string): Px[] {
  return [
    [3, 5, 10, 1, dark], [2, 6, 12, 4, dark],
    [3, 6, 10, 3, main], [4, 6, 8, 1, light],
    [5, 7, 6, 1, light], [2, 9, 12, 2, dark],
    [3, 9, 10, 1, main], [3, 10, 10, 1, '#1a1e24'],
  ];
}

function buildPotion(liquid: string, glow: string): Px[] {
  return [
    // Cork
    [6, 1, 4, 2, '#9c6e3b'], [7, 1, 2, 1, '#c49256'],
    // Glass neck
    [5, 3, 6, 1, '#b8d4e3'], [6, 4, 4, 2, '#d8eef7'],
    [5, 4, 1, 2, '#9bb6c7'], [10, 4, 1, 2, '#9bb6c7'],
    // Flask body outline
    [4, 6, 8, 1, '#d8eef7'], [3, 7, 1, 6, '#b8d4e3'], [12, 7, 1, 6, '#b8d4e3'],
    [4, 13, 8, 1, '#8ea9ba'],
    // Glowing liquid
    [4, 7, 8, 6, liquid], [5, 8, 2, 3, glow], [6, 12, 5, 1, liquid],
    [4, 7, 8, 1, glow],
  ];
}

function buildSpawnEgg(base: string, spots: string): Px[] {
  return [
    [6, 2, 4, 1, base], [4, 3, 8, 2, base], [3, 5, 10, 6, base], [4, 11, 8, 2, base], [5, 13, 6, 1, '#11161c'],
    [5, 4, 2, 2, spots], [9, 6, 2, 2, spots], [4, 8, 2, 2, spots], [8, 10, 3, 2, spots], [6, 7, 1, 1, '#ffffff'],
  ];
}

const SPECIFIC_SPRITES: Record<string, Px[]> = {
  stick: [
    [11, 2, 2, 2, '#b08249'], [10, 3, 2, 2, '#8c6134'], [9, 4, 2, 2, '#694624'],
    [8, 5, 2, 2, '#b08249'], [7, 6, 2, 2, '#8c6134'], [6, 7, 2, 2, '#694624'],
    [5, 8, 2, 2, '#b08249'], [4, 9, 2, 2, '#8c6134'], [3, 10, 2, 2, '#694624'],
    [2, 11, 2, 2, '#8c6134'],
  ],
  coal: [
    [5, 3, 6, 2, '#2b2f36'], [3, 5, 10, 6, '#1f2226'], [4, 11, 8, 2, '#14161a'],
    [5, 5, 3, 2, '#4c525c'], [9, 7, 2, 2, '#3a3f47'], [4, 8, 2, 2, '#14161a'],
  ],
  raw_iron: [
    [4, 4, 8, 8, '#b5947a'], [5, 3, 5, 2, '#d8beaa'], [3, 6, 3, 4, '#8c6d56'],
    [6, 5, 4, 3, '#f0dac8'], [8, 8, 4, 3, '#7d5f4a'], [5, 11, 6, 2, '#6e523f'],
  ],
  raw_gold: [
    [4, 4, 8, 8, '#e6b235'], [5, 3, 5, 2, '#ffe885'], [3, 6, 3, 4, '#a87414'],
    [6, 5, 4, 3, '#fff5b8'], [8, 8, 4, 3, '#96630e'], [5, 11, 6, 2, '#7d510a'],
  ],
  iron_ingot: buildIngot('#d8dee4', '#ffffff', '#7c858f'),
  gold_ingot: buildIngot('#f5c73d', '#fff3a1', '#a87414'),
  diamond: [
    [6, 2, 4, 1, '#127a87'], [4, 3, 8, 2, '#38d9e6'], [3, 5, 10, 5, '#4ce4ee'],
    [4, 10, 8, 2, '#29b8c7'], [6, 12, 4, 2, '#127a87'],
    [5, 4, 3, 3, '#d6feff'], [8, 5, 2, 2, '#a8f8ff'], [6, 8, 2, 2, '#22a6b5'],
  ],
  emerald: [
    [6, 2, 4, 1, '#0e6935'], [4, 3, 8, 10, '#22cf70'], [5, 2, 6, 12, '#22cf70'],
    [5, 4, 2, 5, '#b8ffd6'], [8, 4, 2, 2, '#7ff5b0'], [9, 8, 2, 3, '#108244'],
    [5, 12, 6, 1, '#0e6935'],
  ],
  redstone: [
    [6, 3, 4, 2, '#ff5c5c'], [4, 5, 8, 5, '#e01f1f'], [3, 7, 10, 4, '#c41818'],
    [5, 11, 6, 2, '#8f0f0f'], [6, 6, 2, 2, '#ff9494'], [9, 8, 2, 2, '#ff6666'],
  ],
  quartz: [
    [5, 2, 4, 3, '#ffffff'], [3, 5, 10, 6, '#ebe4dc'], [4, 11, 8, 2, '#c9bfb4'],
    [5, 5, 2, 4, '#ffffff'], [9, 6, 2, 3, '#d6cec4'],
  ],
  slimeball: [
    [5, 3, 6, 2, '#82d660'], [3, 5, 10, 6, '#62bd42'], [4, 11, 8, 2, '#3d8726'],
    [5, 5, 2, 2, '#c9f5b5'], [9, 8, 2, 2, '#4ea333'],
  ],
  gunpowder: [
    [6, 4, 4, 2, '#6b7075'], [4, 6, 8, 4, '#4e5257'], [3, 9, 10, 3, '#383b40'],
    [6, 7, 2, 2, '#888e94'], [9, 9, 2, 1, '#757b80'],
  ],
  string: [
    [4, 2, 2, 4, '#edf2f5'], [5, 5, 5, 2, '#cfd6db'], [9, 6, 2, 4, '#edf2f5'],
    [4, 9, 6, 2, '#cfd6db'], [3, 10, 2, 4, '#edf2f5'], [11, 11, 2, 3, '#bcc4c9'],
  ],
  bone: [
    [11, 2, 3, 2, '#f2ede0'], [12, 3, 2, 3, '#d4cdc0'], [9, 4, 3, 3, '#e8e2d3'],
    [7, 6, 3, 3, '#f2ede0'], [5, 8, 3, 3, '#d4cdc0'], [3, 10, 3, 3, '#e8e2d3'],
    [2, 11, 2, 3, '#f2ede0'], [4, 12, 2, 2, '#c4bcb0'],
  ],
  wheat_seeds: [
    [4, 6, 2, 3, '#6ba346'], [7, 4, 2, 3, '#88bd5e'], [10, 6, 2, 3, '#528733'],
    [5, 10, 2, 3, '#88bd5e'], [9, 10, 2, 3, '#6ba346'],
  ],
  wheat: [
    [10, 2, 3, 3, '#f2ce5e'], [8, 4, 3, 3, '#d9ad3d'], [6, 6, 3, 3, '#f2ce5e'],
    [4, 8, 3, 3, '#c4962c'], [2, 10, 3, 3, '#a87d1e'], [9, 5, 2, 2, '#fff099'],
  ],
  ender_pearl: [
    [5, 2, 6, 1, '#0e4740'], [3, 3, 10, 10, '#136b5f'], [2, 5, 12, 6, '#177d6e'],
    [4, 4, 8, 8, '#1fa693'], [5, 5, 3, 3, '#75ffd9'], [6, 6, 1, 1, '#ffffff'],
    [8, 9, 3, 2, '#0b3d37'],
  ],
  blaze_powder: [
    [6, 2, 3, 3, '#fff099'], [4, 5, 8, 4, '#ffaa1c'], [3, 8, 10, 4, '#e66e14'],
    [5, 11, 6, 2, '#b8420c'], [7, 6, 2, 2, '#fff4b8'],
  ],
  nether_star: [
    [7, 1, 2, 14, '#fff7c2'], [1, 7, 14, 2, '#fff7c2'],
    [4, 4, 8, 8, '#c2f7ff'], [5, 5, 6, 6, '#ffffff'], [6, 6, 4, 4, '#7af0ff'],
  ],
  enchanted_book: [
    [3, 2, 10, 12, '#7d3ca3'], [2, 3, 2, 10, '#592878'], [12, 3, 2, 10, '#d9d1c0'],
    [4, 3, 8, 10, '#9c52c9'], [5, 5, 6, 1, '#f5d27a'], [5, 7, 4, 1, '#f5d27a'],
    [10, 9, 2, 4, '#d63939'],
  ],
  compass: [
    [5, 2, 6, 1, '#4e545c'], [3, 3, 10, 10, '#a8b0b8'], [2, 5, 12, 6, '#a8b0b8'],
    [4, 4, 8, 8, '#cfd6dc'], [5, 5, 6, 6, '#262b30'],
    [7, 5, 2, 3, '#e62e2e'], [7, 8, 2, 3, '#edf2f5'], [7, 7, 2, 2, '#ffd04d'],
  ],
  apple: [
    [7, 2, 2, 2, '#5e3d1d'], [9, 2, 2, 1, '#5ca843'],
    [4, 4, 8, 2, '#d92b2b'], [3, 6, 10, 5, '#c42323'], [4, 11, 8, 2, '#991818'],
    [5, 5, 2, 3, '#ff6e66'],
  ],
  golden_apple: [
    [7, 2, 2, 2, '#5e3d1d'], [9, 2, 2, 1, '#5ca843'],
    [4, 4, 8, 2, '#f5c73d'], [3, 6, 10, 5, '#e6b22e'], [4, 11, 8, 2, '#b57b12'],
    [5, 5, 2, 3, '#fff7b8'],
  ],
  bread: [
    [3, 5, 10, 2, '#e0a952'], [2, 7, 12, 4, '#c48635'], [3, 11, 10, 1, '#8c5a1c'],
    [5, 6, 2, 1, '#f2ca7e'], [9, 6, 2, 1, '#f2ca7e'],
  ],
  raw_porkchop: [
    [3, 5, 10, 6, '#e88b86'], [4, 4, 8, 8, '#f0a5a0'], [6, 6, 5, 4, '#d15a56'],
    [5, 5, 2, 2, '#ffd4d1'], [3, 10, 10, 1, '#bd645e'],
  ],
  cooked_porkchop: [
    [3, 5, 10, 6, '#ad6b42'], [4, 4, 8, 8, '#c98457'], [6, 6, 5, 4, '#7d4626'],
    [5, 5, 2, 2, '#e3a87b'], [3, 10, 10, 1, '#61341a'],
  ],
  raw_fish: [
    [2, 7, 2, 3, '#89a3b5'], [4, 5, 8, 6, '#a8c2d4'], [12, 6, 2, 4, '#7b97ab'],
    [6, 4, 3, 1, '#6d8799'], [10, 7, 1, 1, '#1a1e24'], [5, 7, 4, 1, '#d2e4f0'],
  ],
  rotten_flesh: [
    [3, 5, 10, 6, '#8f4736'], [4, 4, 8, 8, '#733528'], [6, 6, 3, 3, '#698548'],
    [10, 7, 2, 2, '#a85a45'],
  ],
  fishing_rod: [
    [2, 13, 2, 2, '#5e3d1d'], [3, 12, 2, 1, '#8c6134'], [4, 11, 2, 1, '#5e3d1d'],
    [5, 10, 2, 1, '#8c6134'], [6, 9, 2, 1, '#5e3d1d'], [7, 8, 2, 1, '#8c6134'],
    [8, 7, 2, 1, '#5e3d1d'], [9, 5, 2, 2, '#8c6134'], [10, 3, 2, 2, '#694624'],
    // Fishing line & bobber
    [12, 4, 1, 7, '#dfe6eb'], [11, 11, 3, 2, '#e03131'], [11, 13, 3, 1, '#edf2f5'],
  ],
  shield: [
    [3, 2, 10, 11, '#9c6e3b'], [4, 13, 8, 1, '#694624'],
    [3, 2, 10, 1, '#cfd6dc'], [3, 2, 1, 11, '#cfd6dc'], [12, 2, 1, 11, '#cfd6dc'],
    [4, 12, 8, 1, '#8e969e'], [6, 6, 4, 4, '#cfd6dc'], [7, 7, 2, 2, '#7d858f'],
  ],
  torch: [
    [6, 1, 4, 4, '#ffca3a'], [7, 2, 2, 2, '#fff7c2'], [6, 5, 4, 1, '#ff7b1c'],
    [7, 6, 2, 9, '#8f6235'], [7, 9, 2, 1, '#5c3c1d'], [7, 12, 2, 1, '#5c3c1d'],
  ],
  redstone_torch: [
    [6, 1, 4, 4, '#ff2626'], [7, 2, 2, 2, '#ffc4c4'], [6, 5, 4, 1, '#a80f0f'],
    [7, 6, 2, 9, '#8f6235'], [7, 9, 2, 1, '#5c3c1d'],
  ],
  lantern: [
    [6, 1, 4, 1, '#383f47'], [7, 2, 2, 2, '#4e5661'],
    [4, 4, 8, 2, '#2d343d'], [4, 6, 8, 6, '#383f47'],
    [5, 7, 6, 4, '#ffca3a'], [6, 8, 4, 2, '#fff4b8'],
    [4, 12, 8, 2, '#2d343d'],
  ],
  door: [
    [4, 1, 8, 14, '#8d6134'], [5, 2, 6, 12, '#a87846'],
    [5, 3, 2, 3, '#a4d4e8'], [9, 3, 2, 3, '#a4d4e8'],
    [5, 8, 2, 4, '#6e4923'], [9, 8, 2, 4, '#6e4923'],
    [10, 7, 1, 1, '#f5c73d'],
  ],
  oak_trapdoor: [
    [2, 2, 12, 12, '#8d6134'], [3, 3, 10, 10, '#a87846'],
    [4, 4, 3, 3, '#3b2410'], [9, 4, 3, 3, '#3b2410'],
    [4, 9, 3, 3, '#3b2410'], [9, 9, 3, 3, '#3b2410'],
  ],
  bed: [
    [2, 6, 12, 6, '#c93838'], [2, 6, 4, 4, '#f0ece1'], [2, 10, 12, 2, '#9c2222'],
    [2, 12, 12, 2, '#9c6e3b'], [2, 14, 2, 1, '#694624'], [12, 14, 2, 1, '#694624'],
  ],
  oak_sign: [
    [2, 3, 12, 7, '#bd8e52'], [3, 4, 10, 5, '#c99c62'],
    [4, 5, 8, 1, '#7a5429'], [4, 7, 6, 1, '#7a5429'], [7, 10, 2, 5, '#7a5429'],
  ],
  banner_red: [
    [4, 2, 8, 10, '#b82c2c'], [5, 3, 6, 8, '#d43b3b'], [4, 1, 8, 1, '#8c6134'],
    [7, 12, 2, 3, '#694624'],
  ],
  oak_fence: [
    [3, 2, 2, 12, '#b08249'], [11, 2, 2, 12, '#b08249'],
    [2, 5, 12, 2, '#946738'], [2, 10, 12, 2, '#946738'],
  ],
  stone_wall: [
    [3, 3, 10, 11, '#787d82'], [3, 3, 4, 4, '#a2a7ad'], [9, 3, 4, 4, '#8c9196'],
    [4, 8, 8, 5, '#94999e'], [3, 7, 10, 1, '#4c5055'],
  ],
  rail: [
    [4, 2, 2, 12, '#9ea6ad'], [10, 2, 2, 12, '#9ea6ad'],
    [2, 3, 12, 2, '#8c6134'], [2, 7, 12, 2, '#8c6134'], [2, 11, 12, 2, '#8c6134'],
    [4, 2, 1, 12, '#dce3e8'], [10, 2, 1, 12, '#dce3e8'],
  ],
  powered_rail: [
    [4, 2, 2, 12, '#f5c73d'], [10, 2, 2, 12, '#f5c73d'],
    [2, 3, 12, 2, '#8c6134'], [2, 7, 12, 2, '#8c6134'], [2, 11, 12, 2, '#8c6134'],
    [7, 4, 2, 8, '#e62424'],
  ],
  detector_rail: [
    [4, 2, 2, 12, '#9ea6ad'], [10, 2, 2, 12, '#9ea6ad'],
    [2, 3, 12, 2, '#8c6134'], [2, 11, 12, 2, '#8c6134'],
    [5, 6, 6, 4, '#c42929'], [6, 7, 4, 2, '#ff6e6e'],
  ],
  repeater: [
    [2, 10, 12, 4, '#8a8680'], [3, 10, 10, 1, '#b5b0a8'],
    [4, 5, 2, 5, '#e62424'], [10, 5, 2, 5, '#e62424'],
    [4, 4, 2, 2, '#ff8f8f'], [10, 4, 2, 2, '#ff8f8f'], [6, 10, 4, 1, '#595550'],
  ],
  comparator: [
    [2, 10, 12, 4, '#b5b0a8'], [4, 5, 2, 5, '#e62424'], [10, 5, 2, 5, '#e62424'],
    [7, 4, 2, 6, '#e62424'], [7, 3, 2, 2, '#ff9e9e'],
  ],
  lever: [
    [5, 11, 6, 3, '#787c82'], [6, 11, 4, 1, '#a2a7ad'],
    [7, 6, 2, 6, '#8c6134'], [9, 3, 2, 4, '#8c6134'], [10, 2, 2, 2, '#b08249'],
  ],
  anvil: [
    [2, 3, 12, 4, '#4e545c'], [3, 3, 10, 1, '#7a828c'],
    [5, 7, 6, 3, '#383d42'], [3, 10, 10, 3, '#454a52'], [2, 12, 12, 2, '#282b30'],
  ],
  brewing_stand: [
    [3, 12, 10, 2, '#787c82'], [7, 2, 2, 11, '#f5c73d'],
    [4, 5, 3, 2, '#d49d2a'], [9, 5, 3, 2, '#d49d2a'],
    [3, 7, 3, 3, '#e04f6b'], [10, 7, 3, 3, '#58b4e3'],
  ],
  flower_red: [
    [6, 3, 4, 4, '#d92b2b'], [7, 4, 2, 2, '#261f24'], [6, 2, 2, 2, '#ff6659'],
    [7, 7, 2, 7, '#3e8734'], [5, 10, 2, 1, '#3e8734'], [9, 9, 2, 1, '#3e8734'],
  ],
  flower_yellow: [
    [6, 3, 4, 4, '#f7c925'], [6, 2, 3, 2, '#fff08a'],
    [7, 7, 2, 7, '#438f38'], [5, 10, 2, 1, '#438f38'], [9, 9, 2, 1, '#438f38'],
  ],
  tall_grass: [
    [3, 5, 2, 9, '#5ea148'], [6, 3, 2, 11, '#7ec958'], [9, 6, 2, 8, '#468236'],
    [12, 8, 2, 6, '#69b34b'], [5, 12, 6, 2, '#3d702e'],
  ],
  wheat_crop: [
    [3, 6, 2, 8, '#c9a638'], [6, 3, 2, 11, '#f0cc52'], [9, 5, 2, 9, '#d6b03e'],
    [12, 7, 2, 7, '#b59028'], [4, 12, 8, 2, '#8c6d1b'],
  ],
  potion_healing: buildPotion('#e04f6b', '#ffc2d1'),
  potion_speed: buildPotion('#58b4e3', '#d6f2ff'),
  potion_strength: buildPotion('#c43e3e', '#ffb8b8'),
  potion_night_vision: buildPotion('#3b4cc4', '#b8c4ff'),
  potion_fire_res: buildPotion('#eb8c34', '#ffe1b8'),
  spawn_villager: buildSpawnEgg('#8f6538', '#33c778'),
  spawn_pig: buildSpawnEgg('#e8a2a8', '#c96f77'),
  spawn_cow: buildSpawnEgg('#5c4636', '#d8dee4'),
  spawn_golem: buildSpawnEgg('#d7dce0', '#4d8b3f'),
  spawn_dragon: buildSpawnEgg('#2b1e3b', '#b86be0'),
};

function getSpritePixels(key: string): Px[] | null {
  if (SPECIFIC_SPRITES[key]) return SPECIFIC_SPRITES[key];
  if (key.endsWith('_pickaxe')) return buildPickaxe(getMaterialColors(key));
  if (key.endsWith('_sword')) return buildSword(getMaterialColors(key));
  if (key.endsWith('_axe')) return buildAxe(getMaterialColors(key));
  if (key.endsWith('_shovel')) return buildShovel(getMaterialColors(key));
  if (key.endsWith('_hoe')) return buildHoe(getMaterialColors(key));
  if (key.endsWith('_helmet')) return buildHelmet(getMaterialColors(key));
  if (key.endsWith('_chestplate')) return buildChestplate(getMaterialColors(key));
  if (key.endsWith('_leggings')) return buildLeggings(getMaterialColors(key));
  if (key.endsWith('_boots')) return buildBoots(getMaterialColors(key));
  return null;
}

// Block keys that look much clearer as 2D pixel sprites instead of isometric cubes
const PREFER_SPRITE_BLOCK_KEYS = new Set([
  'torch',
  'redstone_torch',
  'lantern',
  'door',
  'oak_trapdoor',
  'bed',
  'oak_sign',
  'banner_red',
  'oak_fence',
  'stone_wall',
  'rail',
  'powered_rail',
  'detector_rail',
  'repeater',
  'comparator',
  'lever',
  'anvil',
  'brewing_stand',
  'flower_red',
  'flower_yellow',
  'tall_grass',
  'wheat_crop',
  'redstone',
]);

export const ItemIcon: React.FC<ItemIconProps> = ({ itemKey, size = 28, className = '' }) => {
  const [atlasVer, setAtlasVer] = useState(() => getAtlasVersion());

  useEffect(() => {
    return subscribeAtlasUpdate(() => setAtlasVer(getAtlasVersion()));
  }, []);

  const content = useMemo(() => {
    // 1. Dedicated crisp pixel-art sprite for tools, weapons, armor, food, potions, eggs, special items
    const sprite = getSpritePixels(itemKey);
    if (sprite && (PREFER_SPRITE_BLOCK_KEYS.has(itemKey) || !registry.getBlockByKey(itemKey))) {
      return { kind: 'svg' as const, px: sprite };
    }

    // 2. Real isometric 3D textured block cube pulled straight from the active PBR texture atlas!
    const block = registry.getBlockByKey(itemKey);
    if (block && block.id > 0) {
      const isSlab = block.shape === 'slab';
      const url = renderIsometricCubeUrl(block.tileTop, block.tileSide, isSlab);
      if (url) {
        return { kind: 'img' as const, url };
      }
    }

    // 3. Fallback to sprite or beveled gem icon (never blank!)
    if (sprite) return { kind: 'svg' as const, px: sprite };
    const item = registry.getItem(itemKey);
    const col = item?.color ?? '#64748b';
    const acc = item?.accent ?? col;
    return {
      kind: 'svg' as const,
      px: [
        [3, 3, 10, 10, '#1e242b'],
        [4, 4, 8, 8, col],
        [4, 4, 8, 2, acc],
        [4, 4, 2, 6, acc],
      ] as Px[],
    };
  }, [itemKey, atlasVer]);

  if (content.kind === 'img') {
    return (
      <img
        src={content.url}
        width={size}
        height={size}
        alt=""
        draggable={false}
        className={`select-none pointer-events-none ${className}`}
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }

  return (
    <PixelSvg
      px={content.px}
      size={size}
      className={`select-none pointer-events-none ${className}`}
    />
  );
};
