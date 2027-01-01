/** Liste d'amis : chacun est gardé avec le code de son club, tel qu'il était au moment du partage. */

export interface Friend {
  /** Identifiant du club, tiré au hasard : un nouveau lien du même ami met sa fiche à jour. */
  id: number;
  name: string;
  /** Moment du partage (secondes). */
  at: number;
  code: string;
}

export const FRIENDS_MAX = 50;

/** Ajoute un ami ou met son club à jour ; un lien plus ancien que la fiche ne change rien. */
export function addFriend(
  list: readonly Friend[],
  f: Friend
): { list: readonly Friend[]; result: "added" | "updated" | "old" | "full" } {
  const known = list.find((x) => x.id === f.id);
  if (known)
    return known.at > f.at
      ? { list, result: "old" }
      : { list: list.map((x) => (x === known ? f : x)), result: "updated" };
  return list.length >= FRIENDS_MAX
    ? { list, result: "full" }
    : { list: [...list, f], result: "added" };
}
