import type { Side } from '../sim/types';

/** Nombres de joueurs proposés. */
export const PLAYER_CHOICES = [3, 5, 7, 11] as const;

/** Réglages du dernier match, gardés dans le navigateur. */
export interface Saved {
  teamA: string;
  teamB: string;
  players: number;
  /** Équipe qui reçoit (0 = gauche, 1 = droite). */
  home: Side;
}

export const STORAGE_KEY = 'mini-foot:setup';
export const DEFAULTS: Saved = { teamA: 'psg', teamB: 'om', players: 5, home: 0 };

/** Valide des réglages lus (ils peuvent venir d'une ancienne version ou avoir été modifiés à la main). */
export function sanitize(raw: unknown, knownTeam: (id: string) => boolean): Saved {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Saved, unknown>>;
  const team = (v: unknown, d: string) => (typeof v === 'string' && knownTeam(v) ? v : d);
  return {
    teamA: team(o.teamA, DEFAULTS.teamA),
    teamB: team(o.teamB, DEFAULTS.teamB),
    players: (PLAYER_CHOICES as readonly unknown[]).includes(o.players) ? (o.players as number) : DEFAULTS.players,
    home: o.home === 1 ? 1 : 0,
  };
}

export function loadSettings(storage: Pick<Storage, 'getItem'> | undefined, knownTeam: (id: string) => boolean): Saved {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return sanitize(text ? JSON.parse(text) : null, knownTeam);
  } catch {
    return sanitize(null, knownTeam);
  }
}

export function saveSettings(storage: Pick<Storage, 'setItem'> | undefined, s: Saved): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Stockage plein ou interdit (navigation privée) : on ignore
  }
}

/** Préférences d'affichage pendant le match (gardées à part des réglages de l'écran d'accueil). */
export interface ViewPrefs {
  /** Montrer le champ de vision des joueurs. */
  vision: boolean;
  /** Revoir chaque but au ralenti (activé par défaut). */
  replays: boolean;
}

const VIEW_DEFAULTS: ViewPrefs = { vision: false, replays: true };

export const VIEW_KEY = 'mini-foot:view';

export function loadView(storage: Pick<Storage, 'getItem'> | undefined): ViewPrefs {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(VIEW_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return { ...VIEW_DEFAULTS };
    const o = raw as { vision?: unknown; replays?: unknown };
    return { vision: o.vision === true, replays: o.replays !== false };
  } catch {
    return { ...VIEW_DEFAULTS };
  }
}

export function saveView(storage: Pick<Storage, 'setItem'> | undefined, v: ViewPrefs): void {
  try {
    storage?.setItem(VIEW_KEY, JSON.stringify(v));
  } catch {
    // Stockage plein ou interdit : on ignore
  }
}

/** Réglages de l'écran « Compétition ». */
export interface CupSettings {
  teams: string[];
  format: 'league' | 'league2' | 'cup';
  players: number;
}

export const CUP_KEY = 'mini-foot:cup';

/** Valide des réglages de compétition lus ; `defaultTeams` sert si la sélection est vide ou inconnue. */
export function sanitizeCup(raw: unknown, knownTeam: (id: string) => boolean, defaultTeams: string[]): CupSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof CupSettings, unknown>>;
  const teams = Array.isArray(o.teams) ? [...new Set(o.teams.filter((t): t is string => typeof t === 'string' && knownTeam(t)))] : [];
  return {
    teams: teams.length >= 2 ? teams : defaultTeams,
    format: o.format === 'league' || o.format === 'cup' ? o.format : 'league2',
    players: (PLAYER_CHOICES as readonly unknown[]).includes(o.players) ? (o.players as number) : 5,
  };
}

export function loadCup(storage: Pick<Storage, 'getItem'> | undefined, knownTeam: (id: string) => boolean, defaultTeams: string[]): CupSettings {
  try {
    return sanitizeCup(JSON.parse(storage?.getItem(CUP_KEY) ?? 'null'), knownTeam, defaultTeams);
  } catch {
    return sanitizeCup(null, knownTeam, defaultTeams);
  }
}

export function saveCup(storage: Pick<Storage, 'setItem'> | undefined, s: CupSettings): void {
  try {
    storage?.setItem(CUP_KEY, JSON.stringify(s));
  } catch {
    // Stockage plein ou interdit : on ignore
  }
}

/** Collection de cartes : cartes obtenues (avec la date d'obtention) et jour du dernier booster. */
export interface CollectionSave {
  /** Identifiant de carte → horodatage d'obtention (ms). */
  owned: Record<string, number>;
  /** Jour (AAAA-MM-JJ) du dernier booster ouvert. */
  lastBooster: string | null;
}

export const COLLECTION_KEY = 'mini-foot:collection';

/** Valide une collection lue ; `knownCard` écarte les joueurs disparus de la base. */
export function sanitizeCollection(raw: unknown, knownCard: (id: string) => boolean): CollectionSave {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof CollectionSave, unknown>>;
  const owned: Record<string, number> = {};
  if (o.owned && typeof o.owned === 'object' && !Array.isArray(o.owned)) {
    for (const [id, at] of Object.entries(o.owned)) if (knownCard(id) && typeof at === 'number' && Number.isFinite(at)) owned[id] = at;
  }
  const lastBooster = typeof o.lastBooster === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.lastBooster) ? o.lastBooster : null;
  return { owned, lastBooster };
}

export function loadCollection(storage: Pick<Storage, 'getItem'> | undefined, knownCard: (id: string) => boolean): CollectionSave {
  try {
    return sanitizeCollection(JSON.parse(storage?.getItem(COLLECTION_KEY) ?? 'null'), knownCard);
  } catch {
    return sanitizeCollection(null, knownCard);
  }
}

/** Enregistre la collection ; renvoie faux si le navigateur refuse (stockage plein ou interdit). */
export function saveCollection(storage: Pick<Storage, 'setItem'> | undefined, s: CollectionSave): boolean {
  try {
    storage?.setItem(COLLECTION_KEY, JSON.stringify(s));
    return !!storage;
  } catch {
    return false;
  }
}
