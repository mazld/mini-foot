import { clamp } from "../core/math";
import { range } from "../core/random";
import { F, fracOf } from "./field";
import type { MatchState, Phase, Player, Side, TeamPlan } from "./types";

/**
 * Plan de jeu collectif de l'équipe qui a le ballon.
 *
 * - conservation : on fait tourner le ballon en sécurité, quitte à revenir en arrière,
 *   le temps d'échanger quelques passes (plus ou moins selon la tactique) ;
 * - progression : l'équipe avance en bloc, de préférence par le couloir le moins occupé ;
 * - attaque : dans le dernier tiers, on cherche la surface (centres, passes dans l'intervalle, tirs) ;
 *   si ça bloque, on ressort le ballon et on recommence (retour en conservation) ;
 * - contre : ballon récupéré alors que l'adversaire est découvert, on file vers le but.
 */

export const newPlan = (): TeamPlan => ({
  team: null,
  phase: "conservation",
  t: 0,
  passes: 0,
  patience: 0,
  side: 0.5,
  owner: null,
});

/** Phase de jeu de l'équipe t (en conservation par défaut si elle n'a pas encore le ballon). */
export const phaseOf = (S: MatchState, t: Side): Phase =>
  S.plan.team === t ? S.plan.phase : "conservation";

/** Nombre de passes que l'équipe veut échanger avant d'avancer (moins au retour d'une attaque avortée). */
export function patienceOf(S: MatchState, t: Side, recycle = false): number {
  const tac = S.teams[t].tactic;
  // Possession ≈ 4-5 passes, équilibré ≈ 3, jeu direct ≈ 1
  const base = 0.5 + tac.passing * 3.6 - tac.directness * 2.2;
  const small = S.perTeam <= 5 ? 0.65 : S.perTeam <= 7 ? 0.85 : 1;
  const n = (recycle ? base * 0.5 : base) * small + range(S.rng, -0.6, 1.2);
  return Math.max(recycle ? 1 : 0, Math.round(n));
}

/** Part des adversaires (hors gardien) qui sont encore entre le ballon et leur but. */
export function oppsGoalSide(S: MatchState, t: Side, x: number): number {
  const opps = S.players.filter((o) => o.team !== t && o.role !== "GK");
  if (opps.length === 0) return 0;
  const bf = fracOf(t, x);
  return opps.filter((o) => fracOf(t, o.x) > bf).length / opps.length;
}

/** Chance de lancer une contre-attaque en récupérant le ballon : l'adversaire doit être découvert. */
export function counterChance(S: MatchState, p: Player): number {
  const open = 1 - oppsGoalSide(S, p.team, p.x);
  return (
    clamp((open - 0.3) * 1.7, 0, 1) *
    (0.3 + S.teams[p.team].tactic.directness * 0.75)
  );
}

/** Choisit le couloir d'attaque (en fraction de la largeur) : le moins encombré devant le ballon. */
export function pickSide(S: MatchState, t: Side): number {
  const width = S.teams[t].tactic.width;
  const bf = fracOf(t, S.ball.x);
  let best = 0.5;
  let bs = Infinity;
  for (const fy of [0.18, 0.5, 0.82]) {
    let crowd = 0;
    for (const o of S.players) {
      if (o.team === t || o.role === "GK") continue;
      if (Math.abs((o.y - F.t) / F.h - fy) < 0.2 && fracOf(t, o.x) > bf - 0.1)
        crowd++;
    }
    // Les équipes qui jouent large préfèrent les ailes ; le côté du ballon est plus simple à atteindre
    const s =
      crowd +
      (fy === 0.5 ? width * 0.8 : 0) +
      Math.abs((S.ball.y - F.t) / F.h - fy) * 0.8 +
      S.rng() * 1.3;
    if (s < bs) {
      bs = s;
      best = fy;
    }
  }
  return best;
}

function setPhase(S: MatchState, phase: Phase, recycle = false): void {
  const P = S.plan;
  P.phase = phase;
  P.t = 0;
  if (phase === "conservation") {
    P.passes = 0;
    P.patience = patienceOf(S, P.team!, recycle);
  } else if (phase === "progression") {
    P.side = pickSide(S, P.team!);
  } else if (phase === "attaque") {
    P.side = clamp((S.ball.y - F.t) / F.h, 0.18, 0.82);
  }
}

/** Nouvelle possession : contre-attaque si l'adversaire est découvert, sinon on pose le jeu. */
function startPlan(S: MatchState, o: Player): void {
  const P = S.plan;
  P.team = o.team;
  P.owner = o;
  P.passes = 0;
  if (o.role !== "GK" && S.rng() < counterChance(S, o)) {
    P.phase = "contre";
    P.t = 0;
    P.side = clamp((o.y - F.t) / F.h, 0.18, 0.82);
  } else setPhase(S, "conservation");
}

/** Suit la possession et fait évoluer le plan de jeu (appelé à chaque pas de jeu). */
export function updatePlan(S: MatchState, dt: number): void {
  const P = S.plan;
  const o = S.ball.owner;
  if (o) {
    if (o.team !== P.team) startPlan(S, o);
    else if (o !== P.owner) {
      P.passes++;
      P.owner = o;
    }
  }
  if (P.team === null) return;
  P.t += dt;
  const bf = fracOf(P.team, S.ball.x);
  switch (P.phase) {
    case "contre":
      // La contre ne dure qu'un temps : si l'adversaire s'est replacé, on attaque placé ou on repart de derrière
      if (bf > 0.8) setPhase(S, "attaque");
      else if (P.t > 4.5)
        setPhase(S, bf > 0.62 ? "attaque" : "conservation", true);
      break;
    case "conservation":
      if (bf > 0.7) setPhase(S, "attaque");
      else if (P.passes >= P.patience && P.t > 1.2) setPhase(S, "progression");
      break;
    case "progression":
      if (bf > 0.66) setPhase(S, "attaque");
      else if (P.t > 10) setPhase(S, "conservation", true);
      break;
    case "attaque":
      // Le ballon est ressorti : on reconstruit, avec moins de patience
      if (bf < 0.45) setPhase(S, "conservation", true);
      break;
  }
}

/** Côté vu par l'équipe t (sa gauche quand elle attaque) pour une fraction de largeur. */
function sideName(t: Side, fy: number): string {
  if (Math.abs(fy - 0.5) < 0.1) return "par l’axe";
  const top = fy < 0.5;
  return top === (t === 0) ? "par la gauche" : "par la droite";
}

/** Libellé discret du plan de jeu de l'équipe t, pour le tableau de score. */
export function planLabel(S: MatchState, t: Side): string {
  const P = S.plan;
  if (P.team === null || S.restart || S.freeze > 0 || S.shootout) return "";
  if (P.team !== t) {
    const zone = 0.35 + S.teams[t].tactic.press * 0.65;
    return fracOf(t, S.ball.x) < zone ? "Pressing" : "Repli en bloc";
  }
  switch (P.phase) {
    case "conservation":
      return "Conservation";
    case "progression":
      return `Progression ${sideName(t, P.side)}`;
    case "attaque":
      return "Attaque placée";
    case "contre":
      return "Contre-attaque";
  }
}
