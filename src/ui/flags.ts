/** Drapeaux SVG de la bibliothèque flag-icons (les drapeaux emoji ne s'affichent pas sous Windows). */
const FLAGS = import.meta.glob<string>(
  "/node_modules/flag-icons/flags/4x3/*.svg",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

const SPECIAL: Record<string, string> = {
  "gb-eng": "Angleterre",
  "gb-sct": "Écosse",
  "gb-wls": "Pays de Galles",
  "gb-nir": "Irlande du Nord",
  xk: "Kosovo",
};

const regionNames = new Intl.DisplayNames(["fr"], { type: "region" });

/** Nom du pays en français (« ma » → « Maroc »). */
export function countryName(code: string): string {
  if (SPECIAL[code]) return SPECIAL[code];
  try {
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export const flagUrl = (code: string): string | undefined =>
  FLAGS[`/node_modules/flag-icons/flags/4x3/${code}.svg`];

/** Petit drapeau (vide si la nationalité est inconnue). */
export function flagElement(
  code: string | undefined,
  height = 12
): HTMLElement {
  const url = code ? flagUrl(code) : undefined;
  if (!code || !url) {
    const empty = document.createElement("span");
    empty.className = "flag flag-none";
    empty.style.height = `${height}px`;
    empty.style.width = `${Math.round((height * 4) / 3)}px`;
    return empty;
  }
  const img = document.createElement("img");
  img.className = "flag";
  img.src = url;
  img.alt = countryName(code);
  img.title = countryName(code);
  img.style.height = `${height}px`;
  img.style.width = `${Math.round((height * 4) / 3)}px`;
  return img;
}
