import { atan2, clamp, cos, exp, hyp, sin } from "../core/math";
import { range } from "../core/random";
import { TRAIT_MODS } from "../data/people";
import { accelRate, boost, headHeight, legs, powerOf } from "./attributes";
import {
  AREA_R,
  BR,
  F,
  GOAL_H,
  dirOf,
  goalX,
  inGoalMouth,
  ownGoalX,
} from "./field";
import { offsideMark, touchBall } from "./rules";
import type { Ball, MatchState, Player, Side } from "./types";

/** Probabilité qu'un tacle raté soit une faute. */
export const FOUL_CHANCE = 0.035;
/** Dans sa propre surface, un défenseur en retard fait plus souvent faute. */
export const FOUL_CHANCE_IN_BOX = 0.06;

/** Pesanteur appliquée au ballon (px/s²) : la hauteur z est dans la même unité que le terrain. */
export const GRAVITY = 420;
/** Freinage de l'air (bien plus faible que celui de l'herbe). */
export const AIR_DRAG = 0.3;
/** Freinage du ballon qui roule. */
export const GROUND_DRAG = 1.25;
/** Hauteur de tête : au-dessus, un joueur de champ ne peut plus toucher le ballon. */
export const HEAD_Z = 15;
/** Le gardien peut aller chercher le ballon plus haut, avec les mains. */
export const KEEPER_Z = 28;
/** Hauteur de la barre transversale : un ballon plus haut passe au-dessus du but. */
export const BAR_Z = 24;
/** Au-dessus de cette hauteur, le ballon est « en l'air » (visible par-dessus les joueurs). */
export const AIR_Z = 6;

/** Temps avant que le ballon retombe au sol, depuis la hauteur z avec la vitesse verticale vz. */
export function flightTime(z: number, vz: number): number {
  if (z <= 0 && vz <= 0) return 0;
  return (vz + Math.sqrt(vz * vz + 2 * GRAVITY * z)) / GRAVITY;
}

/** Point où le ballon va retomber (ou sa position, s'il roule). */
export function landingPoint(b: {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
}): { x: number; y: number; t: number } {
  const t = flightTime(b.z, b.vz);
  const k = (1 - exp(-AIR_DRAG * t)) / AIR_DRAG;
  return { x: b.x + b.vx * k, y: b.y + b.vy * k, t };
}

/** Ce qui arrive au ballon pendant un pas de temps. */
export type BallEvent =
  | { type: "goal"; team: Side }
  | {
      type: "out";
      side: "top" | "bottom" | "left" | "right";
      x: number;
      y: number;
    }
  | null;

/** Vitesse maximale du joueur (px/s), selon sa note, l'effort demandé et sa fatigue. */
export function maxSpeed(p: Player): number {
  return (95 + (p.role === "GK" ? p.st.gk : p.st.vit) * 9) * p.spd * legs(p);
}

/** Rapproche l'angle a de l'angle b d'une fraction k (en passant par le plus court chemin). */
export function turnTowards(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/**
 * Déplace le joueur vers sa cible avec une accélération douce,
 * et met à jour son orientation : il regarde où il court, ou le ballon (look) quand il est à l'arrêt.
 * S'il a perdu le ballon de vue (scan), il tourne la tête vers l'endroit où il pense le trouver, même en courant.
 */
export function movePlayer(
  p: Player,
  dt: number,
  pr: number,
  look?: { x: number; y: number },
  scan = false
): void {
  const max = maxSpeed(p);
  const dx = p.tx - p.x;
  const dy = p.ty - p.y;
  const d = hyp(dx, dy);
  let dvx = 0;
  let dvy = 0;
  if (d > 1) {
    const s = Math.min(max, d * 4);
    dvx = (dx / d) * s;
    dvy = (dy / d) * s;
  }
  // Vivacité propre au joueur : accélération, gabarit et fatigue
  const k = Math.min(1, dt * accelRate(p));
  p.vx += (dvx - p.vx) * k;
  p.vy += (dvy - p.vy) * k;
  p.x = clamp(p.x + p.vx * dt, F.l + pr * 0.6, F.r - pr * 0.6);
  p.y = clamp(p.y + p.vy * dt, F.t + pr, F.b - pr);

  const speed = hyp(p.vx, p.vy);
  // Sans sprinter, un joueur trottine de côté ou à reculons en gardant le ballon à l'œil ;
  // en plein sprint il regarde devant lui, et doit tourner la tête (scan) pour retrouver le ballon
  const jog = p.spd < 0.95 || p.role === "GK";
  if (look && (scan || (jog && speed > 25)))
    p.face = turnTowards(
      p.face,
      atan2(look.y - p.y, look.x - p.x),
      Math.min(1, dt * 9)
    );
  else if (speed > 25)
    p.face = turnTowards(p.face, atan2(p.vy, p.vx), Math.min(1, dt * 10));
  else if (look)
    p.face = turnTowards(
      p.face,
      atan2(look.y - p.y, look.x - p.x),
      Math.min(1, dt * 5)
    );
  p.stride += speed * dt * 0.09;
}

/** Écarte les joueurs qui se chevauchent. */
export function separate(players: Player[], pr: number): void {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i]!;
      const c = players[j]!;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = hyp(dx, dy) || 0.01;
      if (d < pr * 2) {
        const o = (pr * 2 - d) / 2;
        a.x -= (dx / d) * o;
        a.y -= (dy / d) * o;
        c.x += (dx / d) * o;
        c.y += (dy / d) * o;
      }
    }
  }
}

function clearShot(b: Ball): void {
  b.kind = null;
  b.target = null;
  b.forced = null;
  b.diveY = null;
}

/** Le joueur prend le ballon. */
export function control(S: MatchState, p: Player, save = false): void {
  const b = S.ball;
  S.offsideCall ??= touchBall(S, p, save);
  b.owner = p;
  b.z = 0;
  b.vz = 0;
  clearShot(b);
  b.last = p;
  p.decide = range(S.rng, 0.15, 0.35);
  p.hold = 0;
}

/**
 * Le ballon ricoche sur le joueur, en perdant une partie de sa vitesse (facteur k).
 * Une parade (parry) détourne le tir sur le côté : il file souvent en corner.
 */
export function deflect(
  S: MatchState,
  p: Player,
  k: number,
  parry = false
): void {
  const b = S.ball;
  let a: number;
  if (parry) {
    // Le gardien repousse le ballon loin de son but, du côté qui l'en éloigne le plus (souvent en corner)
    const turn = range(S.rng, 1.4, 2.2);
    const base = atan2(b.vy, b.vx);
    const away = (x: number) => cos(x) * dirOf(p.team);
    a = away(base + turn) >= away(base - turn) ? base + turn : base - turn;
    // Tir très croisé : on s'assure quand même que le ballon ressort du but
    if (away(a) < 0.3)
      a = atan2((sin(a) >= 0 ? 1 : -1) * 0.95, 0.3 * dirOf(p.team));
  } else {
    a = atan2(b.y - p.y, b.x - p.x) + range(S.rng, -0.6, 0.6);
  }
  const sp = hyp(b.vx, b.vy) * k;
  b.vx = cos(a) * sp;
  b.vy = sin(a) * sp;
  b.vz = Math.abs(b.vz) * 0.3 + (b.z > AIR_Z ? 40 : 0);
  S.offsideCall ??= touchBall(S, p, parry);
  b.last = p; // dernier à toucher le ballon : compte pour les touches et les corners
  clearShot(b);
  p.cool = 0.25;
}

/**
 * Jeu de tête : près du but adverse on tente de marquer, devant son propre but on dégage,
 * sinon on remet le ballon à un coéquipier (ou on l'amortit).
 * @returns false si le joueur préfère amortir et contrôler le ballon.
 */
export function header(S: MatchState, p: Player): boolean {
  const b = S.ball;
  const gx = goalX(p.team);
  const dGoal = hyp(gx - p.x, F.cy - p.y);
  const dOwn = hyp(ownGoalX(p.team) - p.x, F.cy - p.y);
  let tx: number;
  let ty: number;
  let sp: number;
  let vz: number;
  let kind: Ball["kind"] = "pass";
  if (dGoal < 190 && S.rng() < 0.75) {
    // Les grands placent mieux leur tête
    const err =
      (11 - p.st.tir) *
      5 *
      clamp(1 - (p.attr.height - 180) * 0.012, 0.75, 1.25);
    tx = gx + dirOf(p.team) * 10;
    ty =
      F.cy + range(S.rng, -1, 1) * (GOAL_H / 2 - 6) + range(S.rng, -err, err);
    sp = 380 + p.st.tir * 18;
    vz = range(S.rng, -40, 60);
    kind = "shot";
    S.shots[p.team]++;
    if (Math.abs(ty - F.cy) < GOAL_H / 2) S.onTarget[p.team]++;
  } else if (dOwn < 260) {
    tx = p.x + dirOf(p.team) * range(S.rng, 120, 220);
    ty = p.y + range(S.rng, -120, 120);
    sp = range(S.rng, 300, 420);
    vz = range(S.rng, 90, 160);
  } else {
    return false;
  }
  S.offsideCall ??= touchBall(S, p, false);
  const a = atan2(ty - b.y, tx - b.x);
  b.vx = cos(a) * sp;
  b.vy = sin(a) * sp;
  b.vz = vz;
  b.last = p;
  clearShot(b);
  b.kind = kind;
  b.offside = offsideMark(S, p);
  p.cool = 0.3;
  return true;
}

export interface Foul {
  by: Player;
  on: Player;
}

/**
 * Tentatives de tacle sur le porteur du ballon (sauf le gardien).
 * @returns la faute commise, s'il y en a une.
 */
export function tackles(S: MatchState): Foul | null {
  const c = S.ball.owner;
  if (!c || c.role === "GK") return null;
  for (const o of S.players) {
    if (
      o.team === c.team ||
      o.tcd > 0 ||
      hyp(o.x - c.x, o.y - c.y) > S.pr * 2 + 5
    )
      continue;
    // Les agressifs retentent leur chance plus vite
    o.tcd = 0.85 - o.attr.aggression * 0.03;
    // Duel : le gabarit compte (épaule contre épaule), la fatigue coûte cher
    const drib =
      (c.st.vit + c.st.passe) / 2 +
      TRAIT_MODS[c.trait].dribble +
      powerOf(c.attr) * 0.6 -
      c.fatigue * 1.5;
    const def =
      o.st.def +
      TRAIT_MODS[o.trait].tackle +
      powerOf(o.attr) * 0.6 +
      (o.attr.aggression - 5) * 0.15 -
      o.fatigue;
    // Porteur qui protège son ballon (il s'éloigne du tacleur) : plus dur de le lui prendre
    const shield = c.vx * (c.x - o.x) + c.vy * (c.y - o.y) > 0 ? 0.7 : 1;
    if (S.rng() < ((0.55 * def) / (def + drib)) * shield) {
      S.tackles[o.team]++;
      c.cool = 0.6;
      boost(o, 0.06);
      boost(c, -0.05);
      if (S.rng() < 0.55) {
        control(S, o);
      } else {
        const b = S.ball;
        const a = range(S.rng, 0, Math.PI * 2);
        Object.assign(b, {
          owner: null,
          vx: cos(a) * 240,
          vy: sin(a) * 240,
          last: o,
          offside: null,
        });
        clearShot(b);
        o.cool = 0.2;
      }
      return null;
    }
    const inBox = hyp(c.x - ownGoalX(o.team), c.y - F.cy) < AREA_R;
    // Un tacleur agressif ou fatigué arrive plus souvent en retard
    const rough = (0.35 + o.attr.aggression * 0.11) * (1 + o.fatigue * 0.6);
    if (S.rng() < (inBox ? FOUL_CHANCE_IN_BOX : FOUL_CHANCE) * rough) {
      S.fouls[o.team]++;
      return { by: o, on: c };
    }
  }
  return null;
}

/** Le joueur peut-il atteindre le ballon à cette hauteur ? */
export const canReachHeight = (b: Ball, p: Player): boolean =>
  b.z < headHeight(p, p.role === "GK" ? KEEPER_Z : HEAD_Z);

export const isEnemyShot = (b: Ball, p: Player): boolean =>
  b.kind === "shot" && b.last !== null && b.last.team !== p.team;

/**
 * Distance à laquelle un joueur peut toucher le ballon (le gardien plonge sur les tirs).
 * Sur un penalty arrêté, le plongeon s'allonge seulement quand le ballon arrive à sa hauteur :
 * sinon le gardien le captait au pied du tireur.
 */
export function reach(S: MatchState, p: Player): number {
  const b = S.ball;
  let dive = 0;
  if (p.role === "GK" && isEnemyShot(b, p))
    dive =
      6 +
      p.st.gk * 1.3 +
      (p.attr.height - 188) * 0.1 +
      (b.forced === "save" && Math.abs(b.x - p.x) < 20 ? 30 : 0);
  return S.pr + BR + 3 + dive;
}

/** Un joueur proche du ballon libre le contrôle, le dévie ou le laisse passer. */
export function capture(S: MatchState): void {
  const b = S.ball;
  const sp = hyp(b.vx, b.vy);
  const dist = (p: Player) => hyp(p.x - b.x, p.y - b.y);
  // Ballon aérien : le plus grand et le plus costaud gagne le duel, pas seulement le plus proche
  const aerial = b.z > AIR_Z;
  const duel = (p: Player) =>
    dist(p) - (aerial ? (p.attr.height - 180) * 0.3 + powerOf(p.attr) * 2 : 0);
  const cands = S.players
    .filter((p) => p.cool <= 0 && canReachHeight(b, p) && dist(p) < reach(S, p))
    .sort((a, c) => duel(a) - duel(c));

  // Penalty : seul le gardien peut intervenir, et seulement si l'arrêt est prévu
  if (b.forced) {
    const gk = cands.find((p) => p.role === "GK" && isEnemyShot(b, p));
    if (gk && b.forced === "save") {
      S.saves[gk.team]++;
      if (S.rng() < 0.5) control(S, gk);
      else deflect(S, gk, 0.5, true);
    }
    return;
  }

  for (const p of cands) {
    if (isEnemyShot(b, p)) {
      if (p.role === "GK") {
        if (S.rng() < 0.4 + p.st.gk * 0.055) {
          S.saves[p.team]++;
          boost(p, 0.1);
          if (S.rng() < 0.55) control(S, p);
          else deflect(S, p, 0.55, true);
          return;
        }
        p.cool = 0.5;
        continue;
      }
      if (S.rng() < 0.3) {
        deflect(S, p, 0.6);
        return;
      }
      p.cool = 0.4;
      continue;
    }
    // Ballon aérien : un joueur de champ le joue de la tête (ou l'amortit)
    if (p.role !== "GK" && b.z > AIR_Z && header(S, p)) return;
    // Ballon puissant : il ricoche sur l'adversaire ; un coéquipier (la relance de son gardien) le contrôle
    const mate = b.last !== null && b.last.team === p.team;
    if (!mate && sp > 560 && S.rng() < 0.5) {
      deflect(S, p, 0.6);
      return;
    }
    control(S, p);
    return;
  }
}

/** Fait avancer le ballon d'un pas : but, sortie du terrain ou rien. */
export function updateBall(S: MatchState, dt: number): BallEvent {
  const b = S.ball;
  if (b.owner) {
    const o = b.owner;
    let fx = o.vx;
    let fy = o.vy;
    let m = hyp(fx, fy);
    if (m < 5) {
      fx = dirOf(o.team);
      fy = 0;
      m = 1;
    }
    const tx = o.x + (fx / m) * (S.pr + BR);
    const ty = o.y + (fy / m) * (S.pr + BR);
    const k = Math.min(1, dt * 15);
    b.x = clamp(b.x + (tx - b.x) * k, F.l + BR, F.r - BR);
    b.y = clamp(b.y + (ty - b.y) * k, F.t + BR, F.b - BR);
    b.vx = o.vx;
    b.vy = o.vy;
    b.z = 0;
    b.vz = 0;
    return null;
  }

  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.z > 0 || b.vz > 0) {
    // En l'air : pesanteur, peu de freinage ; au contact du sol, le ballon rebondit en perdant de l'élan
    b.z += b.vz * dt - 0.5 * GRAVITY * dt * dt;
    b.vz -= GRAVITY * dt;
    const f = exp(-AIR_DRAG * dt);
    b.vx *= f;
    b.vy *= f;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = -b.vz * 0.42;
      b.vx *= 0.72;
      b.vy *= 0.72;
      if (b.vz < 45) b.vz = 0;
    }
  } else {
    const f = exp(-GROUND_DRAG * dt);
    b.vx *= f;
    b.vy *= f;
  }
  if (b.kind === "shot" && hyp(b.vx, b.vy) < 200) clearShot(b);

  // Le ballon doit franchir entièrement la ligne pour sortir (et passer sous la barre pour entrer)
  const mouth = inGoalMouth(b.y) && b.z < BAR_Z;
  if (mouth && b.x < F.l - BR) return { type: "goal", team: 1 };
  if (mouth && b.x > F.r + BR) return { type: "goal", team: 0 };
  if (b.y < F.t - BR) return { type: "out", side: "top", x: b.x, y: b.y };
  if (b.y > F.b + BR) return { type: "out", side: "bottom", x: b.x, y: b.y };
  if (b.x < F.l - BR && !mouth)
    return { type: "out", side: "left", x: b.x, y: b.y };
  if (b.x > F.r + BR && !mouth)
    return { type: "out", side: "right", x: b.x, y: b.y };

  capture(S);
  return null;
}
