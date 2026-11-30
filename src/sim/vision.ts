import { hyp } from '../core/math';
import { AIR_DRAG, AIR_Z, GRAVITY, GROUND_DRAG } from './physics';
import type { Ball, MatchState, Player } from './types';

/** Demi-angle du champ de vision : 85° de chaque côté du regard, soit 170° en tout. */
export const FOV_HALF = (85 * Math.PI) / 180;
/** Rayon du cône dessiné quand l'option d'affichage est active. */
export const VISION_DRAW_R = 46;
/** Tout près, le joueur sent le ballon même sans le voir (dans ses pieds, contre lui). */
export const FEEL_DIST = 18;
/** Au bout de ce temps sans voir le ballon, le joueur tourne la tête pour le chercher. */
export const SCAN_AFTER = 0.45;

/** Le ballon est-il dans le champ de vision du joueur (devant lui, ou tout contre lui) ? */
export function inFieldOfView(p: Player, x: number, y: number): boolean {
  const d = hyp(x - p.x, y - p.y);
  if (d < FEEL_DIST) return true;
  let a = Math.atan2(y - p.y, x - p.x) - p.face;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return Math.abs(a) <= FOV_HALF;
}

/**
 * Un autre joueur cache-t-il le ballon ? Seulement s'il est au sol (ou presque) :
 * un ballon en l'air se voit par-dessus les têtes.
 */
export function hiddenByPlayer(S: MatchState, p: Player, b: Ball): boolean {
  if (b.z > AIR_Z) return false;
  const dx = b.x - p.x;
  const dy = b.y - p.y;
  const d2 = dx * dx + dy * dy;
  if (d2 < FEEL_DIST * FEEL_DIST) return false;
  const near = (Math.sqrt(d2) - 4) ** 2;
  const r = S.pr * 0.85;
  for (const o of S.players) {
    if (o === p || o === b.owner) continue;
    const ox = o.x - p.x;
    const oy = o.y - p.y;
    // Il faut être entre le joueur et le ballon…
    const along = ox * dx + oy * dy;
    if (along <= 0 || ox * ox + oy * oy > near) continue;
    // … et assez près de la ligne de regard (distance à la droite = |produit vectoriel| / longueur)
    const cross = ox * dy - oy * dx;
    if (cross * cross < r * r * d2) return true;
  }
  return false;
}

/** Le joueur voit-il le ballon en ce moment ? */
export function seesBall(S: MatchState, p: Player): boolean {
  const b = S.ball;
  if (b.owner === p) return true;
  return inFieldOfView(p, b.x, b.y) && !hiddenByPlayer(S, p, b);
}

function remember(p: Player, b: Ball): void {
  const m = p.mem;
  m.x = b.x;
  m.y = b.y;
  m.vx = b.vx;
  m.vy = b.vy;
  m.z = b.z;
  m.vz = b.vz;
}

/** Tout le monde sait où est le ballon (coup d'envoi, ballon arrêté pour une remise en jeu). */
export function revealBall(S: MatchState): void {
  for (const p of S.players) {
    remember(p, S.ball);
    p.mem.unseen = 0;
  }
}

/** Le joueur imagine la suite de la trajectoire du ballon qu'il ne voit plus. */
function extrapolate(p: Player, dt: number): void {
  const m = p.mem;
  m.x += m.vx * dt;
  m.y += m.vy * dt;
  if (m.z > 0 || m.vz > 0) {
    m.z += m.vz * dt - 0.5 * GRAVITY * dt * dt;
    m.vz -= GRAVITY * dt;
    if (m.z <= 0) {
      m.z = 0;
      m.vz = 0;
    }
    const f = Math.exp(-AIR_DRAG * dt);
    m.vx *= f;
    m.vy *= f;
  } else {
    const f = Math.exp(-GROUND_DRAG * dt);
    m.vx *= f;
    m.vy *= f;
  }
}

/**
 * Met à jour ce que chaque joueur sait du ballon : s'il le voit, il retient sa position ;
 * sinon il prolonge la dernière trajectoire vue. Le destinataire d'une passe est prévenu
 * par l'appel de son coéquipier.
 */
export function updateVision(S: MatchState, dt: number): void {
  const b = S.ball;
  if (S.restart) return revealBall(S);
  for (const p of S.players) {
    if (seesBall(S, p)) {
      remember(p, b);
      p.mem.unseen = 0;
      continue;
    }
    p.mem.unseen += dt;
    if (b.target === p) remember(p, b); // « À toi ! »
    else extrapolate(p, dt);
  }
}

/** Le ballon tel que le joueur se le représente (position et vitesse de sa mémoire). */
export function perceivedBall(S: MatchState, p: Player, out: Ball): Ball {
  const b = S.ball;
  // Copie champ par champ : appelé pour chaque joueur à chaque pas, bien plus rapide qu'Object.assign
  out.owner = b.owner;
  out.last = b.last;
  out.kind = b.kind;
  out.target = b.target;
  out.forced = b.forced;
  out.diveY = b.diveY;
  out.offside = b.offside;
  if (b.owner === p) {
    out.x = b.x;
    out.y = b.y;
    out.vx = b.vx;
    out.vy = b.vy;
    out.z = b.z;
    out.vz = b.vz;
    return out;
  }
  const m = p.mem;
  out.x = m.x;
  out.y = m.y;
  out.vx = m.vx;
  out.vy = m.vy;
  out.z = m.z;
  out.vz = m.vz;
  return out;
}
