/**
 * Mon club : un effectif de cartes recrutées, des pièces, et l'échelle des divisions.
 * On commence avec des joueurs modestes ; les matchs rapportent des pièces, qui paient les recrues.
 * Dans le club, chaque joueur joue avec les notes de sa carte.
 */
import { clamp, colorDist } from "../core/math";
import { type Rng, shuffle } from "../core/random";
import type { Lineup, Pick, Position } from "../data/squads";
import { KIT_CLASH_THRESHOLD, TACTICS, TEAMS } from "../data/teams";
import { CATALOG, type PlayerCard, cardById, engineRating } from "./cards";
import { FORMATIONS, formationSlots } from "./formation";
import {
  CREST_METALS,
  CREST_SHAPES,
  CREST_SIDES,
  CREST_SYMBOLS,
  CREST_TOPS,
  type Crest,
  KIT_PATTERNS,
  type Kit,
  type KitPattern,
  type Role,
  type Stats,
  type TeamDef,
} from "./types";

export type MatchResult = "win" | "draw" | "loss";

export interface ClubSave {
  name: string;
  /** Maillot domicile. */
  kit: Kit;
  /** Maillot extérieur. */
  alt: Kit;
  crest: Crest;
  coins: number;
  /** Cartes des joueurs recrutés. */
  squad: string[];
  /** Formation à 11 (voir FORMATIONS). */
  formation: string;
  /** Titulaires choisis à la main, un par poste (null : choisi par le jeu) ; vide = tout automatique. */
  xi: (string | null)[];
  /** Les prochains matchs se jouent à l'extérieur. */
  away: boolean;
  /** 0 = Division 5 … 5 = Élite. */
  division: number;
  /** Victoires dans la division actuelle. */
  wins: number;
  /** Jour du dernier match payé (voir boosterDay : le jour change à midi) ; null : aucun. */
  matchDay: string | null;
  /** Matchs payés joués ce jour-là. */
  matchCount: number;
}

export const START_COINS = 200;
export const PROMOTION_WINS = 5;
/** Matchs qui rapportent (pièces et victoire vers la montée) chaque jour ; les suivants sont pour le plaisir. */
export const MATCHES_PER_DAY = 5;
/** Les matchs du club se jouent à 11. */
export const CLUB_PLAYERS = 11;
export const CLUB_NAME_MAX = 24;
export const DEFAULT_CREST: Crest = {
  shape: "shield",
  symbol: "none",
  side: "none",
  top: "none",
  metal: "gold",
  text: true,
};
export const DEFAULT_FORMATION = FORMATIONS[0]!;
export const DIVISION_NAMES: readonly string[] = [
  "Division 5",
  "Division 4",
  "Division 3",
  "Division 2",
  "Division 1",
  "Élite",
];

/** Maillots proposés à la création du club. */
export const CLUB_KITS: readonly Kit[] = [
  { p: "#1d4ed8", s: "#ffffff", pattern: "plain" },
  { p: "#dc2626", s: "#ffffff", pattern: "plain" },
  { p: "#16a34a", s: "#ffffff", pattern: "plain" },
  { p: "#facc15", s: "#111111", pattern: "plain" },
  { p: "#111111", s: "#facc15", pattern: "plain" },
  { p: "#ffffff", s: "#1d4ed8", pattern: "plain" },
];

/** Niveau moyen d'une équipe (sur 10). */
export const teamLevel = (t: TeamDef): number =>
  (t.st.vit + t.st.passe + t.st.tir + t.st.def + t.st.gk) / 5;

/** Les équipes du jeu en 6 divisions de taille égale, de la plus faible à la plus forte. */
export const DIVISIONS: readonly (readonly TeamDef[])[] = (() => {
  const sorted = [...TEAMS].sort(
    (a, b) => teamLevel(a) - teamLevel(b) || a.id.localeCompare(b.id)
  );
  const n = DIVISION_NAMES.length;
  return DIVISION_NAMES.map((_, d) =>
    sorted.slice(
      Math.round((d * sorted.length) / n),
      Math.round(((d + 1) * sorted.length) / n)
    )
  );
})();

const BASE_REWARD: Record<MatchResult, number> = {
  win: 60,
  draw: 25,
  loss: 10,
};

/** Pièces gagnées pour un résultat dans une division (×1,8 par division, arrondi à 5). */
export function reward(division: number, r: MatchResult): number {
  return Math.round((BASE_REWARD[r] * 1.8 ** division) / 5) * 5;
}

const STARTERS: Record<Position, number> = { GK: 2, DF: 4, MF: 4, FW: 3 };
const STARTER_MAX_RATING = 37;
const POS_ORDER: readonly Position[] = ["GK", "DF", "MF", "FW"];
const byRating = (a: PlayerCard, b: PlayerCard): number =>
  b.rating - a.rating || a.id.localeCompare(b.id);

/** Effectif de départ : 13 vrais joueurs modestes (notés 37 au plus), de quoi aligner une équipe complète. */
export function starterSquad(rng: Rng): PlayerCard[] {
  return POS_ORDER.flatMap((pos) => {
    const n = STARTERS[pos];
    const weak = CATALOG.filter(
      (c) => c.pos === pos && c.rating <= STARTER_MAX_RATING
    );
    // Pas assez de joueurs modestes à ce poste : les moins bien notés complètent
    const pool =
      weak.length >= n
        ? weak
        : CATALOG.filter((c) => c.pos === pos)
            .sort(byRating)
            .slice(-n);
    return shuffle(rng, pool).slice(0, n).sort(byRating);
  });
}

/** Note sur l'échelle du moteur (≈ 40 à 99) vers les notes d'équipe de 1 à 10 (l'inverse de playerRating). */
const level = (v: number): number =>
  clamp(Math.round(3.5 + (v - 45) / 7.4), 1, 10);

/** Notes de match d'un joueur, tirées de sa carte. */
export function cardToStats(c: PlayerCard): Stats {
  const s = new Map(c.stats);
  const base = engineRating(c.rating);
  // Les six notes sont réparties autour de « note − 6 » : seul leur écart à la note globale compte
  const statLevel = (k: string): number =>
    level(base + (s.get(k) ?? c.rating - 6) - (c.rating - 6));
  if (c.pos === "GK") {
    const gk = level(base);
    return {
      vit: statLevel("VIT"),
      passe: statLevel("DÉG"),
      tir: 2,
      def: Math.max(1, gk - 2),
      gk,
    };
  }
  return {
    vit: statLevel("VIT"),
    passe: statLevel("PAS"),
    tir: statLevel("TIR"),
    def: statLevel("DEF"),
    gk: 1,
  };
}

const ROLE_POS: Record<Role, Position> = {
  GK: "GK",
  D: "DF",
  M: "MF",
  A: "FW",
};

/**
 * Les titulaires, un par poste de la formation : ceux choisis à la main (`xi`), puis le meilleur restant
 * à chaque poste. Un poste sans joueur du bon profil est pris par le meilleur joueur de champ restant.
 * null : effectif trop court.
 */
export function clubEleven(
  squad: readonly PlayerCard[],
  formation: string,
  xi: ClubSave["xi"] = []
): (PlayerCard | null)[] {
  const slots = formationSlots(formation);
  const left = [...squad].sort(byRating);
  const take = (ok: (c: PlayerCard) => boolean): PlayerCard | null => {
    const at = left.findIndex(ok);
    return at < 0 ? null : left.splice(at, 1)[0]!;
  };
  const out = slots.map((_, i) => (xi[i] ? take((c) => c.id === xi[i]) : null));
  slots.forEach(
    (slot, i) =>
      (out[i] ??= take((c) => c.pos === ROLE_POS[slot.post ?? slot.role]))
  );
  return out.map((c) => c ?? take((x) => x.pos !== "GK") ?? take(() => true));
}

/** Composition pour le moteur : titulaires dans l'ordre des postes, numérotés de 1 à 11, et remplaçants dans l'ordre donné. */
export function lineupOf(
  eleven: readonly (PlayerCard | null)[],
  bench: readonly PlayerCard[]
): Lineup {
  const pick = (c: PlayerCard, num: number): Pick => ({
    num,
    name: c.name,
    nat: c.nat,
    st: cardToStats(c),
  });
  return {
    // Effectif trop court (cartes disparues de la base) : un jeune du club dépanne
    starters: eleven.map((c, i) =>
      c
        ? pick(c, i + 1)
        : {
            num: i + 1,
            name: `Jeune du club ${i + 1}`,
            st: { vit: 3, passe: 3, tir: 3, def: 3, gk: 3 },
          }
    ),
    bench: bench.map((c, i) => pick(c, eleven.length + 1 + i)),
  };
}

/** Joueurs hors du onze, les mieux notés d'abord. */
export const clubBench = (
  squad: readonly PlayerCard[],
  eleven: readonly (PlayerCard | null)[]
): PlayerCard[] => [...squad].sort(byRating).filter((c) => !eleven.includes(c));

export function clubLineup(
  squad: readonly PlayerCard[],
  formation: string,
  xi: ClubSave["xi"] = []
): Lineup {
  const eleven = clubEleven(squad, formation, xi);
  return lineupOf(eleven, clubBench(squad, eleven));
}

/**
 * Met un joueur de l'effectif à un poste ; s'il était déjà titulaire, les deux échangent leurs postes.
 * Les autres titulaires sont figés, pour que le joueur sorti ne revienne pas ailleurs.
 */
export function placePlayer(
  save: ClubSave,
  slot: number,
  id: string
): ClubSave {
  const eleven = clubEleven(squadCards(save), save.formation, save.xi).map(
    (c) => c?.id ?? null
  );
  if (!save.squad.includes(id) || slot < 0 || slot >= eleven.length)
    return save;
  const from = eleven.indexOf(id);
  if (from >= 0) eleven[from] = eleven[slot]!;
  eleven[slot] = id;
  return { ...save, xi: eleven };
}

/** Change de formation : les meilleurs reprennent leur place. */
export const setFormation = (save: ClubSave, formation: string): ClubSave => ({
  ...save,
  formation,
  xi: [],
});

/** Sigle : les trois premières lettres du nom, sans accents. */
function shortOf(name: string): string {
  const letters = name
    .normalize("NFD")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();
  return letters.slice(0, 3) || "MCL";
}

/** Valide un maillot lu (sauvegarde, code de défi) ; null si une couleur est illisible, motif inconnu → uni. */
export function sanitizeKit(raw: unknown): Kit | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Partial<Record<keyof Kit, unknown>>;
  const color = (v: unknown): string | null =>
    typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
  const p = color(o.p);
  const s = color(o.s);
  if (!p || !s) return null;
  return {
    p,
    s,
    pattern: KIT_PATTERNS.includes(o.pattern as KitPattern)
      ? (o.pattern as KitPattern)
      : "plain",
  };
}

/** Valide un écusson lu (sauvegarde, code de défi) : ce qui est inconnu reprend la valeur par défaut. */
export function sanitizeCrest(raw: unknown): Crest {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof Crest, unknown>
  >;
  const one = <T extends string>(list: readonly T[], v: unknown, d: T): T =>
    list.includes(v as T) ? (v as T) : d;
  return {
    shape: one(CREST_SHAPES, o.shape, DEFAULT_CREST.shape),
    symbol: one(CREST_SYMBOLS, o.symbol, DEFAULT_CREST.symbol),
    side: one(CREST_SIDES, o.side, DEFAULT_CREST.side),
    top: one(CREST_TOPS, o.top, DEFAULT_CREST.top),
    metal: one(CREST_METALS, o.metal, DEFAULT_CREST.metal),
    text: o.text !== false,
  };
}

/** Maillot extérieur par défaut : blanc, ou noir pour un maillot déjà clair. */
export function defaultAlt(k: Kit): Kit {
  const light = ["#ffffff", "#facc15"].includes(k.p);
  return light
    ? { p: "#111111", s: "#ffffff", pattern: "plain" }
    : { p: "#ffffff", s: k.p, pattern: "plain" };
}

/** Maillot porté contre cette équipe : domicile ou extérieur, l'autre si on se confond avec l'équipe qui reçoit. */
export function clubKit(
  save: { kit: Kit; alt: Kit },
  opponent: { kit: Kit },
  away: boolean
): Kit {
  if (!away) return save.kit;
  const dist = (k: Kit): number => colorDist(k.p, opponent.kit.p);
  return dist(save.alt) < KIT_CLASH_THRESHOLD && dist(save.kit) > dist(save.alt)
    ? save.kit
    : save.alt;
}

export const squadCards = (save: ClubSave): PlayerCard[] =>
  save.squad.map(cardById).filter((c): c is PlayerCard => !!c);

/** Un club comme une équipe du jeu ; son niveau est la moyenne de ses titulaires. */
export function teamOf(
  id: string,
  club: { name: string; kit: Kit; alt: Kit; crest: Crest },
  starters: Lineup["starters"]
): TeamDef {
  const keys = ["vit", "passe", "tir", "def", "gk"] as const;
  const field = starters.slice(1);
  const st = Object.fromEntries(
    keys.map((k) => [
      k,
      Math.round(
        field.reduce((s, p) => s + (p.st?.[k] ?? 3), 0) /
          Math.max(1, field.length)
      ),
    ])
  ) as unknown as Stats;
  // Le niveau de gardien de l'équipe est celui de son gardien
  st.gk = starters[0]?.st?.gk ?? 3;
  return {
    id,
    league: "MC",
    name: club.name,
    short: shortOf(club.name),
    style: "Mon club",
    kit: club.kit,
    alt: club.alt,
    crest: club.crest,
    st,
    tactic: TACTICS.equilibre,
  };
}

export const clubTeam = (save: ClubSave): TeamDef =>
  teamOf(
    "club",
    save,
    clubLineup(squadCards(save), save.formation, save.xi).starters
  );

/** Fonde un club : effectif de départ et pièces. */
export function newClub(
  name: string,
  kit: number,
  rng: Rng
): { save: ClubSave; starters: PlayerCard[] } {
  const starters = starterSquad(rng);
  const home = CLUB_KITS[kit] ?? CLUB_KITS[0]!;
  const save: ClubSave = {
    name: name.trim() || "Mon club",
    kit: home,
    alt: defaultAlt(home),
    crest: DEFAULT_CREST,
    coins: START_COINS,
    squad: starters.map((c) => c.id),
    formation: DEFAULT_FORMATION,
    xi: [],
    away: false,
    division: 0,
    wins: 0,
    matchDay: null,
    matchCount: 0,
  };
  return { save, starters };
}

/** Dépense des pièces ; null s'il en manque. */
export const spend = (save: ClubSave, price: number): ClubSave | null =>
  price < 0 || save.coins < price
    ? null
    : { ...save, coins: save.coins - price };

/** Recrute un joueur ; null si déjà au club ou s'il manque des pièces. */
export function recruit(save: ClubSave, c: PlayerCard): ClubSave | null {
  if (save.squad.includes(c.id) || save.coins < c.price) return null;
  return { ...save, coins: save.coins - c.price, squad: [...save.squad, c.id] };
}

/** Matchs payés qu'il reste à jouer ce jour-là. */
export const paidLeft = (save: ClubSave, day: string): number =>
  save.matchDay === day
    ? Math.max(0, MATCHES_PER_DAY - save.matchCount)
    : MATCHES_PER_DAY;

/**
 * Enregistre un match joué : pièces gagnées, victoire comptée, montée éventuelle.
 * Une fois les matchs payés du jour épuisés, le match ne change rien au club (`paid` : faux).
 * `division` : celle de l'adversaire (une division inférieure paie selon son niveau
 * et ne compte pas pour la montée suivante).
 */
export function recordResult(
  save: ClubSave,
  r: MatchResult,
  day: string,
  division = save.division
): { save: ClubSave; gain: number; promoted: boolean; paid: boolean } {
  const left = paidLeft(save, day);
  if (left === 0) return { save, gain: 0, promoted: false, paid: false };
  const below = division < save.division;
  const gain = reward(Math.min(division, save.division), r);
  const wins = save.wins + (r === "win" && !below ? 1 : 0);
  const top = save.division >= DIVISION_NAMES.length - 1;
  const promoted = wins >= PROMOTION_WINS && !top;
  return {
    save: {
      ...save,
      coins: save.coins + gain,
      division: promoted ? save.division + 1 : save.division,
      wins: promoted ? 0 : Math.min(wins, PROMOTION_WINS - 1),
      matchDay: day,
      matchCount: MATCHES_PER_DAY - left + 1,
    },
    gain,
    promoted,
    paid: true,
  };
}
