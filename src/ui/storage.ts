import type { Side } from '../sim/types';

/** Nombres de joueurs proposés. */
export const PLAYER_CHOICES = [3, 5, 7, 11] as const;
/** Durées proposées (secondes réelles) et leur libellé. */
export const DURATION_CHOICES = [
  [90, '1 min 30'],
  [180, '3 min'],
  [300, '5 min'],
] as const;

/** Réglages du dernier match, gardés dans le navigateur. */
export interface Saved {
  teamA: string;
  teamB: string;
  players: number;
  duration: number;
  /** Équipe qui reçoit (0 = gauche, 1 = droite). */
  home: Side;
}

export const STORAGE_KEY = 'mini-foot:setup';
export const DEFAULTS: Saved = { teamA: 'psg', teamB: 'om', players: 5, duration: 180, home: 0 };

/** Valide des réglages lus (ils peuvent venir d'une ancienne version ou avoir été modifiés à la main). */
export function sanitize(raw: unknown, knownTeam: (id: string) => boolean): Saved {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Saved, unknown>>;
  const team = (v: unknown, d: string) => (typeof v === 'string' && knownTeam(v) ? v : d);
  return {
    teamA: team(o.teamA, DEFAULTS.teamA),
    teamB: team(o.teamB, DEFAULTS.teamB),
    players: (PLAYER_CHOICES as readonly unknown[]).includes(o.players) ? (o.players as number) : DEFAULTS.players,
    duration: DURATION_CHOICES.some(([d]) => d === o.duration) ? (o.duration as number) : DEFAULTS.duration,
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
