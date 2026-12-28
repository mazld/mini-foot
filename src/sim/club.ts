/**
 * Mon club : un effectif de cartes recrutées, des pièces, et l'échelle des divisions.
 * On commence avec des joueurs modestes ; les matchs rapportent des pièces, qui paient les recrues.
 * Dans le club, chaque joueur joue avec les notes de sa carte.
 */
import { clamp } from '../core/math';
import { type Rng, shuffle } from '../core/random';
import type { Lineup, Pick, Position } from '../data/squads';
import { TACTICS, TEAMS } from '../data/teams';
import { CATALOG, type PlayerCard, cardById, engineRating } from './cards';
import { makeFormation } from './formation';
import type { Kit, Role, Stats, TeamDef } from './types';

export type MatchResult = 'win' | 'draw' | 'loss';

export interface ClubSave {
  name: string;
  /** Indice du maillot dans CLUB_KITS. */
  kit: number;
  coins: number;
  /** Cartes des joueurs recrutés. */
  squad: string[];
  /** 0 = Division 5 … 5 = Élite. */
  division: number;
  /** Victoires dans la division actuelle. */
  wins: number;
}

export const START_COINS = 200;
export const PROMOTION_WINS = 5;
/** Les matchs du club se jouent à 7 : gardien, défenseurs, milieux et attaquants. */
export const CLUB_PLAYERS = 7;
export const DIVISION_NAMES: readonly string[] = ['Division 5', 'Division 4', 'Division 3', 'Division 2', 'Division 1', 'Élite'];

/** Maillots proposés à la création du club. */
export const CLUB_KITS: readonly Kit[] = [
  { p: '#1d4ed8', s: '#ffffff', pattern: 'plain' },
  { p: '#dc2626', s: '#ffffff', pattern: 'plain' },
  { p: '#16a34a', s: '#ffffff', pattern: 'plain' },
  { p: '#facc15', s: '#111111', pattern: 'plain' },
  { p: '#111111', s: '#facc15', pattern: 'plain' },
  { p: '#ffffff', s: '#1d4ed8', pattern: 'plain' },
];

/** Niveau moyen d'une équipe (sur 10). */
export const teamLevel = (t: TeamDef): number => (t.st.vit + t.st.passe + t.st.tir + t.st.def + t.st.gk) / 5;

/** Les équipes du jeu en 6 divisions de taille égale, de la plus faible à la plus forte. */
export const DIVISIONS: readonly (readonly TeamDef[])[] = (() => {
  const sorted = [...TEAMS].sort((a, b) => teamLevel(a) - teamLevel(b) || a.id.localeCompare(b.id));
  const n = DIVISION_NAMES.length;
  return DIVISION_NAMES.map((_, d) => sorted.slice(Math.round((d * sorted.length) / n), Math.round(((d + 1) * sorted.length) / n)));
})();

const BASE_REWARD: Record<MatchResult, number> = { win: 60, draw: 25, loss: 10 };

/** Pièces gagnées pour un résultat dans une division (×1,8 par division, arrondi à 5). */
export function reward(division: number, r: MatchResult): number {
  return Math.round((BASE_REWARD[r] * 1.8 ** division) / 5) * 5;
}

const STARTERS: Record<Position, number> = { GK: 2, DF: 4, MF: 4, FW: 3 };
const STARTER_MAX_RATING = 37;
const POS_ORDER: readonly Position[] = ['GK', 'DF', 'MF', 'FW'];
const byRating = (a: PlayerCard, b: PlayerCard): number => b.rating - a.rating || a.id.localeCompare(b.id);

/** Effectif de départ : 13 vrais joueurs modestes (notés 37 au plus), de quoi aligner une équipe complète. */
export function starterSquad(rng: Rng): PlayerCard[] {
  return POS_ORDER.flatMap((pos) => {
    const n = STARTERS[pos];
    const weak = CATALOG.filter((c) => c.pos === pos && c.rating <= STARTER_MAX_RATING);
    // Pas assez de joueurs modestes à ce poste : les moins bien notés complètent
    const pool = weak.length >= n ? weak : CATALOG.filter((c) => c.pos === pos).sort(byRating).slice(-n);
    return shuffle(rng, pool).slice(0, n).sort(byRating);
  });
}

/** Note sur l'échelle du moteur (≈ 40 à 99) vers les notes d'équipe de 1 à 10 (l'inverse de playerRating). */
const level = (v: number): number => clamp(Math.round(3.5 + (v - 45) / 7.4), 1, 10);

/** Notes de match d'un joueur, tirées de sa carte. */
export function cardToStats(c: PlayerCard): Stats {
  const s = new Map(c.stats);
  const base = engineRating(c.rating);
  // Les six notes sont réparties autour de « note − 6 » : seul leur écart à la note globale compte
  const statLevel = (k: string): number => level(base + (s.get(k) ?? c.rating - 6) - (c.rating - 6));
  if (c.pos === 'GK') {
    const gk = level(base);
    return { vit: statLevel('VIT'), passe: statLevel('DÉG'), tir: 2, def: Math.max(1, gk - 2), gk };
  }
  return { vit: statLevel('VIT'), passe: statLevel('PAS'), tir: statLevel('TIR'), def: statLevel('DEF'), gk: 1 };
}

const ROLE_POS: Record<Role, Position> = { GK: 'GK', D: 'DF', M: 'MF', A: 'FW' };

/** Titulaires (le meilleur à chaque poste de la formation) et remplaçants. */
export function clubLineup(squad: readonly PlayerCard[], players: number): Lineup {
  const ranked = [...squad].sort(byRating);
  const pick = (c: PlayerCard, i: number): Pick => ({ num: i + 1, name: c.name, nat: c.nat, st: cardToStats(c) });
  const all = ranked.map(pick);
  const left = ranked.map((c, i) => ({ c, p: all[i]! }));
  const starters: Pick[] = [];
  for (const slot of makeFormation(players)) {
    const at = left.findIndex((x) => x.c.pos === ROLE_POS[slot.role]);
    const [taken] = left.splice(at >= 0 ? at : 0, 1);
    // Effectif trop court (cartes disparues de la base) : un jeune du club dépanne
    starters.push(taken?.p ?? { num: 90 + starters.length, name: `Jeune du club ${starters.length + 1}`, st: { vit: 3, passe: 3, tir: 3, def: 3, gk: 3 } });
  }
  return { starters, bench: left.map((x) => x.p) };
}

/** Sigle : les trois premières lettres du nom, sans accents. */
function shortOf(name: string): string {
  const letters = name.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
  return letters.slice(0, 3) || 'MCL';
}

/** Maillot extérieur : blanc, ou noir pour un maillot déjà clair. */
function altKit(k: Kit): Kit {
  const light = ['#ffffff', '#facc15'].includes(k.p);
  return light ? { p: '#111111', s: '#ffffff', pattern: 'plain' } : { p: '#ffffff', s: k.p, pattern: 'plain' };
}

export const squadCards = (save: ClubSave): PlayerCard[] => save.squad.map(cardById).filter((c): c is PlayerCard => !!c);

/** Le club comme une équipe du jeu ; son niveau est la moyenne de ses titulaires. */
export function clubTeam(save: ClubSave): TeamDef {
  const starters = clubLineup(squadCards(save), CLUB_PLAYERS).starters;
  const keys = ['vit', 'passe', 'tir', 'def', 'gk'] as const;
  const field = starters.slice(1);
  const st = Object.fromEntries(keys.map((k) => [k, Math.round(field.reduce((s, p) => s + (p.st?.[k] ?? 3), 0) / Math.max(1, field.length))])) as unknown as Stats;
  // Le niveau de gardien de l'équipe est celui de son gardien
  st.gk = starters[0]?.st?.gk ?? 3;
  const kit = CLUB_KITS[save.kit] ?? CLUB_KITS[0]!;
  return { id: 'club', league: 'MC', name: save.name, short: shortOf(save.name), style: 'Mon club', kit, alt: altKit(kit), st, tactic: TACTICS.equilibre };
}

/** Fonde un club : effectif de départ et pièces. */
export function newClub(name: string, kit: number, rng: Rng): { save: ClubSave; starters: PlayerCard[] } {
  const starters = starterSquad(rng);
  const save: ClubSave = { name: name.trim() || 'Mon club', kit, coins: START_COINS, squad: starters.map((c) => c.id), division: 0, wins: 0 };
  return { save, starters };
}

/** Recrute un joueur ; null si déjà au club ou s'il manque des pièces. */
export function recruit(save: ClubSave, c: PlayerCard): ClubSave | null {
  if (save.squad.includes(c.id) || save.coins < c.price) return null;
  return { ...save, coins: save.coins - c.price, squad: [...save.squad, c.id] };
}

/**
 * Enregistre un match joué : pièces gagnées, victoire comptée, montée éventuelle.
 * `division` : celle de l'adversaire (un match rejoué après une montée paie selon sa division
 * et ne compte pas pour la montée suivante).
 */
export function recordResult(save: ClubSave, r: MatchResult, division = save.division): { save: ClubSave; gain: number; promoted: boolean } {
  const below = division < save.division;
  const gain = reward(Math.min(division, save.division), r);
  const wins = save.wins + (r === 'win' && !below ? 1 : 0);
  const top = save.division >= DIVISION_NAMES.length - 1;
  const promoted = wins >= PROMOTION_WINS && !top;
  return {
    save: {
      ...save,
      coins: save.coins + gain,
      division: promoted ? save.division + 1 : save.division,
      wins: promoted ? 0 : Math.min(wins, PROMOTION_WINS - 1),
    },
    gain,
    promoted,
  };
}
