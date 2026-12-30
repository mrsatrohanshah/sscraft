import * as THREE from 'three';
import { MobInfo } from './types';

export interface ArticulatedCharacter {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  heldMesh: THREE.Mesh;
  setHeldColor: (hex: string) => void;
  animate: (time: number, moving: boolean, swing: number, sneaking?: boolean) => void;
  dispose: () => void;
}

function makeNameSprite(name: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(11, 14, 17, 0.72)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 40, 8);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.font = 'bold 24px "Chakra Petch", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.set(0, 2.28, 0);
  sprite.renderOrder = 10;
  return sprite;
}

export function createCharacterModel(
  shirtHex = '#2f9e66',
  skinHex = '#e0ac84',
  pantsHex = '#2b476b',
  name?: string,
  badgeColor?: string,
): ArticulatedCharacter {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.78, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.85, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.88, metalness: 0.0 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b2026', roughness: 0.2, metalness: 0.1 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.65, metalness: 0.15 });

  // Ground contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.42, 16);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  // Legs (pivoted at hip)
  const legGeo = new THREE.BoxGeometry(0.22, 0.68, 0.22);
  legGeo.translate(0, -0.34, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.12, 0.7, 0);
  leftLeg.castShadow = true;
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.25), bootMat);
  lBoot.position.set(0, -0.62, 0.02);
  leftLeg.add(lBoot);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.12, 0.7, 0);
  rightLeg.castShadow = true;
  const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.25), bootMat);
  rBoot.position.set(0, -0.62, 0.02);
  rightLeg.add(rBoot);

  // Torso & collar/belt detail
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.68, 0.26), shirtMat);
  torso.position.set(0, 1.04, 0);
  torso.castShadow = true;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.28), bootMat);
  belt.position.set(0, 0.74, 0);
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.08, 0.04),
    new THREE.MeshStandardMaterial({ color: '#e6b843', roughness: 0.25, metalness: 0.9 }),
  );
  buckle.position.set(0, 0.74, 0.15);

  // Arms (pivoted at shoulders)
  const armGeo = new THREE.BoxGeometry(0.2, 0.64, 0.2);
  armGeo.translate(0, -0.26, 0);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.35, 1.32, 0);
  leftArm.castShadow = true;
  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), skinMat);
  lHand.position.set(0, -0.5, 0);
  leftArm.add(lHand);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.35, 1.32, 0);
  rightArm.castShadow = true;
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), skinMat);
  rHand.position.set(0, -0.5, 0);
  rightArm.add(rHand);

  // Held block/tool mesh attached to right hand
  const heldMat = new THREE.MeshStandardMaterial({ color: '#5be2e8', roughness: 0.35, metalness: 0.3 });
  const heldMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), heldMat);
  heldMesh.position.set(0, -0.58, 0.2);
  rightArm.add(heldMesh);

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 1.4, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), skinMat);
  skull.position.set(0, 0.23, 0);
  skull.castShadow = true;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.14, 0.49), hairMat);
  hair.position.set(0, 0.44, -0.01);
  const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), eyeMat);
  lEye.position.set(-0.1, 0.24, 0.23);
  const rEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), eyeMat);
  rEye.position.set(0.1, 0.24, 0.23);
  head.add(skull, hair, lEye, rEye);

  group.add(leftLeg, rightLeg, torso, belt, buckle, leftArm, rightArm, head);

  if (name) {
    group.add(makeNameSprite(name, badgeColor || shirtHex));
  }

  return {
    group,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    heldMesh,
    setHeldColor: (hex: string) => {
      heldMat.color.set(hex);
    },
    animate: (time, moving, swing, sneaking = false) => {
      const amp = moving ? 0.65 : 0.04;
      const spd = moving ? 8.5 : 1.8;
      leftLeg.rotation.x = Math.sin(time * spd) * amp;
      rightLeg.rotation.x = -Math.sin(time * spd) * amp;
      leftArm.rotation.x = -Math.sin(time * spd) * amp * 0.85;
      rightArm.rotation.x = Math.sin(time * spd) * amp * 0.85 - swing * 1.45;
      torso.rotation.x = sneaking ? 0.28 : 0;
      group.position.y += 0;
      head.position.y = sneaking ? 1.3 : 1.4;
    },
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}

export interface MobMeshHandle {
  group: THREE.Group;
  body: THREE.Mesh;
  legs: THREE.Mesh[];
  head: THREE.Mesh;
  updateVisual: (mob: MobInfo, time: number) => void;
}

export function createMobMesh(mob: MobInfo): MobMeshHandle {
  const group = new THREE.Group();
  const palette: Record<MobInfo['kind'], { body: string; head: string; accent: string; rough: number; metal: number }> = {
    pig: { body: '#eb9eb0', head: '#f0b1bf', accent: '#c9788b', rough: 0.85, metal: 0.0 },
    cow: { body: '#4a3628', head: '#5c4636', accent: '#e8e4dc', rough: 0.88, metal: 0.0 },
    sheep: { body: '#e9ecef', head: '#8a8279', accent: '#d8dde2', rough: 0.96, metal: 0.0 },
    chicken: { body: '#f1f3f5', head: '#f8f9fa', accent: '#e03131', rough: 0.85, metal: 0.0 },
    villager: { body: '#7c5338', head: '#d9a480', accent: '#3d6b48', rough: 0.82, metal: 0.0 },
    zombie: { body: '#367582', head: '#5e8c54', accent: '#3e4d7a', rough: 0.82, metal: 0.05 },
    skeleton: { body: '#d8dad5', head: '#e4e6e0', accent: '#44484d', rough: 0.65, metal: 0.1 },
    creeper: { body: '#48a846', head: '#52bd4f', accent: '#1e2421', rough: 0.86, metal: 0.0 },
    spider: { body: '#2b2826', head: '#1f1d1c', accent: '#d92626', rough: 0.55, metal: 0.2 },
    squid: { body: '#224a78', head: '#2b5d96', accent: '#68a4d4', rough: 0.4, metal: 0.1 },
    bird: { body: '#3c85c4', head: '#4e9be0', accent: '#f5b83d', rough: 0.72, metal: 0.0 },
    golem: { body: '#cfd4d8', head: '#dfe4e8', accent: '#548248', rough: 0.36, metal: 0.75 },
    aether_dragon: { body: '#1f1a2b', head: '#2d2540', accent: '#c084fc', rough: 0.35, metal: 0.45 },
    warden: { body: '#103b42', head: '#1b5a63', accent: '#5be2e8', rough: 0.52, metal: 0.35 },
    custom: {
      body: mob.customDef?.color ?? '#4fa3a5',
      head: mob.customDef?.color ?? '#5cc2c4',
      accent: mob.customDef?.accentColor ?? '#f5b84c',
      rough: 0.65,
      metal: 0.15,
    },
  };
  const p = palette[mob.kind] ?? palette.custom;
  const bodyMat = new THREE.MeshStandardMaterial({ color: p.body, roughness: p.rough, metalness: p.metal });
  const headMat = new THREE.MeshStandardMaterial({ color: p.head, roughness: p.rough, metalness: p.metal });
  const accentMat = new THREE.MeshStandardMaterial({
    color: p.accent,
    roughness: 0.4,
    metalness: p.metal,
    emissive: mob.kind === 'aether_dragon' || mob.kind === 'warden' ? p.accent : '#000000',
    emissiveIntensity: mob.kind === 'aether_dragon' || mob.kind === 'warden' ? 0.55 : 0,
  });

  const isQuad = ['pig', 'cow', 'sheep', 'spider'].includes(mob.kind);
  const legs: THREE.Mesh[] = [];
  let body: THREE.Mesh;
  let head: THREE.Mesh;

  if (mob.kind === 'aether_dragon') {
    body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 3.4), bodyMat);
    body.position.set(0, 1.2, 0);
    head = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.85, 1.4), headMat);
    head.position.set(0, 1.55, 2.2);
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.25), accentMat);
    hornL.position.set(-0.35, 0.55, -0.35);
    const hornR = hornL.clone();
    hornR.position.x = 0.35;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.08), accentMat);
    eyeL.position.set(-0.32, 0.1, 0.72);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.32;
    head.add(hornL, hornR, eyeL, eyeR);
    for (const sx of [-2.4, 2.4]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 1.9), bodyMat);
      wing.position.set(sx, 1.65, 0.1);
      wing.castShadow = true;
      legs.push(wing);
      group.add(wing);
    }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 2.6), accentMat);
    tail.position.set(0, 1.1, -2.9);
    group.add(tail);
  } else if (mob.kind === 'warden') {
    body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.85), bodyMat);
    body.position.set(0, 1.85, 0);
    head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.75, 0.7), headMat);
    head.position.set(0, 2.95, 0.05);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.1), accentMat);
    core.position.set(0, 0.1, 0.45);
    body.add(core);
    for (const sx of [-0.55, 0.55]) {
      const antler = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), accentMat);
      antler.position.set(sx, 0.4, 0);
      head.add(antler);
    }
    for (const sx of [-0.9, 0.9]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.75, 0.42), bodyMat);
      arm.position.set(sx, 1.65, 0);
      legs.push(arm);
      group.add(arm);
    }
    for (const sx of [-0.35, 0.35]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.1, 0.42), bodyMat);
      leg.position.set(sx, 0.55, 0);
      legs.push(leg);
      group.add(leg);
    }
  } else if (mob.kind === 'golem') {
    body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.55), bodyMat);
    body.position.set(0, 1.5, 0);
    head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.46), headMat);
    head.position.set(0, 2.35, 0.08);
    const eye1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.04), new THREE.MeshStandardMaterial({ color: '#e03131', emissive: '#e03131', emissiveIntensity: 1.0 }));
    eye1.position.set(-0.1, 0.06, 0.24);
    const eye2 = eye1.clone();
    eye2.position.x = 0.1;
    head.add(eye1, eye2);
    const vine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, 0.58), accentMat);
    body.add(vine);
    for (const sx of [-0.62, 0.62]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.25, 0.3), bodyMat);
      arm.position.set(sx, 1.4, 0);
      arm.castShadow = true;
      legs.push(arm);
      group.add(arm);
    }
    for (const sx of [-0.26, 0.26]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.92, 0.34), bodyMat);
      leg.position.set(sx, 0.46, 0);
      leg.castShadow = true;
      legs.push(leg);
      group.add(leg);
    }
  } else if (isQuad) {
    const scaleY = mob.kind === 'spider' ? 0.35 : mob.kind === 'cow' ? 0.72 : 0.56;
    const lenZ = mob.kind === 'cow' ? 1.15 : 0.92;
    body = new THREE.Mesh(new THREE.BoxGeometry(0.68, scaleY, lenZ), bodyMat);
    body.position.set(0, 0.62, 0);
    head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.46), headMat);
    head.position.set(0, mob.kind === 'spider' ? 0.6 : 0.85, lenZ * 0.55);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.04), accentMat);
    eyeL.position.set(-0.11, 0.06, 0.24);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    head.add(eyeL, eyeR);
    const legPos: [number, number][] = [[-0.22, 0.3], [0.22, 0.3], [-0.22, -0.3], [0.22, -0.3]];
    for (const [lx, lz] of legPos) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), accentMat);
      l.position.set(lx, 0.21, lz);
      l.castShadow = true;
      legs.push(l);
      group.add(l);
    }
  } else if (mob.kind === 'bird' || mob.kind === 'chicken') {
    body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.46), bodyMat);
    body.position.set(0, 0.38, 0);
    head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), headMat);
    head.position.set(0, 0.58, 0.2);
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.12), accentMat);
    beak.position.set(0, -0.02, 0.15);
    head.add(beak);
    for (const sx of [-0.24, 0.24]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.34), headMat);
      w.position.set(sx, 0.42, 0);
      legs.push(w);
      group.add(w);
    }
  } else {
    const hBody = mob.kind === 'creeper' ? 0.96 : 0.72;
    body = new THREE.Mesh(new THREE.BoxGeometry(0.46, hBody, 0.28), bodyMat);
    body.position.set(0, 0.7 + hBody * 0.5, 0);
    head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), headMat);
    head.position.set(0, 0.7 + hBody + 0.22, 0);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.04), accentMat);
    eyeL.position.set(-0.1, 0.04, 0.23);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    head.add(eyeL, eyeR);
    if (mob.kind === 'villager') {
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.12), headMat);
      nose.position.set(0, -0.08, 0.26);
      head.add(nose);
    }
    for (const sx of [-0.14, 0.14]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.18), accentMat);
      l.position.set(sx, 0.34, 0);
      l.castShadow = true;
      legs.push(l);
      group.add(l);
    }
    if (mob.kind === 'zombie' || mob.kind === 'skeleton') {
      for (const sx of [-0.34, 0.34]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 0.16), bodyMat);
        arm.position.set(sx, 1.25, 0.24);
        arm.rotation.x = -Math.PI / 2.2;
        group.add(arm);
      }
    }
  }

  body.castShadow = true;
  head.castShadow = true;
  group.add(body, head);
  const baseScale = mob.customDef?.scale ?? 1.0;

  return {
    group,
    body,
    legs,
    head,
    updateVisual: (m, time) => {
      group.position.set(m.x, m.y, m.z);
      group.rotation.y = m.yaw;

      const speed = Math.hypot(m.vx, m.vz);
      const amp = speed > 0.2 ? 0.55 : 0.05;
      legs.forEach((leg, i) => {
        if (m.kind === 'bird') {
          leg.rotation.z = Math.sin(time * 12) * 0.6 * (i === 0 ? 1 : -1);
        } else if (m.kind === 'aether_dragon') {
          leg.rotation.z = Math.sin(time * 4.2) * 0.45 * (i === 0 ? 1 : -1);
        } else {
          leg.rotation.x = Math.sin(time * 7 + i * Math.PI) * amp;
        }
      });

      if (m.hurtTimer > 0) {
        bodyMat.emissive.set('#ff3333');
        bodyMat.emissiveIntensity = 0.8;
        headMat.emissive.set('#ff3333');
        headMat.emissiveIntensity = 0.8;
      } else if (m.kind === 'creeper' && m.fuseTimer > 0) {
        const pulse = Math.sin(time * 24) > 0 ? 1 : 0;
        bodyMat.emissive.set('#ffffff');
        bodyMat.emissiveIntensity = pulse * 0.9;
        const s = 1 + (m.fuseTimer / 1.5) * 0.22;
        group.scale.set(s * baseScale, (1 / Math.sqrt(s)) * baseScale, s * baseScale);
      } else {
        bodyMat.emissiveIntensity = 0;
        headMat.emissiveIntensity = 0;
        group.scale.setScalar(baseScale);
      }
    },
  };
}

