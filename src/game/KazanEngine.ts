import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTextureLibrary, TextureLibrary } from './textures';
import { buildKazanWorld, BuiltWorld } from './buildMap';
import { createPlayerBody, PlayerBodyRig } from './playerBody';
import { WinterAudio } from './audio';
import {
  createNpcs,
  DISTRICT_TO_GANG,
  formatMoney,
  GANG_NAMES,
  GANG_RALLY_LABELS,
  GANG_RALLY_POINTS,
  GangId,
  getGangRank,
  getNpcGangId,
  getRaidRoute,
  NpcEntity,
  resolveGangIdFromIds,
} from './npcSystem';
import { NpcChatHistoryItem, sendNpcFreeChat } from './npcChat';
import { clearPlayerSave, loadPlayerSave, persistPlayerSave } from './saveData';
import { MultiplayerClient } from './multiplayerClient';
import type {
  GangJoinRequest,
  PublicServerInfo,
  RemotePlayerState,
  RoomChatMessage,
} from './multiplayerTypes';
import {
  InterrogationSessionState,
  requestAiInterrogation,
} from './interrogationClient';
import { RemoteAvatar, RemotePlayerManager } from './remotePlayerSystem';
import {
  ARCADE_POS,
  BOOMBOX_POS,
  DUEL_SPOTS,
  ExileHudState,
  HOCKEY_PUCK_START,
  OutfitId,
  PersonalDuelHudState,
  RadarDot,
  ShopId,
  ShopItem,
  StrelkaHudState,
  WEAPON_DEFS,
  WeaponId,
  WeatherMode,
  WORLD_SHOPS,
} from './gameTypes';
import {
  DISTRICTS,
  DistrictInfo,
  PlaqueInfo,
  SurfaceType,
  TimeOfDay,
  WORLD_HALF_SIZE,
  getDistrictAt,
  getNearestPlaque,
  getSurfaceAt,
  groundHeightAt,
} from './worldData';

export interface DialogueOption {
  key: string;
  label: string;
  disabled?: boolean;
}

export interface DialogueState {
  npcId: string;
  npcLine: string;
  options: DialogueOption[];
  isJumping: boolean;
  jumpSoundHint: 'none' | 'jingle' | 'silent';
  lastPayout: number;
  chatBusy?: boolean;
}

export interface HudSnapshot {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  district: DistrictInfo;
  surface: SurfaceType;
  pointerLocked: boolean;
  crouching: boolean;
  status: string;
  gangId: string | null;
  gangName: string | null;
  rankLabel: string | null;
  trust: number;
  rankMinTrust: number;
  nextRankTrust: number | null;
  moneyKopecks: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  knockedOut: boolean;
  inHospital: boolean;
  hospitalLoss: number;
  fistsEquipped: boolean;
  activeWeapon: WeaponId;
  ownedWeapons: WeaponId[];
  bottleCount: number;
  seedsCount: number;
  bandageCount: number;
  cigarettesCount: number;
  beerCount: number;
  ownedOutfits: OutfitId[];
  equippedOutfit: OutfitId;
  hasCassette: boolean;
  hasUshanka: boolean;
  blocking: boolean;
  nearbyNpcId: string | null;
  nearbyNpcNickname: string | null;
  nearbyNpcTrust: number | null;
  nearbyIsLeader: boolean;
  nearbyLeaderGang: string | null;
  nearbyPrompt: string | null;
  activeNpcNickname: string | null;
  dialogue: DialogueState | null;
  shoutLine: string | null;
  nearbyPlaque: PlaqueInfo | null;
  weather: WeatherMode;
  autoCycle: boolean;
  timeOfDay: TimeOfDay;
  heat: number;
  policeActive: boolean;
  boomboxPlaying: boolean;
  openShop: ShopId | null;
  arcadeOpen: boolean;
  raidActive: boolean;
  exileHud: ExileHudState | null;
  strelkaHud: StrelkaHudState | null;
  gangFollowActive: boolean;
  gameMinutes: number;
  gameTimeStr: string;
  watchCheckActive: boolean;
  strelkaDraftNpc: { id: string; nickname: string; gangName: string | null } | null;
  personalDuelHud: PersonalDuelHudState | null;
  radarDots: RadarDot[];
  zeroTrustCandidates: { id: string; nickname: string; trust: number }[];
  menuOpen: boolean;
  playerNickname: string;
  multiplayerConnected: boolean;
  multiplayerSelfId: string | null;
  multiplayerServer: PublicServerInfo | null;
  multiplayerPlayers: RemotePlayerState[];
  multiplayerChat: RoomChatMessage[];
  pvpKills: number;
  pvpDeaths: number;
  multiplayerError: string | null;
  incomingGangJoinReq: GangJoinRequest | null;
  nearbyRemoteLeader: { id: string; name: string; gangName: string; rankLabel: string | null } | null;
  interrogationSession: InterrogationSessionState | null;
}

interface TimePreset {
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  exposure: number;
  windowEmissive: number;
  lampEmissive: number;
  pointLightScale: number;
}

const TIME_PRESETS: Record<TimeOfDay, TimePreset> = {
  day: {
    skyTop: 0x5d82a8,
    skyHorizon: 0xc8d8e6,
    fogColor: 0xc4d4e2,
    fogDensity: 0.0044,
    sunColor: 0xfff0d4,
    sunIntensity: 2.05,
    sunPos: [80, 95, 55],
    hemiSky: 0xbad2ea,
    hemiGround: 0x6f7b87,
    hemiIntensity: 1.05,
    exposure: 1.06,
    windowEmissive: 0.25,
    lampEmissive: 0.65,
    pointLightScale: 0.28,
  },
  sunset: {
    skyTop: 0x2c4063,
    skyHorizon: 0xcf8c63,
    fogColor: 0xb0897c,
    fogDensity: 0.0052,
    sunColor: 0xffb16e,
    sunIntensity: 1.85,
    sunPos: [-120, 32, 65],
    hemiSky: 0x7b8fb0,
    hemiGround: 0x5c4b46,
    hemiIntensity: 0.85,
    exposure: 1.08,
    windowEmissive: 0.95,
    lampEmissive: 1.65,
    pointLightScale: 0.9,
  },
  twilight: {
    skyTop: 0x0b1526,
    skyHorizon: 0x263954,
    fogColor: 0x1d2b40,
    fogDensity: 0.0062,
    sunColor: 0x8eaad4,
    sunIntensity: 0.72,
    sunPos: [-65, 85, -80],
    hemiSky: 0x3b5378,
    hemiGround: 0x22262e,
    hemiIntensity: 0.7,
    exposure: 1.18,
    windowEmissive: 1.45,
    lampEmissive: 2.4,
    pointLightScale: 1.35,
  },
};

export class KazanEngine {
  private mountEl: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onInspectPlaque: (plaque: PlaqueInfo) => void;
  private onToggleMap: () => void;
  private onToggleHud: () => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private skyMat: THREE.ShaderMaterial;

  private textures: TextureLibrary;
  private world: BuiltWorld;
  private playerBody: PlayerBodyRig;
  private npcGroup: THREE.Group;
  private npcs: NpcEntity[] = [];
  private spawnRaidFighter: (gangId: GangId, x: number, z: number, seq: number) => NpcEntity;
  private removeExtraRaiders: () => void;
  private disposeNpcs: () => void;
  private audio: WinterAudio;

  // Player status, gang rank/trust, HP, money & NPC dialogue state
  private playerStatus = 'Чушпан';
  private playerGangId: string | null = null;
  private playerGangName: string | null = null;
  private playerTrust = 0;
  private moneyKopecks = 0;
  private playerHp = 100;
  private playerMaxHp = 100;
  private timeSinceHit = 10;
  private hitFlash = 0;
  private playerKnockedOut = false;
  private inHospital = false;
  private hospitalLoss = 0;
  private activeNpc: NpcEntity | null = null;
  private dialogueState: DialogueState | null = null;
  private interrogation: { gangId: string; gangName: string; step: number; score: number } | null = null;
  private turfShakedown: { turfId: string; turfName: string; step: number; saidFromGang: boolean } | null = null;
  private squadRejectCooldown = new Map<string, number>();
  private turfShakedownCooldown = new Map<string, number>();
  private enemyRaidCooldown = new Map<string, number>();
  private raidSeq = 0;
  private raidActiveTimer = 0;
  private activeRaid: {
    attackerGang: GangId;
    targetGang: GangId;
    isRallyOnly: boolean;
    rallyOnRink: boolean;
    leader: NpcEntity | null;
    rallyElapsed: number;
    rallyTotalSeconds: number;
    speechStep: number;
    chatterTimer: number;
    marchShoutTimer: number;
  } | null = null;
  private wasLowHp = false;
  private chatHistory: NpcChatHistoryItem[] = [];
  private chatBusy = false;
  private shoutLine: string | null = null;
  private shoutTimer = 0;
  private gangFollowActive = false;
  private followYaw = 0;
  private totalGameMinutes = 16 * 60 + 15; // 16:15 winter afternoon start
  private watchCheckTimer = 0;
  private smokingHoldTimer = 0;
  private drinkingHoldTimer = 0;

  // Economy, gear, weapons & consumables
  private seedsCount = 1;
  private bandageCount = 0;
  private bottleCount = 1;
  private cigarettesCount = 1;
  private beerCount = 0;
  private drunkTimer = 0;
  private smokeTimer = 0;
  private hasRebar = false;
  private hasBoard = false;
  private hasCassette = false;
  private hasUshanka = false;
  private ownedOutfits: OutfitId[] = ['default'];
  private equippedOutfit: OutfitId = 'default';
  private activeWeapon: WeaponId = 'fists';
  private openShop: ShopId | null = null;
  private arcadeOpen = false;

  // Weather, auto day/night cycle & cold breath vapor
  private weather: WeatherMode = 'snow';
  private autoCycle = false;
  private autoCycleTimer = 0;
  private weatherTimer = 45;
  private breathTimer = 0;
  private breathPuffs: { mesh: THREE.Mesh; vel: THREE.Vector3; age: number; maxAge: number }[] = [];
  private breathGeo: THREE.SphereGeometry | null = null;
  private breathMat: THREE.MeshBasicMaterial | null = null;

  // Police heat & UAZik patrol unit
  private heat = 0;
  private policeActive = false;
  private policePos = new THREE.Vector3(0, 0, 48);
  private policeSirenTimer = 0;
  private policeArrestTimer = 0;
  private policeCarGroup: THREE.Group | null = null;
  private policeLightRed: THREE.MeshBasicMaterial | null = null;
  private policeLightBlue: THREE.MeshBasicMaterial | null = null;

  // Ambulance «03» & medics body pickup (~2 min after knockout, max 2 bodies per trip)
  private koElapsedMap = new Map<NpcEntity, number>();
  private ambulanceState: 'idle' | 'arriving' | 'fetching' | 'departing' = 'idle';
  private ambulancePos = new THREE.Vector3(0, 0, 140);
  private ambulanceStopPos = new THREE.Vector3();
  private ambulanceDepartPos = new THREE.Vector3();
  private ambulanceSirenTimer = 0;
  private ambulanceDepartTimer = 0;
  private ambulancePickedCount = 0;
  private ambulanceCarGroup: THREE.Group | null = null;
  private ambulanceLightRed: THREE.MeshBasicMaterial | null = null;
  private ambulanceLightBlue: THREE.MeshBasicMaterial | null = null;
  private ambulanceMedics: {
    group: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    carryBundle: THREE.Group;
    target: NpcEntity | null;
    phase: 'toBody' | 'loading' | 'toAmbulance' | 'done';
    timer: number;
    walkPhase: number;
  }[] = [];

  // Yard activities: boombox, hockey puck, pickups, snowballs
  private boomboxPlaying = false;
  private puckPos = new THREE.Vector3(HOCKEY_PUCK_START.x, 0.06, HOCKEY_PUCK_START.z);
  private puckVel = new THREE.Vector3();
  private puckMesh: THREE.Mesh | null = null;
  private goalCooldown = 0;
  private worldPickups: {
    id: string;
    weapon: 'rebar' | 'board' | 'bottle';
    x: number;
    z: number;
    mesh: THREE.Mesh;
    taken: boolean;
  }[] = [];
  private snowballs: {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
  }[] = [];

  // Strelka (1v1 leader negotiation), Personal 1v1 Duel & Exile («Отшивание») ritual
  private activeStrelka: {
    rivalGang: GangId;
    leader: NpcEntity;
    x: number;
    z: number;
  } | null = null;
  private strelkaDraftNpc: NpcEntity | null = null;
  private activeDuel: {
    npc: NpcEntity;
    spotId: string;
    spotLabel: string;
    x: number;
    z: number;
    targetTotalMinutes: number;
    phase: 'scheduled' | 'fighting';
    arrivalAnnounced: boolean;
  } | null = null;
  private activeExile: {
    target: NpcEntity;
    gangId: GangId;
    gangName: string;
    leader: NpcEntity | null;
    centerX: number;
    centerZ: number;
    participants: NpcEntity[];
    hitSet: Set<string>;
    playerNeedsHit: boolean;
    playerDidHit: boolean;
    turnIndex: number;
    turnTimer: number;
    finished: boolean;
    finishTimer: number;
  } | null = null;

  // First-person street combat state
  private fistsEquipped = false;
  private blocking = false;
  private attackKind: 'none' | 'jabL' | 'jabR' | 'heavy' | 'kick' | 'stomp' = 'none';
  private attackTimer = 0;
  private attackDuration = 0.28;
  private attackHitDone = false;
  private nextJabLeft = true;
  private camShake = 0;

  // Player kinematic state
  private playerPos = new THREE.Vector3(0, 0, 24);
  private velocity = new THREE.Vector3();
  private yaw = 0; // 0 looks toward -Z (north at Универсам & ice rink)
  private pitch = -0.05; // slightly downward natural gaze
  private grounded = true;
  private crouching = false;
  private eyeHeight = 1.68;
  private headBobPhase = 0;
  private stepAccum = 0;
  private baseFov = 68;
  private currentFov = 68;

  // Controls
  private keys = new Set<string>();
  private pointerLocked = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private touchMoveForward = 0;
  private touchMoveRight = 0;
  private touchSprint = false;
  private activeLookTouchId: number | null = null;

  // Main Menu & Live WebSocket Multiplayer / PvP state
  private menuOpen = true;
  private playerNickname = (() => {
    try {
      const savedName = localStorage.getItem('kazan89_nickname');
      if (savedName && savedName.trim().length >= 2) return savedName.trim().slice(0, 20);
    } catch {
      // ignore storage errors
    }
    return `Пацан_${Math.floor(100 + Math.random() * 899)}`;
  })();
  private mpClient: MultiplayerClient;
  private remotePlayers = new RemotePlayerManager();
  private mpPlayers: RemotePlayerState[] = [];
  private mpChat: RoomChatMessage[] = [];
  private pvpKills = 0;
  private pvpDeaths = 0;
  private netSyncAccum = 0;
  private mpError: string | null = null;
  private incomingGangJoinReq: GangJoinRequest | null = null;
  private npcRecruitCooldown = 14;
  private interrogationSession: InterrogationSessionState | null = null;
  private interrogationNpc: NpcEntity | null = null;

  // Loop
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastHudTime = 0;
  private currentTimeOfDay: TimeOfDay = 'sunset';

  private _euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(opts: {
    mountEl: HTMLElement;
    onHudUpdate: (snap: HudSnapshot) => void;
    onInspectPlaque: (plaque: PlaqueInfo) => void;
    onToggleMap: () => void;
    onToggleHud: () => void;
  }) {
    this.mountEl = opts.mountEl;
    this.onHudUpdate = opts.onHudUpdate;
    this.onInspectPlaque = opts.onInspectPlaque;
    this.onToggleMap = opts.onToggleMap;
    this.onToggleHud = opts.onToggleHud;

    // Detect software WebGL strictly for rendering cost (never altering scene content)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xb0897c, 0.0052);
    this.scene.fog = this.fog;

    // Environment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Gradient winter sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2c4063) },
        horizonColor: { value: new THREE.Color(0xcf8c63) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(720, 24, 16), this.skyMat);
    this.scene.add(skyDome);

    // Camera with tight near plane (0.08) so visible torso & scarf stay crisp when looking down
    this.camera = new THREE.PerspectiveCamera(this.baseFov, w / h, 0.08, 900);

    // Warm/cool directional sun + hemisphere sky/snow bounce
    this.hemiLight = new THREE.HemisphereLight(0x7b8fb0, 0x5c4b46, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb16e, 1.85);
    this.sunLight.position.set(-120, 32, 65);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.camera.left = -65;
    this.sunLight.shadow.camera.right = 65;
    this.sunLight.shadow.camera.top = 65;
    this.sunLight.shadow.camera.bottom = -65;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build textures, world & first-person full body
    this.textures = createTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildKazanWorld(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.root);

    this.playerBody = createPlayerBody(this.textures);
    this.playerBody.setVisible(!this.menuOpen);
    this.scene.add(this.playerBody.root);
    this.scene.add(this.camera);
    this.scene.add(this.remotePlayers.group);

    this.mpClient = this.createMultiplayerClient();

    const npcBundle = createNpcs(this.textures);
    this.npcGroup = npcBundle.group;
    this.npcs = npcBundle.npcs;
    this.spawnRaidFighter = npcBundle.spawnRaidFighter;
    this.removeExtraRaiders = npcBundle.removeExtraRaiders;
    this.disposeNpcs = npcBundle.dispose;
    this.scene.add(this.npcGroup);

    this.audio = new WinterAudio();

    // Restore saved gang membership, trust/rank, gear, and money BEFORE spawning
    const saved = loadPlayerSave();
    if (saved) {
      this.playerStatus = saved.playerStatus;
      this.playerGangId = saved.playerGangId;
      this.playerGangName = saved.playerGangName;
      this.playerTrust = saved.playerTrust;
      this.moneyKopecks = saved.moneyKopecks;
      this.seedsCount = saved.seedsCount;
      this.bandageCount = saved.bandageCount;
      this.bottleCount = saved.bottleCount;
      this.cigarettesCount = saved.cigarettesCount;
      this.beerCount = saved.beerCount;
      this.hasRebar = saved.hasRebar;
      this.hasBoard = saved.hasBoard;
      this.hasCassette = saved.hasCassette;
      this.hasUshanka = saved.hasUshanka;
      this.ownedOutfits = saved.ownedOutfits;
      this.equippedOutfit = saved.equippedOutfit;
    }
    this.applyOutfitStats(this.equippedOutfit, true);
    this.syncPlayerGangLeadership(true);
    this.initYardObjectsAndPolice();

    // Spawn on the player's own gang turf if already affiliated, otherwise at Универсам courtyard
    const initialDistrict =
      saved?.playerGangId && DISTRICTS.some((d) => d.id === saved.playerGangId)
        ? saved.playerGangId
        : 'universam';
    this.teleportTo(initialDistrict);
    this.setTimeOfDay('sunset');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.clock.start();
    this.scheduleNext();
  }

  private createMultiplayerClient(): MultiplayerClient {
    return new MultiplayerClient({
      onInit: ({ selfId, players, chat }) => {
        this.mpError = null;
        this.menuOpen = false;
        this.playerBody.setVisible(true);
        this.pvpKills = 0;
        this.pvpDeaths = 0;
        this.mpPlayers = players;
        this.mpChat = chat.slice(-60);
        this.remotePlayers.syncList(players, selfId);
        this.showShout(
          `Подключён к «${this.mpClient.serverInfo?.name ?? 'Серверу'}» (${players.length} игрок.)`,
          3.2,
        );
        this.emitHud();
      },
      onPlayerJoined: (player) => {
        if (!this.mpPlayers.some((p) => p.id === player.id)) {
          this.mpPlayers = [...this.mpPlayers, player];
        }
        if (player.id !== this.mpClient.selfId) {
          this.remotePlayers.upsertPlayer(player);
        }
        this.emitHud();
      },
      onPlayerState: (player) => {
        const idx = this.mpPlayers.findIndex((p) => p.id === player.id);
        if (idx >= 0) {
          this.mpPlayers[idx] = player;
        } else {
          this.mpPlayers = [...this.mpPlayers, player];
        }
        if (player.id !== this.mpClient.selfId) {
          this.remotePlayers.upsertPlayer(player);
        }
      },
      onPlayerLeft: (playerId) => {
        this.mpPlayers = this.mpPlayers.filter((p) => p.id !== playerId);
        this.remotePlayers.removePlayer(playerId);
        this.emitHud();
      },
      onPvpDamaged: (evt) => {
        const selfId = this.mpClient.selfId;
        this.mpPlayers = this.mpPlayers.map((p) => {
          if (p.id === evt.targetId) {
            return { ...p, hp: evt.hp, knockedOut: evt.knockedOut, deaths: evt.targetDeaths };
          }
          if (p.id === evt.attackerId) {
            return { ...p, kills: evt.attackerKills };
          }
          return p;
        });
        if (evt.attackerId === selfId) {
          this.pvpKills = evt.attackerKills;
          if (evt.knockedOut) {
            const victim = this.mpPlayers.find((p) => p.id === evt.targetId);
            this.showShout(`Вырубил игрока ${victim?.name ?? 'соперника'}! (+1 фраг)`, 2.8);
          }
        }
        if (evt.targetId === selfId) {
          this.pvpDeaths = evt.targetDeaths;
          this.playerHp = evt.hp;
          this.timeSinceHit = 0;
          this.hitFlash = evt.blocked ? Math.max(this.hitFlash, 0.35) : 1.0;
          this.camShake = Math.max(this.camShake, evt.knockedOut ? 0.16 : evt.blocked ? 0.04 : 0.095);
          this.velocity.x += evt.dirX * (evt.blocked ? 2.4 : 4.2);
          this.velocity.z += evt.dirZ * (evt.blocked ? 2.4 : 4.2);
          if (evt.blocked) {
            this.audio.playPunchHit('block');
          } else {
            this.audio.playPunchHit(evt.attackKind === 'heavy' ? 'heavy' : 'jab');
            this.audio.playPainGrunt();
            this.audio.playBloodSplatter(evt.knockedOut ? 1.1 : 0.72);
          }
          if (this.playerHp < 48) this.wasLowHp = true;
          if (evt.knockedOut && !this.playerKnockedOut) {
            this.playerKnockedOut = true;
            this.blocking = false;
            this.fistsEquipped = false;
            this.keys.clear();
            this.velocity.set(0, 0, 0);
            this.unlockPointer();
            this.audio.setBlackoutMuffle(true);
            this.audio.playKnockoutBoom();
            this.showShout(`Тебя вырубил ${evt.attackerName}!`, 3.0);
          }
        } else {
          const avatar = this.remotePlayers.getById(evt.targetId);
          if (avatar) {
            avatar.setHp(evt.hp, evt.knockedOut);
            avatar.triggerHitFlash();
          }
        }
        this.emitHud();
      },
      onPlayerRespawned: (evt) => {
        this.mpPlayers = this.mpPlayers.map((p) =>
          p.id === evt.playerId
            ? { ...p, hp: evt.hp, knockedOut: false, x: evt.x, z: evt.z }
            : p,
        );
        if (evt.playerId !== this.mpClient.selfId) {
          const avatar = this.remotePlayers.getById(evt.playerId);
          if (avatar) {
            avatar.setHp(evt.hp, false);
          }
        }
        this.emitHud();
      },
      onChatMessage: (msg) => {
        this.mpChat = [...this.mpChat.slice(-59), msg];
        this.emitHud();
      },
      onGangJoinRequest: (evt) => {
        this.incomingGangJoinReq = { ...evt };
        this.audio.playCoinPickup();
        this.showShout(`${evt.requesterName} хочет пришиться в «${evt.gangName}»!`, 3.6);
        this.emitHud();
      },
      onGangJoinResult: (evt) => {
        if (this.interrogationSession?.mode.startsWith('mp_')) {
          this.interrogationSession = null;
        }
        if (evt.accepted) {
          this.playerGangId = evt.gangId;
          this.playerGangName = evt.gangName;
          this.playerStatus = 'Пацан';
          this.playerTrust = Math.max(this.playerTrust, 10);
          this.saveProgress();
          this.audio.playCoinPickup();
          this.showShout(`${evt.leaderName} пришил тебя в «${evt.gangName}»!`, 3.8);
        } else {
          this.showShout(`${evt.leaderName} отказал принимать в «${evt.gangName}»`, 3.0);
        }
        this.emitHud();
      },
      onGangInterrogationStarted: (evt) => {
        const isLeader = this.mpClient.selfId === evt.leaderId;
        this.incomingGangJoinReq = null;
        this.closeDialogue();
        this.keys.clear();
        this.velocity.set(0, 0, 0);
        this.blocking = false;
        this.unlockPointer();
        this.interrogationNpc = null;
        this.interrogationSession = {
          sessionId: evt.sessionId,
          mode: isLeader ? 'mp_leader_grills_player' : 'mp_candidate_wait',
          gangId: evt.gangId,
          gangName: evt.gangName,
          leaderId: evt.leaderId,
          leaderName: evt.leaderName,
          candidateId: evt.requesterId,
          candidateName: evt.requesterName,
          turns: [
            {
              role: 'system',
              speakerName: 'Улица',
              text: isLeader
                ? `${evt.requesterName} просится в «${evt.gangName}». Задай ему вопросы и проверь, можно ли пришивать.`
                : `Старший ${evt.leaderName} («${evt.gangName}») начал допрос. Отвечай чётко на его вопросы!`,
              ts: Date.now(),
            },
          ],
          score: 40,
          mood: 'neutral',
          advisorNote: isLeader
            ? 'Задай первый вопрос кандидату или выбери быстрый вопрос ниже.'
            : 'Жди вопрос от Старшего и отвечай своими словами.',
          suggestedQuestion: 'Откуда ты и за кого встанешь в замесе?',
          aiDecision: 'continue',
          busy: false,
          error: null,
          jumpedCheck: false,
          hasJingled: false,
        };
        this.audio.playVoiceBark(isLeader);
        this.emitHud();
      },
      onGangInterrogationMsg: (evt) => {
        const sess = this.interrogationSession;
        if (!sess || !sess.mode.startsWith('mp_')) return;
        const nextTurns = [
          ...sess.turns,
          {
            role: evt.senderRole,
            speakerName: evt.fromName,
            text: evt.text,
            ts: evt.ts,
          },
        ];
        this.interrogationSession = { ...sess, turns: nextTurns };
        this.audio.playVoiceBark(evt.senderRole === 'leader');
        this.emitHud();

        if (sess.mode === 'mp_leader_grills_player' && evt.senderRole === 'candidate') {
          void this.evaluateMpCandidateAnswer(evt.text);
        }
      },
      onError: (message) => {
        this.mpError = message;
        this.showShout(message, 3.2);
        this.emitHud();
      },
      onDisconnect: (reason) => {
        this.remotePlayers.clear();
        this.mpPlayers = [];
        this.mpChat = [];
        this.incomingGangJoinReq = null;
        if (this.interrogationSession?.mode.startsWith('mp_')) {
          this.interrogationSession = null;
        }
        this.mpError = reason;
        this.menuOpen = true;
        this.playerBody.setVisible(false);
        this.unlockPointer();
        this.emitHud();
      },
    });
  }

  public setPlayerNickname(name: string) {
    const clean = name.trim().slice(0, 20);
    if (clean.length > 0) {
      this.playerNickname = clean;
      try {
        localStorage.setItem('kazan89_nickname', clean);
      } catch {
        // ignore
      }
      this.emitHud();
    }
  }

  public clearMultiplayerError() {
    this.mpError = null;
    this.emitHud();
  }

  public startSoloPlay() {
    this.audio.unlock();
    this.mpClient.disconnect(true);
    this.remotePlayers.clear();
    this.mpPlayers = [];
    this.mpChat = [];
    this.mpError = null;
    this.menuOpen = false;
    this.playerBody.setVisible(true);
    this.emitHud();
  }

  public joinPublicServer(roomId: string, playerName?: string) {
    this.audio.unlock();
    if (playerName !== undefined) {
      this.setPlayerNickname(playerName);
    }
    this.mpError = null;
    this.emitHud();
    const rankInfo = this.playerGangId ? getGangRank(this.playerTrust) : null;
    this.mpClient.connect({
      roomId,
      name: this.playerNickname,
      gangId: (this.playerGangId as GangId | null) ?? null,
      gangName: this.playerGangName,
      rankLabel: rankInfo?.current.label ?? null,
      isLeader: this.isPlayerGangLeader(),
      outfitId: this.equippedOutfit,
      maxHp: this.playerMaxHp,
    });
  }

  public returnToMainMenu() {
    this.mpClient.disconnect(true);
    this.remotePlayers.clear();
    this.mpPlayers = [];
    this.mpChat = [];
    this.incomingGangJoinReq = null;
    this.interrogationSession = null;
    this.interrogationNpc = null;
    this.mpError = null;
    this.closeDialogue();
    this.openShop = null;
    this.arcadeOpen = false;
    this.strelkaDraftNpc = null;
    this.keys.clear();
    this.blocking = false;
    this.unlockPointer();
    this.menuOpen = true;
    this.playerBody.setVisible(false);
    this.emitHud();
  }

  public sendRoomChat(text: string) {
    const clean = text.trim().slice(0, 160);
    if (!clean || !this.mpClient.connected) return;
    this.mpClient.send({ type: 'chat', text: clean });
  }

  private initYardObjectsAndPolice() {
    // Breath vapor resources
    this.breathGeo = new THREE.SphereGeometry(0.11, 7, 6);
    this.breathMat = new THREE.MeshBasicMaterial({
      color: 0xeaf4ff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });

    // Hockey puck on the Универсам rink
    this.puckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.55 }),
    );
    this.puckMesh.position.copy(this.puckPos);
    this.scene.add(this.puckMesh);

    // Scattered melee pickups across yards/garages/tunnel/rink
    const pickupDefs: { id: string; weapon: 'rebar' | 'board' | 'bottle'; x: number; z: number }[] = [
      { id: 'pk_rebar_gar', weapon: 'rebar', x: -99, z: -86 },
      { id: 'pk_rebar_tun', weapon: 'rebar', x: 106, z: 86 },
      { id: 'pk_board_rink', weapon: 'board', x: -12, z: 14 },
      { id: 'pk_board_sch', weapon: 'board', x: -90, z: 96 },
      { id: 'pk_bottle_kiosk', weapon: 'bottle', x: 18, z: 17 },
      { id: 'pk_bottle_dk', weapon: 'bottle', x: 102, z: -84 },
    ];
    for (const def of pickupDefs) {
      let mesh: THREE.Mesh;
      if (def.weapon === 'rebar') {
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.035, 1.0, 8),
          new THREE.MeshStandardMaterial({ color: 0x6e4f42, roughness: 0.45, metalness: 0.85, emissive: 0x3b2418, emissiveIntensity: 0.4 }),
        );
        mesh.rotation.z = Math.PI / 2;
      } else if (def.weapon === 'board') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.06, 1.05),
          new THREE.MeshStandardMaterial({ color: 0xb08450, roughness: 0.85, emissive: 0x3a2a16, emissiveIntensity: 0.25 }),
        );
      } else {
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, 0.34, 9),
          new THREE.MeshStandardMaterial({ color: 0x3d9956, roughness: 0.2, metalness: 0.15, emissive: 0x164a24, emissiveIntensity: 0.5 }),
        );
      }
      mesh.position.set(def.x, 0.26, def.z);
      this.scene.add(mesh);
      this.worldPickups.push({ ...def, mesh, taken: false });
    }

    // Soviet militia УАЗик patrol vehicle (hidden until heat >= 55!)
    const car = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.45, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xe6d36a, roughness: 0.55, metalness: 0.25 }),
    );
    body.position.y = 1.08;
    car.add(body);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 0.38, 4.44),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 }),
    );
    stripe.position.y = 1.02;
    car.add(stripe);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(1.96, 0.72, 2.7),
      new THREE.MeshStandardMaterial({ color: 0xe6d36a, roughness: 0.55 }),
    );
    cab.position.set(0, 2.02, -0.2);
    car.add(cab);
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    [
      [-1.02, 0.42, 1.38],
      [1.02, 0.42, 1.38],
      [-1.02, 0.42, -1.38],
      [1.02, 0.42, -1.38],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      car.add(w);
    });
    this.policeLightRed = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    this.policeLightBlue = new THREE.MeshBasicMaterial({ color: 0x2266ff });
    const lr = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), this.policeLightRed);
    lr.position.set(-0.35, 2.48, 0.2);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.28), this.policeLightBlue);
    lb.position.set(0.35, 2.48, 0.2);
    car.add(lr, lb);
    car.visible = false;
    this.scene.add(car);
    this.policeCarGroup = car;

    // Soviet РАФ-2203 «Скорая помощь 03» ambulance & 2 medics (dispatched ~2 min after knockout)
    const amb = new THREE.Group();
    const ambCreamMat = new THREE.MeshStandardMaterial({ color: 0xf4f3eb, roughness: 0.5, metalness: 0.15 });
    const ambRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const ambGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.35 });

    const ambBody = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.48, 4.55), ambCreamMat);
    ambBody.position.set(0, 1.12, -0.05);
    amb.add(ambBody);

    const ambRoof = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.58, 3.8), ambCreamMat);
    ambRoof.position.set(0, 2.08, -0.25);
    amb.add(ambRoof);

    const ambStripe = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.28, 4.6), ambRedMat);
    ambStripe.position.set(0, 1.05, -0.05);
    amb.add(ambStripe);

    const ambWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.5, 0.14), ambGlassMat);
    ambWindshield.position.set(0, 1.98, 1.66);
    amb.add(ambWindshield);

    // Side & rear red crosses
    const crossH = new THREE.BoxGeometry(0.05, 0.14, 0.5);
    const crossV = new THREE.BoxGeometry(0.05, 0.5, 0.14);
    for (const sx of [-1.08, 1.08]) {
      const ch = new THREE.Mesh(crossH, ambRedMat);
      ch.position.set(sx, 1.48, -0.55);
      const cv = new THREE.Mesh(crossV, ambRedMat);
      cv.position.set(sx, 1.48, -0.55);
      amb.add(ch, cv);
    }
    const rearH = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.05), ambRedMat);
    rearH.position.set(0, 1.5, -2.35);
    const rearV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.05), ambRedMat);
    rearV.position.set(0, 1.5, -2.35);
    amb.add(rearH, rearV);

    [
      [-1.02, 0.4, 1.42],
      [1.02, 0.4, 1.42],
      [-1.02, 0.4, -1.42],
      [1.02, 0.4, -1.42],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      amb.add(w);
    });

    this.ambulanceLightRed = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    this.ambulanceLightBlue = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const alr = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.28), this.ambulanceLightRed);
    alr.position.set(-0.38, 2.46, 0.95);
    const alb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.28), this.ambulanceLightBlue);
    alb.position.set(0.38, 2.46, 0.95);
    amb.add(alr, alb);

    amb.visible = false;
    this.scene.add(amb);
    this.ambulanceCarGroup = amb;

    // Build 2 articulated 3D medics (санитары) in white coats + caps
    const coatWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
    const medPantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const medSkinMat = new THREE.MeshStandardMaterial({ color: 0xe8c3a4, roughness: 0.78 });
    const medBootMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
    const medBundleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 });

    this.ambulanceMedics = [];
    for (let mi = 0; mi < 2; mi++) {
      const mGroup = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 0.24), coatWhiteMat);
      torso.position.set(0, 1.18, 0);
      mGroup.add(torso);

      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.03), ambRedMat);
      badge.position.set(0.11, 1.32, 0.13);
      const badgeV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.03), ambRedMat);
      badgeV.position.set(0.11, 1.32, 0.13);
      mGroup.add(badge, badgeV);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), medSkinMat);
      head.position.set(0, 1.68, 0);
      mGroup.add(head);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.28), coatWhiteMat);
      cap.position.set(0, 1.85, 0);
      mGroup.add(cap);

      const capCross = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), ambRedMat);
      capCross.position.set(0, 1.85, 0.145);
      mGroup.add(capCross);

      const makeMedLimb = (x: number, y: number, w: number, h: number, mat: THREE.Material, hasBoot: boolean) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, y, 0);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
        mesh.position.set(0, -h / 2, 0);
        pivot.add(mesh);
        if (hasBoot) {
          const boot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.11, w + 0.07), medBootMat);
          boot.position.set(0, -h - 0.03, 0.03);
          pivot.add(boot);
        }
        mGroup.add(pivot);
        return pivot;
      };

      const leftArm = makeMedLimb(-0.29, 1.48, 0.13, 0.56, coatWhiteMat, false);
      const rightArm = makeMedLimb(0.29, 1.48, 0.13, 0.56, coatWhiteMat, false);
      const leftLeg = makeMedLimb(-0.11, 0.84, 0.15, 0.78, medPantsMat, true);
      const rightLeg = makeMedLimb(0.11, 0.84, 0.15, 0.78, medPantsMat, true);

      // Visual rolled body/stretcher bundle carried back to ambulance
      const carryBundle = new THREE.Group();
      carryBundle.position.set(0, 1.08, 0.38);
      const bodyRoll = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.38), medBundleMat);
      carryBundle.add(bodyRoll);
      carryBundle.visible = false;
      mGroup.add(carryBundle);

      mGroup.visible = false;
      this.scene.add(mGroup);
      this.ambulanceMedics.push({
        group: mGroup,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        carryBundle,
        target: null,
        phase: 'done',
        timer: 0,
        walkPhase: mi * 1.4,
      });
    }
  }

  private bindEvents() {
    const canvas = this.renderer.domElement;

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    document.addEventListener('mousemove', this.handleMouseMove);

    canvas.addEventListener('mousedown', this.handleMouseDown);
    canvas.addEventListener('click', this.handleCanvasClick);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.audio.unlock();

    // During main menu, knockout mini-game or hospital screen, UI handles input
    if (this.menuOpen || this.playerKnockedOut || this.inHospital) return;

    // Ignore gameplay hotkeys while typing inside the free-chat input field
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
      if (e.code === 'Escape' && this.activeNpc) {
        this.closeDialogue();
      }
      return;
    }

    // Close open shop/arcade/strelka-setup modals on Escape
    if (this.openShop || this.arcadeOpen || this.strelkaDraftNpc) {
      if (e.code === 'Escape') {
        this.openShop = null;
        this.arcadeOpen = false;
        this.strelkaDraftNpc = null;
        this.emitHud();
      }
      return;
    }

    if (this.interrogationSession) {
      if (e.code === 'Escape' && !this.interrogationSession.mode.startsWith('mp_')) {
        this.cancelInterrogation();
      }
      return;
    }

    // Dialogue keyboard shortcuts (1, 2, 3, 4, 5, Escape)
    if (this.activeNpc && this.dialogueState) {
      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        this.selectDialogueOption('1');
        return;
      }
      if (e.code === 'Digit2' || e.code === 'Numpad2') {
        this.selectDialogueOption('2');
        return;
      }
      if (e.code === 'Digit3' || e.code === 'Numpad3') {
        this.selectDialogueOption('3');
        return;
      }
      if (e.code === 'Digit5' || e.code === 'Numpad5') {
        this.selectDialogueOption('5');
        return;
      }
      if (e.code === 'Digit6' || e.code === 'Numpad6') {
        this.selectDialogueOption('6');
        return;
      }
      if (e.code === 'Digit4' || e.code === 'Numpad4' || e.code === 'Escape') {
        this.closeDialogue();
        return;
      }
      return;
    }

    if (this.incomingGangJoinReq) {
      if (e.code === 'Digit7' || e.code === 'Numpad7') {
        this.startRemoteInterrogation();
        return;
      }
      if (e.code === 'Digit8' || e.code === 'Numpad8') {
        this.respondRemoteJoinRequest(false);
        return;
      }
    }

    if (e.code === 'KeyM') {
      this.onToggleMap();
      return;
    }
    if (e.code === 'KeyH') {
      this.onToggleHud();
      return;
    }
    if (e.code === 'KeyF') {
      this.fistsEquipped = !this.fistsEquipped;
      if (!this.fistsEquipped) this.blocking = false;
      this.emitHud();
      return;
    }
    // Weapon slots [1]..[5]
    if (e.code === 'Digit1') { this.selectWeapon('fists'); return; }
    if (e.code === 'Digit2') { this.selectWeapon('rebar'); return; }
    if (e.code === 'Digit3') { this.selectWeapon('board'); return; }
    if (e.code === 'Digit4') { this.selectWeapon('bottle'); return; }
    if (e.code === 'Digit5') { this.selectWeapon('snowball'); return; }

    // Consumable heals: [C] seeds (+22 HP), [V] bandage (+55 HP)
    if (e.code === 'KeyC') {
      if (this.seedsCount > 0 && this.playerHp < this.playerMaxHp) {
        this.useSeeds();
        return;
      }
      this.crouching = !this.crouching;
      return;
    }
    if (e.code === 'KeyV') {
      this.useBandage();
      return;
    }
    if (e.code === 'KeyI') {
      this.useCigarettes();
      return;
    }
    if (e.code === 'KeyO') {
      this.useBeer();
      return;
    }
    if (e.code === 'ControlLeft') {
      this.crouching = !this.crouching;
      return;
    }
    if (e.code === 'KeyR' && this.fistsEquipped) {
      this.startAttack('heavy', 0.56);
      return;
    }
    if (e.code === 'KeyZ') {
      this.startAttack('kick', 0.42);
      return;
    }
    if (e.code === 'KeyX') {
      this.startAttack('stomp', 0.46);
      return;
    }
    if (e.code === 'KeyE') {
      if (this.tryInteractWorldProp()) return;
      const targetNpc = this.findNearestNpc();
      if (targetNpc) {
        this.openDialogue(targetNpc);
        return;
      }
      const remoteLeader = this.findNearestRemoteLeader();
      if (remoteLeader) {
        this.requestJoinRemoteGang(remoteLeader.state.id);
        return;
      }
      const plaque = getNearestPlaque(this.playerPos.x, this.playerPos.z);
      if (plaque) this.onInspectPlaque(plaque);
      return;
    }
    if (e.code === 'KeyK') {
      this.toggleWatchCheck();
      return;
    }
    if (e.code === 'KeyN') {
      this.triggerAydaCommand();
      return;
    }
    if (e.code === 'KeyT') {
      const order: TimeOfDay[] = ['day', 'sunset', 'twilight'];
      const next = order[(order.indexOf(this.currentTimeOfDay) + 1) % order.length];
      this.setTimeOfDay(next);
      return;
    }
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked) {
      this.draggingLook = false;
    }
    this.emitHud();
  };

  private handlePointerLockError = () => {
    // Browser or iframe denied pointer lock; drag-to-look stays active as fallback
    this.pointerLocked = false;
  };

  private handleCanvasClick = () => {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    // Right mouse button = hold block when fists equipped!
    if (e.button === 2) {
      if (this.fistsEquipped) {
        this.blocking = true;
        this.emitHud();
      }
      return;
    }
    if (e.button !== 0) return;
    // Left click with fists equipped & pointer locked (or already fighting) = jab punch!
    if (this.fistsEquipped && this.pointerLocked) {
      const kind = this.nextJabLeft ? 'jabL' : 'jabR';
      this.nextJabLeft = !this.nextJabLeft;
      this.startAttack(kind, 0.27);
      return;
    }
    if (!this.pointerLocked) {
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    this.draggingLook = false;
    if (e.button === 2 && this.blocking) {
      this.blocking = false;
      this.emitHud();
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    const sens = 0.0022;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.48, 1.38);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yaw -= dx * sens * 1.45;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 1.45, -1.48, 1.38);
    }
  };

  private handleTouchStart = (e: TouchEvent) => {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    if (this.activeLookTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      this.activeLookTouchId = t.identifier;
      this.draggingLook = true;
      this.lastDragX = t.clientX;
      this.lastDragY = t.clientY;
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (this.activeLookTouchId === null) return;
    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      if (t.identifier === this.activeLookTouchId) {
        const dx = t.clientX - this.lastDragX;
        const dy = t.clientY - this.lastDragY;
        this.lastDragX = t.clientX;
        this.lastDragY = t.clientY;
        this.yaw -= dx * 0.0046;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042, -1.48, 1.38);
        break;
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent) => {
    if (this.activeLookTouchId === null) {
      this.draggingLook = false;
      return;
    }
    let stillActive = false;
    for (let i = 0; i < e.touches.length; i++) {
      if (e.touches[i].identifier === this.activeLookTouchId) {
        stillActive = true;
        break;
      }
    }
    if (!stillActive) {
      this.activeLookTouchId = null;
      this.draggingLook = false;
    }
  };

  public setTouchMove(forward: number, right: number, sprint: boolean) {
    this.touchMoveForward = THREE.MathUtils.clamp(forward, -1, 1);
    this.touchMoveRight = THREE.MathUtils.clamp(right, -1, 1);
    this.touchSprint = sprint;
  }

  public triggerTouchJump() {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    if (this.grounded) {
      this.velocity.y = 6.2;
      this.grounded = false;
      this.crouching = false;
    }
  }

  public toggleTouchCrouch() {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public triggerTouchInteract() {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    if (this.tryInteractWorldProp()) return;
    const targetNpc = this.findNearestNpc();
    if (targetNpc) {
      this.openDialogue(targetNpc);
      return;
    }
    const remoteLeader = this.findNearestRemoteLeader();
    if (remoteLeader) {
      this.requestJoinRemoteGang(remoteLeader.state.id);
      return;
    }
    const plaque = getNearestPlaque(this.playerPos.x, this.playerPos.z);
    if (plaque) this.onInspectPlaque(plaque);
  }

  public toggleFists() {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    this.fistsEquipped = !this.fistsEquipped;
    if (!this.fistsEquipped) this.blocking = false;
    this.emitHud();
  }

  public triggerTouchAttack(kind: 'jab' | 'heavy' | 'kick' | 'stomp') {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) return;
    if (!this.fistsEquipped && kind !== 'kick' && kind !== 'stomp') {
      this.fistsEquipped = true;
    }
    if (kind === 'jab') {
      const k = this.nextJabLeft ? 'jabL' : 'jabR';
      this.nextJabLeft = !this.nextJabLeft;
      this.startAttack(k, 0.27);
    } else if (kind === 'heavy') {
      this.startAttack('heavy', 0.56);
    } else if (kind === 'kick') {
      this.startAttack('kick', 0.42);
    } else {
      this.startAttack('stomp', 0.46);
    }
  }

  public setTouchBlock(active: boolean) {
    this.audio.unlock();
    if (this.menuOpen || this.activeNpc || this.playerKnockedOut || this.inHospital) {
      if (this.blocking) {
        this.blocking = false;
        this.emitHud();
      }
      return;
    }
    if (active && !this.fistsEquipped) {
      this.fistsEquipped = true;
    }
    if (this.blocking !== active) {
      this.blocking = active;
      this.emitHud();
    }
  }

  public requestPointerLock() {
    this.audio.unlock();
    try {
      const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          // Pointer lock rejected (e.g. iframe policy); fallback drag look remains active
        });
      }
    } catch {
      // Fallback drag-to-look remains active
    }
  }

  public unlockPointer() {
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public teleportTo(districtId: string) {
    const d = DISTRICTS.find((x) => x.id === districtId) ?? DISTRICTS[0];
    this.playerPos.set(d.spawn.x, groundHeightAt(d.spawn.x, d.spawn.z), d.spawn.z);
    this.yaw = d.spawn.yaw;
    this.pitch = -0.05;
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.emitHud();
  }

  public setTimeOfDay(mode: TimeOfDay) {
    this.currentTimeOfDay = mode;
    if (!this.activeDuel) {
      const dayOffset = Math.floor(this.totalGameMinutes / 1440) * 1440;
      const presetMins = mode === 'day' ? 13 * 60 + 20 : mode === 'sunset' ? 16 * 60 + 15 : 21 * 60;
      this.totalGameMinutes = dayOffset + presetMins;
    }
    const p = TIME_PRESETS[mode];
    this.skyMat.uniforms.topColor.value.setHex(p.skyTop);
    this.skyMat.uniforms.horizonColor.value.setHex(p.skyHorizon);
    this.fog.color.setHex(p.fogColor);
    this.fog.density = p.fogDensity;

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.userData.offset = p.sunPos;

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.renderer.toneMappingExposure = p.exposure;

    this.world.windowMaterials.forEach((m) => {
      m.emissiveIntensity = p.windowEmissive;
    });
    this.world.lampBulbMaterials.forEach((m) => {
      m.emissiveIntensity = p.lampEmissive;
    });
    this.world.warmPointLights.forEach((pl) => {
      pl.light.intensity = pl.baseIntensity * p.pointLightScale;
    });
  }

  public setMuted(muted: boolean) {
    this.audio.setMuted(muted);
  }

  public getCurrentTimeOfDay(): TimeOfDay {
    return this.currentTimeOfDay;
  }

  public playHeartbeatThump(strong: boolean) {
    this.audio.playHeartbeatThump(strong);
  }

  public playHeartbeatCatch() {
    this.audio.playHeartbeatCatch();
  }

  public playHeartbeatMiss() {
    this.audio.playHeartbeatMiss();
  }

  public recoverFromKnockout() {
    this.playerKnockedOut = false;
    this.playerHp = 65;
    this.hitFlash = 0;
    this.timeSinceHit = 0;
    this.camShake = 0.04;
    this.blocking = false;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.audio.setBlackoutMuffle(false);
    this.audio.playWakeUpGasp();
    this.audio.playHeavySigh();
    this.wasLowHp = false;
    for (const npc of this.npcs) {
      if (npc.aiState === 'fight') {
        npc.calmDown(this.playerPos.x, this.playerPos.z);
      }
      npc.surroundTarget = null;
    }
    if (this.mpClient.connected) {
      this.mpClient.send({ type: 'pvp:respawn', x: this.playerPos.x, z: this.playerPos.z });
    }
    this.emitHud();
  }

  public sendToHospital() {
    this.playerKnockedOut = false;
    this.inHospital = true;
    this.hospitalLoss = Math.min(this.moneyKopecks, 50);
    this.moneyKopecks -= this.hospitalLoss;
    this.playerHp = this.playerMaxHp;
    this.hitFlash = 0;
    this.timeSinceHit = 10;
    this.blocking = false;
    this.fistsEquipped = false;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.unlockPointer();
    this.audio.setBlackoutMuffle(true);
    for (const npc of this.npcs) {
      npc.surroundTarget = null;
      if (npc.aiState === 'fight') {
        npc.calmDown(this.playerPos.x, this.playerPos.z);
      }
    }
    this.emitHud();
    this.saveProgress();
  }

  public leaveHospital() {
    this.inHospital = false;
    this.hospitalLoss = 0;
    this.playerPos.set(-24, groundHeightAt(-24, 38), 38);
    this.yaw = 0;
    this.pitch = -0.05;
    this.audio.setBlackoutMuffle(false);
    this.audio.playWakeUpGasp();
    this.audio.playHeavySigh();
    this.wasLowHp = false;
    if (this.mpClient.connected) {
      this.mpClient.send({ type: 'pvp:respawn', x: this.playerPos.x, z: this.playerPos.z });
    }
    this.emitHud();
  }

  private saveProgress() {
    persistPlayerSave({
      playerStatus: this.playerStatus,
      playerGangId: this.playerGangId,
      playerGangName: this.playerGangName,
      playerTrust: this.playerTrust,
      moneyKopecks: this.moneyKopecks,
      seedsCount: this.seedsCount,
      bandageCount: this.bandageCount,
      bottleCount: this.bottleCount,
      cigarettesCount: this.cigarettesCount,
      beerCount: this.beerCount,
      hasRebar: this.hasRebar,
      hasBoard: this.hasBoard,
      hasCassette: this.hasCassette,
      hasUshanka: this.hasUshanka,
      ownedOutfits: this.ownedOutfits,
      equippedOutfit: this.equippedOutfit,
    });
  }

  public resetProgress() {
    clearPlayerSave();
    this.playerStatus = 'Чушпан';
    this.playerGangId = null;
    this.playerGangName = null;
    this.playerTrust = 0;
    this.moneyKopecks = 0;
    this.seedsCount = 1;
    this.bandageCount = 0;
    this.bottleCount = 1;
    this.cigarettesCount = 1;
    this.beerCount = 0;
    this.hasRebar = false;
    this.hasBoard = false;
    this.hasCassette = false;
    this.hasUshanka = false;
    this.ownedOutfits = ['default'];
    this.equippedOutfit = 'default';
    this.activeWeapon = 'fists';
    this.heat = 0;
    this.policeActive = false;
    if (this.policeCarGroup) this.policeCarGroup.visible = false;
    this.koElapsedMap.clear();
    this.ambulanceState = 'idle';
    if (this.ambulanceCarGroup) this.ambulanceCarGroup.visible = false;
    for (const m of this.ambulanceMedics) {
      m.target = null;
      m.phase = 'done';
      m.carryBundle.visible = false;
      m.group.visible = false;
    }
    this.activeStrelka = null;
    this.strelkaDraftNpc = null;
    if (this.activeDuel) {
      this.activeDuel.npc.exileHoldPos = null;
      this.activeDuel = null;
    }
    this.gangFollowActive = false;
    this.incomingGangJoinReq = null;
    this.interrogationSession = null;
    this.interrogationNpc = null;
    for (const n of this.npcs) {
      n.followPlayerTarget = null;
      n.seekingRecruit = false;
    }
    this.watchCheckTimer = 0;
    this.cancelExile();
    this.applyOutfitStats('default', true);
    this.squadRejectCooldown.clear();
    this.turfShakedownCooldown.clear();
    this.enemyRaidCooldown.clear();
    this.raidActiveTimer = 0;
    this.activeRaid = null;
    this.removeExtraRaiders();
    this.interrogation = null;
    this.turfShakedown = null;
    this.closeDialogue();
    this.shoutLine = 'Прогресс сброшен';
    this.shoutTimer = 2.4;
    this.emitHud();
  }

  private applyOutfitStats(outfit: OutfitId, fillHp = false) {
    this.equippedOutfit = outfit;
    this.playerBody.setOutfit(outfit);
    const bonus = outfit === 'leather' ? 40 : outfit === 'olimpika' ? 20 : outfit === 'fufaika' ? 15 : 0;
    this.playerMaxHp = 100 + bonus;
    if (fillHp) this.playerHp = this.playerMaxHp;
    else this.playerHp = Math.min(this.playerHp, this.playerMaxHp);
  }

  public equipOutfit(outfit: OutfitId) {
    if (!this.ownedOutfits.includes(outfit)) return;
    this.applyOutfitStats(outfit);
    this.saveProgress();
    this.showShout('Прикид обновлён');
    this.emitHud();
  }

  public buyShopItem(item: ShopItem) {
    if (this.moneyKopecks < item.priceKopecks) return;
    if (item.kind === 'outfit' && item.outfitId) {
      if (this.ownedOutfits.includes(item.outfitId)) return;
      this.moneyKopecks -= item.priceKopecks;
      this.ownedOutfits = [...this.ownedOutfits, item.outfitId];
      this.applyOutfitStats(item.outfitId);
      if (item.outfitId === 'leather' && this.playerGangId) this.addTrust(8);
      this.audio.playCoinPickup();
      this.showShout(`Куплено: ${item.label}`);
    } else if (item.kind === 'ushanka') {
      if (this.hasUshanka) return;
      this.moneyKopecks -= item.priceKopecks;
      this.hasUshanka = true;
      if (this.playerGangId) this.addTrust(15);
      this.audio.playCoinPickup();
      this.showShout('Норковая ушанка: +15 доверия');
    } else if (item.kind === 'cassette') {
      if (this.hasCassette) return;
      this.moneyKopecks -= item.priceKopecks;
      this.hasCassette = true;
      this.audio.playCoinPickup();
      if (this.boomboxPlaying) this.audio.setBoomboxPlaying(true, true);
      this.showShout('Кассета «Диско-89» куплена!');
    } else if (item.kind === 'seeds') {
      this.moneyKopecks -= item.priceKopecks;
      this.seedsCount += 1;
      this.audio.playCoinPickup();
      this.showShout('Семечки (+22 HP по [C])');
    } else if (item.kind === 'bandage') {
      this.moneyKopecks -= item.priceKopecks;
      this.bandageCount += 1;
      this.audio.playCoinPickup();
      this.showShout('Бинт и йод (+55 HP по [V])');
    } else if (item.kind === 'cigarettes') {
      this.moneyKopecks -= item.priceKopecks;
      this.cigarettesCount += 1;
      this.audio.playCoinPickup();
      this.showShout('Пачка сигарет «Прима» куплена (курить по [I])');
    } else if (item.kind === 'beer') {
      this.moneyKopecks -= item.priceKopecks;
      this.beerCount += 1;
      this.audio.playCoinPickup();
      this.showShout('Жигулёвское пиво куплено (пить по [O])');
    } else if (item.kind === 'bottle') {
      this.moneyKopecks -= item.priceKopecks;
      this.bottleCount += 1;
      this.audio.playCoinPickup();
      this.showShout('Бутылка добавлена в слот [4]');
    }
    this.saveProgress();
    this.emitHud();
  }

  public closeShop() {
    this.openShop = null;
    this.emitHud();
  }

  public selectWeapon(id: WeaponId) {
    if (id === 'rebar' && !this.hasRebar) return;
    if (id === 'board' && !this.hasBoard) return;
    if (id === 'bottle' && this.bottleCount <= 0) return;
    this.activeWeapon = id;
    this.fistsEquipped = true;
    this.showShout(`В руке: ${WEAPON_DEFS[id].label}`);
    this.emitHud();
  }

  public useSeeds() {
    if (this.seedsCount <= 0 || this.playerHp >= this.playerMaxHp) return;
    this.seedsCount -= 1;
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 22);
    this.audio.playHealCrunch();
    this.showShout('Погрыз семечек: +22 HP');
    this.saveProgress();
    this.emitHud();
  }

  public useBandage() {
    if (this.bandageCount <= 0 || this.playerHp >= this.playerMaxHp) return;
    this.bandageCount -= 1;
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 55);
    this.audio.playHealCrunch();
    this.showShout('Перевязался: +55 HP');
    this.saveProgress();
    this.emitHud();
  }

  public useCigarettes() {
    if (this.cigarettesCount <= 0 || this.smokingHoldTimer > 0) return;
    this.smokingHoldTimer = 1.4;
    this.cigarettesCount -= 1;
    this.smokeTimer = 8;
    this.audio.playVoiceBark(true);
    this.showShout('Затяжка «Примой» — дым коромыслом, пацаны одобряют');
    this.saveProgress();
    this.emitHud();
  }

  public useBeer() {
    if (this.beerCount <= 0 || this.drinkingHoldTimer > 0) return;
    this.drinkingHoldTimer = 1.6;
    this.beerCount -= 1;
    this.drunkTimer = 30;
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 15);
    this.audio.playVoiceBark(false);
    this.showShout('Хлопнул Жигулёвского — мир заиграл красками (+15 HP)');
    this.saveProgress();
    this.emitHud();
  }

  public toggleWeather() {
    const order: WeatherMode[] = ['clear', 'snow', 'blizzard'];
    this.weather = order[(order.indexOf(this.weather) + 1) % order.length];
    this.showShout(
      this.weather === 'clear' ? 'Ясный мороз' : this.weather === 'snow' ? 'Снегопад' : 'Вьюга!',
    );
    this.emitHud();
  }

  public toggleAutoCycle() {
    this.autoCycle = !this.autoCycle;
    this.showShout(this.autoCycle ? 'Автосмена суток: ВКЛ' : 'Автосмена суток: ВЫКЛ');
    this.emitHud();
  }

  public finishArcade(won: boolean, reward: number) {
    this.arcadeOpen = false;
    if (won) {
      this.moneyKopecks += reward;
      this.audio.playCoinPickup();
      this.showShout(`Победа в автомате! +${formatMoney(reward)}`);
      this.saveProgress();
    } else {
      this.showShout('Не успел — попробуй ещё раз');
    }
    this.emitHud();
  }

  public closeArcade() {
    this.arcadeOpen = false;
    this.emitHud();
  }

  private formatClockTime(totalMins: number): string {
    const wrapped = ((Math.floor(totalMins) % 1440) + 1440) % 1440;
    const hh = Math.floor(wrapped / 60);
    const mm = wrapped % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  public toggleWatchCheck() {
    this.watchCheckTimer = this.watchCheckTimer > 0 ? 0 : 3.8;
    this.emitHud();
  }

  public toggleGangFollow() {
    if (!this.playerGangId || this.playerTrust < 65) {
      this.showShout('Вести группировку может только Старик (65% доверия) и выше!');
      this.emitHud();
      return;
    }
    this.gangFollowActive = !this.gangFollowActive;
    if (!this.gangFollowActive) {
      for (const n of this.npcs) {
        n.followPlayerTarget = null;
      }
      this.showShout('Пацаны разошлись по своим местам');
    } else {
      const myGang = this.playerGangId as GangId;
      this.followYaw = this.yaw;
      if (this.activeRaid?.isRallyOnly) {
        this.activeRaid = null;
        this.raidActiveTimer = 0;
      }
      let acknowledged = 0;
      for (const n of this.npcs) {
        if (n.profile.knockedOut || n.profile.hospitalized) continue;
        if (getNpcGangId(n) !== myGang) continue;
        n.talking = false;
        n.surroundTarget = null;
        if (n.aiState === 'raid' && (!this.activeRaid || this.activeRaid.isRallyOnly)) {
          n.aiState = 'patrol';
          n.raidTargetGang = null;
          n.raidRoute = [];
        }
        if (acknowledged < 3 && n.aiState === 'patrol') {
          const d = Math.hypot(n.root.position.x - this.playerPos.x, n.root.position.z - this.playerPos.z);
          if (d < 35) {
            n.sayLine(acknowledged === 0 ? 'Веди, Старик, мы за тобой!' : 'Идём!', 2.5, n.isLeader);
            acknowledged++;
          }
        }
      }
      this.updateGangFollowTargets(0);
      this.audio.playVoiceBark(true);
      this.showShout('Вся группировка за тобой! Жми [N] — «АЙДА!!!»', 3.4);
    }
    this.emitHud();
  }

  private updateGangFollowTargets(dt: number) {
    if (!this.gangFollowActive) return;
    if (!this.playerGangId || this.playerTrust < 65 || this.playerKnockedOut || this.inHospital) {
      this.gangFollowActive = false;
      for (const n of this.npcs) n.followPlayerTarget = null;
      return;
    }

    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (hSpeed > 0.75 && dt > 0) {
      const moveYaw = Math.atan2(-this.velocity.x, -this.velocity.z);
      let diff = moveYaw - this.followYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.followYaw += diff * Math.min(1, dt * 6);
    }

    const myGang = this.playerGangId as GangId;
    const fwdX = -Math.sin(this.followYaw);
    const fwdZ = -Math.cos(this.followYaw);
    const rightX = Math.cos(this.followYaw);
    const rightZ = -Math.sin(this.followYaw);
    let slotIdx = 0;

    for (const n of this.npcs) {
      if (getNpcGangId(n) !== myGang) {
        n.followPlayerTarget = null;
        continue;
      }
      if (n.profile.knockedOut || n.profile.hospitalized || n.exileHoldPos) {
        n.followPlayerTarget = null;
        continue;
      }
      if (n.aiState === 'raid' && (!this.activeRaid || this.activeRaid.isRallyOnly)) {
        n.aiState = 'patrol';
        n.raidTargetGang = null;
        n.raidRoute = [];
      }
      if (n.aiState !== 'patrol') {
        n.followPlayerTarget = null;
        continue;
      }
      n.surroundTarget = null;
      const row = Math.floor(slotIdx / 6);
      const col = (slotIdx % 6) - 2.5;
      const back = 2.15 + row * 1.65;
      const side = col * 1.55;
      n.followPlayerTarget = {
        x: this.playerPos.x - fwdX * back + rightX * side,
        z: this.playerPos.z - fwdZ * back + rightZ * side,
        slot: slotIdx,
      };
      slotIdx++;
    }
  }

  private findLookedAtNpc(): NpcEntity | null {
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    let best: NpcEntity | null = null;
    let bestScore = -1;
    for (const n of this.npcs) {
      if (n.profile.knockedOut || n.profile.hospitalized) continue;
      const dx = n.root.position.x - this.playerPos.x;
      const dz = n.root.position.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.4 || dist > 38) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.48) continue;
      const score = dot * 2.0 - dist / 45;
      if (score > bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  public triggerAydaCommand() {
    if (!this.playerGangId || this.playerTrust < 65) {
      this.showShout('Крикнуть «АЙДА!!!» может только Старик (65%) или Старший!');
      this.emitHud();
      return;
    }
    const myGang = this.playerGangId as GangId;
    const looked = this.findLookedAtNpc();
    if (!looked) {
      this.showShout('Посмотри на чушпана, пацана или старшего и жми [N]!', 2.6);
      this.emitHud();
      return;
    }
    const lookedGang = getNpcGangId(looked);
    if (lookedGang === myGang) {
      this.showShout('Это наш пацан — своих командой не бьём!', 2.4);
      this.emitHud();
      return;
    }

    // Break follow formation so allies sprint straight into the fray
    this.gangFollowActive = false;
    for (const n of this.npcs) {
      n.followPlayerTarget = null;
    }
    this.fistsEquipped = true;
    this.audio.playBattleCry(1.3);
    this.audio.playCrowdRoar();

    const myAllies = this.npcs.filter(
      (n) => !n.profile.knockedOut && !n.profile.hospitalized && getNpcGangId(n) === myGang,
    );

    if (looked.isLeader && lookedGang) {
      // Looking at another gang's Старший -> MASS ALL-OUT STREET BRAWL!
      const rivalName = GANG_NAMES[lookedGang];
      const allStandingPatsans = this.npcs.filter(
        (n) =>
          !n.profile.knockedOut &&
          !n.profile.hospitalized &&
          n.profile.role === 'patsan' &&
          Math.hypot(n.root.position.x - looked.root.position.x, n.root.position.z - looked.root.position.z) <= 85,
      );
      for (const fighter of allStandingPatsans) {
        const fGang = getNpcGangId(fighter);
        if (!fGang) continue;
        // Pick nearest enemy fighter from a different gang
        let nearestEnemy: NpcEntity | null = null;
        let bestD = Infinity;
        for (const other of allStandingPatsans) {
          if (other === fighter) continue;
          const oGang = getNpcGangId(other);
          if (!oGang || oGang === fGang) continue;
          const d = Math.hypot(
            other.root.position.x - fighter.root.position.x,
            other.root.position.z - fighter.root.position.z,
          );
          if (d < bestD) {
            bestD = d;
            nearestEnemy = other;
          }
        }
        if (fGang === myGang) {
          fighter.sayLine('АЙДА!!!', 1.8, fighter.isLeader);
          fighter.attackNpc(nearestEnemy ?? looked);
        } else if (nearestEnemy) {
          fighter.attackNpc(nearestEnemy);
        } else if (fGang === lookedGang) {
          fighter.aiState = 'fight';
          fighter.aiTimer = 30;
          fighter.setExpression('cocky');
        }
      }
      this.showShout(`АЙДА!!! Смотришь на старшего «${rivalName}» — ПОШЁЛ ЗАМЕС ВСЕХ СО ВСЕМИ!`, 3.8);
      this.emitHud();
      return;
    }

    // Looking at a chushpan or regular patsan -> entire gang swarms that target!
    let count = 0;
    for (const ally of myAllies) {
      ally.attackNpc(looked);
      if (count < 4) {
        ally.sayLine('АЙДА!!!', 1.8, ally.isLeader);
      }
      count++;
    }
    const targetLabel =
      looked.profile.role === 'chushpan'
        ? 'чушпана'
        : `${looked.profile.nickname ?? 'пацана'}`;
    this.showShout(`АЙДА!!! Вся группировка (${count} чел.) летит на ${targetLabel}!`, 3.2);
    this.emitHud();
  }

  public confirmPersonalStrelka(npcId: string, spotId: string, delayMinutes: number) {
    const npc =
      this.strelkaDraftNpc?.profile.id === npcId
        ? this.strelkaDraftNpc
        : this.npcs.find((n) => n.profile.id === npcId && !n.profile.knockedOut);
    this.strelkaDraftNpc = null;
    if (!npc || npc.profile.knockedOut || npc.profile.hospitalized) {
      this.emitHud();
      return;
    }
    const spot = DUEL_SPOTS.find((s) => s.id === spotId) ?? DUEL_SPOTS[0];
    const targetTotalMinutes = this.totalGameMinutes + Math.max(10, delayMinutes);
    if (this.activeDuel && this.activeDuel.npc !== npc) {
      this.activeDuel.npc.exileHoldPos = null;
    }
    this.activeDuel = {
      npc,
      spotId: spot.id,
      spotLabel: spot.label,
      x: spot.x,
      z: spot.z,
      targetTotalMinutes,
      phase: 'scheduled',
      arrivalAnnounced: false,
    };
    npc.talking = false;
    npc.surroundTarget = null;
    npc.aiState = 'patrol';
    npc.exileHoldPos = { x: spot.x, z: spot.z };
    npc.setExpression('cocky');
    const timeStr = this.formatClockTime(targetTotalMinutes);
    npc.sayLine(`Забито! В ${timeStr} жду — ${spot.label}!`, 4.2, npc.isLeader);
    this.audio.playVoiceBark(npc.isLeader);
    this.showShout(
      `Стрела 1 на 1 с ${npc.profile.nickname ?? 'пацаном'} в ${timeStr} (${spot.label}). Смотри часы [K]!`,
      4.2,
    );
    this.emitHud();
  }

  public closePersonalStrelkaSetup() {
    this.strelkaDraftNpc = null;
    this.emitHud();
  }

  public commandRally() {
    if (!this.playerGangId) return;
    const gId = this.playerGangId as GangId;
    this.rallyGangOnRink(gId, `Сбор пацанов «${GANG_NAMES[gId]}» на ${GANG_RALLY_LABELS[gId]}!`);
    this.emitHud();
  }

  public commandRaid(target: GangId) {
    if (!this.playerGangId || this.playerTrust < 65) return;
    const gId = this.playerGangId as GangId;
    const ok = this.launchGangRaid(gId, target, {
      rallyOnRink: true,
      aggroPlayer: false,
      minCount: 28,
      announcement: `Общий сбор и рейд «${GANG_NAMES[gId]}» на «${GANG_NAMES[target]}»!`,
    });
    if (!ok) this.showShout('Уже идёт сбор или рейд!');
    this.emitHud();
  }

  public commandStrelka(rivalGang: GangId) {
    if (!this.playerGangId || this.isRaidActive()) return;
    const leader =
      this.npcs.find((n) => !n.profile.knockedOut && n.isLeader && getNpcGangId(n) === rivalGang) ??
      this.npcs.find((n) => !n.profile.knockedOut && getNpcGangId(n) === rivalGang);
    if (!leader) {
      this.showShout('Старший сейчас не в форме');
      return;
    }
    // Meet halfway along the central avenue near the rink crossroad!
    const mx = 0;
    const mz = 34;
    leader.root.position.set(mx, groundHeightAt(mx, mz), mz);
    leader.aiState = 'patrol';
    leader.surroundTarget = null;
    leader.exileHoldPos = { x: mx, z: mz };
    leader.sayLine('Подходи один на один. Поговорим.', 5.0, true);
    this.activeStrelka = { rivalGang, leader, x: mx, z: mz };
    this.audio.playVoiceBark(true);
    this.showShout(`Стрелка с ${GANG_NAMES[rivalGang]} у катка!`);
    this.emitHud();
  }

  public startExileRitual(npcId: string) {
    if (this.activeExile || !this.playerGangId) return;
    const target = this.npcs.find((n) => n.profile.id === npcId && !n.profile.knockedOut);
    if (!target || target.profile.trust > 0) return;
    const gangId = this.playerGangId as GangId;
    const gangName = this.playerGangName ?? GANG_NAMES[gangId];
    const rally = GANG_RALLY_POINTS[gangId];
    const cx = rally.x;
    const cz = rally.z;

    // Collect every standing gangmate to form the circle (up to 14 around the traitor)
    const participants: NpcEntity[] = [];
    for (const n of this.npcs) {
      if (n === target || n.profile.knockedOut || n.isRaidExtra) continue;
      if (getNpcGangId(n) === gangId) {
        participants.push(n);
        if (participants.length >= 14) break;
      }
    }
    if (participants.length === 0) return;

    const leader = participants.find((n) => n.isLeader) ?? participants[0];
    target.aiState = 'patrol';
    target.surroundTarget = null;
    target.root.position.set(cx, groundHeightAt(cx, cz), cz);
    target.exileHoldPos = { x: cx, z: cz };
    target.setExpression('scared');
    target.sayLine('Пацаны, не надо... я больше не буду!', 4.5, false);

    // Place every gang member evenly around a tight circle
    const ringRadius = 3.2;
    participants.forEach((m, idx) => {
      const ang = (idx / participants.length) * Math.PI * 2;
      const rx = cx + Math.cos(ang) * ringRadius;
      const rz = cz + Math.sin(ang) * ringRadius;
      m.aiState = 'patrol';
      m.surroundTarget = null;
      m.root.position.set(rx, groundHeightAt(rx, rz), rz);
      m.exileHoldPos = { x: rx, z: rz };
    });

    leader.sayLine('Он крыса. Каждый бьёт — и отшиваем!', 5.0, true);
    this.audio.playBattleCry(1.0);
    this.audio.playCrowdMurmur();

    this.activeExile = {
      target,
      gangId,
      gangName,
      leader,
      centerX: cx,
      centerZ: cz,
      participants,
      hitSet: new Set<string>(),
      playerNeedsHit: true,
      playerDidHit: false,
      turnIndex: 0,
      turnTimer: 1.6,
      finished: false,
      finishTimer: 0,
    };
    this.showShout(`ОТШИВАНИЕ: ${target.profile.nickname ?? 'пацана'} — подойди и ударь!`);
    this.emitHud();
  }

  private cancelExile() {
    if (!this.activeExile) return;
    this.activeExile.target.exileHoldPos = null;
    for (const m of this.activeExile.participants) {
      m.exileHoldPos = null;
    }
    this.activeExile = null;
  }

  private showShout(text: string, duration = 2.6) {
    this.shoutLine = text;
    this.shoutTimer = duration;
  }

  private isPlayerGangLeader(): boolean {
    return Boolean(this.playerGangId && this.playerTrust >= 85);
  }

  private syncPlayerGangLeadership(silent: boolean) {
    if (!this.isPlayerGangLeader() || !this.playerGangId) return;
    const gangId = this.playerGangId as GangId;
    let retiredAny = false;
    for (const npc of this.npcs) {
      if (npc.isLeader && getNpcGangId(npc) === gangId) {
        npc.retireLeader();
        this.koElapsedMap.delete(npc);
        if (this.activeNpc === npc) {
          this.closeDialogue();
        }
        retiredAny = true;
      }
    }
    if (!silent && retiredAny) {
      const rankLabel = getGangRank(this.playerTrust).current.label;
      this.showShout(
        `Ты теперь ${rankLabel} «${this.playerGangName}»! Бывший старший ушёл — чушпаны сами потянутся пришиваться к тебе!`,
        4.4,
      );
    }
  }

  private findNearestRemoteLeader(): RemoteAvatar | null {
    if (!this.mpClient.connected) return null;
    let best: RemoteAvatar | null = null;
    let bestDist = 4.4;
    for (const r of this.remotePlayers.getAll()) {
      if (r.state.knockedOut) continue;
      if (!r.state.isLeader || !r.state.gangId || !r.state.gangName) continue;
      if (r.state.gangId === this.playerGangId) continue;
      const d = Math.hypot(
        r.root.position.x - this.playerPos.x,
        r.root.position.z - this.playerPos.z,
      );
      if (d < bestDist) {
        bestDist = d;
        best = r;
      }
    }
    return best;
  }

  public requestJoinRemoteGang(leaderId: string) {
    if (!this.mpClient.connected) return;
    const leader = this.remotePlayers.getById(leaderId);
    this.mpClient.send({ type: 'gang:request_join', leaderId });
    this.showShout(
      `Запрос на пришивание отправлен старшему ${leader?.state.name ?? 'банды'}...`,
      2.6,
    );
  }

  public respondRemoteJoinRequest(accept: boolean) {
    const req = this.incomingGangJoinReq;
    if (!req) return;
    this.incomingGangJoinReq = null;
    if (this.mpClient.connected) {
      this.mpClient.send({
        type: 'gang:respond_join',
        requestId: req.requestId,
        requesterId: req.requesterId,
        accept,
      });
    }
    this.showShout(
      accept
        ? `${req.requesterName} пришит в «${req.gangName}»!`
        : `Отказано игроку ${req.requesterName}.`,
      3.0,
    );
    this.emitHud();
  }

  public startRemoteInterrogation() {
    const req = this.incomingGangJoinReq;
    if (!req || !this.mpClient.connected) return;
    this.incomingGangJoinReq = null;
    this.mpClient.send({
      type: 'gang:start_interrogation',
      requestId: req.requestId,
      requesterId: req.requesterId,
    });
    this.emitHud();
  }

  private getNpcPersonaHint(npc: NpcEntity): string {
    const hints = [
      'честный работящий парень с соседней улицы, хочет защиты своих',
      'нервный и немного трусоватый, но пытается казаться смелым',
      'ушлый малый, скрывает мелочь в кармане и не любит лишних вопросов',
      'горячий и дерзкий, недавно переехал в этот район и ищет движ',
      'осторожный, боится сдать лишнего и всё время оглядывается',
    ];
    let hash = 0;
    for (let i = 0; i < npc.profile.id.length; i++) {
      hash = (hash * 31 + npc.profile.id.charCodeAt(i)) | 0;
    }
    return hints[Math.abs(hash) % hints.length];
  }

  public startNpcRecruitInterrogation(npc: NpcEntity) {
    if (!this.isPlayerGangLeader() || !this.playerGangId || !this.playerGangName) return;
    this.closeDialogue();
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.fistsEquipped = false;
    this.blocking = false;
    this.unlockPointer();

    npc.talking = true;
    npc.seekingRecruit = false;
    npc.setExpression('scared');
    this.interrogationNpc = npc;

    const gangId = this.playerGangId as GangId;
    const gangName = this.playerGangName;
    const candidateName = npc.profile.nickname || 'Новичок';

    this.interrogationSession = {
      sessionId: `npc_${npc.profile.id}_${Date.now()}`,
      mode: 'leader_grills_npc',
      gangId,
      gangName,
      leaderId: 'player',
      leaderName: this.playerNickname,
      candidateId: npc.profile.id,
      candidateName,
      turns: [
        {
          role: 'candidate',
          speakerName: candidateName,
          text: `${this.playerNickname}, хочу пришиться в «${gangName}»! Слово пацана, за своих встану — спрашивай всё как положено.`,
          ts: Date.now(),
        },
      ],
      score: 45,
      mood: 'nervous',
      advisorNote: 'Задай кандидату вопросы с ИИ: узнай откуда он, не трус ли, и проверь карманы.',
      suggestedQuestion: null,
      aiDecision: 'continue',
      busy: false,
      error: null,
      jumpedCheck: npc.profile.jumpedCheck,
      hasJingled: npc.profile.hasJingled,
      npcId: npc.profile.id,
    };
    this.audio.playVoiceBark(false);
    this.emitHud();
  }

  private startPlayerInterrogationByNpcLeader(npc: NpcEntity) {
    const gangId = resolveGangIdFromIds(npc.squadId, npc.profile.districtId);
    if (!npc.squadId || !npc.profile.gangName || !gangId) return;
    this.activeNpc = null;
    this.dialogueState = null;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.fistsEquipped = false;
    this.blocking = false;
    this.unlockPointer();

    for (const n of this.npcs) {
      if (n.squadId === npc.squadId && !n.profile.knockedOut) {
        n.surroundTarget = { x: this.playerPos.x, z: this.playerPos.z };
        n.setExpression('cocky');
      }
    }

    npc.talking = true;
    this.interrogationNpc = npc;
    const gangName = npc.profile.gangName;
    const leaderName = npc.profile.nickname || 'Старший';

    this.interrogationSession = {
      sessionId: `leader_${npc.profile.id}_${Date.now()}`,
      mode: 'npc_leader_grills_player',
      gangId,
      gangName,
      leaderId: npc.profile.id,
      leaderName,
      candidateId: 'player',
      candidateName: this.playerNickname,
      turns: [
        {
          role: 'leader',
          speakerName: leaderName,
          text: `Стоять. Ты на территории «${gangName}». Кто такой, откуда сам и зачем к пацанам подошёл?`,
          ts: Date.now(),
        },
      ],
      score: 35,
      mood: 'cocky',
      advisorNote: 'Отвечай Старшему чётко и по понятиям — ИИ оценивает твои ответы.',
      suggestedQuestion: null,
      aiDecision: 'continue',
      busy: false,
      error: null,
      jumpedCheck: false,
      hasJingled: false,
      npcId: npc.profile.id,
    };
    this.audio.playVoiceBark(true);
    this.emitHud();
  }

  private async evaluateMpCandidateAnswer(answerText: string) {
    const sess = this.interrogationSession;
    if (!sess || sess.mode !== 'mp_leader_grills_player') return;
    this.interrogationSession = { ...sess, busy: true, error: null };
    this.emitHud();

    try {
      const history = sess.turns
        .filter((t): t is { role: 'leader' | 'candidate'; speakerName: string; text: string; ts: number } =>
          t.role === 'leader' || t.role === 'candidate',
        )
        .map((t) => ({ role: t.role, text: t.text }));

      const res = await requestAiInterrogation({
        mode: 'mp_advisor',
        message: answerText,
        history,
        gangName: sess.gangName,
        candidateName: sess.candidateName,
        leaderName: sess.leaderName,
        currentScore: sess.score,
      });

      const cur = this.interrogationSession;
      if (!cur || cur.sessionId !== sess.sessionId) return;
      this.interrogationSession = {
        ...cur,
        busy: false,
        error: null,
        score: THREE.MathUtils.clamp(cur.score + res.scoreDelta, 0, 100),
        mood: res.mood,
        advisorNote: res.advisorNote || 'ИИ оценил ответ кандидата.',
        suggestedQuestion: res.reply,
        aiDecision: res.decision,
      };
      this.emitHud();
    } catch (err) {
      const cur = this.interrogationSession;
      if (!cur || cur.sessionId !== sess.sessionId) return;
      this.interrogationSession = {
        ...cur,
        busy: false,
        error: err instanceof Error ? err.message : 'Ошибка ИИ-анализа',
      };
      this.emitHud();
    }
  }

  public async sendInterrogationMessage(rawText: string) {
    const sess = this.interrogationSession;
    if (!sess || sess.busy) return;
    const text = rawText.trim().slice(0, 260);
    if (!text) return;

    if (sess.mode === 'mp_leader_grills_player' || sess.mode === 'mp_candidate_wait') {
      const isLeader = sess.mode === 'mp_leader_grills_player';
      const senderRole = isLeader ? 'leader' : 'candidate';
      const toPlayerId = isLeader ? sess.candidateId : sess.leaderId;
      const nextTurns = [
        ...sess.turns,
        {
          role: senderRole as 'leader' | 'candidate',
          speakerName: this.playerNickname,
          text,
          ts: Date.now(),
        },
      ];
      this.interrogationSession = {
        ...sess,
        turns: nextTurns,
        suggestedQuestion: isLeader ? null : sess.suggestedQuestion,
      };
      this.mpClient.send({
        type: 'gang:interrogation_msg',
        toPlayerId,
        senderRole,
        text,
      });
      this.emitHud();
      return;
    }

    const npc = this.interrogationNpc;
    if (!npc) return;

    const myRole: 'leader' | 'candidate' =
      sess.mode === 'leader_grills_npc' ? 'leader' : 'candidate';

    const historyForApi = sess.turns
      .filter((t): t is { role: 'leader' | 'candidate'; speakerName: string; text: string; ts: number } =>
        t.role === 'leader' || t.role === 'candidate',
      )
      .map((t) => ({ role: t.role, text: t.text }));

    this.interrogationSession = {
      ...sess,
      turns: [
        ...sess.turns,
        { role: myRole, speakerName: this.playerNickname, text, ts: Date.now() },
      ],
      busy: true,
      error: null,
    };
    this.emitHud();

    try {
      const res = await requestAiInterrogation({
        mode: sess.mode,
        message: text,
        history: historyForApi,
        gangName: sess.gangName,
        candidateName: sess.candidateName,
        leaderName: sess.leaderName,
        currentScore: sess.score,
        npcTraits:
          sess.mode === 'leader_grills_npc'
            ? {
                districtLabel: npc.profile.districtLabel,
                behavior: npc.profile.behavior,
                moneyKopecks: npc.profile.moneyKopecks,
                hasJingled: npc.profile.hasJingled,
                jumpedCheck: npc.profile.jumpedCheck,
                personaHint: this.getNpcPersonaHint(npc),
              }
            : undefined,
      });

      const cur = this.interrogationSession;
      if (!cur || cur.sessionId !== sess.sessionId) return;

      const replyRole: 'leader' | 'candidate' =
        cur.mode === 'leader_grills_npc' ? 'candidate' : 'leader';
      const replySpeaker =
        cur.mode === 'leader_grills_npc' ? cur.candidateName : cur.leaderName;
      const nextScore = THREE.MathUtils.clamp(cur.score + res.scoreDelta, 0, 100);

      if (cur.mode === 'leader_grills_npc') {
        npc.setExpression(
          res.mood === 'scared' || res.mood === 'nervous' || res.mood === 'lying'
            ? 'scared'
            : res.mood === 'cocky'
              ? 'cocky'
              : 'neutral',
        );
        npc.sayLine(res.reply, 3.6, false);
        this.audio.playVoiceBark(false);

        this.interrogationSession = {
          ...cur,
          turns: [
            ...cur.turns,
            { role: replyRole, speakerName: replySpeaker, text: res.reply, ts: Date.now() },
          ],
          score: nextScore,
          mood: res.mood,
          advisorNote: res.advisorNote,
          aiDecision: res.decision,
          busy: false,
          error: null,
        };
        this.emitHud();

        if (res.decision === 'jump' && !npc.profile.jumpedCheck) {
          this.triggerInterrogationJumpCheck(true);
        }
        return;
      }

      // npc_leader_grills_player
      if (res.decision === 'attack') {
        this.clearSquadSurround(cur.gangId);
        npc.talking = false;
        this.interrogationNpc = null;
        this.interrogationSession = null;
        this.shoutLine = `«${res.reply}»`;
        this.shoutTimer = 3.2;
        for (const mate of this.npcs) {
          if (mate.squadId === cur.gangId && !mate.profile.knockedOut) {
            mate.provokeFirstPunch();
          }
        }
        this.callGangBackup(npc);
        this.fistsEquipped = true;
        this.audio.playBattleCry(1.05);
        this.audio.playPunchSwing(true);
        this.emitHud();
        return;
      }

      if (res.decision === 'accept') {
        this.clearSquadSurround(cur.gangId);
        this.playerGangId = cur.gangId;
        this.playerGangName = cur.gangName;
        this.playerStatus = 'Пацан';
        this.playerTrust = Math.max(this.playerTrust, nextScore >= 85 ? 10 : 0);
        this.saveProgress();
        this.audio.playCoinPickup();
        this.shoutLine = `Пришит к «${cur.gangName}» — твой ранг: Скорлупа!`;
        this.shoutTimer = 3.8;
      } else if (res.decision === 'reject') {
        this.clearSquadSurround(cur.gangId);
        this.squadRejectCooldown.set(cur.gangId, 24);
      }

      npc.sayLine(res.reply, 3.6, true);
      this.audio.playVoiceBark(true);

      this.interrogationSession = {
        ...cur,
        turns: [
          ...cur.turns,
          { role: replyRole, speakerName: replySpeaker, text: res.reply, ts: Date.now() },
        ],
        score: nextScore,
        mood: res.mood,
        advisorNote: res.advisorNote,
        aiDecision: res.decision,
        busy: false,
        error: null,
      };
      this.emitHud();
    } catch (err) {
      const cur = this.interrogationSession;
      if (!cur || cur.sessionId !== sess.sessionId) return;
      this.interrogationSession = {
        ...cur,
        busy: false,
        error: err instanceof Error ? err.message : 'Ошибка обращения к Gemini ИИ',
      };
      this.emitHud();
    }
  }

  public triggerInterrogationJumpCheck(fromAi = false) {
    const sess = this.interrogationSession;
    const npc = this.interrogationNpc;
    if (!sess || sess.mode !== 'leader_grills_npc' || !npc) return;
    if (npc.profile.jumpedCheck) return;

    npc.profile.jumpedCheck = true;
    const introTurns = fromAi
      ? sess.turns
      : [
          ...sess.turns,
          {
            role: 'leader' as const,
            speakerName: this.playerNickname,
            text: 'Попрыгай на месте! Посмотрим, чё в карманах звенит.',
            ts: Date.now(),
          },
        ];
    this.interrogationSession = {
      ...sess,
      turns: introTurns,
      jumpedCheck: true,
    };
    this.emitHud();

    npc.startJumpCheck((hasCoins) => {
      if (hasCoins) {
        this.audio.playCoinJingle();
        npc.setExpression('caught');
      } else {
        this.audio.playFootstep('snow', false);
      }
      if (npc.jumpsRemaining === 0 && this.interrogationSession?.sessionId === sess.sessionId) {
        const caught = npc.profile.hasJingled && !npc.profile.gaveMoney;
        const cur = this.interrogationSession;
        const note = caught
          ? `*${cur.candidateName} подпрыгнул — в кармане зазвенела мелочь (${npc.profile.moneyKopecks} коп.)!*`
          : `*${cur.candidateName} подпрыгнул три раза — в карманах тихо, ничего не звенит.*`;
        this.interrogationSession = {
          ...cur,
          hasJingled: caught,
          jumpedCheck: true,
          score: THREE.MathUtils.clamp(cur.score + (caught ? -18 : 10), 0, 100),
          mood: caught ? 'lying' : cur.mood,
          advisorNote: caught
            ? 'Спалился на карманах — скрывал мелочь! Решай: забрать в общак или гнать.'
            : 'Карманы чистые, не прячет ничего.',
          turns: [
            ...cur.turns,
            { role: 'system', speakerName: 'Проверка', text: note, ts: Date.now() },
          ],
        };
        this.emitHud();
      }
    });
  }

  public finishInterrogationDecision(accept: boolean) {
    const sess = this.interrogationSession;
    if (!sess) return;

    if (sess.mode === 'mp_leader_grills_player') {
      this.interrogationSession = null;
      if (this.mpClient.connected) {
        this.mpClient.send({
          type: 'gang:respond_join',
          requestId: sess.sessionId,
          requesterId: sess.candidateId,
          accept,
        });
      }
      this.showShout(
        accept
          ? `${sess.candidateName} прошёл допрос и пришит в «${sess.gangName}»!`
          : `Допрос провален — отказано игроку ${sess.candidateName}.`,
        3.2,
      );
      this.emitHud();
      return;
    }

    if (sess.mode === 'leader_grills_npc' && this.interrogationNpc) {
      const npc = this.interrogationNpc;
      npc.talking = false;
      this.interrogationNpc = null;
      this.interrogationSession = null;

      if (accept && this.playerGangId && this.playerGangName) {
        npc.recruitIntoGang(this.playerGangId as GangId, this.playerGangName);
        this.addTrust(3);
        this.audio.playCoinPickup();
        this.audio.playVoiceBark(false);
        npc.sayLine(`Спасибо, Старший! Теперь я с «${this.playerGangName}»!`, 3.6, false);
        this.showShout(
          `${npc.profile.nickname ?? 'Новичок'} прошёл допрос и пришит в «${this.playerGangName}»!`,
          3.6,
        );
      } else {
        npc.seekingRecruit = false;
        npc.recruitCooldown = 110;
        npc.aiState = 'flee';
        npc.aiTimer = 8;
        npc.sayLine('Ладно, старший... понял, ухожу.', 2.6, false);
        this.showShout(`Ты отказал ${sess.candidateName} после допроса.`, 2.8);
      }
      this.emitHud();
      return;
    }

    // npc_leader_grills_player close after outcome
    this.cancelInterrogation();
  }

  public cancelInterrogation() {
    const sess = this.interrogationSession;
    if (sess?.mode === 'mp_leader_grills_player' && this.mpClient.connected) {
      this.mpClient.send({
        type: 'gang:respond_join',
        requestId: sess.sessionId,
        requesterId: sess.candidateId,
        accept: false,
      });
    }
    if (sess) {
      this.clearSquadSurround(sess.gangId);
    }
    if (this.interrogationNpc) {
      if (this.interrogationNpc.seekingRecruit) {
        this.interrogationNpc.seekingRecruit = false;
        this.interrogationNpc.recruitCooldown = 75;
      }
      this.interrogationNpc.talking = false;
      this.interrogationNpc = null;
    }
    this.interrogationSession = null;
    this.emitHud();
  }

  private getNearbyInteractPrompt(): string | null {
    // 1. Check pickups
    for (const pk of this.worldPickups) {
      if (pk.taken) continue;
      if (Math.hypot(this.playerPos.x - pk.x, this.playerPos.z - pk.z) < 2.6) {
        return `[E] Подобрать: ${WEAPON_DEFS[pk.weapon].label}`;
      }
    }
    // 2. Check shops
    for (const sh of WORLD_SHOPS) {
      if (Math.hypot(this.playerPos.x - sh.x, this.playerPos.z - sh.z) < 4.4) {
        return `[E] Открыть: ${sh.title}`;
      }
    }
    // 3. Boombox
    if (Math.hypot(this.playerPos.x - BOOMBOX_POS.x, this.playerPos.z - BOOMBOX_POS.z) < 3.4) {
      return this.boomboxPlaying ? '[E] Выключить магнитофон' : '[E] Включить магнитофон';
    }
    // 4. Arcade cabinet
    if (Math.hypot(this.playerPos.x - ARCADE_POS.x, this.playerPos.z - ARCADE_POS.z) < 3.2) {
      return this.moneyKopecks >= 15
        ? '[E] Автомат «Морской бой» (15 к.)'
        : 'Автомат: нужно 15 коп.';
    }
    // 5. Remote multiplayer gang leader (пришиться к игроку-старшему/авторитету)
    if (!this.findNearestNpc()) {
      const remoteLeader = this.findNearestRemoteLeader();
      if (remoteLeader && remoteLeader.state.gangName) {
        return `[E] Попроситься пришиться в «${remoteLeader.state.gangName}» (${remoteLeader.state.name})`;
      }
    }
    return null;
  }

  private tryInteractWorldProp(): boolean {
    for (const pk of this.worldPickups) {
      if (pk.taken) continue;
      if (Math.hypot(this.playerPos.x - pk.x, this.playerPos.z - pk.z) < 2.6) {
        pk.taken = true;
        pk.mesh.visible = false;
        if (pk.weapon === 'rebar') {
          this.hasRebar = true;
          this.activeWeapon = 'rebar';
        } else if (pk.weapon === 'board') {
          this.hasBoard = true;
          this.activeWeapon = 'board';
        } else {
          this.bottleCount += 1;
          this.activeWeapon = 'bottle';
        }
        this.fistsEquipped = true;
        this.audio.playCoinPickup();
        this.showShout(`Подобрал: ${WEAPON_DEFS[pk.weapon].label}`);
        this.saveProgress();
        this.emitHud();
        return true;
      }
    }
    for (const sh of WORLD_SHOPS) {
      if (Math.hypot(this.playerPos.x - sh.x, this.playerPos.z - sh.z) < 4.4) {
        this.openShop = sh.id;
        this.unlockPointer();
        this.emitHud();
        return true;
      }
    }
    if (Math.hypot(this.playerPos.x - BOOMBOX_POS.x, this.playerPos.z - BOOMBOX_POS.z) < 3.4) {
      this.boomboxPlaying = !this.boomboxPlaying;
      this.audio.setBoomboxPlaying(this.boomboxPlaying, this.hasCassette);
      this.showShout(
        this.boomboxPlaying
          ? this.hasCassette
            ? 'Играет кассета «Диско-89»!'
            : 'Магнитофон включён'
          : 'Магнитофон выключен',
      );
      this.emitHud();
      return true;
    }
    if (Math.hypot(this.playerPos.x - ARCADE_POS.x, this.playerPos.z - ARCADE_POS.z) < 3.2) {
      if (this.moneyKopecks < 15) {
        this.showShout('Нужно 15 копеек на жетон!');
        return true;
      }
      this.moneyKopecks -= 15;
      this.arcadeOpen = true;
      this.unlockPointer();
      this.saveProgress();
      this.emitHud();
      return true;
    }
    return false;
  }

  private addHeat(amount: number) {
    this.heat = Math.min(100, this.heat + amount);
    if (this.heat >= 55 && !this.policeActive) {
      this.policeActive = true;
      this.policeSirenTimer = 0.2;
      this.policeArrestTimer = 0;
      const sx = this.playerPos.x > 0 ? this.playerPos.x - 42 : this.playerPos.x + 42;
      this.policePos.set(THREE.MathUtils.clamp(sx, -170, 170), 0, 48);
      if (this.policeCarGroup) {
        this.policeCarGroup.position.copy(this.policePos);
        this.policeCarGroup.visible = true;
      }
      this.audio.playPoliceWhistle();
      this.showShout('ОБЛАВА! Милицейский УАЗик едет — прячься в тоннель или дворы!', 4.2);
    }
  }

  private launchSnowball() {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xf4f8fc }),
    );
    mesh.position.copy(this.camera.position).addScaledVector(dir, 0.7);
    this.scene.add(mesh);
    this.snowballs.push({
      mesh,
      vel: dir.multiplyScalar(24).add(new THREE.Vector3(0, 3.2, 0)),
      age: 0,
    });
    this.audio.playSnowballWhoosh();
  }

  private addTrust(delta: number) {
    if (!this.playerGangId) return;
    const prevTrust = this.playerTrust;
    const prevRank = getGangRank(this.playerTrust).current.label;
    this.playerTrust = THREE.MathUtils.clamp(this.playerTrust + delta, 0, 100);
    const nextRank = getGangRank(this.playerTrust).current.label;
    if (nextRank !== prevRank && delta > 0) {
      this.shoutLine = `Новый ранг: ${nextRank} (${this.playerGangName})`;
      this.shoutTimer = 3.2;
    }
    if (prevTrust < 85 && this.playerTrust >= 85) {
      this.syncPlayerGangLeadership(false);
    }
    this.saveProgress();
  }

  private clearSquadSurround(squadId: string) {
    for (const n of this.npcs) {
      if (n.squadId === squadId) {
        n.surroundTarget = null;
      }
    }
  }

  private isRaidActive(): boolean {
    return this.activeRaid !== null || this.raidActiveTimer > 0;
  }

  private launchGangRaid(
    attackerGang: GangId,
    targetGang: GangId,
    options: {
      rallyOnRink: boolean;
      aggroPlayer: boolean;
      minCount: number;
      announcement: string;
    },
  ): boolean {
    if (attackerGang === targetGang) return false;
    // STRICT SINGLE RAID LIMIT: only 1 raid at a time across the city
    if (this.isRaidActive()) return false;

    this.removeExtraRaiders();

    const route = getRaidRoute(attackerGang, targetGang);

    const rallyPoint = GANG_RALLY_POINTS[attackerGang] ?? route[0];
    const rallySeconds = options.rallyOnRink ? 13.5 : 3.8;

    const fighters: NpcEntity[] = [];
    for (const n of this.npcs) {
      if (n.profile.knockedOut || n.profile.role !== 'patsan') continue;
      if (getNpcGangId(n) === attackerGang) {
        fighters.push(n);
      }
    }

    // Spawn massive attacking crowd (28+ fighters) AND defending reinforcements (22+ fighters)
    const maxExtraTotal = 64;
    let currentExtraCount = this.npcs.reduce((acc, n) => acc + (n.isRaidExtra ? 1 : 0), 0);
    const needed = Math.max(0, options.minCount - fighters.length);
    for (let i = 0; i < needed && currentExtraCount < maxExtraTotal; i++) {
      const angle = (i / Math.max(1, needed)) * Math.PI * 2 + Math.random() * 0.35;
      const radius = options.rallyOnRink ? 5.5 + (i % 5) * 1.35 : 4.5 + (i % 5) * 1.45;
      const sx = rallyPoint.x + Math.cos(angle) * radius;
      const sz = rallyPoint.z + Math.sin(angle) * radius;
      const extra = this.spawnRaidFighter(attackerGang, sx, sz, this.raidSeq++);
      fighters.push(extra);
      currentExtraCount++;
    }

    for (const f of fighters) {
      f.surroundTarget = null;
      f.talking = false;
      f.joinRaid(targetGang, route, rallyPoint, rallySeconds, options.aggroPlayer);
    }

    // Also mobilize defending gang on their turf so it's a real стенка на стенку (never 5 vs 28!)
    const defensePoint = route[route.length - 1] ?? { x: 0, z: -2 };
    const defenders: NpcEntity[] = [];
    for (const n of this.npcs) {
      if (n.profile.knockedOut || n.profile.role !== 'patsan') continue;
      if (getNpcGangId(n) === targetGang) {
        defenders.push(n);
      }
    }
    const minDefenders = targetGang === this.playerGangId || targetGang === 'universam' ? 24 : 20;
    const neededDefs = Math.max(0, minDefenders - defenders.length);
    for (let i = 0; i < neededDefs && currentExtraCount < maxExtraTotal; i++) {
      const angle = (i / Math.max(1, neededDefs)) * Math.PI * 2 + Math.random() * 0.3;
      const radius = 5.0 + (i % 4) * 1.5;
      const dx = defensePoint.x + Math.cos(angle) * radius;
      const dz = defensePoint.z + Math.sin(angle) * radius;
      const extraDef = this.spawnRaidFighter(targetGang, dx, dz, this.raidSeq++);
      defenders.push(extraDef);
      currentExtraCount++;
    }
    const defAggroPlayer = Boolean(this.playerGangId && targetGang !== this.playerGangId);
    for (const d of defenders) {
      d.surroundTarget = null;
      d.talking = false;
      d.joinRaid(attackerGang, [defensePoint], defensePoint, 0, defAggroPlayer);
    }

    const leader = fighters.find((f) => f.isLeader) ?? fighters[0] ?? null;
    this.raidActiveTimer = options.rallyOnRink ? 115 : 105;
    this.activeRaid = {
      attackerGang,
      targetGang,
      isRallyOnly: false,
      rallyOnRink: options.rallyOnRink,
      leader,
      rallyElapsed: 0,
      rallyTotalSeconds: rallySeconds,
      speechStep: 0,
      chatterTimer: 1.1,
      marchShoutTimer: 4.2,
    };

    this.shoutLine = options.announcement;
    this.shoutTimer = 4.2;
    this.audio.playCrowdRoar();
    this.audio.playBattleCry(1.2);
    this.emitHud();
    return true;
  }

  private rallyGangOnRink(gangId: GangId, announcement: string): boolean {
    if (this.isRaidActive()) return false;

    this.removeExtraRaiders();
    const rallySpot = GANG_RALLY_POINTS[gangId];
    const fighters: NpcEntity[] = [];
    for (const n of this.npcs) {
      if (n.profile.knockedOut || n.profile.role !== 'patsan') continue;
      if (getNpcGangId(n) === gangId) {
        fighters.push(n);
      }
    }

    const maxExtraTotal = 64;
    let currentExtraCount = this.npcs.reduce((acc, n) => acc + (n.isRaidExtra ? 1 : 0), 0);
    const needed = Math.max(0, 24 - fighters.length);
    for (let i = 0; i < needed && currentExtraCount < maxExtraTotal; i++) {
      const angle = (i / Math.max(1, needed)) * Math.PI * 2;
      const radius = 4.2 + (i % 4) * 1.25;
      const extra = this.spawnRaidFighter(
        gangId,
        rallySpot.x + Math.cos(angle) * radius,
        rallySpot.z + Math.sin(angle) * radius,
        this.raidSeq++,
      );
      fighters.push(extra);
      currentExtraCount++;
    }

    const dummyTarget: GangId = gangId === 'universam' ? 'razyezd' : 'universam';
    for (const f of fighters) {
      f.surroundTarget = null;
      f.talking = false;
      f.joinRaid(dummyTarget, [rallySpot], rallySpot, 18.5, false);
    }

    const leader = fighters.find((f) => f.isLeader) ?? fighters[0] ?? null;
    this.raidActiveTimer = 26;
    this.activeRaid = {
      attackerGang: gangId,
      targetGang: dummyTarget,
      isRallyOnly: true,
      rallyOnRink: true,
      leader,
      rallyElapsed: 0,
      rallyTotalSeconds: 18.5,
      speechStep: 0,
      chatterTimer: 1.25,
      marchShoutTimer: 99,
    };

    this.shoutLine = announcement;
    this.shoutTimer = 3.4;
    this.audio.playCrowdRoar();
    this.emitHud();
    return true;
  }

  private maybeTriggerRetaliatoryRaid(rivalGang: GangId, attackerWasPlayerOrAlly: boolean) {
    if (!attackerWasPlayerOrAlly) return;
    if (this.isRaidActive()) return;
    if (this.playerGangId && rivalGang === this.playerGangId) return;
    if ((this.enemyRaidCooldown.get(rivalGang) ?? 0) > 0) return;

    const targetTurf: GangId =
      this.playerGangId && this.playerGangId in GANG_NAMES
        ? (this.playerGangId as GangId)
        : 'universam';
    if (rivalGang === targetTurf) return;

    this.enemyRaidCooldown.set(rivalGang, 75);
    const rivalName = GANG_NAMES[rivalGang];
    const targetName = GANG_NAMES[targetTurf];
    this.launchGangRaid(rivalGang, targetTurf, {
      rallyOnRink: false,
      aggroPlayer: true,
      minCount: 28,
      announcement: `ТРЕВОГА! «${rivalName}» (28+ чел.) идёт толпой на «${targetName}»! Наши (24 чел.) выходят на защиту!`,
    });
  }

  private updateActiveRaidBriefing(dt: number) {
    const raid = this.activeRaid;
    if (!raid) return;

    raid.rallyElapsed += dt;

    // Pick living leader or fallback living fighter from attacker gang
    if (!raid.leader || raid.leader.profile.knockedOut) {
      raid.leader =
        this.npcs.find((n) => !n.profile.knockedOut && n.isLeader && getNpcGangId(n) === raid.attackerGang) ??
        this.npcs.find((n) => !n.profile.knockedOut && n.aiState === 'raid' && getNpcGangId(n) === raid.attackerGang) ??
        null;
    }

    const leader = raid.leader;
    const targetName = GANG_NAMES[raid.targetGang];
    const attackerName = GANG_NAMES[raid.attackerGang];

    if (raid.rallyElapsed <= raid.rallyTotalSeconds) {
      const rallyPlace = GANG_RALLY_LABELS[raid.attackerGang];
      const script: { at: number; text: string; roar?: boolean }[] = raid.isRallyOnly
        ? [
            { at: 0.2, text: `Пацаны, все на ${rallyPlace}!` },
            { at: 4.0, text: `Держим «${attackerName}». Чужих сюда не пускаем.` },
            { at: 8.0, text: 'Если кого тронут — сразу ко мне!' },
            { at: 12.2, text: 'Будем готовы. Всем стоять друг за друга!' },
          ]
        : raid.rallyOnRink
          ? [
              { at: 0.2, text: `Тихо все! Сбор на ${rallyPlace}!` },
              { at: 3.1, text: `Наших на «${targetName}» тронули. Так не оставим.` },
              { at: 6.3, text: 'Идём ровно по проспекту — слово пацана!' },
              { at: 9.5, text: 'Никого не бросаем, бьёмся толпой!' },
              { at: 12.4, text: `ПОГНАЛИ НА «${targetName}»!`, roar: true },
            ]
          : [
              { at: 0.2, text: `Сбор на ${rallyPlace}! Выдвигаемся на «${targetName}»!` },
              { at: 2.3, text: 'ВСЕ ВПЕРЁД ПО ДОРОГЕ, ГАСИМ ИХ!', roar: true },
            ];

      while (raid.speechStep < script.length && raid.rallyElapsed >= script[raid.speechStep].at) {
        const line = script[raid.speechStep];
        raid.speechStep += 1;
        if (leader) {
          leader.sayLine(line.text, 3.0, true);
        }
        const leaderTag = leader?.profile.nickname ?? 'Старший';
        this.shoutLine = `${leaderTag}: «${line.text}»`;
        this.shoutTimer = 3.1;
        if (line.roar) {
          this.audio.playCrowdRoar();
          this.audio.playBattleCry(1.2);
        } else {
          this.audio.playVoiceBark(true);
        }
      }

      // Crowd patsans actively talk back, nod & banter during the rink meeting
      raid.chatterTimer -= dt;
      if (raid.chatterTimer <= 0) {
        raid.chatterTimer = 1.15 + Math.random() * 0.95;
        const crowd = this.npcs.filter(
          (n) =>
            !n.profile.knockedOut &&
            n !== leader &&
            n.aiState === 'raid' &&
            getNpcGangId(n) === raid.attackerGang &&
            n.speechTimer <= 0,
        );
        if (crowd.length > 0) {
          const chatterPool = raid.isRallyOnly
            ? [
                'Базару нет!',
                'Слово пацана!',
                'Все тут, старший!',
                'Ждём команду.',
                'За наших порвём!',
                'Кто полезет — ляжет.',
                'Слышу, нормально.',
                'Будем начеку.',
              ]
            : [
                'Слово пацана!',
                'Размажем их!',
                'Погнали уже!',
                'За наших порвём!',
                'Базару нет, старший!',
                'Я в первом ряду!',
                'Чё тянуть-то?',
                'Покажем им, кто тут!',
                'Правильно сказал!',
                'Вперёд, пацаны!',
              ];
          const speakersCount = crowd.length >= 6 && Math.random() < 0.45 ? 2 : 1;
          for (let k = 0; k < speakersCount; k++) {
            const pickNpc = crowd[Math.floor(Math.random() * crowd.length)];
            const phrase = chatterPool[Math.floor(Math.random() * chatterPool.length)];
            pickNpc.sayLine(phrase, 2.0 + Math.random() * 0.7, false);
          }
          this.audio.playCrowdMurmur();
          this.audio.playVoiceBark(false);
        }
      }
    } else if (!raid.isRallyOnly) {
      // Marching chatter on the way to rival turf
      raid.marchShoutTimer -= dt;
      if (raid.marchShoutTimer <= 0) {
        raid.marchShoutTimer = 4.2 + Math.random() * 2.5;
        const marchers = this.npcs.filter(
          (n) =>
            !n.profile.knockedOut &&
            n.aiState === 'raid' &&
            getNpcGangId(n) === raid.attackerGang &&
            n.speechTimer <= 0,
        );
        if (marchers.length > 0) {
          const lines = [
            'Держим строй!',
            `На «${targetName}»!`,
            'За своих!',
            'Никого не отпускать!',
            'Погнали!',
          ];
          const speaker = marchers[Math.floor(Math.random() * marchers.length)];
          speaker.sayLine(lines[Math.floor(Math.random() * lines.length)], 2.1, speaker.isLeader);
          this.audio.playVoiceBark(speaker.isLeader);
        }
      }
    }

    // End the raid early if everyone from the raiding party is knocked out or stopped raiding
    if (raid.rallyElapsed > 5) {
      const aliveRaiders = this.npcs.some(
        (n) =>
          !n.profile.knockedOut &&
          getNpcGangId(n) === raid.attackerGang &&
          (n.aiState === 'raid' || n.aiState === 'fightNpc' || n.aiState === 'fight'),
      );
      if (!aliveRaiders) {
        this.raidActiveTimer = 0;
        this.activeRaid = null;
        this.removeExtraRaiders();
      }
    }
  }

  // Nearest guys from YOUR gang rush the attacker as a crowd, beat them up and stomp them!
  private callGangBackup(attacker: NpcEntity) {
    if (!this.playerGangId) return;
    if (getNpcGangId(attacker) === this.playerGangId) return;

    const candidates: { npc: NpcEntity; dist: number }[] = [];
    for (const n of this.npcs) {
      if (n === attacker || n.profile.knockedOut) continue;
      if (n.profile.role !== 'patsan') continue;
      const isAlly = getNpcGangId(n) === this.playerGangId;
      if (!isAlly) continue;
      if (n.aiState === 'fightNpc' && n.fightTargetNpc === attacker) continue;
      const d = Math.hypot(
        n.root.position.x - attacker.root.position.x,
        n.root.position.z - attacker.root.position.z,
      );
      if (d <= 55) {
        candidates.push({ npc: n, dist: d });
      }
    }
    if (candidates.length === 0) return;
    candidates.sort((a, b) => a.dist - b.dist);
    const group = candidates.slice(0, 24);
    for (const entry of group) {
      entry.npc.attackNpc(attacker);
    }
    this.audio.playBattleCry(1.1);
    this.shoutLine = `Своих не трогать! «${this.playerGangName}» впрягается толпой!`;
    this.shoutTimer = 3.0;
  }

  private launchRivalTurfAttack(confronter: NpcEntity, turfId: string, line: string) {
    if (this.playerGangId && turfId === this.playerGangId) return;
    this.clearSquadSurround(turfId);
    for (const n of this.npcs) {
      if (n.squadId === turfId || (!n.squadId && n.profile.districtId === turfId && n.profile.role === 'patsan')) {
        n.surroundTarget = null;
      }
    }
    this.turfShakedown = null;
    this.turfShakedownCooldown.set(turfId, 38);
    this.shoutLine = line;
    this.shoutTimer = 3.0;
    this.closeDialogue();
    confronter.provokeFirstPunch();
    // Nearby rival gangmates pile on too!
    for (const mate of this.npcs) {
      if (mate === confronter || mate.profile.knockedOut || mate.profile.role !== 'patsan') continue;
      if (getNpcGangId(mate) !== turfId) continue;
      const d = Math.hypot(
        mate.root.position.x - this.playerPos.x,
        mate.root.position.z - this.playerPos.z,
      );
      if (d <= 14) {
        mate.aiState = 'fight';
        mate.aiTimer = 26.0;
        mate.attackCooldown = 0.45 + Math.random() * 0.4;
        mate.setExpression('cocky');
      }
    }
    this.callGangBackup(confronter);
    this.fistsEquipped = true;
    this.audio.playBattleCry(1.05);
    this.audio.playPunchSwing(true);
    this.emitHud();
  }

  private buildTurfShakedownOptions(step: number): DialogueOption[] {
    if (step === 0) {
      return [
        {
          key: '1',
          label: this.playerGangName
            ? `«Я с «${this.playerGangName}».»`
            : '«Местный, с соседнего двора.»',
        },
        { key: '2', label: '«Да я просто мимо проходил...»' },
        { key: '3', label: '«Чё докопался? Сам откуда?»' },
        { key: '4', label: '«Не хочу проблем, ухожу.»' },
        { key: '5', label: '«Пошли 1 на 1 на стрелу, по-мужски!»' },
      ];
    }
    return [
      {
        key: '1',
        label: this.playerGangName
          ? `«Да, пришит. «${this.playerGangName}».»`
          : '«Да, пришит.»',
      },
      { key: '2', label: '«Нет, не пришит, я сам по себе.»' },
      { key: '3', label: '«Тебе какая разница?»' },
      { key: '4', label: '«Ладно, отойду.»' },
      { key: '5', label: '«Пошли 1 на 1 на стрелу, по-мужски!»' },
    ];
  }

  private triggerRivalShakedown(confronter: NpcEntity, turfId: string, turfName: string) {
    this.activeNpc = confronter;
    this.fistsEquipped = false;
    this.blocking = false;
    confronter.talking = true;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.unlockPointer();

    for (const mate of this.npcs) {
      if (mate.profile.knockedOut || mate.aiState === 'fight' || mate.aiState === 'fightNpc') continue;
      if (getNpcGangId(mate) !== turfId) continue;
      const d = Math.hypot(
        mate.root.position.x - this.playerPos.x,
        mate.root.position.z - this.playerPos.z,
      );
      if (d <= 10.5) {
        mate.surroundTarget = { x: this.playerPos.x, z: this.playerPos.z };
        mate.setExpression('cocky');
      }
    }

    this.turfShakedown = { turfId, turfName, step: 0, saidFromGang: false };
    this.dialogueState = {
      npcId: confronter.profile.id,
      npcLine: `Стой! Ты на районе «${turfName}». Откуда сам?`,
      options: this.buildTurfShakedownOptions(0),
      isJumping: false,
      jumpSoundHint: 'none',
      lastPayout: 0,
    };
    this.emitHud();
  }

  private handlePlayerHit(
    damage: number,
    kind: 'jab' | 'heavy',
    fromX: number,
    fromZ: number,
    attacker?: NpcEntity,
  ) {
    if (this.playerKnockedOut) return;
    if (
      this.isRaidActive() &&
      attacker &&
      this.playerGangId &&
      getNpcGangId(attacker) === this.playerGangId
    ) {
      return;
    }
    if (this.activeNpc) {
      this.closeDialogue();
    }
    const isPersonalDuelHit =
      this.activeDuel && this.activeDuel.phase === 'fighting' && attacker === this.activeDuel.npc;
    if (!isPersonalDuelHit && attacker && getNpcGangId(attacker) !== this.playerGangId) {
      this.callGangBackup(attacker);
    }

    const dx = this.playerPos.x - fromX;
    const dz = this.playerPos.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    const pushX = dx / d;
    const pushZ = dz / d;

    if (this.blocking) {
      const reduced = Math.max(2, Math.round(damage * 0.25));
      this.playerHp = Math.max(0, this.playerHp - reduced);
      this.timeSinceHit = 0;
      this.hitFlash = Math.max(this.hitFlash, 0.28);
      this.camShake = Math.max(this.camShake, 0.032);
      this.velocity.x += pushX * 2.2;
      this.velocity.z += pushZ * 2.2;
      this.audio.playPunchHit('block');
    } else {
      const armorMult = this.equippedOutfit === 'fufaika' ? 0.75 : this.equippedOutfit === 'leather' ? 0.8 : 1.0;
      const finalDmg = Math.max(1, Math.round(damage * armorMult));
      this.playerHp = Math.max(0, this.playerHp - finalDmg);
      this.timeSinceHit = 0;
      this.hitFlash = 1.0;
      this.camShake = Math.max(this.camShake, kind === 'heavy' ? 0.14 : 0.085);
      this.velocity.x += pushX * (kind === 'heavy' ? 4.6 : 2.8);
      this.velocity.z += pushZ * (kind === 'heavy' ? 4.6 : 2.8);
      this.audio.playPunchHit(kind);
      this.audio.playPainGrunt();
      this.audio.playBloodSplatter(kind === 'heavy' ? 1.15 : 0.72);
    }
    if (this.playerHp < 48) {
      this.wasLowHp = true;
    }

    if (this.playerHp <= 0) {
      // Sudden harsh blackout & loud muffled boom!
      this.playerKnockedOut = true;
      this.blocking = false;
      this.fistsEquipped = false;
      this.keys.clear();
      this.velocity.set(0, 0, 0);
      this.unlockPointer();
      this.audio.setBlackoutMuffle(true);
      this.audio.playKnockoutBoom();
    }
    this.emitHud();
  }

  private startAttack(kind: 'jabL' | 'jabR' | 'heavy' | 'kick' | 'stomp', duration: number) {
    if (this.attackKind !== 'none' && this.attackTimer < 0.72) return;
    if (this.activeWeapon === 'snowball' && kind !== 'kick' && kind !== 'stomp') {
      this.launchSnowball();
      this.attackKind = 'jabR';
      this.attackTimer = 0.001;
      this.attackDuration = 0.26;
      this.attackHitDone = true;
      return;
    }
    const wDef = WEAPON_DEFS[this.activeWeapon];
    this.attackKind = kind;
    this.attackTimer = 0.001;
    this.attackDuration = kind === 'kick' || kind === 'stomp' ? duration : Math.max(duration, wDef.duration);
    this.attackHitDone = false;
    this.audio.playPunchSwing(kind === 'heavy' || kind === 'kick' || kind === 'stomp' || this.activeWeapon !== 'fists');
  }

  private performAttackHit(kind: 'jabL' | 'jabR' | 'heavy' | 'kick' | 'stomp') {
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const weap = WEAPON_DEFS[this.activeWeapon];
    const isKickOrStomp = kind === 'kick' || kind === 'stomp';
    const maxDist = isKickOrStomp
      ? kind === 'kick' ? 2.85 : 2.45
      : Math.max(weap.range, kind === 'heavy' ? 2.65 : 2.35);
    const hitKind = kind === 'heavy' ? 'heavy' : kind === 'kick' ? 'kick' : kind === 'stomp' ? 'stomp' : 'jab';
    const baseDmg = isKickOrStomp
      ? kind === 'kick' ? 32 : 24
      : kind === 'heavy' ? weap.damage + 16 : weap.damage;
    const damage = baseDmg;

    const raidActive = this.isRaidActive();
    let best: NpcEntity | null = null;
    let bestScore = Infinity;
    let blockedAllyInRaid = false;

    for (const npc of this.npcs) {
      if (npc.profile.hospitalized) continue;
      const isDown = npc.profile.knockedOut;
      if (isDown && kind !== 'stomp' && kind !== 'kick') continue;

      const nx = isDown && npc.ragdollNodes.length > 0 ? npc.ragdollNodes[1].pos.x : npc.root.position.x;
      const nz = isDown && npc.ragdollNodes.length > 0 ? npc.ragdollNodes[1].pos.z : npc.root.position.z;
      const dx = nx - this.playerPos.x;
      const dz = nz - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist) continue;

      const dot = dist > 0.01 ? (dx * forwardX + dz * forwardZ) / dist : 1;
      const minDot = kind === 'stomp' ? 0.15 : 0.45;
      if (dot < minDot) continue;

      // During a raid, strictly block friendly fire (unless it's the target of an active exile ritual!)
      const isExileTarget = this.activeExile && this.activeExile.target === npc;
      if (raidActive && !isExileTarget && this.playerGangId && getNpcGangId(npc) === this.playerGangId) {
        blockedAllyInRaid = true;
        continue;
      }

      if (dist < bestScore) {
        bestScore = dist;
        best = npc;
      }
    }

    // Also check real online players in multiplayer rooms!
    let bestRemote: RemoteAvatar | null = null;
    let bestRemoteDist = Infinity;
    let peaceBlockedRemote = false;
    if (this.mpClient.connected) {
      for (const r of this.remotePlayers.getAll()) {
        if (r.state.knockedOut) continue;
        const dx = r.root.position.x - this.playerPos.x;
        const dz = r.root.position.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > maxDist + 0.25) continue;
        const dot = dist > 0.01 ? (dx * forwardX + dz * forwardZ) / dist : 1;
        const minDot = kind === 'stomp' ? 0.15 : 0.42;
        if (dot < minDot) continue;
        if (!this.mpClient.serverInfo?.pvpEnabled) {
          peaceBlockedRemote = true;
          continue;
        }
        if (dist < bestRemoteDist) {
          bestRemoteDist = dist;
          bestRemote = r;
        }
      }
    }

    // Prefer whichever target (online player vs NPC) is closer in front
    if (bestRemote && (!best || bestRemoteDist <= bestScore + 0.15)) {
      const usedBottle = !isKickOrStomp && this.activeWeapon === 'bottle' && this.bottleCount > 0;
      const netWeapon: WeaponId = isKickOrStomp ? 'fists' : this.activeWeapon;
      this.mpClient.send({
        type: 'pvp:hit',
        targetId: bestRemote.state.id,
        weapon: netWeapon,
        attackKind: kind,
        dirX: forwardX,
        dirZ: forwardZ,
      });
      bestRemote.triggerHitFlash();
      if (usedBottle) {
        this.bottleCount = Math.max(0, this.bottleCount - 1);
        this.audio.playGlassShatter();
        if (this.bottleCount === 0) this.activeWeapon = 'fists';
        this.saveProgress();
      } else {
        this.audio.playPunchHit(hitKind);
      }
      this.camShake = kind === 'heavy' || usedBottle ? 0.095 : kind === 'kick' || kind === 'stomp' ? 0.07 : 0.038;
      return;
    }

    if (!best && peaceBlockedRemote) {
      this.showShout('На этом сервере PvP выключено', 1.8);
      return;
    }

    if (!best && blockedAllyInRaid) {
      this.shoutLine = 'Свои — во время рейда не бьёшь';
      this.shoutTimer = 1.4;
      return;
    }

    if (best) {
      const usedBottle = !isKickOrStomp && this.activeWeapon === 'bottle' && this.bottleCount > 0;
      const res = best.applyDamage(damage, hitKind, forwardX, forwardZ);
      if (usedBottle) {
        this.bottleCount = Math.max(0, this.bottleCount - 1);
        this.audio.playGlassShatter();
        if (this.bottleCount === 0) this.activeWeapon = 'fists';
        this.saveProgress();
      } else {
        this.audio.playPunchHit(hitKind);
      }
      if (hitKind === 'heavy' || hitKind === 'kick' || hitKind === 'stomp' || res.knockedOutNow || usedBottle) {
        this.audio.playPainGrunt();
      }
      if (
        best.profile.noseBleed ||
        best.profile.mouthBleed ||
        hitKind === 'heavy' ||
        hitKind === 'stomp' ||
        usedBottle ||
        res.knockedOutNow
      ) {
        this.audio.playBloodSplatter(res.knockedOutNow || hitKind === 'stomp' || usedBottle ? 1.15 : 0.78);
      }
      this.camShake = kind === 'heavy' || res.knockedOutNow || usedBottle ? 0.095 : kind === 'kick' || kind === 'stomp' ? 0.07 : 0.038;

      // Register player's mandatory hit in the «Отшивание» exile ritual!
      if (this.activeExile && best === this.activeExile.target && !this.activeExile.playerDidHit) {
        this.activeExile.playerDidHit = true;
        this.activeExile.hitSet.add('__player__');
        this.showShout('Ты ударил крысу — пацаны добивают!');
        this.emitHud();
        return;
      }

      // Heat rises during public street brawls
      this.addHeat(res.knockedOutNow ? 18 : 6);

      // Strict loyalty: own gangmates never attack you back; personal 1v1 duel stays strictly 1 on 1
      const isPersonalDuelHit =
        this.activeDuel && this.activeDuel.phase === 'fighting' && best === this.activeDuel.npc;
      const victimGang = getNpcGangId(best);
      if (best.profile.role === 'patsan' && !isPersonalDuelHit) {
        if (victimGang && this.playerGangId && victimGang === this.playerGangId) {
          this.addTrust(-10);
          this.shoutLine = 'Эй, тормози! Своих не бей!';
          this.shoutTimer = 2.4;
        } else if (best.squadId) {
          for (const mate of this.npcs) {
            if (mate === best || mate.profile.knockedOut) continue;
            if (mate.squadId === best.squadId) {
              mate.surroundTarget = null;
              mate.aiState = 'fight';
              mate.aiTimer = 24.0;
              mate.attackCooldown = 0.65 + Math.random() * 0.4;
              mate.setExpression('cocky');
            }
          }
          this.audio.playBattleCry(0.9);
        } else {
          for (const other of this.npcs) {
            if (other === best || other.profile.knockedOut || other.profile.role !== 'patsan') continue;
            if (other.aiState === 'fight') continue;
            if (this.playerGangId && getNpcGangId(other) === this.playerGangId) continue;
            const dBuddy = Math.hypot(
              other.root.position.x - best.root.position.x,
              other.root.position.z - best.root.position.z,
            );
            if (dBuddy < 10.5) {
              other.aiState = 'fight';
              other.aiTimer = 22.0;
              other.attackCooldown = 0.85;
              other.setExpression('cocky');
              break;
            }
          }
        }
      }
      if (res.knockedOutNow) {
        this.handleNpcKnockout(best);
        if (isPersonalDuelHit) {
          this.moneyKopecks += 75;
          if (this.playerGangId) this.addTrust(18);
          this.saveProgress();
          this.showShout(
            `Победа в махаче 1 на 1 над ${best.profile.nickname ?? 'соперником'}! (+75 к.${this.playerGangId ? ', +18 доверия' : ''})`,
            3.8,
          );
          this.activeDuel = null;
        } else if (best.profile.role === 'patsan' && victimGang && victimGang !== this.playerGangId) {
          if (this.playerGangId) {
            this.addTrust(12);
            this.shoutLine = `+12 доверия (${this.playerGangName})`;
            this.shoutTimer = 2.4;
          }
          this.maybeTriggerRetaliatoryRaid(victimGang, true);
        }
        this.emitHud();
      }
    }
  }

  private handleNpcKnockout(victim: NpcEntity) {
    if (!this.koElapsedMap.has(victim)) {
      this.koElapsedMap.set(victim, 0);
    }

    if (this.activeStrelka && this.activeStrelka.leader === victim) {
      this.activeStrelka = null;
    }
    if (this.activeDuel && this.activeDuel.npc === victim) {
      victim.exileHoldPos = null;
      if (this.activeDuel.phase === 'scheduled') {
        this.activeDuel = null;
      }
    }

    // If the gang's Старший was knocked out, elect a new Старший unless the player is already Старший/Авторитет there
    if (victim.isLeader) {
      const gangId = getNpcGangId(victim);
      victim.setLeader(false);
      if (gangId) {
        if (gangId === this.playerGangId && this.isPlayerGangLeader()) {
          this.syncPlayerGangLeadership(true);
          return;
        }
        const victimPos = victim.getBodyWorldPos();
        const candidates = this.npcs.filter(
          (n) =>
            n !== victim &&
            !n.profile.knockedOut &&
            !n.profile.exiled &&
            !n.profile.hospitalized &&
            getNpcGangId(n) === gangId,
        );
        candidates.sort((a, b) => {
          const aExtra = a.isRaidExtra ? 1 : 0;
          const bExtra = b.isRaidExtra ? 1 : 0;
          if (aExtra !== bExtra) return aExtra - bExtra;
          const aPat = a.profile.role === 'patsan' ? 0 : 1;
          const bPat = b.profile.role === 'patsan' ? 0 : 1;
          if (aPat !== bPat) return aPat - bPat;
          if (b.profile.trust !== a.profile.trust) return b.profile.trust - a.profile.trust;
          const da = Math.hypot(a.root.position.x - victimPos.x, a.root.position.z - victimPos.z);
          const db = Math.hypot(b.root.position.x - victimPos.x, b.root.position.z - victimPos.z);
          return da - db;
        });
        const successor = candidates[0];
        if (successor) {
          if (!successor.profile.nickname) {
            successor.profile.nickname = 'Старший';
          }
          successor.setLeader(true);
          successor.sayLine('Теперь я за старшего!', 3.8, true);
          this.audio.playVoiceBark(true);
          this.showShout(
            `Старшего вырубили! Новый старший «${GANG_NAMES[gangId]}» — ${successor.profile.nickname}`,
            4.2,
          );
          if (this.activeRaid && this.activeRaid.attackerGang === gangId && this.activeRaid.leader === victim) {
            this.activeRaid.leader = successor;
          }
        } else {
          this.showShout(`Старший «${GANG_NAMES[gangId]}» в отключке — заменить некому`, 3.4);
        }
      }
    }
  }

  private findNearestNpc(): NpcEntity | null {
    let best: NpcEntity | null = null;
    let bestDist = 3.8;
    for (const npc of this.npcs) {
      if (npc.profile.knockedOut || npc.profile.hospitalized) continue;
      const d = Math.hypot(
        npc.root.position.x - this.playerPos.x,
        npc.root.position.z - this.playerPos.z,
      );
      if (d < bestDist) {
        bestDist = d;
        best = npc;
      }
    }
    return best;
  }

  private buildDialogueOptions(npc: NpcEntity): DialogueOption[] {
    const p = npc.profile;
    const opts: DialogueOption[] = [];

    if (p.hasJingled && !p.gaveMoney) {
      opts.push({ key: '1', label: '«А это что звенит? Отдавай!»' });
      opts.push({ key: '4', label: '«Ладно, иди.»' });
      return opts;
    }

    opts.push({
      key: '1',
      label: '«Ты откуда?»',
      disabled: p.askedWhere,
    });
    opts.push({
      key: '2',
      label: '«Пришит?»',
      disabled: !p.askedWhere || p.askedPrishit,
    });
    opts.push({
      key: '3',
      label: !p.askedPrishit
        ? '«Чё уставился?»'
        : p.askedMoney && !p.gaveMoney && p.role === 'chushpan' && !p.jumpedCheck
          ? '«Попрыгай!»'
          : '«Деньги есть?»',
      disabled: p.gaveMoney || (p.askedMoney && (p.role === 'patsan' || p.jumpedCheck)),
    });
    opts.push({
      key: '4',
      label: '«Ладно, иди.»',
    });
    if (p.role === 'patsan') {
      opts.push({
        key: '5',
        label: '«Пошли 1 на 1 на стрелу, по-мужски!»',
      });
    } else if (this.isPlayerGangLeader() && !p.exiled) {
      opts.push({
        key: '6',
        label: `«Устроить допрос с ИИ (пришить в «${this.playerGangName}»)»`,
      });
    }

    return opts;
  }

  private buildInterrogationOptions(step: number): DialogueOption[] {
    if (step === 0) {
      return [
        { key: '1', label: '«Я местный, хочу пришиться к вашим.»' },
        { key: '2', label: '«Просто мимо проходил, не трогайте...»' },
        { key: '3', label: '«А чё ты так смотришь?»' },
        { key: '4', label: '«Уйду, ладно.»' },
      ];
    }
    if (step === 1) {
      return [
        { key: '1', label: '«Слово пацана — за своих встану до конца.»' },
        { key: '2', label: '«Ну, если их не сильно много...»' },
        { key: '3', label: '«Нет, драться не хочу.»' },
        { key: '4', label: '«Пойду я.»' },
      ];
    }
    return [
      { key: '1', label: '«В общак отдам, как положено у пацанов.»' },
      { key: '2', label: '«Половину себе, остальное потом.»' },
      { key: '3', label: '«Всё себе оставлю.»' },
      { key: '4', label: '«Ладно, забей.»' },
    ];
  }

  private openDialogue(npc: NpcEntity) {
    this.activeNpc = npc;
    this.fistsEquipped = false;
    this.blocking = false;
    npc.talking = true;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.unlockPointer();

    const p = npc.profile;
    this.interrogation = null;
    this.chatHistory = [];
    this.chatBusy = false;

    // Strelka 1v1 negotiation override when talking to the summoned rival leader
    if (this.activeStrelka && npc === this.activeStrelka.leader) {
      this.dialogueState = {
        npcId: p.id,
        npcLine: `Ну, базарь. Зачем стрелку с «${GANG_NAMES[this.activeStrelka.rivalGang]}» забил?`,
        options: [
          { key: '1', label: '«Договориться о мире (отводит рейд)»' },
          { key: '2', label: '«Откупиться (1 р. 50 к.)»', disabled: this.moneyKopecks < 150 },
          { key: '3', label: '«Наехать и начать замес!»' },
          { key: '4', label: '«Ладно, расходимся.»' },
        ],
        isJumping: false,
        jumpSoundHint: 'none',
        lastPayout: 0,
      };
      this.emitHud();
      return;
    }

    // Chushpan who personally walked up to the player Старший/Авторитет -> open real AI interrogation!
    if (npc.seekingRecruit && p.role === 'chushpan' && this.isPlayerGangLeader() && this.playerGangName) {
      this.startNpcRecruitInterrogation(npc);
      return;
    }

    // Own gang member accusation option -> drops their trust to 0% for exile ritual!
    const isOwnMate =
      !npc.isLeader &&
      p.role === 'patsan' &&
      this.playerGangId &&
      getNpcGangId(npc) === this.playerGangId;
    if (isOwnMate) {
      this.dialogueState = {
        npcId: p.id,
        npcLine:
          p.trust <= 0
            ? 'Пацаны, ну не отшивайте... я исправлюсь!'
            : `Здорово, свой. Доверие к нему: ${p.trust}%.`,
        options: [
          {
            key: '1',
            label: p.trust <= 0 ? '«Созвать круг и ОТШИТЬ крысу!»' : '«Прижать за косяк (−20 доверия)»',
          },
          { key: '4', label: '«Ладно, иди.»' },
          { key: '5', label: '«Пошли 1 на 1 на стрелу, по-мужски!»' },
        ],
        isJumping: false,
        jumpSoundHint: 'none',
        lastPayout: 0,
      };
      this.emitHud();
      return;
    }

    // GANG LEADER: own gang obshchak OR interrogation to join!
    if (npc.isLeader && npc.squadId && p.gangName) {
      if (this.playerGangId === npc.squadId) {
        const rankInfo = getGangRank(this.playerTrust);
        const suspect = this.npcs.find(
          (n) => !n.profile.knockedOut && !n.isLeader && getNpcGangId(n) === npc.squadId && n.profile.trust <= 0,
        );
        this.dialogueState = {
          npcId: p.id,
          npcLine: `Здорово, ${rankInfo.current.label}. Как дела на районе?`,
          options: [
            {
              key: '1',
              label: '«Скинуть 1 р. в общак (+10 доверия)»',
              disabled: this.moneyKopecks < 100,
            },
            { key: '2', label: '«Сколько до следующего статуса?»' },
            ...(suspect
              ? [{ key: '3', label: `«Отшить ${suspect.profile.nickname ?? 'крысу'} (0%)!»` }]
              : []),
            { key: '4', label: '«Пойду, старший.»' },
          ],
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }

      if (this.playerGangId !== null) {
        this.triggerRivalShakedown(npc, npc.squadId, p.gangName);
        return;
      }

      const rejectCd = this.squadRejectCooldown.get(npc.squadId) ?? 0;
      if (rejectCd > 0) {
        this.dialogueState = {
          npcId: p.id,
          npcLine: 'Я же сказал — иди гуляй, пока не дорос.',
          options: [{ key: '4', label: '«Понял, ухожу.»' }],
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }

      // Start encirclement + real Gemini AI interrogation!
      this.startPlayerInterrogationByNpcLeader(npc);
      return;
    }

    let greeting = 'Чё надо?';
    if (p.gaveMoney) {
      greeting = 'Я же всё отдал уже... отпусти.';
    } else if (p.hasJingled) {
      greeting = 'Блин... ладно, есть немного.';
    } else if (p.askedPrishit && p.role === 'chushpan') {
      greeting = 'Я же сказал, не пришит я...';
    }

    this.dialogueState = {
      npcId: p.id,
      npcLine: greeting,
      options: this.buildDialogueOptions(npc),
      isJumping: false,
      jumpSoundHint: p.hasJingled ? 'jingle' : p.jumpedCheck ? 'silent' : 'none',
      lastPayout: 0,
    };
    this.emitHud();
  }

  public closeDialogue() {
    if (this.activeNpc) {
      if (this.activeNpc.squadId && !this.interrogation && !this.turfShakedown) {
        this.clearSquadSurround(this.activeNpc.squadId);
      }
      if (this.activeNpc.seekingRecruit) {
        this.activeNpc.seekingRecruit = false;
        this.activeNpc.recruitCooldown = 75;
      }
      this.activeNpc.talking = false;
      this.activeNpc = null;
    }
    this.interrogation = null;
    this.turfShakedown = null;
    this.chatHistory = [];
    this.chatBusy = false;
    this.dialogueState = null;
    this.emitHud();
  }

  public async sendFreeMessage(rawText: string) {
    const npc = this.activeNpc;
    if (!npc || !this.dialogueState || this.chatBusy || this.dialogueState.isJumping) return;
    const text = rawText.trim().slice(0, 240);
    if (!text) return;

    this.chatBusy = true;
    this.dialogueState = { ...this.dialogueState, chatBusy: true };
    this.emitHud();

    const rankInfo = this.playerGangId ? getGangRank(this.playerTrust) : null;
    const result = await sendNpcFreeChat(text, {
      npc: npc.profile,
      playerStatus: this.playerStatus,
      playerGangName: this.playerGangName,
      playerRankLabel: rankInfo?.current.label ?? null,
      playerTrust: this.playerTrust,
      history: this.chatHistory,
    });

    // If dialogue was closed or switched while awaiting response, abort cleanly
    if (this.activeNpc !== npc || !this.dialogueState) {
      this.chatBusy = false;
      return;
    }

    this.chatBusy = false;
    this.chatHistory = [
      ...this.chatHistory.slice(-4),
      { role: 'user', text },
      { role: 'assistant', text: result.reply },
    ];

    const p = npc.profile;
    let lastPayout = 0;

    const npcGang = getNpcGangId(npc);
    const sameGang = Boolean(this.playerGangId && npcGang && npcGang === this.playerGangId);

    if (result.action === 'attack') {
      if (sameGang) {
        // Strict same-gang loyalty: allies never attack you
        npc.setExpression('cocky');
        this.shoutLine = `«${result.reply}»`;
        this.shoutTimer = 2.6;
      } else {
        if (this.turfShakedown) {
          this.launchRivalTurfAttack(npc, this.turfShakedown.turfId, `«${result.reply}»`);
          return;
        }
        this.shoutLine = `«${result.reply}»`;
        this.shoutTimer = 3.0;
        this.closeDialogue();
        npc.provokeFirstPunch();
        this.callGangBackup(npc);
        this.fistsEquipped = true;
        this.audio.playBattleCry(1.0);
        this.audio.playPunchSwing(true);
        this.emitHud();
        return;
      }
    } else if (result.action === 'start_raid') {
      if (this.isRaidActive()) {
        this.dialogueState = {
          ...this.dialogueState,
          npcLine: 'Рейд уже идёт! Сначала разберёмся с этим.',
          chatBusy: false,
        };
        this.emitHud();
        return;
      }
      const attackerGang: GangId | null =
        npcGang ??
        (this.playerGangId && this.playerGangId in GANG_NAMES
          ? (this.playerGangId as GangId)
          : null);
      const targetGang: GangId | null =
        result.targetGang && result.targetGang in GANG_NAMES ? result.targetGang : null;
      if (attackerGang && targetGang && attackerGang !== targetGang) {
        this.closeDialogue();
        const rallyOnRink = attackerGang === 'universam' || attackerGang === this.playerGangId;
        this.launchGangRaid(attackerGang, targetGang, {
          rallyOnRink,
          aggroPlayer: false,
          minCount: 28,
          announcement: `«${GANG_NAMES[attackerGang]}»: сбор на ${GANG_RALLY_LABELS[attackerGang]}! 28+ пацанов идут по дороге на «${GANG_NAMES[targetGang]}»!`,
        });
        return;
      }
    } else if (result.action === 'rally_rink') {
      if (this.isRaidActive()) {
        this.dialogueState = {
          ...this.dialogueState,
          npcLine: 'Сбор уже идёт — подтягивайся к своим!',
          chatBusy: false,
        };
        this.emitHud();
        return;
      }
      const rallyGang: GangId | null =
        this.playerGangId && this.playerGangId in GANG_NAMES
          ? (this.playerGangId as GangId)
          : npcGang;
      if (rallyGang) {
        this.closeDialogue();
        this.rallyGangOnRink(
          rallyGang,
          `«${GANG_NAMES[rallyGang]}»: общий сбор на ${GANG_RALLY_LABELS[rallyGang]}!`,
        );
        return;
      }
    } else if (result.action === 'follow_player') {
      if (sameGang) this.addTrust(2);
      this.shoutLine = `«${result.reply}»`;
      this.shoutTimer = 2.6;
    } else if (result.action === 'give_trust') {
      if (sameGang) this.addTrust(5);
    }

    if (result.action === 'scared') {
      npc.setExpression('scared');
    } else if (result.action === 'cocky') {
      npc.setExpression('cocky');
    } else if (result.action === 'give_money' && p.role === 'chushpan' && !p.gaveMoney && p.moneyKopecks > 0) {
      lastPayout = p.moneyKopecks;
      p.gaveMoney = true;
      p.moneyKopecks = 0;
      this.moneyKopecks += lastPayout;
      if (this.playerGangId) this.addTrust(5);
      this.saveProgress();
      npc.setExpression('scared');
      this.audio.playCoinPickup();
    } else if (result.action === 'jump' && p.role === 'chushpan' && !p.gaveMoney) {
      p.jumpedCheck = true;
      npc.setExpression('scared');
      this.dialogueState = {
        ...this.dialogueState,
        npcLine: result.reply,
        isJumping: true,
        jumpSoundHint: 'none',
        lastPayout: 0,
        chatBusy: false,
      };
      this.emitHud();
      npc.startJumpCheck((hasCoins) => {
        if (hasCoins) {
          this.audio.playCoinJingle();
          if (this.dialogueState) {
            this.dialogueState = { ...this.dialogueState, jumpSoundHint: 'jingle' };
            this.emitHud();
          }
        }
        window.setTimeout(() => {
          if (this.activeNpc !== npc || !this.dialogueState) return;
          if (npc.jumpsRemaining === 0) {
            const caught = p.hasJingled && !p.gaveMoney;
            npc.setExpression(caught ? 'caught' : 'scared');
            this.dialogueState = {
              npcId: p.id,
              npcLine: caught
                ? 'Ладно, ладно, есть мелочь... только не бей!'
                : 'Вот, видишь — пусто, ничего не звенит.',
              options: this.buildDialogueOptions(npc),
              isJumping: false,
              jumpSoundHint: caught ? 'jingle' : 'silent',
              lastPayout: 0,
              chatBusy: false,
            };
            this.emitHud();
          }
        }, 400);
      });
      return;
    } else if (result.action === 'accept_pass' || result.action === 'reject_go') {
      if (this.turfShakedown) {
        this.turfShakedownCooldown.set(this.turfShakedown.turfId, 34);
      }
      this.shoutLine = `«${result.reply}»`;
      this.shoutTimer = 2.6;
      this.closeDialogue();
      return;
    }

    this.dialogueState = {
      ...this.dialogueState,
      npcLine: result.reply,
      lastPayout,
      chatBusy: false,
      options: this.interrogation || this.turfShakedown
        ? this.dialogueState.options
        : this.buildDialogueOptions(npc),
    };
    this.emitHud();
  }

  public selectDialogueOption(key: string) {
    const npc = this.activeNpc;
    if (!npc || !this.dialogueState) return;
    if (this.dialogueState.isJumping) return;

    // Handle retreat option inside rival turf shakedown!
    if (key === '4' && this.turfShakedown) {
      const ts = this.turfShakedown;
      if (ts.step === 0 && this.playerGangId) {
        ts.step = 1;
        this.dialogueState = {
          npcId: npc.profile.id,
          npcLine: 'Стоять, я не договорил! Ты пришит или чушпан?',
          options: this.buildTurfShakedownOptions(1),
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }
      this.turfShakedownCooldown.set(ts.turfId, 30);
      this.clearSquadSurround(ts.turfId);
      this.closeDialogue();
      return;
    }

    if (key === '4') {
      if (npc.squadId) this.clearSquadSurround(npc.squadId);
      if (npc.seekingRecruit) {
        npc.seekingRecruit = false;
        npc.recruitCooldown = 90;
        npc.sayLine('Понял, старший... пойду я.', 2.6, false);
      }
      this.closeDialogue();
      return;
    }

    // Personal chushpan recruitment -> launch real Gemini AI interrogation!
    if (
      npc.profile.role === 'chushpan' &&
      !npc.profile.exiled &&
      this.isPlayerGangLeader() &&
      this.playerGangId &&
      this.playerGangName &&
      key === '6'
    ) {
      this.startNpcRecruitInterrogation(npc);
      return;
    }

    if (key === '5' && npc.profile.role === 'patsan') {
      if (this.turfShakedown) {
        this.turfShakedownCooldown.set(this.turfShakedown.turfId, 34);
        this.clearSquadSurround(this.turfShakedown.turfId);
      }
      if (npc.squadId) this.clearSquadSurround(npc.squadId);
      this.strelkaDraftNpc = npc;
      this.closeDialogue();
      this.unlockPointer();
      this.emitHud();
      return;
    }

    // Rival turf shakedown dialogue branch ("Ты откуда? Пришит?")
    if (this.turfShakedown) {
      const ts = this.turfShakedown;
      if (key === '3') {
        this.launchRivalTurfAttack(npc, ts.turfId, '«Ты чё дерзкий на чужом районе?! Гасим его!»');
        return;
      }
      if (ts.step === 0) {
        ts.step = 1;
        if (key === '1') ts.saidFromGang = true;
        this.dialogueState = {
          npcId: npc.profile.id,
          npcLine:
            key === '1' && this.playerGangName
              ? `С «${this.playerGangName}»?.. Слышь, а ты пришит вообще?`
              : 'Ясно. Так ты пришит или чушпан?',
          options: this.buildTurfShakedownOptions(1),
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }
      // Step 1: answer to "Пришит?"
      if (key === '1') {
        // Admitted being пришит -> instant rival attack!
        this.launchRivalTurfAttack(
          npc,
          ts.turfId,
          `«Чужой пришит на «${ts.turfName}»?! Накидывайся!»`,
        );
        return;
      }
      // Key 2: "Нет, не пришит, я сам по себе."
      if (this.playerGangId && (ts.saidFromGang || Math.random() < 0.58)) {
        // Caught lying about being пришит!
        this.launchRivalTurfAttack(
          npc,
          ts.turfId,
          '«Пиздишь, рожа знакомая! Пришит ты! Бей его!»',
        );
        return;
      }
      this.turfShakedownCooldown.set(ts.turfId, 38);
      this.clearSquadSurround(ts.turfId);
      this.turfShakedown = null;
      this.dialogueState = {
        npcId: npc.profile.id,
        npcLine: 'Свободен, чепуха. Больше на наш район не заходи.',
        options: [{ key: '4', label: '«Понял, ухожу.»' }],
        isJumping: false,
        jumpSoundHint: 'none',
        lastPayout: 0,
      };
      this.emitHud();
      return;
    }

    const p = npc.profile;

    // Strelka 1v1 negotiation choices
    if (this.activeStrelka && npc === this.activeStrelka.leader) {
      const rival = this.activeStrelka.rivalGang;
      this.activeStrelka.leader.exileHoldPos = null;
      this.activeStrelka = null;
      this.closeDialogue();
      if (key === '1') {
        this.enemyRaidCooldown.set(rival, 90);
        this.showShout(`Перемирие с «${GANG_NAMES[rival]}» — рейд отменён!`, 3.4);
      } else if (key === '2' && this.moneyKopecks >= 150) {
        this.moneyKopecks -= 150;
        this.enemyRaidCooldown.set(rival, 140);
        this.saveProgress();
        this.audio.playCoinPickup();
        this.showShout(`Откупился за 1 р. 50 к. от «${GANG_NAMES[rival]}»`, 3.2);
      } else if (key === '3') {
        npc.provokeFirstPunch();
        if (this.playerGangId) {
          const gId = this.playerGangId as GangId;
          this.launchGangRaid(gId, rival, {
            rallyOnRink: false,
            aggroPlayer: false,
            minCount: 28,
            announcement: `После стрелки «${GANG_NAMES[gId]}» идут стенкой на «${GANG_NAMES[rival]}»!`,
          });
        }
        this.showShout('БАЗАР ЗАКОНЧЕН — СТЕНКА НА СТЕНКУ!', 3.2);
      }
      this.emitHud();
      return;
    }

    // Own gangmate accusation -> push trust to 0% -> trigger «Отшивание»!
    const isOwnMate =
      !npc.isLeader &&
      p.role === 'patsan' &&
      this.playerGangId &&
      getNpcGangId(npc) === this.playerGangId;
    if (isOwnMate && key === '1') {
      if (p.trust <= 0) {
        this.closeDialogue();
        this.startExileRitual(p.id);
        return;
      }
      p.trust = Math.max(0, p.trust - 20);
      npc.setExpression('scared');
      this.dialogueState = {
        npcId: p.id,
        npcLine:
          p.trust <= 0
            ? 'ВСЁ, доверие 0%! Пощади, не отшивайте!'
            : `Да не крышу я... (доверие упало до ${p.trust}%)`,
        options: [
          {
            key: '1',
            label: p.trust <= 0 ? '«Созвать круг и ОТШИТЬ крысу!»' : '«Прижать ещё (−20 доверия)»',
          },
          { key: '4', label: '«Ладно, посмотрим.»' },
        ],
        isJumping: false,
        jumpSoundHint: 'none',
        lastPayout: 0,
      };
      this.emitHud();
      return;
    }

    // Own gang leader menu (obshchak donation, rank check & exile order)
    if (npc.isLeader && npc.squadId && this.playerGangId === npc.squadId) {
      if (key === '3') {
        const suspect = this.npcs.find(
          (n) => !n.profile.knockedOut && !n.isLeader && getNpcGangId(n) === npc.squadId && n.profile.trust <= 0,
        );
        if (suspect) {
          this.closeDialogue();
          this.startExileRitual(suspect.profile.id);
          return;
        }
      }
      if (key === '1' && this.moneyKopecks >= 100) {
        this.moneyKopecks -= 100;
        this.addTrust(10);
        this.saveProgress();
        this.audio.playCoinPickup();
        const r = getGangRank(this.playerTrust);
        this.dialogueState = {
          npcId: p.id,
          npcLine: `Молодец, ${r.current.label}. Уважение в «${this.playerGangName}» растёт (${this.playerTrust}%).`,
          options: [
            {
              key: '1',
              label: '«Скинуть 1 р. в общак (+10 доверия)»',
              disabled: this.moneyKopecks < 100,
            },
            { key: '2', label: '«Сколько до следующего статуса?»' },
            { key: '4', label: '«Пойду, старший.»' },
          ],
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }
      if (key === '2') {
        const r = getGangRank(this.playerTrust);
        this.dialogueState = {
          npcId: p.id,
          npcLine: r.next
            ? `Сейчас ты ${r.current.label}. До «${r.next.label}» нужно ${r.next.minTrust - this.playerTrust}% доверия.`
            : 'Ты уже Авторитет. Все на районе тебя знают.',
          options: [
            {
              key: '1',
              label: '«Скинуть 1 р. в общак (+10 доверия)»',
              disabled: this.moneyKopecks < 100,
            },
            { key: '2', label: '«Сколько до следующего статуса?»' },
            { key: '4', label: '«Пойду, старший.»' },
          ],
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }
      return;
    }

    // Gang initiation interrogation branch!
    if (this.interrogation && npc.isLeader) {
      const ig = this.interrogation;
      if (ig.step === 0 && key === '3') {
        // Provoked the leader right during interrogation -> squad jumps in!
        this.clearSquadSurround(ig.gangId);
        this.shoutLine = '«Ты совсем берега попутал, чушпан?!»';
        this.shoutTimer = 2.8;
        this.interrogation = null;
        this.closeDialogue();
        for (const mate of this.npcs) {
          if (mate.squadId === ig.gangId && !mate.profile.knockedOut) {
            mate.provokeFirstPunch();
          }
        }
        this.callGangBackup(npc);
        this.fistsEquipped = true;
        this.audio.playPunchSwing(true);
        this.emitHud();
        return;
      }

      if (key === '1') ig.score += 1;
      ig.step += 1;

      if (ig.step === 1) {
        this.dialogueState = {
          npcId: p.id,
          npcLine: 'Ладно. Слово пацана даёшь? За своих встанешь или побежишь?',
          options: this.buildInterrogationOptions(1),
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }

      if (ig.step === 2) {
        this.dialogueState = {
          npcId: p.id,
          npcLine: 'Последний вопрос. Нашёл чушпана с мелочью — себе оставишь или в общак?',
          options: this.buildInterrogationOptions(2),
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();
        return;
      }

      // Interrogation finished!
      this.clearSquadSurround(ig.gangId);
      if (ig.score >= 2) {
        this.playerGangId = ig.gangId;
        this.playerGangName = ig.gangName;
        this.playerStatus = 'Пацан';
        this.playerTrust = ig.score === 3 ? 10 : 0;
        this.saveProgress();
        this.shoutLine = `Пришит к «${ig.gangName}» — твой ранг: Скорлупа!`;
        this.shoutTimer = 3.5;
        this.audio.playCoinPickup();
        this.interrogation = null;
        this.dialogueState = {
          npcId: p.id,
          npcLine: `Нормально ответил. Теперь ты пацан в «${ig.gangName}». Начнёшь со Скорлупы — не подведи.`,
          options: [{ key: '4', label: '«Слово пацана, старший.»' }],
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
      } else {
        this.squadRejectCooldown.set(ig.gangId, 24);
        this.interrogation = null;
        this.dialogueState = {
          npcId: p.id,
          npcLine: 'Слабовато базаришь. Иди гуляй, пока целый.',
          options: [{ key: '4', label: '«Ладно, ухожу.»' }],
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
      }
      this.emitHud();
      return;
    }

    // Special caught-lying payout branch on key 1!
    if (key === '1' && p.hasJingled && !p.gaveMoney) {
      const amt = p.moneyKopecks;
      p.gaveMoney = true;
      p.moneyKopecks = 0;
      this.moneyKopecks += amt;
      if (this.playerGangId) this.addTrust(5);
      this.saveProgress();
      npc.setExpression('scared');
      this.audio.playCoinPickup();
      this.dialogueState = {
        npcId: p.id,
        npcLine: `Прости, на, возьми всё (${formatMoney(amt)})... только не бей!`,
        options: this.buildDialogueOptions(npc),
        isJumping: false,
        jumpSoundHint: 'jingle',
        lastPayout: amt,
      };
      this.emitHud();
      return;
    }

    // 1: "Ты откуда?"
    if (key === '1' && !p.askedWhere) {
      p.askedWhere = true;
      this.dialogueState = {
        npcId: p.id,
        npcLine:
          p.role === 'patsan'
            ? `С ${p.districtLabel.replace(/^с\s+|^со\s+/i, '')}. А чё спрашиваешь?`
            : `Я ${p.districtLabel}... просто иду домой.`,
        options: this.buildDialogueOptions(npc),
        isJumping: false,
        jumpSoundHint: 'none',
        lastPayout: 0,
      };
      this.emitHud();
      return;
    }

    // 2: "Пришит?"
    if (key === '2' && p.askedWhere && !p.askedPrishit) {
      p.askedPrishit = true;
      if (p.role === 'patsan') {
        npc.setExpression('cocky');
        this.dialogueState = {
          npcId: p.id,
          npcLine: `Да, пришит. ${p.districtLabel.charAt(0).toUpperCase() + p.districtLabel.slice(1)}. Вопросы?`,
          options: this.buildDialogueOptions(npc),
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
      } else {
        // Чушпан gets visibly scared!
        npc.setExpression('scared');
        this.dialogueState = {
          npcId: p.id,
          npcLine: 'Н-нет... я не пришит, я сам по себе.',
          options: this.buildDialogueOptions(npc),
          isJumping: false,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
      }
      this.emitHud();
      return;
    }

    // 3: "Чё уставился?" (кривой базар) OR "Деньги есть?" OR "Попрыгай!"
    if (key === '3') {
      // Rude "кривой базар" before asking "Пришит?"!
      const isSameGang = Boolean(this.playerGangId && getNpcGangId(npc) === this.playerGangId);
      if (!p.askedPrishit) {
        if (p.role === 'patsan' && !isSameGang) {
          this.shoutLine = '«Ты как базаришь, чушпан?!»';
          this.shoutTimer = 2.6;
          this.closeDialogue();
          npc.provokeFirstPunch();
          this.callGangBackup(npc);
          this.fistsEquipped = true;
          this.audio.playBattleCry(0.95);
          this.audio.playPunchSwing(true);
          this.emitHud();
        } else if (p.role === 'patsan' && isSameGang) {
          npc.setExpression('cocky');
          this.dialogueState = {
            npcId: p.id,
            npcLine: 'Ты чё, мы же свои. Следи за языком.',
            options: this.buildDialogueOptions(npc),
            isJumping: false,
            jumpSoundHint: 'none',
            lastPayout: 0,
          };
          this.emitHud();
        } else {
          npc.setExpression('scared');
          this.dialogueState = {
            npcId: p.id,
            npcLine: 'П-прости... я просто мимо шёл, не хотел...',
            options: this.buildDialogueOptions(npc),
            isJumping: false,
            jumpSoundHint: 'none',
            lastPayout: 0,
          };
          this.emitHud();
        }
        return;
      }

      if (!p.askedMoney) {
        p.askedMoney = true;
        if (p.role === 'patsan' && isSameGang) {
          npc.setExpression('cocky');
          this.dialogueState = {
            npcId: p.id,
            npcLine: 'Братан, у своих не стреляй — иди чушпанов тряси.',
            options: this.buildDialogueOptions(npc),
            isJumping: false,
            jumpSoundHint: 'none',
            lastPayout: 0,
          };
          this.emitHud();
          return;
        }
        if (p.role === 'patsan') {
          // Asking a rival patsan for money is кривой базар -> he swings FIRST right away!
          this.shoutLine = '«Ты попутал?! Свои ищи!»';
          this.shoutTimer = 2.6;
          this.closeDialogue();
          npc.provokeFirstPunch();
          this.callGangBackup(npc);
          this.fistsEquipped = true;
          this.audio.playBattleCry(0.95);
          this.audio.playPunchSwing(true);
          this.emitHud();
          return;
        } else if (p.behavior === 'give_honestly' && p.moneyKopecks > 0) {
          const amt = p.moneyKopecks;
          p.gaveMoney = true;
          p.moneyKopecks = 0;
          this.moneyKopecks += amt;
          if (this.playerGangId) this.addTrust(5);
          this.saveProgress();
          npc.setExpression('scared');
          this.audio.playCoinPickup();
          this.dialogueState = {
            npcId: p.id,
            npcLine: `Вот, держи ${formatMoney(amt)}, только не трогай!`,
            options: this.buildDialogueOptions(npc),
            isJumping: false,
            jumpSoundHint: 'none',
            lastPayout: amt,
          };
        } else {
          // Either really empty OR lies that he has no money!
          npc.setExpression('scared');
          this.dialogueState = {
            npcId: p.id,
            npcLine:
              p.behavior === 'lie_no_money'
                ? 'Нету, честно... вообще пусто!'
                : 'Клянусь, ни копейки нету!',
            options: this.buildDialogueOptions(npc),
            isJumping: false,
            jumpSoundHint: 'none',
            lastPayout: 0,
          };
        }
        this.emitHud();
        return;
      }

      // Second press on 3: "Попрыгай!"
      if (p.role === 'chushpan' && !p.gaveMoney && !p.jumpedCheck) {
        p.jumpedCheck = true;
        this.dialogueState = {
          npcId: p.id,
          npcLine: 'Ладно, ладно, прыгаю...',
          options: [{ key: '4', label: '«Подожди...»', disabled: true }],
          isJumping: true,
          jumpSoundHint: 'none',
          lastPayout: 0,
        };
        this.emitHud();

        npc.startJumpCheck((hasCoins) => {
          if (hasCoins) {
            this.audio.playCoinJingle();
            npc.setExpression('caught');
          } else {
            this.audio.playFootstep('snow', false);
          }
          // When all 3 hops complete, show final result!
          if (npc.jumpsRemaining === 0 && this.activeNpc === npc) {
            const caught = p.hasJingled && !p.gaveMoney;
            this.dialogueState = {
              npcId: p.id,
              npcLine: caught
                ? 'Ой... э-это ключи... ну ладно, чуть-чуть есть.'
                : 'Видишь, тихо всё! Правда нету ничего!',
              options: this.buildDialogueOptions(npc),
              isJumping: false,
              jumpSoundHint: caught ? 'jingle' : 'silent',
              lastPayout: 0,
            };
            this.emitHud();
          }
        });
      }
    }
  }

  private resolveCollisions(nx: number, nz: number, radius: number): { x: number; z: number } {
    let x = THREE.MathUtils.clamp(nx, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
    let z = THREE.MathUtils.clamp(nz, -WORLD_HALF_SIZE - 40, WORLD_HALF_SIZE);

    const feetY = this.playerPos.y;
    const headY = feetY + (this.crouching ? 1.15 : 1.72);

    for (const box of this.world.colliders) {
      if (headY <= box.minY || feetY >= box.maxY) continue;
      const closestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          x += (dx / dist) * overlap;
          z += (dz / dist) * overlap;
        } else {
          // Push out along shallowest axis
          const penL = Math.abs(x - box.minX);
          const penR = Math.abs(box.maxX - x);
          const penT = Math.abs(z - box.minZ);
          const penB = Math.abs(box.maxZ - z);
          const m = Math.min(penL, penR, penT, penB);
          if (m === penL) x = box.minX - radius;
          else if (m === penR) x = box.maxX + radius;
          else if (m === penT) z = box.minZ - radius;
          else z = box.maxZ + radius;
        }
      }
    }
    return { x, z };
  }

  private emitHud() {
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const nearbyNpc = this.activeNpc ? null : this.findNearestNpc();
    const rankInfo = this.playerGangId ? getGangRank(this.playerTrust) : null;
    const ownedWeapons: WeaponId[] = ['fists'];
    if (this.hasRebar) ownedWeapons.push('rebar');
    if (this.hasBoard) ownedWeapons.push('board');
    if (this.bottleCount > 0) ownedWeapons.push('bottle');
    ownedWeapons.push('snowball');

    // Compact live minimap radar dots (allies green, enemies red, leaders yellow, police blue, shops amber)
    const radarDots: RadarDot[] = [];
    for (const sh of WORLD_SHOPS) {
      radarDots.push({ x: sh.x, z: sh.z, kind: 'shop' });
    }
    for (const pk of this.worldPickups) {
      if (!pk.taken) radarDots.push({ x: pk.x, z: pk.z, kind: 'pickup' });
    }
    if (this.policeActive) {
      radarDots.push({ x: this.policePos.x, z: this.policePos.z, kind: 'police' });
    }
    if (this.ambulanceState !== 'idle') {
      radarDots.push({ x: this.ambulancePos.x, z: this.ambulancePos.z, kind: 'ambulance' });
    }
    if (this.activeDuel) {
      radarDots.push({ x: this.activeDuel.x, z: this.activeDuel.z, kind: 'duel' });
    }
    if (this.mpClient.connected) {
      for (const r of this.remotePlayers.getAll()) {
        if (!r.state.knockedOut) {
          radarDots.push({ x: r.root.position.x, z: r.root.position.z, kind: 'player' });
        }
      }
    }
    let npcDotCount = 0;
    for (const n of this.npcs) {
      if (n.profile.knockedOut || n.profile.hospitalized || npcDotCount >= 48) continue;
      const dist = Math.hypot(n.root.position.x - this.playerPos.x, n.root.position.z - this.playerPos.z);
      if (dist > 145 && !n.isLeader) continue;
      const gId = getNpcGangId(n);
      let kind: RadarDot['kind'] = 'neutral';
      if (this.activeDuel && n === this.activeDuel.npc) kind = 'duel';
      else if (this.activeExile && n === this.activeExile.target) kind = 'exile';
      else if (n.isLeader) kind = 'leader';
      else if (gId && this.playerGangId && gId === this.playerGangId) kind = 'ally';
      else if (gId && this.playerGangId && gId !== this.playerGangId) kind = 'enemy';
      else if (n.aiState === 'fight') kind = 'enemy';
      else if (dist > 55) continue;
      radarDots.push({ x: n.root.position.x, z: n.root.position.z, kind });
      npcDotCount += 1;
    }

    const zeroTrustCandidates = this.playerGangId
      ? this.npcs
          .filter(
            (n) =>
              !n.profile.knockedOut &&
              !n.profile.hospitalized &&
              !n.isLeader &&
              !n.profile.exiled &&
              getNpcGangId(n) === this.playerGangId &&
              n.profile.trust <= 0,
          )
          .map((n) => ({
            id: n.profile.id,
            nickname: n.profile.nickname ?? 'Пацан',
            trust: n.profile.trust,
          }))
      : [];

    const exileHud: ExileHudState | null = this.activeExile
      ? {
          targetName: this.activeExile.target.profile.nickname ?? 'Пацан',
          gangName: this.activeExile.gangName,
          hitCount: this.activeExile.hitSet.size,
          totalRequired: this.activeExile.participants.length + (this.activeExile.playerNeedsHit ? 1 : 0),
          playerNeedsHit: this.activeExile.playerNeedsHit,
          playerDidHit: this.activeExile.playerDidHit,
        }
      : null;

    const strelkaHud: StrelkaHudState | null = this.activeStrelka
      ? {
          rivalGangName: GANG_NAMES[this.activeStrelka.rivalGang],
          leaderName: this.activeStrelka.leader.profile.nickname ?? 'Старший',
          x: this.activeStrelka.x,
          z: this.activeStrelka.z,
          active: true,
        }
      : null;

    const personalDuelHud: PersonalDuelHudState | null = this.activeDuel
      ? {
          opponentName: this.activeDuel.npc.profile.nickname ?? 'Пацан',
          spotLabel: this.activeDuel.spotLabel,
          targetTimeStr: this.formatClockTime(this.activeDuel.targetTotalMinutes),
          minutesLeft: Math.max(0, Math.ceil(this.activeDuel.targetTotalMinutes - this.totalGameMinutes)),
          x: this.activeDuel.x,
          z: this.activeDuel.z,
          phase: this.activeDuel.phase,
        }
      : null;

    this.onHudUpdate({
      x: this.playerPos.x,
      z: this.playerPos.z,
      yaw: this.yaw,
      pitch: this.pitch,
      speed: hSpeed,
      district: getDistrictAt(this.playerPos.x, this.playerPos.z),
      surface: getSurfaceAt(this.playerPos.x, this.playerPos.z),
      pointerLocked: this.pointerLocked,
      crouching: this.crouching,
      status: this.playerStatus,
      gangId: this.playerGangId,
      gangName: this.playerGangName,
      rankLabel: rankInfo?.current.label ?? null,
      trust: this.playerTrust,
      rankMinTrust: rankInfo?.current.minTrust ?? 0,
      nextRankTrust: rankInfo?.next?.minTrust ?? null,
      moneyKopecks: this.moneyKopecks,
      hp: Math.round(this.playerHp),
      maxHp: this.playerMaxHp,
      hitFlash: this.hitFlash,
      knockedOut: this.playerKnockedOut,
      inHospital: this.inHospital,
      hospitalLoss: this.hospitalLoss,
      fistsEquipped: this.fistsEquipped,
      activeWeapon: this.activeWeapon,
      ownedWeapons,
      bottleCount: this.bottleCount,
      seedsCount: this.seedsCount,
      bandageCount: this.bandageCount,
      cigarettesCount: this.cigarettesCount,
      beerCount: this.beerCount,
      ownedOutfits: this.ownedOutfits,
      equippedOutfit: this.equippedOutfit,
      hasCassette: this.hasCassette,
      hasUshanka: this.hasUshanka,
      blocking: this.blocking,
      nearbyNpcId: nearbyNpc?.profile.id ?? null,
      nearbyNpcNickname: nearbyNpc?.profile.nickname ?? null,
      nearbyNpcTrust: nearbyNpc && nearbyNpc.profile.role === 'patsan' ? nearbyNpc.profile.trust : null,
      nearbyIsLeader: Boolean(nearbyNpc?.isLeader),
      nearbyLeaderGang: nearbyNpc?.isLeader ? nearbyNpc.profile.gangName : null,
      nearbyPrompt: this.activeNpc ? null : this.getNearbyInteractPrompt(),
      activeNpcNickname: this.activeNpc?.profile.nickname ?? null,
      dialogue: this.dialogueState,
      shoutLine: this.shoutTimer > 0 ? this.shoutLine : null,
      nearbyPlaque: nearbyNpc ? null : getNearestPlaque(this.playerPos.x, this.playerPos.z),
      weather: this.weather,
      autoCycle: this.autoCycle,
      timeOfDay: this.currentTimeOfDay,
      heat: Math.round(this.heat),
      policeActive: this.policeActive,
      boomboxPlaying: this.boomboxPlaying,
      openShop: this.openShop,
      arcadeOpen: this.arcadeOpen,
      raidActive: this.isRaidActive(),
      exileHud,
      strelkaHud,
      gangFollowActive: this.gangFollowActive,
      gameMinutes: Math.floor(this.totalGameMinutes) % 1440,
      gameTimeStr: this.formatClockTime(this.totalGameMinutes),
      watchCheckActive: this.watchCheckTimer > 0,
      strelkaDraftNpc: this.strelkaDraftNpc
        ? {
            id: this.strelkaDraftNpc.profile.id,
            nickname: this.strelkaDraftNpc.profile.nickname ?? 'Пацан',
            gangName: this.strelkaDraftNpc.profile.gangName,
          }
        : null,
      personalDuelHud,
      radarDots,
      zeroTrustCandidates,
      menuOpen: this.menuOpen,
      playerNickname: this.playerNickname,
      multiplayerConnected: this.mpClient.connected,
      multiplayerSelfId: this.mpClient.selfId,
      multiplayerServer: this.mpClient.serverInfo,
      multiplayerPlayers: this.mpPlayers,
      multiplayerChat: this.mpChat,
      pvpKills: this.pvpKills,
      pvpDeaths: this.pvpDeaths,
      multiplayerError: this.mpError,
      incomingGangJoinReq: this.incomingGangJoinReq,
      nearbyRemoteLeader: (() => {
        if (this.activeNpc || nearbyNpc) return null;
        const rl = this.findNearestRemoteLeader();
        return rl && rl.state.gangName
          ? {
              id: rl.state.id,
              name: rl.state.name,
              gangName: rl.state.gangName,
              rankLabel: rl.state.rankLabel,
            }
          : null;
      })(),
      interrogationSession: this.interrogationSession,
    });
  }

  private tick = () => {
    if (this.disposed) return;

    const dt = Math.min(0.05, Math.max(0.001, this.clock.getDelta()));
    this.elapsed += dt;

    if (this.menuOpen) {
      this.playerBody.setVisible(false);
      const angle = this.elapsed * 0.14;
      this.camera.position.set(
        Math.sin(angle) * 28,
        7.2 + Math.sin(angle * 0.7) * 1.1,
        4 + Math.cos(angle) * 28,
      );
      this.camera.lookAt(0, 1.8, 0);
      const blizzFactor = this.weather === 'clear' ? 0.12 : this.weather === 'snow' ? 0.5 : 1.0;
      this.world.updateDynamic(this.elapsed, dt, this.camera.position.x, this.camera.position.z, blizzFactor);
      for (const npc of this.npcs) {
        npc.update(
          dt,
          9999,
          9999,
          () => {},
          () => {},
          () => {},
        );
      }
      if (this.mpClient.connected) {
        this.remotePlayers.update(dt, this.camera.position.x, this.camera.position.z);
      }
      this.renderer.render(this.scene, this.camera);
      if (this.elapsed - this.lastHudTime > 0.25) {
        this.lastHudTime = this.elapsed;
        this.emitHud();
      }
      this.scheduleNext();
      return;
    }

    this.playerBody.setVisible(true);
    this.totalGameMinutes += dt * 1.333; // 1 game min every 0.75s (~45s per in-game hour)
    if (this.watchCheckTimer > 0) {
      this.watchCheckTimer = Math.max(0, this.watchCheckTimer - dt);
    }

    // Decay damage flash, shout line & slowly recover HP after staying out of combat
    this.timeSinceHit += dt;
    if (this.shoutTimer > 0) {
      this.shoutTimer = Math.max(0, this.shoutTimer - dt);
      if (this.shoutTimer === 0) this.shoutLine = null;
    }
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 2.6);
    }
    if (this.drunkTimer > 0) {
      this.drunkTimer = Math.max(0, this.drunkTimer - dt);
      this.camera.rotation.z += Math.sin(this.elapsed * 4) * 0.008 * (this.drunkTimer / 30);
    }
    if (this.smokeTimer > 0) {
      this.smokeTimer = Math.max(0, this.smokeTimer - dt);
    }
    if (this.smokingHoldTimer > 0) {
      this.smokingHoldTimer = Math.max(0, this.smokingHoldTimer - dt);
    }
    if (this.drinkingHoldTimer > 0) {
      this.drinkingHoldTimer = Math.max(0, this.drinkingHoldTimer - dt);
    }
    if (!this.playerKnockedOut && this.timeSinceHit > 6.5 && this.playerHp < this.playerMaxHp) {
      const prevHp = this.playerHp;
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + dt * 5.5);
      if (this.wasLowHp && prevHp < 68 && this.playerHp >= 68) {
        this.wasLowHp = false;
        this.audio.playHeavySigh();
      }
    }

    // Tick squad rejection, rival turf shakedown, enemy raid cooldowns & extra raider cleanup
    for (const [sqId, cd] of this.squadRejectCooldown.entries()) {
      if (cd > 0) this.squadRejectCooldown.set(sqId, Math.max(0, cd - dt));
    }
    for (const [tId, cd] of this.turfShakedownCooldown.entries()) {
      if (cd > 0) this.turfShakedownCooldown.set(tId, Math.max(0, cd - dt));
    }
    for (const [gId, cd] of this.enemyRaidCooldown.entries()) {
      if (cd > 0) this.enemyRaidCooldown.set(gId, Math.max(0, cd - dt));
    }
    if (this.raidActiveTimer > 0) {
      this.raidActiveTimer = Math.max(0, this.raidActiveTimer - dt);
      this.updateActiveRaidBriefing(dt);
      if (this.raidActiveTimer === 0) {
        this.activeRaid = null;
        this.removeExtraRaiders();
      }
    }

    // Gang follow targets updated right after player movement below so slots stay exact

    // Automatic rival turf shakedown when entering ANY rival gang's district while already пришит!
    if (
      !this.activeNpc &&
      !this.playerKnockedOut &&
      !this.inHospital &&
      !this.activeDuel &&
      this.playerGangId !== null
    ) {
      const curDistrict = getDistrictAt(this.playerPos.x, this.playerPos.z).id;
      const rivalGangId = DISTRICT_TO_GANG[curDistrict];
      const isRivalDistrict = Boolean(rivalGangId && rivalGangId !== this.playerGangId);
      if (isRivalDistrict && (this.turfShakedownCooldown.get(rivalGangId) ?? 0) <= 0) {
        let confronter: NpcEntity | null = null;
        let bestD = 5.4;
        for (const n of this.npcs) {
          if (n.profile.knockedOut || n.profile.role !== 'patsan') continue;
          if (n.aiState === 'fight' || n.aiState === 'fightNpc' || n.exileHoldPos) continue;
          if (resolveGangIdFromIds(n.squadId, n.profile.districtId) !== rivalGangId) continue;
          const d = Math.hypot(
            n.root.position.x - this.playerPos.x,
            n.root.position.z - this.playerPos.z,
          );
          const triggerDist = n.isLeader ? 5.4 : 4.4;
          if (d < triggerDist && d < bestD) {
            bestD = d;
            confronter = n;
          }
        }
        if (confronter) {
          this.triggerRivalShakedown(confronter, rivalGangId, GANG_NAMES[rivalGangId]);
        }
      }
    }

    if (!this.activeNpc && !this.playerKnockedOut && !this.inHospital && !this.fistsEquipped) {
      for (const leader of this.npcs) {
        if (!leader.isLeader || !leader.squadId || leader.profile.knockedOut) continue;
        if (leader.aiState === 'fight' || leader.aiState === 'fightNpc') continue;
        if (this.playerGangId === leader.squadId) {
          if (leader.surroundTarget) this.clearSquadSurround(leader.squadId);
          continue;
        }
        // Skip join-encirclement if player already belongs to a rival gang (handled by turf shakedown!)
        if (this.playerGangId !== null) continue;
        const cd = this.squadRejectCooldown.get(leader.squadId) ?? 0;
        const dLead = Math.hypot(
          leader.root.position.x - this.playerPos.x,
          leader.root.position.z - this.playerPos.z,
        );
        if (cd <= 0 && dLead < 5.0) {
          for (const mate of this.npcs) {
            if (mate.squadId === leader.squadId && !mate.profile.knockedOut && mate.aiState !== 'fight' && mate.aiState !== 'fightNpc') {
              if (!mate.surroundTarget) {
                mate.setExpression('cocky');
              }
              mate.surroundTarget = { x: this.playerPos.x, z: this.playerPos.z };
            }
          }
        } else if (leader.surroundTarget && dLead > 8.2) {
          this.clearSquadSurround(leader.squadId);
        }
      }
    }

    // Gather movement input (frozen while talking to an NPC, interrogating, blacked out, or in hospital)
    let inForward = 0;
    let inRight = 0;
    if (!this.activeNpc && !this.interrogationSession && !this.playerKnockedOut && !this.inHospital) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inRight -= 1;
      inForward = THREE.MathUtils.clamp(inForward + this.touchMoveForward, -1, 1);
      inRight = THREE.MathUtils.clamp(inRight + this.touchMoveRight, -1, 1);
    }

    // Smoothly turn camera toward the NPC's face while talking/interrogating so expressions are crystal clear
    const lookNpc = this.activeNpc ?? this.interrogationNpc;
    if (lookNpc) {
      const dx = lookNpc.root.position.x - this.playerPos.x;
      const dz = lookNpc.root.position.z - this.playerPos.z;
      const targetYaw = Math.atan2(-dx, -dz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 7);
      this.pitch = THREE.MathUtils.damp(this.pitch, -0.02 + lookNpc.lastJumpArc * 0.25, 7, dt);
    }

    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) && !this.crouching;
    const maxSpeed = this.crouching ? 2.6 : sprinting ? 8.2 : 4.8;
    const surface = getSurfaceAt(this.playerPos.x, this.playerPos.z);
    const onIce = surface === 'ice';

    // Camera-aligned forward/right horizontal vectors (supports partial analog joystick magnitude!)
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    let desiredX = -sinY * inForward + cosY * inRight;
    let desiredZ = -cosY * inForward - sinY * inRight;
    const len = Math.hypot(desiredX, desiredZ);
    if (len > 0.001) {
      const mag = Math.min(1, len);
      desiredX = (desiredX / len) * maxSpeed * mag;
      desiredZ = (desiredZ / len) * maxSpeed * mag;
    }

    // Slick low-friction gliding on the Каток Универсам & frozen Kazanka river!
    const accel = onIce ? 2.3 : this.grounded ? 11.5 : 3.4;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, desiredX, accel, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, desiredZ, accel, dt);

    // Jump
    if (!this.playerKnockedOut && this.keys.has('Space') && this.grounded) {
      this.velocity.y = 6.2;
      this.grounded = false;
      this.crouching = false;
    }
    this.velocity.y -= 17.5 * dt;

    // Horizontal step + wall-sliding collision
    const resolved = this.resolveCollisions(
      this.playerPos.x + this.velocity.x * dt,
      this.playerPos.z + this.velocity.z * dt,
      0.42,
    );
    this.playerPos.x = resolved.x;
    this.playerPos.z = resolved.z;

    // Vertical ground clamp
    this.playerPos.y += this.velocity.y * dt;
    const floorY = groundHeightAt(this.playerPos.x, this.playerPos.z);
    if (this.playerPos.y <= floorY) {
      this.playerPos.y = floorY;
      this.velocity.y = 0;
      this.grounded = true;
    }

    // Eye height & subtle head bob while walking/sprinting
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const targetEye = this.crouching ? 1.18 : 1.68;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 10, dt);

    let bobY = 0;
    if (this.grounded && hSpeed > 0.45 && !onIce) {
      const rate = sprinting ? 10.6 : this.crouching ? 5.6 : 7.8;
      this.headBobPhase += dt * rate;
      bobY = Math.sin(this.headBobPhase * 2) * (sprinting ? 0.048 : 0.026) * Math.min(1, hSpeed / 4.5);

      // Footstep audio triggers synced to walk cycle
      this.stepAccum += dt * (sprinting ? 2.65 : this.crouching ? 1.15 : 1.9);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.audio.playFootstep(surface, sprinting);
      }
    } else if (this.grounded && onIce && hSpeed > 1.2) {
      this.stepAccum += dt * 1.15;
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.audio.playFootstep('ice', sprinting);
      }
    }

    this.audio.setWindIntensity(surface === 'tunnel' ? 1 : 0, sprinting ? 1 : 0);

    // Subtle FOV kick while sprinting
    const targetFov = sprinting && hSpeed > 5.0 ? this.baseFov + 5 : this.baseFov;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Advance active attack animation & trigger hit at peak frame!
    if (this.attackKind !== 'none') {
      this.attackTimer += dt / this.attackDuration;
      const hitPoint = this.attackKind === 'heavy' ? 0.52 : this.attackKind === 'stomp' ? 0.55 : 0.42;
      if (!this.attackHitDone && this.attackTimer >= hitPoint) {
        this.attackHitDone = true;
        this.performAttackHit(this.attackKind);
      }
      if (this.attackTimer >= 1) {
        this.attackKind = 'none';
        this.attackTimer = 0;
      }
    }

    // Smooth camera recoil shake on punch/kick/knockout impact
    let shakeX = 0;
    let shakeY = 0;
    if (this.camShake > 0.001) {
      shakeX = (Math.random() - 0.5) * this.camShake;
      shakeY = (Math.random() - 0.5) * this.camShake;
      this.camShake = Math.max(0, this.camShake - dt * 0.42);
    }

    // Update camera transform
    this.camera.position.set(
      this.playerPos.x + shakeX,
      this.playerPos.y + this.eyeHeight + bobY + shakeY,
      this.playerPos.z,
    );
    this._euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);

    // Sync visible articulated first-person body right beneath player's neck
    this.playerBody.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    this.playerBody.root.rotation.y = this.yaw;
    this.playerBody.update(dt, {
      speed: hSpeed,
      maxSpeed,
      sprinting,
      crouching: this.crouching,
      grounded: this.grounded,
      onIce,
      pitch: this.pitch,
      moveForward: inForward,
      moveRight: inRight,
      fistsEquipped: this.fistsEquipped,
      activeWeapon: this.activeWeapon,
      blocking: this.blocking,
      attackKind: this.attackKind,
      attackTimer: this.attackTimer,
      checkingWatch: this.watchCheckTimer > 0,
      smokingActive: this.smokingHoldTimer > 0,
      drinkingActive: this.drinkingHoldTimer > 0,
    });

    // Follow player with directional shadow frustum so shadows remain sharp across all 520m
    if (!this.isSoftwareGl) {
      const off = (this.sunLight.userData.offset as [number, number, number]) ?? [80, 95, 55];
      this.sunLight.position.set(
        this.playerPos.x + off[0],
        this.playerPos.y + off[1],
        this.playerPos.z + off[2],
      );
      this.sunLight.target.position.copy(this.playerPos);
      this.sunLight.target.updateMatrixWorld();
    }

    // Update gang follow formation after player position update (zero-lag following)
    this.updateGangFollowTargets(dt);

    // Update dynamic weather, auto day/night cycle, breath puffs, police, puck, pickups, snowballs & exile ritual
    this.updateDynamicWorldSystems(dt);

    // Update snowfall, bonfire flicker & walking/reacting NPCs
    const blizzFactor = this.weather === 'clear' ? 0.12 : this.weather === 'snow' ? 0.5 : 1.0;
    this.world.updateDynamic(this.elapsed, dt, this.playerPos.x, this.playerPos.z, blizzFactor);
    for (const npc of this.npcs) {
      npc.update(
        dt,
        this.playerPos.x,
        this.playerPos.z,
        (dmg, kind, fx, fz, attacker) => {
          this.handlePlayerHit(dmg, kind, fx, fz, attacker);
        },
        (kind, knockedOutNow, bleeding, victim, attacker) => {
          this.audio.playPunchHit(kind);
          if (kind === 'heavy' || kind === 'stomp' || knockedOutNow) {
            this.audio.playPainGrunt();
          }
          if (bleeding || kind === 'heavy' || kind === 'stomp' || knockedOutNow) {
            this.audio.playBloodSplatter(knockedOutNow || kind === 'stomp' ? 1.1 : 0.72);
          }
          if (knockedOutNow && victim) {
            this.handleNpcKnockout(victim);
            if (attacker && victim.profile.role === 'patsan') {
              const victimGang = getNpcGangId(victim);
              const attackerGang = getNpcGangId(attacker);
              if (
                victimGang &&
                victimGang !== this.playerGangId &&
                attackerGang &&
                attackerGang === this.playerGangId
              ) {
                this.maybeTriggerRetaliatoryRaid(victimGang, true);
              }
            }
          }
        },
        () => {
          this.audio.playBattleCry(0.95);
        },
      );
    }

    // Personal NPC chushpan recruitment walk-up when player is Старший or Авторитет
    if (
      this.isPlayerGangLeader() &&
      !this.activeNpc &&
      !this.interrogationSession &&
      !this.playerKnockedOut &&
      !this.inHospital &&
      !this.activeDuel &&
      !this.isRaidActive()
    ) {
      const alreadyApproaching = this.npcs.some(
        (n) => n.seekingRecruit && !n.profile.knockedOut && !n.profile.hospitalized,
      );
      if (!alreadyApproaching) {
        this.npcRecruitCooldown -= dt;
        if (this.npcRecruitCooldown <= 0) {
          this.npcRecruitCooldown = 16 + Math.random() * 14;
          const candidates = this.npcs
            .filter(
              (n) =>
                n.profile.role === 'chushpan' &&
                !n.profile.knockedOut &&
                !n.profile.hospitalized &&
                !n.profile.exiled &&
                n.recruitCooldown <= 0 &&
                n.aiState === 'patrol',
            )
            .map((n) => ({
              npc: n,
              d: Math.hypot(
                n.root.position.x - this.playerPos.x,
                n.root.position.z - this.playerPos.z,
              ),
            }))
            .filter((x) => x.d >= 10 && x.d <= 72)
            .sort((a, b) => a.d - b.d);

          if (candidates.length > 0) {
            const pick = candidates[Math.floor(Math.random() * Math.min(3, candidates.length))].npc;
            pick.seekingRecruit = true;
            pick.recruitTimer = 46;
            pick.sayLine('Старший, можно поговорить? Хочу пришиться!', 3.6, false);
          }
        }
      }
    }

    // Multiplayer state broadcast (~20 Hz) & remote 3D avatar interpolation
    if (this.mpClient.connected) {
      this.netSyncAccum += dt;
      if (this.netSyncAccum >= 0.05) {
        this.netSyncAccum = 0;
        const curRank = this.playerGangId ? getGangRank(this.playerTrust).current.label : null;
        this.mpClient.send({
          type: 'state',
          name: this.playerNickname,
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          crouching: this.crouching,
          fistsEquipped: this.fistsEquipped,
          blocking: this.blocking,
          activeWeapon: this.activeWeapon,
          attackKind: this.attackKind,
          attackTimer: this.attackTimer,
          gangId: (this.playerGangId as GangId | null) ?? null,
          gangName: this.playerGangName,
          rankLabel: curRank,
          isLeader: this.isPlayerGangLeader(),
          outfitId: this.equippedOutfit,
          maxHp: this.playerMaxHp,
        });
      }
      this.remotePlayers.update(dt, this.playerPos.x, this.playerPos.z);
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled HUD update (~10 Hz)
    if (this.elapsed - this.lastHudTime > 0.1) {
      this.lastHudTime = this.elapsed;
      this.emitHud();
    }

    this.scheduleNext();
  };

  private scheduleNext() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      // Wait for CPU WebGL draw completion before scheduling next frame
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        this.frameId = window.setTimeout(() => {
          this.frameId = requestAnimationFrame(this.tick);
        }, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => {
            this.frameId = requestAnimationFrame(this.tick);
          }, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);
    document.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleMouseDown);
    canvas.removeEventListener('click', this.handleCanvasClick);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('touchstart', this.handleTouchStart);
    canvas.removeEventListener('touchmove', this.handleTouchMove);
    canvas.removeEventListener('touchend', this.handleTouchEnd);
    canvas.removeEventListener('touchcancel', this.handleTouchEnd);

    this.unlockPointer();
    this.mpClient.disconnect(true);
    this.remotePlayers.clear();
    this.world.dispose();
    this.playerBody.dispose();
    this.disposeNpcs();
    this.textures.dispose();
    this.audio.dispose();
    this.skyMat.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.mountEl) {
      this.mountEl.removeChild(canvas);
    }
  }

  private updateDynamicWorldSystems(dt: number) {
    // 1. Auto day/night cycle & ambient weather drift
    if (this.autoCycle) {
      this.autoCycleTimer += dt;
      if (this.autoCycleTimer >= 42) {
        this.autoCycleTimer = 0;
        const order: TimeOfDay[] = ['day', 'sunset', 'twilight'];
        this.setTimeOfDay(order[(order.indexOf(this.currentTimeOfDay) + 1) % order.length]);
      }
    }
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 50 + Math.random() * 40;
      const roll = Math.random();
      this.weather = roll < 0.25 ? 'clear' : roll < 0.72 ? 'snow' : 'blizzard';
    }

    // 2. Cold breath vapor puffs right in front of camera
    this.breathTimer -= dt;
    if (this.breathTimer <= 0 && this.breathGeo && this.breathMat && !this.playerKnockedOut && !this.inHospital) {
      this.breathTimer = 1.65;
      const fwd = new THREE.Vector3(0, -0.18, -1).applyQuaternion(this.camera.quaternion).normalize();
      const mesh = new THREE.Mesh(this.breathGeo, this.breathMat.clone());
      mesh.position.copy(this.camera.position).addScaledVector(fwd, 0.55);
      this.scene.add(mesh);
      this.breathPuffs.push({
        mesh,
        vel: fwd.multiplyScalar(0.55).add(new THREE.Vector3(0, 0.35, 0)),
        age: 0,
        maxAge: 1.2,
      });
    }
    for (let i = this.breathPuffs.length - 1; i >= 0; i--) {
      const bp = this.breathPuffs[i];
      bp.age += dt;
      bp.mesh.position.addScaledVector(bp.vel, dt);
      const s = 1 + bp.age * 2.1;
      bp.mesh.scale.setScalar(s);
      (bp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.24 * (1 - bp.age / bp.maxAge));
      if (bp.age >= bp.maxAge) {
        this.scene.remove(bp.mesh);
        (bp.mesh.material as THREE.Material).dispose();
        this.breathPuffs.splice(i, 1);
      }
    }

    // 3. Boombox LED pulse
    if (this.boomboxPlaying) {
      this.world.boomboxLed.color.setHex(Math.sin(this.elapsed * 12) > 0 ? 0xff4d6d : 0x38bdf8);
    } else {
      this.world.boomboxLed.color.setHex(0x334155);
    }

    // 4. Gently bob world pickups so they are easy to spot
    for (const pk of this.worldPickups) {
      if (!pk.taken) {
        pk.mesh.position.y = 0.28 + Math.sin(this.elapsed * 3.2 + pk.x) * 0.06;
        pk.mesh.rotation.y += dt * 1.1;
      }
    }

    // 5. Hockey puck physics on Универсам rink + GOAL horn!
    this.goalCooldown = Math.max(0, this.goalCooldown - dt);
    if (this.puckMesh) {
      const pdx = this.puckPos.x - this.playerPos.x;
      const pdz = this.puckPos.z - this.playerPos.z;
      const pd = Math.hypot(pdx, pdz);
      if (pd < 1.15 && pd > 0.01) {
        this.puckVel.x += (pdx / pd) * 11 * dt * 6;
        this.puckVel.z += (pdz / pd) * 11 * dt * 6;
      }
      this.puckPos.x += this.puckVel.x * dt;
      this.puckPos.z += this.puckVel.z * dt;
      this.puckVel.multiplyScalar(Math.pow(0.45, dt));
      if (this.puckPos.x < -16.2) { this.puckPos.x = -16.2; this.puckVel.x = Math.abs(this.puckVel.x) * 0.7; }
      if (this.puckPos.x > 16.2) { this.puckPos.x = 16.2; this.puckVel.x = -Math.abs(this.puckVel.x) * 0.7; }
      if (this.puckPos.z < -10.2) { this.puckPos.z = -10.2; this.puckVel.z = Math.abs(this.puckVel.z) * 0.7; }
      if (this.puckPos.z > 10.2) { this.puckPos.z = 10.2; this.puckVel.z = -Math.abs(this.puckVel.z) * 0.7; }
      this.puckMesh.position.copy(this.puckPos);

      if (this.goalCooldown <= 0 && Math.abs(this.puckPos.x) > 14.2 && Math.abs(this.puckPos.z) < 1.35) {
        this.goalCooldown = 4.0;
        this.audio.playGoalHorn();
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 10);
        if (this.playerGangId) this.addTrust(2);
        this.puckPos.set(0, 0.06, 0);
        this.puckVel.set(0, 0, 0);
        this.showShout('ГОООЛ! +10 HP на катке!', 3.0);
      }
    }

    // 6. Flying snowballs
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const sb = this.snowballs[i];
      sb.age += dt;
      sb.vel.y -= 14 * dt;
      sb.mesh.position.addScaledVector(sb.vel, dt);
      let hit = sb.mesh.position.y <= 0.1 || sb.age > 3.5;
      if (!hit && this.mpClient.connected && this.mpClient.serverInfo?.pvpEnabled) {
        for (const r of this.remotePlayers.getAll()) {
          if (r.state.knockedOut) continue;
          const d = Math.hypot(
            r.root.position.x - sb.mesh.position.x,
            r.root.position.z - sb.mesh.position.z,
          );
          if (d < 0.78 && Math.abs(sb.mesh.position.y - 1.1) < 0.95) {
            hit = true;
            this.mpClient.send({
              type: 'pvp:hit',
              targetId: r.state.id,
              weapon: 'snowball',
              attackKind: 'jabR',
              dirX: sb.vel.x * 0.04,
              dirZ: sb.vel.z * 0.04,
            });
            r.triggerHitFlash();
            this.audio.playPunchHit('jab');
            break;
          }
        }
      }
      if (!hit) {
        for (const n of this.npcs) {
          if (n.profile.knockedOut || n.profile.hospitalized) continue;
          const d = Math.hypot(
            n.root.position.x - sb.mesh.position.x,
            n.root.position.z - sb.mesh.position.z,
          );
          if (d < 0.72 && Math.abs(sb.mesh.position.y - 1.1) < 0.95) {
            hit = true;
            const sbRes = n.applyDamage(8, 'jab', sb.vel.x * 0.04, sb.vel.z * 0.04);
            this.audio.playPunchHit('jab');
            if (sbRes.knockedOutNow) {
              this.handleNpcKnockout(n);
            } else if (n.profile.role === 'patsan' && (!this.playerGangId || getNpcGangId(n) !== this.playerGangId)) {
              n.aiState = 'fight';
              n.aiTimer = 18;
              n.setExpression('cocky');
            }
            break;
          }
        }
      }
      if (hit) {
        this.scene.remove(sb.mesh);
        (sb.mesh.geometry as THREE.BufferGeometry).dispose();
        (sb.mesh.material as THREE.Material).dispose();
        this.snowballs.splice(i, 1);
      }
    }

    // 7. Police heat decay & УАЗик pursuit
    const inTunnel = getSurfaceAt(this.playerPos.x, this.playerPos.z) === 'tunnel';
    if (this.heat > 0) {
      this.heat = Math.max(0, this.heat - dt * (inTunnel ? 8.5 : this.policeActive ? 1.8 : 2.6));
    }
    if (this.policeActive && this.policeCarGroup) {
      const flashRed = Math.sin(this.elapsed * 14) > 0;
      if (this.policeLightRed) this.policeLightRed.color.setHex(flashRed ? 0xff2222 : 0x440a0a);
      if (this.policeLightBlue) this.policeLightBlue.color.setHex(!flashRed ? 0x2288ff : 0x0a1c44);

      this.policeSirenTimer -= dt;
      if (this.policeSirenTimer <= 0) {
        this.policeSirenTimer = 2.6;
        this.audio.playPoliceSirenBurst();
      }

      const pdx = this.playerPos.x - this.policePos.x;
      const pdz = this.playerPos.z - this.policePos.z;
      const dist = Math.hypot(pdx, pdz);
      if (dist > 6.5 && !inTunnel) {
        const spd = 7.4;
        this.policePos.x += (pdx / dist) * spd * dt;
        this.policePos.z += (pdz / dist) * spd * dt;
        this.policeCarGroup.position.copy(this.policePos);
        this.policeCarGroup.rotation.y = Math.atan2(pdx, pdz);
        this.policeArrestTimer = 0;
      } else if (dist <= 6.5 && !inTunnel && !this.playerKnockedOut && !this.inHospital) {
        this.policeArrestTimer += dt;
        if (this.policeArrestTimer > 2.2) {
          this.policeArrestTimer = 0;
          const fine = Math.min(this.moneyKopecks, 80);
          this.moneyKopecks -= fine;
          this.heat = 0;
          this.policeActive = false;
          this.policeCarGroup.visible = false;
          this.saveProgress();
          this.audio.playPoliceWhistle();
          this.showShout(
            fine > 0
              ? `Милиция взяла за драку — штраф ${formatMoney(fine)}!`
              : 'Милиция разогнала драку — отпустили с предупреждением!',
            3.6,
          );
        }
      }
      if (this.heat <= 5) {
        this.policeActive = false;
        this.policeCarGroup.visible = false;
        this.showShout('Облава снята — ты ушёл от милиции!', 3.0);
      }
    }

    // 8. «Отшивание» exile circle ritual orchestration (every gang member hits the traitor!)
    const ex = this.activeExile;
    if (ex) {
      if (ex.finished) {
        ex.finishTimer -= dt;
        if (ex.finishTimer <= 0) {
          this.cancelExile();
        }
      } else {
        ex.turnTimer -= dt;
        if (ex.turnTimer <= 0 && ex.turnIndex < ex.participants.length) {
          const hitter = ex.participants[ex.turnIndex];
          ex.turnIndex += 1;
          ex.turnTimer = 0.72;
          if (!hitter.profile.knockedOut && !ex.hitSet.has(hitter.profile.id)) {
            ex.hitSet.add(hitter.profile.id);
            const dx = ex.centerX - hitter.root.position.x;
            const dz = ex.centerZ - hitter.root.position.z;
            const d = Math.hypot(dx, dz) || 1;
            hitter.yaw = Math.atan2(dx, dz);
            hitter.root.rotation.y = hitter.yaw;
            hitter.attackAnimTimer = 0.99;
            hitter.sayLine(
              ['Получай, крыса!', 'Не свой ты больше!', 'За район!', 'Всё, свободен!'][ex.turnIndex % 4],
              1.6,
              false,
            );
            const exRes = ex.target.applyDamage(12, 'jab', dx / d, dz / d);
            if (exRes.knockedOutNow) {
              this.handleNpcKnockout(ex.target);
            }
            this.audio.playPunchHit('jab');
            this.audio.playPainGrunt();
            this.audio.playBloodSplatter(0.65);
          }
        }
        const totalReq = ex.participants.length + (ex.playerNeedsHit ? 1 : 0);
        if (ex.hitSet.size >= totalReq) {
          ex.finished = true;
          ex.finishTimer = 1.6;
          ex.leader?.sayLine('Всё, чушпан. Чтоб на районе не видели!', 4.2, true);
          ex.target.stripFromGang();
          ex.target.aiState = 'flee';
          ex.target.aiTimer = 14;
          for (const m of ex.participants) {
            m.exileHoldPos = null;
          }
          this.audio.playCrowdRoar();
          this.showShout(`${ex.target.profile.nickname ?? 'Предатель'} ОТШИТ из «${ex.gangName}»!`, 4.0);
        }
      }
    }

    // 9. Personal 1-on-1 «Стрела по-мужски» appointment & fair махач
    this.updatePersonalDuel(dt);

    // 10. Soviet Ambulance «03» & 2 medics body pickup (~2 minutes after knockout, up to 2 bodies per trip)
    this.updateAmbulanceSystem(dt);
  }

  private updatePersonalDuel(_dt: number) {
    const duel = this.activeDuel;
    if (!duel) return;
    const npc = duel.npc;
    if (!npc || npc.profile.hospitalized) {
      this.activeDuel = null;
      return;
    }
    if (npc.profile.knockedOut) {
      npc.exileHoldPos = null;
      this.activeDuel = null;
      return;
    }

    if (duel.phase === 'scheduled') {
      npc.exileHoldPos = { x: duel.x, z: duel.z };
      const distPlayerSpot = Math.hypot(this.playerPos.x - duel.x, this.playerPos.z - duel.z);
      const distNpcSpot = Math.hypot(npc.root.position.x - duel.x, npc.root.position.z - duel.z);

      if (this.totalGameMinutes >= duel.targetTotalMinutes - 2) {
        if (distNpcSpot > 8 && distPlayerSpot > 12) {
          npc.root.position.set(duel.x, groundHeightAt(duel.x, duel.z), duel.z);
        }
        if (!duel.arrivalAnnounced && distPlayerSpot > 10) {
          duel.arrivalAnnounced = true;
          this.showShout(
            `Время стрелы! ${npc.profile.nickname ?? 'Соперник'} ждёт тебя (${duel.spotLabel})`,
            4.0,
          );
        }
        if (distPlayerSpot < 7.5 && !this.activeNpc && !this.playerKnockedOut && !this.inHospital) {
          if (distNpcSpot > 5.5) {
            npc.root.position.set(duel.x, groundHeightAt(duel.x, duel.z), duel.z);
          }
          duel.phase = 'fighting';
          npc.exileHoldPos = null;
          npc.surroundTarget = null;
          npc.talking = false;
          npc.aiState = 'fight';
          npc.aiTimer = 120;
          npc.attackCooldown = 0.65;
          npc.setExpression('cocky');
          npc.sayLine('Один на один, по-мужски! Погнали!', 3.2, npc.isLeader);
          this.fistsEquipped = true;
          this.audio.playBattleCry(1.1);
          this.showShout(`МАХАЧ 1 НА 1: ${npc.profile.nickname ?? 'Пацан'} — без подмоги!`, 3.4);
          this.emitHud();
        }
      }
    } else if (duel.phase === 'fighting') {
      if (npc.aiState !== 'fight') {
        npc.aiState = 'fight';
        npc.aiTimer = 120;
      }
      if (this.playerKnockedOut || this.inHospital) {
        npc.exileHoldPos = null;
        this.activeDuel = null;
      }
    }
  }

  private updateAmbulanceSystem(dt: number) {
    // Track knockout age for every downed, uncollected NPC currently in the scene
    const npcSet = new Set(this.npcs);
    for (const [npc, sec] of this.koElapsedMap.entries()) {
      if (!npcSet.has(npc) || !npc.profile.knockedOut || npc.profile.hospitalized) {
        this.koElapsedMap.delete(npc);
      } else {
        this.koElapsedMap.set(npc, sec + dt);
      }
    }
    for (const npc of this.npcs) {
      if (npc.profile.knockedOut && !npc.profile.hospitalized && !this.koElapsedMap.has(npc)) {
        this.koElapsedMap.set(npc, 0);
      }
    }

    if (!this.ambulanceCarGroup) return;

    // Flash roof beacons whenever ambulance is out on call
    if (this.ambulanceState !== 'idle') {
      const flashRed = Math.sin(this.elapsed * 13) > 0;
      if (this.ambulanceLightRed) this.ambulanceLightRed.color.setHex(flashRed ? 0xff2222 : 0x450a0a);
      if (this.ambulanceLightBlue) this.ambulanceLightBlue.color.setHex(!flashRed ? 0x38bdf8 : 0x0c2444);
    }

    const clampMap = (val: number, max = 186) => Math.max(-max, Math.min(max, val));

    if (this.ambulanceState === 'idle') {
      // Wait ~2 minutes (120s) after knockout before dispatching «03»
      const AMBULANCE_WAIT_SEC = 120;
      const ready: { npc: NpcEntity; sec: number }[] = [];
      for (const [npc, sec] of this.koElapsedMap.entries()) {
        if (sec >= AMBULANCE_WAIT_SEC && !npc.profile.hospitalized) {
          ready.push({ npc, sec });
        }
      }
      if (ready.length === 0) return;

      ready.sort((a, b) => b.sec - a.sec);
      const first = ready[0].npc;
      const p0 = first.getBodyWorldPos();

      // Collect up to 2 knocked-out bodies per trip!
      const targets: NpcEntity[] = [first];
      const extraCandidates = Array.from(this.koElapsedMap.entries())
        .filter(([npc]) => npc !== first && npc.profile.knockedOut && !npc.profile.hospitalized)
        .map(([npc, sec]) => {
          const bp = npc.getBodyWorldPos();
          return { npc, sec, dist: Math.hypot(bp.x - p0.x, bp.z - p0.z) };
        })
        .filter((e) => (e.sec >= AMBULANCE_WAIT_SEC && e.dist <= 65) || e.dist <= 32)
        .sort((a, b) => {
          const ar = a.sec >= AMBULANCE_WAIT_SEC ? 0 : 1;
          const br = b.sec >= AMBULANCE_WAIT_SEC ? 0 : 1;
          if (ar !== br) return ar - br;
          return a.dist - b.dist;
        });

      if (extraCandidates.length > 0) {
        targets.push(extraCandidates[0].npc);
      }

      // Stop ~6.5m away from first body, approach from ~54m away
      const angle = Math.atan2(p0.x, p0.z) + 0.65;
      const stopX = clampMap(p0.x + Math.sin(angle) * 6.5, 180);
      const stopZ = Math.max(-170, clampMap(p0.z + Math.cos(angle) * 6.5, 180));
      const spawnX = clampMap(stopX + Math.sin(angle) * 52, 195);
      const spawnZ = Math.max(-172, clampMap(stopZ + Math.cos(angle) * 52, 195));

      this.ambulanceStopPos.set(stopX, groundHeightAt(stopX, stopZ), stopZ);
      this.ambulancePos.set(spawnX, groundHeightAt(spawnX, spawnZ), spawnZ);
      this.ambulanceCarGroup.position.copy(this.ambulancePos);
      this.ambulanceCarGroup.rotation.y = Math.atan2(stopX - spawnX, stopZ - spawnZ);
      this.ambulanceCarGroup.visible = true;

      this.ambulancePickedCount = 0;
      for (let i = 0; i < this.ambulanceMedics.length; i++) {
        const med = this.ambulanceMedics[i];
        med.target = targets[i] ?? null;
        med.phase = 'toBody';
        med.timer = 0;
        med.carryBundle.visible = false;
        med.group.visible = false;
      }

      this.ambulanceSirenTimer = 0.05;
      this.ambulanceState = 'arriving';
      this.showShout(
        `Скорая «03» выехала за ${targets.length === 2 ? 'двумя пострадавшими' : 'пострадавшим'}`,
        3.4,
      );
      return;
    }

    if (this.ambulanceState === 'arriving') {
      this.ambulanceSirenTimer -= dt;
      if (this.ambulanceSirenTimer <= 0) {
        this.ambulanceSirenTimer = 3.1;
        this.audio.playAmbulanceSiren();
      }
      const dx = this.ambulanceStopPos.x - this.ambulancePos.x;
      const dz = this.ambulanceStopPos.z - this.ambulancePos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.85) {
        const step = Math.min(dist, 8.6 * dt);
        this.ambulancePos.x += (dx / dist) * step;
        this.ambulancePos.z += (dz / dist) * step;
        this.ambulancePos.y = groundHeightAt(this.ambulancePos.x, this.ambulancePos.z);
        this.ambulanceCarGroup.position.copy(this.ambulancePos);
        this.ambulanceCarGroup.rotation.y = Math.atan2(dx, dz);
      } else {
        this.ambulanceState = 'fetching';
        const yaw = this.ambulanceCarGroup.rotation.y;
        const backX = this.ambulancePos.x - Math.sin(yaw) * 2.8;
        const backZ = this.ambulancePos.z - Math.cos(yaw) * 2.8;
        this.ambulanceMedics.forEach((m, idx) => {
          const sx = backX + (idx === 0 ? -0.65 : 0.65);
          const sz = backZ + (idx === 0 ? -0.25 : 0.25);
          m.group.position.set(sx, groundHeightAt(sx, sz), sz);
          m.group.visible = true;
          m.leftArm.rotation.set(0, 0, 0);
          m.rightArm.rotation.set(0, 0, 0);
          m.leftLeg.rotation.set(0, 0, 0);
          m.rightLeg.rotation.set(0, 0, 0);
        });
      }
      return;
    }

    if (this.ambulanceState === 'fetching') {
      const yaw = this.ambulanceCarGroup.rotation.y;
      const backX = this.ambulancePos.x - Math.sin(yaw) * 2.85;
      const backZ = this.ambulancePos.z - Math.cos(yaw) * 2.85;
      const primaryMedic = this.ambulanceMedics[0];

      for (let i = 0; i < this.ambulanceMedics.length; i++) {
        const m = this.ambulanceMedics[i];
        if (m.phase === 'done') continue;

        if (m.phase === 'toBody') {
          let destX = backX;
          let destZ = backZ;
          let isOwnTarget = false;
          if (m.target && !m.target.profile.hospitalized) {
            const tp = m.target.getBodyWorldPos();
            destX = tp.x;
            destZ = tp.z;
            isOwnTarget = true;
          } else if (i === 1 && primaryMedic?.target && !primaryMedic.target.profile.hospitalized) {
            const tp = primaryMedic.target.getBodyWorldPos();
            destX = tp.x + 1.25;
            destZ = tp.z + 0.85;
          } else {
            m.phase = 'toAmbulance';
            continue;
          }

          const dx = destX - m.group.position.x;
          const dz = destZ - m.group.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 1.25) {
            const spd = 3.55;
            const step = Math.min(d, spd * dt);
            m.group.position.x += (dx / d) * step;
            m.group.position.z += (dz / d) * step;
            m.group.position.y = groundHeightAt(m.group.position.x, m.group.position.z);
            m.group.rotation.y = Math.atan2(dx, dz);
            m.walkPhase += dt * 7.8;
            const swing = Math.sin(m.walkPhase) * 0.52;
            m.leftLeg.rotation.x = swing;
            m.rightLeg.rotation.x = -swing;
            m.leftArm.rotation.x = -swing * 0.72;
            m.rightArm.rotation.x = swing * 0.72;
          } else {
            m.phase = 'loading';
            m.timer = isOwnTarget ? 1.35 : 1.1;
            m.leftLeg.rotation.x = 0;
            m.rightLeg.rotation.x = 0;
          }
        } else if (m.phase === 'loading') {
          m.timer -= dt;
          m.group.position.y = groundHeightAt(m.group.position.x, m.group.position.z) - 0.16;
          m.leftArm.rotation.x = -0.95;
          m.rightArm.rotation.x = -0.95;
          if (m.timer <= 0) {
            if (m.target && !m.target.profile.hospitalized) {
              m.target.setHospitalized(true);
              this.koElapsedMap.delete(m.target);
              this.ambulancePickedCount += 1;
              m.carryBundle.visible = true;
              m.target = null;
            }
            m.phase = 'toAmbulance';
          }
        } else if (m.phase === 'toAmbulance') {
          const dx = backX - m.group.position.x;
          const dz = backZ - m.group.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.95) {
            const spd = m.carryBundle.visible ? 2.95 : 3.45;
            const step = Math.min(d, spd * dt);
            m.group.position.x += (dx / d) * step;
            m.group.position.z += (dz / d) * step;
            m.group.position.y = groundHeightAt(m.group.position.x, m.group.position.z);
            m.group.rotation.y = Math.atan2(dx, dz);
            m.walkPhase += dt * 7.0;
            const swing = Math.sin(m.walkPhase) * 0.45;
            m.leftLeg.rotation.x = swing;
            m.rightLeg.rotation.x = -swing;
            if (m.carryBundle.visible) {
              m.leftArm.rotation.x = -0.88;
              m.rightArm.rotation.x = -0.88;
            } else {
              m.leftArm.rotation.x = -swing * 0.7;
              m.rightArm.rotation.x = swing * 0.7;
            }
          } else {
            m.carryBundle.visible = false;
            m.group.visible = false;
            m.phase = 'done';
          }
        }
      }

      if (this.ambulanceMedics.every((m) => m.phase === 'done')) {
        const heading = this.ambulanceCarGroup.rotation.y;
        const depX = clampMap(this.ambulancePos.x + Math.sin(heading) * 62, 198);
        const depZ = Math.max(-172, clampMap(this.ambulancePos.z + Math.cos(heading) * 62, 198));
        this.ambulanceDepartPos.set(depX, groundHeightAt(depX, depZ), depZ);
        this.ambulanceDepartTimer = 6.5;
        this.ambulanceState = 'departing';
        this.showShout(
          this.ambulancePickedCount >= 2
            ? 'Медики забрали 2 тела — скорая «03» уезжает'
            : 'Медики забрали пострадавшего — скорая «03» уезжает',
          3.2,
        );
      }
      return;
    }

    if (this.ambulanceState === 'departing') {
      this.ambulanceDepartTimer -= dt;
      const dx = this.ambulanceDepartPos.x - this.ambulancePos.x;
      const dz = this.ambulanceDepartPos.z - this.ambulancePos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.8 && this.ambulanceDepartTimer > 0) {
        const step = Math.min(dist, 9.5 * dt);
        this.ambulancePos.x += (dx / dist) * step;
        this.ambulancePos.z += (dz / dist) * step;
        this.ambulancePos.y = groundHeightAt(this.ambulancePos.x, this.ambulancePos.z);
        this.ambulanceCarGroup.position.copy(this.ambulancePos);
        this.ambulanceCarGroup.rotation.y = Math.atan2(dx, dz);
      } else {
        this.ambulanceCarGroup.visible = false;
        this.ambulanceState = 'idle';
        this.emitHud();
      }
    }
  }
}
