import type { GangId } from './npcSystem';

export type WeatherMode = 'clear' | 'snow' | 'blizzard';
export type WeaponId = 'fists' | 'rebar' | 'board' | 'bottle' | 'snowball';
export type ShopId = 'kiosk' | 'komissionka';
export type OutfitId = 'default' | 'olimpika' | 'leather' | 'fufaika';

export const GANG_ACCENT_HEX: Record<GangId, string> = {
  universam: '#e88a3a',    // Warm orange
  khadi_taktash: '#eab308', // Amber gold
  razyezd: '#38bdf8',       // Steel ice blue
  chainiki: '#ec4899',      // Crimson rose
  dom_byta: '#22c55e',      // Emerald green
  sovetskie: '#a855f7',     // Violet purple
  tyap_lyap: '#ef4444',     // Blood red
};

export const GANG_ACCENT_NUM: Record<GangId, number> = {
  universam: 0xe88a3a,
  khadi_taktash: 0xeab308,
  razyezd: 0x38bdf8,
  chainiki: 0xec4899,
  dom_byta: 0x22c55e,
  sovetskie: 0xa855f7,
  tyap_lyap: 0xef4444,
};

export interface WeaponDef {
  id: WeaponId;
  key: string;
  label: string;
  shortLabel: string;
  damage: number;
  range: number;
  duration: number;
  knockback: number;
  consumable?: boolean;
  ranged?: boolean;
}

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  fists: {
    id: 'fists',
    key: '1',
    label: 'Кулаки',
    shortLabel: 'Кулаки',
    damage: 20,
    range: 2.35,
    duration: 0.32,
    knockback: 1.0,
  },
  rebar: {
    id: 'rebar',
    key: '2',
    label: 'Арматура',
    shortLabel: 'Армат.',
    damage: 38,
    range: 3.15,
    duration: 0.44,
    knockback: 1.45,
  },
  board: {
    id: 'board',
    key: '3',
    label: 'Доска',
    shortLabel: 'Доска',
    damage: 28,
    range: 3.05,
    duration: 0.42,
    knockback: 2.15,
  },
  bottle: {
    id: 'bottle',
    key: '4',
    label: 'Бутылка',
    shortLabel: 'Бутылка',
    damage: 46,
    range: 2.6,
    duration: 0.34,
    knockback: 1.35,
    consumable: true,
  },
  snowball: {
    id: 'snowball',
    key: '5',
    label: 'Снежки',
    shortLabel: 'Снежки',
    damage: 8,
    range: 24,
    duration: 0.28,
    knockback: 0.65,
    ranged: true,
  },
};

export interface ShopItem {
  id: string;
  shop: ShopId;
  label: string;
  description: string;
  priceKopecks: number;
  kind: 'seeds' | 'bandage' | 'bottle' | 'cassette' | 'outfit' | 'ushanka' | 'cigarettes' | 'beer';
  outfitId?: OutfitId;
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'seeds',
    shop: 'kiosk',
    label: 'Семечки (кулёк)',
    description: '+22 HP на ходу · кнопка [C]',
    priceKopecks: 15,
    kind: 'seeds',
  },
  {
    id: 'bandage',
    shop: 'kiosk',
    label: 'Бинт и йод',
    description: '+55 HP перевязка · кнопка [V]',
    priceKopecks: 45,
    kind: 'bandage',
  },
  {
    id: 'cigarettes',
    shop: 'kiosk',
    label: 'Пачка сигарет «Прима»',
    description: 'Закурить с пацанами · кнопка [I]',
    priceKopecks: 25,
    kind: 'cigarettes',
  },
  {
    id: 'beer',
    shop: 'kiosk',
    label: 'Жигулёвское пиво (0.5)',
    description: 'Освежиться и поднять дух · кнопка [O]',
    priceKopecks: 35,
    kind: 'beer',
  },
  {
    id: 'bottle',
    shop: 'kiosk',
    label: 'Стеклянная бутылка',
    description: 'В слот [4]: мощный удар со звоном стекла',
    priceKopecks: 20,
    kind: 'bottle',
  },
  {
    id: 'cassette',
    shop: 'kiosk',
    label: 'Кассета «Диско-89»',
    description: 'Новые треки для магнитофона у штаба',
    priceKopecks: 80,
    kind: 'cassette',
  },
  {
    id: 'outfit_olimpika',
    shop: 'komissionka',
    label: 'Олимпийка «Адидас»',
    description: '+20 макс. HP, полосы на рукавах',
    priceKopecks: 150,
    kind: 'outfit',
    outfitId: 'olimpika',
  },
  {
    id: 'outfit_fufaika',
    shop: 'komissionka',
    label: 'Плотная фуфайка',
    description: '-25% урона в драках, +15 макс. HP',
    priceKopecks: 200,
    kind: 'outfit',
    outfitId: 'fufaika',
  },
  {
    id: 'outfit_leather',
    shop: 'komissionka',
    label: 'Кожаная куртка',
    description: '+40 макс. HP, -20% урона, +8 доверия',
    priceKopecks: 280,
    kind: 'outfit',
    outfitId: 'leather',
  },
  {
    id: 'ushanka_mink',
    shop: 'komissionka',
    label: 'Норковая ушанка',
    description: '+15 доверия в своём районе сразу',
    priceKopecks: 120,
    kind: 'ushanka',
  },
];

export interface RadarDot {
  x: number;
  z: number;
  kind: 'ally' | 'enemy' | 'neutral' | 'leader' | 'police' | 'ambulance' | 'shop' | 'pickup' | 'exile' | 'duel' | 'player';
}

export interface WorldShopSpot {
  id: ShopId;
  x: number;
  z: number;
  title: string;
  subtitle: string;
}

export const WORLD_SHOPS: WorldShopSpot[] = [
  {
    id: 'kiosk',
    x: 20,
    z: 14,
    title: 'Ларёк «Универсам»',
    subtitle: 'Семечки, бинты, бутылки, кассеты',
  },
  {
    id: 'komissionka',
    x: -50,
    z: 38,
    title: 'Комиссионка',
    subtitle: 'Олимпийки, кожанки, фуфайки, шапки',
  },
];

export const BOOMBOX_POS = { x: 23, z: -16 };
export const ARCADE_POS = { x: -104, z: 34 };
export const HOCKEY_PUCK_START = { x: 0, z: 0 };

export interface DuelSpot {
  id: string;
  label: string;
  hint: string;
  x: number;
  z: number;
}

export const DUEL_SPOTS: DuelSpot[] = [
  { id: 'school_field', label: 'Пустырь за Школой №42', hint: 'Тихий двор у спортплощадки', x: -72, z: 122 },
  { id: 'river_bank', label: 'Набережная Казанки', hint: 'Продуваемый берег у льда', x: 0, z: -168 },
  { id: 'garages_back', label: 'За гаражами «Разъезд»', hint: 'Площадка у бочки', x: -105, z: -76 },
  { id: 'dk_plaza', label: 'Площадь у ДК Ленина', hint: 'Широкая каменная площадь', x: 108, z: -82 },
  { id: 'rink_center', label: 'Каток «Универсам»', hint: 'Посреди хоккейной коробки', x: 0, z: 0 },
];

export interface PersonalDuelHudState {
  opponentName: string;
  spotLabel: string;
  targetTimeStr: string;
  minutesLeft: number;
  x: number;
  z: number;
  phase: 'scheduled' | 'fighting';
}

export interface ExileHudState {
  targetName: string;
  gangName: string;
  hitCount: number;
  totalRequired: number;
  playerNeedsHit: boolean;
  playerDidHit: boolean;
}

export interface StrelkaHudState {
  rivalGangName: string;
  leaderName: string;
  x: number;
  z: number;
  active: boolean;
}
