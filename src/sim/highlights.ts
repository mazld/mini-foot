/**
 * Meilleurs matchs d'une compétition : une note d'intérêt pour chaque match joué,
 * d'après son scénario (buts, suspense, retournements, fin de match, tirs au but, exploit, enjeu).
 */
import { teamById } from "../data/teams";
import {
  type Competition,
  type Fixture,
  type GoalLine,
  type MatchResult,
  fixtures,
} from "./competition";

/** Ce qui rend le match remarquable, affiché sous forme d'étiquettes. */
export type Highlight =
  | "remontada"
  | "late"
  | "pens"
  | "goals"
  | "upset"
  | "final"
  | "thriller";

export const HIGHLIGHT_LABEL: Record<Highlight, string> = {
  remontada: "Remontada",
  late: "But décisif en fin de match",
  pens: "Tirs au but",
  goals: "Festival de buts",
  upset: "Exploit",
  final: "Finale",
  thriller: "Match à rebondissements",
};

export interface BestMatch {
  fixture: Fixture;
  result: MatchResult;
  /** Note d'intérêt : plus elle est haute, plus le match vaut d'être revu. */
  score: number;
  tags: Highlight[];
}

/** Minute à partir de laquelle un but compte comme « en fin de match ». */
const LATE_MINUTE = 85;
/** Écart de niveau moyen (notes sur 10) à partir duquel la victoire du plus faible est un exploit. */
const UPSET_GAP = 0.8;

const level = (id: string): number => {
  const st = teamById(id).st;
  return (st.vit + st.passe + st.tir + st.def + st.gk) / 5;
};

/** Note d'intérêt d'un match joué, et ce qui le rend remarquable. */
export function rateMatch(
  f: Fixture,
  r: MatchResult,
  roundName = ""
): { score: number; tags: Highlight[] } {
  const tags: Highlight[] = [];
  const total = r.score[0] + r.score[1];
  const margin = Math.abs(r.score[0] - r.score[1]);
  let score = total;

  // Le film du match : changements de leader, égalisations, plus gros retard du vainqueur, but décisif tardif
  const run: [number, number] = [0, 0];
  let leader = 0; // 1 : domicile devant, -1 : extérieur devant, 0 : égalité
  let leadChanges = 0;
  let equalizers = 0;
  let lateDecider = false;
  const deficit: [number, number] = [0, 0];
  for (const g of r.goals) {
    const side = g.team === f.home ? 0 : 1;
    run[side]++;
    const now = Math.sign(run[0] - run[1]);
    if (now === 0) equalizers++;
    else if (leader !== 0 && now !== leader) leadChanges++;
    // But qui change l'issue (égalisation ou prise d'avance) dans les dernières minutes
    // (« 90+2' » compte, « 45+2' » non : la minute est celle du temps réglementaire)
    if (now !== leader && g.minute >= LATE_MINUTE) lateDecider = true;
    leader = now;
    deficit[0] = Math.max(deficit[0], run[1] - run[0]);
    deficit[1] = Math.max(deficit[1], run[0] - run[1]);
  }
  if (total > 0 && margin <= 1) score += 2;
  score += equalizers * 1.5 + leadChanges * 2;
  if (equalizers + leadChanges >= 3) tags.push("thriller");

  const winnerSide: 0 | 1 | null =
    r.winner === f.home ? 0 : r.winner === f.away ? 1 : null;
  // Remontada : le vainqueur a été mené puis a gagné dans le temps réglementaire,
  // ou un nul (tirs au but compris) arraché après avoir eu deux buts de retard
  const worst = Math.max(...deficit);
  const comeback =
    winnerSide !== null && !r.pens
      ? deficit[winnerSide]
      : worst >= 2
        ? worst
        : 0;
  if (comeback > 0) {
    score += 2 + comeback * 1.5;
    tags.push("remontada");
  }
  if (lateDecider) {
    score += 3;
    tags.push("late");
  }
  if (r.pens) {
    score += 3;
    tags.push("pens");
  }
  if (total >= 6) tags.push("goals");
  if (winnerSide !== null) {
    const gap =
      level(winnerSide === 0 ? f.away : f.home) -
      level(winnerSide === 0 ? f.home : f.away);
    if (gap >= UPSET_GAP) {
      score += gap * 2.5;
      tags.push("upset");
    }
  }
  // Enjeu : en coupe, plus on avance, plus le match compte
  if (roundName === "Finale") {
    score += 4;
    tags.unshift("final");
  } else if (roundName.startsWith("Demi")) score += 2;
  else if (roundName.startsWith("Quarts")) score += 1;
  return { score: Math.round(score * 10) / 10, tags };
}

/** Les `n` meilleurs matchs déjà joués, du plus spectaculaire au moins spectaculaire. */
export function bestMatches(c: Competition, n = 5): BestMatch[] {
  const cup = c.config.format === "cup";
  const out: BestMatch[] = [];
  for (const f of fixtures(c)) {
    const result = c.results[f.id];
    if (!result) continue;
    const { score, tags } = rateMatch(
      f,
      result,
      cup ? c.rounds[f.round]!.name : ""
    );
    out.push({ fixture: f, result, score, tags });
  }
  // À note égale, le premier joué d'abord
  return out
    .sort((a, b) => b.score - a.score || a.fixture.id - b.fixture.id)
    .slice(0, n);
}

// ------------------------------------------------------------------
// Plus beaux buts
// ------------------------------------------------------------------

/** Ce qui rend le but remarquable. */
export type GoalTag =
  | "longshot"
  | "team"
  | "solo"
  | "header"
  | "lob"
  | "freekick"
  | "corner"
  | "decisive"
  | "penalty";

export const GOAL_TAG_LABEL: Record<GoalTag, string> = {
  longshot: "Frappe lointaine",
  team: "Action collective",
  solo: "Rush solitaire",
  header: "De la tête",
  lob: "Lob",
  freekick: "Coup franc direct",
  corner: "Sur corner",
  decisive: "But décisif",
  penalty: "Penalty",
};

export interface BestGoal {
  fixture: Fixture;
  result: MatchResult;
  /** Rang du but dans le match (0 = premier but), pour le retrouver en rejouant le match. */
  index: number;
  goal: GoalLine;
  score: number;
  tags: GoalTag[];
}

/** Distance (m) à partir de laquelle une frappe est « lointaine ». */
const LONG_SHOT = 22;
/** Passes dans l'action pour parler d'action collective. */
const TEAM_PASSES = 3;
/** Course ballon au pied (m) pour parler de rush solitaire. */
const SOLO_RUN = 10;

/** Note de beauté d'un but (0 pour un but contre son camp). */
export function rateGoal(
  r: MatchResult,
  f: Fixture,
  index: number,
  roundName = ""
): { score: number; tags: GoalTag[] } {
  const g = r.goals[index]!;
  if (g.ownGoal) return { score: 0, tags: [] };
  const tags: GoalTag[] = [];
  const s = g.style;
  let score = 1;
  if (g.penalty) {
    tags.push("penalty");
    score = 0.5;
  } else if (s) {
    score +=
      Math.max(0, s.dist - 12) * 0.3 +
      Math.min(s.passes, 8) * 1.2 +
      Math.max(0, s.carry - 3) * 0.35;
    if (s.freeKick) {
      score += 5;
      tags.push("freekick");
    } else if (s.dist >= LONG_SHOT) tags.push("longshot");
    if (s.lob) {
      score += 4;
      tags.push("lob");
    }
    if (s.header) {
      score += 2;
      tags.push("header");
    }
    if (s.passes >= TEAM_PASSES) tags.push("team");
    if (s.carry >= SOLO_RUN) tags.push("solo");
    if (s.corner && !s.freeKick) {
      score += 0.5;
      tags.push("corner");
    }
  }
  // Contexte : un but qui change l'issue dans les dernières minutes, ou en finale
  const run: [number, number] = [0, 0];
  for (let i = 0; i <= index; i++) run[r.goals[i]!.team === f.home ? 0 : 1]++;
  const side = g.team === f.home ? 0 : 1;
  const lead = run[side] - run[side === 0 ? 1 : 0];
  const changes = lead === 0 || lead === 1; // égalise ou prend l'avantage
  if (changes && g.minute >= LATE_MINUTE) {
    score += 2;
    tags.push("decisive");
  }
  if (roundName === "Finale") score += 1.5;
  return { score: Math.round(score * 10) / 10, tags };
}

/** Les `n` plus beaux buts déjà marqués, du plus beau au moins beau. */
export function bestGoals(c: Competition, n = 5): BestGoal[] {
  const cup = c.config.format === "cup";
  const out: BestGoal[] = [];
  for (const f of fixtures(c)) {
    const result = c.results[f.id];
    if (!result) continue;
    const round = cup ? c.rounds[f.round]!.name : "";
    result.goals.forEach((goal, index) => {
      if (goal.ownGoal) return;
      const { score, tags } = rateGoal(result, f, index, round);
      out.push({ fixture: f, result, index, goal, score, tags });
    });
  }
  return out
    .sort(
      (a, b) =>
        b.score - a.score || a.fixture.id - b.fixture.id || a.index - b.index
    )
    .slice(0, n);
}
