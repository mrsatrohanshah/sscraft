import * as THREE from 'three';
import { registry } from './registry';
import { getTileUV, PBRAtlasSet } from './textures';

/**
 * Builds a properly UV-mapped 3D voxel block geometry using tileTop, tileSide, tileBottom
 * straight from the active procedural PBR texture atlas.
 */
function buildTexturedBoxGeo(
  w: number,
  h: number,
  d: number,
  tileTop: number,
  tileSide: number,
  tileBottom: number,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  // BoxGeometry face order: +X (0..3), -X (4..7), +Y (8..11), -Y (12..15), +Z (16..19), -Z (20..23)
  const assignFace = (faceIdx: number, tile: number) => {
    const [u0, v0, u1, v1] = getTileUV(tile);
    const base = faceIdx * 4;
    uv.setXY(base + 0, u0, v1);
    uv.setXY(base + 1, u1, v1);
    uv.setXY(base + 2, u0, v0);
    uv.setXY(base + 3, u1, v0);
  };

  assignFace(0, tileSide);
  assignFace(1, tileSide);
  assignFace(2, tileTop);
  assignFace(3, tileBottom);
  assignFace(4, tileSide);
  assignFace(5, tileSide);

  uv.needsUpdate = true;
  return geo;
}

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: string,
  opts?: { emissive?: string; emissiveIntensity?: number; metalness?: number; roughness?: number; transparent?: boolean; opacity?: number },
) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    metalness: opts?.metalness ?? 0.25,
    roughness: opts?.roughness ?? 0.55,
    transparent: Boolean(opts?.transparent),
    opacity: opts?.opacity ?? 1,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

const MAT_COLORS: Record<string, { main: string; glow?: string; metal: number; rough: number }> = {
  wooden: { main: '#b08249', metal: 0.05, rough: 0.8 },
  stone: { main: '#8f969e', metal: 0.15, rough: 0.72 },
  iron: { main: '#dbe2e8', metal: 0.88, rough: 0.26 },
  gold: { main: '#f5c73d', metal: 0.92, rough: 0.22 },
  diamond: { main: '#4ce4ee', glow: '#2ad6e8', metal: 0.65, rough: 0.18 },
};

function getToolPalette(key: string) {
  const prefix = key.split('_')[0];
  return MAT_COLORS[prefix] ?? MAT_COLORS.iron;
}

export function disposeViewmodelChildren(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children.pop()!;
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const m = mesh.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m?.dispose();
      }
    });
  }
}

/**
 * Builds a sleek futuristic player forearm + hand (skin + armored sleeve + glowing cyan cuff).
 */
export function buildFuturisticArm(shirtHex = '#1e2f3d', skinHex = '#e0ac84'): THREE.Group {
  const arm = new THREE.Group();
  // Armored cyber sleeve
  addBox(arm, 0.145, 0.32, 0.145, 0, -0.04, 0, shirtHex, { metalness: 0.45, roughness: 0.45 });
  // Glowing cyan tech wristband cuff
  addBox(arm, 0.156, 0.032, 0.156, 0, 0.095, 0, '#38bdf8', { emissive: '#0ea5e9', emissiveIntensity: 1.4, metalness: 0.5, roughness: 0.2 });
  // Exposed hand / forearm tip
  addBox(arm, 0.135, 0.13, 0.135, 0, 0.175, 0, skinHex, { metalness: 0.02, roughness: 0.8 });
  // Subtle shoulder rail accent
  addBox(arm, 0.025, 0.24, 0.04, -0.078, -0.04, 0.04, '#34d399', { emissive: '#10b981', emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.25 });
  return arm;
}

/**
 * Populates a Group with a crisp, unmistakable 3D held item or PBR-textured voxel block.
 */
export function buildHeldItemModel(itemKey: string, atlas: PBRAtlasSet): THREE.Group {
  const g = new THREE.Group();
  const item = registry.getItem(itemKey);
  const block = registry.getBlockByKey(itemKey);

  // 1. Swords
  if (itemKey.endsWith('_sword')) {
    const p = getToolPalette(itemKey);
    // Blade
    addBox(g, 0.065, 0.42, 0.028, 0, 0.24, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.55 : 0 });
    // Tip
    addBox(g, 0.04, 0.06, 0.024, 0, 0.47, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.7 : 0 });
    // Crossguard
    addBox(g, 0.2, 0.036, 0.048, 0, 0.02, 0, '#334155', { metalness: 0.75, roughness: 0.3 });
    // Glowing core gem on crossguard
    addBox(g, 0.04, 0.04, 0.056, 0, 0.02, 0, p.glow ?? '#38bdf8', { emissive: p.glow ?? '#38bdf8', emissiveIntensity: 1.2, metalness: 0.4, roughness: 0.2 });
    // Hilt & Pommel
    addBox(g, 0.042, 0.14, 0.042, 0, -0.065, 0, '#5c3b1e', { roughness: 0.85 });
    addBox(g, 0.068, 0.045, 0.056, 0, -0.14, 0, p.main, { metalness: p.metal, roughness: p.rough });
    g.rotation.set(0.18, -0.35, 0.12);
    g.position.set(0, 0.04, 0);
    return g;
  }

  // 2. Pickaxes
  if (itemKey.endsWith('_pickaxe')) {
    const p = getToolPalette(itemKey);
    // Shaft
    addBox(g, 0.038, 0.48, 0.038, 0, 0.08, 0, '#785028', { roughness: 0.85 });
    // Center collar
    addBox(g, 0.09, 0.065, 0.056, 0, 0.28, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.5 : 0 });
    // Curved wings
    addBox(g, 0.12, 0.048, 0.042, -0.09, 0.265, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.55 : 0 });
    addBox(g, 0.12, 0.048, 0.042, 0.09, 0.265, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.55 : 0 });
    // Down-curved tips
    addBox(g, 0.048, 0.09, 0.036, -0.16, 0.225, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.65 : 0 });
    addBox(g, 0.048, 0.09, 0.036, 0.16, 0.225, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.65 : 0 });
    g.rotation.set(0.25, -0.6, 0.18);
    g.position.set(0, 0.02, 0);
    return g;
  }

  // 3. Axes
  if (itemKey.endsWith('_axe')) {
    const p = getToolPalette(itemKey);
    addBox(g, 0.04, 0.48, 0.04, 0, 0.08, 0, '#785028', { roughness: 0.85 });
    addBox(g, 0.08, 0.12, 0.056, -0.04, 0.25, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.45 : 0 });
    addBox(g, 0.09, 0.16, 0.038, -0.11, 0.24, 0, p.main, { metalness: p.metal, roughness: p.rough, emissive: p.glow, emissiveIntensity: p.glow ? 0.55 : 0 });
    g.rotation.set(0.22, -0.6, 0.16);
    return g;
  }

  // 4. Shovels
  if (itemKey.endsWith('_shovel')) {
    const p = getToolPalette(itemKey);
    addBox(g, 0.038, 0.44, 0.038, 0, 0.06, 0, '#785028', { roughness: 0.85 });
    addBox(g, 0.11, 0.14, 0.03, 0, 0.31, 0, p.main, { metalness: p.metal, roughness: p.rough });
    addBox(g, 0.075, 0.05, 0.026, 0, 0.39, 0, p.main, { metalness: p.metal, roughness: p.rough });
    g.rotation.set(0.25, -0.45, 0.1);
    return g;
  }

  // 5. Hoes
  if (itemKey.endsWith('_hoe')) {
    const p = getToolPalette(itemKey);
    addBox(g, 0.036, 0.46, 0.036, 0, 0.07, 0, '#785028', { roughness: 0.85 });
    addBox(g, 0.17, 0.048, 0.04, -0.07, 0.29, 0, p.main, { metalness: p.metal, roughness: p.rough });
    addBox(g, 0.045, 0.06, 0.034, -0.14, 0.25, 0, p.main, { metalness: p.metal, roughness: p.rough });
    g.rotation.set(0.25, -0.55, 0.12);
    return g;
  }

  // 6. Torches & Redstone Torches
  if (itemKey === 'torch' || itemKey === 'redstone_torch') {
    const isRed = itemKey === 'redstone_torch';
    addBox(g, 0.055, 0.32, 0.055, 0, 0.08, 0, '#785028', { roughness: 0.85 });
    addBox(g, 0.08, 0.09, 0.08, 0, 0.265, 0, isRed ? '#ff2a2a' : '#ffca3a', {
      emissive: isRed ? '#ff1f1f' : '#ffaa22',
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });
    addBox(g, 0.046, 0.055, 0.046, 0, 0.32, 0, isRed ? '#ffb0b0' : '#fff8c4', {
      emissive: isRed ? '#ff6666' : '#ffe880',
      emissiveIntensity: 2.6,
      roughness: 0.1,
    });
    g.rotation.set(0.2, 0, 0.06);
    return g;
  }

  // 7. Lantern
  if (itemKey === 'lantern') {
    addBox(g, 0.18, 0.04, 0.18, 0, 0.22, 0, '#2d343d', { metalness: 0.85, roughness: 0.3 });
    addBox(g, 0.18, 0.04, 0.18, 0, 0.02, 0, '#2d343d', { metalness: 0.85, roughness: 0.3 });
    addBox(g, 0.13, 0.16, 0.13, 0, 0.12, 0, '#ffd466', { emissive: '#ffaa22', emissiveIntensity: 1.9, roughness: 0.2 });
    addBox(g, 0.03, 0.17, 0.03, -0.065, 0.12, 0.065, '#383f47', { metalness: 0.85, roughness: 0.3 });
    addBox(g, 0.03, 0.17, 0.03, 0.065, 0.12, 0.065, '#383f47', { metalness: 0.85, roughness: 0.3 });
    addBox(g, 0.03, 0.17, 0.03, -0.065, 0.12, -0.065, '#383f47', { metalness: 0.85, roughness: 0.3 });
    addBox(g, 0.03, 0.17, 0.03, 0.065, 0.12, -0.065, '#383f47', { metalness: 0.85, roughness: 0.3 });
    g.rotation.set(0.08, 0.45, 0);
    return g;
  }

  // 8. Shield
  if (itemKey === 'shield') {
    addBox(g, 0.28, 0.42, 0.045, 0, 0.08, 0, '#8f6336', { roughness: 0.78 });
    addBox(g, 0.31, 0.04, 0.055, 0, 0.28, 0, '#cfd6dc', { metalness: 0.88, roughness: 0.28 });
    addBox(g, 0.31, 0.04, 0.055, 0, -0.12, 0, '#cfd6dc', { metalness: 0.88, roughness: 0.28 });
    addBox(g, 0.1, 0.1, 0.065, 0, 0.09, 0.01, '#38bdf8', { emissive: '#0ea5e9', emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.2 });
    g.rotation.set(0.1, -0.4, 0.08);
    return g;
  }

  // 9. Potions
  if (itemKey.startsWith('potion_')) {
    const col = item?.color ?? '#38bdf8';
    addBox(g, 0.14, 0.15, 0.14, 0, 0.08, 0, col, { emissive: col, emissiveIntensity: 0.85, transparent: true, opacity: 0.92, roughness: 0.15 });
    addBox(g, 0.08, 0.07, 0.08, 0, 0.19, 0, '#e2f1f8', { transparent: true, opacity: 0.65, roughness: 0.1 });
    addBox(g, 0.065, 0.045, 0.065, 0, 0.24, 0, '#9c6e3b', { roughness: 0.9 });
    g.rotation.set(0.15, 0.4, 0);
    return g;
  }

  // 10. Real PBR-Textured 3D Voxel Block (Grass, Stone, Ores, Crafting Table, TNT, Furnace, Chest, Glowstone, etc.)
  if (block && block.id > 0 && block.shape !== 'cross' && block.shape !== 'flat') {
    const isSlab = block.shape === 'slab';
    const isDoor = block.key === 'door';
    const isFence = block.shape === 'fence';
    const w = isDoor ? 0.26 : isFence ? 0.14 : 0.28;
    const h = isSlab ? 0.14 : isDoor ? 0.36 : 0.28;
    const d = isDoor ? 0.06 : isFence ? 0.14 : 0.28;

    const geo = buildTexturedBoxGeo(w, h, d, block.tileTop, block.tileSide, block.tileBottom);
    const hasEmissive = (block.emissive ?? 0) > 0;
    const mat = new THREE.MeshStandardMaterial({
      map: atlas.albedo,
      normalMap: atlas.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: atlas.roughness,
      roughness: block.roughness ?? 0.8,
      metalnessMap: atlas.metalness,
      metalness: block.metalness ?? 0.15,
      emissiveMap: hasEmissive ? atlas.emissive : null,
      emissive: hasEmissive ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
      emissiveIntensity: hasEmissive ? Math.min(1.6, block.emissive! * 1.1) : 0,
      transparent: block.transparent,
      opacity: block.key === 'glass' ? 0.72 : block.key === 'water' ? 0.8 : 1,
      alphaTest: block.key === 'oak_leaves' || block.key === 'spruce_leaves' ? 0.4 : 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.12, 0);
    g.add(mesh);
    g.rotation.set(0.24, 0.68, -0.06);
    return g;
  }

  // 11. Spawn Eggs, Gems, Ingots, Food, Misc
  if (itemKey.startsWith('spawn_')) {
    addBox(g, 0.16, 0.2, 0.16, 0, 0.12, 0, item?.color ?? '#a855f7', { roughness: 0.45 });
    addBox(g, 0.06, 0.06, 0.175, -0.03, 0.16, 0, item?.accent ?? '#34d399', { emissive: item?.accent, emissiveIntensity: 0.35 });
    addBox(g, 0.05, 0.05, 0.175, 0.04, 0.08, 0, item?.accent ?? '#34d399', { emissive: item?.accent, emissiveIntensity: 0.35 });
    g.rotation.set(0.15, 0.5, 0);
    return g;
  }

  if (itemKey === 'diamond' || itemKey === 'emerald' || itemKey === 'ender_pearl' || itemKey === 'nether_star') {
    const col = item?.color ?? '#4ce4ee';
    const mesh = addBox(g, 0.15, 0.15, 0.15, 0, 0.13, 0, col, {
      emissive: col,
      emissiveIntensity: itemKey === 'nether_star' ? 1.8 : 0.7,
      metalness: 0.5,
      roughness: 0.15,
    });
    mesh.rotation.set(Math.PI / 4, Math.PI / 4, 0);
    return g;
  }

  if (itemKey.endsWith('_ingot')) {
    addBox(g, 0.22, 0.08, 0.12, 0, 0.1, 0, item?.color ?? '#d8dee4', { metalness: 0.92, roughness: 0.24 });
    g.rotation.set(0.25, 0.55, 0);
    return g;
  }

  // Default beveled item cube (food, materials, redstone dust, seeds, books, etc.)
  addBox(g, 0.18, 0.18, 0.07, 0, 0.12, 0, item?.color ?? '#64748b', {
    emissive: itemKey === 'redstone' || itemKey === 'blaze_powder' ? item?.color : undefined,
    emissiveIntensity: itemKey === 'redstone' || itemKey === 'blaze_powder' ? 0.65 : 0,
    roughness: 0.5,
    metalness: 0.25,
  });
  g.rotation.set(0.15, -0.35, 0.08);
  return g;
}
