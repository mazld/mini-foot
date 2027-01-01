import { clamp } from "../core/math";
import type { Role } from "./types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 30;

/** Poste dans la formation : fx depuis son propre but, fy en largeur (fractions 0..1). */
export interface Slot {
  role: Role;
  fx: number;
  fy: number;
  /** Poste du joueur à y mettre, s'il diffère du rôle en jeu (un milieu de côté qui attaque). */
  post?: Role;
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
    throw new RangeError(
      `Le nombre de joueurs doit être un entier entre ${MIN_PLAYERS} et ${MAX_PLAYERS} (reçu : ${n})`
    );
  }
  const form: Slot[] = [{ role: "GK", fx: 0.03, fy: 0.5 }];
  const outfield = n - 1;

  // À 5 : la formation 1-2-2 d'origine
  if (outfield === 4) {
    return form.concat([
      { role: "D", fx: 0.2, fy: 0.28 },
      { role: "D", fx: 0.2, fy: 0.72 },
      { role: "A", fx: 0.42, fy: 0.35 },
      { role: "A", fx: 0.45, fy: 0.65 },
    ]);
  }

  const lines = linesFor(outfield);
  distribute(outfield, lines).forEach((k, li) => {
    const fx = lines === 1 ? 0.35 : 0.17 + li * (0.3 / (lines - 1));
    const role: Role =
      lines === 1 ? "M" : li === 0 ? "D" : li === lines - 1 ? "A" : "M";
    for (let i = 0; i < k; i++) {
      form.push({ role, fx: fx + (i % 2 ? 0.015 : 0), fy: (i + 1) / (k + 1) });
    }
  });
  return form;
}

/** Formations à 11 proposées pour mon club : joueurs par ligne, de la défense à l'attaque. */
export const FORMATIONS: readonly string[] = [
  "4-4-2",
  "4-3-3",
  "4-2-3-1",
  "4-5-1",
  "3-5-2",
  "3-4-3",
  "5-3-2",
  "5-4-1",
];

/**
 * Milieux qui se projettent comme des attaquants : sur les côtés, ou celui du centre. Sans eux, une
 * formation à un ou deux attaquants ne menacerait presque jamais le but.
 */
const MID_RUNNERS: Record<string, "wide" | "center"> = {
  "4-4-2": "wide",
  "4-2-3-1": "wide",
  "4-5-1": "wide",
  "3-5-2": "center",
  "5-3-2": "center",
  "5-4-1": "wide",
};

/** Postes d'une formation à 11 (gardien en premier) : mêmes profondeurs que les formations automatiques. */
export function formationSlots(name: string): Slot[] {
  if (!FORMATIONS.includes(name))
    throw new RangeError(`Formation inconnue : ${name}`);
  const lines = name.split("-").map(Number);
  const runners = MID_RUNNERS[name];
  const slots: Slot[] = [{ role: "GK", fx: 0.03, fy: 0.5 }];
  lines.forEach((k, li) => {
    const role: Role = li === 0 ? "D" : li === lines.length - 1 ? "A" : "M";
    const fx = 0.17 + li * (0.3 / (lines.length - 1));
    for (let i = 0; i < k; i++) {
      const slot: Slot = {
        role,
        fx: fx + (i % 2 ? 0.015 : 0),
        fy: (i + 1) / (k + 1),
      };
      const attacks =
        li === lines.length - 2 &&
        (runners === "wide"
          ? i === 0 || i === k - 1
          : runners === "center" && i === (k - 1) / 2);
      slots.push(
        attacks ? { ...slot, role: "A", post: "M", fx: slot.fx + 0.06 } : slot
      );
    }
  });
  return slots;
}

/** Rayon des joueurs : plus petit quand le terrain est chargé. */
export function playerRadius(n: number): number {
  return n <= 5 ? 11 : clamp(11 - (n - 5) * 0.22, 6, 11);
}
