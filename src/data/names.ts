import { type Rng, shuffle } from "../core/random";

export const FIRST_NAMES: readonly string[] = [
  "Léo",
  "Malik",
  "Hugo",
  "Sami",
  "Enzo",
  "Noah",
  "Yanis",
  "Théo",
  "Rayan",
  "Nolan",
  "Lucas",
  "Adam",
  "Ilyes",
  "Mathis",
  "Bilal",
  "Jules",
  "Nathan",
  "Karim",
  "Tom",
  "Axel",
  "Diego",
  "Marius",
  "Oscar",
  "Idriss",
  "Gaby",
  "Timéo",
  "Sacha",
  "Elias",
  "Iban",
  "Victor",
];
export const INITIALS = "ABCDEFGHJKLMNPRSTV";

/**
 * Génère `n` noms uniques : prénoms seuls tant qu'il y en a assez,
 * sinon prénom + initiale (« Léo B. »).
 */
export function makeNames(n: number, rng: Rng): string[] {
  if (n <= FIRST_NAMES.length) return shuffle(rng, FIRST_NAMES).slice(0, n);
  const all = FIRST_NAMES.flatMap((f) =>
    [...INITIALS].map((i) => `${f} ${i}.`)
  );
  if (n > all.length)
    throw new RangeError(`Impossible de générer ${n} noms uniques`);
  return shuffle(rng, all).slice(0, n);
}
