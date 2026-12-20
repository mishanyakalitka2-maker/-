import type { OutfitId } from './gameTypes';

const SAVE_KEY = 'kazan1989_player_save_v1';

const VALID_GANGS = new Set([
  'universam',
  'khadi_taktash',
  'razyezd',
  'chainiki',
  'dom_byta',
  'sovetskie',
  'tyap_lyap',
]);
const VALID_OUTFITS = new Set<OutfitId>(['default', 'olimpika', 'leather', 'fufaika']);

export interface PlayerSaveData {
  version: 1;
  playerStatus: string;
  playerGangId: string | null;
  playerGangName: string | null;
  playerTrust: number;
  moneyKopecks: number;
  seedsCount: number;
  bandageCount: number;
  bottleCount: number;
  cigarettesCount: number;
  beerCount: number;
  hasRebar: boolean;
  hasBoard: boolean;
  hasCassette: boolean;
  hasUshanka: boolean;
  ownedOutfits: OutfitId[];
  equippedOutfit: OutfitId;
}

export function loadPlayerSave(): PlayerSaveData | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData> | null;
    if (!parsed || typeof parsed !== 'object') return null;

    const moneyKopecks =
      typeof parsed.moneyKopecks === 'number' && Number.isFinite(parsed.moneyKopecks)
        ? Math.max(0, Math.floor(parsed.moneyKopecks))
        : 0;

    const hasValidGang =
      typeof parsed.playerGangId === 'string' &&
      VALID_GANGS.has(parsed.playerGangId) &&
      typeof parsed.playerGangName === 'string' &&
      parsed.playerGangName.trim().length > 0;

    const playerTrust =
      hasValidGang &&
      typeof parsed.playerTrust === 'number' &&
      Number.isFinite(parsed.playerTrust)
        ? Math.max(0, Math.min(100, Math.floor(parsed.playerTrust)))
        : 0;

    const ownedOutfits: OutfitId[] = ['default'];
    if (Array.isArray(parsed.ownedOutfits)) {
      for (const o of parsed.ownedOutfits) {
        if (typeof o === 'string' && VALID_OUTFITS.has(o as OutfitId) && !ownedOutfits.includes(o as OutfitId)) {
          ownedOutfits.push(o as OutfitId);
        }
      }
    }

    const equippedOutfit: OutfitId =
      typeof parsed.equippedOutfit === 'string' &&
      VALID_OUTFITS.has(parsed.equippedOutfit as OutfitId) &&
      ownedOutfits.includes(parsed.equippedOutfit as OutfitId)
        ? (parsed.equippedOutfit as OutfitId)
        : 'default';

    const clampInt = (val: unknown, fallback = 0) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : fallback;

    return {
      version: 1,
      playerStatus: hasValidGang ? 'Пацан' : 'Чушпан',
      playerGangId: hasValidGang ? parsed.playerGangId! : null,
      playerGangName: hasValidGang ? parsed.playerGangName! : null,
      playerTrust,
      moneyKopecks,
      seedsCount: clampInt(parsed.seedsCount, 1),
      bandageCount: clampInt(parsed.bandageCount),
      bottleCount: clampInt(parsed.bottleCount),
      cigarettesCount: clampInt(parsed.cigarettesCount, 1),
      beerCount: clampInt(parsed.beerCount),
      hasRebar: Boolean(parsed.hasRebar),
      hasBoard: Boolean(parsed.hasBoard),
      hasCassette: Boolean(parsed.hasCassette),
      hasUshanka: Boolean(parsed.hasUshanka),
      ownedOutfits,
      equippedOutfit,
    };
  } catch {
    return null;
  }
}

export function persistPlayerSave(data: Omit<PlayerSaveData, 'version'>): void {
  try {
    const payload: PlayerSaveData = {
      version: 1,
      playerStatus: data.playerGangId ? 'Пацан' : 'Чушпан',
      playerGangId: data.playerGangId,
      playerGangName: data.playerGangId ? data.playerGangName : null,
      playerTrust: Math.max(0, Math.min(100, Math.floor(data.playerTrust))),
      moneyKopecks: Math.max(0, Math.floor(data.moneyKopecks)),
      seedsCount: Math.max(0, Math.floor(data.seedsCount)),
      bandageCount: Math.max(0, Math.floor(data.bandageCount)),
      bottleCount: Math.max(0, Math.floor(data.bottleCount)),
      cigarettesCount: Math.max(0, Math.floor(data.cigarettesCount)),
      beerCount: Math.max(0, Math.floor(data.beerCount)),
      hasRebar: Boolean(data.hasRebar),
      hasBoard: Boolean(data.hasBoard),
      hasCassette: Boolean(data.hasCassette),
      hasUshanka: Boolean(data.hasUshanka),
      ownedOutfits: Array.from(new Set<OutfitId>(['default', ...data.ownedOutfits])),
      equippedOutfit: data.equippedOutfit,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function clearPlayerSave(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}
