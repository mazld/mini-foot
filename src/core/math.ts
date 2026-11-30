/** Petits outils mathématiques sans état. */

export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

export const hyp = Math.hypot;

/** Distance du point P au segment [A, B]. */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return hyp(px - (ax + t * dx), py - (ay + t * dy));
}

/** Convertit "#rrggbb" en [r, g, b]. */
export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Couleur invalide : ${hex}`);
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Distance euclidienne entre deux couleurs dans l'espace RGB (0 à ~441). */
export function colorDist(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return hyp(r1 - r2, g1 - g2, b1 - b2);
}
