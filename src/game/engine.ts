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
import { buildFuturisticArm, buildHeldItemModel, disposeViewmodelChildren } from './viewmodel';
import {
  ActiveEffect,
  BossInfo,
  CameraPerspective,
  CustomEntityDef,
  DEFAULT_GAME_RULES,
  Difficulty,
  DimensionId,
  EffectType,
  GameMode,
  GameRules,
  GameSettings,
  HudSnapshot,
  MobInfo,
  MobKind,
  PackManifest,
  PlayerVitals,
  RemotePlayer,
  RenderMode,
  ScoreboardState,
  VillagerTrade,
  WeatherType,
} from './types';
import { EFFECT_META, getBiomeTemperature } from './gameplay';
import { CHUNK_HEIGHT, CHUNK_SIZE, SEA_LEVEL, WorldGenerator } from './worldGen';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onBlockInteract: (blockKey: string, x: number, y: number, z: number) => void;
  onCollectItem: (itemKey: string, count: number) => boolean;
  onConsumeActiveItem: () => string | null;
  onGetActiveItemKey: () => string | null;
  onGetOffhandKey?: () => string | null;
  onBlockMutated: (x: number, y: number, z: number, blockId: number, syncNetwork: boolean) => void;
  onPointerLockChange: (locked: boolean) => void;
  onHotbarWheel?: (delta: number) => void;
  onDropHeld?: () => void;
  onSwapOffhand?: () => void;
  onOpenInventory?: () => void;
  onOpenChat?: (withSlash: boolean) => void;
  onToggleHideHud?: () => void;
  onToggleDebug?: () => void;
  onTogglePlayerList?: (open?: boolean) => void;
  onOpenTrade?: (profession: VillagerTrade['profession']) => void;
  onAchievement?: (id: string) => void;
  onBreakBlockEvent?: (blockKey: string, x: number, y: number, z: number) => void;
  onPlaceBlockEvent?: (blockKey: string, x: number, y: number, z: number) => void;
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
  private orbitalGroup: THREE.Group;
  private horizonBeacons: THREE.Group;
  private stars: THREE.Points;
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;
  private weatherMat: THREE.PointsMaterial;

  // Player & World
  private gen: WorldGenerator;
  private chunks = new Map<string, ChunkEntry>();
  private deltas = new Map<string, number>();
  private deltasByDim: Record<DimensionId, Map<string, number>> = {
    overworld: new Map<string, number>(),
    nether: new Map<string, number>(),
    end: new Map<string, number>(),
  };
  private dirtyChunks = new Set<string>();
  private redstone = new RedstoneEngine();
  private worldTime = 0.28;
  private weather: WeatherType = 'clear';
  private settings: GameSettings;
  private mode: GameMode = 'survival';
  private difficulty: Difficulty = 'normal';
  private gameRules: GameRules = { ...DEFAULT_GAME_RULES };
  private isTitleMode = true;
  private isPaused = false;
  private pointerLocked = false;
  private activeEffects: ActiveEffect[] = [];
  private spawnPoint = { x: 8, y: 36, z: 15 };
  private titleBanner: { title: string; subtitle: string; timer: number; duration: number } | null = null;
  private scoreboard: ScoreboardState | null = null;
  private sleeping = false;
  private sleepTimer = 0;
  private fishingCast = false;
  private fishingTimer = 0;
  private notePitch = 0;
  private touchSneak = false;
  private touchSprint = false;
  private blocksPlacedCount = 0;
  private customEntityDefs: CustomEntityDef[] = [];
  private cropTickAccum = 0;
  private effectDamageAccum = 0;

  private playerMesh: ArticulatedCharacter;
  private firstPersonArm: THREE.Group;
  private fpArmModel: THREE.Group;
  private firstPersonItemGroup: THREE.Group;
  private heldItemKey = '__init__';
  private equipProgress = 1;
  private fpShirtHex = '#1e2f3d';
  private fpSkinHex = '#e0ac84';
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
  private touchJumpHeld = false;
  private lastTouchJumpTap = 0;
  private lastTouchTs = 0;
  private isTouchDevice = false;
  private resizeObserver: ResizeObserver | null = null;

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

    this.isTouchDevice =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        navigator.maxTouchPoints > 0 ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

    // WebGL2 Renderer with software-WebGL & mobile GPU protection
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.antiAliasing,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = settings.exposure;
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(initW, initH);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7eb3e0');
    this.scene.fog = new THREE.FogExp2('#9bc4e6', 0.012);

    this.camera = new THREE.PerspectiveCamera(
      this.computeAdaptiveFov(settings.fov, initW / initH),
      initW / initH,
      0.05,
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

    // Futuristic Holographic Orbital Sky Rings & Horizon Energy Beacons
    this.orbitalGroup = new THREE.Group();
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(148, 0.85, 8, 96), innerRingMat);
    innerRing.rotation.x = Math.PI * 0.44;
    innerRing.rotation.y = 0.22;
    this.orbitalGroup.add(innerRing);

    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(176, 0.55, 8, 96), outerRingMat);
    outerRing.rotation.x = Math.PI * 0.56;
    outerRing.rotation.y = -0.35;
    this.orbitalGroup.add(outerRing);

    // Subtle floating orbital node diamonds
    const nodeGeo = new THREE.OctahedronGeometry(2.2, 0);
    const nodeMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const node = new THREE.Mesh(nodeGeo, nodeMat);
      node.position.set(Math.cos(a) * 148, Math.sin(a) * 26, Math.sin(a) * 148);
      this.orbitalGroup.add(node);
    }
    this.orbitalGroup.position.set(8, 122, 8);
    this.scene.add(this.orbitalGroup);

    // Distant translucent horizon energy pillars
    this.horizonBeacons = new THREE.Group();
    const beaconGeo = new THREE.CylinderGeometry(0.45, 0.7, 130, 6, 1, true);
    const beaconCols = [0x38bdf8, 0x34d399, 0xa78bfa, 0x22d3ee];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.65;
      const bMat = new THREE.MeshBasicMaterial({
        color: beaconCols[i],
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pillar = new THREE.Mesh(beaconGeo, bMat);
      pillar.position.set(Math.cos(a) * 135, 60, Math.sin(a) * 135);
      this.horizonBeacons.add(pillar);
    }
    this.scene.add(this.horizonBeacons);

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

    // Raycast Selector (futuristic holographic cyan) & Crack Progress Overlay
    const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.016, 1.016, 1.016));
    this.selectorBox = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }),
    );
    this.selectorBox.visible = false;
    this.scene.add(this.selectorBox);

    this.crackBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 1.02, 1.02),
      new THREE.MeshBasicMaterial({ color: 0x0b0e11, wireframe: false, transparent: true, opacity: 0.0, depthWrite: false }),
    );
    this.crackBox.visible = false;
    this.scene.add(this.crackBox);

    // Player articulated character (third-person view)
    this.playerMesh = createCharacterModel('#2f9e66', '#e0ac84', '#2b476b');
    this.playerMesh.group.visible = false;
    this.scene.add(this.playerMesh.group);

    // First-person futuristic cyber arm & PBR 3D held block/tool viewmodel
    this.firstPersonArm = new THREE.Group();
    this.fpArmModel = buildFuturisticArm(this.fpShirtHex, this.fpSkinHex);
    this.fpArmModel.position.set(0.06, -0.18, 0.08);
    this.fpArmModel.rotation.set(0.68, -0.32, 0.28);

    this.firstPersonItemGroup = new THREE.Group();
    this.firstPersonItemGroup.position.set(-0.04, 0.05, -0.06);

    this.firstPersonArm.add(this.fpArmModel, this.firstPersonItemGroup);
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
        else if (kind === 'note') soundEngine.playNoteBlock(this.notePitch++);
      },
      onDispense: (x, y, z, isDispenser) => {
        soundEngine.playClick();
        this.spawnDrop(x + 0.5, y + 1.15, z + 0.5, isDispenser ? 'bread' : 'cobblestone', 1);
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
    // Persist edits in the current dimension before switching
    this.deltasByDim[this.vitals.dimension] = new Map(this.deltas);
    const savedTarget = this.deltasByDim[dim] ?? new Map<string, number>();
    soundEngine.playPortal();
    this.loadWorldState(
      this.gen.seed,
      dim,
      this.mode,
      this.difficulty,
      Array.from(savedTarget.entries()),
      this.worldTime,
      dim === 'overworld' ? this.weather : 'clear',
    );
    if (dim === 'nether') this.cb.onAchievement?.('nether_visitor');
    if (dim === 'end') {
      this.cb.onAchievement?.('end_explorer');
      if (!this.mobs.some((m) => m.kind === 'aether_dragon')) {
        this.summonMob('aether_dragon', this.vitals.x + 14, this.vitals.y + 10, this.vitals.z + 10);
      }
    }
    this.showSubtitle(`Entered ${dim} dimension`);
  }

  getDeltasByDim(): Partial<Record<DimensionId, [string, number][]>> {
    this.deltasByDim[this.vitals.dimension] = new Map(this.deltas);
    return {
      overworld: Array.from(this.deltasByDim.overworld.entries()),
      nether: Array.from(this.deltasByDim.nether.entries()),
      end: Array.from(this.deltasByDim.end.entries()),
    };
  }

  loadDeltasByDim(bundle?: Partial<Record<DimensionId, [string, number][]>>) {
    if (!bundle) return;
    (['overworld', 'nether', 'end'] as DimensionId[]).forEach((d) => {
      if (bundle[d]) this.deltasByDim[d] = new Map(bundle[d]);
    });
  }

  setGameRules(rules: GameRules) {
    this.gameRules = { ...rules };
  }

  getGameRules(): GameRules {
    return { ...this.gameRules };
  }

  setScoreboard(sb: ScoreboardState | null) {
    this.scoreboard = sb;
  }

  getSpawnPoint() {
    return { ...this.spawnPoint };
  }

  setSpawnPoint(x: number, y: number, z: number) {
    this.spawnPoint = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) };
    this.showSubtitle(`Spawn set to ${this.spawnPoint.x}, ${this.spawnPoint.y}, ${this.spawnPoint.z}`);
  }

  teleport(x: number, y: number, z: number) {
    this.vitals.x = x;
    this.vitals.y = y;
    this.vitals.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.fallStartY = y;
    this.ensureChunksAround(x, z, Math.min(3, this.settings.renderDistance));
  }

  applyEffect(id: EffectType, duration: number, amplifier = 0) {
    if (id === 'healing') {
      this.vitals.health = Math.min(this.vitals.maxHealth, this.vitals.health + 4 * (amplifier + 1));
      this.spawnBreakParticles(this.vitals.x, this.vitals.y + 1, this.vitals.z, '#e04f6b', 10);
      this.cb.onAchievement?.('potion_brewer');
      return;
    }
    const meta = EFFECT_META[id];
    const existing = this.activeEffects.find((e) => e.id === id);
    if (existing) {
      existing.remaining = duration;
      existing.duration = duration;
      existing.amplifier = amplifier;
    } else {
      this.activeEffects.push({ id, name: meta.name, amplifier, remaining: duration, duration, color: meta.color });
    }
    this.showSubtitle(`${meta.name} ${amplifier + 1} (${Math.round(duration)}s)`);
    this.cb.onAchievement?.('potion_brewer');
  }

  clearEffects() {
    this.activeEffects = [];
  }

  showTitle(title: string, subtitle = '') {
    this.titleBanner = { title, subtitle, timer: 3.4, duration: 3.4 };
  }

  addXp(amount: number, levels = false) {
    if (levels) {
      this.vitals.level = Math.max(0, this.vitals.level + amount);
      return;
    }
    this.vitals.xp = Math.max(0, this.vitals.xp + amount);
    while (this.vitals.xp >= 100) {
      this.vitals.xp -= 100;
      this.vitals.level++;
      soundEngine.playAchievement();
      this.showSubtitle(`Level ${this.vitals.level}`);
    }
  }

  registerCustomEntities(defs: CustomEntityDef[]) {
    this.customEntityDefs = defs;
  }

  getCustomEntities(): CustomEntityDef[] {
    return [...this.customEntityDefs];
  }

  summonMob(kind: MobKind, x: number, y: number, z: number, customDef?: CustomEntityDef): boolean {
    const resolvedDef = customDef ?? (kind === 'custom' ? this.customEntityDefs[0] : undefined);
    const isBoss = kind === 'aether_dragon' || kind === 'warden';
    const isHostile = isBoss || ['zombie', 'skeleton', 'creeper', 'spider'].includes(kind);
    const maxHp = resolvedDef?.health ?? (kind === 'aether_dragon' ? 140 : kind === 'warden' ? 180 : kind === 'golem' ? 60 : isHostile ? 20 : 12);
    const professions: VillagerTrade['profession'][] = ['farmer', 'blacksmith', 'librarian', 'cleric', 'toolsmith'];
    const mob: MobInfo = {
      id: `mob_${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind,
      name: resolvedDef?.name ?? (kind === 'aether_dragon' ? 'Aether Dragon' : kind === 'warden' ? 'Warden' : kind.charAt(0).toUpperCase() + kind.slice(1)),
      category: isBoss ? 'boss' : kind === 'villager' ? 'villager' : kind === 'bird' ? 'flying' : isHostile ? 'hostile' : 'passive',
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.random() * Math.PI * 2,
      health: maxHp,
      maxHealth: maxHp,
      hurtTimer: 0,
      fuseTimer: 0,
      attackWindup: 0,
      wanderTimer: 1 + Math.random() * 2,
      targetYaw: Math.random() * Math.PI * 2,
      state: 'wander',
      profession: kind === 'villager' ? professions[Math.floor(Math.random() * professions.length)] : undefined,
      customDef: resolvedDef,
    };
    this.mobs.push(mob);
    const handle = createMobMesh(mob);
    this.scene.add(handle.group);
    this.mobHandles.set(mob.id, handle);
    return true;
  }

  killEntities(target: string): number {
    if (target === '@s') {
      this.damagePlayer(999);
      return 1;
    }
    let removed = 0;
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const match =
        target === '@e' ||
        target === 'all' ||
        (target === 'hostile' && (m.category === 'hostile' || m.category === 'boss')) ||
        (target === 'passive' && m.category === 'passive') ||
        m.kind === target;
      if (match) {
        const h = this.mobHandles.get(m.id);
        if (h) {
          this.scene.remove(h.group);
          this.mobHandles.delete(m.id);
        }
        this.mobs.splice(i, 1);
        removed++;
      }
    }
    return removed;
  }

  setBlockAt(x: number, y: number, z: number, blockKey: string): boolean {
    const id = registry.resolveMinecraftBlockId(blockKey);
    if (blockKey !== 'air' && id === BLOCK_ID.STONE && !registry.getBlockByKey(blockKey)) return false;
    this.setBlock(Math.floor(x), Math.max(1, Math.min(CHUNK_HEIGHT - 2, Math.floor(y))), Math.floor(z), blockKey === 'air' ? BLOCK_ID.AIR : id, true);
    return true;
  }

  fillBlocks(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, blockKey: string): number {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.max(1, Math.min(y1, y2)), maxY = Math.min(CHUNK_HEIGHT - 2, Math.max(y1, y2));
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const vol = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);
    if (vol <= 0 || vol > 4096) return -1;
    const bid = blockKey === 'air' ? BLOCK_ID.AIR : registry.getBlockByKey(blockKey)?.id ?? registry.resolveMinecraftBlockId(blockKey);
    let count = 0;
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.setBlock(x, y, z, bid, false);
          count++;
        }
      }
    }
    return count;
  }

  cloneBlocks(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, dx: number, dy: number, dz: number): number {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.max(1, Math.min(y1, y2)), maxY = Math.min(CHUNK_HEIGHT - 2, Math.max(y1, y2));
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const vol = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);
    if (vol <= 0 || vol > 2048) return -1;
    const snapshot: { rx: number; ry: number; rz: number; id: number }[] = [];
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          snapshot.push({ rx: x - minX, ry: y - minY, rz: z - minZ, id: this.getBlock(x, y, z) });
        }
      }
    }
    for (const s of snapshot) {
      this.setBlock(dx + s.rx, Math.max(1, Math.min(CHUNK_HEIGHT - 2, dy + s.ry)), dz + s.rz, s.id, false);
    }
    return snapshot.length;
  }

  spawnPublicParticles(x: number, y: number, z: number, color: string) {
    this.spawnBreakParticles(x, y, z, color, 18);
  }

  locateNearest(query: string): { x: number; y: number; z: number; label: string } | null {
    if (query === 'boss') {
      const b = this.mobs.find((m) => m.category === 'boss');
      return b ? { x: Math.floor(b.x), y: Math.floor(b.y), z: Math.floor(b.z), label: b.name } : null;
    }
    if (query === 'village') return { x: 8, y: this.gen.getSurfaceHeight(8, 8) + 2, z: 8, label: 'Starter Village' };
    if (query === 'outpost') return { x: 42, y: this.gen.getSurfaceHeight(42, 42) + 2, z: 42, label: 'Stone Outpost' };
    if (query === 'portal') return { x: 18, y: this.gen.getSurfaceHeight(18, -14) + 2, z: -14, label: 'Portal Site' };
    return null;
  }

  captureScreenshot() {
    try {
      this.renderer.render(this.scene, this.camera);
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `aethercraft-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      this.showSubtitle('Screenshot saved');
    } catch {
      this.showSubtitle('Screenshot unavailable in this browser');
    }
  }

  dropItemToWorld(itemKey: string, count: number) {
    const fx = Math.sin(this.vitals.yaw);
    const fz = Math.cos(this.vitals.yaw);
    this.spawnDrop(this.vitals.x + fx * 1.4, this.vitals.y + 1.3, this.vitals.z + fz * 1.4, itemKey, count);
    soundEngine.playClick();
  }

  setTouchSneak(on: boolean) {
    this.touchSneak = on;
  }

  setTouchSprint(on: boolean) {
    this.touchSprint = on;
  }

  setTouchMining(on: boolean) {
    this.mouseLeftDown = on;
    if (!on) {
      this.miningElapsed = 0;
      this.crackBox.visible = false;
    }
  }

  playNamedSound(name: string) {
    if (name === 'thunder') soundEngine.playThunder();
    else if (name === 'enchant') soundEngine.playEnchant();
    else if (name === 'anvil') soundEngine.playAnvil();
    else if (name === 'note') soundEngine.playNoteBlock(this.notePitch++);
    else if (name === 'explosion') soundEngine.playExplosion();
    else soundEngine.playClick();
  }

  setCharacterColors(shirtHex: string, skinHex: string, pantsHex: string) {
    const vis = this.playerMesh.group.visible;
    this.scene.remove(this.playerMesh.group);
    this.playerMesh.dispose();
    this.playerMesh = createCharacterModel(shirtHex, skinHex, pantsHex);
    this.playerMesh.group.visible = vis;
    this.scene.add(this.playerMesh.group);
    this.fpShirtHex = shirtHex;
    this.fpSkinHex = skinHex;
    disposeViewmodelChildren(this.fpArmModel);
    const nextArm = buildFuturisticArm(shirtHex, skinHex);
    this.fpArmModel.add(...nextArm.children);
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
      this.heldItemKey = '__dirty__';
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
      this.heldItemKey = '__dirty__';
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
      // High-detail Realistic PBR textures, crisp relief shadows, specular water & metallic reflections
      this.solidMat.normalScale.set(1.2, 1.2);
      this.solidMat.roughness = 0.88;
      this.solidMat.metalness = 0.92;
      this.solidMat.envMapIntensity = 1.18;
      this.solidMat.emissiveIntensity = 1.35;
      this.cutoutMat.normalScale.set(0.75, 0.75);
      this.cutoutMat.envMapIntensity = 0.95;
      this.waterMat.roughness = 0.05;
      this.waterMat.clearcoat = 1.0;
      this.waterMat.envMapIntensity = 1.5;
      this.waterMat.opacity = 0.74;
      this.renderer.toneMappingExposure = 1.12;
      this.bounceLight.intensity = 0.42;
      if (this.bloomPass) this.bloomPass.strength = 0.18;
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

  setTouchJump(held: boolean) {
    if (held && !this.touchJumpHeld) {
      this.triggerJump();
    }
    this.touchJumpHeld = held;
  }

  triggerJump() {
    const now = performance.now();
    if ((this.mode === 'creative' || this.mode === 'spectator') && now - this.lastTouchJumpTap < 280) {
      this.vitals.flying = !this.vitals.flying;
      this.showSubtitle(this.vitals.flying ? 'Flight enabled' : 'Flight disabled');
    }
    this.lastTouchJumpTap = now;
    this.jumpBufferTimer = 0.14;
  }

  triggerPrimaryAction() {
    this.lastTouchTs = performance.now();
    this.swingProgress = 1.0;
    if (this.tryHitMob()) return;
    if (this.targetBlock && this.mode === 'creative') {
      this.breakTargetBlock();
    }
  }

  triggerSecondaryAction() {
    this.lastTouchTs = performance.now();
    this.handleRightClick();
  }

  handleResize() {
    this.onResize();
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    return this.isTouchDevice ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
  }

  // Adaptive Hor+ FOV so portrait phones don't suffer narrow tunnel vision
  private computeAdaptiveFov(baseFov: number, aspect: number): number {
    if (aspect >= 1 || aspect <= 0) return baseFov;
    const rad = (baseFov * Math.PI) / 180;
    const targetHalfTan = Math.tan(rad / 2) * Math.min(1.45, Math.pow(1 / aspect, 0.48));
    const adjusted = (2 * Math.atan(targetHalfTan) * 180) / Math.PI;
    return Math.max(baseFov, Math.min(112, adjusted));
  }

  requestPointerLock() {
    if (this.isTouchDevice || this.settings.mobileControls) return;
    if (this.isTitleMode || this.isPaused) return;
    if (document.visibilityState !== 'visible') return;
    if (document.pointerLockElement === this.renderer.domElement) return;
    // Skip when browser has no active user gesture (prevents SecurityError logs after async flows or fullscreen transitions)
    const navWithActivation = navigator as Navigator & { userActivation?: { isActive: boolean } };
    if (navWithActivation.userActivation && !navWithActivation.userActivation.isActive) return;
    try {
      const req = this.renderer.domElement.requestPointerLock;
      if (typeof req !== 'function') return;
      const result = req.call(this.renderer.domElement) as unknown;
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Pointer Lock may be denied in iframes, during fullscreen transitions, or without a gesture.
        });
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
    // Cleanly remove partner half when breaking a 2-block-tall door
    if (id === BLOCK_ID.DOOR || id === BLOCK_ID.DOOR_OPEN) {
      const above = this.getBlock(x, y + 1, z);
      if (above === BLOCK_ID.DOOR_TOP || above === BLOCK_ID.DOOR_TOP_OPEN) {
        this.setBlock(x, y + 1, z, BLOCK_ID.AIR, true);
      }
    } else if (id === BLOCK_ID.DOOR_TOP || id === BLOCK_ID.DOOR_TOP_OPEN) {
      const below = this.getBlock(x, y - 1, z);
      if (below === BLOCK_ID.DOOR || below === BLOCK_ID.DOOR_OPEN) {
        this.setBlock(x, y - 1, z, BLOCK_ID.AIR, true);
      }
    }
    soundEngine.playBlockBreak(def.sound);
    this.spawnBreakParticles(x + 0.5, y + 0.5, z + 0.5, def.color, 14);
    this.shakeIntensity = Math.min(0.18, this.shakeIntensity + 0.06);
    this.swingProgress = 1.0;

    if (this.mode !== 'creative' && def.drops) {
      this.spawnDrop(x + 0.5, y + 0.5, z + 0.5, def.drops, def.dropCount ?? 1);
    }
    // Achievements & script API event hooks
    if (def.key.includes('log')) this.cb.onAchievement?.('getting_wood');
    if (def.key === 'stone' || def.key === 'cobblestone') this.cb.onAchievement?.('stone_age');
    if (def.key === 'iron_ore') this.cb.onAchievement?.('iron_age');
    if (def.key === 'diamond_ore') this.cb.onAchievement?.('diamonds');
    if (def.key === 'wheat_crop') this.cb.onAchievement?.('farmer');
    this.cb.onBreakBlockEvent?.(def.key, x, y, z);

    this.miningElapsed = 0;
    this.crackBox.visible = false;
  }

  private findLookedMob(maxDist = 4.2): MobInfo | null {
    const eyeY = this.vitals.y + 1.5;
    const cp = Math.cos(this.vitals.pitch);
    const fx = Math.sin(this.vitals.yaw) * cp;
    const fy = Math.sin(this.vitals.pitch);
    const fz = Math.cos(this.vitals.yaw) * cp;
    for (const m of this.mobs) {
      const dx = m.x - this.vitals.x;
      const dy = m.y + 0.8 - eyeY;
      const dz = m.z - this.vitals.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist) continue;
      const dot = (dx * fx + dy * fy + dz * fz) / Math.max(0.01, dist);
      if (dot > 0.78) return m;
    }
    return null;
  }

  private handleRightClick() {
    if (this.isTitleMode || this.isPaused || this.vitals.dead) return;
    const activeKey = this.cb.onGetActiveItemKey();
    const activeItem = activeKey ? registry.getItem(activeKey) : undefined;

    // Entity interaction: villager trading & animal breeding
    const lookedMob = this.findLookedMob(4.2);
    if (lookedMob) {
      if (lookedMob.kind === 'villager') {
        soundEngine.playTrade();
        this.cb.onOpenTrade?.(lookedMob.profession ?? 'farmer');
        return;
      }
      if (
        (lookedMob.kind === 'pig' || lookedMob.kind === 'cow' || lookedMob.kind === 'sheep') &&
        (activeKey === 'wheat' || activeKey === 'apple') &&
        (lookedMob.breedCooldown ?? 0) <= 0
      ) {
        this.cb.onConsumeActiveItem();
        lookedMob.breedCooldown = 25;
        this.spawnBreakParticles(lookedMob.x, lookedMob.y + 0.9, lookedMob.z, '#e06396', 10);
        this.summonMob(lookedMob.kind, lookedMob.x + 0.6, lookedMob.y, lookedMob.z + 0.6);
        this.showSubtitle(`Bred ${lookedMob.name}!`);
        return;
      }
    }

    // Drink potion
    if (activeItem?.category === 'potion' && activeItem.effectType) {
      const used = this.cb.onConsumeActiveItem();
      if (used) {
        this.applyEffect(activeItem.effectType, activeItem.effectDuration ?? 60, activeItem.effectAmplifier ?? 0);
        soundEngine.playEat();
        this.swingProgress = 0.8;
        return;
      }
    }

    // Eat food
    if (activeItem?.category === 'food' && this.vitals.hunger < this.vitals.maxHunger && this.mode !== 'creative') {
      const used = this.cb.onConsumeActiveItem();
      if (used) {
        this.feedPlayer(activeItem.hungerRestore ?? 4, activeItem.saturationRestore ?? 2);
        if (activeItem.effectType) {
          this.applyEffect(activeItem.effectType, activeItem.effectDuration ?? 15, activeItem.effectAmplifier ?? 0);
        }
        this.swingProgress = 0.8;
        return;
      }
    }

    // Ender pearl quick teleport
    if (activeKey === 'ender_pearl') {
      this.cb.onConsumeActiveItem();
      const tx = this.vitals.x + Math.sin(this.vitals.yaw) * 10;
      const tz = this.vitals.z + Math.cos(this.vitals.yaw) * 10;
      const ty = Math.max(SEA_LEVEL + 2, this.gen.getSurfaceHeight(tx, tz) + 1.5);
      this.teleport(tx, ty, tz);
      soundEngine.playPortal();
      this.spawnBreakParticles(tx, ty, tz, '#1b8a7a', 14);
      return;
    }

    // Fishing rod cast/reel near water
    if (activeKey === 'fishing_rod') {
      if (!this.fishingCast) {
        this.fishingCast = true;
        this.fishingTimer = 2.0 + Math.random() * 2.5;
        soundEngine.playSplash();
        this.showSubtitle('Fishing line cast...');
      } else {
        this.fishingCast = false;
        this.showSubtitle('Line reeled in');
      }
      this.swingProgress = 0.9;
      return;
    }

    if (!this.targetBlock) return;
    const { x, y, z, nx, ny, nz, id } = this.targetBlock;
    const def = registry.getBlock(id);

    // Spawn eggs
    if (activeItem?.spawnMobKind) {
      this.summonMob(activeItem.spawnMobKind, x + nx + 0.5, y + ny + 0.2, z + nz + 0.5);
      if (this.mode !== 'creative') this.cb.onConsumeActiveItem();
      soundEngine.playPickup();
      return;
    }

    // Hoe tills dirt/grass into farmland
    if (activeItem?.toolType === 'hoe' && (id === BLOCK_ID.GRASS || id === BLOCK_ID.DIRT)) {
      this.setBlock(x, y, z, BLOCK_ID.FARMLAND, true);
      soundEngine.playBlockPlace('grass');
      this.cb.onAchievement?.('farmer');
      return;
    }

    // Plant wheat seeds on farmland
    if (activeKey === 'wheat_seeds' && id === BLOCK_ID.FARMLAND) {
      if (this.getBlock(x, y + 1, z) === BLOCK_ID.AIR) {
        this.setBlock(x, y + 1, z, BLOCK_ID.WHEAT_CROP, true);
        if (this.mode !== 'creative') this.cb.onConsumeActiveItem();
        soundEngine.playBlockPlace('leaves');
        this.cb.onAchievement?.('farmer');
        return;
      }
    }

    // Bone meal accelerates crop growth
    if (activeKey === 'bone' && id === BLOCK_ID.WHEAT_CROP) {
      this.spawnBreakParticles(x + 0.5, y + 0.6, z + 0.5, '#63d471', 12);
      if (this.mode !== 'creative') this.cb.onConsumeActiveItem();
      return;
    }

    // Interactive blocks
    if (def.interactive && !this.vitals.sneaking) {
      if (def.interactive === 'lever') {
        const turningOn = id === BLOCK_ID.LEVER;
        this.setBlock(x, y, z, turningOn ? BLOCK_ID.LEVER_ON : BLOCK_ID.LEVER, true);
        this.redstone.recomputeAround(x, y, z, this.getRedstoneAccess());
        soundEngine.playLever(turningOn);
        this.cb.onAchievement?.('redstone_eng');
        this.swingProgress = 0.6;
        this.showSubtitle(`Lever ${turningOn ? 'ON' : 'OFF'}`);
        return;
      }
      if (def.interactive === 'button') {
        this.redstone.pressButton(x, y, z, this.getRedstoneAccess());
        this.cb.onAchievement?.('redstone_eng');
        return;
      }
      if (def.interactive === 'note_block') {
        soundEngine.playNoteBlock(this.notePitch++);
        this.spawnBreakParticles(x + 0.5, y + 1.0, z + 0.5, '#c084fc', 5);
        return;
      }
      if (def.interactive === 'bed') {
        this.setSpawnPoint(x, y + 1, z);
        this.sleeping = true;
        this.sleepTimer = 1.6;
        soundEngine.playSleep();
        this.cb.onAchievement?.('sweet_dreams');
        this.showSubtitle('Spawn point set · Skipping to dawn');
        return;
      }
      if (def.interactive === 'portal_nether') {
        this.setDimension(this.vitals.dimension === 'nether' ? 'overworld' : 'nether');
        return;
      }
      if (def.interactive === 'portal_end') {
        this.setDimension(this.vitals.dimension === 'end' ? 'overworld' : 'end');
        return;
      }
      if (def.interactive === 'door') {
        const isBottom = id === BLOCK_ID.DOOR || id === BLOCK_ID.DOOR_OPEN;
        const baseY = isBottom ? y : y - 1;
        const botId = this.getBlock(x, baseY, z);
        const topId = this.getBlock(x, baseY + 1, z);
        const isOpen = botId === BLOCK_ID.DOOR_OPEN || topId === BLOCK_ID.DOOR_TOP_OPEN;
        const nextOpen = !isOpen;
        this.setBlock(x, baseY, z, nextOpen ? BLOCK_ID.DOOR_OPEN : BLOCK_ID.DOOR, true);
        if (topId === BLOCK_ID.DOOR_TOP || topId === BLOCK_ID.DOOR_TOP_OPEN || nextOpen) {
          if (topId === BLOCK_ID.DOOR_TOP || topId === BLOCK_ID.DOOR_TOP_OPEN || topId === BLOCK_ID.AIR) {
            this.setBlock(x, baseY + 1, z, nextOpen ? BLOCK_ID.DOOR_TOP_OPEN : BLOCK_ID.DOOR_TOP, true);
          }
        }
        soundEngine.playDoor(nextOpen);
        this.swingProgress = 0.65;
        this.showSubtitle(nextOpen ? 'Door Opened' : 'Door Closed');
        return;
      }
      if (def.interactive === 'trapdoor') {
        const nextOpen = id === BLOCK_ID.OAK_TRAPDOOR;
        this.setBlock(x, y, z, nextOpen ? BLOCK_ID.OAK_TRAPDOOR_OPEN : BLOCK_ID.OAK_TRAPDOOR, true);
        soundEngine.playTrapdoor(nextOpen);
        this.swingProgress = 0.65;
        this.showSubtitle(nextOpen ? 'Trapdoor Opened' : 'Trapdoor Closed');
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

    // Auto-place full 2-block-tall door if space above is clear
    if (activeItem.blockId === BLOCK_ID.DOOR) {
      const aboveId = this.getBlock(px, py + 1, pz);
      if (aboveId !== BLOCK_ID.AIR && !registry.getBlock(aboveId).replaceable) {
        this.showSubtitle('Not enough height for door');
        return;
      }
      this.setBlock(px, py, pz, BLOCK_ID.DOOR, true);
      this.setBlock(px, py + 1, pz, BLOCK_ID.DOOR_TOP, true);
    } else {
      this.setBlock(px, py, pz, activeItem.blockId, true);
    }
    const placedDef = registry.getBlock(activeItem.blockId);
    soundEngine.playBlockPlace(placedDef.sound);
    this.swingProgress = 0.85;
    this.blocksPlacedCount++;
    if (this.blocksPlacedCount >= 50) this.cb.onAchievement?.('builder');
    if (placedDef.redstone) this.cb.onAchievement?.('redstone_eng');
    if (placedDef.key === 'crafting_table') this.cb.onAchievement?.('crafting_pro');
    this.cb.onPlaceBlockEvent?.(placedDef.key, px, py, pz);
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
    const block = registry.getBlockByKey(key);
    const mat = new THREE.MeshStandardMaterial({
      color: item?.color ?? block?.color ?? '#d7dce0',
      roughness: block?.roughness ?? 0.48,
      metalness: block?.metalness ?? 0.18,
      emissive: block?.emissive ? new THREE.Color(block.color) : new THREE.Color('#000000'),
      emissiveIntensity: block?.emissive ? 0.55 : 0,
    });
    const sz = block && block.shape === 'slab' ? 0.2 : 0.28;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, sz, 0.28), mat);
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
      aether_dragon: 'nether_star',
      warden: 'diamond',
      custom: m.customDef?.lootItem ?? 'emerald',
    };
    this.spawnDrop(m.x, m.y + 0.5, m.z, drops[m.kind] ?? 'emerald', m.kind === 'golem' ? 4 : m.category === 'boss' ? 3 : 1);
    if (m.category === 'hostile') this.cb.onAchievement?.('monster_hunter');
    if (m.category === 'boss') {
      this.cb.onAchievement?.('boss_slayer');
      this.showTitle(`${m.name} Defeated`, 'You claimed an Aether Star');
    }
    this.addXp(m.category === 'boss' ? 120 : 12);
  }

  private damagePlayer(amount: number) {
    if (amount <= 0 || this.mode === 'creative' || this.mode === 'spectator' || this.vitals.dead) return;
    const hasShield = this.cb.onGetOffhandKey?.() === 'shield' && this.vitals.sneaking;
    if (hasShield) {
      soundEngine.playShieldBlock();
      amount = Math.max(0, Math.round(amount * 0.25));
      if (amount === 0) return;
    }
    if (this.activeEffects.some((e) => e.id === 'resistance')) {
      amount = Math.max(1, Math.round(amount * 0.6));
    }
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

    // Advance dynamic Day/Night cycle (respects gamerule doDaylightCycle)
    if (this.gameRules.doDaylightCycle || this.isTitleMode) {
      this.worldTime = (this.worldTime + dt * (this.isTitleMode ? 0.006 : 0.0018)) % 1;
    }
    this.updateAtmosphereAndWeather(dt);

    // Tick sleeping night skip
    if (this.sleeping) {
      this.sleepTimer -= dt;
      if (this.sleepTimer <= 0) {
        this.sleeping = false;
        this.worldTime = 0.25;
        this.vitals.health = Math.min(this.vitals.maxHealth, this.vitals.health + 6);
      }
    }

    // Tick fishing timer
    if (this.fishingCast) {
      this.fishingTimer -= dt;
      if (this.fishingTimer <= 0) {
        this.fishingCast = false;
        soundEngine.playSplash();
        this.spawnDrop(this.vitals.x, this.vitals.y + 1.0, this.vitals.z, Math.random() < 0.15 ? 'emerald' : 'raw_fish', 1);
        this.cb.onAchievement?.('angler');
        this.showSubtitle('Caught a fresh bite!');
      }
    }

    // Tick active potion effects
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const e = this.activeEffects[i];
      e.remaining -= dt;
      if (e.remaining <= 0) {
        this.activeEffects.splice(i, 1);
      }
    }
    this.effectDamageAccum += dt;
    if (this.effectDamageAccum >= 1.5) {
      this.effectDamageAccum = 0;
      if (this.activeEffects.some((e) => e.id === 'regeneration') && this.vitals.health < this.vitals.maxHealth) {
        this.vitals.health = Math.min(this.vitals.maxHealth, this.vitals.health + 1);
      }
      if (this.activeEffects.some((e) => e.id === 'poison') && this.vitals.health > 1) {
        this.damagePlayer(1);
      }
    }

    // Tick title banner fade
    if (this.titleBanner) {
      this.titleBanner.timer -= dt;
      if (this.titleBanner.timer <= 0) this.titleBanner = null;
    }

    // Tick breed cooldowns
    for (const m of this.mobs) {
      if (m.breedCooldown && m.breedCooldown > 0) m.breedCooldown -= dt;
    }

    // Ambient crop growth visual sparkle
    this.cropTickAccum += dt;
    if (this.cropTickAccum > 8) {
      this.cropTickAccum = 0;
    }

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
    this.orbitalGroup.position.set(this.camera.position.x, 122, this.camera.position.z);
    this.orbitalGroup.rotation.y = this.elapsedTime * 0.025;
    this.horizonBeacons.position.set(this.camera.position.x, 0, this.camera.position.z);
    if (this.selectorBox.visible) {
      const mat = this.selectorBox.material as THREE.LineBasicMaterial;
      mat.opacity = 0.72 + Math.sin(this.elapsedTime * 5.2) * 0.24;
    }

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

    const kb = this.settings.keyBindings;
    let moveFwd = (this.keys.has(kb.forward) ? 1 : 0) - (this.keys.has(kb.backward) ? 1 : 0) - this.touchMove.y;
    let moveRight = (this.keys.has(kb.right) ? 1 : 0) - (this.keys.has(kb.left) ? 1 : 0) + this.touchMove.x;
    const len = Math.hypot(moveFwd, moveRight);
    if (len > 1) {
      moveFwd /= len;
      moveRight /= len;
    }

    this.vitals.sneaking = this.keys.has(kb.sneak) || this.keys.has('ShiftRight') || this.touchSneak;
    this.vitals.sprinting = (this.keys.has(kb.sprint) || this.keys.has('KeyR') || this.touchSprint) && moveFwd > 0.2 && !this.vitals.sneaking;

    const headBlock = this.getBlock(this.vitals.x, this.vitals.y + 1.5, this.vitals.z);
    const feetBlock = this.getBlock(this.vitals.x, this.vitals.y + 0.2, this.vitals.z);
    this.vitals.inWater = headBlock === BLOCK_ID.WATER || feetBlock === BLOCK_ID.WATER;

    _forward.set(Math.sin(this.vitals.yaw), 0, Math.cos(this.vitals.yaw));
    _right.set(-Math.cos(this.vitals.yaw), 0, Math.sin(this.vitals.yaw));

    const speedBoost = this.activeEffects.some((e) => e.id === 'speed') ? 1.45 : 1.0;
    const onPoweredRail = feetBlock === BLOCK_ID.POWERED_RAIL;
    const baseSpeed = (this.vitals.flying ? 11.5 : this.vitals.sneaking ? 2.4 : this.vitals.sprinting ? 7.2 : 4.8) * speedBoost * (onPoweredRail ? 1.65 : 1.0);
    const wishX = (_forward.x * moveFwd + _right.x * moveRight) * baseSpeed;
    const wishZ = (_forward.z * moveFwd + _right.z * moveRight) * baseSpeed;

    const accel = this.vitals.onGround || this.vitals.flying ? 14 : 5;
    this.vx = THREE.MathUtils.damp(this.vx, wishX, accel, dt);
    this.vz = THREE.MathUtils.damp(this.vz, wishZ, accel, dt);

    if (this.vitals.onGround) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const jumpBoost = this.activeEffects.some((e) => e.id === 'jump_boost') ? 1.32 : 1.0;
    const jumpHeld = this.keys.has(kb.jump) || this.touchJumpHeld;
    if (this.vitals.flying) {
      const up = (jumpHeld ? 1 : 0) - (this.vitals.sneaking ? 1 : 0);
      this.vy = THREE.MathUtils.damp(this.vy, up * 9.5, 10, dt);
    } else if (this.vitals.inWater) {
      this.vy -= 5.2 * dt;
      if (jumpHeld) this.vy = Math.min(4.8, this.vy + 18 * dt);
      this.vy *= 0.92;
    } else {
      this.vy -= 26.0 * dt;
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = 8.9 * jumpBoost;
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
        if (this.wasInAir && !this.vitals.flying && !this.vitals.inWater && this.gameRules.fallDamage) {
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

    // Adaptive portrait FOV + Sprint FOV kick
    const baseAdaptive = this.computeAdaptiveFov(this.settings.fov, this.camera.aspect);
    const targetFov = Math.min(116, baseAdaptive + (this.vitals.sprinting ? 8 : 0));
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

      // Dynamic PBR-textured 3D held block/tool & portrait-safe futuristic arm framing
      const activeKey = this.cb.onGetActiveItemKey() ?? '';
      if (activeKey !== this.heldItemKey) {
        this.heldItemKey = activeKey;
        this.equipProgress = 0;
        disposeViewmodelChildren(this.firstPersonItemGroup);
        if (activeKey) {
          const built = buildHeldItemModel(activeKey, this.atlas);
          this.firstPersonItemGroup.add(built);
        }
      }
      this.equipProgress = Math.min(1, this.equipProgress + dt * 5.5);
      const equipDip = (1 - this.equipProgress) * (1 - this.equipProgress) * 0.22;

      const hasItem = Boolean(activeKey);
      this.firstPersonItemGroup.visible = hasItem;
      this.fpArmModel.visible = true;
      this.fpArmModel.position.set(hasItem ? 0.05 : 0.02, hasItem ? -0.21 : -0.14, hasItem ? 0.14 : 0.08);
      this.fpArmModel.rotation.set(hasItem ? 0.68 : 0.56, hasItem ? -0.32 : -0.24, hasItem ? 0.26 : 0.2);

      const aspect = this.camera.aspect;
      const isNarrow = aspect < 0.78;
      const baseX = isNarrow ? 0.2 : aspect < 1.05 ? 0.27 : 0.36;
      const baseY = isNarrow ? -0.25 : -0.24;
      const baseZ = isNarrow ? -0.58 : -0.62;
      const scale = isNarrow ? 0.88 : 1.0;

      const speed = Math.hypot(this.vx, this.vz);
      const isMoving = speed > 0.5 && this.vitals.onGround;
      const bobX = isMoving ? Math.cos(this.walkAnimTime * 4.5) * 0.016 : Math.cos(this.elapsedTime * 1.4) * 0.004;
      const bobY = isMoving ? Math.abs(Math.sin(this.walkAnimTime * 4.5)) * 0.022 : Math.sin(this.elapsedTime * 2.1) * 0.006;

      const swingArc = Math.sin(this.swingProgress * Math.PI);
      this.firstPersonArm.scale.setScalar(scale);
      this.firstPersonArm.position.set(
        baseX + bobX - swingArc * 0.14,
        baseY + bobY - equipDip - swingArc * 0.06,
        baseZ - swingArc * 0.12,
      );
      this.firstPersonArm.rotation.set(
        -swingArc * 0.78,
        swingArc * 0.35,
        swingArc * 0.22,
      );
      if (hasItem) {
        this.firstPersonItemGroup.rotation.y = Math.sin(this.elapsedTime * 1.1) * 0.05;
      }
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
    const bossMob = this.mobs.find((m) => m.category === 'boss');
    const boss: BossInfo | null = bossMob
      ? {
          id: bossMob.id,
          name: bossMob.name,
          health: bossMob.health,
          maxHealth: bossMob.maxHealth,
          kind: bossMob.kind === 'warden' ? 'warden' : 'aether_dragon',
        }
      : null;
    const offhandKey = this.cb.onGetOffhandKey?.() ?? null;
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
      activeEffects: this.activeEffects.map((e) => ({ ...e })),
      boss,
      titleBanner: this.titleBanner
        ? {
            title: this.titleBanner.title,
            subtitle: this.titleBanner.subtitle,
            alpha: Math.min(1, this.titleBanner.timer / 0.8),
          }
        : null,
      sleeping: this.sleeping,
      spawnPoint: { ...this.spawnPoint },
      fishingCast: this.fishingCast,
      scoreboard: this.scoreboard,
      temperature: getBiomeTemperature(this.vitals.biome, this.vitals.dimension, this.worldTime * 24000),
      xpToNext: 100,
      offhandKey,
      holdingShield: offhandKey === 'shield' && this.vitals.sneaking,
    });
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.visualViewport?.width || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.visualViewport?.height || window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = this.computeAdaptiveFov(this.settings.fov, aspect);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
  };

  private onWheel = (e: WheelEvent) => {
    if (this.isTitleMode || this.isPaused) return;
    if (Math.abs(e.deltaY) < 4) return;
    this.cb.onHotbarWheel?.(e.deltaY > 0 ? 1 : -1);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
    if (this.isTitleMode || this.isPaused) return;
    soundEngine.unlock();
    const kb = this.settings.keyBindings;
    this.keys.add(e.code);

    if (e.code === kb.jump) {
      e.preventDefault();
      const now = performance.now();
      if ((this.mode === 'creative' || this.mode === 'spectator') && now - this.lastSpaceTap < 280) {
        this.vitals.flying = !this.vitals.flying;
        this.showSubtitle(this.vitals.flying ? 'Flight enabled' : 'Flight disabled');
      }
      this.lastSpaceTap = now;
      this.jumpBufferTimer = 0.14;
    } else if (e.code === kb.perspective) {
      e.preventDefault();
      this.cyclePerspective();
    } else if (e.code === kb.hideHud) {
      e.preventDefault();
      this.cb.onToggleHideHud?.();
    } else if (e.code === kb.screenshot) {
      e.preventDefault();
      this.captureScreenshot();
    } else if (e.code === kb.debug) {
      e.preventDefault();
      this.cb.onToggleDebug?.();
    } else if (e.code === kb.drop) {
      e.preventDefault();
      this.cb.onDropHeld?.();
    } else if (e.code === kb.swapOffhand) {
      e.preventDefault();
      this.cb.onSwapOffhand?.();
    } else if (e.code === kb.inventory) {
      e.preventDefault();
      this.cb.onOpenInventory?.();
    } else if (e.code === kb.chat) {
      e.preventDefault();
      this.cb.onOpenChat?.(false);
    } else if (e.code === kb.command) {
      e.preventDefault();
      this.cb.onOpenChat?.(true);
    } else if (e.code === kb.playerList) {
      e.preventDefault();
      this.cb.onTogglePlayerList?.(true);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === this.settings.keyBindings.playerList) {
      this.cb.onTogglePlayerList?.(false);
    }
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
    // Ignore synthetic mouse events fired after touch input or when touch HUD is active
    if (this.settings.mobileControls || performance.now() - this.lastTouchTs < 450) return;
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
    this.touchJumpHeld = false;
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.miningElapsed = 0;
    this.crackBox.visible = false;
  };

  private onOrientationChange = () => {
    this.onWindowBlur();
    // Mobile browsers update layout dimensions slightly after orientationchange fires
    setTimeout(this.onResize, 60);
    setTimeout(this.onResize, 240);
  };

  private onVisibilityChange = () => {
    if (document.hidden) this.onWindowBlur();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.addEventListener('resize', this.onResize);
    document.addEventListener('fullscreenchange', this.onOrientationChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLock);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    document.removeEventListener('fullscreenchange', this.onOrientationChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLock);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearChunks();
    this.clearMobs();
    this.playerMesh.dispose();
    disposeViewmodelChildren(this.fpArmModel);
    disposeViewmodelChildren(this.firstPersonItemGroup);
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
