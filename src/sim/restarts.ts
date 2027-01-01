import { clamp, cos, hyp, sin } from "../core/math";
import { cornerKick, freeKick, penaltyKick, throwIn } from "./actions";
import { formTarget, keeper } from "./ai";
import {
  AREA_R,
  BR,
  F,
  PENALTY_SPOT,
  dirOf,
  goalX,
  other,
  ownGoalX,
} from "./field";
import {
  type BallEvent,
  type Foul,
  control,
  movePlayer,
  separate,
} from "./physics";
import type { MatchState, Player, Restart, RestartKind, Side } from "./types";

export const RESTART_LABEL: Record<RestartKind, string> = {
  throw: "Touche",
  corner: "Corner",
  goalkick: "Sortie de but",
  freekick: "Coup franc",
  penalty: "Penalty",
};

/** Temps minimum avant de jouer la remise en jeu (le temps que tout le monde se place). */
export const RESTART_DELAY: Record<RestartKind, number> = {
  throw: 0.9,
  corner: 1.4,
  goalkick: 1.0,
  freekick: 1.2,
  penalty: 1.6,
};

/** Au-delà, le tireur est téléporté sur le ballon pour ne pas bloquer le jeu. */
export const RESTART_TIMEOUT = 4;

/** Distance que les adversaires doivent respecter. */
const KEEP_AWAY: Record<RestartKind, number> = {
  throw: 60,
  corner: 80,
  goalkick: 140,
  freekick: 90,
  penalty: 0,
};

/** Point de penalty face au but attaqué par l'équipe t. */
export const penaltySpot = (t: Side) => ({
  x: goalX(t) - dirOf(t) * PENALTY_SPOT,
  y: F.cy,
});

/** Joueurs de champ de l'équipe (ou toute l'équipe s'il ne reste que le gardien). */
const outfield = (S: MatchState, t: Side) => {
  const team = S.players.filter((p) => p.team === t);
  const field = team.filter((p) => p.role !== "GK");
  return field.length > 0 ? field : team;
};
const keeperOf = (S: MatchState, t: Side) =>
  S.players.find((p) => p.team === t && p.role === "GK") ?? null;

function nearestTo(players: Player[], x: number, y: number): Player {
  return players.reduce((a, c) =>
    hyp(c.x - x, c.y - y) < hyp(a.x - x, a.y - y) ? c : a
  );
}

/** Tireur de penalty : le meilleur tireur de l'équipe. */
export function bestShooter(S: MatchState, t: Side): Player {
  return outfield(S, t).reduce((a, c) => (c.st.tir > a.st.tir ? c : a));
}

/**
 * Lance une remise en jeu : le ballon est posé, le tireur va le chercher
 * et les autres se placent. Le jeu reprend tout seul quand le tireur est prêt.
 */
export function startRestart(
  S: MatchState,
  kind: RestartKind,
  team: Side,
  x: number,
  y: number,
  taker?: Player,
  indirect = false
): Restart {
  const b = S.ball;
  Object.assign(b, {
    x,
    y,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    owner: null,
    kind: null,
    target: null,
    forced: null,
    diveY: null,
    offside: null,
  });
  const who =
    taker ??
    (kind === "goalkick" ? keeperOf(S, team) : null) ??
    (kind === "penalty"
      ? bestShooter(S, team)
      : nearestTo(outfield(S, team), x, y));
  const r: Restart = {
    kind,
    team,
    x,
    y,
    taker: who,
    t: 0,
    slots: new Map(),
    indirect,
  };
  if (kind === "penalty") penaltySlots(S, r);
  if (kind === "corner") cornerSlots(S, r);
  S.restart = r;
  S.notice = `${RESTART_LABEL[kind]}${indirect ? " indirect" : ""} pour ${S.teams[team].name}`;
  if (kind === "corner") S.corners[team]++;
  return r;
}

/** Penalty : tout le monde hors de la surface, le gardien sur sa ligne. */
function penaltySlots(S: MatchState, r: Restart): void {
  const d = dirOf(r.team);
  const gx = goalX(r.team);
  const others = S.players.filter((p) => p !== r.taker && p.role !== "GK");
  others.forEach((p, i) => {
    const row = Math.floor(i / 9);
    const col = i % 9;
    r.slots.set(p, {
      x: gx - d * (AREA_R + 45 + row * 28),
      y: F.t + 50 + col * ((F.h - 100) / 8),
    });
  });
  const gk = keeperOf(S, other(r.team));
  if (gk)
    r.slots.set(gk, { x: ownGoalX(gk.team) + dirOf(gk.team) * 8, y: F.cy });
}

/** Corner : les attaquants dans la surface, chaque défenseur au marquage d'un attaquant. */
function cornerSlots(S: MatchState, r: Restart): void {
  const d = dirOf(r.team);
  const gx = goalX(r.team);
  const attackers = outfield(S, r.team)
    .filter((p) => p !== r.taker)
    .sort((a, c) => c.base[0] - a.base[0]);
  const inBox = attackers.slice(0, 6);
  inBox.forEach((p, i) => {
    const ang = -0.9 + (1.8 * (i + 0.5)) / inBox.length;
    const rad = i % 2 ? 105 : 65;
    r.slots.set(p, { x: gx - d * cos(ang) * rad, y: F.cy + sin(ang) * rad });
  });
  const defenders = outfield(S, other(r.team)).sort(
    (a, c) => a.base[0] - c.base[0]
  );
  inBox.forEach((att, i) => {
    const def = defenders[i];
    const s = r.slots.get(att)!;
    if (def)
      r.slots.set(def, { x: s.x + d * 16, y: s.y + (s.y < F.cy ? 6 : -6) });
  });
  const gk = keeperOf(S, other(r.team));
  if (gk)
    r.slots.set(gk, { x: ownGoalX(gk.team) + dirOf(gk.team) * 10, y: F.cy });
}

/** Où va chaque joueur pendant la remise en jeu. */
export function restartTarget(S: MatchState, p: Player): void {
  const r = S.restart!;
  p.spd = 0.9;
  if (p === r.taker) {
    // Se placer derrière le ballon, côté opposé au jeu
    const back = r.kind === "throw" ? 0 : -dirOf(r.team);
    p.tx = r.x + back * (S.pr + BR);
    p.ty = r.y;
    p.spd = 1;
    return;
  }
  const slot = r.slots.get(p);
  if (slot) {
    p.tx = slot.x;
    p.ty = slot.y;
    p.spd = 1;
    return;
  }
  if (p.role === "GK") {
    keeper(S, p);
  } else {
    const f = formTarget(S, p, p.team === r.team);
    p.tx = f.x;
    p.ty = f.y;
  }
  // Les adversaires reculent à bonne distance du ballon
  const away = KEEP_AWAY[r.kind];
  if (p.team !== r.team && away > 0) {
    const dx = p.tx - r.x;
    const dy = p.ty - r.y;
    const dd = hyp(dx, dy) || 1;
    if (dd < away) {
      p.tx = r.x + (dx / dd) * away;
      p.ty = r.y + (dy / dd) * away;
    }
  }
  p.tx = clamp(p.tx, F.l + S.pr, F.r - S.pr);
  p.ty = clamp(p.ty, F.t + S.pr, F.b - S.pr);
}

/** Joue la remise en jeu (le tireur est sur le ballon). */
export function executeRestart(S: MatchState): void {
  const r = S.restart!;
  const p = r.taker;
  S.restart = null;
  S.notice = null;
  S.ball.last = p;
  switch (r.kind) {
    // Pas de hors-jeu sur une touche ou un corner
    case "throw":
      throwIn(S, p);
      S.ball.offside = null;
      return;
    case "corner":
      cornerKick(S, p);
      S.ball.offside = null;
      return;
    case "freekick":
      return freeKick(S, p, r.indirect);
    case "penalty":
      return penaltyKick(S, p);
    case "goalkick":
      control(S, p);
      p.hold = 0.4; // le gardien relance un peu plus vite que d'habitude
      return;
  }
}

/** Fait avancer une remise en jeu d'un pas ; la joue quand le tireur est prêt. */
export function restartStep(S: MatchState, dt: number): void {
  const r = S.restart!;
  r.t += dt;
  for (const p of S.players) restartTarget(S, p);
  for (const p of S.players) movePlayer(p, dt, S.pr, S.ball);
  separate(S.players, S.pr);
  const p = r.taker;
  if (r.t > RESTART_TIMEOUT) {
    p.x = r.x - dirOf(r.team) * (S.pr + BR);
    p.y = clamp(r.y, F.t + S.pr, F.b - S.pr);
  }
  if (
    r.t >= RESTART_DELAY[r.kind] &&
    hyp(p.x - S.ball.x, p.y - S.ball.y) < S.pr + BR + 6
  )
    executeRestart(S);
}

/** Remise en jeu qui suit une sortie de balle. */
export function restartForOut(
  S: MatchState,
  ev: Extract<BallEvent, { type: "out" }>
): Restart {
  const lastTeam: Side | null = S.ball.last ? S.ball.last.team : null;
  if (ev.side === "top" || ev.side === "bottom") {
    const team: Side = lastTeam === null ? 0 : other(lastTeam);
    const x = clamp(ev.x, F.l + 20, F.r - 20);
    return startRestart(
      S,
      "throw",
      team,
      x,
      ev.side === "top" ? F.t + BR : F.b - BR
    );
  }
  // Ligne de but : le camp qui défend ce but
  const defending: Side = ev.side === "left" ? 0 : 1;
  const attacking = other(defending);
  if (lastTeam === defending) {
    const x = ev.side === "left" ? F.l + BR : F.r - BR;
    const y = ev.y < F.cy ? F.t + BR : F.b - BR;
    return startRestart(S, "corner", attacking, x, y);
  }
  return startRestart(
    S,
    "goalkick",
    defending,
    ownGoalX(defending) + dirOf(defending) * 45,
    F.cy
  );
}

/** Est-ce que la position (x, y) est dans la surface défendue par l'équipe t ? */
export const inPenaltyArea = (t: Side, x: number, y: number): boolean =>
  hyp(x - ownGoalX(t), y - F.cy) < AREA_R;

/** Faute : penalty si elle est commise dans la surface, sinon coup franc. */
export function restartForFoul(S: MatchState, foul: Foul): Restart {
  const t = foul.on.team;
  if (inPenaltyArea(foul.by.team, foul.on.x, foul.on.y)) {
    const spot = penaltySpot(t);
    return startRestart(S, "penalty", t, spot.x, spot.y);
  }
  const x = clamp(foul.on.x, F.l + 20, F.r - 20);
  const y = clamp(foul.on.y, F.t + 15, F.b - 15);
  return startRestart(S, "freekick", t, x, y, foul.on);
}

/** Hors-jeu : coup franc indirect pour l'équipe qui défend, là où se trouvait l'attaquant. */
export function restartForOffside(
  S: MatchState,
  call: { p: Player; x: number; y: number }
): Restart {
  const t = other(call.p.team);
  const x = clamp(call.x, F.l + 20, F.r - 20);
  const y = clamp(call.y, F.t + 15, F.b - 15);
  return startRestart(S, "freekick", t, x, y, undefined, true);
}
