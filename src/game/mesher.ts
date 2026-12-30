import * as THREE from 'three';
import { BLOCK_ID, registry } from './registry';
import { getTileUV } from './textures';
import { CHUNK_HEIGHT, CHUNK_SIZE } from './worldGen';

export interface ChunkMeshes {
  solid: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
  cutout: THREE.BufferGeometry | null;
}

interface GeomBuilder {
  pos: number[];
  norm: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

function makeBuilder(): GeomBuilder {
  return { pos: [], norm: [], uv: [], col: [], idx: [] };
}

function pushQuad(
  b: GeomBuilder,
  v0: [number, number, number],
  v1: [number, number, number],
  v2: [number, number, number],
  v3: [number, number, number],
  nx: number,
  ny: number,
  nz: number,
  tileIndex: number,
  ao0: number,
  ao1: number,
  ao2: number,
  ao3: number,
  tintR = 1,
  tintG = 1,
  tintB = 1,
  faceShade = 1,
) {
  const base = b.pos.length / 3;
  const [u0, vv0, u1, vv1] = getTileUV(tileIndex);

  b.pos.push(...v0, ...v1, ...v2, ...v3);
  for (let i = 0; i < 4; i++) b.norm.push(nx, ny, nz);
  b.uv.push(u0, vv0, u1, vv0, u1, vv1, u0, vv1);

  const aos = [ao0, ao1, ao2, ao3];
  for (let i = 0; i < 4; i++) {
    const s = faceShade * aos[i];
    b.col.push(tintR * s, tintG * s, tintB * s);
  }

  // Flip quad diagonal to eliminate interpolation artifacts on ambient occlusion corners
  if (ao0 + ao2 > ao1 + ao3) {
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  } else {
    b.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
  }
}

function toGeometry(b: GeomBuilder): THREE.BufferGeometry | null {
  if (b.idx.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  geo.setIndex(b.idx);
  geo.computeBoundingSphere();
  return geo;
}

const FACES: {
  dir: [number, number, number];
  shade: number;
  corners: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
  aoOffsets: [[number, number, number], [number, number, number], [number, number, number]][];
  role: 'top' | 'bottom' | 'side';
}[] = [
  // +Y Top
  {
    dir: [0, 1, 0],
    shade: 1.0,
    role: 'top',
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    aoOffsets: [
      [[-1, 1, 0], [0, 1, 1], [-1, 1, 1]],
      [[1, 1, 0], [0, 1, 1], [1, 1, 1]],
      [[1, 1, 0], [0, 1, -1], [1, 1, -1]],
      [[-1, 1, 0], [0, 1, -1], [-1, 1, -1]],
    ],
  },
  // -Y Bottom
  {
    dir: [0, -1, 0],
    shade: 0.62,
    role: 'bottom',
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    aoOffsets: [
      [[-1, -1, 0], [0, -1, -1], [-1, -1, -1]],
      [[1, -1, 0], [0, -1, -1], [1, -1, -1]],
      [[1, -1, 0], [0, -1, 1], [1, -1, 1]],
      [[-1, -1, 0], [0, -1, 1], [-1, -1, 1]],
    ],
  },
  // +X East
  {
    dir: [1, 0, 0],
    shade: 0.84,
    role: 'side',
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    aoOffsets: [
      [[1, -1, 0], [1, 0, 1], [1, -1, 1]],
      [[1, -1, 0], [1, 0, -1], [1, -1, -1]],
      [[1, 1, 0], [1, 0, -1], [1, 1, -1]],
      [[1, 1, 0], [1, 0, 1], [1, 1, 1]],
    ],
  },
  // -X West
  {
    dir: [-1, 0, 0],
    shade: 0.78,
    role: 'side',
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    aoOffsets: [
      [[-1, -1, 0], [-1, 0, -1], [-1, -1, -1]],
      [[-1, -1, 0], [-1, 0, 1], [-1, -1, 1]],
      [[-1, 1, 0], [-1, 0, 1], [-1, 1, 1]],
      [[-1, 1, 0], [-1, 0, -1], [-1, 1, -1]],
    ],
  },
  // +Z South
  {
    dir: [0, 0, 1],
    shade: 0.91,
    role: 'side',
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    aoOffsets: [
      [[-1, 0, 1], [0, -1, 1], [-1, -1, 1]],
      [[1, 0, 1], [0, -1, 1], [1, -1, 1]],
      [[1, 0, 1], [0, 1, 1], [1, 1, 1]],
      [[-1, 0, 1], [0, 1, 1], [-1, 1, 1]],
    ],
  },
  // -Z North
  {
    dir: [0, 0, -1],
    shade: 0.74,
    role: 'side',
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    aoOffsets: [
      [[1, 0, -1], [0, -1, -1], [1, -1, -1]],
      [[-1, 0, -1], [0, -1, -1], [-1, -1, -1]],
      [[-1, 0, -1], [0, 1, -1], [-1, 1, -1]],
      [[1, 0, -1], [0, 1, -1], [1, 1, -1]],
    ],
  },
];

const AO_CURVE = [1.0, 0.78, 0.58, 0.42];

function vertexAO(side1: number, side2: number, corner: number): number {
  if (side1 && side2) return AO_CURVE[3];
  return AO_CURVE[side1 + side2 + corner];
}

export function buildChunkMeshes(
  cx: number,
  cz: number,
  getWorldBlock: (wx: number, wy: number, wz: number) => number,
  useAO = true,
): ChunkMeshes {
  const solid = makeBuilder();
  const water = makeBuilder();
  const cutout = makeBuilder();

  const ox = cx * CHUNK_SIZE;
  const oz = cz * CHUNK_SIZE;

  const isOccluder = (wx: number, wy: number, wz: number): number => {
    const id = getWorldBlock(wx, wy, wz);
    if (id === 0) return 0;
    const def = registry.getBlock(id);
    return def.solid && !def.transparent ? 1 : 0;
  };

  const pushBox = (
    b: GeomBuilder,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    tTop: number,
    tSide: number,
    tBot = tSide,
    tint = 1.0,
  ) => {
    pushQuad(b, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, tTop, 1, 1, 1, 1, tint, tint, tint, 1.0);
    pushQuad(b, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, tBot, 1, 1, 1, 1, tint, tint, tint, 0.68);
    pushQuad(b, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, tSide, 1, 1, 1, 1, tint, tint, tint, 0.86);
    pushQuad(b, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, tSide, 1, 1, 1, 1, tint, tint, tint, 0.8);
    pushQuad(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, tSide, 1, 1, 1, 1, tint, tint, tint, 0.94);
    pushQuad(b, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, tSide, 1, 1, 1, 1, tint, tint, tint, 0.76);
  };

  const connectsTo = (wx: number, wy: number, wz: number): boolean => {
    const nid = getWorldBlock(wx, wy, wz);
    if (nid === 0) return false;
    const nd = registry.getBlock(nid);
    return (nd.solid && !nd.transparent) || nd.shape === 'fence' || nd.shape === 'wall';
  };

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = ox + lx;
        const wz = oz + lz;
        const id = getWorldBlock(wx, y, wz);
        if (id === BLOCK_ID.AIR) continue;

        const def = registry.getBlock(id);

        // Cross-billboard plants (flowers, tall grass, crops)
        if (def.shape === 'cross') {
          const tile = def.tileSide;
          const x0 = lx + 0.15;
          const x1 = lx + 0.85;
          const z0 = lz + 0.15;
          const z1 = lz + 0.85;
          pushQuad(cutout, [x0, y, z0], [x1, y, z1], [x1, y + 0.85, z1], [x0, y + 0.85, z0], 0.7, 0.3, -0.7, tile, 1, 1, 1, 1, 1, 1, 1, 0.96);
          pushQuad(cutout, [x1, y, z1], [x0, y, z0], [x0, y + 0.85, z0], [x1, y + 0.85, z1], -0.7, 0.3, 0.7, tile, 1, 1, 1, 1, 1, 1, 1, 0.96);
          pushQuad(cutout, [x1, y, z0], [x0, y, z1], [x0, y + 0.85, z1], [x1, y + 0.85, z0], 0.7, 0.3, 0.7, tile, 1, 1, 1, 1, 1, 1, 1, 0.92);
          pushQuad(cutout, [x0, y, z1], [x1, y, z0], [x1, y + 0.85, z0], [x0, y + 0.85, z1], -0.7, 0.3, -0.7, tile, 1, 1, 1, 1, 1, 1, 1, 0.92);
          continue;
        }

        // Real 2-block-tall hinged Door (closed flush on front edge, open swung 90° against left wall)
        if (def.shape === 'door') {
          pushBox(solid, lx, y, lz + 0.82, lx + 1, y + 1, lz + 1.0, def.tileTop, def.tileSide, def.tileBottom);
          continue;
        }
        if (def.shape === 'door_open') {
          pushBox(solid, lx, y, lz, lx + 0.18, y + 1, lz + 1.0, def.tileTop, def.tileSide, def.tileBottom);
          continue;
        }

        // Trapdoor (closed horizontal hatch vs open vertical wall hatch)
        if (def.shape === 'trapdoor') {
          pushBox(solid, lx, y, lz, lx + 1, y + 0.18, lz + 1, def.tileTop, def.tileSide, def.tileBottom);
          continue;
        }
        if (def.shape === 'trapdoor_open') {
          pushBox(solid, lx, y, lz, lx + 1, y + 1, lz + 0.18, def.tileSide, def.tileTop, def.tileSide);
          continue;
        }

        // True Minecraft L-shaped Stairs
        if (def.shape === 'stairs') {
          pushBox(solid, lx, y, lz, lx + 1, y + 0.5, lz + 1, def.tileTop, def.tileSide, def.tileBottom);
          pushBox(solid, lx, y + 0.5, lz, lx + 1, y + 1.0, lz + 0.5, def.tileTop, def.tileSide, def.tileBottom);
          continue;
        }

        // Auto-connecting Fence Posts & Stone Walls
        if (def.shape === 'fence' || def.shape === 'wall') {
          const r = def.shape === 'wall' ? 0.25 : 0.13;
          pushBox(solid, lx + 0.5 - r, y, lz + 0.5 - r, lx + 0.5 + r, y + 1.0, lz + 0.5 + r, def.tileTop, def.tileSide, def.tileBottom);
          const railW = def.shape === 'wall' ? 0.18 : 0.06;
          const lowY = def.shape === 'wall' ? 0.0 : 0.36;
          const highY = def.shape === 'wall' ? 0.8 : 0.52;
          if (connectsTo(wx + 1, y, wz)) {
            pushBox(solid, lx + 0.5, y + lowY, lz + 0.5 - railW, lx + 1, y + highY, lz + 0.5 + railW, def.tileTop, def.tileSide, def.tileBottom);
            if (def.shape === 'fence') pushBox(solid, lx + 0.5, y + 0.72, lz + 0.5 - railW, lx + 1, y + 0.88, lz + 0.5 + railW, def.tileTop, def.tileSide, def.tileBottom);
          }
          if (connectsTo(wx - 1, y, wz)) {
            pushBox(solid, lx, y + lowY, lz + 0.5 - railW, lx + 0.5, y + highY, lz + 0.5 + railW, def.tileTop, def.tileSide, def.tileBottom);
            if (def.shape === 'fence') pushBox(solid, lx, y + 0.72, lz + 0.5 - railW, lx + 0.5, y + 0.88, lz + 0.5 + railW, def.tileTop, def.tileSide, def.tileBottom);
          }
          if (connectsTo(wx, y, wz + 1)) {
            pushBox(solid, lx + 0.5 - railW, y + lowY, lz + 0.5, lx + 0.5 + railW, y + highY, lz + 1, def.tileTop, def.tileSide, def.tileBottom);
            if (def.shape === 'fence') pushBox(solid, lx + 0.5 - railW, y + 0.72, lz + 0.5, lx + 0.5 + railW, y + 0.88, lz + 1, def.tileTop, def.tileSide, def.tileBottom);
          }
          if (connectsTo(wx, y, wz - 1)) {
            pushBox(solid, lx + 0.5 - railW, y + lowY, lz, lx + 0.5 + railW, y + highY, lz + 0.5, def.tileTop, def.tileSide, def.tileBottom);
            if (def.shape === 'fence') pushBox(solid, lx + 0.5 - railW, y + 0.72, lz, lx + 0.5 + railW, y + 0.88, lz + 0.5, def.tileTop, def.tileSide, def.tileBottom);
          }
          continue;
        }

        // Red Bed with 4 wooden legs, oak frame, red quilt, and white pillow
        if (def.shape === 'bed') {
          // 4 wooden legs
          pushBox(solid, lx + 0.04, y, lz + 0.04, lx + 0.2, y + 0.22, lz + 0.2, 9, 9);
          pushBox(solid, lx + 0.8, y, lz + 0.04, lx + 0.96, y + 0.22, lz + 0.2, 9, 9);
          pushBox(solid, lx + 0.04, y, lz + 0.8, lx + 0.2, y + 0.22, lz + 0.96, 9, 9);
          pushBox(solid, lx + 0.8, y, lz + 0.8, lx + 0.96, y + 0.22, lz + 0.96, 9, 9);
          // Oak frame base
          pushBox(solid, lx + 0.02, y + 0.2, lz + 0.02, lx + 0.98, y + 0.36, lz + 0.98, 9, 9);
          // Red wool mattress quilt (tile 83)
          pushBox(solid, lx + 0.02, y + 0.36, lz + 0.28, lx + 0.98, y + 0.56, lz + 0.98, 83, 83);
          // White pillow at head (tile 84)
          pushBox(solid, lx + 0.04, y + 0.36, lz + 0.04, lx + 0.96, y + 0.62, lz + 0.3, 84, 84);
          continue;
        }

        // Signpost & Crimson Banner
        if (def.shape === 'sign') {
          pushBox(solid, lx + 0.45, y, lz + 0.45, lx + 0.55, y + 0.58, lz + 0.55, 9, 9);
          pushBox(solid, lx + 0.08, y + 0.48, lz + 0.43, lx + 0.92, y + 0.92, lz + 0.57, 9, 9);
          continue;
        }
        if (def.shape === 'banner') {
          pushBox(solid, lx + 0.46, y, lz + 0.46, lx + 0.54, y + 1.0, lz + 0.54, 9, 9);
          pushBox(solid, lx + 0.18, y + 0.25, lz + 0.41, lx + 0.82, y + 0.96, lz + 0.46, 83, 83);
          continue;
        }

        // Rails (wooden crossties + steel/gold/redstone twin rails)
        if (def.shape === 'rail') {
          const tRail = def.tileSide;
          pushBox(solid, lx + 0.12, y, lz + 0.14, lx + 0.88, y + 0.05, lz + 0.26, 9, 9);
          pushBox(solid, lx + 0.12, y, lz + 0.44, lx + 0.88, y + 0.05, lz + 0.56, 9, 9);
          pushBox(solid, lx + 0.12, y, lz + 0.74, lx + 0.88, y + 0.05, lz + 0.86, 9, 9);
          pushBox(solid, lx + 0.18, y + 0.05, lz, lx + 0.28, y + 0.11, lz + 1, tRail, tRail);
          pushBox(solid, lx + 0.72, y + 0.05, lz, lx + 0.82, y + 0.11, lz + 1, tRail, tRail);
          continue;
        }

        // Torches, Lanterns, Brewing Stand, Levers (ON/OFF visibly tilted!)
        if (def.shape === 'torch') {
          if (def.key === 'lantern') {
            pushBox(solid, lx + 0.28, y, lz + 0.28, lx + 0.72, y + 0.08, lz + 0.72, 25, 25, 25, 0.35);
            pushBox(solid, lx + 0.31, y + 0.08, lz + 0.31, lx + 0.69, y + 0.48, lz + 0.69, def.tileSide, def.tileSide);
            pushBox(solid, lx + 0.28, y + 0.48, lz + 0.28, lx + 0.72, y + 0.58, lz + 0.72, 25, 25, 25, 0.35);
            pushBox(solid, lx + 0.44, y + 0.58, lz + 0.44, lx + 0.56, y + 0.78, lz + 0.56, 25, 25, 25, 0.3);
          } else if (def.key === 'brewing_stand') {
            pushBox(solid, lx + 0.2, y, lz + 0.2, lx + 0.8, y + 0.12, lz + 0.8, 4, 4);
            pushBox(solid, lx + 0.44, y + 0.12, lz + 0.44, lx + 0.56, y + 0.85, lz + 0.56, 26, 26);
          } else {
            // Crisp glowing torch stick
            const isRed = def.key === 'redstone_torch';
            pushBox(solid, lx + 0.43, y, lz + 0.43, lx + 0.57, y + 0.52, lz + 0.57, 9, 9);
            pushBox(solid, lx + 0.41, y + 0.52, lz + 0.41, lx + 0.59, y + 0.7, lz + 0.59, isRed ? 52 : 29, isRed ? 52 : 29);
          }
          continue;
        }
        if (def.shape === 'lever' || def.shape === 'lever_on') {
          const isOn = def.shape === 'lever_on';
          pushBox(solid, lx + 0.28, y, lz + 0.22, lx + 0.72, y + 0.16, lz + 0.78, 4, 4);
          if (isOn) {
            pushBox(solid, lx + 0.44, y + 0.14, lz + 0.24, lx + 0.56, y + 0.56, lz + 0.36, 52, 9);
          } else {
            pushBox(solid, lx + 0.44, y + 0.14, lz + 0.62, lx + 0.56, y + 0.56, lz + 0.74, 9, 9);
          }
          continue;
        }

        // Flat redstone wire, button, pressure plate
        if (def.shape === 'flat') {
          if (def.key === 'button') {
            pushBox(solid, lx + 0.31, y, lz + 0.36, lx + 0.69, y + 0.14, lz + 0.64, def.tileTop, def.tileSide);
          } else if (def.key === 'pressure_plate') {
            pushBox(solid, lx + 0.08, y, lz + 0.08, lx + 0.92, y + 0.07, lz + 0.92, def.tileTop, def.tileSide);
          } else {
            pushQuad(cutout, [lx + 0.05, y + 0.03, lz + 0.95], [lx + 0.95, y + 0.03, lz + 0.95], [lx + 0.95, y + 0.03, lz + 0.05], [lx + 0.05, y + 0.03, lz + 0.05], 0, 1, 0, def.tileTop, 1, 1, 1, 1);
          }
          continue;
        }

        // Half-slab / cubes / liquids
        const isSlab = def.shape === 'slab';
        const minX = 0;
        const maxX = 1;
        const minZ = 0;
        const maxZ = 1;
        const maxY = isSlab ? 0.5 : id === BLOCK_ID.WATER || id === BLOCK_ID.LAVA ? 0.88 : 1.0;

        const target = id === BLOCK_ID.WATER || id === BLOCK_ID.GLASS || id === BLOCK_ID.ICE
          ? water
          : def.key === 'oak_leaves' || def.key === 'spruce_leaves'
            ? cutout
            : solid;

        for (const face of FACES) {
          const [dx, dy, dz] = face.dir;
          const nid = getWorldBlock(wx + dx, y + dy, wz + dz);
          const nDef = registry.getBlock(nid);

          if (!isSlab) {
            if (id === BLOCK_ID.WATER || id === BLOCK_ID.LAVA) {
              if (nid === id) continue;
              if (dy !== 1 && nDef.solid && !nDef.transparent) continue;
            } else if (def.transparent) {
              if (nid === id) continue;
              if (nDef.solid && !nDef.transparent) continue;
            } else {
              if (nDef.solid && !nDef.transparent) continue;
            }
          }

          const tile = face.role === 'top' ? def.tileTop : face.role === 'bottom' ? def.tileBottom : def.tileSide;
          const c0: [number, number, number] = [
            lx + (face.corners[0][0] ? maxX : minX),
            y + (face.corners[0][1] ? maxY : 0),
            lz + (face.corners[0][2] ? maxZ : minZ),
          ];
          const c1: [number, number, number] = [
            lx + (face.corners[1][0] ? maxX : minX),
            y + (face.corners[1][1] ? maxY : 0),
            lz + (face.corners[1][2] ? maxZ : minZ),
          ];
          const c2: [number, number, number] = [
            lx + (face.corners[2][0] ? maxX : minX),
            y + (face.corners[2][1] ? maxY : 0),
            lz + (face.corners[2][2] ? maxZ : minZ),
          ];
          const c3: [number, number, number] = [
            lx + (face.corners[3][0] ? maxX : minX),
            y + (face.corners[3][1] ? maxY : 0),
            lz + (face.corners[3][2] ? maxZ : minZ),
          ];

          let ao0 = 1;
          let ao1 = 1;
          let ao2 = 1;
          let ao3 = 1;
          if (useAO && target === solid && !def.emissive) {
            const o = face.aoOffsets;
            ao0 = vertexAO(
              isOccluder(wx + o[0][0][0], y + o[0][0][1], wz + o[0][0][2]),
              isOccluder(wx + o[0][1][0], y + o[0][1][1], wz + o[0][1][2]),
              isOccluder(wx + o[0][2][0], y + o[0][2][1], wz + o[0][2][2]),
            );
            ao1 = vertexAO(
              isOccluder(wx + o[1][0][0], y + o[1][0][1], wz + o[1][0][2]),
              isOccluder(wx + o[1][1][0], y + o[1][1][1], wz + o[1][1][2]),
              isOccluder(wx + o[1][2][0], y + o[1][2][1], wz + o[1][2][2]),
            );
            ao2 = vertexAO(
              isOccluder(wx + o[2][0][0], y + o[2][0][1], wz + o[2][0][2]),
              isOccluder(wx + o[2][1][0], y + o[2][1][1], wz + o[2][1][2]),
              isOccluder(wx + o[2][2][0], y + o[2][2][1], wz + o[2][2][2]),
            );
            ao3 = vertexAO(
              isOccluder(wx + o[3][0][0], y + o[3][0][1], wz + o[3][0][2]),
              isOccluder(wx + o[3][1][0], y + o[3][1][1], wz + o[3][1][2]),
              isOccluder(wx + o[3][2][0], y + o[3][2][1], wz + o[3][2][2]),
            );
          }

          // Subtle biome/position organic tint for natural block variation
          const subtle = 0.96 + (((wx * 13 + y * 7 + wz * 29) & 15) / 15) * 0.08;
          const tint = id === BLOCK_ID.WATER || def.emissive ? 1.0 : subtle;

          pushQuad(target, c0, c1, c2, c3, dx, dy, dz, tile, ao0, ao1, ao2, ao3, tint, tint, tint, face.shade);
        }
      }
    }
  }

  return {
    solid: toGeometry(solid),
    water: toGeometry(water),
    cutout: toGeometry(cutout),
  };
}
