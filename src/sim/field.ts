import type { Side } from "./types";

/** Taille du canvas. */
export const W = 900;
export const H = 560;

/** Limites du terrain. */
export const F = (() => {
  const l = 40,
    r = 860,
    t = 40,
    b = 520;
  return {
    l,
    r,
    t,
    b,
    w: r - l,
    h: b - t,
    cx: (l + r) / 2,
    cy: (t + b) / 2,
  } as const;
})();

export const GOAL_H = 130;
export const GT = F.cy - GOAL_H / 2;
export const GB = F.cy + GOAL_H / 2;
export const GOAL_DEPTH = 24;
export const AREA_R = 115;
export const CENTER_R = 70;
/** Distance du point de penalty à la ligne de but. */
export const PENALTY_SPOT = 80;
/** Rayon du ballon. */
export const BR = 5;

export const other = (t: Side): Side => (t === 0 ? 1 : 0);
/** Sens d'attaque : +1 vers la droite, -1 vers la gauche. */
export const dirOf = (t: Side): 1 | -1 => (t === 0 ? 1 : -1);
/** Abscisse du but attaqué. */
export const goalX = (t: Side): number => (t === 0 ? F.r : F.l);
/** Abscisse du but défendu. */
export const ownGoalX = (t: Side): number => (t === 0 ? F.l : F.r);
/** Position x exprimée en fraction du terrain depuis son propre but. */
export const fracOf = (t: Side, x: number): number =>
  t === 0 ? (x - F.l) / F.w : (F.r - x) / F.w;

/** Convertit une position relative (fx depuis son but, fy en largeur) en coordonnées du terrain. */
export function toWorld(
  t: Side,
  fx: number,
  fy: number
): { x: number; y: number } {
  return { x: t === 0 ? F.l + fx * F.w : F.r - fx * F.w, y: F.t + fy * F.h };
}

export const inGoalMouth = (y: number): boolean => y > GT && y < GB;
