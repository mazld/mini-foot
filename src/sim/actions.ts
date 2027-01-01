import { atan2, clamp, cos, exp, hyp, ln, segDist, sin } from "../core/math";
import { range } from "../core/random";
import { F, GOAL_H, dirOf, fracOf, goalX, toWorld } from "./field";
import { AIR_DRAG, GRAVITY, GROUND_DRAG } from "./physics";
import { phaseOf } from "./strategy";
import { isOffsidePosition, offsideMark } from "./rules";
import type { BallKind, MatchState, Phase, Player } from "./types";
import { boost, daring, nerve, shakiness, stakes } from "./attributes";

/** Frappe le ballon vers (tx, ty) à la vitesse sp ; vz le soulève (0 = frappe à ras de terre). */
export function kick(
  S: MatchState,
  p: Player,
  tx: number,
  ty: number,
  sp: number,
  kind: BallKind,
  vz = 0
): void {
  const b = S.ball;
  const a = atan2(ty - b.y, tx - b.x);
  b.owner = null;
  b.vx = cos(a) * sp;
  b.vy = sin(a) * sp;
  b.z = 0;
  b.vz = vz;
  b.last = p;
  b.kind = kind;
  b.target = null;
  b.forced = null;
  b.diveY = null;
  b.offside = offsideMark(S, p);
  p.cool = 0.3;
}

/**
 * Frappe aérienne (passe longue, centre, lob, dégagement) : le ballon retombe en (tx, ty)
 * après T secondes de vol.
 */
export function loft(
  S: MatchState,
  p: Player,
  tx: number,
  ty: number,
  T: number,
  kind: BallKind = "pass"
): void {
  const b = S.ball;
  const d = hyp(tx - b.x, ty - b.y);
  const sp = (d * AIR_DRAG) / (1 - exp(-AIR_DRAG * T));
  kick(S, p, tx, ty, sp, kind, (GRAVITY * T) / 2);
}

/** Durée de vol d'un ballon aérien selon la distance à couvrir. */
export const loftTime = (d: number, min = 0.65, max = 1.35): number =>
  clamp(d / 360, min, max);

/** Au-delà de cette distance, une passe part en l'air. */
export const LONG_PASS = 330;

/** La ligne de passe entre p et q est-elle coupée par un adversaire ? */
export function laneBlocked(
  S: MatchState,
  p: Player,
  q: Player,
  margin = 16
): boolean {
  return S.players.some(
    (o) => o.team !== p.team && segDist(o.x, o.y, p.x, p.y, q.x, q.y) < margin
  );
}

export interface PassOption {
  p: Player;
  /** Intérêt de la passe : plus c'est haut, mieux c'est. */
  s: number;
  /** Avance (en secondes) du ballon sur l'adversaire le plus dangereux : négatif = passe interceptable. */
  safe: number;
  /** Gain de terrain vers le but adverse (px, négatif = passe en retrait). */
  prog: number;
}

/** Vitesse d'une passe à ras de terre selon la distance : appuyée, pour ne pas laisser le temps d'intercepter. */
export const passSpeed = (d: number): number => clamp(d * 1.9 + 170, 260, 680);

/** Temps mis par un ballon lancé à v0 au sol pour parcourir s (freinage de l'herbe compris). */
export function rollTime(v0: number, s: number): number {
  const r = 1 - (s * GROUND_DRAG) / v0;
  return r <= 0.05 ? 3 : -ln(r) / GROUND_DRAG;
}

/** Où viser pour servir q : devant lui s'il est lancé (plus loin pour un appel en profondeur). */
export function passTarget(
  S: MatchState,
  p: Player,
  q: Player,
  aerial: boolean
): { x: number; y: number } {
  const d = hyp(q.x - p.x, q.y - p.y);
  const running =
    q.vx * dirOf(q.team) > 60 && phaseOf(S, p.team) !== "conservation";
  const lead = aerial ? loftTime(d) * 0.8 : running ? 0.55 : 0.3;
  // Passe en retrait au gardien : dans ses pieds, côté terrain, jamais vers la cage
  if (q.role === "GK") return { x: q.x + dirOf(q.team) * 28, y: q.y };
  return {
    x: clamp(q.x + q.vx * lead, F.l + 8, F.r - 8),
    y: clamp(q.y + q.vy * lead, F.t + 8, F.b - 8),
  };
}

/**
 * Sécurité d'une passe : pour chaque adversaire, on compare le temps que met le ballon à passer
 * près de lui et le temps qu'il lui faut pour s'y trouver. Renvoie l'avance minimale (secondes).
 */
export function passSafety(
  S: MatchState,
  p: Player,
  tx: number,
  ty: number,
  aerial: boolean
): number {
  const d = hyp(tx - p.x, ty - p.y) || 1;
  const ux = (tx - p.x) / d;
  const uy = (ty - p.y) / d;
  const v0 = passSpeed(d);
  const T = loftTime(d);
  const r = S.pr + 8;
  let margin = Infinity;
  for (const o of S.players) {
    if (o.team === p.team) continue;
    const sp = 95 + (o.role === "GK" ? o.st.gk : o.st.vit) * 9;
    if (aerial) {
      // Ballon aérien : seul compte le point de chute
      margin = Math.min(
        margin,
        Math.max(0, hyp(o.x - tx, o.y - ty) - r) / sp + 0.15 - T
      );
      continue;
    }
    for (const f of SAMPLES) {
      const s = d * f;
      const tOpp =
        Math.max(0, hyp(o.x - (p.x + ux * s), o.y - (p.y + uy * s)) - r) / sp +
        0.12;
      margin = Math.min(margin, tOpp - rollTime(v0, s));
    }
  }
  return margin;
}
const SAMPLES = [0.2, 0.4, 0.6, 0.8, 1];

/** Poids des passes vers l'avant / en retrait selon la phase de jeu. */
const PHASE_PASS: Record<Phase, { fwd: number; back: number }> = {
  conservation: { fwd: 0.16, back: 0.05 },
  progression: { fwd: 0.42, back: 0.22 },
  attaque: { fwd: 0.5, back: 0.16 },
  contre: { fwd: 0.95, back: 0.6 },
};

/**
 * Cherche la meilleure passe selon le plan de jeu : en conservation on privilégie la sécurité
 * (même en retrait), en progression le couloir choisi, en attaque la surface, en contre la profondeur.
 */
export function bestPass(S: MatchState, p: Player): PassOption | null {
  let best: PassOption | null = null;
  const phase = phaseOf(S, p.team);
  const W = PHASE_PASS[phase];
  const plan = S.plan;
  const direct = S.teams[p.team].tactic.directness;
  const gx = goalX(p.team);
  const pf = fracOf(p.team, p.x);
  // Un joueur qui ose regarde d'abord vers l'avant ; un prudent d'abord la sécurité
  const dare = daring(p);
  const fwdK = 0.8 + dare * 0.04;
  const safeK = 1.25 - dare * 0.05;
  for (const q of S.players) {
    if (q.team !== p.team || q === p) continue;
    const d = hyp(q.x - p.x, q.y - p.y);
    if (d < 40 || d > 460) continue;
    // Près de son but, on ne joue pas le long de sa ligne : ni passe au gardien, ni passe latérale du gardien
    if (q.role === "GK" && pf < 0.25) continue;
    if (p.role === "GK" && fracOf(p.team, q.x) < pf + 0.06) continue;
    if (q.role !== "GK" && fracOf(p.team, q.x) < 0.1) continue;
    // Ligne coupée : seule une passe en l'air (assez longue pour passer au-dessus) reste possible
    const aerial = d > LONG_PASS || (d > 110 && laneBlocked(S, p, q));
    // Un bon passeur voit le hors-jeu et ne sert pas un partenaire trop avancé
    // (sur un long ballon, il a le temps de lever la tête : il ne le tente presque jamais)
    if (
      isOffsidePosition(S, q) &&
      S.rng() < (aerial ? 0.75 : 0.05) + p.st.passe * 0.04
    )
      continue;
    const t = passTarget(S, p, q, aerial);
    const safe = passSafety(S, p, t.x, t.y, aerial);
    // Les bons passeurs voient mieux les lignes de passe (un mauvais passeur se trompe sur le risque)
    const seen = safe + range(S.rng, -1, 1) * (11 - p.st.passe) * 0.025;
    const prog = (fracOf(p.team, q.x) - pf) * F.w;
    let space = Infinity;
    for (const o of S.players)
      if (o.team !== p.team) space = Math.min(space, hyp(o.x - q.x, o.y - q.y));
    let s =
      (prog > 0 ? prog * W.fwd * fwdK : prog * W.back) * (0.7 + direct * 0.6) +
      clamp(seen, -0.6, 0.55) * 150 * safeK +
      Math.min(space, 110) * 0.3 -
      d * 0.05 -
      (aerial ? 25 : 0) -
      30;
    if (phase === "progression" || phase === "attaque")
      s -= Math.abs((q.y - F.t) / F.h - plan.side) * 40;
    if (phase === "attaque" && hyp(gx - q.x, F.cy - q.y) < 200) s += 35;
    if (q.role === "GK") s -= phase === "conservation" && pf < 0.45 ? 45 : 150;
    if (!best || s > best.s) best = { p: q, s, safe: seen, prog };
  }
  return best;
}

/** Passe vers q, en anticipant sa course ; la précision dépend de la note de passe, du sang-froid et de la fatigue. */
export function pass(S: MatchState, p: Player, q: Player): void {
  const b = S.ball;
  const shaky = shakiness(S, p);
  // Passe en retrait au gardien : on la soigne
  const err = (11 - p.st.passe) * (q.role === "GK" ? 1.5 : 3.5) * shaky;
  const d = hyp(q.x - b.x, q.y - b.y);
  // Passe longue ou ligne coupée : le ballon part en l'air
  const aerial = d > LONG_PASS || (d > 110 && laneBlocked(S, p, q));
  const aim = passTarget(S, p, q, aerial);
  const spread = aerial ? 1.4 : 1;
  const tx = aim.x + range(S.rng, -err, err) * spread;
  const ty = aim.y + range(S.rng, -err, err) * spread;
  const sp = passSpeed(hyp(tx - b.x, ty - b.y));
  if (aerial) loft(S, p, tx, ty, loftTime(d));
  else kick(S, p, tx, ty, sp, "pass");
  b.target = q;
  S.passes[p.team]++;
  // Passe ratée de temps en temps (plus souvent pour les mauvais passeurs) : le ballon part de travers
  if (q.role !== "GK" && S.rng() < (11 - p.st.passe) * 0.012 * shaky) {
    boost(p, -0.04);
    const a0 = atan2(b.vy, b.vx);
    const da = range(S.rng, 0.35, 0.8);
    // Près de son but, le ballon raté part vers l'avant, pas vers sa propre cage
    const fwd = (x: number) => cos(x) * dirOf(p.team);
    const a =
      fracOf(p.team, p.x) < 0.35
        ? fwd(a0 + da) >= fwd(a0 - da)
          ? a0 + da
          : a0 - da
        : a0 + (S.rng() < 0.5 ? -1 : 1) * da;
    const s = sp * range(S.rng, 1, 1.25);
    b.vx = cos(a) * s;
    b.vy = sin(a) * s;
    b.target = null;
  }
}

/** Tir au but ; la précision et la puissance dépendent de la note de tir. */
export function shoot(S: MatchState, p: Player): void {
  const shaky = shakiness(S, p);
  const err = (11 - p.st.tir) * 6 * shaky;
  const ty =
    F.cy +
    range(S.rng, -1, 1) * (GOAL_H / 2 - 4) +
    range(S.rng, -err, err) * 1.6;
  // Un tir mal frappé décolle et peut passer au-dessus de la barre (surtout sous pression)
  const vz = range(S.rng, 0, 40) + range(S.rng, 0, (11 - p.st.tir) * 9 * shaky);
  kick(
    S,
    p,
    goalX(p.team) + dirOf(p.team) * 10,
    ty,
    560 + p.st.tir * 30,
    "shot",
    vz
  );
  S.shots[p.team]++;
  if (Math.abs(ty - F.cy) < GOAL_H / 2) S.onTarget[p.team]++;
}

/** Gardien adverse avancé loin de sa ligne ? Alors on peut tenter le lob. */
export function lobChance(S: MatchState, p: Player): boolean {
  const gx = goalX(p.team);
  const gk = S.players.find((q) => q.team !== p.team && q.role === "GK");
  if (!gk) return false;
  const off = Math.abs(gk.x - gx);
  const dGoal = hyp(gx - p.x, F.cy - p.y);
  const gkD = hyp(gk.x - p.x, gk.y - p.y);
  return off > 45 && dGoal > 90 && dGoal < 330 && gkD < dGoal;
}

/** Lob : le ballon passe par-dessus le gardien et retombe dans le but. */
export function lob(S: MatchState, p: Player): void {
  const err = (11 - p.st.tir) * 5 * shakiness(S, p);
  const gx = goalX(p.team);
  const ty =
    F.cy + range(S.rng, -0.6, 0.6) * (GOAL_H / 2) + range(S.rng, -err, err);
  const tx = gx - dirOf(p.team) * range(S.rng, 4, 20);
  const d = hyp(tx - p.x, ty - p.y);
  loft(S, p, tx, ty, clamp(d / 300, 0.75, 1.2), "shot");
  S.shots[p.team]++;
  if (Math.abs(ty - F.cy) < GOAL_H / 2) S.onTarget[p.team]++;
}

/** Dégagement long (gardien sans solution de passe). */
export function clearBall(S: MatchState, p: Player): void {
  const w = toWorld(p.team, range(S.rng, 0.5, 0.7), range(S.rng, 0.2, 0.8));
  loft(S, p, w.x, w.y, range(S.rng, 1.2, 1.5));
}

/** Dégagement d'un défenseur sous pression : loin devant, plutôt sur les côtés (et parfois en touche). */
export function clearance(S: MatchState, p: Player): void {
  const wide =
    S.rng() < 0.5 ? range(S.rng, -0.08, 0.22) : range(S.rng, 0.78, 1.08);
  const w = toWorld(p.team, range(S.rng, 0.45, 0.75), wide);
  loft(S, p, w.x, w.y, range(S.rng, 1, 1.4));
}

/** Coéquipier le plus proche (à plus de 30 px), pour une remise en jeu sans meilleure option. */
export function nearestMate(S: MatchState, p: Player): Player | null {
  let best: Player | null = null;
  let bd = Infinity;
  for (const q of S.players) {
    if (q.team !== p.team || q === p || q.role === "GK") continue;
    const d = hyp(q.x - p.x, q.y - p.y);
    if (d > 30 && d < bd) {
      bd = d;
      best = q;
    }
  }
  return best;
}

/** Touche : lancer à la main, plus court et plus lent qu'une passe au pied. */
export function throwIn(S: MatchState, p: Player): void {
  const q = bestPass(S, p)?.p ?? nearestMate(S, p);
  const b = S.ball;
  if (!q) {
    const w = toWorld(p.team, fracOf(p.team, p.x) + 0.1, 0.5);
    kick(S, p, w.x, w.y, 300, "pass");
    return;
  }
  // Lancer à la main : une petite cloche
  const d = hyp(q.x - b.x, q.y - b.y);
  loft(S, p, q.x + q.vx * 0.4, q.y + q.vy * 0.4, clamp(d / 260, 0.35, 0.8));
  b.target = q;
  S.passes[p.team]++;
}

/** Centre vers un coéquipier dans la surface (le plus démarqué), sinon vers le point de penalty. */
export function cross(S: MatchState, p: Player): void {
  const gx = goalX(p.team);
  const inBox = S.players.filter(
    (q) =>
      q.team === p.team &&
      q !== p &&
      q.role !== "GK" &&
      hyp(q.x - gx, q.y - F.cy) < 170
  );
  let target: Player | null = null;
  let bestFree = -1;
  for (const q of inBox) {
    const free =
      Math.min(
        ...S.players
          .filter((o) => o.team !== p.team)
          .map((o) => hyp(o.x - q.x, o.y - q.y))
      ) + range(S.rng, 0, 25);
    if (free > bestFree) {
      bestFree = free;
      target = q;
    }
  }
  const b = S.ball;
  const err = (11 - p.st.passe) * 4 * shakiness(S, p);
  const tx =
    (target ? target.x : gx - dirOf(p.team) * 80) + range(S.rng, -err, err);
  const ty = (target ? target.y : F.cy) + range(S.rng, -err, err);
  // Centre aérien : il retombe à hauteur de tête dans la surface
  loft(S, p, tx, ty, loftTime(hyp(tx - b.x, ty - b.y), 0.7, 1.2));
  b.target = target;
  S.passes[p.team]++;
}

/** Corner : un centre depuis le coin. */
export const cornerKick = cross;

/** Coup franc : tir direct si on est assez près du but, sinon passe. */
export function freeKick(S: MatchState, p: Player, indirect = false): void {
  const gx = goalX(p.team);
  const d = hyp(gx - p.x, F.cy - p.y);
  if (!indirect && d < 200 + p.st.tir * 8 && Math.abs(p.y - F.cy) < d * 0.7)
    return shoot(S, p);
  const q = bestPass(S, p);
  if (q) return pass(S, p, q.p);
  const w = toWorld(
    p.team,
    Math.min(0.85, fracOf(p.team, p.x) + 0.25),
    range(S.rng, 0.3, 0.7)
  );
  loft(S, p, w.x, w.y, loftTime(hyp(w.x - p.x, w.y - p.y)));
}

/**
 * Chances de marquer un penalty selon le tireur, le gardien et l'enjeu (0 à 1) :
 * sous pression, le sang-froid fait la différence.
 */
export function penaltyOdds(
  shooter: Player,
  keeper: Player | null,
  pressure = 0
): { goal: number; miss: number } {
  const nerves = (nerve(shooter) - 5) * (0.012 + pressure * 0.012);
  const goal = clamp(
    0.71 + shooter.st.tir * 0.035 - (keeper ? keeper.st.gk : 5) * 0.03 + nerves,
    0.45,
    0.9
  );
  return { goal, miss: clamp(0.07 - nerves * 0.4, 0.03, 0.12) };
}

/** Élan vertical d'un penalty envoyé au-dessus : le ballon passe la barre sur la ligne de but. */
export const PENALTY_OVER_VZ = 260;

/**
 * Penalty : l'issue (but, arrêt, à côté) est tirée au sort selon les notes,
 * puis le tir et le plongeon du gardien sont joués pour de vrai.
 */
export function penaltyKick(S: MatchState, p: Player): void {
  const keeper =
    S.players.find((q) => q.team !== p.team && q.role === "GK") ?? null;
  const odds = penaltyOdds(p, keeper, S.shootout ? 1 : stakes(S));
  const r = S.rng();
  const outcome =
    r < odds.miss ? "miss" : r < odds.miss + odds.goal ? "goal" : "save";
  const side = S.rng() < 0.15 ? 0 : S.rng() < 0.5 ? -1 : 1; // 0 = plein centre
  const half = GOAL_H / 2;
  // Un penalty raté part à côté du poteau ou par-dessus la barre
  const over = outcome === "miss" && S.rng() < 0.4;
  const ty =
    outcome === "miss" && !over
      ? F.cy + (side || 1) * (half + 28)
      : F.cy + side * (half - 15);
  const dive =
    outcome === "save"
      ? ty
      : F.cy + (side === 0 ? (S.rng() < 0.5 ? -1 : 1) : -side) * (half - 15);
  kick(
    S,
    p,
    goalX(p.team) + dirOf(p.team) * 10,
    ty,
    620,
    "shot",
    over ? PENALTY_OVER_VZ : 0
  );
  S.ball.forced = outcome;
  S.ball.diveY = dive;
  if (S.shootout) return; // les tirs au but ne comptent pas dans les statistiques du match
  S.shots[p.team]++;
  if (outcome !== "miss") S.onTarget[p.team]++;
}
