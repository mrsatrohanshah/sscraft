import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { soundEngine } from './audio';
import { ArticulatedCharacter, createCharacterModel, createMobMesh, MobMeshHandle } from './entities';
import { buildChunkMeshes } from './mesher';
import { RedstoneEngine, RedstoneWorldAccess } from './redstone';
import { BLOCK_ID, registry } from './registry';
import { generatePBRAtlas, PBRAtlasSet } from './textures';
import {
  CameraPerspective,
  Difficulty,
  DimensionId,
  GameMode,
  GameSettings,
  HudSnapshot,
  MobInfo,
  PackManifest,
  PlayerVitals,
  RemotePlayer,
  RenderMode,
  WeatherType,
} from './types';
import { CHUNK_HEIGHT, CHUNK_SIZE, SEA_LEVEL, WorldGenerator } from './worldGen';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onBlockInteract: (blockKey: string, x: number, y: number, z: number) => void;
  onCollectItem: (itemKey: string, count: number) => boolean;
  onConsumeActiveItem: () => string | null; // returns blockKey or foodKey
  onGetActiveItemKey: () => string | null;
  onBlockMutated: (x: number, y: number, z: number, blockId: number, syncNetwork: boolean) => void;
  onPointerLockChange: (locked: boolean) => void;
  onMoveBroadcast: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    heldItemId: string;
    sneaking: boolean;
    swinging: boolean;
    health: number;
  }) => void;
}

interface ChunkEntry {
  cx: number;
  cz: number;
  data: Uint8Array;
  solidMesh: THREE.Mesh | null;
  waterMesh: THREE.Mesh | null;
  cutoutMesh: THREE.Mesh | null;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface DroppedItem {
  key: string;
  count: number;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
}

// Reusable scratch vectors (zero GC in hot render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class VoxelGameEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private atlas: PBRAtlasSet;
  private solidMat: THREE.MeshStandardMaterial;
  private cutoutMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshPhysicalMaterial;
  private waterTimeUniform = { value: 0 };

  // Lighting & Atmosphere
  private sunLight: THREE.DirectionalLight;
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private bounceLight: THREE.DirectionalLight;
  private skyMesh: THREE.Mesh;
  private skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunGlow: { value: number };
    uNight: { value: number };
  };
  private cloudsGroup: THREE.Group;
  private stars: THREE.Points;
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;
  private weatherMat: THREE.PointsMaterial;

  // Player & World
  private gen: WorldGenerator;
  private chunks = new Map<string, ChunkEntry>();
  private deltas = new Map<string, number>(); // "x,y,z" -> blockId
  private dirtyChunks = new Set<string>();
  private redstone = new RedstoneEngine();
  private worldTime = 0.28; // crisp sunny morning
  private weather: WeatherType = 'clear';
  private settings: GameSettings;
  private mode: GameMode = 'survival';
  private difficulty: Difficulty = 'normal';
  private isTitleMode = true;
  private isPaused = false;
  private pointerLocked = false;

  private playerMesh: ArticulatedCharacter;
  private firstPersonArm: THREE.Group;
  private firstPersonItemMesh: THREE.Mesh;
  private remoteMeshes = new Map<string, { char: ArticulatedCharacter; target: RemotePlayer }>();

  private vitals: PlayerVitals = {
    health: 20,
    maxHealth: 20,
    hunger: 20,
    maxHunger: 20,
    saturation: 5,
    armor: 0,
    oxygen: 20,
    level: 1,
    xp: 0,
    x: 8,
    y: 35,
    z: 14,
    yaw: Math.PI,
    pitch: -0.1,
    biome: 'plains',
    dimension: 'overworld',
    inWater: false,
    onGround: false,
    flying: false,
    sneaking: false,
    sprinting: false,
    dead: false,
  };
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private fallStartY = 35;
  private wasInAir = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private lastSpaceTap = 0;
  private swingProgress = 0;
  private hitFlash = 0;
  private lightningFlash = 0;
  private lightningTimer = 6;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private walkAnimTime = 0;
  private hungerTimer = 0;
  private subtitle = '';
  private subtitleTimer = 0;
  private lastHudPush = 0;

  // Input state
  private keys = new Set<string>();
  private mouseLeftDown = false;
  private touchMove = { x: 0, y: 0 };
  private touchLook = { dx: 0, dy: 0 };

  // Raycast & Mining
  private selectorBox: THREE.LineSegments;
  private crackBox: THREE.Mesh;
  private targetBlock: { x: number; y: number; z: number; nx: number; ny: number; nz: number; id: number } | null = null;
  private miningPosKey = '';
  private miningElapsed = 0;

  // Particles, Dropped Items, Mobs
  private particles: Particle[] = [];
  private droppedItems: DroppedItem[] = [];
  private mobs: MobInfo[] = [];
  private mobHandles = new Map<string, MobMeshHandle>();
  private particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

  // Frame loop bookkeeping
  private frameId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private elapsedTime = 0;
  private mpConnected = false;
  private mpRoomName = '';

  constructor(container: HTMLElement, settings: GameSettings, cb: EngineCallbacks, seed = 20260719) {
    this.container = container;
    this.settings = { ...settings };
    this.cb = cb;
    this.isSoftwareGl = detectSoftwareGl();

    // WebGL2 Renderer with software-WebGL protection
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.antiAliasing,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = settings.exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7eb3e0');
    this.scene.fog = new THREE.FogExp2('#9bc4e6', 0.012);

    this.camera = new THREE.PerspectiveCamera(
      settings.fov,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      280,
    );

    // Mandatory Studio PMREM Environment for crisp metallic/specular PBR reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // Generate high-res procedural PBR Texture Atlas
    const maxAniso = settings.anisotropicFiltering ? this.renderer.capabilities.getMaxAnisotropy() : 1;
    this.atlas = generatePBRAtlas(settings.textureQuality, maxAniso);

    this.solidMat = new THREE.MeshStandardMaterial({
      map: this.atlas.albedo,
      normalMap: this.atlas.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.atlas.roughness,
      roughness: 0.92,
      metalnessMap: this.atlas.metalness,
      metalness: 0.85,
      emissiveMap: this.atlas.emissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.0,
      vertexColors: true,
    });

    this.cutoutMat = new THREE.MeshStandardMaterial({
      map: this.atlas.albedo,
      normalMap: this.atlas.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.86,
      metalness: 0.05,
      emissiveMap: this.atlas.emissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.9,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      vertexColors: true,
    });

    // Realistic Animated Water / Glass PBR Material via onBeforeCompile
    this.waterMat = new THREE.MeshPhysicalMaterial({
      map: this.atlas.albedo,
      normalMap: this.atlas.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.66 : 0.72,
      reflectivity: 0.9,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexColors: true,
    });
    this.waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterTimeUniform;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 wPos = modelMatrix * vec4(transformed, 1.0);
        if (wPos.y < ${(SEA_LEVEL + 0.2).toFixed(1)} && wPos.y > ${(SEA_LEVEL - 0.5).toFixed(1)}) {
          transformed.y += sin(wPos.x * 1.15 + uTime * 2.1) * 0.055 + cos(wPos.z * 0.95 + uTime * 1.7) * 0.045;
        }
        `,
      );
    };

    // 3-Point Warm/Cool Atmospheric Lighting Rig
    this.hemiLight = new THREE.HemisphereLight('#a4d0f5', '#4c573c', 0.82);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d6', 1.85);
    this.sunLight.position.set(42, 68, 28);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      const sm = settings.shadowQuality === 'high' ? 2048 : settings.shadowQuality === 'medium' ? 1024 : 512;
      this.sunLight.shadow.mapSize.set(sm, sm);
      const d = 44;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 5;
      this.sunLight.shadow.camera.far = 160;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.moonLight = new THREE.DirectionalLight('#8ab4f8', 0.35);
    this.moonLight.position.set(-40, 50, -30);
    this.scene.add(this.moonLight);

    // Warm indirect ground-bounce fill light (intensified in Path Tracing / Cinematic mode)
    this.bounceLight = new THREE.DirectionalLight('#ffd8a8', 0.28);
    this.bounceLight.position.set(-28, 16, -24);
    this.scene.add(this.bounceLight);

    // Procedural Atmospheric Sky Dome
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color('#2c6bb8') },
      uHorizonColor: { value: new THREE.Color('#b6d6f0') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uSunGlow: { value: 1.0 },
      uNight: { value: 0.0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform float uSunGlow;
        uniform float uNight;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.88, 0.62) * pow(sunDot, 22.0) * 0.55 * uSunGlow;
          col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9965, 0.9985, sunDot) * 2.2 * uSunGlow;
          // Moon disc opposite sun
          float moonDot = max(dot(dir, -normalize(uSunDir)), 0.0);
          col += vec3(0.75, 0.85, 1.0) * smoothstep(0.997, 0.9988, moonDot) * 1.4 * uNight;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 16), skyMat);
    this.scene.add(this.skyMesh);

    // Night starfield
    const starCount = 450;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.88 + 0.08);
      const r = 205;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.15, transparent: true, opacity: 0.0, sizeAttenuation: false }));
    this.scene.add(this.stars);

    // Volumetric Drifting Clouds
    this.cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#f3f7fb', roughness: 0.95, metalness: 0, transparent: true, opacity: 0.78 });
    for (let i = 0; i < 24; i++) {
      const cw = 8 + Math.random() * 14;
      const cd = 5 + Math.random() * 10;
      const c = new THREE.Mesh(new THREE.BoxGeometry(cw, 2.2, cd), cloudMat);
      c.position.set((Math.random() - 0.5) * 180, 68 + Math.random() * 6, (Math.random() - 0.5) * 180);
      this.cloudsGroup.add(c);
    }
    this.scene.add(this.cloudsGroup);

    // Dynamic Weather Particle Field (rain / snow / dust)
    const wpCount = 900;
    this.weatherPositions = new Float32Array(wpCount * 3);
    for (let i = 0; i < wpCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 38;
      this.weatherPositions[i * 3 + 1] = Math.random() * 28;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    const wpGeo = new THREE.BufferGeometry();
    wpGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    this.weatherMat = new THREE.PointsMaterial({ color: '#9cc8f0', size: 0.2, transparent: true, opacity: 0.0 });
    this.weatherPoints = new THREE.Points(wpGeo, this.weatherMat);
    this.scene.add(this.weatherPoints);

    // Raycast Selector & Crack Progress Overlay
    const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012));
    this.selectorBox = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    this.selectorBox.visible = false;
    this.scene.add(this.selectorBox);

    this.crackBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.016, 1.016, 1.016),
      new THREE.MeshBasicMaterial({ color: 0x0b0e11, wireframe: false, transparent: true, opacity: 0.0, depthWrite: false }),
    );
    this.crackBox.visible = false;
    this.scene.add(this.crackBox);

    // Player articulated character (third-person view)
    this.playerMesh = createCharacterModel('#2f9e66', '#e0ac84', '#2b476b');
    this.playerMesh.group.visible = false;
    this.scene.add(this.playerMesh.group);

    // First-person held arm & block/tool viewmodel attached to camera
    this.firstPersonArm = new THREE.Group();
    const fpSleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.42, 0.16),
      new THREE.MeshStandardMaterial({ color: '#2f9e66', roughness: 0.78 }),
    );
    fpSleeve.position.set(0.42, -0.34, -0.58);
    fpSleeve.rotation.set(0.55, -0.25, 0.22);
    this.firstPersonItemMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshStandardMaterial({ color: '#d7dce0', roughness: 0.35, metalness: 0.45 }),
    );
    this.firstPersonItemMesh.position.set(0.4, -0.24, -0.78);
    this.firstPersonItemMesh.rotation.set(0.2, 0.5, 0);
    this.firstPersonArm.add(fpSleeve, this.firstPersonItemMesh);
    this.camera.add(this.firstPersonArm);
    this.scene.add(this.camera);

    // Initialize World Generator & Initial Valley Chunks
    this.gen = new WorldGenerator(seed, 'overworld');
    this.ensureChunksAround(8, 8, Math.min(3, settings.renderDistance));
    this.respawnPlayer();
    this.spawnInitialMobs();

    // Post-Processing Pipeline (Bloom + ACES Output) for Path Tracing / Cinematic on hardware GPUs
    if (!this.isSoftwareGl) {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.55, 0.86);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    this.applyRenderModeVisuals(settings.renderMode);

    // Pre-compile shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private getRedstoneAccess(): RedstoneWorldAccess {
    return {
      getBlock: (x, y, z) => this.getBlock(x, y, z),
      setBlock: (x, y, z, id, sync = true) => this.setBlock(x, y, z, id, sync),
      onExplode: (x, y, z) => this.triggerExplosion(x, y, z, 3.2),
      onSound: (kind) => {
        if (kind === 'click') soundEngine.playClick();
        else if (kind === 'piston') soundEngine.playPiston();
        else if (kind === 'tnt') soundEngine.playExplosion();
      },
    };
  }

  // ============================================================================
  // Public Control API for React Game Shell
  // ============================================================================
  loadWorldState(
    seed: number,
    dimension: DimensionId,
    mode: GameMode,
    difficulty: Difficulty,
    deltas: [string, number][],
    worldTime: number,
    weather: WeatherType,
    playerPos?: { x: number; y: number; z: number; yaw?: number; pitch?: number },
    health = 20,
    hunger = 20,
    saturation = 5,
  ) {
    this.clearChunks();
    this.deltas.clear();
    for (const [k, id] of deltas) this.deltas.set(k, id);
    this.gen = new WorldGenerator(seed, dimension);
    this.mode = mode;
    this.difficulty = difficulty;
    this.worldTime = worldTime;
    this.weather = weather;
    this.vitals.dimension = dimension;
    this.vitals.health = health;
    this.vitals.hunger = hunger;
    this.vitals.saturation = saturation;
    this.vitals.dead = health <= 0;
    this.vitals.flying = mode === 'creative' || mode === 'spectator';

    const sx = playerPos?.x ?? 8;
    const sz = playerPos?.z ?? 15;
    this.ensureChunksAround(sx, sz, Math.min(3, this.settings.renderDistance));
    if (playerPos) {
      this.vitals.x = playerPos.x;
      this.vitals.y = Math.max(4, playerPos.y);
      this.vitals.z = playerPos.z;
      this.vitals.yaw = playerPos.yaw ?? Math.PI;
      this.vitals.pitch = playerPos.pitch ?? -0.08;
    } else {
      this.respawnPlayer();
    }
    this.clearMobs();
    this.spawnInitialMobs();
  }

  enterPlayMode() {
    this.isTitleMode = false;
    this.isPaused = false;
    this.requestPointerLock();
  }

  setPaused(paused: boolean) {
    this.isPaused = paused;
    if (paused) {
      this.keys.clear();
      this.mouseLeftDown = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    }
  }

  setMode(mode: GameMode) {
    this.mode = mode;
    this.vitals.flying = mode === 'spectator' ? true : mode === 'creative' ? this.vitals.flying : false;
    this.showSubtitle(`Mode switched to ${mode}`);
  }

  setDifficulty(diff: Difficulty) {
    this.difficulty = diff;
  }

  setArmorPoints(points: number) {
    this.vitals.armor = Math.max(0, Math.min(20, points));
  }

  setWeather(weather: WeatherType) {
    this.weather = weather;
    this.showSubtitle(`Weather: ${weather}`);
  }

  setTime(t: number) {
    this.worldTime = ((t % 1) + 1) % 1;
  }

  setDimension(dim: DimensionId) {
    const deltas = Array.from(this.deltas.entries());
    this.loadWorldState(this.gen.seed, dim, this.mode, this.difficulty, [], this.worldTime, dim === 'overworld' ? this.weather : 'clear');
    void deltas;
    this.showSubtitle(`Entered ${dim} dimension`);
  }

  setCharacterColors(shirtHex: string, skinHex: string, pantsHex: string) {
    const vis = this.playerMesh.group.visible;
    this.scene.remove(this.playerMesh.group);
    this.playerMesh.dispose();
    this.playerMesh = createCharacterModel(shirtHex, skinHex, pantsHex);
    this.playerMesh.group.visible = vis;
    this.scene.add(this.playerMesh.group);
    const sleeve = this.firstPersonArm.children[0] as THREE.Mesh;
    (sleeve.material as THREE.MeshStandardMaterial).color.set(shirtHex);
  }

  applySettings(next: GameSettings) {
    const needRebuild = next.ambientOcclusion !== this.settings.ambientOcclusion || next.renderDistance !== this.settings.renderDistance;
    const needAtlas = next.textureQuality !== this.settings.textureQuality || next.anisotropicFiltering !== this.settings.anisotropicFiltering;
    this.settings = { ...next };
    this.camera.fov = next.fov;
    this.camera.updateProjectionMatrix();
    this.renderer.toneMappingExposure = next.exposure;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = next.shadowQuality !== 'off';
    }
    soundEngine.setMuted(next.muted);
    soundEngine.setVolume(next.soundVolume);

    if (needAtlas) {
      this.atlas.dispose();
      const maxAniso = next.anisotropicFiltering ? this.renderer.capabilities.getMaxAnisotropy() : 1;
      this.atlas = generatePBRAtlas(next.textureQuality, maxAniso);
      this.solidMat.map = this.atlas.albedo;
      this.solidMat.normalMap = this.atlas.normal;
      this.solidMat.roughnessMap = this.atlas.roughness;
      this.solidMat.metalnessMap = this.atlas.metalness;
      this.solidMat.emissiveMap = this.atlas.emissive;
      this.solidMat.needsUpdate = true;
      this.cutoutMat.map = this.atlas.albedo;
      this.cutoutMat.needsUpdate = true;
      this.waterMat.map = this.atlas.albedo;
      this.waterMat.needsUpdate = true;
    }
    if (needRebuild) {
      for (const k of this.chunks.keys()) this.dirtyChunks.add(k);
    }
    this.applyRenderModeVisuals(next.renderMode);
  }

  setRenderMode(mode: RenderMode) {
    this.settings.renderMode = mode;
    const targetTex: 16 | 32 | 64 = mode === 'vanilla_plus' ? 16 : mode === 'realistic' ? 32 : 64;
    if (this.settings.textureQuality !== targetTex) {
      this.settings.textureQuality = targetTex;
      this.atlas.dispose();
      const maxAniso = this.settings.anisotropicFiltering ? this.renderer.capabilities.getMaxAnisotropy() : 1;
      this.atlas = generatePBRAtlas(targetTex, maxAniso);
      this.solidMat.map = this.atlas.albedo;
      this.solidMat.normalMap = this.atlas.normal;
      this.solidMat.roughnessMap = this.atlas.roughness;
      this.solidMat.metalnessMap = this.atlas.metalness;
      this.solidMat.emissiveMap = this.atlas.emissive;
      this.cutoutMat.map = this.atlas.albedo;
      this.waterMat.map = this.atlas.albedo;
      this.solidMat.needsUpdate = true;
      this.cutoutMat.needsUpdate = true;
      this.waterMat.needsUpdate = true;
    }
    this.applyRenderModeVisuals(mode);
    const labels: Record<RenderMode, string> = {
      vanilla_plus: 'Vanilla+ Lighting',
      realistic: 'Realistic PBR',
      pathtracing: 'Path Tracing / Cinematic',
    };
    this.showSubtitle(`Render Mode: ${labels[mode]}`);
  }

  private applyRenderModeVisuals(mode: RenderMode) {
    if (mode === 'vanilla_plus') {
      // Classic crisp block look with clean upgraded atmospheric lighting
      this.solidMat.normalScale.set(0.0, 0.0);
      this.solidMat.roughness = 0.98;
      this.solidMat.metalness = 0.0;
      this.solidMat.envMapIntensity = 0.22;
      this.solidMat.emissiveIntensity = 0.85;
      this.cutoutMat.normalScale.set(0.0, 0.0);
      this.cutoutMat.envMapIntensity = 0.2;
      this.waterMat.roughness = 0.22;
      this.waterMat.clearcoat = 0.2;
      this.waterMat.envMapIntensity = 0.4;
      this.waterMat.opacity = 0.68;
      this.renderer.toneMappingExposure = 1.0;
      this.bounceLight.intensity = 0.08;
      if (this.bloomPass) this.bloomPass.strength = 0.0;
    } else if (mode === 'realistic') {
      // Balanced PBR textures, crisp shadows, specular water & metallic reflections
      this.solidMat.normalScale.set(0.95, 0.95);
      this.solidMat.roughness = 0.9;
      this.solidMat.metalness = 0.9;
      this.solidMat.envMapIntensity = 1.0;
      this.solidMat.emissiveIntensity = 1.15;
      this.cutoutMat.normalScale.set(0.6, 0.6);
      this.cutoutMat.envMapIntensity = 0.8;
      this.waterMat.roughness = 0.07;
      this.waterMat.clearcoat = 1.0;
      this.waterMat.envMapIntensity = 1.25;
      this.waterMat.opacity = 0.72;
      this.renderer.toneMappingExposure = 1.1;
      this.bounceLight.intensity = 0.34;
      if (this.bloomPass) this.bloomPass.strength = 0.14;
    } else {
      // Path Tracing / Cinematic: ultra PBR relief, multi-bounce GI fill, strong IBL reflections & bloom
      this.solidMat.normalScale.set(1.5, 1.5);
      this.solidMat.roughness = 0.82;
      this.solidMat.metalness = 1.0;
      this.solidMat.envMapIntensity = 1.65;
      this.solidMat.emissiveIntensity = 1.85;
      this.cutoutMat.normalScale.set(0.95, 0.95);
      this.cutoutMat.envMapIntensity = 1.25;
      this.waterMat.roughness = 0.03;
      this.waterMat.clearcoat = 1.0;
      this.waterMat.envMapIntensity = 2.0;
      this.waterMat.opacity = 0.78;
      this.renderer.toneMappingExposure = 1.24;
      this.bounceLight.intensity = 0.72;
      if (this.bloomPass) this.bloomPass.strength = 0.36;
    }
    this.solidMat.needsUpdate = true;
    this.cutoutMat.needsUpdate = true;
    this.waterMat.needsUpdate = true;
  }

  async applyResourcePackTextures(packs: PackManifest[]) {
    for (const pack of packs) {
      if (!pack.enabled) continue;
      for (const [blockKey, dataUrl] of Object.entries(pack.textureOverrides)) {
        const bDef = registry.getBlockByKey(blockKey);
        if (!bDef) continue;
        await this.atlas.patchTileFromDataUrl(bDef.tileTop, dataUrl);
        if (bDef.tileSide !== bDef.tileTop) await this.atlas.patchTileFromDataUrl(bDef.tileSide, dataUrl);
      }
    }
  }

  setMultiplayerMeta(connected: boolean, roomName: string) {
    this.mpConnected = connected;
    this.mpRoomName = roomName;
    if (!connected) {
      for (const [, r] of this.remoteMeshes) {
        this.scene.remove(r.char.group);
        r.char.dispose();
      }
      this.remoteMeshes.clear();
    }
  }

  syncRemotePlayers(players: RemotePlayer[]) {
    const aliveIds = new Set(players.map((p) => p.id));
    for (const [id, r] of this.remoteMeshes) {
      if (!aliveIds.has(id)) {
        this.scene.remove(r.char.group);
        r.char.dispose();
        this.remoteMeshes.delete(id);
      }
    }
    for (const p of players) this.upsertRemotePlayer(p);
  }

  upsertRemotePlayer(p: RemotePlayer) {
    let entry = this.remoteMeshes.get(p.id);
    if (!entry) {
      const char = createCharacterModel(p.color, '#e0ac84', '#2b3a4d', p.name, p.color);
      char.group.position.set(p.x, p.y, p.z);
      this.scene.add(char.group);
      entry = { char, target: { ...p } };
      this.remoteMeshes.set(p.id, entry);
    } else {
      entry.target = { ...entry.target, ...p };
    }
  }

  updateRemotePlayer(id: string, data: Partial<RemotePlayer>) {
    const entry = this.remoteMeshes.get(id);
    if (!entry) return;
    Object.assign(entry.target, data);
  }

  removeRemotePlayer(id: string) {
    const entry = this.remoteMeshes.get(id);
    if (!entry) return;
    this.scene.remove(entry.char.group);
    entry.char.dispose();
    this.remoteMeshes.delete(id);
  }

  applyRemoteBlockDelta(x: number, y: number, z: number, blockId: number) {
    this.setBlock(x, y, z, blockId, false);
  }

  getDeltas(): [string, number][] {
    return Array.from(this.deltas.entries());
  }

  getStateForSave() {
    return {
      seed: this.gen.seed,
      dimension: this.vitals.dimension,
      worldTime: this.worldTime,
      weather: this.weather,
      deltas: this.getDeltas(),
      playerPos: { x: this.vitals.x, y: this.vitals.y, z: this.vitals.z, yaw: this.vitals.yaw, pitch: this.vitals.pitch },
      health: this.vitals.health,
      hunger: this.vitals.hunger,
      saturation: this.vitals.saturation,
    };
  }

  cyclePerspective(): CameraPerspective {
    const order: CameraPerspective[] = ['first', 'third-back', 'third-front'];
    const idx = order.indexOf(this.settings.perspective);
    const next = order[(idx + 1) % order.length];
    this.settings.perspective = next;
    this.showSubtitle(`Camera: ${next === 'first' ? 'First Person' : next === 'third-back' ? 'Third Person' : 'Front View'}`);
    return next;
  }

  respawnPlayer() {
    const sx = 8;
    const sz = 16;
    const sy = Math.max(SEA_LEVEL + 3, this.gen.getSurfaceHeight(sx, sz) + 3);
    this.vitals.x = sx + 0.5;
    this.vitals.y = sy;
    this.vitals.z = sz + 0.5;
    this.vitals.health = this.vitals.maxHealth;
    this.vitals.hunger = this.vitals.maxHunger;
    this.vitals.oxygen = 20;
    this.vitals.dead = false;
    this.vx = this.vy = this.vz = 0;
    this.fallStartY = sy;
  }

  feedPlayer(hunger: number, sat: number) {
    this.vitals.hunger = Math.min(this.vitals.maxHunger, this.vitals.hunger + hunger);
    this.vitals.saturation = Math.min(20, this.vitals.saturation + sat);
    soundEngine.playEat();
  }

  setTouchInput(moveX: number, moveY: number) {
    this.touchMove.x = moveX;
    this.touchMove.y = moveY;
  }

  addTouchLook(dx: number, dy: number) {
    this.touchLook.dx += dx;
    this.touchLook.dy += dy;
  }

  triggerJump() {
    this.jumpBufferTimer = 0.14;
  }

  triggerPrimaryAction() {
    this.swingProgress = 1.0;
    if (this.tryHitMob()) return;
    if (this.targetBlock && this.mode === 'creative') {
      this.breakTargetBlock();
    }
  }

  triggerSecondaryAction() {
    this.handleRightClick();
  }

  requestPointerLock() {
    try {
      if (!this.isTitleMode && !this.isPaused && document.pointerLockElement !== this.renderer.domElement) {
        this.renderer.domElement.requestPointerLock?.();
      }
    } catch {
      // ignore in restricted iframes
    }
  }

  // ============================================================================
  // Voxel Data Access & Chunk Management
  // ============================================================================
  private chunkKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private ensureChunk(cx: number, cz: number): ChunkEntry {
    const key = this.chunkKey(cx, cz);
    let entry = this.chunks.get(key);
    if (!entry) {
      const data = this.gen.generateChunkData(cx, cz);
      // Overlay saved/imported/multiplayer deltas inside this chunk
      const ox = cx * CHUNK_SIZE;
      const oz = cz * CHUNK_SIZE;
      for (const [dKey, bid] of this.deltas.entries()) {
        const [x, y, z] = dKey.split(',').map(Number);
        if (x >= ox && x < ox + CHUNK_SIZE && z >= oz && z < oz + CHUNK_SIZE && y >= 0 && y < CHUNK_HEIGHT) {
          data[x - ox + (z - oz) * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE] = bid;
        }
      }
      entry = { cx, cz, data, solidMesh: null, waterMesh: null, cutoutMesh: null };
      this.chunks.set(key, entry);
      this.dirtyChunks.add(key);
    }
    return entry;
  }

  getBlock(wx: number, wy: number, wz: number): number {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return BLOCK_ID.AIR;
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const z = Math.floor(wz);
    const dKey = `${x},${y},${z}`;
    const d = this.deltas.get(dKey);
    if (d !== undefined) return d;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(this.chunkKey(cx, cz));
    if (!chunk) return BLOCK_ID.AIR;
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    return chunk.data[lx + lz * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE];
  }

  setBlock(wx: number, wy: number, wz: number, blockId: number, syncNetwork = true) {
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const z = Math.floor(wz);
    if (y < 1 || y >= CHUNK_HEIGHT - 1) return;

    const dKey = `${x},${y},${z}`;
    this.deltas.set(dKey, blockId);
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(this.chunkKey(cx, cz));
    if (chunk) {
      const lx = x - cx * CHUNK_SIZE;
      const lz = z - cz * CHUNK_SIZE;
      chunk.data[lx + lz * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE] = blockId;
      this.dirtyChunks.add(this.chunkKey(cx, cz));
      if (lx === 0) this.dirtyChunks.add(this.chunkKey(cx - 1, cz));
      if (lx === CHUNK_SIZE - 1) this.dirtyChunks.add(this.chunkKey(cx + 1, cz));
      if (lz === 0) this.dirtyChunks.add(this.chunkKey(cx, cz - 1));
      if (lz === CHUNK_SIZE - 1) this.dirtyChunks.add(this.chunkKey(cx, cz + 1));
    }

    if (syncNetwork) {
      this.cb.onBlockMutated(x, y, z, blockId, true);
      this.redstone.onBlockChanged(x, y, z, this.getRedstoneAccess());
    }
  }

  private ensureChunksAround(wx: number, wz: number, radius: number) {
    const pcx = Math.floor(wx / CHUNK_SIZE);
    const pcz = Math.floor(wz / CHUNK_SIZE);
    const maxR = Math.min(radius, this.isSoftwareGl ? 3 : 6);
    for (let dx = -maxR; dx <= maxR; dx++) {
      for (let dz = -maxR; dz <= maxR; dz++) {
        if (dx * dx + dz * dz > (maxR + 0.5) * (maxR + 0.5)) continue;
        this.ensureChunk(pcx + dx, pcz + dz);
      }
    }
    // Unload far chunks to stay memory lean
    for (const [key, entry] of this.chunks.entries()) {
      if (Math.hypot(entry.cx - pcx, entry.cz - pcz) > maxR + 2.5) {
        this.disposeChunkMeshes(entry);
        this.chunks.delete(key);
        this.dirtyChunks.delete(key);
      }
    }
  }

  private rebuildChunk(entry: ChunkEntry) {
    const built = buildChunkMeshes(entry.cx, entry.cz, (x, y, z) => this.getBlock(x, y, z), this.settings.ambientOcclusion);
    this.disposeChunkMeshes(entry);

    const ox = entry.cx * CHUNK_SIZE;
    const oz = entry.cz * CHUNK_SIZE;

    if (built.solid) {
      const m = new THREE.Mesh(built.solid, this.solidMat);
      m.position.set(ox, 0, oz);
      m.receiveShadow = !this.isSoftwareGl;
      m.castShadow = !this.isSoftwareGl;
      this.scene.add(m);
      entry.solidMesh = m;
    }
    if (built.cutout) {
      const m = new THREE.Mesh(built.cutout, this.cutoutMat);
      m.position.set(ox, 0, oz);
      m.receiveShadow = !this.isSoftwareGl;
      m.castShadow = !this.isSoftwareGl;
      this.scene.add(m);
      entry.cutoutMesh = m;
    }
    if (built.water) {
      const m = new THREE.Mesh(built.water, this.waterMat);
      m.position.set(ox, 0, oz);
      m.renderOrder = 2;
      this.scene.add(m);
      entry.waterMesh = m;
    }
  }

  private disposeChunkMeshes(entry: ChunkEntry) {
    if (entry.solidMesh) {
      this.scene.remove(entry.solidMesh);
      entry.solidMesh.geometry.dispose();
      entry.solidMesh = null;
    }
    if (entry.cutoutMesh) {
      this.scene.remove(entry.cutoutMesh);
      entry.cutoutMesh.geometry.dispose();
      entry.cutoutMesh = null;
    }
    if (entry.waterMesh) {
      this.scene.remove(entry.waterMesh);
      entry.waterMesh.geometry.dispose();
      entry.waterMesh = null;
    }
  }

  private clearChunks() {
    for (const entry of this.chunks.values()) this.disposeChunkMeshes(entry);
    this.chunks.clear();
    this.dirtyChunks.clear();
  }

  // ============================================================================
  // Raycasting, Mining, Placing & Interactions
  // ============================================================================
  private updateTargetBlock() {
    const eyeY = this.vitals.y + (this.vitals.sneaking ? 1.42 : 1.62);
    const ox = this.vitals.x;
    const oy = eyeY;
    const oz = this.vitals.z;

    const cp = Math.cos(this.vitals.pitch);
    const dx = Math.sin(this.vitals.yaw) * cp;
    const dy = Math.sin(this.vitals.pitch);
    const dz = Math.cos(this.vitals.yaw) * cp;

    let prevX = Math.floor(ox);
    let prevY = Math.floor(oy);
    let prevZ = Math.floor(oz);

    const maxDist = 6.2;
    const step = 0.06;
    for (let t = 0.1; t <= maxDist; t += step) {
      const bx = Math.floor(ox + dx * t);
      const by = Math.floor(oy + dy * t);
      const bz = Math.floor(oz + dz * t);
      if (bx === prevX && by === prevY && bz === prevZ) continue;
      const id = this.getBlock(bx, by, bz);
      if (id !== BLOCK_ID.AIR && !registry.getBlock(id).liquid) {
        this.targetBlock = {
          x: bx,
          y: by,
          z: bz,
          nx: prevX - bx,
          ny: prevY - by,
          nz: prevZ - bz,
          id,
        };
        this.selectorBox.position.set(bx + 0.5, by + 0.5, bz + 0.5);
        this.selectorBox.visible = !this.isTitleMode && !this.isPaused;
        return;
      }
      prevX = bx;
      prevY = by;
      prevZ = bz;
    }

    this.targetBlock = null;
    this.selectorBox.visible = false;
    this.crackBox.visible = false;
    this.miningElapsed = 0;
  }

  private breakTargetBlock() {
    if (!this.targetBlock || this.mode === 'adventure' || this.mode === 'spectator') return;
    const { x, y, z, id } = this.targetBlock;
    const def = registry.getBlock(id);
    if (def.hardness > 1000 && this.mode !== 'creative') return;

    this.setBlock(x, y, z, BLOCK_ID.AIR, true);
    soundEngine.playBlockBreak(def.sound);
    this.spawnBreakParticles(x + 0.5, y + 0.5, z + 0.5, def.color, 14);
    this.shakeIntensity = Math.min(0.18, this.shakeIntensity + 0.06);
    this.swingProgress = 1.0;

    if (this.mode !== 'creative' && def.drops) {
      this.spawnDrop(x + 0.5, y + 0.5, z + 0.5, def.drops, def.dropCount ?? 1);
    }
    this.miningElapsed = 0;
    this.crackBox.visible = false;
  }

  private handleRightClick() {
    if (this.isTitleMode || this.isPaused || this.vitals.dead) return;
    const activeKey = this.cb.onGetActiveItemKey();
    const activeItem = activeKey ? registry.getItem(activeKey) : undefined;

    // Eat food if holding edible item
    if (activeItem?.category === 'food' && this.vitals.hunger < this.vitals.maxHunger && this.mode !== 'creative') {
      const used = this.cb.onConsumeActiveItem();
      if (used) {
        this.feedPlayer(activeItem.hungerRestore ?? 4, activeItem.saturationRestore ?? 2);
        this.swingProgress = 0.8;
        return;
      }
    }

    if (!this.targetBlock) return;
    const { x, y, z, nx, ny, nz, id } = this.targetBlock;
    const def = registry.getBlock(id);

    // Interactive blocks: stations, chests, levers, buttons, doors, TNT
    if (def.interactive && !this.vitals.sneaking) {
      if (def.interactive === 'lever') {
        const on = this.redstone.toggleLever(x, y, z, this.getRedstoneAccess());
        this.showSubtitle(`Lever ${on ? 'ON' : 'OFF'}`);
        return;
      }
      if (def.interactive === 'button') {
        this.redstone.pressButton(x, y, z, this.getRedstoneAccess());
        return;
      }
      if (def.interactive === 'door') {
        soundEngine.playClick();
        this.setBlock(x, y, z, BLOCK_ID.AIR, true);
        return;
      }
      if (def.interactive === 'tnt') {
        this.setBlock(x, y, z, BLOCK_ID.AIR, true);
        this.triggerExplosion(x, y, z, 3.6);
        return;
      }
      this.cb.onBlockInteract(def.interactive, x, y, z);
      return;
    }

    // Place block on targeted face
    if (!activeItem?.blockId || this.mode === 'spectator' || this.mode === 'adventure') return;
    const px = x + nx;
    const py = y + ny;
    const pz = z + nz;

    // Prevent placing inside player bounding box
    const overlapsPlayer =
      px + 1 > this.vitals.x - 0.3 &&
      px < this.vitals.x + 0.3 &&
      py + 1 > this.vitals.y &&
      py < this.vitals.y + 1.8 &&
      pz + 1 > this.vitals.z - 0.3 &&
      pz < this.vitals.z + 0.3;
    if (overlapsPlayer && registry.getBlock(activeItem.blockId).solid) return;

    const existing = this.getBlock(px, py, pz);
    if (existing !== BLOCK_ID.AIR && !registry.getBlock(existing).replaceable) return;

    this.setBlock(px, py, pz, activeItem.blockId, true);
    soundEngine.playBlockPlace(registry.getBlock(activeItem.blockId).sound);
    this.swingProgress = 0.85;
    if (this.mode !== 'creative') {
      this.cb.onConsumeActiveItem();
    }
  }

  private triggerExplosion(cx: number, cy: number, cz: number, radius: number) {
    soundEngine.playExplosion();
    this.shakeIntensity = Math.min(0.45, this.shakeIntensity + 0.32);
    this.hitstopTimer = 0.045;
    const r = Math.ceil(radius);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.hypot(dx, dy, dz) > radius) continue;
          const bx = Math.floor(cx + dx);
          const by = Math.floor(cy + dy);
          const bz = Math.floor(cz + dz);
          const id = this.getBlock(bx, by, bz);
          if (id === BLOCK_ID.AIR || id === BLOCK_ID.BEDROCK || id === BLOCK_ID.OBSIDIAN) continue;
          this.setBlock(bx, by, bz, BLOCK_ID.AIR, true);
        }
      }
    }
    this.spawnBreakParticles(cx + 0.5, cy + 0.5, cz + 0.5, '#ff8c24', 28);
    this.spawnBreakParticles(cx + 0.5, cy + 0.5, cz + 0.5, '#3b3d40', 22);

    const dist = Math.hypot(this.vitals.x - cx, this.vitals.y - cy, this.vitals.z - cz);
    if (dist < radius + 2 && this.mode !== 'creative' && this.mode !== 'spectator') {
      this.damagePlayer(Math.round((1 - dist / (radius + 2)) * 12));
    }
  }

  // ============================================================================
  // Particles, Dropped Items & Mobs AI
  // ============================================================================
  private spawnBreakParticles(x: number, y: number, z: number, hex: string, count: number) {
    const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5);
      const scale = 0.5 + Math.random() * 0.9;
      m.scale.setScalar(scale);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4.5,
        vy: Math.random() * 4.2 + 1.2,
        vz: (Math.random() - 0.5) * 4.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.4,
      });
    }
  }

  private spawnDrop(x: number, y: number, z: number, key: string, count: number) {
    const item = registry.getItem(key);
    const mat = new THREE.MeshStandardMaterial({ color: item?.color ?? '#d7dce0', roughness: 0.5, metalness: 0.15 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.droppedItems.push({ key, count, mesh, x, y, z, vy: 3.2, age: 0 });
  }

  private spawnInitialMobs() {
    const kinds: { kind: MobInfo['kind']; name: string; cat: MobInfo['category']; hp: number; dx: number; dz: number }[] = [
      { kind: 'pig', name: 'Pig', cat: 'passive', hp: 10, dx: -5, dz: 6 },
      { kind: 'cow', name: 'Cow', cat: 'passive', hp: 12, dx: 12, dz: -4 },
      { kind: 'sheep', name: 'Sheep', cat: 'passive', hp: 8, dx: -12, dz: -6 },
      { kind: 'chicken', name: 'Chicken', cat: 'passive', hp: 4, dx: 3, dz: 14 },
      { kind: 'villager', name: 'Villager', cat: 'villager', hp: 20, dx: 7, dz: 12 },
      { kind: 'golem', name: 'Iron Golem', cat: 'neutral', hp: 60, dx: 11, dz: 10 },
      { kind: 'bird', name: 'Bluebird', cat: 'flying', hp: 4, dx: -4, dz: 10 },
      { kind: 'zombie', name: 'Zombie', cat: 'hostile', hp: 20, dx: -20, dz: 18 },
      { kind: 'skeleton', name: 'Skeleton', cat: 'hostile', hp: 18, dx: 24, dz: -18 },
      { kind: 'creeper', name: 'Creeper', cat: 'hostile', hp: 20, dx: -18, dz: -20 },
      { kind: 'spider', name: 'Spider', cat: 'hostile', hp: 16, dx: 20, dz: 22 },
    ];
    kinds.forEach((k, i) => {
      const mx = 8 + k.dx;
      const mz = 8 + k.dz;
      const my = Math.max(SEA_LEVEL + 1, this.gen.getSurfaceHeight(mx, mz) + 1) + (k.cat === 'flying' ? 8 : 0);
      const mob: MobInfo = {
        id: `mob_${i}_${Date.now()}`,
        kind: k.kind,
        name: k.name,
        category: k.cat,
        x: mx + 0.5,
        y: my,
        z: mz + 0.5,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.random() * Math.PI * 2,
        health: k.hp,
        maxHealth: k.hp,
        hurtTimer: 0,
        fuseTimer: 0,
        attackWindup: 0,
        wanderTimer: 1 + Math.random() * 3,
        targetYaw: Math.random() * Math.PI * 2,
        state: 'wander',
      };
      this.mobs.push(mob);
      const handle = createMobMesh(mob);
      this.scene.add(handle.group);
      this.mobHandles.set(mob.id, handle);
    });
  }

  private clearMobs() {
    for (const h of this.mobHandles.values()) this.scene.remove(h.group);
    this.mobHandles.clear();
    this.mobs = [];
  }

  private tryHitMob(): boolean {
    const activeKey = this.cb.onGetActiveItemKey();
    const dmg = activeKey ? registry.getItem(activeKey)?.damage ?? 2 : 2;
    const eyeY = this.vitals.y + 1.5;
    const cp = Math.cos(this.vitals.pitch);
    const fx = Math.sin(this.vitals.yaw) * cp;
    const fy = Math.sin(this.vitals.pitch);
    const fz = Math.cos(this.vitals.yaw) * cp;

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const dx = m.x - this.vitals.x;
      const dy = m.y + 0.8 - eyeY;
      const dz = m.z - this.vitals.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 4.2) continue;
      const dot = (dx * fx + dy * fy + dz * fz) / Math.max(0.01, dist);
      if (dot > 0.72) {
        m.health -= dmg;
        m.hurtTimer = 0.25;
        m.vy = 3.8;
        m.vx = fx * 5.2;
        m.vz = fz * 5.2;
        if (m.category === 'passive') m.state = 'flee';
        soundEngine.playHurt();
        this.spawnBreakParticles(m.x, m.y + 0.9, m.z, '#e03131', 8);
        this.hitstopTimer = 0.035;
        this.shakeIntensity = Math.min(0.22, this.shakeIntensity + 0.08);
        if (m.health <= 0) {
          this.handleMobDeath(m, i);
        }
        return true;
      }
    }
    return false;
  }

  private handleMobDeath(m: MobInfo, idx: number) {
    const handle = this.mobHandles.get(m.id);
    if (handle) {
      this.scene.remove(handle.group);
      this.mobHandles.delete(m.id);
    }
    this.mobs.splice(idx, 1);
    const drops: Record<MobInfo['kind'], string> = {
      pig: 'raw_porkchop',
      cow: 'raw_porkchop',
      sheep: 'oak_planks',
      chicken: 'apple',
      villager: 'emerald',
      zombie: 'rotten_flesh',
      skeleton: 'bone',
      creeper: 'gunpowder',
      spider: 'string',
      squid: 'coal',
      bird: 'apple',
      golem: 'iron_ingot',
    };
    this.spawnDrop(m.x, m.y + 0.5, m.z, drops[m.kind], m.kind === 'golem' ? 4 : 1);
    this.vitals.xp += 12;
    if (this.vitals.xp >= 100) {
      this.vitals.xp -= 100;
      this.vitals.level++;
      this.showSubtitle(`Level up! Level ${this.vitals.level}`);
    }
  }

  private damagePlayer(amount: number) {
    if (amount <= 0 || this.mode === 'creative' || this.mode === 'spectator' || this.vitals.dead) return;
    const reduced = Math.max(1, Math.round(amount * (1 - Math.min(0.75, this.vitals.armor * 0.04))));
    this.vitals.health = Math.max(0, this.vitals.health - reduced);
    this.hitFlash = 1.0;
    this.shakeIntensity = Math.min(0.35, this.shakeIntensity + 0.16);
    soundEngine.playHurt();
    if (this.vitals.health <= 0) {
      this.vitals.dead = true;
      this.showSubtitle(this.mode === 'hardcore' ? 'You perished in Hardcore mode.' : 'You died. Click Respawn to continue.');
    }
  }

  private showSubtitle(text: string) {
    this.subtitle = text;
    this.subtitleTimer = 3.2;
  }

  // ============================================================================
  // Main Loop & Simulation
  // ============================================================================
  private startLoop() {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.stepSimulation(dt);
      }

      if (!this.isSoftwareGl && this.composer && this.settings.renderMode === 'pathtracing') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      if (now - this.lastHudPush > 90) {
        this.lastHudPush = now;
        this.pushHudSnapshot();
      }

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private stepSimulation(dt: number) {
    this.elapsedTime += dt;
    this.waterTimeUniform.value = this.elapsedTime;

    // Drain chunk rebuild queue (max 3 per frame to maintain buttery 60fps)
    let built = 0;
    for (const key of Array.from(this.dirtyChunks)) {
      const entry = this.chunks.get(key);
      this.dirtyChunks.delete(key);
      if (entry) {
        this.rebuildChunk(entry);
        built++;
        if (built >= (this.isSoftwareGl ? 6 : 3)) break;
      }
    }

    // Advance dynamic Day/Night cycle
    this.worldTime = (this.worldTime + dt * (this.isTitleMode ? 0.006 : 0.0018)) % 1;
    this.updateAtmosphereAndWeather(dt);

    // Drift clouds smoothly
    this.cloudsGroup.children.forEach((c, i) => {
      c.position.x += dt * (1.2 + (i % 3) * 0.35);
      if (c.position.x > 110) c.position.x = -110;
    });

    // Redstone timers
    this.redstone.tick(dt, this.getRedstoneAccess());

    // Live scenic camera pan on Title Screen
    if (this.isTitleMode) {
      const angle = this.elapsedTime * 0.14 + 0.6;
      const rad = 26;
      const cx = 8 + Math.cos(angle) * rad;
      const cz = 8 + Math.sin(angle) * rad;
      const ground = Math.max(SEA_LEVEL + 8, this.gen.getSurfaceHeight(cx, cz) + 12);
      this.camera.position.set(cx, ground + 6 + Math.sin(this.elapsedTime * 0.2) * 2.5, cz);
      this.camera.lookAt(8, SEA_LEVEL + 5.5, 8);
      this.firstPersonArm.visible = false;
      this.playerMesh.group.visible = false;
      this.selectorBox.visible = false;
      return;
    }

    // Update remote multiplayer players with smooth exponential damping
    for (const entry of this.remoteMeshes.values()) {
      const g = entry.char.group;
      const t = entry.target;
      const prevX = g.position.x;
      const prevZ = g.position.z;
      g.position.x = THREE.MathUtils.damp(g.position.x, t.x, 12, dt);
      g.position.y = THREE.MathUtils.damp(g.position.y, t.y, 12, dt);
      g.position.z = THREE.MathUtils.damp(g.position.z, t.z, 12, dt);
      g.rotation.y = THREE.MathUtils.damp(g.rotation.y, t.yaw, 12, dt);
      const moving = Math.hypot(g.position.x - prevX, g.position.z - prevZ) > 0.008;
      entry.char.animate(this.elapsedTime, moving, t.swinging ? 0.9 : 0, t.sneaking);
      const held = registry.getItem(t.heldItemId);
      if (held) entry.char.setHeldColor(held.color);
    }

    if (!this.isPaused && !this.vitals.dead) {
      this.updatePlayerPhysics(dt);
      this.updateTargetBlock();
      this.updateMining(dt);
      this.updateSurvivalVitals(dt);
    }

    this.updateCamera(dt);
    this.updateMobs(dt);
    this.updateParticles(dt);
    this.updateDroppedItems(dt);

    // Decay feedback timers
    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.8);
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    this.swingProgress = Math.max(0, this.swingProgress - dt * 4.5);
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) this.subtitle = '';
    }
  }

  private updateAtmosphereAndWeather(dt: number) {
    // 0.0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
    const sunAngle = (this.worldTime - 0.25) * Math.PI * 2;
    const sy = Math.sin(sunAngle);
    const sx = Math.cos(sunAngle);
    const sz = 0.34;
    const sunDir = _v1.set(sx, sy, sz).normalize();
    this.skyUniforms.uSunDir.value.copy(sunDir);

    const daylight = THREE.MathUtils.clamp((sy + 0.15) / 0.55, 0, 1);
    const sunsetAmt = Math.max(0, 1 - Math.abs(sy) * 3.2) * (sx > -0.95 ? 1 : 0);
    const stormDim = this.weather === 'storm' ? 0.42 : this.weather === 'rain' || this.weather === 'fog' ? 0.65 : this.weather === 'dust' ? 0.7 : 1.0;

    // Color transitions
    const dayTop = new THREE.Color('#2868b8');
    const nightTop = new THREE.Color('#09111f');
    const dayHor = new THREE.Color(this.weather === 'dust' ? '#c8a87a' : this.weather === 'fog' ? '#b8c4cf' : '#b8d7f0');
    const sunsetHor = new THREE.Color('#f08a52');
    const nightHor = new THREE.Color('#132033');

    if (this.vitals.dimension === 'nether') {
      this.skyUniforms.uTopColor.value.set('#380f0c');
      this.skyUniforms.uHorizonColor.value.set('#7a2614');
      this.sunLight.intensity = 0.45;
      this.hemiLight.color.set('#d95a2b');
      this.hemiLight.groundColor.set('#2b110d');
      this.hemiLight.intensity = 0.9;
      (this.scene.fog as THREE.FogExp2).color.set('#5e1d12');
      (this.scene.fog as THREE.FogExp2).density = 0.024;
    } else if (this.vitals.dimension === 'end') {
      this.skyUniforms.uTopColor.value.set('#0e0a1a');
      this.skyUniforms.uHorizonColor.value.set('#221736');
      this.sunLight.intensity = 0.55;
      this.hemiLight.color.set('#a88bf5');
      this.hemiLight.intensity = 0.72;
      (this.scene.fog as THREE.FogExp2).color.set('#1a122b');
      (this.scene.fog as THREE.FogExp2).density = 0.015;
    } else {
      this.skyUniforms.uTopColor.value.copy(nightTop).lerp(dayTop, daylight * stormDim);
      this.skyUniforms.uHorizonColor.value.copy(nightHor).lerp(dayHor, daylight * stormDim).lerp(sunsetHor, sunsetAmt * 0.65);
      const glowMult = this.settings.renderMode === 'pathtracing' ? 1.6 : this.settings.renderMode === 'realistic' ? 1.1 : 0.65;
      this.skyUniforms.uSunGlow.value = daylight * stormDim * glowMult;
      this.skyUniforms.uNight.value = 1 - daylight;

      this.sunLight.position.set(this.vitals.x + sx * 65, Math.max(8, sy * 85), this.vitals.z + sz * 65);
      this.sunLight.target.position.set(this.vitals.x, this.vitals.y, this.vitals.z);
      const sunTint = this.settings.renderMode === 'pathtracing' ? (sunsetAmt > 0.35 ? '#ff9d54' : '#ffecd2') : sunsetAmt > 0.35 ? '#ffb273' : '#fff4db';
      this.sunLight.color.set(sunTint);
      const sunMult = this.settings.renderMode === 'pathtracing' ? 1.28 : this.settings.renderMode === 'realistic' ? 1.05 : 0.92;
      this.sunLight.intensity = (daylight * 1.95 * stormDim * sunMult) + this.lightningFlash * 3.5;

      this.moonLight.intensity = (1 - daylight) * 0.5 + 0.08;
      this.hemiLight.intensity = 0.38 + daylight * (this.settings.renderMode === 'pathtracing' ? 0.72 : 0.55) * stormDim + this.lightningFlash * 0.8;
      this.bounceLight.intensity = (this.settings.renderMode === 'pathtracing' ? 0.75 : this.settings.renderMode === 'realistic' ? 0.32 : 0.08) * daylight * stormDim;

      const fog = this.scene.fog as THREE.FogExp2;
      if (this.vitals.inWater) {
        fog.color.set('#134f6e');
        fog.density = 0.075;
      } else {
        fog.color.copy(this.skyUniforms.uHorizonColor.value);
        fog.density = this.weather === 'fog' ? 0.032 : this.weather === 'dust' ? 0.028 : this.weather === 'storm' ? 0.02 : this.settings.fogDensity;
      }
      this.scene.background = fog.color.clone();
    }

    (this.stars.material as THREE.PointsMaterial).opacity = (1 - daylight) * 0.9;
    this.skyMesh.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);

    // Weather particles & lightning
    const activeWeather = this.weather !== 'clear' && this.weather !== 'fog' && this.vitals.dimension === 'overworld';
    this.weatherMat.opacity = activeWeather ? (this.weather === 'dust' ? 0.52 : 0.72) : 0;
    if (activeWeather) {
      this.weatherMat.color.set(this.weather === 'snow' ? '#ffffff' : this.weather === 'dust' ? '#d4b282' : '#9cc8f0');
      this.weatherMat.size = this.weather === 'snow' ? 0.28 : this.weather === 'dust' ? 0.32 : 0.16;
      const fallSpeed = this.weather === 'snow' ? 3.2 : this.weather === 'dust' ? 1.8 : 22;
      const windX = this.weather === 'dust' ? 10 : this.weather === 'storm' ? 5.5 : 1.2;
      const pos = this.weatherPositions;
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] += windX * dt;
        pos[i + 1] -= fallSpeed * dt;
        if (pos[i + 1] < -10) pos[i + 1] = 18;
        if (pos[i] > 19) pos[i] = -19;
      }
      (this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      this.weatherPoints.position.set(this.vitals.x, this.vitals.y + 4, this.vitals.z);
    }

    if (this.weather === 'storm' && !this.isTitleMode) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 5 + Math.random() * 9;
        soundEngine.playThunder();
        this.showSubtitle('Thunder rumbles');
      }
    }
  }

  private isSolidAt(x: number, y: number, z: number): boolean {
    const id = this.getBlock(x, y, z);
    if (id === BLOCK_ID.AIR) return false;
    return registry.getBlock(id).solid;
  }

  private collidesAt(x: number, y: number, z: number): boolean {
    if (this.mode === 'spectator') return false;
    const hw = 0.29;
    const h = 1.76;
    for (let bx = Math.floor(x - hw); bx <= Math.floor(x + hw); bx++) {
      for (let by = Math.floor(y); by <= Math.floor(y + h); by++) {
        for (let bz = Math.floor(z - hw); bz <= Math.floor(z + hw); bz++) {
          if (this.isSolidAt(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  private updatePlayerPhysics(dt: number) {
    // Apply touch look delta
    if (this.touchLook.dx !== 0 || this.touchLook.dy !== 0) {
      const sens = 0.004 * this.settings.mouseSensitivity;
      this.vitals.yaw -= this.touchLook.dx * sens;
      this.vitals.pitch = THREE.MathUtils.clamp(
        this.vitals.pitch - this.touchLook.dy * sens * (this.settings.invertMouse ? -1 : 1),
        -1.52,
        1.52,
      );
      this.touchLook.dx = 0;
      this.touchLook.dy = 0;
    }

    // Input direction
    let moveFwd = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0) - this.touchMove.y;
    let moveRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0) + this.touchMove.x;
    const len = Math.hypot(moveFwd, moveRight);
    if (len > 1) {
      moveFwd /= len;
      moveRight /= len;
    }

    this.vitals.sneaking = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.vitals.sprinting = (this.keys.has('ControlLeft') || this.keys.has('KeyR')) && moveFwd > 0.2 && !this.vitals.sneaking;

    const headBlock = this.getBlock(this.vitals.x, this.vitals.y + 1.5, this.vitals.z);
    const feetBlock = this.getBlock(this.vitals.x, this.vitals.y + 0.2, this.vitals.z);
    this.vitals.inWater = headBlock === BLOCK_ID.WATER || feetBlock === BLOCK_ID.WATER;

    _forward.set(Math.sin(this.vitals.yaw), 0, Math.cos(this.vitals.yaw));
    _right.set(-Math.cos(this.vitals.yaw), 0, Math.sin(this.vitals.yaw));

    const baseSpeed = this.vitals.flying ? 11.5 : this.vitals.sneaking ? 2.4 : this.vitals.sprinting ? 7.2 : 4.8;
    const wishX = (_forward.x * moveFwd + _right.x * moveRight) * baseSpeed;
    const wishZ = (_forward.z * moveFwd + _right.z * moveRight) * baseSpeed;

    const accel = this.vitals.onGround || this.vitals.flying ? 14 : 5;
    this.vx = THREE.MathUtils.damp(this.vx, wishX, accel, dt);
    this.vz = THREE.MathUtils.damp(this.vz, wishZ, accel, dt);

    // Coyote time & jump buffer
    if (this.vitals.onGround) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.vitals.flying) {
      const up = (this.keys.has('Space') ? 1 : 0) - (this.vitals.sneaking ? 1 : 0);
      this.vy = THREE.MathUtils.damp(this.vy, up * 9.5, 10, dt);
    } else if (this.vitals.inWater) {
      this.vy -= 5.2 * dt;
      if (this.keys.has('Space')) this.vy = Math.min(4.8, this.vy + 18 * dt);
      this.vy *= 0.92;
    } else {
      this.vy -= 26.0 * dt;
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = 8.9;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.vitals.onGround = false;
      }
    }

    // Separate-axis voxel AABB collision + auto-jump option
    const nextX = this.vitals.x + this.vx * dt;
    if (!this.collidesAt(nextX, this.vitals.y, this.vitals.z)) {
      if (!(this.vitals.sneaking && this.vitals.onGround && !this.collidesAt(nextX, this.vitals.y - 0.12, this.vitals.z))) {
        this.vitals.x = nextX;
      } else {
        this.vx = 0;
      }
    } else if (this.settings.autoJump && this.vitals.onGround && !this.collidesAt(nextX, this.vitals.y + 1.05, this.vitals.z)) {
      this.vy = 7.4;
    } else {
      this.vx = 0;
    }

    const nextZ = this.vitals.z + this.vz * dt;
    if (!this.collidesAt(this.vitals.x, this.vitals.y, nextZ)) {
      if (!(this.vitals.sneaking && this.vitals.onGround && !this.collidesAt(this.vitals.x, this.vitals.y - 0.12, nextZ))) {
        this.vitals.z = nextZ;
      } else {
        this.vz = 0;
      }
    } else if (this.settings.autoJump && this.vitals.onGround && !this.collidesAt(this.vitals.x, this.vitals.y + 1.05, nextZ)) {
      this.vy = 7.4;
    } else {
      this.vz = 0;
    }

    const nextY = this.vitals.y + this.vy * dt;
    if (!this.collidesAt(this.vitals.x, nextY, this.vitals.z)) {
      this.vitals.y = nextY;
      this.vitals.onGround = false;
      if (!this.wasInAir) {
        this.fallStartY = this.vitals.y;
        this.wasInAir = true;
      }
    } else {
      if (this.vy < 0) {
        if (this.wasInAir && !this.vitals.flying && !this.vitals.inWater) {
          const drop = this.fallStartY - this.vitals.y;
          if (drop > 4.2) {
            this.damagePlayer(Math.floor(drop - 3.2));
          }
        }
        this.vitals.onGround = true;
        this.wasInAir = false;
        this.vitals.y = Math.floor(this.vitals.y + 0.05);
      }
      this.vy = 0;
    }

    // Clamp to floor safety
    if (this.vitals.y < 1.5) {
      this.vitals.y = 40;
      this.vy = 0;
      this.damagePlayer(4);
    }

    // Footstep audio
    const horizSpeed = Math.hypot(this.vx, this.vz);
    if (this.vitals.onGround && horizSpeed > 1.2) {
      const below = this.getBlock(this.vitals.x, this.vitals.y - 0.2, this.vitals.z);
      soundEngine.playStep(registry.getBlock(below).sound);
      this.walkAnimTime += dt * (this.vitals.sprinting ? 1.45 : 1.0);
    }

    this.vitals.biome = this.gen.getBiome(this.vitals.x, this.vitals.z);
    this.ensureChunksAround(this.vitals.x, this.vitals.z, this.settings.renderDistance);

    // Broadcast live state to multiplayer room
    if (this.mpConnected) {
      this.cb.onMoveBroadcast({
        x: this.vitals.x,
        y: this.vitals.y,
        z: this.vitals.z,
        yaw: this.vitals.yaw,
        pitch: this.vitals.pitch,
        heldItemId: this.cb.onGetActiveItemKey() || 'grass',
        sneaking: this.vitals.sneaking,
        swinging: this.swingProgress > 0.2,
        health: this.vitals.health,
      });
    }
  }

  private updateMining(dt: number) {
    if (!this.mouseLeftDown || !this.targetBlock || this.mode === 'spectator' || this.mode === 'adventure') {
      this.miningElapsed = 0;
      this.crackBox.visible = false;
      return;
    }

    const key = `${this.targetBlock.x},${this.targetBlock.y},${this.targetBlock.z}`;
    if (key !== this.miningPosKey) {
      this.miningPosKey = key;
      this.miningElapsed = 0;
    }

    const def = registry.getBlock(this.targetBlock.id);
    if (this.mode === 'creative') {
      this.breakTargetBlock();
      return;
    }
    const activeKey = this.cb.onGetActiveItemKey();
    const activeItem = activeKey ? registry.getItem(activeKey) : undefined;
    const toolBonus = activeItem?.toolType === def.toolType ? activeItem?.miningSpeed ?? 2.0 : 1.0;
    const duration = Math.max(0.18, def.hardness / toolBonus);

    this.miningElapsed += dt;
    this.swingProgress = Math.max(this.swingProgress, 0.4 + Math.sin(this.elapsedTime * 16) * 0.4);
    const pct = Math.min(1, this.miningElapsed / duration);

    this.crackBox.position.set(this.targetBlock.x + 0.5, this.targetBlock.y + 0.5, this.targetBlock.z + 0.5);
    (this.crackBox.material as THREE.MeshBasicMaterial).opacity = pct * 0.52;
    this.crackBox.visible = true;

    if (pct >= 1) {
      this.breakTargetBlock();
    }
  }

  private updateSurvivalVitals(dt: number) {
    if (this.mode === 'creative' || this.mode === 'spectator') return;
    // Oxygen underwater
    if (this.vitals.inWater && this.getBlock(this.vitals.x, this.vitals.y + 1.6, this.vitals.z) === BLOCK_ID.WATER) {
      this.vitals.oxygen = Math.max(0, this.vitals.oxygen - dt * 1.8);
      if (this.vitals.oxygen <= 0 && Math.floor(this.elapsedTime * 2) !== Math.floor((this.elapsedTime - dt) * 2)) {
        this.damagePlayer(1);
      }
    } else {
      this.vitals.oxygen = Math.min(20, this.vitals.oxygen + dt * 5);
    }

    // Hunger & regeneration
    this.hungerTimer += dt * (this.vitals.sprinting ? 2.4 : 0.7);
    if (this.hungerTimer >= 16) {
      this.hungerTimer = 0;
      if (this.vitals.saturation > 0) this.vitals.saturation = Math.max(0, this.vitals.saturation - 1);
      else if (this.vitals.hunger > 0) this.vitals.hunger = Math.max(0, this.vitals.hunger - 1);
      else if (this.difficulty !== 'peaceful') this.damagePlayer(1);
    }
    if (this.vitals.hunger >= 18 && this.vitals.health < this.vitals.maxHealth && Math.floor(this.elapsedTime) !== Math.floor(this.elapsedTime - dt)) {
      this.vitals.health = Math.min(this.vitals.maxHealth, this.vitals.health + 0.5);
    }
  }

  private updateCamera(dt: number) {
    const eyeY = this.vitals.y + (this.vitals.sneaking ? 1.42 : 1.62);
    const cp = Math.cos(this.vitals.pitch);
    const lookX = Math.sin(this.vitals.yaw) * cp;
    const lookY = Math.sin(this.vitals.pitch);
    const lookZ = Math.cos(this.vitals.yaw) * cp;

    // Sprint FOV kick
    const targetFov = this.settings.fov + (this.vitals.sprinting ? 8 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.2) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    if (this.settings.perspective === 'first') {
      this.camera.position.set(this.vitals.x + shakeX, eyeY + shakeY, this.vitals.z);
      this.camera.lookAt(this.vitals.x + lookX * 5, eyeY + lookY * 5, this.vitals.z + lookZ * 5);
      this.playerMesh.group.visible = false;
      this.firstPersonArm.visible = true;

      // Held item tint & swing bob
      const activeKey = this.cb.onGetActiveItemKey();
      const item = activeKey ? registry.getItem(activeKey) : undefined;
      this.firstPersonItemMesh.visible = Boolean(item);
      if (item) {
        (this.firstPersonItemMesh.material as THREE.MeshStandardMaterial).color.set(item.color);
      }
      const bob = Math.hypot(this.vx, this.vz) > 0.5 && this.vitals.onGround ? Math.sin(this.walkAnimTime * 9) * 0.025 : 0;
      this.firstPersonArm.position.set(0, bob - this.swingProgress * 0.08, 0);
      this.firstPersonArm.rotation.x = -this.swingProgress * 0.65;
    } else {
      const dist = 4.6;
      const sign = this.settings.perspective === 'third-back' ? -1 : 1;
      const camX = this.vitals.x + lookX * dist * sign + shakeX;
      const camY = eyeY + lookY * dist * sign + 0.9 + shakeY;
      const camZ = this.vitals.z + lookZ * dist * sign;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(this.vitals.x, eyeY - 0.1, this.vitals.z);
      this.firstPersonArm.visible = false;
      this.playerMesh.group.visible = true;
      this.playerMesh.group.position.set(this.vitals.x, this.vitals.y, this.vitals.z);
      this.playerMesh.group.rotation.y = this.vitals.yaw;
      const moving = Math.hypot(this.vx, this.vz) > 0.5;
      this.playerMesh.animate(this.elapsedTime, moving, this.swingProgress, this.vitals.sneaking);
    }
  }

  private updateMobs(dt: number) {
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (m.hurtTimer > 0) m.hurtTimer -= dt;
      const dx = this.vitals.x - m.x;
      const dz = this.vitals.z - m.z;
      const dist = Math.hypot(dx, dz);

      if (m.category === 'flying') {
        m.wanderTimer -= dt;
        if (m.wanderTimer <= 0) {
          m.targetYaw += (Math.random() - 0.5) * 2.2;
          m.wanderTimer = 2 + Math.random() * 2;
        }
        m.yaw = THREE.MathUtils.damp(m.yaw, m.targetYaw, 3, dt);
        m.x += Math.sin(m.yaw) * 3.1 * dt;
        m.z += Math.cos(m.yaw) * 3.1 * dt;
        m.y = Math.max(SEA_LEVEL + 9, this.gen.getSurfaceHeight(m.x, m.z) + 10) + Math.sin(this.elapsedTime * 2 + i) * 1.2;
      } else {
        const hostileActive = m.category === 'hostile' && this.difficulty !== 'peaceful' && this.mode !== 'creative' && !this.isTitleMode && dist < 16;
        if (hostileActive) {
          m.yaw = Math.atan2(dx, dz);
          const speed = m.kind === 'spider' ? 3.2 : 2.3;
          if (dist > 1.35) {
            m.vx = THREE.MathUtils.damp(m.vx, Math.sin(m.yaw) * speed, 6, dt);
            m.vz = THREE.MathUtils.damp(m.vz, Math.cos(m.yaw) * speed, 6, dt);
            m.fuseTimer = Math.max(0, m.fuseTimer - dt);
          } else {
            m.vx = m.vz = 0;
            if (m.kind === 'creeper') {
              m.fuseTimer += dt;
              if (m.fuseTimer >= 1.5) {
                this.triggerExplosion(m.x, m.y, m.z, 3.0);
                this.handleMobDeath(m, i);
                continue;
              }
            } else {
              m.attackWindup += dt;
              if (m.attackWindup >= 0.9) {
                m.attackWindup = 0;
                this.damagePlayer(this.difficulty === 'hard' ? 4 : this.difficulty === 'easy' ? 2 : 3);
              }
            }
          }
        } else {
          m.wanderTimer -= dt;
          if (m.wanderTimer <= 0) {
            m.targetYaw = Math.random() * Math.PI * 2;
            m.wanderTimer = 2.5 + Math.random() * 4;
            m.state = Math.random() > 0.35 ? 'wander' : 'idle';
          }
          m.yaw = THREE.MathUtils.damp(m.yaw, m.targetYaw, 4, dt);
          const spd = m.state === 'flee' ? 3.8 : m.state === 'wander' ? 1.1 : 0;
          m.vx = THREE.MathUtils.damp(m.vx, Math.sin(m.yaw) * spd, 6, dt);
          m.vz = THREE.MathUtils.damp(m.vz, Math.cos(m.yaw) * spd, 6, dt);
        }

        // Ground-snapped mob gravity
        m.vy -= 22 * dt;
        const nx = m.x + m.vx * dt;
        const nz = m.z + m.vz * dt;
        const groundY = this.gen.getSurfaceHeight(nx, nz) + 1;
        m.x = nx;
        m.z = nz;
        m.y += m.vy * dt;
        if (m.y < groundY) {
          m.y = groundY;
          m.vy = 0;
        }
      }

      const h = this.mobHandles.get(m.id);
      h?.updateVisual(m, this.elapsedTime);
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 6;
      p.mesh.scale.multiplyScalar(0.95);
    }
  }

  private updateDroppedItems(dt: number) {
    for (let i = this.droppedItems.length - 1; i >= 0; i--) {
      const d = this.droppedItems[i];
      d.age += dt;
      d.vy -= 14 * dt;
      d.y += d.vy * dt;
      const floor = Math.floor(d.y);
      if (this.isSolidAt(d.x, floor, d.z)) {
        d.y = floor + 1.25;
        d.vy = 0;
      }
      d.mesh.position.set(d.x, d.y + Math.sin(this.elapsedTime * 3.2 + i) * 0.1, d.z);
      d.mesh.rotation.y += dt * 1.8;

      const dist = Math.hypot(d.x - this.vitals.x, d.y - (this.vitals.y + 0.8), d.z - this.vitals.z);
      if (dist < 2.2 && d.age > 0.25 && !this.isTitleMode) {
        // Magnetic pull toward player
        d.x = THREE.MathUtils.damp(d.x, this.vitals.x, 12, dt);
        d.z = THREE.MathUtils.damp(d.z, this.vitals.z, 12, dt);
        if (dist < 1.15) {
          if (this.cb.onCollectItem(d.key, d.count)) {
            soundEngine.playPickup();
            this.scene.remove(d.mesh);
            d.mesh.geometry.dispose();
            (d.mesh.material as THREE.Material).dispose();
            this.droppedItems.splice(i, 1);
          }
        }
      }
      if (d.age > 120) {
        this.scene.remove(d.mesh);
        this.droppedItems.splice(i, 1);
      }
    }
  }

  private pushHudSnapshot() {
    const tDef = this.targetBlock ? registry.getBlock(this.targetBlock.id) : null;
    this.cb.onHudUpdate({
      vitals: { ...this.vitals },
      worldTime: this.worldTime,
      weather: this.weather,
      fps: this.currentFps,
      loadedChunks: this.chunks.size,
      entityCount: this.mobs.length + this.remoteMeshes.size,
      targetBlock:
        this.targetBlock && tDef
          ? {
              key: tDef.key,
              name: tDef.name,
              x: this.targetBlock.x,
              y: this.targetBlock.y,
              z: this.targetBlock.z,
              power: this.redstone.getPower(this.targetBlock.x, this.targetBlock.y, this.targetBlock.z),
            }
          : null,
      miningProgress: this.miningElapsed,
      activeSlot: 0,
      subtitle: this.subtitle,
      hitFlash: this.hitFlash,
      lightningFlash: this.lightningFlash,
      pointerLocked: this.pointerLocked,
      mpConnected: this.mpConnected,
      mpPlayerCount: this.remoteMeshes.size + (this.mpConnected ? 1 : 0),
      mpRoomName: this.mpRoomName,
    });
  }

  // ============================================================================
  // Event Binding & Cleanup
  // ============================================================================
  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
    if (this.isTitleMode || this.isPaused) return;
    soundEngine.unlock();
    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      const now = performance.now();
      if (this.mode === 'creative' && now - this.lastSpaceTap < 280) {
        this.vitals.flying = !this.vitals.flying;
        this.showSubtitle(this.vitals.flying ? 'Flight enabled' : 'Flight disabled');
      }
      this.lastSpaceTap = now;
      this.jumpBufferTimer = 0.14;
    }
    if (e.code === 'F5') {
      e.preventDefault();
      this.cyclePerspective();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.isTitleMode || this.isPaused || !this.pointerLocked) return;
    const sens = 0.0022 * this.settings.mouseSensitivity;
    this.vitals.yaw -= e.movementX * sens;
    this.vitals.pitch = THREE.MathUtils.clamp(
      this.vitals.pitch - e.movementY * sens * (this.settings.invertMouse ? -1 : 1),
      -1.52,
      1.52,
    );
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.isTitleMode || this.isPaused) return;
    soundEngine.unlock();
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.mouseLeftDown = true;
      this.swingProgress = 1.0;
      if (this.tryHitMob()) return;
    } else if (e.button === 2) {
      this.handleRightClick();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseLeftDown = false;
      this.miningElapsed = 0;
      this.crackBox.visible = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onPointerLock = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.cb.onPointerLockChange(this.pointerLocked);
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.mouseLeftDown = false;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLock);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLock);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearChunks();
    this.clearMobs();
    this.playerMesh.dispose();
    this.atlas.dispose();
    this.pmrem.dispose();
    this.solidMat.dispose();
    this.cutoutMat.dispose();
    this.waterMat.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
