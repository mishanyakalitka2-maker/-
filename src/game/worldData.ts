export type SurfaceType = 'snow' | 'asphalt' | 'ice' | 'concrete' | 'tunnel';

export type TimeOfDay = 'day' | 'sunset' | 'twilight';

export interface DistrictInfo {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  color: string;
  center: { x: number; z: number };
  radius: number;
  spawn: { x: number; z: number; yaw: number };
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  label?: string;
}

export interface RoadSegment {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface PlaqueInfo {
  id: string;
  x: number;
  z: number;
  radius: number;
  title: string;
  text: string;
}

export const WORLD_HALF_SIZE = 255; // playable half extent (~510m x 510m)
export const TERRAIN_SIZE = 1200; // visual winter expanse out to fog horizon

export const ICE_RINK_BOUNDS = {
  minX: -17,
  maxX: 17,
  minZ: -11,
  maxZ: 11,
};

export const TUNNEL_BOUNDS = {
  minX: 98,
  maxX: 122,
  minZ: 88,
  maxZ: 132,
  ceilingY: 6.1,
};

// Kazanka frozen river begins along the far north side
export const RIVER_START_Z = -215;

export const DISTRICTS: DistrictInfo[] = [
  {
    id: 'universam',
    name: 'Двор и каток «Универсам»',
    shortName: 'Универсам',
    subtitle: 'Центральный двор · Хоккейная коробка',
    description:
      'Сердце района: пятиэтажки-хрущёвки образуют закрытый двор, посреди которого залита хоккейная коробка. Напротив — продовольственный магазин «Универсам» и спуск в подвальный штаб.',
    color: '#d97742',
    center: { x: 0, z: 0 },
    radius: 58,
    spawn: { x: 0, z: 24, yaw: 0 }, // looking straight north at the ice rink & Универсам sign
  },
  {
    id: 'khadi_taktash',
    name: 'Тоннель «Хади Такташ»',
    shortName: 'Хади Такташ',
    subtitle: 'Тоннель с хрущёвок · Проход под насыпью',
    description:
      'Проход из двора пятиэтажек-хрущёвок в бетонный тоннель под высокой насыпью. Тусклые натриевые лампы, гулкое эхо шагов и исписанные стены.',
    color: '#c9a24b',
    center: { x: 110, z: 110 },
    radius: 55,
    spawn: { x: 110, z: 72, yaw: Math.PI }, // looking straight south into the tunnel portal
  },
  {
    id: 'razyezd',
    name: 'Гаражи «Разъезд»',
    shortName: 'Разъезд',
    subtitle: 'Гаражный кооператив ГСК · Промзона',
    description:
      'Длинные ряды металлических и кирпичных гаражей за проспектом. Здесь греются у костра в железной бочке, чинят «жигули» и собираются вечерами.',
    color: '#6b9ab8',
    center: { x: -112, z: -102 },
    radius: 62,
    spawn: { x: -82, z: -64, yaw: 0.72 }, // looking NW into the garage rows and fire barrel
  },
  {
    id: 'dk',
    name: 'ДК и площадь',
    shortName: 'ДК / Площадь',
    subtitle: 'Дом культуры им. Ленина · Дискотека',
    description:
      'Массивный советский Дом культуры с колоннадой, широкой лестницей и площадью со стелой. По выходным из окон слышна музыка дискотеки.',
    color: '#b85b5b',
    center: { x: 108, z: -106 },
    radius: 56,
    spawn: { x: 82, z: -64, yaw: -0.62 }, // looking NE at the grand DK facade
  },
  {
    id: 'pobeda',
    name: 'Кинотеатр «Победа»',
    shortName: 'Кинотеатр',
    subtitle: 'Западный проспект · Союзпечать',
    description:
      'Широкий зимний проспект с кинотеатром, афишами, красной будкой телефона-автомата и киоском «Союзпечать» у автобусной остановки.',
    color: '#6f9c7e',
    center: { x: -124, z: 36 },
    radius: 52,
    spawn: { x: -88, z: 36, yaw: Math.PI / 2 }, // looking west at cinema facade
  },
  {
    id: 'school',
    name: 'Школа №42 и пустырь',
    shortName: 'Школа №42',
    subtitle: 'Юго-западный квартал · Теплотрасса',
    description:
      'Кирпичная советская школа с заснеженным стадионом, турниками и надземными трубами теплотрассы вдоль пустыря.',
    color: '#9c7eb8',
    center: { x: -96, z: 112 },
    radius: 52,
    spawn: { x: -64, z: 82, yaw: 2.38 }, // looking SW toward brick school
  },
  {
    id: 'river',
    name: 'Набережная Казанки',
    shortName: 'Набережная',
    subtitle: 'Северный берег · Замёрзшая река',
    description:
      'Открытый продуваемый берег замёрзшей реки Казанки. В зимней дымке на горизонте угадываются силуэты старого города и телебашни.',
    color: '#5b8fa8',
    center: { x: 0, z: -195 },
    radius: 55,
    spawn: { x: 0, z: -168, yaw: 0 }, // looking north across frozen river
  },
];

// Main cleared asphalt road grid (width & depth along X/Z)
export const ROADS: RoadSegment[] = [
  // East-West main central avenue (just south of Универсам rink)
  { x: 0, z: 48, w: 380, d: 14 },
  // East-West north avenue (towards Гаражи & ДК & river)
  { x: 0, z: -56, w: 360, d: 14 },
  // East-West embankment promenade road
  { x: 0, z: -162, w: 360, d: 11 },
  // East-West south avenue (leading past School & into south edge)
  { x: -10, z: 162, w: 330, d: 13 },
  // North-South west prospect (connecting Разъезд, Кинотеатр, Школа)
  { x: -62, z: 12, w: 14, d: 350 },
  // North-South east prospect (connecting ДК, Хади Такташ tunnel)
  { x: 110, z: 0, w: 16, d: 340 },
  // Center connector road north to river
  { x: 0, z: -108, w: 10, d: 108 },
  // Tunnel driveway connector
  { x: 110, z: 110, w: 18, d: 104 },
  // Secondary lane into Гаражи Разъезд
  { x: -105, z: -102, w: 10, d: 88 },
];

// Atmospheric landmark plaques players can inspect with [E]
export const PLAQUES: PlaqueInfo[] = [
  {
    id: 'plaque_universam',
    x: 0,
    z: 14,
    radius: 6,
    title: 'Коробка «Универсам»',
    text: 'Зимой здесь играют в хоккей и собираются пацаны со всего двора. Лёд скользкий — на бегу заносит.',
  },
  {
    id: 'plaque_shtab',
    x: 28,
    z: -18,
    radius: 5.5,
    title: 'Подвальный «Штаб»',
    text: 'Спуск в подвал пятиэтажки. Здесь греются, крутят кассеты и обсуждают дела района.',
  },
  {
    id: 'plaque_tunnel',
    x: 110,
    z: 86,
    radius: 7.5,
    title: 'Тоннель «Хади Такташ»',
    text: 'Тоннель прямо из двора хрущёвок под железнодорожную насыпь. На бетонных стенах свежая краска, внутри гулко разносится каждый шаг.',
  },
  {
    id: 'plaque_fire',
    x: -108,
    z: -88,
    radius: 6,
    title: 'Бочка у гаражей «Разъезд»',
    text: 'В железной бочке потрескивает костёр. Вокруг ряды гаражей ГСК и старые «жигули».',
  },
  {
    id: 'plaque_dk',
    x: 108,
    z: -84,
    radius: 7,
    title: 'ДК имени Ленина',
    text: 'Главная площадь района. По вечерам сюда подтягивается молодёжь на дискотеку.',
  },
  {
    id: 'plaque_cinema',
    x: -108,
    z: 36,
    radius: 6,
    title: 'Кинотеатр «Победа»',
    text: 'Афиша на стене, остановка и красный телефон-автомат. За двушку можно позвонить в город.',
  },
  {
    id: 'plaque_school',
    x: -96,
    z: 96,
    radius: 6.5,
    title: 'Школа №42',
    text: 'Кирпичный фасад, двор с турниками и заснеженная спортплощадка за забором.',
  },
];

export function groundHeightAt(x: number, z: number): number {
  // Subtle natural snow undulation outside roads & flat plazas
  if (z < RIVER_START_Z) {
    return -1.4; // frozen river sits slightly below bank
  }
  if (z < -180) {
    // Gentle slope down from embankment toward river
    const t = Math.min(1, (-180 - z) / (180 - RIVER_START_Z + 360));
    const normT = Math.min(1, (-180 - z) / 35);
    return -1.4 * normT * normT + 0 * t;
  }
  // Keep main playable districts crisp & flat for clean grounding
  if (Math.abs(x) < 190 && Math.abs(z) < 185) {
    return 0;
  }
  // Gentle snow hills past the outer perimeter
  const edge = Math.max(Math.abs(x) - 190, Math.abs(z) - 185, 0);
  const ramp = Math.min(1, edge / 90);
  return (Math.sin(x * 0.017) * Math.cos(z * 0.019) * 3.8 + 1.8) * ramp;
}

export function getSurfaceAt(x: number, z: number): SurfaceType {
  // Inside the ice rink box
  if (
    x >= ICE_RINK_BOUNDS.minX &&
    x <= ICE_RINK_BOUNDS.maxX &&
    z >= ICE_RINK_BOUNDS.minZ &&
    z <= ICE_RINK_BOUNDS.maxZ
  ) {
    return 'ice';
  }
  // Frozen river surface also icy
  if (z < RIVER_START_Z + 4) {
    return 'ice';
  }
  // Inside Khadi Taktash tunnel
  if (
    x >= TUNNEL_BOUNDS.minX &&
    x <= TUNNEL_BOUNDS.maxX &&
    z >= TUNNEL_BOUNDS.minZ &&
    z <= TUNNEL_BOUNDS.maxZ
  ) {
    return 'tunnel';
  }
  // DK plaza concrete
  if (x >= 80 && x <= 136 && z >= -100 && z <= -66) {
    return 'concrete';
  }
  // Universam porch concrete
  if (x >= -26 && x <= 26 && z >= -36 && z <= -18) {
    return 'concrete';
  }
  // Roads
  for (const r of ROADS) {
    if (Math.abs(x - r.x) <= r.w * 0.5 && Math.abs(z - r.z) <= r.d * 0.5) {
      return 'asphalt';
    }
  }
  return 'snow';
}

export function getDistrictAt(x: number, z: number): DistrictInfo {
  let best = DISTRICTS[0];
  let bestDist = Infinity;
  for (const d of DISTRICTS) {
    const dx = x - d.center.x;
    const dz = z - d.center.z;
    const dist = Math.hypot(dx, dz) / d.radius;
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  if (z < -175) {
    return DISTRICTS[6]; // Набережная Казанки
  }
  if (bestDist <= 1.35) {
    return best;
  }
  return DISTRICTS[0]; // default to Универсам neighborhood outskirts
}

export function getNearestPlaque(x: number, z: number): PlaqueInfo | null {
  for (const p of PLAQUES) {
    if (Math.hypot(x - p.x, z - p.z) <= p.radius) {
      return p;
    }
  }
  return null;
}
