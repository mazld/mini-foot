/**
 * Logos fournis par l'utilisateur : déposez un fichier `src/assets/logos/<id>.png`
 * (ou .svg, .webp, .jpg), par exemple `psg.png`, et il remplacera le blason dessiné.
 * Les identifiants des clubs sont dans `src/data/teams.ts` (champ `id`).
 */
const files = import.meta.glob("../assets/logos/*.{png,svg,webp,jpg,jpeg}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

/** Identifiant de club → URL du logo. */
export const LOGOS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [
    path
      .split("/")
      .pop()!
      .replace(/\.[^.]+$/, "")
      .toLowerCase(),
    url,
  ])
);

export const logoUrl = (id: string): string | undefined =>
  LOGOS[id.toLowerCase()];
