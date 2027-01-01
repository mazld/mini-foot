/** Générateur pseudo-aléatoire : renvoie un nombre dans [0, 1). */
export type Rng = () => number;

/** Générateur dont on peut lire et reprendre l'état : sert à photographier un match en cours. */
export interface SeededRng extends Rng {
  state: number;
}

/** Générateur déterministe (mulberry32) : même graine → même match. */
export function mulberry32(seed: number): SeededRng {
  const next = (() => {
    next.state = (next.state + 0x6d2b79f5) >>> 0;
    let t = next.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as SeededRng;
  next.state = seed >>> 0;
  return next;
}

export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/** Nombre aléatoire dans [min, max). */
export const range = (rng: Rng, min = 0, max = 1): number =>
  min + rng() * (max - min);

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error("pick : liste vide");
  return items[Math.floor(rng() * items.length)]!;
}

/** Mélange de Fisher-Yates (renvoie une nouvelle liste). */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
