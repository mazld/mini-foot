import { mulberry32 } from "../core/random";
import { teamById } from "../data/teams";
import { MATCH_DURATION, createMatch, minute, step, winner } from "./match";
import { type GoalStyle, GoalWatcher } from "./goalstyle";
import { shootoutScore } from "./shootout";
import type { Side } from "./types";

/**
 * Compétitions simulées sans affichage : championnat (aller simple ou aller-retour)
 * ou coupe à élimination directe. Tout est fait de données simples (sérialisables),
 * pour que les matchs puissent être joués dans des Web Workers.
 */

export type Format = "league" | "league2" | "cup";

export const FORMAT_LABEL: Record<Format, string> = {
  league: "Championnat (aller simple)",
  league2: "Championnat (aller-retour)",
  cup: "Coupe (élimination directe)",
};

export interface CompetitionConfig {
  /** Identifiants des clubs engagés. */
  teams: string[];
  format: Format;
  playersPerTeam: number;
  /** Durée d'un match (secondes réelles à ×1) : MATCH_DURATION par défaut, plus court dans les tests. */
  duration?: number;
  /** Graine : même graine → même compétition, match par match. */
  seed: number;
}

export interface Fixture {
  id: number;
  /** Index du tour (journée ou tour de coupe). */
  round: number;
  /** L'équipe qui reçoit (côté 0 du match). */
  home: string;
  away: string;
  seed: number;
}

export interface Round {
  name: string;
  fixtures: Fixture[];
  /** Coupe : clubs exemptés de ce tour, directement qualifiés pour le suivant. */
  byes: string[];
}

export interface GoalLine {
  /** Club qui marque (celui qui profite du but contre son camp). */
  team: string;
  name: string;
  minute: number;
  extra: number;
  penalty: boolean;
  ownGoal: boolean;
  /** Comment le but a été marqué (relevé pendant la simulation). */
  style?: GoalStyle;
}

export interface MatchResult {
  /** [domicile, extérieur]. */
  score: [number, number];
  /** Tirs au but (coupe), sinon null. */
  pens: [number, number] | null;
  /** Club vainqueur, null pour un nul. */
  winner: string | null;
  goals: GoalLine[];
  shots: [number, number];
  /** Possession en pourcentage. */
  poss: [number, number];
  /** Tirs cadrés, cartons (absents des résultats fabriqués à la main dans les tests). */
  onTarget?: [number, number];
  yellows?: [number, number];
  reds?: [number, number];
}

export interface Competition {
  config: CompetitionConfig;
  rounds: Round[];
  /** Résultats par identifiant de match. */
  results: Record<number, MatchResult>;
  /** Le dernier match est joué. */
  done: boolean;
}

/** Graine d'un match, tirée de celle de la compétition. */
const fixtureSeed = (seed: number, id: number): number =>
  (Math.imul(seed ^ 0x5bd1e995, 31) ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0;

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Calendrier d'un championnat (méthode du cercle) : chaque club rencontre tous les autres
 * une fois par phase, un seul match par journée, en alternant domicile et extérieur.
 * Renvoie les paires [domicile, extérieur] journée par journée.
 */
export function roundRobin(
  teams: readonly string[],
  legs: 1 | 2
): [string, string][][] {
  const arr: (string | null)[] = [...teams];
  if (arr.length % 2 === 1) arr.push(null); // club exempté à tour de rôle
  const n = arr.length;
  const first: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const day: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (!a || !b) continue;
      const swap = i === 0 ? r % 2 === 1 : i % 2 === 1;
      day.push(swap ? [b, a] : [a, b]);
    }
    first.push(day);
    // Rotation : le premier reste en place, les autres tournent
    arr.splice(1, 0, arr.pop()!);
  }
  if (legs === 1) return first;
  return [
    ...first,
    ...first.map((day) => day.map(([h, a]) => [a, h] as [string, string])),
  ];
}

/** Nombre total de matchs de la compétition. */
export function totalMatches(
  config: Pick<CompetitionConfig, "teams" | "format">
): number {
  const n = config.teams.length;
  if (config.format === "cup") return Math.max(0, n - 1);
  return ((n * (n - 1)) / 2) * (config.format === "league2" ? 2 : 1);
}

/** Nom d'un tour de coupe d'après le nombre de clubs qui le disputent (puissance de 2). */
export function cupRoundName(entrants: number, preliminary: boolean): string {
  if (preliminary) return "Tour préliminaire";
  if (entrants <= 2) return "Finale";
  if (entrants === 4) return "Demi-finales";
  if (entrants === 8) return "Quarts de finale";
  if (entrants === 16) return "Huitièmes de finale";
  if (entrants === 32) return "Seizièmes de finale";
  return `${entrants / 2}es de finale`;
}

function nextId(c: Competition): number {
  return c.rounds.reduce((n, r) => n + r.fixtures.length, 0);
}

function addCupRound(
  c: Competition,
  entrants: string[],
  byes: string[],
  preliminary: boolean
): void {
  const id0 = nextId(c);
  const round = c.rounds.length;
  const fixtures: Fixture[] = [];
  for (let i = 0; i + 1 < entrants.length; i += 2) {
    const id = id0 + fixtures.length;
    fixtures.push({
      id,
      round,
      home: entrants[i]!,
      away: entrants[i + 1]!,
      seed: fixtureSeed(c.config.seed, id),
    });
  }
  c.rounds.push({
    name: cupRoundName(entrants.length + byes.length, preliminary),
    fixtures,
    byes,
  });
}

export function createCompetition(config: CompetitionConfig): Competition {
  if (config.teams.length < 2)
    throw new RangeError("Il faut au moins deux équipes");
  if (new Set(config.teams).size !== config.teams.length)
    throw new RangeError("Une équipe est engagée deux fois");
  const c: Competition = { config, rounds: [], results: {}, done: false };
  const teams = shuffled(config.teams, config.seed);
  if (config.format === "cup") {
    // Tableau à une puissance de 2 : les premiers tirés sont exemptés du tour préliminaire
    let size = 1;
    while (size < teams.length) size *= 2;
    const byes = size - teams.length;
    if (byes === 0) addCupRound(c, teams, [], false);
    else addCupRound(c, teams.slice(byes), teams.slice(0, byes), true);
    return c;
  }
  let id = 0;
  roundRobin(teams, config.format === "league2" ? 2 : 1).forEach((day, r) => {
    c.rounds.push({
      name: `Journée ${r + 1}`,
      byes: [],
      fixtures: day.map(([home, away]) => ({
        id,
        round: r,
        home,
        away,
        seed: fixtureSeed(config.seed, id++),
      })),
    });
  });
  return c;
}

export const fixtures = (c: Competition): Fixture[] =>
  c.rounds.flatMap((r) => r.fixtures);

/** Matchs pas encore joués (ceux des tours déjà tirés). */
export const unplayed = (c: Competition): Fixture[] =>
  fixtures(c).filter((f) => !c.results[f.id]);

export const playedCount = (c: Competition): number =>
  Object.keys(c.results).length;

/** Enregistre un résultat ; en coupe, tire le tour suivant quand le tour en cours est terminé. */
export function recordResult(
  c: Competition,
  id: number,
  result: MatchResult
): void {
  c.results[id] = result;
  const last = c.rounds[c.rounds.length - 1]!;
  if (!last.fixtures.every((f) => c.results[f.id])) return;
  if (c.config.format !== "cup") {
    c.done = playedCount(c) === totalMatches(c.config);
    return;
  }
  const qualified = [
    ...last.byes,
    ...last.fixtures.map((f) => c.results[f.id]!.winner!),
  ];
  if (qualified.length <= 1) c.done = true;
  else addCupRound(c, qualified, [], false);
}

/**
 * Joue un match sans l'afficher, le plus vite possible.
 * `onTick(minute, score)` donne des nouvelles toutes les 5 minutes de jeu.
 */
export function playFixture(
  f: Fixture,
  config: Pick<CompetitionConfig, "format" | "playersPerTeam" | "duration">,
  onTick?: (minute: number, score: [number, number]) => void
): MatchResult {
  const S = createMatch({
    teamA: teamById(f.home),
    teamB: teamById(f.away),
    duration: config.duration,
    playersPerTeam: config.playersPerTeam,
    seed: f.seed,
    home: 0,
    allowDraw: config.format !== "cup",
  });
  let told = 0;
  const watcher = new GoalWatcher();
  for (let i = 0; i < 2_000_000 && !S.over; i++) {
    watcher.watch(S);
    step(S, 1 / 60);
    watcher.seen(S);
    if (onTick && i % 60 === 0) {
      const m = minute(S);
      if (m >= told + 5) {
        told = m - (m % 5);
        onTick(m, [S.score[0], S.score[1]]);
      }
    }
  }
  const w = winner(S);
  const total = S.poss[0] + S.poss[1] || 1;
  const pa = Math.round((S.poss[0] / total) * 100);
  const ids: [string, string] = [f.home, f.away];
  return {
    score: [S.score[0], S.score[1]],
    pens: S.shootout ? shootoutScore(S.shootout) : null,
    winner: w === null ? null : ids[w],
    goals: S.goals.map((g, i) => ({
      team: ids[g.team],
      name: g.name,
      minute: g.minute,
      extra: g.extra,
      penalty: g.penalty,
      ownGoal: g.ownGoal,
      style: watcher.styles[i],
    })),
    shots: [S.shots[0], S.shots[1]],
    poss: [pa, 100 - pa],
    onTarget: [S.onTarget[0], S.onTarget[1]],
    yellows: [S.yellows[0], S.yellows[1]],
    reds: [S.reds[0], S.reds[1]],
  };
}

/** Joue toute la compétition d'un coup, sans affichage (tests, simulations en masse). */
export function runCompetition(
  c: Competition,
  onResult?: (f: Fixture, r: MatchResult) => void
): Competition {
  for (let todo = unplayed(c); todo.length > 0; todo = unplayed(c)) {
    for (const f of todo) {
      const r = playFixture(f, c.config);
      recordResult(c, f.id, r);
      onResult?.(f, r);
    }
  }
  return c;
}

export interface StandingRow {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  /** Derniers résultats, du plus ancien au plus récent : V, N ou D. */
  form: ("V" | "N" | "D")[];
}

export const goalDiff = (r: StandingRow): number => r.gf - r.ga;

/** Classement : points, puis différence de buts, buts marqués, et enfin nom du club. */
export function standings(c: Competition): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const t of c.config.teams)
    rows.set(t, {
      team: t,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      points: 0,
      form: [],
    });
  for (const f of fixtures(c)) {
    const r = c.results[f.id];
    if (!r) continue;
    const sides: [string, Side][] = [
      [f.home, 0],
      [f.away, 1],
    ];
    for (const [team, s] of sides) {
      const row = rows.get(team)!;
      const mine = r.score[s];
      const theirs = r.score[s === 0 ? 1 : 0];
      row.played++;
      row.gf += mine;
      row.ga += theirs;
      const res = r.winner === null ? "N" : r.winner === team ? "V" : "D";
      if (res === "V") row.won++;
      else if (res === "N") row.drawn++;
      else row.lost++;
      row.points += res === "V" ? 3 : res === "N" ? 1 : 0;
      row.form.push(res);
      if (row.form.length > 5) row.form.shift();
    }
  }
  const name = (id: string): string => teamById(id).name;
  return [...rows.values()].sort(
    (a, b) =>
      b.points - a.points ||
      goalDiff(b) - goalDiff(a) ||
      b.gf - a.gf ||
      name(a.team).localeCompare(name(b.team), "fr")
  );
}

export interface Scorer {
  name: string;
  team: string;
  goals: number;
  penalties: number;
}

/** Meilleurs buteurs (les buts contre son camp ne comptent pas). */
export function topScorers(c: Competition, limit = 10): Scorer[] {
  const by = new Map<string, Scorer>();
  for (const r of Object.values(c.results)) {
    for (const g of r.goals) {
      if (g.ownGoal) continue;
      const key = `${g.team}|${g.name}`;
      const s = by.get(key) ?? {
        name: g.name,
        team: g.team,
        goals: 0,
        penalties: 0,
      };
      s.goals++;
      if (g.penalty) s.penalties++;
      by.set(key, s);
    }
  }
  return [...by.values()]
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        a.penalties - b.penalties ||
        a.name.localeCompare(b.name, "fr")
    )
    .slice(0, limit);
}

/** Vainqueur : premier du classement ou vainqueur de la finale (null tant que ce n'est pas fini). */
export function champion(c: Competition): string | null {
  if (!c.done) return null;
  if (c.config.format !== "cup") return standings(c)[0]?.team ?? null;
  const final = c.rounds[c.rounds.length - 1]!.fixtures[0];
  return final ? (c.results[final.id]?.winner ?? null) : null;
}

/** Quelques chiffres sur les matchs joués. */
export function summary(c: Competition): {
  matches: number;
  goals: number;
  draws: number;
  biggest: Fixture | null;
} {
  let goals = 0;
  let draws = 0;
  let biggest: Fixture | null = null;
  let margin = -1;
  for (const f of fixtures(c)) {
    const r = c.results[f.id];
    if (!r) continue;
    goals += r.score[0] + r.score[1];
    if (r.score[0] === r.score[1]) draws++;
    const m = Math.abs(r.score[0] - r.score[1]) * 100 + r.score[0] + r.score[1];
    if (m > margin) {
      margin = m;
      biggest = f;
    }
  }
  return { matches: playedCount(c), goals, draws, biggest };
}

/**
 * Estimation grossière du temps de calcul d'un match (ms), mesurée sur un PC de bureau :
 * le coût d'un pas grandit un peu plus vite que le nombre de joueurs.
 */
export function estimateMatchMs(
  playersPerTeam: number,
  duration = MATCH_DURATION
): number {
  const steps = duration * 60 * 1.12;
  return (steps * 0.12 * Math.pow(playersPerTeam * 2, 1.75)) / 1000;
}
