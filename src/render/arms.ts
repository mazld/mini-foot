import { hyp } from "../core/math";
import type { Player } from "../sim/types";

export interface Arm {
  shoulder: { x: number; y: number };
  hand: { x: number; y: number };
}

/** Vitesse à partir de laquelle les bras balancent à fond. */
const FULL_SWING_SPEED = 120;

/**
 * Position des deux bras d'un joueur (gauche puis droit).
 * Les bras sont sur les côtés par rapport à la direction du regard, et balancent
 * d'avant en arrière en opposition quand le joueur court ; à l'arrêt ils pendent le long du corps.
 */
export function armPositions(p: Player, pr: number): [Arm, Arm] {
  const fx = Math.cos(p.face);
  const fy = Math.sin(p.face);
  const amp = Math.min(1, hyp(p.vx, p.vy) / FULL_SWING_SPEED);
  const swing = Math.sin(p.stride) * amp * pr * 0.9;
  const arm = (side: -1 | 1): Arm => {
    // perpendiculaire à la direction du regard
    const sx = -fy * side;
    const sy = fx * side;
    const s = side * swing; // un bras vers l'avant, l'autre vers l'arrière
    return {
      shoulder: { x: p.x + sx * pr * 0.75, y: p.y + sy * pr * 0.75 },
      hand: {
        x: p.x + sx * pr * 1.45 + fx * s,
        y: p.y + sy * pr * 1.45 + fy * s,
      },
    };
  };
  return [arm(-1), arm(1)];
}
