/**
 * Statistiques d'une compétition, recalculées à partir des matchs déjà joués
 * (elles se mettent donc à jour en direct pendant la simulation).
 */
import {
  type Competition,
  type Fixture,
  type GoalLine,
  type MatchResult,
  champion,
  fixtures,
  standings,
} from "./competition";

/** Tranches de 15 minutes (la dernière compte le temps additionnel). */
export const PERIODS = [
  "1-15",
  "16-30",
  "31-45",
  "46-60",
  "61-75",
  "76-90",
] as const;

export interface MatchRef {
  fixture: Fixture;
  result: MatchResult;
}

export interface TeamStat {
  team: string;
  played: number;
  scored: number;
  conceded: number;
}

export interface CompetitionStats {
  matches: number;
  goals: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  /** Matchs sans but. */
  goalless: number;
  shots: number;
  onTarget: number;
  penalties: number;
  ownGoals: number;
  headers: number;
  /** Buts sur frappe de 22 m ou plus. */
  longShots: number;
  freeKicks: number;
  /** Buts à partir de la 80e minute. */
  lateGoals: number;
  /** Buts par tranche de 15 minutes (voir PERIODS). */
  byPeriod: number[];
  yellows: number;
  reds: number;
  shootouts: number;
  hatTricks: { name: string; team: string; goals: number; fixture: Fixture }[];
  biggestWin: MatchRef | null;
  highestScoring: MatchRef | null;
  /** Le but marqué de plus loin. */
  longestGoal: { goal: GoalLine; fixture: Fixture } | null;
  bestAttack: TeamStat | null;
  bestDefense: TeamStat | null;
  /** Plus longue série de victoires (temps réglementaire ou tirs au but). */
  winStreak: { team: string; length: number } | null;
}

const LONG_SHOT = 22;

export function competitionStats(c: Competition): CompetitionStats {
  const st: CompetitionStats = {
    matches: 0,
    goals: 0,
    homeWins: 0,
    draws: 0,
    awayWins: 0,
    goalless: 0,
    shots: 0,
    onTarget: 0,
    penalties: 0,
    ownGoals: 0,
    headers: 0,
    longShots: 0,
    freeKicks: 0,
    lateGoals: 0,
    byPeriod: PERIODS.map(() => 0),
    yellows: 0,
    reds: 0,
    shootouts: 0,
    hatTricks: [],
    biggestWin: null,
    highestScoring: null,
    longestGoal: null,
    bestAttack: null,
    bestDefense: null,
    winStreak: null,
  };
  const teams = new Map<string, TeamStat>();
  const team = (id: string): TeamStat => {
    let t = teams.get(id);
    if (!t)
      teams.set(id, (t = { team: id, played: 0, scored: 0, conceded: 0 }));
    return t;
  };
  const streak = new Map<string, number>();
  for (const f of fixtures(c)) {
    const r = c.results[f.id];
    if (!r) continue;
    st.matches++;
    const [h, a] = r.score;
    st.goals += h + a;
    if (h > a) st.homeWins++;
    else if (a > h) st.awayWins++;
    else st.draws++;
    if (h + a === 0) st.goalless++;
    st.shots += r.shots[0] + r.shots[1];
    if (r.onTarget) st.onTarget += r.onTarget[0] + r.onTarget[1];
    if (r.yellows) st.yellows += r.yellows[0] + r.yellows[1];
    if (r.reds) st.reds += r.reds[0] + r.reds[1];
    if (r.pens) st.shootouts++;
    for (const [id, gf, ga] of [
      [f.home, h, a],
      [f.away, a, h],
    ] as const) {
      const t = team(id);
      t.played++;
      t.scored += gf;
      t.conceded += ga;
      streak.set(id, r.winner === id ? (streak.get(id) ?? 0) + 1 : 0);
      const len = streak.get(id)!;
      if (len > 0 && (!st.winStreak || len > st.winStreak.length))
        st.winStreak = { team: id, length: len };
    }
    const margin = Math.abs(h - a);
    if (
      margin > 0 &&
      (!st.biggestWin ||
        margin >
          Math.abs(
            st.biggestWin.result.score[0] - st.biggestWin.result.score[1]
          ))
    )
      st.biggestWin = { fixture: f, result: r };
    if (
      h + a > 0 &&
      (!st.highestScoring ||
        h + a >
          st.highestScoring.result.score[0] + st.highestScoring.result.score[1])
    )
      st.highestScoring = { fixture: f, result: r };
    const perScorer = new Map<string, number>();
    for (const g of r.goals) {
      if (g.penalty) st.penalties++;
      if (g.ownGoal) st.ownGoals++;
      if (g.minute >= 80) st.lateGoals++;
      st.byPeriod[
        Math.min(PERIODS.length - 1, Math.floor(Math.max(0, g.minute - 1) / 15))
      ]!++;
      const s = g.style;
      if (s && !g.ownGoal && !g.penalty) {
        if (s.header) st.headers++;
        if (s.freeKick) st.freeKicks++;
        if (s.dist >= LONG_SHOT) st.longShots++;
        if (!st.longestGoal || s.dist > st.longestGoal.goal.style!.dist)
          st.longestGoal = { goal: g, fixture: f };
      }
      if (!g.ownGoal) {
        const key = `${g.team}|${g.name}`;
        perScorer.set(key, (perScorer.get(key) ?? 0) + 1);
      }
    }
    for (const [key, n] of perScorer) {
      if (n < 3) continue;
      const [teamId, name] = key.split("|") as [string, string];
      st.hatTricks.push({ name, team: teamId, goals: n, fixture: f });
    }
  }
  const all = [...teams.values()];
  const perMatch = (n: number, t: TeamStat): number => n / t.played;
  st.bestAttack = all.reduce<TeamStat | null>(
    (b, t) => (!b || perMatch(t.scored, t) > perMatch(b.scored, b) ? t : b),
    null
  );
  st.bestDefense = all.reduce<TeamStat | null>(
    (b, t) => (!b || perMatch(t.conceded, t) < perMatch(b.conceded, b) ? t : b),
    null
  );
  return st;
}

/** Les marches du podium : en coupe, les deux demi-finalistes battus partagent la troisième place. */
export function podium(
  c: Competition
): { first: string; second: string | null; third: string[] } | null {
  const first = champion(c);
  if (!first) return null;
  if (c.config.format !== "cup") {
    const table = standings(c);
    return {
      first,
      second: table[1]?.team ?? null,
      third: table[2] ? [table[2].team] : [],
    };
  }
  const loser = (f: Fixture): string | null => {
    const r = c.results[f.id];
    return r && r.winner ? (r.winner === f.home ? f.away : f.home) : null;
  };
  const final = c.rounds[c.rounds.length - 1]!.fixtures[0]!;
  const semis =
    c.rounds.length >= 2 ? c.rounds[c.rounds.length - 2]!.fixtures : [];
  return {
    first,
    second: loser(final),
    third: semis.map(loser).filter((t): t is string => !!t),
  };
}
