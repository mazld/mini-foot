import { clamp } from '../core/math';
import type { Role } from './types';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 30;

/** Poste dans la formation : fx depuis son propre but, fy en largeur (fractions 0..1). */
export interface Slot {
  role: Role;
  fx: number;
  fy: number;
}

/** Nombre de lignes de joueurs de champ selon leur nombre. */
export function linesFor(outfield: number): number {
  if (outfield <= 1) return 1;
  if (outfield <= 6) return 2;
  if (outfield <= 12) return 3;
  if (outfield <= 20) return 4;
  return 5;
}

/** Répartit les joueurs sur les lignes ; le surplus va d'abord au milieu puis à la défense. */
export function distribute(outfield: number, lines: number): number[] {
  const per = Array<number>(lines).fill(Math.floor(outfield / lines));
  let rest = outfield - per[0]! * lines;
  let i = lines - 2;
  while (rest > 0) {
    per[i] = per[i]! + 1;
    rest--;
    i = (i - 1 + lines) % lines;
  }
  return per;
}

/** Formation complète (gardien en premier) pour `n` joueurs par équipe. */
export function makeFormation(n: number): Slot[] {
  if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) {
    throw new RangeError(`Le nombre de joueurs doit être un entier entre ${MIN_PLAYERS} et ${MAX_PLAYERS} (reçu : ${n})`);
  }
  const form: Slot[] = [{ role: 'GK', fx: 0.03, fy: 0.5 }];
  const outfield = n - 1;

  // À 5 : la formation 1-2-2 d'origine
  if (outfield === 4) {
    return form.concat([
      { role: 'D', fx: 0.2, fy: 0.28 },
      { role: 'D', fx: 0.2, fy: 0.72 },
      { role: 'A', fx: 0.42, fy: 0.35 },
      { role: 'A', fx: 0.45, fy: 0.65 },
    ]);
  }

  const lines = linesFor(outfield);
  distribute(outfield, lines).forEach((k, li) => {
    const fx = lines === 1 ? 0.35 : 0.17 + li * (0.3 / (lines - 1));
    const role: Role = lines === 1 ? 'M' : li === 0 ? 'D' : li === lines - 1 ? 'A' : 'M';
    for (let i = 0; i < k; i++) {
      form.push({ role, fx: fx + (i % 2 ? 0.015 : 0), fy: (i + 1) / (k + 1) });
    }
  });
  return form;
}

/** Rayon des joueurs : plus petit quand le terrain est chargé. */
export function playerRadius(n: number): number {
  return n <= 5 ? 11 : clamp(11 - (n - 5) * 0.22, 6, 11);
}
