import {
  CLUB_KITS,
  CLUB_PLAYERS,
  type ClubSave,
  DEFAULT_FORMATION,
  CLUB_NAME_MAX,
  DIVISION_NAMES,
  MATCHES_PER_DAY,
  PROMOTION_WINS,
  defaultAlt,
  sanitizeCrest,
  sanitizeKit,
} from "../sim/club";
import { FORMATIONS } from "../sim/formation";
import { FRIENDS_MAX, type Friend } from "../sim/friends";
import type { Side } from "../sim/types";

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

export const STORAGE_KEY = "mini-foot:setup";
export const DEFAULTS: Saved = {
  teamA: "psg",
  teamB: "om",
  players: 5,
  home: 0,
};

/** Valide des réglages lus (ils peuvent venir d'une ancienne version ou avoir été modifiés à la main). */
export function sanitize(
  raw: unknown,
  knownTeam: (id: string) => boolean
): Saved {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof Saved, unknown>
  >;
  const team = (v: unknown, d: string) =>
    typeof v === "string" && knownTeam(v) ? v : d;
  return {
    teamA: team(o.teamA, DEFAULTS.teamA),
    teamB: team(o.teamB, DEFAULTS.teamB),
    players: (PLAYER_CHOICES as readonly unknown[]).includes(o.players)
      ? (o.players as number)
      : DEFAULTS.players,
    home: o.home === 1 ? 1 : 0,
  };
}

export function loadSettings(
  storage: Pick<Storage, "getItem"> | undefined,
  knownTeam: (id: string) => boolean
): Saved {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return sanitize(text ? JSON.parse(text) : null, knownTeam);
  } catch {
    return sanitize(null, knownTeam);
  }
}

export function saveSettings(
  storage: Pick<Storage, "setItem"> | undefined,
  s: Saved
): void {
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

export const VIEW_KEY = "mini-foot:view";

export function loadView(
  storage: Pick<Storage, "getItem"> | undefined
): ViewPrefs {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(VIEW_KEY) ?? "null");
    if (!raw || typeof raw !== "object") return { ...VIEW_DEFAULTS };
    const o = raw as { vision?: unknown; replays?: unknown };
    return { vision: o.vision === true, replays: o.replays !== false };
  } catch {
    return { ...VIEW_DEFAULTS };
  }
}

export function saveView(
  storage: Pick<Storage, "setItem"> | undefined,
  v: ViewPrefs
): void {
  try {
    storage?.setItem(VIEW_KEY, JSON.stringify(v));
  } catch {
    // Stockage plein ou interdit : on ignore
  }
}

/** Réglages de l'écran « Compétition ». */
export interface CupSettings {
  teams: string[];
  format: "league" | "league2" | "cup";
  players: number;
}

export const CUP_KEY = "mini-foot:cup";

/** Valide des réglages de compétition lus ; `defaultTeams` sert si la sélection est vide ou inconnue. */
export function sanitizeCup(
  raw: unknown,
  knownTeam: (id: string) => boolean,
  defaultTeams: string[]
): CupSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof CupSettings, unknown>
  >;
  const teams = Array.isArray(o.teams)
    ? [
        ...new Set(
          o.teams.filter(
            (t): t is string => typeof t === "string" && knownTeam(t)
          )
        ),
      ]
    : [];
  return {
    teams: teams.length >= 2 ? teams : defaultTeams,
    format: o.format === "league" || o.format === "cup" ? o.format : "league2",
    players: (PLAYER_CHOICES as readonly unknown[]).includes(o.players)
      ? (o.players as number)
      : 5,
  };
}

export function loadCup(
  storage: Pick<Storage, "getItem"> | undefined,
  knownTeam: (id: string) => boolean,
  defaultTeams: string[]
): CupSettings {
  try {
    return sanitizeCup(
      JSON.parse(storage?.getItem(CUP_KEY) ?? "null"),
      knownTeam,
      defaultTeams
    );
  } catch {
    return sanitizeCup(null, knownTeam, defaultTeams);
  }
}

export function saveCup(
  storage: Pick<Storage, "setItem"> | undefined,
  s: CupSettings
): void {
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
  /** Cartes de ce booster, pour les remontrer (absent des sauvegardes d'avant la boutique). */
  boosterCards?: string[];
}

export const COLLECTION_KEY = "mini-foot:collection";

/** Valide une collection lue ; `knownCard` écarte les joueurs disparus de la base. */
export function sanitizeCollection(
  raw: unknown,
  knownCard: (id: string) => boolean
): CollectionSave {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof CollectionSave, unknown>
  >;
  const owned: Record<string, number> = {};
  if (o.owned && typeof o.owned === "object" && !Array.isArray(o.owned)) {
    for (const [id, at] of Object.entries(o.owned))
      if (knownCard(id) && typeof at === "number" && Number.isFinite(at))
        owned[id] = at;
  }
  const lastBooster =
    typeof o.lastBooster === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(o.lastBooster)
      ? o.lastBooster
      : null;
  if (!Array.isArray(o.boosterCards)) return { owned, lastBooster };
  return {
    owned,
    lastBooster,
    boosterCards: o.boosterCards.filter(
      (id): id is string => typeof id === "string" && id in owned
    ),
  };
}

export function loadCollection(
  storage: Pick<Storage, "getItem"> | undefined,
  knownCard: (id: string) => boolean
): CollectionSave {
  try {
    return sanitizeCollection(
      JSON.parse(storage?.getItem(COLLECTION_KEY) ?? "null"),
      knownCard
    );
  } catch {
    return sanitizeCollection(null, knownCard);
  }
}

/** Enregistre la collection ; renvoie faux si le navigateur refuse (stockage plein ou interdit). */
export function saveCollection(
  storage: Pick<Storage, "setItem"> | undefined,
  s: CollectionSave
): boolean {
  try {
    storage?.setItem(COLLECTION_KEY, JSON.stringify(s));
    return !!storage;
  } catch {
    return false;
  }
}

export const CLUB_KEY = "mini-foot:club";

/** Valide un club lu ; null s'il n'y en a pas (ou plus aucun joueur connu). */
export function sanitizeClub(
  raw: unknown,
  knownCard: (id: string) => boolean
): ClubSave | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Partial<Record<keyof ClubSave, unknown>>;
  const squad = Array.isArray(o.squad)
    ? [
        ...new Set(
          o.squad.filter(
            (id): id is string => typeof id === "string" && knownCard(id)
          )
        ),
      ]
    : [];
  if (squad.length === 0) return null;
  const int = (v: unknown, min: number, max: number, d: number): number =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.min(max, Math.max(min, Math.floor(v)))
      : d;
  const name =
    typeof o.name === "string" ? o.name.trim().slice(0, CLUB_NAME_MAX) : "";
  // Avant l'éditeur de maillots, `kit` était un indice dans CLUB_KITS
  const kit =
    sanitizeKit(o.kit) ??
    (typeof o.kit === "number" ? CLUB_KITS[o.kit] : undefined) ??
    CLUB_KITS[0]!;
  const seen = new Set<string>();
  const xi = Array.from({ length: CLUB_PLAYERS }, (_, i) => {
    const id: unknown = Array.isArray(o.xi) ? o.xi[i] : null;
    if (typeof id !== "string" || !squad.includes(id) || seen.has(id))
      return null;
    seen.add(id);
    return id;
  });
  const matchDay =
    typeof o.matchDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.matchDay)
      ? o.matchDay
      : null;
  return {
    name: name || "Mon club",
    kit,
    alt: sanitizeKit(o.alt) ?? defaultAlt(kit),
    crest: sanitizeCrest(o.crest),
    formation:
      typeof o.formation === "string" && FORMATIONS.includes(o.formation)
        ? o.formation
        : DEFAULT_FORMATION,
    xi: seen.size > 0 ? xi : [],
    away: o.away === true,
    coins: int(o.coins, 0, Number.MAX_SAFE_INTEGER, 0),
    squad,
    division: int(o.division, 0, DIVISION_NAMES.length - 1, 0),
    wins: int(o.wins, 0, PROMOTION_WINS - 1, 0),
    matchDay,
    matchCount: matchDay ? int(o.matchCount, 0, MATCHES_PER_DAY, 0) : 0,
  };
}

export function loadClub(
  storage: Pick<Storage, "getItem"> | undefined,
  knownCard: (id: string) => boolean
): ClubSave | null {
  try {
    return sanitizeClub(
      JSON.parse(storage?.getItem(CLUB_KEY) ?? "null"),
      knownCard
    );
  } catch {
    return null;
  }
}

/** Enregistre le club ; renvoie faux si le navigateur refuse (stockage plein ou interdit). */
export function saveClub(
  storage: Pick<Storage, "setItem"> | undefined,
  s: ClubSave
): boolean {
  try {
    storage?.setItem(CLUB_KEY, JSON.stringify(s));
    return !!storage;
  } catch {
    return false;
  }
}

/** Défis entre amis : graines des défis envoyés (pour reconnaître les siens) et codes des derniers matchs. */
export interface DuelSave {
  sent: number[];
  matches: string[];
}

export const DUEL_KEY = "mini-foot:duels";

export function loadDuels(
  storage: Pick<Storage, "getItem"> | undefined
): DuelSave {
  try {
    const o = (JSON.parse(storage?.getItem(DUEL_KEY) ?? "null") ??
      {}) as Partial<Record<keyof DuelSave, unknown>>;
    return {
      sent: Array.isArray(o.sent)
        ? o.sent.filter((n): n is number => typeof n === "number")
        : [],
      matches: Array.isArray(o.matches)
        ? o.matches.filter((c): c is string => typeof c === "string")
        : [],
    };
  } catch {
    return { sent: [], matches: [] };
  }
}

export function saveDuels(
  storage: Pick<Storage, "setItem"> | undefined,
  s: DuelSave
): void {
  try {
    storage?.setItem(DUEL_KEY, JSON.stringify(s));
  } catch {
    // Stockage plein ou interdit : on ignore
  }
}

/** Amis : l'identifiant de mon club (null tant que je n'ai rien partagé) et les clubs ajoutés. */
export interface FriendsSave {
  me: number | null;
  list: readonly Friend[];
}

export const FRIENDS_KEY = "mini-foot:friends";

export function loadFriends(
  storage: Pick<Storage, "getItem"> | undefined
): FriendsSave {
  try {
    const o = (JSON.parse(storage?.getItem(FRIENDS_KEY) ?? "null") ??
      {}) as Partial<Record<keyof FriendsSave, unknown>>;
    const seen = new Set<number>();
    const isFriend = (f: unknown): f is Friend => {
      const x = (f ?? {}) as Partial<Record<keyof Friend, unknown>>;
      if (
        typeof x.id !== "number" ||
        seen.has(x.id) ||
        typeof x.at !== "number" ||
        typeof x.name !== "string" ||
        typeof x.code !== "string"
      )
        return false;
      seen.add(x.id);
      return true;
    };
    return {
      me: typeof o.me === "number" ? o.me : null,
      list: Array.isArray(o.list)
        ? o.list.filter(isFriend).slice(0, FRIENDS_MAX)
        : [],
    };
  } catch {
    return { me: null, list: [] };
  }
}

/** Enregistre les amis ; renvoie faux si le navigateur refuse (stockage plein ou interdit). */
export function saveFriends(
  storage: Pick<Storage, "setItem"> | undefined,
  s: FriendsSave
): boolean {
  try {
    storage?.setItem(FRIENDS_KEY, JSON.stringify(s));
    return !!storage;
  } catch {
    return false;
  }
}
