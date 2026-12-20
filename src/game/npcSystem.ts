import * as THREE from 'three';
import { TextureLibrary } from './textures';
import { groundHeightAt, WORLD_HALF_SIZE } from './worldData';
import { GANG_ACCENT_NUM } from './gameTypes';

export type NpcRole = 'chushpan' | 'patsan';
export type GangId =
  | 'universam'
  | 'khadi_taktash'
  | 'razyezd'
  | 'chainiki'
  | 'dom_byta'
  | 'sovetskie'
  | 'tyap_lyap';
export type FaceExpression = 'neutral' | 'cocky' | 'scared' | 'caught' | 'hurt' | 'ko';
export type MoneyBehavior = 'give_honestly' | 'lie_no_money' | 'actually_empty';

export const GANG_NAMES: Record<GangId, string> = {
  universam: 'Универсам',
  khadi_taktash: 'Хади Такташ',
  razyezd: 'Разъезд',
  chainiki: 'Чайники',
  dom_byta: 'Дом Быта',
  sovetskie: 'Советские',
  tyap_lyap: 'Тяп-Ляп',
};

export const GANG_DISTRICT_LABELS: Record<GangId, string> = {
  universam: 'с Универсама',
  khadi_taktash: 'с Хади Такташа',
  razyezd: 'с Разъезда',
  chainiki: 'с ДК Ленина (Чайники)',
  dom_byta: 'с Дома Быта',
  sovetskie: 'с Советских (Школа №42)',
  tyap_lyap: 'с Набережной (Тяп-Ляп)',
};

export const GANG_DISTRICT_MAP: Record<GangId, string> = {
  universam: 'universam',
  khadi_taktash: 'khadi_taktash',
  razyezd: 'razyezd',
  chainiki: 'dk',
  dom_byta: 'pobeda',
  sovetskie: 'school',
  tyap_lyap: 'river',
};

export const DISTRICT_TO_GANG: Record<string, GangId> = {
  universam: 'universam',
  khadi_taktash: 'khadi_taktash',
  razyezd: 'razyezd',
  dk: 'chainiki',
  pobeda: 'dom_byta',
  school: 'sovetskie',
  river: 'tyap_lyap',
};

// Dedicated gathering spots (места сборов) for each gang
export const GANG_RALLY_POINTS: Record<GangId, { x: number; z: number }> = {
  universam: { x: 0, z: -2 },        // Каток «Универсам»
  khadi_taktash: { x: 110, z: 76 },  // Двор хрущёвок у тоннеля «Хади Такташ»
  razyezd: { x: -105, z: -76 },      // Площадка у ворот ГСК «Разъезд»
  chainiki: { x: 108, z: -76 },      // Площадь у ДК им. Ленина
  dom_byta: { x: -86, z: 36 },       // Площадь у кинотеатра «Победа»
  sovetskie: { x: -64, z: 96 },      // Школьный двор №42
  tyap_lyap: { x: 0, z: -162 },      // Набережная Казанки
};

export const GANG_RALLY_LABELS: Record<GangId, string> = {
  universam: 'катке «Универсам»',
  khadi_taktash: 'дворе у тоннеля с хрущёвок',
  razyezd: 'площадке у гаражей «Разъезд»',
  chainiki: 'площади у ДК Ленина',
  dom_byta: 'площади у кинотеатра «Победа»',
  sovetskie: 'школьном дворе №42',
  tyap_lyap: 'набережной Казанки',
};

interface RoadNode {
  x: number;
  z: number;
  next: string[];
}

// Road-only intersection graph matching ROADS in worldData.ts so raids never clip through buildings
const ROAD_GRAPH: Record<string, RoadNode> = {
  rally_universam: { x: 0, z: -2, next: ['uni_gate'] },
  uni_gate: { x: 0, z: 22, next: ['rally_universam', 'i_center_s'] },
  i_center_s: { x: 0, z: 48, next: ['uni_gate', 'i_west_s', 'i_east_s'] },
  i_west_s: { x: -62, z: 48, next: ['i_center_s', 'i_west_n', 'rally_dom_byta', 'rally_sovetskie'] },
  i_east_s: { x: 110, z: 48, next: ['i_center_s', 'i_east_n', 'rally_khadi_taktash'] },
  rally_khadi_taktash: { x: 110, z: 76, next: ['i_east_s'] },
  rally_dom_byta: { x: -86, z: 36, next: ['i_west_s'] },
  rally_sovetskie: { x: -64, z: 96, next: ['i_west_s'] },
  i_west_n: { x: -62, z: -56, next: ['i_west_s', 'i_center_n', 'raz_turn'] },
  raz_turn: { x: -105, z: -56, next: ['i_west_n', 'rally_razyezd'] },
  rally_razyezd: { x: -105, z: -76, next: ['raz_turn'] },
  i_center_n: { x: 0, z: -56, next: ['i_west_n', 'i_east_n', 'rally_tyap_lyap'] },
  rally_tyap_lyap: { x: 0, z: -162, next: ['i_center_n'] },
  i_east_n: { x: 110, z: -56, next: ['i_center_n', 'i_east_s', 'rally_chainiki'] },
  rally_chainiki: { x: 108, z: -76, next: ['i_east_n'] },
};

export function getRaidRoute(from: GangId, to: GangId): { x: number; z: number }[] {
  const startKey = `rally_${from}`;
  const goalKey = `rally_${to}`;
  if (!(startKey in ROAD_GRAPH) || !(goalKey in ROAD_GRAPH)) {
    return [GANG_RALLY_POINTS[from], GANG_RALLY_POINTS[to]];
  }
  // Dijkstra over actual road edge lengths
  const dist: Record<string, number> = { [startKey]: 0 };
  const prev: Record<string, string | null> = { [startKey]: null };
  const unvisited = new Set(Object.keys(ROAD_GRAPH));

  while (unvisited.size > 0) {
    let bestKey: string | null = null;
    let bestDist = Infinity;
    for (const k of unvisited) {
      const d = dist[k] ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        bestKey = k;
      }
    }
    if (!bestKey || bestDist === Infinity || bestKey === goalKey) break;
    unvisited.delete(bestKey);
    const node = ROAD_GRAPH[bestKey];
    for (const nbKey of node.next) {
      if (!unvisited.has(nbKey)) continue;
      const nb = ROAD_GRAPH[nbKey];
      const alt = bestDist + Math.hypot(nb.x - node.x, nb.z - node.z);
      if (alt < (dist[nbKey] ?? Infinity)) {
        dist[nbKey] = alt;
        prev[nbKey] = bestKey;
      }
    }
  }

  const path: { x: number; z: number }[] = [];
  let cur: string | null = goalKey;
  while (cur) {
    const n = ROAD_GRAPH[cur];
    if (n) path.unshift({ x: n.x, z: n.z });
    cur = prev[cur] ?? null;
  }
  return path.length >= 2 ? path : [GANG_RALLY_POINTS[from], GANG_RALLY_POINTS[to]];
}

export function resolveGangIdFromIds(
  squadId: string | null | undefined,
  districtId: string | null | undefined,
): GangId | null {
  if (squadId && squadId in GANG_NAMES) {
    return squadId as GangId;
  }
  if (districtId && districtId in DISTRICT_TO_GANG) {
    return DISTRICT_TO_GANG[districtId];
  }
  return null;
}

export function getNpcGangId(npc: NpcEntity): GangId | null {
  if (npc.profile.role !== 'patsan') return null;
  return resolveGangIdFromIds(npc.squadId, npc.profile.districtId);
}

export function areGangsAllied(a: NpcEntity, b: NpcEntity): boolean {
  const ga = getNpcGangId(a);
  const gb = getNpcGangId(b);
  return ga !== null && ga === gb;
}
export type HatStyle =
  | 'beanie'
  | 'flatcap'
  | 'ushanka_down'
  | 'ushanka_up'
  | 'furhat'
  | 'none'
  | 'hood';

export interface GangRank {
  id: string;
  label: string;
  minTrust: number;
}

export const GANG_RANKS: GangRank[] = [
  { id: 'skorlupa', label: 'Скорлупа', minTrust: 0 },
  { id: 'super', label: 'Супер', minTrust: 20 },
  { id: 'zhestkiy', label: 'Жесткий', minTrust: 40 },
  { id: 'starik', label: 'Старик', minTrust: 65 },
  { id: 'starshiy', label: 'Старший', minTrust: 85 },
  { id: 'avtoritet', label: 'Авторитет', minTrust: 100 },
];

export function getGangRank(trust: number): { current: GangRank; next: GangRank | null } {
  let current = GANG_RANKS[0];
  let next: GangRank | null = null;
  for (let i = 0; i < GANG_RANKS.length; i++) {
    if (trust >= GANG_RANKS[i].minTrust) {
      current = GANG_RANKS[i];
      next = GANG_RANKS[i + 1] ?? null;
    }
  }
  return { current, next };
}

export interface NpcArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
}

export interface NpcProfile {
  id: string;
  role: NpcRole;
  districtId: string;
  districtLabel: string;
  squadId: string | null;
  gangName: string | null;
  isLeader: boolean;
  nickname: string | null;
  moneyKopecks: number;
  behavior: MoneyBehavior;
  gaveMoney: boolean;
  askedWhere: boolean;
  askedPrishit: boolean;
  askedMoney: boolean;
  jumpedCheck: boolean;
  hasJingled: boolean;
  expression: FaceExpression;
  coatColor: number;
  skinTone: string;
  hairColor: string;
  // Combat & injury tracking
  hp: number;
  maxHp: number;
  knockedOut: boolean;
  bruises: number; // 0..3
  scratches: number; // 0..4
  noseBleed: boolean;
  mouthBleed: boolean;
  stompCount: number;
  bleedLevel: number; // drives blood puddle size (0..1)
  trust: number; // 0..100 gang trust; at 0% the member can be exiled («отшит»)
  exiled: boolean;
  hospitalized: boolean;
}

interface RagdollNode {
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  radius: number;
}

interface RagdollConstraint {
  a: number;
  b: number;
  restLen: number;
}

export interface NpcEntity {
  profile: NpcProfile;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  headMat: THREE.MeshStandardMaterial;
  faceCanvas: HTMLCanvasElement;
  faceTexture: THREE.CanvasTexture;
  nameSprite: THREE.Sprite | null;
  nameTexture: THREE.CanvasTexture | null;
  speechSprite: THREE.Sprite | null;
  speechTexture: THREE.CanvasTexture | null;
  speechCanvas: HTMLCanvasElement | null;
  speechTimer: number;
  speechDuration: number;
  leftArm: NpcArmRig;
  rightArm: NpcArmRig;
  leftLeg: { hip: THREE.Group; knee: THREE.Group };
  rightLeg: { hip: THREE.Group; knee: THREE.Group };
  // Physics nodes driving the EXACT original model bones when knocked out
  ragdollNodes: RagdollNode[];
  ragdollConstraints: RagdollConstraint[];
  bloodPuddle: THREE.Mesh | null;
  bloodScaleCurrent: number;
  ragRollAngle: number;
  // Patrol & squad formation state
  waypoints: { x: number; z: number }[];
  wpIndex: number;
  squadId: string | null;
  isLeader: boolean;
  squadOffset: { x: number; z: number };
  squadSlot: number;
  surroundTarget: { x: number; z: number } | null;
  followPlayerTarget: { x: number; z: number; slot: number } | null;
  walkPhase: number;
  speed: number;
  yaw: number;
  talking: boolean;
  jumpTimer: number;
  jumpsRemaining: number;
  lastJumpArc: number;
  hurtFlash: number;
  knockbackVel: THREE.Vector3;
  scaredShake: number;
  // Reaction AI (chushpans flee, patsans fight rivals, rally on rink & march in raids!)
  aiState: 'patrol' | 'flee' | 'fight' | 'fightNpc' | 'raid';
  aiTimer: number;
  fightTargetNpc: NpcEntity | null;
  stompFinishTimer: number;
  raidTargetGang: GangId | null;
  raidRoute: { x: number; z: number }[];
  raidWpIndex: number;
  raidRallyTimer: number;
  raidRallyPoint: { x: number; z: number } | null;
  raidSpread: { x: number; z: number };
  raidAggroPlayer: boolean;
  isRaidExtra: boolean;
  exileHoldPos: { x: number; z: number } | null;
  seekingRecruit: boolean;
  recruitTimer: number;
  recruitCooldown: number;
  armbandMeshes: THREE.Mesh[];
  stripFromGang: () => void;
  setLeader: (leader: boolean) => void;
  retireLeader: () => void;
  recruitIntoGang: (gangId: GangId, gangName: string) => void;
  setHospitalized: (hospitalized: boolean) => void;
  getBodyWorldPos: () => THREE.Vector3;
  attackCooldown: number;
  attackAnimTimer: number;
  attackAnimKind: 'jabL' | 'jabR' | 'heavy' | 'stomp';
  attackDidHit: boolean;
  nextPunchLeft: boolean;
  // Smoothed articulated arm pose so NPCs box just like the player!
  armPose: {
    lShX: number; lShY: number; lShZ: number; lElX: number; lElY: number; lWrY: number;
    rShX: number; rShY: number; rShZ: number; rElX: number; rElY: number; rWrY: number;
  };
  setExpression: (expr: FaceExpression) => void;
  redrawFace: () => void;
  sayLine: (text: string, duration?: number, isLeaderSpeech?: boolean) => void;
  calmDown: (awayFromX: number, awayFromZ: number) => void;
  provokeFirstPunch: () => void;
  attackNpc: (target: NpcEntity) => void;
  joinRaid: (
    targetGang: GangId,
    route: { x: number; z: number }[],
    rallyPoint: { x: number; z: number } | null,
    rallySeconds: number,
    aggroPlayer: boolean,
  ) => void;
  applyDamage: (
    damage: number,
    kind: 'jab' | 'heavy' | 'kick' | 'stomp',
    dirX: number,
    dirZ: number,
  ) => { knockedOutNow: boolean; hitApplied: boolean };
  startJumpCheck: (onBounce: (hasCoins: boolean) => void) => void;
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    onPlayerHit?: (
      damage: number,
      kind: 'jab' | 'heavy',
      fromX: number,
      fromZ: number,
      attacker: NpcEntity,
    ) => void,
    onNpcHitSound?: (
      kind: 'jab' | 'heavy' | 'stomp',
      knockedOutNow: boolean,
      bleeding: boolean,
      victim?: NpcEntity,
      attacker?: NpcEntity,
    ) => void,
    onBattleCry?: () => void,
  ) => void;
  onBounceCallback: ((hasCoins: boolean) => void) | null;
  dispose: () => void;
}

export function formatMoney(kopecks: number): string {
  const rub = Math.floor(kopecks / 100);
  const kop = kopecks % 100;
  if (rub > 0 && kop > 0) return `${rub} р. ${kop} к.`;
  if (rub > 0) return `${rub} р.`;
  return `${kop} к.`;
}

function createBloodPuddleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Softer organic crimson pool under bleeding head/shoulders
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 78);
  g.addColorStop(0, 'rgba(82, 5, 7, 0.92)');
  g.addColorStop(0.52, 'rgba(116, 10, 12, 0.78)');
  g.addColorStop(0.84, 'rgba(104, 8, 10, 0.34)');
  g.addColorStop(1, 'rgba(98, 8, 10, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(128, 128, 72, 58, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Subtle overlapping organic lobes (no scattered big cartoon circles)
  const lobes = [
    [100, 108, 30, 22, 0.5],
    [158, 140, 32, 20, -0.35],
    [118, 152, 26, 18, 0.15],
  ];
  lobes.forEach(([lx, ly, rw, rh, rot]) => {
    const lg = ctx.createRadialGradient(lx, ly, 4, lx, ly, rw);
    lg.addColorStop(0, 'rgba(92, 7, 9, 0.75)');
    lg.addColorStop(1, 'rgba(92, 7, 9, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.ellipse(lx, ly, rw, rh, rot, 0, Math.PI * 2);
    ctx.fill();
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.sin(i * 4.7) * 0.3;
    const dist = 54 + ((i * 23) % 28);
    const r = 1.6 + (i % 3) * 1.1;
    ctx.fillStyle = 'rgba(112, 10, 12, 0.65)';
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * dist, 128 + Math.sin(a) * dist * 0.85, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintNpcFace(canvas: HTMLCanvasElement, profile: NpcProfile) {
  const ctx = canvas.getContext('2d')!;
  const { skinTone, hairColor, expression: expr, bruises, scratches, noseBleed, mouthBleed } = profile;

  ctx.fillStyle = skinTone;
  ctx.fillRect(0, 0, 256, 256);

  // Base cheeks or scared paleness
  if (expr === 'scared' || expr === 'caught' || expr === 'ko') {
    ctx.fillStyle = 'rgba(210, 218, 228, 0.28)';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(65, 76, 94, 0.22)';
    ctx.beginPath();
    ctx.ellipse(86, 128, 22, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(170, 128, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(198, 108, 98, 0.2)';
    ctx.beginPath();
    ctx.ellipse(66, 152, 26, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(190, 152, 26, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hairline
  ctx.fillStyle = hairColor;
  ctx.fillRect(0, 0, 256, 52);
  ctx.fillRect(0, 40, 24, 58);
  ctx.fillRect(232, 40, 24, 58);

  // Progressive purple/blue bruises (синяки) on eyes & cheeks
  if (bruises >= 1) {
    const bg1 = ctx.createRadialGradient(84, 132, 4, 84, 132, 32);
    bg1.addColorStop(0, 'rgba(68, 42, 86, 0.78)');
    bg1.addColorStop(0.6, 'rgba(98, 62, 106, 0.45)');
    bg1.addColorStop(1, 'rgba(98, 62, 106, 0)');
    ctx.fillStyle = bg1;
    ctx.beginPath();
    ctx.ellipse(84, 132, 32, 22, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  if (bruises >= 2) {
    const bg2 = ctx.createRadialGradient(174, 136, 4, 174, 136, 30);
    bg2.addColorStop(0, 'rgba(72, 38, 82, 0.75)');
    bg2.addColorStop(0.6, 'rgba(112, 58, 92, 0.45)');
    bg2.addColorStop(1, 'rgba(112, 58, 92, 0)');
    ctx.fillStyle = bg2;
    ctx.beginPath();
    ctx.ellipse(174, 136, 30, 24, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (bruises >= 3) {
    const bg3 = ctx.createRadialGradient(168, 178, 4, 168, 178, 28);
    bg3.addColorStop(0, 'rgba(78, 40, 74, 0.72)');
    bg3.addColorStop(1, 'rgba(78, 40, 74, 0)');
    ctx.fillStyle = bg3;
    ctx.beginPath();
    ctx.ellipse(168, 178, 28, 22, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = hairColor;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  if (expr === 'neutral') {
    ctx.beginPath();
    ctx.moveTo(58, 96);
    ctx.lineTo(108, 94);
    ctx.moveTo(148, 94);
    ctx.lineTo(198, 96);
    ctx.stroke();
  } else if (expr === 'cocky') {
    ctx.beginPath();
    ctx.moveTo(58, 92);
    ctx.lineTo(108, 102);
    ctx.moveTo(148, 100);
    ctx.lineTo(198, 86);
    ctx.stroke();
  } else if (expr === 'scared' || expr === 'hurt') {
    ctx.beginPath();
    ctx.moveTo(58, 98);
    ctx.lineTo(108, 76);
    ctx.moveTo(148, 76);
    ctx.lineTo(198, 98);
    ctx.stroke();
  } else if (expr === 'ko') {
    ctx.beginPath();
    ctx.moveTo(60, 102);
    ctx.lineTo(108, 96);
    ctx.moveTo(148, 96);
    ctx.lineTo(196, 102);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(56, 94);
    ctx.quadraticCurveTo(84, 62, 110, 74);
    ctx.moveTo(146, 74);
    ctx.quadraticCurveTo(172, 62, 200, 94);
    ctx.stroke();
  }

  // Eyes (shut swollen lines when KO'd or wincing when hurt)
  if (expr === 'ko') {
    ctx.strokeStyle = '#2d201a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(66, 120);
    ctx.quadraticCurveTo(86, 129, 106, 120);
    ctx.moveTo(150, 120);
    ctx.quadraticCurveTo(170, 129, 190, 120);
    ctx.stroke();
  } else if (expr === 'hurt') {
    ctx.strokeStyle = '#2d201a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(66, 112);
    ctx.lineTo(102, 122);
    ctx.lineTo(66, 128);
    ctx.moveTo(190, 112);
    ctx.lineTo(154, 122);
    ctx.lineTo(190, 128);
    ctx.stroke();
  } else {
    const eyeH = expr === 'scared' ? 19 : expr === 'caught' ? 23 : expr === 'cocky' ? 10 : 13;
    const eyeW = expr === 'scared' || expr === 'caught' ? 22 : 18;
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath();
    ctx.ellipse(86, 118, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.ellipse(170, 118, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2d241e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(86, 118, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(170, 118, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.stroke();
    const pupilR = expr === 'caught' ? 4.5 : expr === 'scared' ? 5.5 : 7.5;
    const pxShift = expr === 'caught' ? 5 : 0;
    ctx.fillStyle = '#1b1d21';
    ctx.beginPath();
    ctx.arc(86 + pxShift, 118, pupilR, 0, Math.PI * 2);
    ctx.arc(170 + pxShift, 118, pupilR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose shadow
  ctx.fillStyle = 'rgba(110, 72, 54, 0.38)';
  ctx.beginPath();
  ctx.moveTo(128, 124);
  ctx.lineTo(120, 158);
  ctx.lineTo(136, 158);
  ctx.closePath();
  ctx.fill();

  // Mouth
  ctx.strokeStyle = '#5a2d28';
  ctx.lineCap = 'round';
  if (expr === 'neutral') {
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(100, 194);
    ctx.lineTo(156, 194);
    ctx.stroke();
  } else if (expr === 'cocky') {
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(98, 196);
    ctx.quadraticCurveTo(132, 198, 162, 184);
    ctx.stroke();
  } else if (expr === 'scared' || expr === 'hurt') {
    ctx.fillStyle = '#47211d';
    ctx.beginPath();
    ctx.ellipse(128, 200, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#edece6';
    ctx.fillRect(110, 190, 36, 5);
  } else if (expr === 'ko') {
    ctx.fillStyle = '#361515';
    ctx.beginPath();
    ctx.ellipse(134, 204, 22, 12, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#3d1916';
    ctx.beginPath();
    ctx.ellipse(128, 202, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2f0ea';
    ctx.fillRect(108, 188, 40, 7);
    ctx.fillRect(110, 211, 36, 5);
  }

  // Facial scratches (царапины)
  if (scratches > 0) {
    ctx.strokeStyle = 'rgba(156, 20, 24, 0.88)';
    ctx.lineCap = 'round';
    const marks: [number, number, number, number, number][] = [
      [52, 142, 92, 158, 3.2],
      [164, 82, 194, 108, 3.0],
      [158, 156, 198, 142, 3.4],
      [78, 76, 104, 92, 2.8],
    ];
    for (let i = 0; i < Math.min(scratches, marks.length); i++) {
      const [x1, y1, x2, y2, lw] = marks[i];
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  // Nose bleed (кровь из носа)
  if (noseBleed) {
    ctx.fillStyle = 'rgba(152, 10, 14, 0.92)';
    ctx.fillRect(122, 155, 6, 30);
    ctx.fillRect(131, 156, 5, 22);
    ctx.beginPath();
    ctx.arc(125, 186, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Side smear toward cheek
    ctx.beginPath();
    ctx.ellipse(118, 178, 8, 3.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth bleed (кровь изо рта / разбитая губа)
  if (mouthBleed) {
    ctx.fillStyle = 'rgba(142, 8, 12, 0.94)';
    ctx.beginPath();
    ctx.ellipse(142, 206, 10, 6, 0.1, 0, Math.PI * 2);
    ctx.fill();
    // Crimson trickle down chin
    ctx.fillRect(138, 208, 7, 36);
    ctx.beginPath();
    ctx.ellipse(141, 245, 5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Extra smear
    ctx.fillRect(112, 206, 4, 18);
  }

  // Sweat drop when scared/caught
  if ((expr === 'scared' || expr === 'caught') && !noseBleed) {
    ctx.fillStyle = '#8ac6ea';
    ctx.beginPath();
    const sx = expr === 'caught' ? 204 : 210;
    const sy = expr === 'caught' ? 98 : 88;
    ctx.moveTo(sx, sy - 16);
    ctx.quadraticCurveTo(sx + 10, sy + 2, sx, sy + 10);
    ctx.quadraticCurveTo(sx - 10, sy + 2, sx, sy - 16);
    ctx.fill();
  }
}

interface NpcSpawnDef {
  id: string;
  role: NpcRole;
  districtId: string;
  districtLabel: string;
  squadId?: string;
  gangName?: string;
  isLeader?: boolean;
  nickname?: string;
  squadOffset?: { x: number; z: number };
  squadSlot?: number;
  behavior: MoneyBehavior;
  moneyKopecks: number;
  waypoints: { x: number; z: number }[];
  coatColor: number;
  coatTrimColor: number;
  pantsColor: number;
  hasPantStripes: boolean;
  pantStripeColor: number;
  hatStyle: HatStyle;
  hatColor: number;
  scarfColor: number | null;
  bootColor: number;
  skinTone: string;
  hairColor: string;
  scale: number;
}

const NPC_SPAWNS: NpcSpawnDef[] = [
  // Right around Универсам courtyard — 4 totally unique looks!
  {
    id: 'npc_uni_1',
    role: 'chushpan',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    behavior: 'lie_no_money',
    moneyKopecks: 150,
    waypoints: [
      { x: -6, z: 16 },
      { x: 10, z: 16 },
      { x: 14, z: 26 },
      { x: -10, z: 26 },
    ],
    coatColor: 0xb8863c, // warm mustard winter parka!
    coatTrimColor: 0x6e4e20,
    pantsColor: 0x3b587a, // blue faded jeans!
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'none', // curly/messy brown hair, no hat!
    hatColor: 0x4d3422,
    scarfColor: 0x2f4d3a, // dark green scarf
    bootColor: 0x5c3c24, // brown leather boots
    skinTone: '#ecc8ab',
    hairColor: '#4d3422',
    scale: 0.96,
  },
  {
    id: 'npc_uni_2',
    role: 'patsan',
    nickname: 'Борзый',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 19, z: 14 },
      { x: 24, z: -4 },
      { x: 22, z: -18 },
      { x: 14, z: 18 },
    ],
    coatColor: 0x8f282e, // bright Soviet burgundy олимпийка!
    coatTrimColor: 0x1d2026,
    pantsColor: 0x1b2230,
    hasPantStripes: true,
    pantStripeColor: 0xf2f5f8,
    hatStyle: 'flatcap', // iconic кепка-восьмиклинка!
    hatColor: 0x30363e,
    scarfColor: 0xd0c6b4,
    bootColor: 0xd8dde2, // white sneakers!
    skinTone: '#dfb697',
    hairColor: '#251c16',
    scale: 1.05,
  },
  {
    id: 'npc_uni_3',
    role: 'chushpan',
    districtId: 'universam',
    districtLabel: 'с соседнего двора',
    behavior: 'give_honestly',
    moneyKopecks: 85,
    waypoints: [
      { x: -20, z: -14 },
      { x: -18, z: 18 },
      { x: -4, z: 32 },
    ],
    coatColor: 0x4f7872, // teal quilted jacket
    coatTrimColor: 0x2c4240,
    pantsColor: 0x62666b, // light grey wool pants
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie', // knitted grey beanie
    hatColor: 0xa4acb4,
    scarfColor: 0x9c3c34, // red wool scarf
    bootColor: 0x2c2926,
    skinTone: '#f0d4bd',
    hairColor: '#75583a',
    scale: 0.94,
  },
  {
    id: 'npc_uni_4',
    role: 'chushpan',
    districtId: 'pobeda',
    districtLabel: 'с Победы',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -22, z: 44 },
      { x: 22, z: 44 },
      { x: 18, z: 36 },
      { x: -20, z: 36 },
    ],
    coatColor: 0xc2b092, // cream/tan sheepskin coat (дублёнка!)
    coatTrimColor: 0x7c684e,
    pantsColor: 0x3b3532,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'furhat', // brown fur hat (пыжиковая шапка)
    hatColor: 0x5c402c,
    scarfColor: null,
    bootColor: 0x422e20,
    skinTone: '#e6bfa0',
    hairColor: '#36271c',
    scale: 1.01,
  },
  // Avenue walkers
  {
    id: 'npc_ave_1',
    role: 'patsan',
    nickname: 'Шрам',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 42, z: 44 },
      { x: 96, z: 44 },
      { x: 96, z: 52 },
      { x: 42, z: 52 },
    ],
    coatColor: 0x285a8f, // vivid cobalt Soviet olympic jacket!
    coatTrimColor: 0xe6edf2,
    pantsColor: 0x1e2532,
    hasPantStripes: true,
    pantStripeColor: 0xd93832, // red stripes
    hatStyle: 'beanie',
    hatColor: 0x202736,
    scarfColor: 0xc83c34,
    bootColor: 0x1e2024,
    skinTone: '#dcb496',
    hairColor: '#1f1814',
    scale: 1.06,
  },
  {
    id: 'npc_ave_2',
    role: 'chushpan',
    districtId: 'school',
    districtLabel: 'со Школы №42',
    behavior: 'lie_no_money',
    moneyKopecks: 220,
    waypoints: [
      { x: -56, z: 44 },
      { x: -28, z: 44 },
      { x: -28, z: 52 },
      { x: -56, z: 52 },
    ],
    coatColor: 0x7a4b3e, // rust brick coat
    coatTrimColor: 0x472820,
    pantsColor: 0x485e78, // denim jeans
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'hood', // hood up
    hatColor: 0x7a4b3e,
    scarfColor: 0xcfa255,
    bootColor: 0x3b2c20,
    skinTone: '#ecd0ba',
    hairColor: '#6b4c30',
    scale: 0.95,
  },
  // Khadi Taktash Tunnel walkers
  {
    id: 'npc_kt_1',
    role: 'patsan',
    nickname: 'Карась',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 108, z: 76 },
      { x: 108, z: 128 },
      { x: 112, z: 128 },
      { x: 112, z: 76 },
    ],
    coatColor: 0x2c664e, // emerald tracksuit jacket
    coatTrimColor: 0x18382c,
    pantsColor: 0x1a2029,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'flatcap',
    hatColor: 0x22262e,
    scarfColor: 0x404448,
    bootColor: 0xd0d4d8,
    skinTone: '#dfbb9f',
    hairColor: '#261e18',
    scale: 1.04,
  },
  {
    id: 'npc_kt_2',
    role: 'chushpan',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    behavior: 'lie_no_money',
    moneyKopecks: 120,
    waypoints: [
      { x: 104, z: 62 },
      { x: 118, z: 62 },
      { x: 116, z: 80 },
    ],
    coatColor: 0x5f5470, // muted plum/violet jacket
    coatTrimColor: 0x393145,
    pantsColor: 0x3d4047,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'ushanka_up',
    hatColor: 0x6e6a66,
    scarfColor: 0xbcb8b0,
    bootColor: 0x282624,
    skinTone: '#e8c8ad',
    hairColor: '#4a3525',
    scale: 0.98,
  },
  // Razyezd Garages walkers
  {
    id: 'npc_rz_1',
    role: 'patsan',
    nickname: 'Рыжий',
    districtId: 'razyezd',
    districtLabel: 'с Разъезда',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -102, z: -74 },
      { x: -102, z: -116 },
      { x: -112, z: -116 },
      { x: -112, z: -74 },
    ],
    coatColor: 0xb05c2c, // burnt orange vintage windbreaker!
    coatTrimColor: 0x26282e,
    pantsColor: 0x1b2230,
    hasPantStripes: true,
    pantStripeColor: 0xf2f4f6,
    hatStyle: 'none',
    hatColor: 0x281e18,
    scarfColor: 0x22262e,
    bootColor: 0x24211e,
    skinTone: '#dab394',
    hairColor: '#221a15',
    scale: 1.07,
  },
  {
    id: 'npc_rz_2',
    role: 'chushpan',
    districtId: 'razyezd',
    districtLabel: 'с Разъезда',
    behavior: 'give_honestly',
    moneyKopecks: 300,
    waypoints: [
      { x: -86, z: -60 },
      { x: -118, z: -60 },
      { x: -104, z: -78 },
    ],
    coatColor: 0x627350, // Soviet olive-green telogreyka
    coatTrimColor: 0x3b4530,
    pantsColor: 0x454038,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'ushanka_down',
    hatColor: 0x4a3d33,
    scarfColor: null,
    bootColor: 0x4a3322,
    skinTone: '#ebd0b8',
    hairColor: '#54402d',
    scale: 1.0,
  },
  // DK & Plaza walkers
  {
    id: 'npc_dk_1',
    role: 'chushpan',
    districtId: 'dk',
    districtLabel: 'с ДК',
    behavior: 'lie_no_money',
    moneyKopecks: 200,
    waypoints: [
      { x: 92, z: -78 },
      { x: 124, z: -78 },
      { x: 124, z: -68 },
      { x: 92, z: -68 },
    ],
    coatColor: 0x8e867c, // light wool overcoat
    coatTrimColor: 0x54504a,
    pantsColor: 0x2b3038,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'furhat',
    hatColor: 0x302e2c,
    scarfColor: 0x3c5270,
    bootColor: 0x242120,
    skinTone: '#e6c3a8',
    hairColor: '#3a2b20',
    scale: 0.97,
  },
  {
    id: 'npc_dk_2',
    role: 'patsan',
    nickname: 'Север',
    districtId: 'dk',
    districtLabel: 'с ДК',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 98, z: -88 },
      { x: 118, z: -88 },
      { x: 108, z: -72 },
    ],
    coatColor: 0x6c2848, // deep raspberry/wine olympic jacket
    coatTrimColor: 0xe8ecf0,
    pantsColor: 0x1a202c,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'beanie',
    hatColor: 0x6c2848,
    scarfColor: 0xd8d0c4,
    bootColor: 0xdce2e8,
    skinTone: '#e0ba9c',
    hairColor: '#241b16',
    scale: 1.03,
  },
  // Cinema Pobeda
  {
    id: 'npc_cin_1',
    role: 'chushpan',
    districtId: 'pobeda',
    districtLabel: 'с Победы',
    behavior: 'give_honestly',
    moneyKopecks: 110,
    waypoints: [
      { x: -94, z: 22 },
      { x: -94, z: 50 },
      { x: -80, z: 50 },
      { x: -80, z: 22 },
    ],
    coatColor: 0x3f6478, // faded denim jacket with fleece
    coatTrimColor: 0xd4cfc4,
    pantsColor: 0x5c5850,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'none',
    hatColor: 0x8a6a42, // blonde/light brown hair!
    scarfColor: 0xa64036,
    bootColor: 0x523622,
    skinTone: '#f2d6be',
    hairColor: '#8a6a42',
    scale: 0.96,
  },
  // School 42
  {
    id: 'npc_sch_1',
    role: 'chushpan',
    districtId: 'school',
    districtLabel: 'со Школы №42',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -84, z: 86 },
      { x: -108, z: 86 },
      { x: -108, z: 98 },
      { x: -84, z: 98 },
    ],
    coatColor: 0x736246, // warm brown school coat
    coatTrimColor: 0x453a28,
    pantsColor: 0x3b4e63,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0xc29238, // mustard knit beanie!
    scarfColor: 0x3b4e63,
    bootColor: 0x302620,
    skinTone: '#e6c4a9',
    hairColor: '#3a2b20',
    scale: 0.93,
  },
  {
    id: 'npc_sch_2',
    role: 'chushpan',
    districtId: 'school',
    districtLabel: 'со Школы №42',
    behavior: 'lie_no_money',
    moneyKopecks: 175,
    waypoints: [
      { x: -72, z: 68 },
      { x: -72, z: 108 },
      { x: -64, z: 108 },
      { x: -64, z: 68 },
    ],
    coatColor: 0x9e4b3c, // muted terracotta jacket
    coatTrimColor: 0x5c2b22,
    pantsColor: 0x484a4f,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'hood',
    hatColor: 0x9e4b3c,
    scarfColor: 0xdbd4c4,
    bootColor: 0x2a2726,
    skinTone: '#e8c8af',
    hairColor: '#523b28',
    scale: 0.95,
  },
  // River embankment
  {
    id: 'npc_riv_1',
    role: 'chushpan',
    districtId: 'river',
    districtLabel: 'с Набережной',
    behavior: 'give_honestly',
    moneyKopecks: 60,
    waypoints: [
      { x: -30, z: -162 },
      { x: 30, z: -162 },
    ],
    coatColor: 0x4a5268,
    coatTrimColor: 0xd0cbc0,
    pantsColor: 0x3b3530,
    hasPantStripes: false,
    pantStripeColor: 0xffffff,
    hatStyle: 'ushanka_up',
    hatColor: 0x5e4a3b,
    scarfColor: 0x7c3230,
    bootColor: 0x4d3422,
    skinTone: '#e9ccb4',
    hairColor: '#483424',
    scale: 1.02,
  },
  // Extra patsan spawns so street gang guys appear frequently across every area!
  {
    id: 'npc_uni_5',
    role: 'patsan',
    nickname: 'Гвоздь',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -12, z: 12 },
      { x: 6, z: 10 },
      { x: 8, z: 22 },
      { x: -14, z: 22 },
    ],
    coatColor: 0x263244, // dark navy Soviet bomber
    coatTrimColor: 0xe6e8ec,
    pantsColor: 0x1e2228,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0x181c24,
    scarfColor: 0x7c848e,
    bootColor: 0xd8dce0,
    skinTone: '#e2b89a',
    hairColor: '#211914',
    scale: 1.06,
  },
  {
    id: 'npc_uni_6',
    role: 'patsan',
    nickname: 'Кислый',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 4, z: 32 },
      { x: 24, z: 32 },
      { x: 20, z: 18 },
      { x: 6, z: 20 },
    ],
    coatColor: 0x4b5842, // khaki varsity windbreaker
    coatTrimColor: 0xc8c0ae,
    pantsColor: 0x1b2028,
    hasPantStripes: true,
    pantStripeColor: 0xefd864, // retro yellow stripes!
    hatStyle: 'flatcap',
    hatColor: 0x2b2d30,
    scarfColor: 0x282b30,
    bootColor: 0x242220,
    skinTone: '#dab498',
    hairColor: '#2e2219',
    scale: 1.04,
  },
  {
    id: 'npc_ave_3',
    role: 'patsan',
    nickname: 'Череп',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -16, z: 48 },
      { x: 48, z: 48 },
      { x: 48, z: 54 },
      { x: -16, z: 54 },
    ],
    coatColor: 0x99342c, // crimson zip track jacket
    coatTrimColor: 0x22262e,
    pantsColor: 0x222730,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'ushanka_up',
    hatColor: 0x2c2824,
    scarfColor: 0xdad4c8,
    bootColor: 0xe0e4e8,
    skinTone: '#e5be9e',
    hairColor: '#1f1814',
    scale: 1.05,
  },
  {
    id: 'npc_kt_3',
    role: 'patsan',
    nickname: 'Зверь',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 102, z: 82 },
      { x: 118, z: 82 },
      { x: 118, z: 116 },
      { x: 102, z: 116 },
    ],
    coatColor: 0x20242c, // classic black leather-look jacket
    coatTrimColor: 0x808892,
    pantsColor: 0x1c2230,
    hasPantStripes: true,
    pantStripeColor: 0xd93832,
    hatStyle: 'none',
    hatColor: 0x1d1612,
    scarfColor: 0x3b424c,
    bootColor: 0x1d1b19,
    skinTone: '#dbb394',
    hairColor: '#1d1612',
    scale: 1.08,
  },
  {
    id: 'npc_rz_3',
    role: 'patsan',
    nickname: 'Шмель',
    districtId: 'razyezd',
    districtLabel: 'с Разъезда',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -94, z: -64 },
      { x: -120, z: -84 },
      { x: -96, z: -102 },
    ],
    coatColor: 0x3c526b, // slate blue track jacket
    coatTrimColor: 0xe6eaf0,
    pantsColor: 0x1c2028,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'beanie',
    hatColor: 0x8c282e,
    scarfColor: 0x222428,
    bootColor: 0x262220,
    skinTone: '#e6c0a2',
    hairColor: '#36261b',
    scale: 1.03,
  },
  {
    id: 'npc_cin_2',
    role: 'patsan',
    nickname: 'Кастет',
    districtId: 'pobeda',
    districtLabel: 'с Победы',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -86, z: 32 },
      { x: -64, z: 42 },
      { x: -78, z: 54 },
    ],
    coatColor: 0x5c362e, // brown aviator bomber
    coatTrimColor: 0xc2b29c,
    pantsColor: 0x1c222e,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'flatcap',
    hatColor: 0x363432,
    scarfColor: 0x9c3230,
    bootColor: 0x2c231c,
    skinTone: '#dfc0a4',
    hairColor: '#2a201a',
    scale: 1.05,
  },
  {
    id: 'npc_sch_3',
    role: 'patsan',
    nickname: 'Косой',
    districtId: 'school',
    districtLabel: 'со Школы №42',
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -96, z: 72 },
      { x: -74, z: 78 },
      { x: -90, z: 102 },
    ],
    coatColor: 0x3b6e68, // teal/pine olympic jacket
    coatTrimColor: 0xecf0f2,
    pantsColor: 0x1e2430,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'furhat',
    hatColor: 0x42332a,
    scarfColor: null,
    bootColor: 0xd0d4d8,
    skinTone: '#e8c4a6',
    hairColor: '#36271c',
    scale: 1.02,
  },
  // ==== ROAMING GANG SQUAD: УНИВЕРСАМ (1 Старший + 3 пацана толпой!) ====
  {
    id: 'sq_uni_lead',
    role: 'patsan',
    nickname: 'Бульдог',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    squadId: 'universam',
    gangName: 'Универсам',
    isLeader: true,
    squadOffset: { x: 0, z: 0 },
    squadSlot: 0,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 2, z: 12 },
      { x: 16, z: 14 },
      { x: 14, z: 28 },
      { x: -8, z: 24 },
    ],
    coatColor: 0x1b1e24, // black leather leader coat
    coatTrimColor: 0xb8b0a0,
    pantsColor: 0x181c22,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'furhat',
    hatColor: 0x2a2420,
    scarfColor: 0x8f2428,
    bootColor: 0x1c1a18,
    skinTone: '#dbb496',
    hairColor: '#1f1814',
    scale: 1.1,
  },
  {
    id: 'sq_uni_m1',
    role: 'patsan',
    nickname: 'Зима',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    squadId: 'universam',
    gangName: 'Универсам',
    squadOffset: { x: -1.5, z: -1.2 },
    squadSlot: 1,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 0, z: 11 }],
    coatColor: 0x2c4b73,
    coatTrimColor: 0xdce4ee,
    pantsColor: 0x1b2230,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'beanie',
    hatColor: 0x1e283a,
    scarfColor: null,
    bootColor: 0xd8dce0,
    skinTone: '#e5c1a4',
    hairColor: '#2c2118',
    scale: 1.03,
  },
  {
    id: 'sq_uni_m2',
    role: 'patsan',
    nickname: 'Кабан',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    squadId: 'universam',
    gangName: 'Универсам',
    squadOffset: { x: 1.5, z: -1.2 },
    squadSlot: 2,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 3, z: 11 }],
    coatColor: 0x7c2a2c,
    coatTrimColor: 0xe6e6e6,
    pantsColor: 0x1d222a,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'flatcap',
    hatColor: 0x2b2d30,
    scarfColor: 0xc2bcb0,
    bootColor: 0x262422,
    skinTone: '#dfb89b',
    hairColor: '#211914',
    scale: 1.05,
  },
  {
    id: 'sq_uni_m3',
    role: 'patsan',
    nickname: 'Чиж',
    districtId: 'universam',
    districtLabel: 'с Универсама',
    squadId: 'universam',
    gangName: 'Универсам',
    squadOffset: { x: 0.2, z: -2.5 },
    squadSlot: 3,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 2, z: 9 }],
    coatColor: 0x3b483a,
    coatTrimColor: 0xaab0a4,
    pantsColor: 0x1c2026,
    hasPantStripes: true,
    pantStripeColor: 0xe6c85c,
    hatStyle: 'ushanka_up',
    hatColor: 0x3a322c,
    scarfColor: 0x2a2d30,
    bootColor: 0x22201e,
    skinTone: '#e2bc9f',
    hairColor: '#36271d',
    scale: 1.01,
  },
  // ==== ROAMING GANG SQUAD: ХАДИ ТАКТАШ ====
  {
    id: 'sq_kt_lead',
    role: 'patsan',
    nickname: 'Волк',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    squadId: 'khadi_taktash',
    gangName: 'Хади Такташ',
    isLeader: true,
    squadOffset: { x: 0, z: 0 },
    squadSlot: 0,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 108, z: 72 },
      { x: 108, z: 118 },
      { x: 115, z: 116 },
      { x: 114, z: 72 },
    ],
    coatColor: 0x5c1e24,
    coatTrimColor: 0xd0c4b8,
    pantsColor: 0x16191e,
    hasPantStripes: true,
    pantStripeColor: 0xd93832,
    hatStyle: 'flatcap',
    hatColor: 0x1c1e22,
    scarfColor: 0x282626,
    bootColor: 0x1a1816,
    skinTone: '#d9b192',
    hairColor: '#1b1410',
    scale: 1.11,
  },
  {
    id: 'sq_kt_m1',
    role: 'patsan',
    nickname: 'Тайга',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    squadId: 'khadi_taktash',
    gangName: 'Хади Такташ',
    squadOffset: { x: -1.5, z: -1.2 },
    squadSlot: 1,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 106, z: 70 }],
    coatColor: 0x243a32,
    coatTrimColor: 0xecf0f2,
    pantsColor: 0x1a2028,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0x1d2420,
    scarfColor: 0x99322e,
    bootColor: 0xd4d8dc,
    skinTone: '#e2ba9d',
    hairColor: '#251c16',
    scale: 1.04,
  },
  {
    id: 'sq_kt_m2',
    role: 'patsan',
    nickname: 'Жора',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    squadId: 'khadi_taktash',
    gangName: 'Хади Такташ',
    squadOffset: { x: 1.5, z: -1.2 },
    squadSlot: 2,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 110, z: 70 }],
    coatColor: 0x3b3532,
    coatTrimColor: 0xc2b8a8,
    pantsColor: 0x1b1e24,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'none',
    hatColor: 0x221a14,
    scarfColor: null,
    bootColor: 0x22201e,
    skinTone: '#e4be9f',
    hairColor: '#221a14',
    scale: 1.06,
  },
  {
    id: 'sq_kt_m3',
    role: 'patsan',
    nickname: 'Крюк',
    districtId: 'khadi_taktash',
    districtLabel: 'с Хади Такташа',
    squadId: 'khadi_taktash',
    gangName: 'Хади Такташ',
    squadOffset: { x: 0.1, z: -2.4 },
    squadSlot: 3,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 108, z: 68 }],
    coatColor: 0x2a4562,
    coatTrimColor: 0xe2e8ee,
    pantsColor: 0x1b2029,
    hasPantStripes: true,
    pantStripeColor: 0xd93832,
    hatStyle: 'ushanka_up',
    hatColor: 0x453b34,
    scarfColor: 0x242830,
    bootColor: 0x22201e,
    skinTone: '#dcb698',
    hairColor: '#2c2017',
    scale: 1.02,
  },
  // ==== ROAMING GANG SQUAD: РАЗЪЕЗД ====
  {
    id: 'sq_rz_lead',
    role: 'patsan',
    nickname: 'Топор',
    districtId: 'razyezd',
    districtLabel: 'с Разъезда',
    squadId: 'razyezd',
    gangName: 'Разъезд',
    isLeader: true,
    squadOffset: { x: 0, z: 0 },
    squadSlot: 0,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -102, z: -70 },
      { x: -116, z: -108 },
      { x: -94, z: -106 },
      { x: -92, z: -70 },
    ],
    coatColor: 0x262930,
    coatTrimColor: 0xd48e48,
    pantsColor: 0x171b22,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'furhat',
    hatColor: 0x3b2c22,
    scarfColor: 0xc27c32,
    bootColor: 0x1d1a18,
    skinTone: '#dcba9c',
    hairColor: '#1f1814',
    scale: 1.09,
  },
  {
    id: 'sq_rz_m1',
    role: 'patsan',
    nickname: 'Дизель',
    districtId: 'razyezd',
    districtLabel: 'с Разъезда',
    squadId: 'razyezd',
    gangName: 'Разъезд',
    squadOffset: { x: -1.5, z: -1.2 },
    squadSlot: 1,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -104, z: -72 }],
    coatColor: 0x8e4c28,
    coatTrimColor: 0x24282e,
    pantsColor: 0x1b202a,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0x22262e,
    scarfColor: null,
    bootColor: 0xd8dce0,
    skinTone: '#e6c2a5',
    hairColor: '#36271d',
    scale: 1.04,
  },
  {
    id: 'sq_rz_m2',
    role: 'patsan',
    nickname: 'Кот',
    districtId: 'razyezd',
    districtLabel: 'с Разъезда',
    squadId: 'razyezd',
    gangName: 'Разъезд',
    squadOffset: { x: 1.5, z: -1.2 },
    squadSlot: 2,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -100, z: -72 }],
    coatColor: 0x3c5848,
    coatTrimColor: 0xd6d2c8,
    pantsColor: 0x1b2026,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'flatcap',
    hatColor: 0x2d2e30,
    scarfColor: 0x3a3e42,
    bootColor: 0x282522,
    skinTone: '#dfb79a',
    hairColor: '#251c16',
    scale: 1.03,
  },
  {
    id: 'sq_rz_m3',
    role: 'patsan',
    nickname: 'Малой',
    districtId: 'razyezd',
    districtLabel: 'с Разъезда',
    squadId: 'razyezd',
    gangName: 'Разъезд',
    squadOffset: { x: 0.0, z: -2.5 },
    squadSlot: 3,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -102, z: -74 }],
    coatColor: 0x4b4254,
    coatTrimColor: 0xe6eaf0,
    pantsColor: 0x1c202a,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'ushanka_up',
    hatColor: 0x3e352e,
    scarfColor: 0xbcb6aa,
    bootColor: 0x22201e,
    skinTone: '#e8c6a8',
    hairColor: '#3a2b20',
    scale: 1.05,
  },
  // ==== ROAMING GANG SQUAD: ЧАЙНИКИ (ДК Ленина) ====
  {
    id: 'sq_ch_lead',
    role: 'patsan',
    nickname: 'Графин',
    districtId: 'dk',
    districtLabel: 'с ДК Ленина (Чайники)',
    squadId: 'chainiki',
    gangName: 'Чайники',
    isLeader: true,
    squadOffset: { x: 0, z: 0 },
    squadSlot: 0,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 108, z: -76 },
      { x: 96, z: -78 },
      { x: 120, z: -80 },
      { x: 108, z: -64 },
    ],
    coatColor: 0x1e3c4c,
    coatTrimColor: 0x38bdf8,
    pantsColor: 0x171b22,
    hasPantStripes: true,
    pantStripeColor: 0x38bdf8,
    hatStyle: 'flatcap',
    hatColor: 0x1d2630,
    scarfColor: 0x285672,
    bootColor: 0x1a1816,
    skinTone: '#deb89a',
    hairColor: '#1f1814',
    scale: 1.1,
  },
  {
    id: 'sq_ch_m1',
    role: 'patsan',
    nickname: 'Самовар',
    districtId: 'dk',
    districtLabel: 'с ДК Ленина (Чайники)',
    squadId: 'chainiki',
    gangName: 'Чайники',
    squadOffset: { x: -1.5, z: -1.2 },
    squadSlot: 1,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 106, z: -78 }],
    coatColor: 0x29465a,
    coatTrimColor: 0xdce4ee,
    pantsColor: 0x1b2028,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0x1f2b36,
    scarfColor: null,
    bootColor: 0xd4d8dc,
    skinTone: '#e5c1a4',
    hairColor: '#2c2118',
    scale: 1.04,
  },
  {
    id: 'sq_ch_m2',
    role: 'patsan',
    nickname: 'Свисток',
    districtId: 'dk',
    districtLabel: 'с ДК Ленина (Чайники)',
    squadId: 'chainiki',
    gangName: 'Чайники',
    squadOffset: { x: 1.5, z: -1.2 },
    squadSlot: 2,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 110, z: -78 }],
    coatColor: 0x323b44,
    coatTrimColor: 0x7dd3fc,
    pantsColor: 0x1b1e24,
    hasPantStripes: true,
    pantStripeColor: 0x38bdf8,
    hatStyle: 'ushanka_up',
    hatColor: 0x3c342e,
    scarfColor: 0x2a3f52,
    bootColor: 0x22201e,
    skinTone: '#dfb89b',
    hairColor: '#211914',
    scale: 1.03,
  },
  {
    id: 'sq_ch_m3',
    role: 'patsan',
    nickname: 'Пар',
    districtId: 'dk',
    districtLabel: 'с ДК Ленина (Чайники)',
    squadId: 'chainiki',
    gangName: 'Чайники',
    squadOffset: { x: 0.1, z: -2.4 },
    squadSlot: 3,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 108, z: -80 }],
    coatColor: 0x223846,
    coatTrimColor: 0xe2e8ee,
    pantsColor: 0x1c202a,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'none',
    hatColor: 0x241c16,
    scarfColor: null,
    bootColor: 0x22201e,
    skinTone: '#e2bc9f',
    hairColor: '#2c2017',
    scale: 1.02,
  },
  // ==== ROAMING GANG SQUAD: ДОМ БЫТА (Кинотеатр «Победа») ====
  {
    id: 'sq_db_lead',
    role: 'patsan',
    nickname: 'Портной',
    districtId: 'pobeda',
    districtLabel: 'с Дома Быта',
    squadId: 'dom_byta',
    gangName: 'Дом Быта',
    isLeader: true,
    squadOffset: { x: 0, z: 0 },
    squadSlot: 0,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -86, z: 36 },
      { x: -74, z: 30 },
      { x: -74, z: 42 },
      { x: -92, z: 40 },
    ],
    coatColor: 0x2a4032,
    coatTrimColor: 0x4ade80,
    pantsColor: 0x161a1e,
    hasPantStripes: true,
    pantStripeColor: 0x4ade80,
    hatStyle: 'furhat',
    hatColor: 0x2c2620,
    scarfColor: 0x2c6044,
    bootColor: 0x1a1816,
    skinTone: '#d9b192',
    hairColor: '#1b1410',
    scale: 1.1,
  },
  {
    id: 'sq_db_m1',
    role: 'patsan',
    nickname: 'Утюг',
    districtId: 'pobeda',
    districtLabel: 'с Дома Быта',
    squadId: 'dom_byta',
    gangName: 'Дом Быта',
    squadOffset: { x: -1.5, z: -1.2 },
    squadSlot: 1,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -88, z: 34 }],
    coatColor: 0x344a3c,
    coatTrimColor: 0xd8ece0,
    pantsColor: 0x1a2028,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0x1f2822,
    scarfColor: null,
    bootColor: 0xd4d8dc,
    skinTone: '#e2ba9d',
    hairColor: '#251c16',
    scale: 1.05,
  },
  {
    id: 'sq_db_m2',
    role: 'patsan',
    nickname: 'Шпулька',
    districtId: 'pobeda',
    districtLabel: 'с Дома Быта',
    squadId: 'dom_byta',
    gangName: 'Дом Быта',
    squadOffset: { x: 1.5, z: -1.2 },
    squadSlot: 2,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -84, z: 34 }],
    coatColor: 0x423a32,
    coatTrimColor: 0x86efac,
    pantsColor: 0x1b1e24,
    hasPantStripes: true,
    pantStripeColor: 0x4ade80,
    hatStyle: 'flatcap',
    hatColor: 0x2b2d30,
    scarfColor: 0x32463a,
    bootColor: 0x22201e,
    skinTone: '#e4be9f',
    hairColor: '#221a14',
    scale: 1.02,
  },
  {
    id: 'sq_db_m3',
    role: 'patsan',
    nickname: 'Мастер',
    districtId: 'pobeda',
    districtLabel: 'с Дома Быта',
    squadId: 'dom_byta',
    gangName: 'Дом Быта',
    squadOffset: { x: 0.1, z: -2.4 },
    squadSlot: 3,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -86, z: 32 }],
    coatColor: 0x2a362e,
    coatTrimColor: 0xe2e8ee,
    pantsColor: 0x1b2029,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'ushanka_up',
    hatColor: 0x403830,
    scarfColor: null,
    bootColor: 0x22201e,
    skinTone: '#dcb698',
    hairColor: '#2c2017',
    scale: 1.03,
  },
  // ==== ROAMING GANG SQUAD: СОВЕТСКИЕ (Школа №42) ====
  {
    id: 'sq_sv_lead',
    role: 'patsan',
    nickname: 'Комиссар',
    districtId: 'school',
    districtLabel: 'с Советских (Школа №42)',
    squadId: 'sovetskie',
    gangName: 'Советские',
    isLeader: true,
    squadOffset: { x: 0, z: 0 },
    squadSlot: 0,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: -64, z: 96 },
      { x: -64, z: 118 },
      { x: -72, z: 112 },
      { x: -62, z: 84 },
    ],
    coatColor: 0x3b284e,
    coatTrimColor: 0xc084fc,
    pantsColor: 0x171922,
    hasPantStripes: true,
    pantStripeColor: 0xc084fc,
    hatStyle: 'furhat',
    hatColor: 0x2c2430,
    scarfColor: 0x6b21a8,
    bootColor: 0x1a1816,
    skinTone: '#dcba9c',
    hairColor: '#1f1814',
    scale: 1.1,
  },
  {
    id: 'sq_sv_m1',
    role: 'patsan',
    nickname: 'Знамя',
    districtId: 'school',
    districtLabel: 'с Советских (Школа №42)',
    squadId: 'sovetskie',
    gangName: 'Советские',
    squadOffset: { x: -1.5, z: -1.2 },
    squadSlot: 1,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -66, z: 94 }],
    coatColor: 0x453258,
    coatTrimColor: 0xe6eaf0,
    pantsColor: 0x1b202a,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0x282032,
    scarfColor: null,
    bootColor: 0xd8dce0,
    skinTone: '#e6c2a5',
    hairColor: '#36271d',
    scale: 1.04,
  },
  {
    id: 'sq_sv_m2',
    role: 'patsan',
    nickname: 'Ротный',
    districtId: 'school',
    districtLabel: 'с Советских (Школа №42)',
    squadId: 'sovetskie',
    gangName: 'Советские',
    squadOffset: { x: 1.5, z: -1.2 },
    squadSlot: 2,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -62, z: 94 }],
    coatColor: 0x2f2838,
    coatTrimColor: 0xd8b4fe,
    pantsColor: 0x1b2026,
    hasPantStripes: true,
    pantStripeColor: 0xc084fc,
    hatStyle: 'flatcap',
    hatColor: 0x2d2e30,
    scarfColor: 0x4c2864,
    bootColor: 0x282522,
    skinTone: '#dfb79a',
    hairColor: '#251c16',
    scale: 1.03,
  },
  {
    id: 'sq_sv_m3',
    role: 'patsan',
    nickname: 'Гимнаст',
    districtId: 'school',
    districtLabel: 'с Советских (Школа №42)',
    squadId: 'sovetskie',
    gangName: 'Советские',
    squadOffset: { x: 0.0, z: -2.5 },
    squadSlot: 3,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -64, z: 92 }],
    coatColor: 0x383244,
    coatTrimColor: 0xe6eaf0,
    pantsColor: 0x1c202a,
    hasPantStripes: true,
    pantStripeColor: 0xf4f6f8,
    hatStyle: 'ushanka_up',
    hatColor: 0x3e352e,
    scarfColor: 0xbcb6aa,
    bootColor: 0x22201e,
    skinTone: '#e8c6a8',
    hairColor: '#3a2b20',
    scale: 1.02,
  },
  // ==== ROAMING GANG SQUAD: ТЯП-ЛЯП (Набережная Казанки) ====
  {
    id: 'sq_tl_lead',
    role: 'patsan',
    nickname: 'Хан',
    districtId: 'river',
    districtLabel: 'с Набережной (Тяп-Ляп)',
    squadId: 'tyap_lyap',
    gangName: 'Тяп-Ляп',
    isLeader: true,
    squadOffset: { x: 0, z: 0 },
    squadSlot: 0,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [
      { x: 0, z: -162 },
      { x: 24, z: -162 },
      { x: 0, z: -166 },
      { x: -24, z: -162 },
    ],
    coatColor: 0x1c1e24,
    coatTrimColor: 0xf43f5e,
    pantsColor: 0x16191e,
    hasPantStripes: true,
    pantStripeColor: 0xf43f5e,
    hatStyle: 'furhat',
    hatColor: 0x241c1a,
    scarfColor: 0x9f1239,
    bootColor: 0x181614,
    skinTone: '#d9b192',
    hairColor: '#1a1410',
    scale: 1.12,
  },
  {
    id: 'sq_tl_m1',
    role: 'patsan',
    nickname: 'Гайка',
    districtId: 'river',
    districtLabel: 'с Набережной (Тяп-Ляп)',
    squadId: 'tyap_lyap',
    gangName: 'Тяп-Ляп',
    squadOffset: { x: -1.5, z: -1.2 },
    squadSlot: 1,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: -2, z: -164 }],
    coatColor: 0x4c1d28,
    coatTrimColor: 0xfda4af,
    pantsColor: 0x1a2028,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'beanie',
    hatColor: 0x22161c,
    scarfColor: null,
    bootColor: 0xd4d8dc,
    skinTone: '#e2ba9d',
    hairColor: '#251c16',
    scale: 1.05,
  },
  {
    id: 'sq_tl_m2',
    role: 'patsan',
    nickname: 'Кулак',
    districtId: 'river',
    districtLabel: 'с Набережной (Тяп-Ляп)',
    squadId: 'tyap_lyap',
    gangName: 'Тяп-Ляп',
    squadOffset: { x: 1.5, z: -1.2 },
    squadSlot: 2,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 2, z: -164 }],
    coatColor: 0x282b32,
    coatTrimColor: 0xf43f5e,
    pantsColor: 0x1b1e24,
    hasPantStripes: true,
    pantStripeColor: 0xf43f5e,
    hatStyle: 'flatcap',
    hatColor: 0x24262a,
    scarfColor: 0x881337,
    bootColor: 0x22201e,
    skinTone: '#e4be9f',
    hairColor: '#221a14',
    scale: 1.06,
  },
  {
    id: 'sq_tl_m3',
    role: 'patsan',
    nickname: 'Молот',
    districtId: 'river',
    districtLabel: 'с Набережной (Тяп-Ляп)',
    squadId: 'tyap_lyap',
    gangName: 'Тяп-Ляп',
    squadOffset: { x: 0.1, z: -2.4 },
    squadSlot: 3,
    behavior: 'actually_empty',
    moneyKopecks: 0,
    waypoints: [{ x: 0, z: -166 }],
    coatColor: 0x3b242a,
    coatTrimColor: 0xe2e8ee,
    pantsColor: 0x1b2029,
    hasPantStripes: true,
    pantStripeColor: 0xffffff,
    hatStyle: 'ushanka_up',
    hatColor: 0x453b34,
    scarfColor: null,
    bootColor: 0x22201e,
    skinTone: '#dcb698',
    hairColor: '#2c2017',
    scale: 1.04,
  },
];

// Reusable math helpers for zero GC during ragdoll simulation
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDown = new THREE.Vector3(0, -1, 0);
const _vRight = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _invTorsoQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();
const _limbDir = new THREE.Vector3();

function aimBoneLocal(
  boneGroup: THREE.Group,
  parentWorldQuatInv: THREE.Quaternion,
  fromPos: THREE.Vector3,
  toPos: THREE.Vector3,
) {
  _limbDir.subVectors(toPos, fromPos);
  const len = _limbDir.length();
  if (len < 0.001) return;
  _limbDir.multiplyScalar(1 / len);
  // Convert world direction into parent's local frame
  _limbDir.applyQuaternion(parentWorldQuatInv).normalize();
  // Local limbs extend straight down (-Y)
  _targetQuat.setFromUnitVectors(_vDown, _limbDir);
  boneGroup.quaternion.copy(_targetQuat);
}

function createNicknameSprite(
  nickname: string,
  isLeader: boolean,
  gangName: string | null,
): { sprite: THREE.Sprite; texture: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  const label = nickname.toUpperCase();
  const sub = isLeader ? 'СТАРШИЙ' : gangName ? gangName.toUpperCase() : null;

  ctx.font = '700 48px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mainW = ctx.measureText(label).width;

  let subW = 0;
  if (sub) {
    ctx.font = '600 22px system-ui, -apple-system, "Segoe UI", sans-serif';
    subW = ctx.measureText(sub).width;
  }

  const plateW = Math.min(488, Math.max(mainW, subW) + 56);
  const plateH = sub ? 94 : 68;
  const px = (c.width - plateW) / 2;
  const py = (c.height - plateH) / 2;

  // Compact dark Soviet placard backdrop for high legibility against bright snow
  ctx.fillStyle = isLeader ? 'rgba(18, 13, 8, 0.84)' : 'rgba(11, 15, 22, 0.78)';
  ctx.strokeStyle = isLeader
    ? 'rgba(240, 188, 96, 0.92)'
    : gangName
      ? 'rgba(218, 168, 106, 0.68)'
      : 'rgba(214, 226, 238, 0.52)';
  ctx.lineWidth = isLeader ? 3.5 : 2.5;

  const r = 10;
  ctx.beginPath();
  ctx.moveTo(px + r, py);
  ctx.lineTo(px + plateW - r, py);
  ctx.quadraticCurveTo(px + plateW, py, px + plateW, py + r);
  ctx.lineTo(px + plateW, py + plateH - r);
  ctx.quadraticCurveTo(px + plateW, py + plateH, px + plateW - r, py + plateH);
  ctx.lineTo(px + r, py + plateH);
  ctx.quadraticCurveTo(px, py + plateH, px, py + plateH - r);
  ctx.lineTo(px, py + r);
  ctx.quadraticCurveTo(px, py, px + r, py);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (sub) {
    ctx.font = '600 20px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = isLeader ? '#f2c16b' : '#c9d6e2';
    ctx.fillText(sub, c.width / 2, py + 22);

    ctx.font = '700 46px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = isLeader ? '#ffe1a6' : '#f4f7fb';
    ctx.fillText(label, c.width / 2, py + 60);
  } else {
    ctx.font = '700 46px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#f4f7fb';
    ctx.fillText(label, c.width / 2, c.height / 2 + 2);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.48, 0.37, 1);
  sprite.position.set(0, 0.58, 0);
  sprite.renderOrder = 2;
  return { sprite, texture };
}

function drawSpeechBubbleCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  isLeaderSpeech: boolean,
) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const fontSize = isLeaderSpeech ? 30 : 27;
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Wrap cleanly into max 2 lines
  const maxTextW = 540;
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxTextW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 2);

  let widest = 0;
  for (const ln of shown) {
    widest = Math.max(widest, ctx.measureText(ln).width);
  }
  const padX = 34;
  const lineH = fontSize + 10;
  const boxW = Math.min(canvas.width - 24, Math.max(150, widest + padX * 2));
  const boxH = shown.length * lineH + 28;
  const bx = (canvas.width - boxW) / 2;
  const by = (canvas.height - 20 - boxH) / 2;
  const r = 18;

  ctx.fillStyle = isLeaderSpeech ? 'rgba(22, 15, 8, 0.92)' : 'rgba(12, 18, 28, 0.88)';
  ctx.strokeStyle = isLeaderSpeech ? 'rgba(245, 194, 96, 0.96)' : 'rgba(168, 196, 224, 0.82)';
  ctx.lineWidth = isLeaderSpeech ? 4 : 3;

  ctx.beginPath();
  ctx.moveTo(bx + r, by);
  ctx.lineTo(bx + boxW - r, by);
  ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + r);
  ctx.lineTo(bx + boxW, by + boxH - r);
  ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - r, by + boxH);
  ctx.lineTo(canvas.width / 2 + 12, by + boxH);
  ctx.lineTo(canvas.width / 2, by + boxH + 16);
  ctx.lineTo(canvas.width / 2 - 12, by + boxH);
  ctx.lineTo(bx + r, by + boxH);
  ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - r);
  ctx.lineTo(bx, by + r);
  ctx.quadraticCurveTo(bx, by, bx + r, by);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isLeaderSpeech ? '#ffe7ad' : '#f4f8fc';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 4;
  const startY = by + boxH / 2 - ((shown.length - 1) * lineH) / 2 + 1;
  shown.forEach((ln, i) => {
    ctx.fillText(ln, canvas.width / 2, startY + i * lineH);
  });
}

export function createNpcs(textures: TextureLibrary): {
  group: THREE.Group;
  npcs: NpcEntity[];
  spawnRaidFighter: (gangId: GangId, x: number, z: number, seq: number) => NpcEntity;
  removeExtraRaiders: () => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const npcs: NpcEntity[] = [];
  const sharedGeos: THREE.BufferGeometry[] = [];
  const sharedMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    sharedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    sharedMats.push(m);
    return m;
  };

  const bloodTex = createBloodPuddleTexture();
  const bloodPuddleGeo = trackGeo(new THREE.PlaneGeometry(1.35, 1.15));

  // Shared body geometry templates
  const headGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.27, 0.24));
  const beanieGeo = trackGeo(new THREE.CylinderGeometry(0.132, 0.14, 0.125, 12));
  const beanieCuffGeo = trackGeo(new THREE.CylinderGeometry(0.142, 0.144, 0.045, 12));
  const flatcapTopGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.135, 0.065, 12));
  const flatcapVisorGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.022, 0.12));
  const ushankaTopGeo = trackGeo(new THREE.BoxGeometry(0.275, 0.125, 0.275));
  const ushankaFlapDownGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.17, 0.145));
  const ushankaFlapUpGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.1, 0.15));
  const furhatGeo = trackGeo(new THREE.CylinderGeometry(0.152, 0.148, 0.145, 14));
  const hairCropGeo = trackGeo(new THREE.BoxGeometry(0.255, 0.08, 0.255));
  const hoodGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.31, 0.27));
  const chestGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.54, 0.24));
  const collarTrimGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.07, 0.26));
  const zipperGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.5, 0.014));
  const pelvisGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.2));
  const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.052, 0.28, 10));
  const elbowCapGeo = trackGeo(new THREE.SphereGeometry(0.052, 8, 8));
  const shoulderCapGeo = trackGeo(new THREE.SphereGeometry(0.068, 8, 8));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.051, 0.042, 0.26, 10));
  const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.04, 0.042, 10));
  const fistBodyGeo = trackGeo(new THREE.BoxGeometry(0.064, 0.086, 0.082));
  const knucklesGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.025, 0.084));
  const fingersGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.056, 0.074));
  const thumbGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.045, 0.026));
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.076, 0.066, 0.4, 8));
  const calfGeo = trackGeo(new THREE.CylinderGeometry(0.064, 0.05, 0.38, 8));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.105, 0.09, 0.22));
  const stripeArmGeo = trackGeo(new THREE.BoxGeometry(0.015, 0.26, 0.028));
  const stripeForearmGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.23, 0.024));
  const stripeLegGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.36, 0.024));
  const scarfGeo = trackGeo(new THREE.TorusGeometry(0.118, 0.038, 8, 16));

  const gloveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.9 }));
  const gloveDetailMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.8 }));
  const zipMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2cad2, roughness: 0.3, metalness: 0.85 }),
  );

  const buildNpc = (
    def: NpcSpawnDef,
    idx: number,
    isRaidExtra = false,
    castNpcShadow = true,
  ): NpcEntity => {
    const isPatsan = def.role === 'patsan';
    const npcMats: THREE.Material[] = [];
    const trackM = <T extends THREE.Material>(m: T): T => {
      npcMats.push(m);
      return m;
    };

    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 256;
    faceCanvas.height = 256;
    const faceTexture = new THREE.CanvasTexture(faceCanvas);
    faceTexture.colorSpace = THREE.SRGBColorSpace;

    const profile: NpcProfile = {
      id: def.id,
      role: def.role,
      districtId: def.districtId,
      districtLabel: def.districtLabel,
      squadId: def.squadId ?? null,
      gangName: def.gangName ?? null,
      isLeader: Boolean(def.isLeader),
      nickname: isPatsan ? (def.nickname ?? null) : null,
      moneyKopecks: def.moneyKopecks,
      behavior: def.behavior,
      gaveMoney: false,
      askedWhere: false,
      askedPrishit: false,
      askedMoney: false,
      jumpedCheck: false,
      hasJingled: false,
      expression: 'neutral',
      coatColor: def.coatColor,
      skinTone: def.skinTone,
      hairColor: def.hairColor,
      hp: def.isLeader ? 165 : isPatsan ? 125 : 100,
      maxHp: def.isLeader ? 165 : isPatsan ? 125 : 100,
      knockedOut: false,
      bruises: 0,
      scratches: 0,
      noseBleed: false,
      mouthBleed: false,
      stompCount: 0,
      bleedLevel: 0,
      // Give each gang 1-2 suspicious low-trust members so exile («отшивание») is playable right away!
      trust: def.isLeader
        ? 96
        : isPatsan
          ? (def.id.endsWith('_m1') || def.id.endsWith('_p1') ? 14 : Math.floor(52 + Math.random() * 40))
          : 0,
      exiled: false,
      hospitalized: false,
    };
    paintNpcFace(faceCanvas, profile);
    faceTexture.needsUpdate = true;

    const skinSideMat = trackM(new THREE.MeshStandardMaterial({ color: def.skinTone, roughness: 0.78 }));
    const hairTopMat = trackM(new THREE.MeshStandardMaterial({ color: def.hairColor, roughness: 0.92 }));
    const faceFrontMat = trackM(new THREE.MeshStandardMaterial({ map: faceTexture, roughness: 0.76 }));
    const coatMat = trackM(
      new THREE.MeshStandardMaterial({
        map: textures.jacketFabric,
        color: def.coatColor,
        roughness: isPatsan ? 0.56 : 0.88,
        metalness: isPatsan ? 0.08 : 0.0,
      }),
    );
    const coatTrimMat = trackM(new THREE.MeshStandardMaterial({ color: def.coatTrimColor, roughness: 0.9 }));
    const pantsMat = trackM(new THREE.MeshStandardMaterial({ color: def.pantsColor, roughness: 0.86 }));
    const pStripeMat = trackM(new THREE.MeshStandardMaterial({ color: def.pantStripeColor, roughness: 0.72 }));
    const hatMat = trackM(new THREE.MeshStandardMaterial({ color: def.hatColor, roughness: 0.92 }));
    const bootMat = trackM(new THREE.MeshStandardMaterial({ color: def.bootColor, roughness: 0.52, metalness: 0.08 }));
    const scarfMat = def.scarfColor
      ? trackM(new THREE.MeshStandardMaterial({ color: def.scarfColor, roughness: 0.94 }))
      : null;

    const root = new THREE.Group();
    const startWp = def.waypoints[0];
    root.position.set(startWp.x, groundHeightAt(startWp.x, startWp.z), startWp.z);
    root.scale.setScalar(def.scale);

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Entire torso assembly pivoted at pelvis center (y = 0.88) so ragdoll rotates the EXACT full body seamlessly!
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.88, 0);
    bodyPivot.add(torsoGroup);

    const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
    pelvis.position.set(0, 0, 0);
    torsoGroup.add(pelvis);

    const chestMesh = new THREE.Mesh(chestGeo, coatMat);
    chestMesh.position.set(0, 0.34, 0);
    chestMesh.castShadow = castNpcShadow;
    torsoGroup.add(chestMesh);

    // Distinct jacket hem/trim + zipper attached rigidly to torsoGroup
    const hem = new THREE.Mesh(collarTrimGeo, coatTrimMat);
    hem.position.set(0, 0.09, 0);
    torsoGroup.add(hem);
    const zip = new THREE.Mesh(zipperGeo, zipMat);
    zip.position.set(0, 0.34, 0.124);
    torsoGroup.add(zip);

    // Optional scarf rigidly attached to torso neck
    if (scarfMat) {
      const scarf = new THREE.Mesh(scarfGeo, scarfMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.set(0, 0.62, 0);
      torsoGroup.add(scarf);
    }

    // Head + headwear grouped together inside headGroup pivoted at the neck joint (local y=0.64 on torsoGroup)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.64, 0);
    torsoGroup.add(headGroup);

    const headMats = [skinSideMat, skinSideMat, hairTopMat, skinSideMat, faceFrontMat, hairTopMat];
    const headMesh = new THREE.Mesh(headGeo, headMats);
    headMesh.position.set(0, 0.14, 0);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // Floating overhead nickname (погоняло) for every patsan
    let nameSprite: THREE.Sprite | null = null;
    let nameTexture: THREE.CanvasTexture | null = null;
    if (isPatsan && profile.nickname) {
      const built = createNicknameSprite(profile.nickname, profile.isLeader, profile.gangName);
      nameSprite = built.sprite;
      nameTexture = built.texture;
      nameSprite.position.set(0, 2.22, 0);
      root.add(nameSprite);
    }

    // Varied 1989 headwear (7 distinct silhouettes — ALL attached to headGroup so they stay on the ragdoll!)
    if (def.hatStyle === 'beanie') {
      const b = new THREE.Mesh(beanieGeo, hatMat);
      b.position.set(0, 0.27, -0.01);
      headGroup.add(b);
      const cuff = new THREE.Mesh(beanieCuffGeo, coatTrimMat);
      cuff.position.set(0, 0.22, -0.005);
      headGroup.add(cuff);
    } else if (def.hatStyle === 'flatcap') {
      const fc = new THREE.Mesh(flatcapTopGeo, hatMat);
      fc.position.set(0, 0.29, 0.01);
      headGroup.add(fc);
      const visor = new THREE.Mesh(flatcapVisorGeo, hatMat);
      visor.position.set(0, 0.25, 0.14);
      visor.rotation.x = 0.18;
      headGroup.add(visor);
    } else if (def.hatStyle === 'ushanka_down') {
      const cap = new THREE.Mesh(ushankaTopGeo, hatMat);
      cap.position.set(0, 0.28, 0);
      headGroup.add(cap);
      [-0.145, 0.145].forEach((fx) => {
        const flap = new THREE.Mesh(ushankaFlapDownGeo, hatMat);
        flap.position.set(fx, 0.17, -0.02);
        headGroup.add(flap);
      });
    } else if (def.hatStyle === 'ushanka_up') {
      const cap = new THREE.Mesh(ushankaTopGeo, hatMat);
      cap.position.set(0, 0.28, 0);
      headGroup.add(cap);
      [-0.145, 0.145].forEach((fx) => {
        const flap = new THREE.Mesh(ushankaFlapUpGeo, coatTrimMat);
        flap.position.set(fx, 0.28, -0.01);
        headGroup.add(flap);
      });
    } else if (def.hatStyle === 'furhat') {
      const fh = new THREE.Mesh(furhatGeo, hatMat);
      fh.position.set(0, 0.29, 0);
      headGroup.add(fh);
    } else if (def.hatStyle === 'hood') {
      const hd = new THREE.Mesh(hoodGeo, hatMat);
      hd.position.set(0, 0.17, -0.05);
      headGroup.add(hd);
    } else {
      const hair = new THREE.Mesh(hairCropGeo, hairTopMat);
      hair.position.set(0, 0.28, -0.005);
      headGroup.add(hair);
    }

    // Articulated arms matching the exact shoulder/elbow/wrist fist anatomy of the player!
    // Remember NPCs face +Z, so negative X rotation swings arms forward toward +Z.
    const makeArm = (side: -1 | 1): NpcArmRig => {
      const shoulder = new THREE.Group();
      shoulder.rotation.order = 'YXZ';
      shoulder.position.set(side * 0.25, 0.54, 0);
      torsoGroup.add(shoulder);

      const cap = new THREE.Mesh(shoulderCapGeo, coatMat);
      shoulder.add(cap);

      const upper = new THREE.Mesh(upperArmGeo, coatMat);
      upper.position.y = -0.14;
      upper.castShadow = true;
      shoulder.add(upper);

      if (isPatsan) {
        const st = new THREE.Mesh(stripeArmGeo, pStripeMat);
        st.position.set(side * 0.056, -0.14, 0);
        shoulder.add(st);
      }

      // Gang-colored armband on sleeve (pre-created so chushpans can also be recruited into a gang live!)
      const bandGang = isPatsan ? resolveGangIdFromIds(def.squadId, def.districtId) : null;
      const bandColor = bandGang ? GANG_ACCENT_NUM[bandGang] : 0xe88a3a;
      const bandMat = trackM(
        new THREE.MeshStandardMaterial({
          color: bandColor,
          emissive: bandColor,
          emissiveIntensity: def.isLeader ? 0.35 : 0.16,
          roughness: 0.45,
        }),
      );
      const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.062, 0.055, 10)), bandMat);
      band.position.set(0, -0.11, 0);
      band.visible = Boolean(isPatsan && bandGang);
      shoulder.add(band);
      armbandMeshes.push(band);

      const elbow = new THREE.Group();
      elbow.rotation.order = 'YXZ';
      elbow.position.set(0, -0.27, 0);
      shoulder.add(elbow);

      const eCap = new THREE.Mesh(elbowCapGeo, coatMat);
      elbow.add(eCap);

      const forearm = new THREE.Mesh(forearmGeo, coatMat);
      forearm.position.y = -0.13;
      forearm.castShadow = true;
      elbow.add(forearm);

      if (isPatsan) {
        const st2 = new THREE.Mesh(stripeForearmGeo, pStripeMat);
        st2.position.set(side * 0.047, -0.13, 0);
        elbow.add(st2);
      }

      const cuff = new THREE.Mesh(cuffGeo, coatTrimMat);
      cuff.position.y = -0.252;
      elbow.add(cuff);

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.28, 0);
      elbow.add(wrist);

      const fist = new THREE.Mesh(fistBodyGeo, gloveMat);
      fist.position.y = -0.042;
      fist.castShadow = true;
      wrist.add(fist);

      const knuckles = new THREE.Mesh(knucklesGeo, gloveDetailMat);
      knuckles.position.set(side * 0.011, -0.08, 0);
      wrist.add(knuckles);

      const fingers = new THREE.Mesh(fingersGeo, gloveDetailMat);
      fingers.position.set(-side * 0.03, -0.045, -0.002);
      wrist.add(fingers);

      // Thumb on front-inner edge (+Z because NPC faces +Z!)
      const thumb = new THREE.Mesh(thumbGeo, gloveMat);
      thumb.position.set(-side * 0.021, -0.032, 0.036);
      thumb.rotation.x = -0.25;
      wrist.add(thumb);

      return { shoulder, elbow, wrist };
    };
    const armbandMeshes: THREE.Mesh[] = [];
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Legs attached directly to torsoGroup pelvis hips (local y=-0.04)
    const makeLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.095, -0.04, 0);
      torsoGroup.add(hip);
      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      thigh.position.y = -0.2;
      thigh.castShadow = true;
      hip.add(thigh);
      if (def.hasPantStripes) {
        const st1 = new THREE.Mesh(stripeLegGeo, pStripeMat);
        st1.position.set(side * 0.072, -0.2, 0.016);
        hip.add(st1);
        const st2 = st1.clone();
        st2.position.z = -0.016;
        hip.add(st2);
      }
      const knee = new THREE.Group();
      knee.position.y = -0.4;
      hip.add(knee);
      const calf = new THREE.Mesh(calfGeo, pantsMat);
      calf.position.y = -0.19;
      calf.castShadow = true;
      knee.add(calf);
      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(0, -0.4, 0.05);
      boot.castShadow = true;
      knee.add(boot);
      return { hip, knee };
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    const npc: NpcEntity = {
      profile,
      root,
      bodyPivot,
      torsoGroup,
      headGroup,
      headMat: faceFrontMat,
      faceCanvas,
      faceTexture,
      nameSprite,
      nameTexture,
      speechSprite: null,
      speechTexture: null,
      speechCanvas: null,
      speechTimer: 0,
      speechDuration: 2.5,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      ragdollNodes: [],
      ragdollConstraints: [],
      bloodPuddle: null,
      bloodScaleCurrent: 0.01,
      ragRollAngle: (idx % 2 === 0 ? 1 : -1) * (0.14 + (idx % 3) * 0.08),
      waypoints: def.waypoints,
      wpIndex: 1 % def.waypoints.length,
      squadId: def.squadId ?? null,
      isLeader: Boolean(def.isLeader),
      squadOffset: def.squadOffset ?? { x: 0, z: 0 },
      squadSlot: def.squadSlot ?? 0,
      surroundTarget: null,
      followPlayerTarget: null,
      walkPhase: idx * 1.1,
      speed: def.isLeader ? 1.48 : isPatsan ? 1.55 : 1.32,
      yaw: 0,
      talking: false,
      jumpTimer: 0,
      jumpsRemaining: 0,
      lastJumpArc: 0,
      hurtFlash: 0,
      knockbackVel: new THREE.Vector3(),
      scaredShake: 0,
      aiState: 'patrol',
      aiTimer: 0,
      fightTargetNpc: null,
      stompFinishTimer: 0,
      raidTargetGang: null,
      raidRoute: [],
      raidWpIndex: 0,
      raidRallyTimer: 0,
      raidRallyPoint: null,
      raidSpread: {
        x: Math.cos(idx * 2.399) * (0.7 + (idx % 3) * 1.1),
        z: Math.sin(idx * 2.399) * (0.7 + (idx % 3) * 1.1),
      },
      raidAggroPlayer: false,
      isRaidExtra,
      exileHoldPos: null,
      seekingRecruit: false,
      recruitTimer: 0,
      recruitCooldown: 0,
      armbandMeshes,
      stripFromGang() {
        this.profile.exiled = true;
        this.profile.role = 'chushpan';
        this.profile.gangName = null;
        this.profile.isLeader = false;
        this.squadId = null;
        this.isLeader = false;
        this.profile.squadId = null;
        this.exileHoldPos = null;
        this.seekingRecruit = false;
        for (const m of this.armbandMeshes) {
          m.visible = false;
        }
        if (this.nameSprite) {
          this.nameSprite.visible = false;
        }
        this.setExpression('scared');
      },
      retireLeader() {
        this.setLeader(false);
        this.surroundTarget = null;
        this.talking = false;
        this.aiState = 'patrol';
        this.root.visible = false;
        this.profile.hospitalized = true;
        if (this.nameSprite) this.nameSprite.visible = false;
        if (this.speechSprite) this.speechSprite.visible = false;
      },
      recruitIntoGang(gangId, gangName) {
        this.seekingRecruit = false;
        this.recruitTimer = 0;
        this.recruitCooldown = 0;
        this.profile.exiled = false;
        this.profile.role = 'patsan';
        this.profile.squadId = gangId;
        this.squadId = gangId;
        this.profile.gangName = gangName;
        this.profile.districtId = GANG_DISTRICT_MAP[gangId];
        this.profile.districtLabel = GANG_DISTRICT_LABELS[gangId];
        this.profile.trust = 55;
        this.profile.maxHp = 125;
        this.profile.hp = 125;
        this.speed = 1.55;
        if (!this.profile.nickname) {
          this.profile.nickname = NEUTRAL_NICKNAMES[idx % NEUTRAL_NICKNAMES.length];
        }
        const accent = GANG_ACCENT_NUM[gangId] ?? 0xe88a3a;
        for (const m of this.armbandMeshes) {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat) {
            mat.color.setHex(accent);
            mat.emissive.setHex(accent);
            mat.emissiveIntensity = 0.16;
          }
          m.visible = true;
        }
        if (this.nameTexture) {
          this.nameTexture.dispose();
          this.nameTexture = null;
          nameTexture = null;
        }
        if (this.nameSprite) {
          this.root.remove(this.nameSprite);
          this.nameSprite.material.dispose();
          this.nameSprite = null;
          nameSprite = null;
        }
        const built = createNicknameSprite(this.profile.nickname, false, gangName);
        this.nameSprite = built.sprite;
        this.nameTexture = built.texture;
        nameSprite = built.sprite;
        nameTexture = built.texture;
        this.nameSprite.position.set(0, 2.22, 0);
        this.nameSprite.visible = true;
        this.root.add(this.nameSprite);
        this.setExpression('cocky');
      },
      setLeader(leader: boolean) {
        this.isLeader = leader;
        this.profile.isLeader = leader;
        for (const m of this.armbandMeshes) {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat && typeof mat.emissiveIntensity === 'number') {
            mat.emissiveIntensity = leader ? 0.35 : 0.16;
          }
        }
        if (leader && !this.profile.knockedOut && this.profile.maxHp < 165) {
          const prevMax = this.profile.maxHp;
          this.profile.maxHp = 165;
          this.profile.hp = Math.min(165, this.profile.hp + (165 - prevMax));
          this.speed = 1.48;
        }
        if (this.nameTexture) {
          this.nameTexture.dispose();
          this.nameTexture = null;
          nameTexture = null;
        }
        if (this.nameSprite) {
          this.root.remove(this.nameSprite);
          this.nameSprite.material.dispose();
          this.nameSprite = null;
          nameSprite = null;
        }
        if (this.profile.nickname && !this.profile.exiled) {
          const built = createNicknameSprite(this.profile.nickname, leader, this.profile.gangName);
          this.nameSprite = built.sprite;
          this.nameTexture = built.texture;
          nameSprite = built.sprite;
          nameTexture = built.texture;
          this.nameSprite.position.set(0, 2.22, 0);
          this.nameSprite.visible = !this.profile.knockedOut && !this.profile.hospitalized;
          this.root.add(this.nameSprite);
        }
      },
      setHospitalized(hospitalized: boolean) {
        this.profile.hospitalized = hospitalized;
        if (hospitalized) {
          this.root.visible = false;
          if (this.nameSprite) this.nameSprite.visible = false;
          if (this.speechSprite) this.speechSprite.visible = false;
          if (this.bloodPuddle) {
            group.remove(this.bloodPuddle);
            this.bloodPuddle = null;
          }
        }
      },
      getBodyWorldPos() {
        if (this.profile.knockedOut && this.ragdollNodes.length >= 2) {
          return this.ragdollNodes[1].pos;
        }
        return this.root.position;
      },
      attackCooldown: 0.4,
      attackAnimTimer: 0,
      attackAnimKind: 'jabL',
      attackDidHit: false,
      nextPunchLeft: idx % 2 === 0,
      armPose: {
        lShX: -0.06, lShY: 0, lShZ: -0.14, lElX: -0.22, lElY: 0, lWrY: 0,
        rShX: -0.06, rShY: 0, rShZ: 0.14, rElX: -0.22, rElY: 0, rWrY: 0,
      },
      onBounceCallback: null,

      redrawFace() {
        paintNpcFace(this.faceCanvas, this.profile);
        this.faceTexture.needsUpdate = true;
      },

      calmDown(awayFromX: number, awayFromZ: number) {
        if (this.profile.knockedOut) return;
        this.aiState = 'patrol';
        this.aiTimer = 0;
        this.fightTargetNpc = null;
        this.stompFinishTimer = 0;
        this.attackAnimTimer = 0;
        this.attackDidHit = false;
        this.attackCooldown = 0.9;
        // Step back politely so the player isn't trapped inside an enemy on wake-up
        const dx = this.root.position.x - awayFromX;
        const dz = this.root.position.z - awayFromZ;
        const d = Math.hypot(dx, dz);
        if (d < 4.2) {
          const nx = d > 0.05 ? dx / d : Math.cos(idx * 1.7);
          const nz = d > 0.05 ? dz / d : Math.sin(idx * 1.7);
          this.root.position.x = THREE.MathUtils.clamp(
            awayFromX + nx * 4.5,
            -WORLD_HALF_SIZE + 14,
            WORLD_HALF_SIZE - 14,
          );
          this.root.position.z = THREE.MathUtils.clamp(
            awayFromZ + nz * 4.5,
            -166,
            WORLD_HALF_SIZE - 14,
          );
          this.root.position.y = groundHeightAt(this.root.position.x, this.root.position.z);
        }
      },

      provokeFirstPunch() {
        if (this.profile.knockedOut) return;
        this.talking = false;
        this.fightTargetNpc = null;
        this.aiState = 'fight';
        this.aiTimer = 28.0;
        this.attackCooldown = 0.0;
        this.attackAnimTimer = 0.001;
        this.attackDidHit = false;
        this.attackAnimKind = 'heavy';
        this.profile.expression = 'cocky';
        this.redrawFace();
      },

      attackNpc(target: NpcEntity) {
        if (this.profile.knockedOut || target === this) return;
        // STRICT LOYALTY: allies from the same gang NEVER attack each other!
        if (areGangsAllied(this, target)) return;
        this.talking = false;
        this.surroundTarget = null;
        this.aiState = 'fightNpc';
        this.fightTargetNpc = target;
        this.aiTimer = 30.0;
        this.stompFinishTimer = 2.8;
        this.attackCooldown = 0.22 + Math.random() * 0.28;
        this.profile.expression = 'cocky';
        this.redrawFace();
      },

      joinRaid(targetGang, route, rallyPoint, rallySeconds, aggroPlayer) {
        if (this.profile.knockedOut) return;
        if (getNpcGangId(this) === targetGang) return;
        this.talking = false;
        this.surroundTarget = null;
        this.fightTargetNpc = null;
        this.aiState = 'raid';
        this.raidTargetGang = targetGang;
        this.raidRoute = route;
        this.raidWpIndex = 0;
        this.raidRallyPoint = rallyPoint;
        this.raidRallyTimer = rallySeconds;
        this.raidAggroPlayer = aggroPlayer;
        this.aiTimer = 95.0;
        this.profile.expression = 'cocky';
        this.redrawFace();
      },

      setExpression(expr: FaceExpression) {
        this.profile.expression = expr;
        this.redrawFace();
      },

      sayLine(text: string, duration = 2.6, isLeaderSpeech = false) {
        if (this.profile.knockedOut) return;
        if (!this.speechCanvas || !this.speechTexture || !this.speechSprite) {
          const sc = document.createElement('canvas');
          sc.width = 640;
          sc.height = 148;
          const tex = new THREE.CanvasTexture(sc);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          const mat = new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            sizeAttenuation: true,
          });
          const sp = new THREE.Sprite(mat);
          sp.scale.set(isLeaderSpeech ? 2.85 : 2.35, isLeaderSpeech ? 0.66 : 0.54, 1);
          sp.position.set(0, 2.74, 0);
          sp.renderOrder = 6;
          this.root.add(sp);
          this.speechCanvas = sc;
          this.speechTexture = tex;
          this.speechSprite = sp;
        }
        this.speechSprite.scale.set(isLeaderSpeech ? 2.9 : 2.35, isLeaderSpeech ? 0.67 : 0.54, 1);
        drawSpeechBubbleCanvas(this.speechCanvas, text, isLeaderSpeech);
        this.speechTexture.needsUpdate = true;
        this.speechSprite.visible = true;
        (this.speechSprite.material as THREE.SpriteMaterial).opacity = 1;
        this.speechTimer = duration;
        this.speechDuration = duration;
      },

      startJumpCheck(onBounce: (hasCoins: boolean) => void) {
        this.jumpsRemaining = 3;
        this.jumpTimer = 0.001;
        this.lastJumpArc = 0;
        this.onBounceCallback = onBounce;
      },

      applyDamage(damage, kind, dirX, dirZ) {
        const p = this.profile;

        // Progressive injuries based on hit type
        if (kind === 'heavy') {
          p.bruises = Math.min(3, p.bruises + 1);
          p.noseBleed = true;
          p.scratches = Math.min(4, p.scratches + 1);
          p.bleedLevel = Math.min(1, p.bleedLevel + 0.3);
        } else if (kind === 'kick') {
          p.bruises = Math.min(3, p.bruises + 1);
          p.mouthBleed = true;
          p.bleedLevel = Math.min(1, p.bleedLevel + 0.25);
        } else if (kind === 'stomp') {
          p.stompCount += 1;
          p.bruises = Math.min(3, p.bruises + 1);
          p.scratches = Math.min(4, p.scratches + 1);
          p.noseBleed = true;
          p.mouthBleed = true;
          p.bleedLevel = Math.min(1, p.bleedLevel + 0.35);
        } else {
          p.scratches = Math.min(4, p.scratches + 1);
          if (p.hp < p.maxHp * 0.65) p.bruises = Math.min(3, p.bruises + 1);
          if (p.hp < p.maxHp * 0.45) p.mouthBleed = true;
          if (p.hp < p.maxHp * 0.3) p.noseBleed = true;
          p.bleedLevel = Math.min(1, p.bleedLevel + 0.14);
        }

        // If already knocked out -> apply real impulse straight into the ragdoll nodes & grow blood puddle!
        if (p.knockedOut && this.ragdollNodes.length > 0) {
          this.redrawFace();
          const power = kind === 'stomp' ? 0.11 : kind === 'kick' ? 0.26 : 0.17;
          const headNode = this.ragdollNodes[0];
          const chestNode = this.ragdollNodes[1];
          const pelvisNode = this.ragdollNodes[2];
          chestNode.prev.x -= dirX * power * 0.7;
          chestNode.prev.z -= dirZ * power * 0.7;
          chestNode.prev.y -= kind === 'stomp' ? -0.04 : 0.09;
          pelvisNode.prev.x -= dirX * power * 0.4;
          pelvisNode.prev.z -= dirZ * power * 0.4;
          headNode.prev.x -= dirX * power * 1.1;
          headNode.prev.z -= dirZ * power * 1.1;
          headNode.prev.y -= 0.05;
          return { knockedOutNow: false, hitApplied: true };
        }

        p.hp = Math.max(0, p.hp - damage);
        this.hurtFlash = 0.28;
        this.knockbackVel.set(
          dirX * (kind === 'heavy' || kind === 'kick' ? 4.8 : 2.5),
          0,
          dirZ * (kind === 'heavy' || kind === 'kick' ? 4.8 : 2.5),
        );

        if (p.hp <= 0) {
          // Trigger TRUE PHYSICS RAGDOLL on the EXACT ORIGINAL NPC MODEL (zero replacement!)
          p.knockedOut = true;
          if (this.nameSprite) {
            this.nameSprite.visible = false;
          }
          p.expression = 'ko';
          if (p.bleedLevel < 0.35) p.bleedLevel = 0.35;
          if (!p.noseBleed && !p.mouthBleed) p.noseBleed = true;
          this.redrawFace();
          this.talking = false;

          const bx = this.root.position.x;
          const bz = this.root.position.z;
          const by = groundHeightAt(bx, bz);
          const s = def.scale;
          const sinY = Math.sin(this.yaw);
          const cosY = Math.cos(this.yaw);
          const rightX = cosY;
          const rightZ = -sinY;

          const makeNode = (lx: number, ly: number, lz: number, rad: number): RagdollNode => {
            const wx = bx + rightX * lx * s + sinY * lz * s;
            const wy = by + ly * s;
            const wz = bz + rightZ * lx * s + cosY * lz * s;
            return {
              pos: new THREE.Vector3(wx, wy, wz),
              prev: new THREE.Vector3(wx, wy, wz),
              radius: rad,
            };
          };

          // 0: head, 1: chest/shoulders, 2: pelvis, 3: handL, 4: handR, 5: footL, 6: footR
          this.ragdollNodes = [
            makeNode(0, 1.66, 0, 0.135),
            makeNode(0, 1.44, 0, 0.13),
            makeNode(0, 0.88, 0, 0.13),
            makeNode(-0.34, 1.0, 0.04, 0.065),
            makeNode(0.34, 1.0, 0.04, 0.065),
            makeNode(-0.14, 0.12, 0, 0.075),
            makeNode(0.14, 0.12, 0, 0.075),
          ];

          this.ragdollConstraints = [
            { a: 0, b: 1, restLen: 0.24 * s }, // tight neck anchor — no floating gap!
            { a: 1, b: 2, restLen: 0.56 * s }, // spine
            { a: 1, b: 3, restLen: 0.5 * s },  // arm L
            { a: 1, b: 4, restLen: 0.5 * s },  // arm R
            { a: 2, b: 5, restLen: 0.78 * s }, // leg L
            { a: 2, b: 6, restLen: 0.78 * s }, // leg R
            { a: 0, b: 2, restLen: 0.78 * s }, // spine+neck stiffener
          ];

          // Launch ragdoll in exact hit direction
          const launch = kind === 'heavy' ? 0.24 : kind === 'kick' ? 0.28 : 0.16;
          this.ragdollNodes[0].prev.x -= dirX * launch * 1.4;
          this.ragdollNodes[0].prev.z -= dirZ * launch * 1.4;
          this.ragdollNodes[0].prev.y -= 0.04;
          this.ragdollNodes[1].prev.x -= dirX * launch * 1.15;
          this.ragdollNodes[1].prev.z -= dirZ * launch * 1.15;
          this.ragdollNodes[2].prev.x -= dirX * launch * 0.55;
          this.ragdollNodes[2].prev.z -= dirZ * launch * 0.55;
          this.ragdollNodes[3].prev.x -= dirX * launch * 0.85 - rightX * 0.07;
          this.ragdollNodes[3].prev.z -= dirZ * launch * 0.85 - rightZ * 0.07;
          this.ragdollNodes[4].prev.x -= dirX * launch * 0.85 + rightX * 0.07;
          this.ragdollNodes[4].prev.z -= dirZ * launch * 0.85 + rightZ * 0.07;

          // Keep original root at origin in world space so torsoGroup world placement matches physics nodes cleanly
          this.root.position.set(0, 0, 0);
          this.root.rotation.set(0, 0, 0);
          this.root.scale.setScalar(1);
          this.bodyPivot.position.set(0, 0, 0);
          this.bodyPivot.rotation.set(0, 0, 0);
          this.torsoGroup.scale.setScalar(s);

          // Spawn irregular crimson blood puddle decal beneath knocked-out head/shoulders
          const puddleMat = trackM(
            new THREE.MeshBasicMaterial({
              map: bloodTex,
              transparent: true,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -3,
            }),
          );
          const puddle = new THREE.Mesh(bloodPuddleGeo, puddleMat);
          puddle.rotation.x = -Math.PI / 2;
          puddle.position.set(bx, by + 0.045, bz);
          puddle.scale.setScalar(0.05);
          group.add(puddle);
          this.bloodPuddle = puddle;

          return { knockedOutNow: true, hitApplied: true };
        }

        // Reaction to getting hit while still standing: chushpans FLEE, patsans FIGHT BACK!
        this.talking = false;
        if (p.role === 'chushpan') {
          this.aiState = 'flee';
          this.aiTimer = 11.5;
          p.expression = 'scared';
        } else {
          if (this.aiState !== 'fightNpc') {
            this.aiState = 'fight';
            this.aiTimer = 26.0;
          }
          this.attackCooldown = Math.min(this.attackCooldown, 0.55);
          p.expression = 'hurt';
        }
        this.redrawFace();
        return { knockedOutNow: false, hitApplied: true };
      },

      update(dt: number, playerX: number, playerZ: number, onPlayerHit, onNpcHitSound, onBattleCry) {
        if (this.profile.hospitalized) {
          this.root.visible = false;
          return;
        }
        const distToCam = Math.hypot(
          playerX - this.root.position.x,
          playerZ - this.root.position.z,
        );

        // Distance culling for far idle residents so 140+ NPCs across 7 districts stay buttery smooth
        const isBusy =
          this.profile.knockedOut ||
          this.talking ||
          this.surroundTarget !== null ||
          this.followPlayerTarget !== null ||
          this.exileHoldPos !== null ||
          this.aiState !== 'patrol';
        if (!isBusy && distToCam > 98) {
          this.root.visible = false;
          if (this.nameSprite) this.nameSprite.visible = false;
          if (this.speechSprite) this.speechSprite.visible = false;
          return;
        }
        this.root.visible = true;

        // Fade floating patsan nickname cleanly by distance so far streets stay uncluttered
        if (this.nameSprite && !this.profile.knockedOut) {
          if (distToCam > 40) {
            this.nameSprite.visible = false;
          } else {
            this.nameSprite.visible = true;
            const fade =
              distToCam < 22 ? 1 : Math.max(0, 1 - (distToCam - 22) / 18);
            (this.nameSprite.material as THREE.SpriteMaterial).opacity = fade;
          }
        }

        // Update overhead speech bubble lifetime & fade
        if (this.speechSprite) {
          if (this.profile.knockedOut || this.speechTimer <= 0) {
            this.speechSprite.visible = false;
            this.speechTimer = 0;
          } else {
            this.speechTimer = Math.max(0, this.speechTimer - dt);
            const distFade = distToCam < 32 ? 1 : Math.max(0, 1 - (distToCam - 32) / 22);
            const lifeFade = this.speechTimer < 0.45 ? this.speechTimer / 0.45 : 1;
            const op = distFade * lifeFade;
            this.speechSprite.visible = op > 0.02;
            (this.speechSprite.material as THREE.SpriteMaterial).opacity = op;
          }
        }

        // If knocked out: run Verlet physics and drive the EXACT ORIGINAL NPC BONES!
        if (this.profile.knockedOut && this.ragdollNodes.length > 0) {
          const dtSq = dt * dt;
          for (const n of this.ragdollNodes) {
            const vx = (n.pos.x - n.prev.x) * 0.93;
            const vy = (n.pos.y - n.prev.y) * 0.93;
            const vz = (n.pos.z - n.prev.z) * 0.93;
            n.prev.copy(n.pos);
            n.pos.x += vx;
            n.pos.y += vy - 18.0 * dtSq;
            n.pos.z += vz;
          }
          for (let iter = 0; iter < 6; iter++) {
            for (const c of this.ragdollConstraints) {
              const a = this.ragdollNodes[c.a].pos;
              const b = this.ragdollNodes[c.b].pos;
              _vA.subVectors(b, a);
              const d = _vA.length();
              if (d > 0.0001) {
                const diff = (d - c.restLen) / d;
                _vA.multiplyScalar(diff * 0.5);
                a.add(_vA);
                b.sub(_vA);
              }
            }
            for (const n of this.ragdollNodes) {
              const floor = groundHeightAt(n.pos.x, n.pos.z) + n.radius;
              if (n.pos.y < floor) {
                n.pos.y = floor;
                const dx = n.pos.x - n.prev.x;
                const dz = n.pos.z - n.prev.z;
                n.prev.x = n.pos.x - dx * 0.52;
                n.prev.z = n.pos.z - dz * 0.52;
              }
            }
          }

          const [headN, chestN, pelvisN, handLN, handRN, footLN, footRN] = this.ragdollNodes;

          // Build stable orthonormal frame for the original torsoGroup from pelvis -> chest
          _vB.subVectors(chestN.pos, pelvisN.pos);
          if (_vB.lengthSq() > 0.0001) {
            _vB.normalize(); // torso +Y (spine direction)
            // Keep NPC's front face (+Z) naturally facing upward when knocked backward!
            _vRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
            _vFwd.crossVectors(_vRight, _vB);
            if (_vFwd.lengthSq() < 0.001) {
              _vFwd.set(0, 1, 0);
            } else {
              _vFwd.normalize();
            }
            _vRight.crossVectors(_vB, _vFwd).normalize();

            _rotMat.makeBasis(_vRight, _vB, _vFwd);
            this.torsoGroup.position.copy(pelvisN.pos);
            this.torsoGroup.quaternion.setFromRotationMatrix(_rotMat);
            // Slight natural side head tilt so face reads clearly with injuries
            this.headGroup.rotation.set(0.08, this.ragRollAngle, this.ragRollAngle * 0.65);

            // Convert torso world rotation inverse to drive original articulated arms & legs cleanly!
            _invTorsoQuat.copy(this.torsoGroup.quaternion).invert();
            aimBoneLocal(this.leftArm.shoulder, _invTorsoQuat, chestN.pos, handLN.pos);
            aimBoneLocal(this.rightArm.shoulder, _invTorsoQuat, chestN.pos, handRN.pos);
            this.leftArm.elbow.rotation.set(-0.24, 0, 0);
            this.rightArm.elbow.rotation.set(-0.18, 0, 0);
            this.leftArm.wrist.rotation.set(0, 0, 0);
            this.rightArm.wrist.rotation.set(0, 0, 0);
            aimBoneLocal(this.leftLeg.hip, _invTorsoQuat, pelvisN.pos, footLN.pos);
            aimBoneLocal(this.rightLeg.hip, _invTorsoQuat, pelvisN.pos, footRN.pos);
            this.leftLeg.knee.rotation.set(0.18, 0, 0);
            this.rightLeg.knee.rotation.set(0.12, 0, 0);
          }

          // Smoothly expand blood puddle under bleeding head/shoulders
          if (this.bloodPuddle) {
            const px = (headN.pos.x * 0.65 + chestN.pos.x * 0.35);
            const pz = (headN.pos.z * 0.65 + chestN.pos.z * 0.35);
            const py = groundHeightAt(px, pz) + 0.045;
            this.bloodPuddle.position.set(px, py, pz);
            const targetScale = 0.32 + this.profile.bleedLevel * 0.92;
            this.bloodScaleCurrent = THREE.MathUtils.damp(this.bloodScaleCurrent, targetScale, 1.8, dt);
            this.bloodPuddle.scale.setScalar(this.bloodScaleCurrent);
          }
          return;
        }

        // Apply slight knockback impulse decay when hit while standing
        if (this.knockbackVel.lengthSq() > 0.01) {
          this.root.position.x += this.knockbackVel.x * dt;
          this.root.position.z += this.knockbackVel.z * dt;
          this.knockbackVel.multiplyScalar(Math.exp(-9 * dt));
        }

        if (this.hurtFlash > 0) {
          this.hurtFlash = Math.max(0, this.hurtFlash - dt);
          if (this.hurtFlash === 0 && !this.profile.knockedOut && this.profile.expression === 'hurt') {
            this.setExpression(this.profile.role === 'patsan' ? 'cocky' : 'scared');
          }
        }

        const expr = this.profile.expression;
        const isScared = expr === 'scared' || expr === 'caught' || expr === 'hurt';

        // Jump check hops
        let hopY = 0;
        let hopTuck = 0;
        if (this.jumpsRemaining > 0) {
          this.jumpTimer += dt * 3.1;
          const arc = Math.sin(this.jumpTimer * Math.PI);
          hopY = Math.max(0, arc) * 0.48;
          hopTuck = Math.max(0, arc);
          if (this.jumpTimer >= 1.0) {
            this.jumpTimer = 0.001;
            this.jumpsRemaining -= 1;
            const hasCoins = !this.profile.gaveMoney && this.profile.moneyKopecks > 0;
            if (hasCoins) this.profile.hasJingled = true;
            this.onBounceCallback?.(hasCoins);
          }
          this.lastJumpArc = hopY;
        } else {
          this.lastJumpArc = 0;
        }

        const baseGround = groundHeightAt(this.root.position.x, this.root.position.z);
        this.root.position.y = baseGround + hopY;

        // Helper to smoothly damp articulated arm joints every frame
        const applyArmPose = (
          lShX: number, lShY: number, lShZ: number, lElX: number, lElY: number, lWrY: number,
          rShX: number, rShY: number, rShZ: number, rElX: number, rElY: number, rWrY: number,
          dampRate: number,
        ) => {
          const ap = this.armPose;
          ap.lShX = THREE.MathUtils.damp(ap.lShX, lShX, dampRate, dt);
          ap.lShY = THREE.MathUtils.damp(ap.lShY, lShY, dampRate, dt);
          ap.lShZ = THREE.MathUtils.damp(ap.lShZ, lShZ, dampRate, dt);
          ap.lElX = THREE.MathUtils.damp(ap.lElX, lElX, dampRate, dt);
          ap.lElY = THREE.MathUtils.damp(ap.lElY, lElY, dampRate, dt);
          ap.lWrY = THREE.MathUtils.damp(ap.lWrY, lWrY, dampRate, dt);
          ap.rShX = THREE.MathUtils.damp(ap.rShX, rShX, dampRate, dt);
          ap.rShY = THREE.MathUtils.damp(ap.rShY, rShY, dampRate, dt);
          ap.rShZ = THREE.MathUtils.damp(ap.rShZ, rShZ, dampRate, dt);
          ap.rElX = THREE.MathUtils.damp(ap.rElX, rElX, dampRate, dt);
          ap.rElY = THREE.MathUtils.damp(ap.rElY, rElY, dampRate, dt);
          ap.rWrY = THREE.MathUtils.damp(ap.rWrY, rWrY, dampRate, dt);
          this.leftArm.shoulder.rotation.set(ap.lShX, ap.lShY, ap.lShZ);
          this.leftArm.elbow.rotation.set(ap.lElX, ap.lElY, 0);
          this.leftArm.wrist.rotation.set(0, ap.lWrY, 0);
          this.rightArm.shoulder.rotation.set(ap.rShX, ap.rShY, ap.rShZ);
          this.rightArm.elbow.rotation.set(ap.rElX, ap.rElY, 0);
          this.rightArm.wrist.rotation.set(0, ap.rWrY, 0);
        };

        if (this.talking || this.hurtFlash > 0) {
          const targetYaw = Math.atan2(playerX - this.root.position.x, playerZ - this.root.position.z);
          let diff = targetYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 8);
          this.root.rotation.y = this.yaw;

          this.scaredShake += dt * 28;
          const shakeX = isScared ? Math.sin(this.scaredShake) * 0.012 : 0;
          this.bodyPivot.position.x = shakeX;
          this.bodyPivot.rotation.x = THREE.MathUtils.damp(
            this.bodyPivot.rotation.x,
            this.hurtFlash > 0 ? -0.22 : isScared ? 0.14 : 0.0,
            10,
            dt,
          );
          this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, 0, 10, dt);

          const standLeg = isScared ? 0.08 : 0.0;
          this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, standLeg - hopTuck * 0.45, 12, dt);
          this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, standLeg - hopTuck * 0.45, 12, dt);
          this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, hopTuck * 0.85, 12, dt);
          this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, hopTuck * 0.85, 12, dt);
          const armRaise = hopTuck * -0.95 + (isScared ? -0.45 : -0.06);
          const elBend = isScared ? -0.78 : -0.28;
          applyArmPose(
            armRaise, 0, isScared ? -0.22 : -0.14, elBend, 0, 0,
            armRaise, 0, isScared ? 0.22 : 0.14, elBend, 0, 0,
            10,
          );
          return;
        }

        // Normal walking patrol / SURROUND / FLEE (chushpan) / FIGHT (patsan) / EXILE CIRCLE
        this.bodyPivot.position.x = 0;
        this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, 0, 8, dt);

        if (this.exileHoldPos) {
          const tx = this.exileHoldPos.x;
          const tz = this.exileHoldPos.z;
          const dx = tx - this.root.position.x;
          const dz = tz - this.root.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.6) {
            const nx = dx / dist;
            const nz = dz / dist;
            const moveSpd = 3.2;
            this.root.position.x += nx * moveSpd * dt;
            this.root.position.z += nz * moveSpd * dt;
            const targetYaw = Math.atan2(nx, nz);
            let dy = targetYaw - this.yaw;
            while (dy > Math.PI) dy -= Math.PI * 2;
            while (dy < -Math.PI) dy += Math.PI * 2;
            this.yaw += dy * Math.min(1, dt * 8);
            this.root.rotation.y = this.yaw;
            this.walkPhase += dt * 9;
            const sw = Math.sin(this.walkPhase) * 0.45;
            this.leftLeg.hip.rotation.x = sw;
            this.rightLeg.hip.rotation.x = -sw;
            this.leftLeg.knee.rotation.x = Math.max(0, -sw) * 0.5;
            this.rightLeg.knee.rotation.x = Math.max(0, sw) * 0.5;
          } else {
            this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0, 8, dt);
            this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, 0, 8, dt);
            this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0, 8, dt);
            this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0, 8, dt);
            this.walkPhase += dt * 2.2;
          }
          // Play quick punch animation when taking turn in the exile circle!
          let rArmX = -0.35;
          let rElX = -0.5;
          if (this.attackAnimTimer > 0) {
            this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt * 2.9);
            const p = Math.sin(this.attackAnimTimer * Math.PI);
            rArmX = THREE.MathUtils.lerp(-0.4, -1.78, p);
            rElX = THREE.MathUtils.lerp(-0.9, -0.18, p);
          }
          applyArmPose(
            -0.35, 0, -0.18, -0.5, 0, 0,
            rArmX, 0, 0.18, rElX, 0, 0,
            16,
          );
          return;
        }

        if (this.aiState === 'flee') {
          this.aiTimer -= dt;
          const awayX = this.root.position.x - playerX;
          const awayZ = this.root.position.z - playerZ;
          const dist = Math.hypot(awayX, awayZ);
          if (this.aiTimer <= 0 || dist > 36) {
            this.aiState = 'patrol';
            this.setExpression('neutral');
          } else {
            const nx = dist > 0.05 ? awayX / dist : 1;
            const nz = dist > 0.05 ? awayZ / dist : 0;
            const fleeSpeed = 3.75;
            this.root.position.x = THREE.MathUtils.clamp(
              this.root.position.x + nx * fleeSpeed * dt,
              -WORLD_HALF_SIZE + 14,
              WORLD_HALF_SIZE - 14,
            );
            this.root.position.z = THREE.MathUtils.clamp(
              this.root.position.z + nz * fleeSpeed * dt,
              -166,
              WORLD_HALF_SIZE - 14,
            );
            const targetYaw = Math.atan2(nx, nz);
            let diff = targetYaw - this.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.yaw += diff * Math.min(1, dt * 10);
            this.root.rotation.y = this.yaw;

            // Panicked sprint animation with proper bent elbows!
            this.walkPhase += dt * 13.5;
            const s = Math.sin(this.walkPhase);
            this.bodyPivot.rotation.x = 0.16;
            this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, 0, 10, dt);
            this.leftLeg.hip.rotation.x = s * 0.68;
            this.rightLeg.hip.rotation.x = -s * 0.68;
            this.leftLeg.knee.rotation.x = Math.max(0, -s) * 0.85;
            this.rightLeg.knee.rotation.x = Math.max(0, s) * 0.85;
            applyArmPose(
              -0.45 + s * 0.52, 0, -0.22, -1.05, 0, 0,
              -0.45 - s * 0.52, 0, 0.22, -1.05, 0, 0,
              18,
            );
          }
          return;
        }

        // CROWD BACKUP: rush enemy NPC, box them out, then stomp them while they're down!
        if (this.aiState === 'fightNpc') {
          const target = this.fightTargetNpc;
          this.aiTimer -= dt;
          this.attackCooldown = Math.max(0, this.attackCooldown - dt);

          if (!target || this.aiTimer <= 0) {
            this.aiState = 'patrol';
            this.fightTargetNpc = null;
            this.attackAnimTimer = 0;
            this.setExpression('neutral');
            return;
          }

          const targetDown = target.profile.knockedOut;
          if (targetDown) {
            this.stompFinishTimer -= dt;
            if (this.stompFinishTimer <= 0) {
              // If part of an active raid, immediately move on to the NEXT rival still standing!
              if (this.raidTargetGang && this.raidRoute.length > 0) {
                this.fightTargetNpc = null;
                this.attackAnimTimer = 0;
                this.aiState = 'raid';
                this.setExpression('cocky');
                return;
              }
              this.aiState = 'patrol';
              this.fightTargetNpc = null;
              this.attackAnimTimer = 0;
              this.setExpression('cocky');
              return;
            }
          }

          // Spread out around target so a gang crowd surrounds cleanly without overlapping
          const baseX =
            targetDown && target.ragdollNodes.length > 1
              ? target.ragdollNodes[1].pos.x
              : target.root.position.x;
          const baseZ =
            targetDown && target.ragdollNodes.length > 1
              ? target.ragdollNodes[1].pos.z
              : target.root.position.z;
          const ringAngle = (idx * 2.15) % (Math.PI * 2);
          const standOff = targetDown ? 0.72 : 1.38;
          const goalX = baseX + Math.cos(ringAngle) * standOff;
          const goalZ = baseZ + Math.sin(ringAngle) * standOff;

          const toGoalX = goalX - this.root.position.x;
          const toGoalZ = goalZ - this.root.position.z;
          const goalDist = Math.hypot(toGoalX, toGoalZ);

          const toTargetX = baseX - this.root.position.x;
          const toTargetZ = baseZ - this.root.position.z;
          const targetDist = Math.hypot(toTargetX, toTargetZ);

          const lookYaw = Math.atan2(toTargetX, toTargetZ);
          let diff = lookYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 12);
          this.root.rotation.y = this.yaw;

          if (goalDist > 0.35) {
            const chaseSpd = 4.65;
            const step = Math.min(goalDist, chaseSpd * dt);
            let nextX = this.root.position.x + (toGoalX / goalDist) * step;
            let nextZ = this.root.position.z + (toGoalZ / goalDist) * step;
            // Soft separation so 20+ fighters fan out as a wide mob instead of stacking on one spot
            for (const other of npcs) {
              if (other === this || other.profile.knockedOut) continue;
              const sx = nextX - other.root.position.x;
              const sz = nextZ - other.root.position.z;
              const sd = Math.hypot(sx, sz);
              if (sd > 0.01 && sd < 1.05) {
                const push = ((1.05 - sd) / 1.05) * 1.9 * dt;
                nextX += (sx / sd) * push;
                nextZ += (sz / sd) * push;
              }
            }
            this.root.position.x = THREE.MathUtils.clamp(
              nextX,
              -WORLD_HALF_SIZE + 14,
              WORLD_HALF_SIZE - 14,
            );
            this.root.position.z = THREE.MathUtils.clamp(
              nextZ,
              -166,
              WORLD_HALF_SIZE - 14,
            );
            this.walkPhase += dt * 13.8;
            const s = Math.sin(this.walkPhase);
            this.leftLeg.hip.rotation.x = s * 0.62;
            this.rightLeg.hip.rotation.x = -s * 0.62;
            this.leftLeg.knee.rotation.x = Math.max(0, -s) * 0.78;
            this.rightLeg.knee.rotation.x = Math.max(0, s) * 0.78;
          } else {
            this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0.14, 10, dt);
            this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, -0.12, 10, dt);
            this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0.14, 10, dt);
            this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0.1, 10, dt);
          }

          // Start punch (standing) or right-leg stomp (knocked out!)
          const inHitRange = targetDown ? targetDist <= 1.65 : targetDist <= 2.35;
          if (this.attackAnimTimer <= 0 && this.attackCooldown <= 0 && inHitRange) {
            this.attackAnimTimer = 0.001;
            this.attackDidHit = false;
            if (targetDown) {
              this.attackAnimKind = 'stomp';
              this.attackCooldown = 0.58 + Math.random() * 0.25;
            } else {
              const heavyRoll = Math.random() < 0.35;
              this.attackAnimKind = heavyRoll ? 'heavy' : this.nextPunchLeft ? 'jabL' : 'jabR';
              this.nextPunchLeft = !this.nextPunchLeft;
              this.attackCooldown = heavyRoll ? 0.92 : 0.52 + Math.random() * 0.28;
            }
          }

          const guardBob = Math.sin(this.walkPhase * 1.4) * 0.03;
          let torsoTwistY = -0.12;
          let tLShX = -1.22 + guardBob, tLShY = 0.08, tLShZ = -0.16, tLElX = -1.12, tLElY = 0.24, tLWrY = 0;
          let tRShX = -1.16 + guardBob, tRShY = -0.1, tRShZ = 0.16, tRElX = -1.22, tRElY = -0.26, tRWrY = 0;

          if (this.attackAnimTimer > 0) {
            const dur = this.attackAnimKind === 'heavy' ? 0.54 : this.attackAnimKind === 'stomp' ? 0.44 : 0.32;
            this.attackAnimTimer += dt / dur;
            const t = Math.min(1, this.attackAnimTimer);
            const arc = Math.sin(t * Math.PI);
            const hitPoint = this.attackAnimKind === 'heavy' ? 0.55 : this.attackAnimKind === 'stomp' ? 0.52 : 0.44;

            if (this.attackAnimKind === 'stomp') {
              // Single right-leg stomp while left leg stays planted!
              const stompArc = t < 0.45 ? t / 0.45 : Math.max(0, 1 - (t - 0.45) / 0.55);
              this.leftLeg.hip.rotation.x = 0.06;
              this.leftLeg.knee.rotation.x = 0.08;
              this.rightLeg.hip.rotation.x = t < 0.45 ? -1.12 * stompArc : 0.28 * Math.sin(((t - 0.45) / 0.55) * Math.PI);
              this.rightLeg.knee.rotation.x = t < 0.45 ? 1.15 * stompArc : 0.18;
              torsoTwistY = -0.06;
              tLShX = -0.85; tRShX = -0.82; tLElX = -1.1; tRElX = -1.1;
            } else if (this.attackAnimKind === 'jabL') {
              torsoTwistY = THREE.MathUtils.lerp(-0.12, 0.22, arc);
              tLShX = THREE.MathUtils.lerp(tLShX, -1.8, arc);
              tLShY = THREE.MathUtils.lerp(tLShY, 0.2, arc);
              tLShZ = THREE.MathUtils.lerp(tLShZ, -0.04, arc);
              tLElX = THREE.MathUtils.lerp(tLElX, -0.08, arc);
              tLElY = THREE.MathUtils.lerp(tLElY, 0, arc);
              tLWrY = THREE.MathUtils.lerp(0, 1.45, arc);
            } else if (this.attackAnimKind === 'jabR') {
              torsoTwistY = THREE.MathUtils.lerp(-0.12, -0.28, arc);
              tRShX = THREE.MathUtils.lerp(tRShX, -1.8, arc);
              tRShY = THREE.MathUtils.lerp(tRShY, -0.22, arc);
              tRShZ = THREE.MathUtils.lerp(tRShZ, 0.04, arc);
              tRElX = THREE.MathUtils.lerp(tRElX, -0.08, arc);
              tRElY = THREE.MathUtils.lerp(tRElY, 0, arc);
              tRWrY = THREE.MathUtils.lerp(0, -1.45, arc);
            } else {
              if (t < 0.36) {
                const w = t / 0.36;
                torsoTwistY = THREE.MathUtils.lerp(-0.12, 0.28, w);
                tRShX = THREE.MathUtils.lerp(tRShX, -1.04, w);
                tRShY = THREE.MathUtils.lerp(tRShY, 0.52, w);
                tRShZ = THREE.MathUtils.lerp(tRShZ, 0.52, w);
                tRElX = THREE.MathUtils.lerp(tRElX, -1.35, w);
              } else {
                const s = (t - 0.36) / 0.64;
                const p = Math.sin(s * Math.PI);
                torsoTwistY = THREE.MathUtils.lerp(0.28, -0.38, p);
                tRShX = THREE.MathUtils.lerp(-1.04, -1.74, p);
                tRShY = THREE.MathUtils.lerp(0.52, -0.58, p);
                tRShZ = THREE.MathUtils.lerp(0.52, -0.04, p);
                tRElX = THREE.MathUtils.lerp(-1.35, -0.45, p);
                tRElY = THREE.MathUtils.lerp(-0.26, -0.42, p);
                tRWrY = THREE.MathUtils.lerp(0, -1.5, p);
              }
            }

            if (!this.attackDidHit && t >= hitPoint) {
              this.attackDidHit = true;
              const hitDist = targetDown ? 1.95 : 2.55;
              if (targetDist <= hitDist) {
                const nx = targetDist > 0.05 ? toTargetX / targetDist : 0;
                const nz = targetDist > 0.05 ? toTargetZ / targetDist : 1;
                const dmg = this.attackAnimKind === 'heavy' ? 32 : this.attackAnimKind === 'stomp' ? 18 : 18;
                const hKind = this.attackAnimKind === 'heavy' ? 'heavy' : this.attackAnimKind === 'stomp' ? 'stomp' : 'jab';
                const res = target.applyDamage(dmg, hKind, nx, nz);
                onNpcHitSound?.(
                  hKind,
                  res.knockedOutNow,
                  target.profile.noseBleed || target.profile.mouthBleed || targetDown,
                  target,
                  this,
                );
              }
            }

            if (t >= 1) {
              this.attackAnimTimer = 0;
            }
          }

          this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, torsoTwistY, 16, dt);
          this.bodyPivot.rotation.x = THREE.MathUtils.damp(
            this.bodyPivot.rotation.x,
            this.attackAnimKind === 'stomp' && this.attackAnimTimer > 0 ? 0.22 : this.attackAnimTimer > 0.35 ? 0.14 : 0.06,
            10,
            dt,
          );
          applyArmPose(
            tLShX, tLShY, tLShZ, tLElX, tLElY, tLWrY,
            tRShX, tRShY, tRShZ, tRElX, tRElY, tRWrY,
            this.attackAnimTimer > 0 ? 28 : 14,
          );
          return;
        }

        // GANG RAID: rally on the rink, march in a 20+ crowd along Kazan routes, jump every rival!
        if (this.aiState === 'raid') {
          this.aiTimer -= dt;
          const myGang = getNpcGangId(this);
          if (this.aiTimer <= 0 || !myGang) {
            this.aiState = 'patrol';
            this.raidTargetGang = null;
            this.raidRoute = [];
            this.setExpression('neutral');
            return;
          }

          // Opportunistic battle cries while marching/rallying
          if (Math.random() < dt * 0.16) {
            onBattleCry?.();
          }

          // Once rally finishes (or defending turf), scan widely & swarm every rival fighter!
          if (this.raidRallyTimer <= 0) {
            let bestEnemy: NpcEntity | null = null;
            let bestDist = 34;
            for (const other of npcs) {
              if (other === this || other.profile.knockedOut) continue;
              if (other.profile.role !== 'patsan') continue;
              const otherGang = getNpcGangId(other);
              if (!otherGang || otherGang === myGang) continue;
              const d = Math.hypot(
                other.root.position.x - this.root.position.x,
                other.root.position.z - this.root.position.z,
              );
              if (d < bestDist) {
                bestDist = d;
                bestEnemy = other;
              }
            }
            if (bestEnemy) {
              this.attackNpc(bestEnemy);
              return;
            }
            // Retaliatory enemy raiders will also rush the enemy player as a mob once close!
            if (this.raidAggroPlayer && this.raidWpIndex >= Math.max(0, this.raidRoute.length - 3)) {
              const pd = Math.hypot(playerX - this.root.position.x, playerZ - this.root.position.z);
              if (pd < 26) {
                this.aiState = 'fight';
                this.aiTimer = 28.0;
                return;
              }
            }
          }

          let goalX = this.root.position.x;
          let goalZ = this.root.position.z;
          let moveSpd = 4.55;
          const isRallying = this.raidRallyTimer > 0 && this.raidRallyPoint !== null;
          let leaderNode: NpcEntity | null = null;

          if (isRallying && this.raidRallyPoint) {
            this.raidRallyTimer -= dt;
            for (const other of npcs) {
              if (!other.profile.knockedOut && other.isLeader && getNpcGangId(other) === myGang) {
                leaderNode = other;
                break;
              }
            }
            if (this.isLeader) {
              // Leader stands prominently in front of the crowd on the rink
              goalX = this.raidRallyPoint.x;
              goalZ = this.raidRallyPoint.z - 2.4;
              moveSpd = 4.0;
            } else {
              // Patsans form a lively semicircle around the leader instead of scattering behind him
              const spreadAngle = Math.atan2(this.raidSpread.x, Math.max(0.2, Math.abs(this.raidSpread.z)));
              const row = Math.min(2, Math.floor(Math.hypot(this.raidSpread.x, this.raidSpread.z) / 3.1));
              const slotAngle = Math.max(-1.35, Math.min(1.35, spreadAngle * 1.15));
              const radius = 3.4 + row * 1.9;
              goalX = this.raidRallyPoint.x + Math.sin(slotAngle) * radius;
              goalZ = this.raidRallyPoint.z - 0.3 + Math.cos(slotAngle) * radius;
              moveSpd = 4.1;
            }
          } else if (this.raidWpIndex < this.raidRoute.length) {
            const wp = this.raidRoute[this.raidWpIndex];
            goalX = wp.x + this.raidSpread.x;
            goalZ = wp.z + this.raidSpread.z;
            const dWp = Math.hypot(wp.x - this.root.position.x, wp.z - this.root.position.z);
            if (dWp < 4.2) {
              this.raidWpIndex += 1;
            }
          } else {
            // Reached enemy district gathering spot — spread across the open plaza looking for rivals
            const last = this.raidRoute[this.raidRoute.length - 1] ?? { x: 0, z: 0 };
            goalX = last.x + this.raidSpread.x * 1.35;
            goalZ = last.z + this.raidSpread.z * 1.35;
            moveSpd = 2.1;
          }

          const rdx = goalX - this.root.position.x;
          const rdz = goalZ - this.root.position.z;
          const rDist = Math.hypot(rdx, rdz);
          if (rDist > 0.65) {
            const step = Math.min(rDist, moveSpd * dt);
            let nextX = this.root.position.x + (rdx / rDist) * step;
            let nextZ = this.root.position.z + (rdz / rDist) * step;
            for (const other of npcs) {
              if (other === this || other.profile.knockedOut) continue;
              const sx = nextX - other.root.position.x;
              const sz = nextZ - other.root.position.z;
              const sd = Math.hypot(sx, sz);
              if (sd > 0.01 && sd < 1.15) {
                const push = ((1.15 - sd) / 1.15) * 1.6 * dt;
                nextX += (sx / sd) * push;
                nextZ += (sz / sd) * push;
              }
            }
            this.root.position.x = THREE.MathUtils.clamp(
              nextX,
              -WORLD_HALF_SIZE + 14,
              WORLD_HALF_SIZE - 14,
            );
            this.root.position.z = THREE.MathUtils.clamp(
              nextZ,
              -166,
              WORLD_HALF_SIZE - 14,
            );
            const lookYaw = Math.atan2(rdx, rdz);
            let diff = lookYaw - this.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.yaw += diff * Math.min(1, dt * 8);
            this.root.rotation.y = this.yaw;

            this.walkPhase += dt * (moveSpd * 3.6);
            const s = Math.sin(this.walkPhase);
            this.leftLeg.hip.rotation.x = s * 0.56;
            this.rightLeg.hip.rotation.x = -s * 0.56;
            this.leftLeg.knee.rotation.x = Math.max(0, -s) * 0.7;
            this.rightLeg.knee.rotation.x = Math.max(0, s) * 0.7;
            applyArmPose(
              -0.42 + s * 0.44, 0, -0.18, -0.95, 0, 0,
              -0.42 - s * 0.44, 0, 0.18, -0.95, 0, 0,
              14,
            );
          } else if (isRallying && this.raidRallyPoint) {
            // Animated meeting on the rink: leader speeches with big hand gestures, crowd listens & talks!
            this.walkPhase += dt * (this.isLeader ? 3.8 : 2.3 + (idx % 5) * 0.35);
            const talkingNow = this.speechTimer > 0;
            if (this.isLeader) {
              // Leader faces the crowd (+Z) and sweeps gaze across the patsans while talking
              const sweepYaw = Math.sin(this.walkPhase * 0.42) * 0.52;
              let diff = sweepYaw - this.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              this.yaw += diff * Math.min(1, dt * 5);
              this.root.rotation.y = this.yaw;
              this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0.04, 8, dt);
              this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, -0.04, 8, dt);
              this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0.05, 8, dt);
              this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0.05, 8, dt);
              this.headGroup.rotation.x = THREE.MathUtils.damp(
                this.headGroup.rotation.x,
                talkingNow ? Math.sin(this.walkPhase * 2.2) * 0.09 : 0.02,
                8,
                dt,
              );
              const g1 = Math.sin(this.walkPhase * 1.4);
              const g2 = Math.cos(this.walkPhase * 1.1);
              applyArmPose(
                talkingNow ? -1.05 + g1 * 0.28 : -0.35,
                0.15,
                -0.25 + g2 * 0.12,
                talkingNow ? -0.95 + g2 * 0.28 : -0.45,
                0,
                0,
                talkingNow ? -1.35 + g2 * 0.35 : -0.55 + g1 * 0.15,
                -0.18,
                0.28 - g1 * 0.14,
                talkingNow ? -0.78 + g1 * 0.34 : -0.65,
                0,
                0,
                10,
              );
            } else {
              // Crowd looks at the leader (or turns slightly to neighbor when chatting!)
              const focusX = leaderNode ? leaderNode.root.position.x : this.raidRallyPoint.x;
              const focusZ = leaderNode ? leaderNode.root.position.z : this.raidRallyPoint.z - 2.4;
              const glanceOffset = talkingNow ? Math.sin(this.walkPhase * 1.7 + idx) * 0.42 : Math.sin(this.walkPhase * 0.55 + idx * 2.1) * 0.18;
              const targetYaw = Math.atan2(focusX - this.root.position.x, focusZ - this.root.position.z) + glanceOffset;
              let diff = targetYaw - this.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              this.yaw += diff * Math.min(1, dt * 5);
              this.root.rotation.y = this.yaw;

              // Subtle restless shifting, head nods, and animated gesturing when talking
              const shift = Math.sin(this.walkPhase * 0.9 + idx) * 0.06;
              this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, shift, 6, dt);
              this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, -shift, 6, dt);
              this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0.06, 6, dt);
              this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0.06, 6, dt);
              this.headGroup.rotation.x = THREE.MathUtils.damp(
                this.headGroup.rotation.x,
                talkingNow ? Math.sin(this.walkPhase * 2.8) * 0.1 : Math.sin(this.walkPhase * 1.1 + idx) * 0.05,
                8,
                dt,
              );
              const wave = Math.sin(this.walkPhase * 1.6 + idx);
              applyArmPose(
                talkingNow ? -0.78 + wave * 0.25 : -0.18 + shift * 0.6,
                0.08,
                -0.18,
                talkingNow ? -1.05 + wave * 0.22 : -0.38,
                0,
                0,
                talkingNow ? -0.92 - wave * 0.28 : -0.22 - shift * 0.6,
                -0.08,
                0.18,
                talkingNow ? -0.88 - wave * 0.22 : -0.44,
                0,
                0,
                9,
              );
            }
          } else {
            this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0.08, 8, dt);
            this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, -0.08, 8, dt);
            applyArmPose(-0.95, 0.12, -0.18, -1.15, 0.22, 0, -0.95, -0.12, 0.18, -1.15, -0.22, 0, 10);
          }
          return;
        }

        if (this.aiState === 'fight') {
          this.aiTimer -= dt;
          this.attackCooldown = Math.max(0, this.attackCooldown - dt);

          const toX = playerX - this.root.position.x;
          const toZ = playerZ - this.root.position.z;
          const dist = Math.hypot(toX, toZ);
          if (this.aiTimer <= 0 || dist > 32) {
            this.aiState = 'patrol';
            this.setExpression('neutral');
            return;
          }

          const targetYaw = Math.atan2(toX, toZ);
          let diff = targetYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 11);
          this.root.rotation.y = this.yaw;

          const nx = dist > 0.05 ? toX / dist : 0;
          const nz = dist > 0.05 ? toZ / dist : 1;

          // Step toward player in a fanning crowd ring so 20 fighters rush together without overlapping
          let moving = false;
          let moveDir = 0;
          const crowdAngle = (idx * 2.39996) % (Math.PI * 2);
          const flankX = playerX + Math.cos(crowdAngle) * 1.55;
          const flankZ = playerZ + Math.sin(crowdAngle) * 1.55;
          const toFlankX = flankX - this.root.position.x;
          const toFlankZ = flankZ - this.root.position.z;
          const flankDist = Math.hypot(toFlankX, toFlankZ);
          if (dist > 2.05) {
            const chaseSpeed = 4.45;
            let nextX =
              this.root.position.x + (flankDist > 0.25 ? (toFlankX / flankDist) : nx) * chaseSpeed * dt;
            let nextZ =
              this.root.position.z + (flankDist > 0.25 ? (toFlankZ / flankDist) : nz) * chaseSpeed * dt;
            for (const other of npcs) {
              if (other === this || other.profile.knockedOut) continue;
              const sx = nextX - other.root.position.x;
              const sz = nextZ - other.root.position.z;
              const sd = Math.hypot(sx, sz);
              if (sd > 0.01 && sd < 1.05) {
                const push = ((1.05 - sd) / 1.05) * 1.8 * dt;
                nextX += (sx / sd) * push;
                nextZ += (sz / sd) * push;
              }
            }
            this.root.position.x = THREE.MathUtils.clamp(
              nextX,
              -WORLD_HALF_SIZE + 14,
              WORLD_HALF_SIZE - 14,
            );
            this.root.position.z = THREE.MathUtils.clamp(
              nextZ,
              -166,
              WORLD_HALF_SIZE - 14,
            );
            moving = true;
            moveDir = 1;
          } else if (dist < 1.25) {
            this.root.position.x = THREE.MathUtils.clamp(
              this.root.position.x - nx * 1.4 * dt,
              -WORLD_HALF_SIZE + 14,
              WORLD_HALF_SIZE - 14,
            );
            this.root.position.z = THREE.MathUtils.clamp(
              this.root.position.z - nz * 1.4 * dt,
              -166,
              WORLD_HALF_SIZE - 14,
            );
            moving = true;
            moveDir = -1;
          }

          if (moving) {
            this.walkPhase += dt * (moveDir > 0 ? 10.2 : 6.0);
            const s = Math.sin(this.walkPhase);
            this.leftLeg.hip.rotation.x = s * 0.45;
            this.rightLeg.hip.rotation.x = -s * 0.45;
            this.leftLeg.knee.rotation.x = Math.max(0, -s) * 0.58;
            this.rightLeg.knee.rotation.x = Math.max(0, s) * 0.58;
          } else {
            this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0.16, 10, dt);
            this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, -0.14, 10, dt);
            this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0.16, 10, dt);
            this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0.12, 10, dt);
          }

          // Start a telegraphed punch when in range!
          if (this.attackAnimTimer <= 0 && this.attackCooldown <= 0 && dist <= 2.35) {
            this.attackAnimTimer = 0.001;
            this.attackDidHit = false;
            const heavyRoll = Math.random() < 0.34;
            this.attackAnimKind = heavyRoll ? 'heavy' : this.nextPunchLeft ? 'jabL' : 'jabR';
            this.nextPunchLeft = !this.nextPunchLeft;
            this.attackCooldown = heavyRoll ? 1.25 : 0.78 + Math.random() * 0.35;
          }

          // EXACT MIRROR of playerBody.ts orthodox boxing guard & real punches!
          const guardBob = Math.sin(this.walkPhase * 1.4) * 0.03;
          let torsoTwistY = -0.12;
          let tLShX = -1.22 + guardBob, tLShY = 0.08, tLShZ = -0.16, tLElX = -1.12, tLElY = 0.24, tLWrY = 0;
          let tRShX = -1.16 + guardBob, tRShY = -0.1, tRShZ = 0.16, tRElX = -1.22, tRElY = -0.26, tRWrY = 0;

          if (this.attackAnimTimer > 0) {
            const dur = this.attackAnimKind === 'heavy' ? 0.62 : 0.36;
            this.attackAnimTimer += dt / dur;
            const t = Math.min(1, this.attackAnimTimer);
            const arc = Math.sin(t * Math.PI);
            const hitPoint = this.attackAnimKind === 'heavy' ? 0.56 : 0.45;

            if (this.attackAnimKind === 'jabL') {
              torsoTwistY = THREE.MathUtils.lerp(-0.12, 0.22, arc);
              tLShX = THREE.MathUtils.lerp(tLShX, -1.8, arc);
              tLShY = THREE.MathUtils.lerp(tLShY, 0.2, arc);
              tLShZ = THREE.MathUtils.lerp(tLShZ, -0.04, arc);
              tLElX = THREE.MathUtils.lerp(tLElX, -0.08, arc);
              tLElY = THREE.MathUtils.lerp(tLElY, 0, arc);
              tLWrY = THREE.MathUtils.lerp(0, 1.45, arc); // pronate palm-down!
            } else if (this.attackAnimKind === 'jabR') {
              torsoTwistY = THREE.MathUtils.lerp(-0.12, -0.28, arc);
              tRShX = THREE.MathUtils.lerp(tRShX, -1.8, arc);
              tRShY = THREE.MathUtils.lerp(tRShY, -0.22, arc);
              tRShZ = THREE.MathUtils.lerp(tRShZ, 0.04, arc);
              tRElX = THREE.MathUtils.lerp(tRElX, -0.08, arc);
              tRElY = THREE.MathUtils.lerp(tRElY, 0, arc);
              tRWrY = THREE.MathUtils.lerp(0, -1.45, arc); // pronate palm-down!
            } else {
              // Telegraphed cocked windup -> sweeping right hook across center!
              if (t < 0.36) {
                const w = t / 0.36;
                torsoTwistY = THREE.MathUtils.lerp(-0.12, 0.28, w);
                tRShX = THREE.MathUtils.lerp(tRShX, -1.04, w);
                tRShY = THREE.MathUtils.lerp(tRShY, 0.52, w);
                tRShZ = THREE.MathUtils.lerp(tRShZ, 0.52, w);
                tRElX = THREE.MathUtils.lerp(tRElX, -1.35, w);
              } else {
                const s = (t - 0.36) / 0.64;
                const p = Math.sin(s * Math.PI);
                torsoTwistY = THREE.MathUtils.lerp(0.28, -0.38, p);
                tRShX = THREE.MathUtils.lerp(-1.04, -1.74, p);
                tRShY = THREE.MathUtils.lerp(0.52, -0.58, p);
                tRShZ = THREE.MathUtils.lerp(0.52, -0.04, p);
                tRElX = THREE.MathUtils.lerp(-1.35, -0.45, p);
                tRElY = THREE.MathUtils.lerp(-0.26, -0.42, p);
                tRWrY = THREE.MathUtils.lerp(0, -1.5, p);
              }
            }

            if (!this.attackDidHit && t >= hitPoint) {
              this.attackDidHit = true;
              if (dist <= 2.65) {
                const dmg = this.attackAnimKind === 'heavy' ? 20 : 11;
                onPlayerHit?.(
                  dmg,
                  this.attackAnimKind === 'heavy' ? 'heavy' : 'jab',
                  this.root.position.x,
                  this.root.position.z,
                  this,
                );
              }
            }

            if (t >= 1) {
              this.attackAnimTimer = 0;
            }
          }

          this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, torsoTwistY, 16, dt);
          this.bodyPivot.rotation.x = THREE.MathUtils.damp(
            this.bodyPivot.rotation.x,
            this.attackAnimTimer > 0.35 ? 0.14 : 0.06,
            10,
            dt,
          );
          applyArmPose(
            tLShX, tLShY, tLShZ, tLElX, tLElY, tLWrY,
            tRShX, tRShY, tRShZ, tRElX, tRElY, tRWrY,
            this.attackAnimTimer > 0 ? 28 : 14,
          );
          return;
        }

        // GANG SURROUND CIRCLE: stand around player looking cocky/intimidating!
        if (this.surroundTarget) {
          const angle = (this.squadSlot / 4) * Math.PI * 2 + 0.35;
          const radius = this.isLeader ? 2.15 : 2.85;
          const gx = this.surroundTarget.x + Math.cos(angle) * radius;
          const gz = this.surroundTarget.z + Math.sin(angle) * radius;
          const sdx = gx - this.root.position.x;
          const sdz = gz - this.root.position.z;
          const sDist = Math.hypot(sdx, sdz);

          if (sDist > 0.25) {
            const step = Math.min(sDist, 2.55 * dt);
            this.root.position.x += (sdx / sDist) * step;
            this.root.position.z += (sdz / sDist) * step;
            this.walkPhase += dt * 7.2;
            const s = Math.sin(this.walkPhase);
            this.leftLeg.hip.rotation.x = s * 0.36;
            this.rightLeg.hip.rotation.x = -s * 0.36;
            this.leftLeg.knee.rotation.x = Math.max(0, -s) * 0.48;
            this.rightLeg.knee.rotation.x = Math.max(0, s) * 0.48;
          } else {
            this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0.04, 10, dt);
            this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, -0.04, 10, dt);
            this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0.06, 10, dt);
            this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0.04, 10, dt);
          }

          // Turn straight inward to stare down the player with slight intimidating side-tilt
          const lookYaw = Math.atan2(playerX - this.root.position.x, playerZ - this.root.position.z);
          let diff = lookYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 8);
          this.root.rotation.y = this.yaw;
          this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, 0.08, 8, dt);

          // Cocky intimidating pose: hands casually tucked/half-folded near chest
          applyArmPose(
            -0.38, 0.38, -0.26, -1.15, 0.25, 0,
            -0.36, -0.38, 0.26, -1.18, -0.25, 0,
            8,
          );
          return;
        }

        // FOLLOW PLAYER SQUAD MODE (Старик / Старший leading their gang across Kazan!)
        if (this.followPlayerTarget) {
          this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, 0, 8, dt);
          const fdx = this.followPlayerTarget.x - this.root.position.x;
          const fdz = this.followPlayerTarget.z - this.root.position.z;
          const fDist = Math.hypot(fdx, fdz);
          if (fDist > 0.7) {
            const moveSpd = fDist > 30 ? 11.5 : fDist > 12 ? 9.4 : fDist > 5 ? 7.8 : fDist > 2.2 ? 5.1 : 3.2;
            const step = Math.min(fDist, moveSpd * dt);
            let nextX = this.root.position.x + (fdx / fDist) * step;
            let nextZ = this.root.position.z + (fdz / fDist) * step;
            for (const other of npcs) {
              if (other === this || other.profile.knockedOut) continue;
              const sx = nextX - other.root.position.x;
              const sz = nextZ - other.root.position.z;
              const sd = Math.hypot(sx, sz);
              if (sd > 0.01 && sd < 1.05) {
                const push = ((1.05 - sd) / 1.05) * 1.4 * dt;
                nextX += (sx / sd) * push;
                nextZ += (sz / sd) * push;
              }
            }
            this.root.position.x = THREE.MathUtils.clamp(
              nextX,
              -WORLD_HALF_SIZE + 14,
              WORLD_HALF_SIZE - 14,
            );
            this.root.position.z = THREE.MathUtils.clamp(
              nextZ,
              -166,
              WORLD_HALF_SIZE - 14,
            );
            const targetYaw = Math.atan2(fdx, fdz);
            let diff = targetYaw - this.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.yaw += diff * Math.min(1, dt * 9);
            this.root.rotation.y = this.yaw;

            this.walkPhase += dt * Math.min(17.5, moveSpd * 3.1);
            const s = Math.sin(this.walkPhase);
            this.leftLeg.hip.rotation.x = s * 0.52;
            this.rightLeg.hip.rotation.x = -s * 0.52;
            this.leftLeg.knee.rotation.x = Math.max(0, -s) * 0.65;
            this.rightLeg.knee.rotation.x = Math.max(0, s) * 0.65;
            applyArmPose(
              s * 0.42 - 0.14, 0, -0.14, -0.35 - Math.max(0, s) * 0.28, 0, 0,
              -s * 0.42 - 0.14, 0, 0.14, -0.35 - Math.max(0, -s) * 0.28, 0, 0,
              14,
            );
          } else {
            const lookYaw = Math.atan2(playerX - this.root.position.x, playerZ - this.root.position.z);
            let diff = lookYaw - this.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.yaw += diff * Math.min(1, dt * 5);
            this.root.rotation.y = this.yaw;
            this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0, 8, dt);
            this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, 0, 8, dt);
            this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0, 8, dt);
            this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0, 8, dt);
            applyArmPose(-0.12, 0, -0.14, -0.28, 0, 0, -0.12, 0, 0.14, -0.28, 0, 0, 10);
          }
          return;
        }

        // CHUSHPAN SEEKING PLAYER TO GET RECRUITED («ПРИШИТЬСЯ» к Старшему / Авторитету!)
        if (this.recruitCooldown > 0) {
          this.recruitCooldown = Math.max(0, this.recruitCooldown - dt);
        }
        if (this.seekingRecruit && this.profile.role === 'chushpan') {
          this.recruitTimer -= dt;
          const rdx = playerX - this.root.position.x;
          const rdz = playerZ - this.root.position.z;
          const rDist = Math.hypot(rdx, rdz);
          if (this.recruitTimer <= 0 || rDist > 72 || playerX > 9000) {
            this.seekingRecruit = false;
            this.recruitCooldown = 45;
          } else {
            const lookYaw = Math.atan2(rdx, rdz);
            let diff = lookYaw - this.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.yaw += diff * Math.min(1, dt * 8);
            this.root.rotation.y = this.yaw;
            this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, 0, 8, dt);

            if (rDist > 2.65) {
              const spd = rDist > 10 ? 3.9 : 2.85;
              const step = Math.min(rDist - 2.3, spd * dt);
              this.root.position.x = THREE.MathUtils.clamp(
                this.root.position.x + (rdx / rDist) * step,
                -WORLD_HALF_SIZE + 14,
                WORLD_HALF_SIZE - 14,
              );
              this.root.position.z = THREE.MathUtils.clamp(
                this.root.position.z + (rdz / rDist) * step,
                -166,
                WORLD_HALF_SIZE - 14,
              );
              this.walkPhase += dt * spd * 3.2;
              const sw = Math.sin(this.walkPhase);
              this.leftLeg.hip.rotation.x = sw * 0.48;
              this.rightLeg.hip.rotation.x = -sw * 0.48;
              this.leftLeg.knee.rotation.x = Math.max(0, -sw) * 0.58;
              this.rightLeg.knee.rotation.x = Math.max(0, sw) * 0.58;
              applyArmPose(
                sw * 0.36 - 0.1, 0, -0.14, -0.28, 0, 0,
                -sw * 0.36 - 0.1, 0, 0.14, -0.28, 0, 0,
                14,
              );
            } else {
              this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0, 8, dt);
              this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, 0, 8, dt);
              this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0, 8, dt);
              this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0, 8, dt);
              // Respectful wave / attention pose
              applyArmPose(
                -0.15, 0, -0.14, -0.35, 0, 0,
                -1.35 + Math.sin(this.recruitTimer * 4) * 0.12, -0.15, 0.24, -0.65, 0, 0,
                10,
              );
            }
            return;
          }
        }

        // Normal walking patrol (squad flankers follow their leader!)
        this.torsoGroup.rotation.y = THREE.MathUtils.damp(this.torsoGroup.rotation.y, 0, 8, dt);
        let goalX = this.waypoints[this.wpIndex].x;
        let goalZ = this.waypoints[this.wpIndex].z;
        let isFollowingLeader = false;

        if (this.squadId && !this.isLeader) {
          const leader = npcs.find(
            (n) => n.squadId === this.squadId && n.isLeader && !n.profile.knockedOut,
          );
          if (leader) {
            isFollowingLeader = true;
            const ls = Math.sin(leader.yaw);
            const lc = Math.cos(leader.yaw);
            goalX = leader.root.position.x + lc * this.squadOffset.x + ls * this.squadOffset.z;
            goalZ = leader.root.position.z - ls * this.squadOffset.x + lc * this.squadOffset.z;
          }
        }

        const dx = goalX - this.root.position.x;
        const dz = goalZ - this.root.position.z;
        const dist = Math.hypot(dx, dz);

        if (!isFollowingLeader && dist < 0.8) {
          this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
        } else if (dist > (isFollowingLeader ? 0.55 : 0.2)) {
          const pDist = Math.hypot(playerX - this.root.position.x, playerZ - this.root.position.z);
          if (pDist > 1.35 || isFollowingLeader) {
            const moveSpd = isFollowingLeader && dist > 3.2 ? this.speed * 1.45 : this.speed;
            const step = Math.min(dist, moveSpd * dt);
            this.root.position.x += (dx / dist) * step;
            this.root.position.z += (dz / dist) * step;
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - this.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.yaw += diff * Math.min(1, dt * 6);
            this.root.rotation.y = this.yaw;

            this.walkPhase += dt * (moveSpd * 4.2);
            const s = Math.sin(this.walkPhase);
            this.leftLeg.hip.rotation.x = s * 0.42;
            this.rightLeg.hip.rotation.x = -s * 0.42;
            this.leftLeg.knee.rotation.x = Math.max(0, -s) * 0.55;
            this.rightLeg.knee.rotation.x = Math.max(0, s) * 0.55;
            applyArmPose(
              s * 0.34 - 0.08, 0, -0.13, -0.24 - Math.max(0, s) * 0.22, 0, 0,
              -s * 0.34 - 0.08, 0, 0.13, -0.24 - Math.max(0, -s) * 0.22, 0, 0,
              12,
            );
          }
        } else {
          this.leftLeg.hip.rotation.x = THREE.MathUtils.damp(this.leftLeg.hip.rotation.x, 0, 8, dt);
          this.rightLeg.hip.rotation.x = THREE.MathUtils.damp(this.rightLeg.hip.rotation.x, 0, 8, dt);
          this.leftLeg.knee.rotation.x = THREE.MathUtils.damp(this.leftLeg.knee.rotation.x, 0, 8, dt);
          this.rightLeg.knee.rotation.x = THREE.MathUtils.damp(this.rightLeg.knee.rotation.x, 0, 8, dt);
          applyArmPose(-0.08, 0, -0.14, -0.24, 0, 0, -0.08, 0, 0.14, -0.24, 0, 0, 8);
        }
      },

      dispose() {
        faceTexture.dispose();
        if (nameTexture) nameTexture.dispose();
        if (nameSprite) nameSprite.material.dispose();
        if (this.speechTexture) this.speechTexture.dispose();
        if (this.speechSprite) this.speechSprite.material.dispose();
        npcMats.forEach((m) => m.dispose());
        if (this.bloodPuddle) group.remove(this.bloodPuddle);
      },
    };

    group.add(root);
    npcs.push(npc);
    return npc;
  };

  NPC_SPAWNS.forEach((def, idx) => {
    buildNpc(def, idx, false, true);
  });

  const RAID_NICKNAMES: Record<GangId, string[]> = {
    universam: ['Кувалда', 'Гвоздь', 'Буран', 'Танк', 'Шип', 'Бритва', 'Кремень', 'Барс', 'Град', 'Лом', 'Слон', 'Крот', 'Рембо', 'Сумрак', 'Буйный', 'Штык', 'Молох', 'Якут'],
    khadi_taktash: ['Змей', 'Упырь', 'Вулкан', 'Шпала', 'Коршун', 'Дым', 'Клык', 'Гриф', 'Седой', 'Кобра', 'Оса', 'Чёрт', 'Койот', 'Фарт', 'Пика', 'Снайп', 'Резак', 'Капкан'],
    razyezd: ['Трактор', 'Поршень', 'Болт', 'Штуцер', 'Гарь', 'Ключ', 'Трос', 'Чугун', 'Бак', 'Кран', 'Мотор', 'Вихрь', 'Сажа', 'Руль', 'Сварка', 'Цепь', 'Пыль', 'Уголь'],
    chainiki: ['Кипяток', 'Заварка', 'Кранчик', 'Крышка', 'Свист', 'Носик', 'Чайный', 'Ситец', 'Колос', 'Тонкий', 'Звонок', 'Диск', 'Шлягер', 'Ритм', 'Пластик', 'Бас', 'Ток', 'Блик'],
    dom_byta: ['Шов', 'Лекало', 'Сапожник', 'Клей', 'Игла', 'Напёрсток', 'Крой', 'Каблук', 'Ремень', 'Щётка', 'Блеск', 'Латка', 'Ворс', 'Кассета', 'Афиша', 'Билет', 'Будка', 'Экран'],
    sovetskie: ['Вымпел', 'Турник', 'Парта', 'Глобус', 'Марш', 'Рапорт', 'Пионер', 'Штурм', 'Плац', 'Строй', 'Флаг', 'Сталь', 'Мел', 'Атлет', 'Звено', 'Сбор', 'Школа', 'Устав'],
    tyap_lyap: ['Кастет', 'Свая', 'Якорь', 'Лёд', 'Полынья', 'Трос', 'Буксир', 'Баржа', 'Шквал', 'Берег', 'Топор', 'Сталь', 'Крюк', 'Багор', 'Пирс', 'Причал', 'Мост', 'Затон'],
  };
  const NEUTRAL_NICKNAMES = [
    'Бурый', 'Скворец', 'Чибис', 'Лис', 'Сом', 'Ёжик', 'Краб', 'Бобёр', 'Сыч', 'Дрозд',
    'Кедр', 'Шустрый', 'Комар', 'Ворон', 'Снегирь', 'Жук', 'Меткий', 'Шпрот', 'Боксёр', 'Рябой',
  ];
  const RAID_COATS: Record<GangId, number[]> = {
    universam: [0x263448, 0x7a282c, 0x3b483a, 0x1e222a, 0x2c4b73],
    khadi_taktash: [0x5c1e24, 0x243a32, 0x20242c, 0x3b3532, 0x2a4562],
    razyezd: [0x262930, 0x8e4c28, 0x3c5848, 0x4b4254, 0x3c526b],
    chainiki: [0x1e3c4c, 0x29465a, 0x323b44, 0x223846, 0x284e62],
    dom_byta: [0x2a4032, 0x344a3c, 0x423a32, 0x2a362e, 0x365242],
    sovetskie: [0x3b284e, 0x453258, 0x2f2838, 0x383244, 0x4b2f60],
    tyap_lyap: [0x1c1e24, 0x4c1d28, 0x282b32, 0x3b242a, 0x242028],
  };
  const CIVIL_COATS = [0x4c545e, 0x5c4b3f, 0x3e4d5a, 0x625a52, 0x465249, 0x6e4a44, 0x363b42];
  const RAID_HATS: HatStyle[] = ['beanie', 'flatcap', 'ushanka_up', 'furhat', 'none'];
  const RAID_STRIPES = [0xffffff, 0xd93832, 0xefd864];
  const RAID_SKINS = ['#e5c1a4', '#dfb89b', '#dbb496', '#e8c6a8', '#dcba9c'];
  const RAID_HAIRS = ['#1f1814', '#2c2118', '#36271d', '#251c16'];

  // Guarantee EVERY district on the map has at least 20-22 living residents belonging to its local gang!
  type DistrictZone = {
    id: string;
    label: string;
    gangId: GangId | null;
    targetCount: number;
    patsanRatio: number;
    spots: { minX: number; maxX: number; minZ: number; maxZ: number }[];
  };
  const DISTRICT_POPULATION_ZONES: DistrictZone[] = [
    {
      id: 'universam',
      label: 'с Универсама',
      gangId: 'universam',
      targetCount: 22,
      patsanRatio: 0.72,
      spots: [
        { minX: -14, maxX: 14, minZ: -11, maxZ: 8 },
        { minX: -20, maxX: 20, minZ: 14, maxZ: 34 },
        { minX: -36, maxX: 36, minZ: 38, maxZ: 44 },
        { minX: -14, maxX: 14, minZ: -19, maxZ: -14 },
      ],
    },
    {
      id: 'khadi_taktash',
      label: 'с Хади Такташа',
      gangId: 'khadi_taktash',
      targetCount: 22,
      patsanRatio: 0.74,
      spots: [
        { minX: 100, maxX: 120, minZ: 69, maxZ: 86 },
        { minX: 103, maxX: 117, minZ: 91, maxZ: 129 },
        { minX: 100, maxX: 120, minZ: 134, maxZ: 151 },
      ],
    },
    {
      id: 'razyezd',
      label: 'с Разъезда',
      gangId: 'razyezd',
      targetCount: 22,
      patsanRatio: 0.74,
      spots: [
        { minX: -118, maxX: -100, minZ: -122, maxZ: -84 },
        { minX: -120, maxX: -84, minZ: -70, maxZ: -56 },
        { minX: -88, maxX: -70, minZ: -116, maxZ: -70 },
      ],
    },
    {
      id: 'dk',
      label: 'с ДК Ленина (Чайники)',
      gangId: 'chainiki',
      targetCount: 22,
      patsanRatio: 0.72,
      spots: [
        { minX: 82, maxX: 134, minZ: -98, maxZ: -64 },
      ],
    },
    {
      id: 'pobeda',
      label: 'с Дома Быта',
      gangId: 'dom_byta',
      targetCount: 22,
      patsanRatio: 0.72,
      spots: [
        { minX: -102, maxX: -60, minZ: 18, maxZ: 56 },
      ],
    },
    {
      id: 'school',
      label: 'с Советских (Школа №42)',
      gangId: 'sovetskie',
      targetCount: 22,
      patsanRatio: 0.72,
      spots: [
        { minX: -80, maxX: -50, minZ: 74, maxZ: 134 },
      ],
    },
    {
      id: 'river',
      label: 'с Набережной (Тяп-Ляп)',
      gangId: 'tyap_lyap',
      targetCount: 22,
      patsanRatio: 0.72,
      spots: [
        { minX: -84, maxX: 84, minZ: -174, maxZ: -158 },
      ],
    },
  ];

  // Deterministic seeded pseudo-random so every district layout is varied yet stable
  let popSeed = 198907;
  const popRnd = () => {
    popSeed = (popSeed * 1664525 + 1013904223) >>> 0;
    return popSeed / 0xffffffff;
  };
  const pickPoint = (spots: { minX: number; maxX: number; minZ: number; maxZ: number }[]) => {
    const s = spots[Math.floor(popRnd() * spots.length)];
    return {
      x: s.minX + popRnd() * (s.maxX - s.minX),
      z: s.minZ + popRnd() * (s.maxZ - s.minZ),
    };
  };

  let popSeq = 0;
  for (const zone of DISTRICT_POPULATION_ZONES) {
    const existing = npcs.filter((n) => n.profile.districtId === zone.id).length;
    const toAdd = Math.max(0, zone.targetCount - existing);
    for (let i = 0; i < toAdd; i++) {
      const p0 = pickPoint(zone.spots);
      const p1 = pickPoint(zone.spots);
      const p2 = pickPoint(zone.spots);
      const isPatsan = popRnd() < zone.patsanRatio;
      const gangId = zone.gangId;
      const nameList = gangId ? RAID_NICKNAMES[gangId] : NEUTRAL_NICKNAMES;
      const coats = isPatsan && gangId ? RAID_COATS[gangId] : CIVIL_COATS;
      const behavior: MoneyBehavior = isPatsan
        ? 'actually_empty'
        : popRnd() < 0.38
          ? 'give_honestly'
          : popRnd() < 0.72
            ? 'lie_no_money'
            : 'actually_empty';
      const money = !isPatsan && behavior !== 'actually_empty' ? 15 + Math.floor(popRnd() * 45) : 0;

      const def: NpcSpawnDef = {
        id: `pop_${zone.id}_${i}`,
        role: isPatsan ? 'patsan' : 'chushpan',
        nickname: isPatsan ? nameList[(i + popSeq) % nameList.length] : undefined,
        districtId: zone.id,
        districtLabel: zone.label,
        squadId: isPatsan && gangId ? gangId : undefined,
        gangName: isPatsan && gangId ? GANG_NAMES[gangId] : undefined,
        behavior,
        moneyKopecks: money,
        waypoints: [p0, p1, p2],
        coatColor: coats[(i + popSeq) % coats.length],
        coatTrimColor: popRnd() < 0.5 ? 0xe4e8ee : 0x262a30,
        pantsColor: isPatsan ? 0x1a202a : 0x2c3038,
        hasPantStripes: isPatsan,
        pantStripeColor: RAID_STRIPES[(i + popSeq) % RAID_STRIPES.length],
        hatStyle: RAID_HATS[(i + popSeq) % RAID_HATS.length],
        hatColor: popRnd() < 0.5 ? 0x22262e : 0x453b34,
        scarfColor: popRnd() < 0.45 ? 0x8f2428 : popRnd() < 0.75 ? 0x3b424c : null,
        bootColor: popRnd() < 0.55 ? 0x201e1c : 0xd0d4da,
        skinTone: RAID_SKINS[(i + popSeq) % RAID_SKINS.length],
        hairColor: RAID_HAIRS[(i + popSeq) % RAID_HAIRS.length],
        scale: 0.96 + popRnd() * 0.1,
      };
      buildNpc(def, 40 + popSeq, false, false);
      popSeq++;
    }
  }

  const spawnRaidFighter = (gangId: GangId, x: number, z: number, seq: number): NpcEntity => {
    const names = RAID_NICKNAMES[gangId];
    const coats = RAID_COATS[gangId];
    const def: NpcSpawnDef = {
      id: `raid_${gangId}_${seq}_${Date.now() % 9999}`,
      role: 'patsan',
      nickname: names[seq % names.length],
      districtId: gangId,
      districtLabel: GANG_DISTRICT_LABELS[gangId],
      squadId: gangId,
      gangName: GANG_NAMES[gangId],
      behavior: 'actually_empty',
      moneyKopecks: 0,
      waypoints: [{ x, z }],
      coatColor: coats[seq % coats.length],
      coatTrimColor: seq % 2 === 0 ? 0xe6eaf0 : 0x24282e,
      pantsColor: 0x1a202a,
      hasPantStripes: true,
      pantStripeColor: RAID_STRIPES[seq % RAID_STRIPES.length],
      hatStyle: RAID_HATS[seq % RAID_HATS.length],
      hatColor: seq % 2 === 0 ? 0x22262e : 0x3e352e,
      scarfColor: seq % 3 === 0 ? 0x8f2428 : seq % 3 === 1 ? 0x3b424c : null,
      bootColor: seq % 2 === 0 ? 0x201e1c : 0xd4d8dc,
      skinTone: RAID_SKINS[seq % RAID_SKINS.length],
      hairColor: RAID_HAIRS[seq % RAID_HAIRS.length],
      scale: 0.99 + (seq % 5) * 0.025,
    };
    return buildNpc(def, 200 + seq, true, false);
  };

  const removeExtraRaiders = () => {
    for (let i = npcs.length - 1; i >= 0; i--) {
      const n = npcs[i];
      if (n.isRaidExtra) {
        group.remove(n.root);
        if (n.bloodPuddle) group.remove(n.bloodPuddle);
        n.dispose();
        npcs.splice(i, 1);
      }
    }
  };

  return {
    group,
    npcs,
    spawnRaidFighter,
    removeExtraRaiders,
    dispose: () => {
      npcs.forEach((n) => n.dispose());
      bloodTex.dispose();
      sharedGeos.forEach((g) => g.dispose());
      sharedMats.forEach((m) => m.dispose());
    },
  };
}
