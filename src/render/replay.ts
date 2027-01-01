import type { Ball, MatchState, Player } from "../sim/types";

/**
 * Ralentis des buts. L'affichage garde en mémoire les dernières secondes de jeu
 * (une image par pas de simulation) ; après un but, il les redessine au ralenti.
 * La simulation n'est pas touchée : le ralenti est seulement une façon de redessiner le passé.
 */

/** Pas de simulation enregistrés par seconde de jeu. */
export const FPS = 60;
/** Secondes de jeu montrées avant le but. */
export const REPLAY_BEFORE = 3.2;
/** Le ballon reste encore un instant au fond des filets. */
export const REPLAY_AFTER = 0.6;
/** Vitesse du ralenti (0.4 = 2,5 fois plus lent que le jeu). */
export const REPLAY_SPEED = 0.4;
/** Le bandeau « BUT ! » reste affiché ce temps-là (secondes réelles) avant le ralenti. */
export const REPLAY_DELAY = 1;

/** Un instant du match : de quoi redessiner joueurs et ballon. */
export interface Frame {
  players: Player[];
  ball: Ball;
  /** Index du porteur dans `players` (-1 si le ballon est libre). */
  owner: number;
}

/** Copie de l'instant présent (copies superficielles : on ne garde que les positions et l'apparence). */
export function snapshot(S: MatchState): Frame {
  const b = S.ball;
  return {
    players: S.players.map((p) => ({ ...p })),
    ball: { ...b, owner: null, last: null, target: null, offside: null },
    owner: b.owner ? S.players.indexOf(b.owner) : -1,
  };
}

/** Mémoire tournante des dernières images de jeu. */
export class Recorder {
  private buf: Frame[] = [];

  constructor(readonly capacity = Math.ceil((REPLAY_BEFORE + 0.5) * FPS)) {}

  record(S: MatchState): void {
    this.buf.push(snapshot(S));
    if (this.buf.length > this.capacity) this.buf.shift();
  }

  clear(): void {
    this.buf = [];
  }

  get size(): number {
    return this.buf.length;
  }

  /** Les dernières images, jusqu'à `seconds` secondes de jeu. */
  last(seconds: number): Frame[] {
    return this.buf.slice(-Math.ceil(seconds * FPS));
  }
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Angle intermédiaire, par le plus court chemin. */
function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/** Ralenti en cours : ses images et la position de lecture (en images, avec une partie décimale). */
export interface Replay {
  frames: Frame[];
  /** Position de lecture, en images depuis le début. */
  t: number;
  /** Vitesse de lecture (REPLAY_SPEED par défaut). */
  speed?: number;
}

/** Durée totale du ralenti, en images (le ballon dans les filets compris). */
export const replayLength = (r: Replay): number =>
  Math.max(0, r.frames.length - 1) + REPLAY_AFTER * FPS;

/** Avance la lecture de `realDt` secondes réelles ; renvoie false quand le ralenti est fini. */
export function advanceReplay(r: Replay, realDt: number): boolean {
  r.t += realDt * FPS * (r.speed ?? REPLAY_SPEED);
  return r.t < replayLength(r);
}

/**
 * Image à la position t, interpolée entre deux images enregistrées
 * pour que le ralenti reste fluide.
 */
export function frameAt(frames: readonly Frame[], t: number): Frame {
  const n = frames.length;
  const i = Math.max(0, Math.min(n - 1, Math.floor(t)));
  const a = frames[i]!;
  const b = frames[Math.min(n - 1, i + 1)]!;
  const k = Math.max(0, Math.min(1, t - i));
  // Un joueur expulsé entre les deux images : pas d'interpolation
  if (k === 0 || a === b || a.players.length !== b.players.length) return a;
  const players = a.players.map((p, j) => {
    const q = b.players[j]!;
    return {
      ...p,
      x: lerp(p.x, q.x, k),
      y: lerp(p.y, q.y, k),
      face: lerpAngle(p.face, q.face, k),
      stride: lerp(p.stride, q.stride, k),
    };
  });
  const ball = {
    ...a.ball,
    x: lerp(a.ball.x, b.ball.x, k),
    y: lerp(a.ball.y, b.ball.y, k),
    z: lerp(a.ball.z, b.ball.z, k),
  };
  return { players, ball, owner: a.owner };
}

/** État à dessiner pendant le ralenti : le match tel qu'il était, sans les annonces. */
export function replayView(S: MatchState, f: Frame): MatchState {
  const ball = {
    ...f.ball,
    owner: f.owner >= 0 ? (f.players[f.owner] ?? null) : null,
  };
  return {
    ...S,
    players: f.players,
    ball,
    banner: null,
    notice: null,
    flash: null,
  };
}
