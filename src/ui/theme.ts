/**
 * Thème clair ou sombre. Sans choix enregistré, on suit le réglage du système.
 * Un petit script dans index.html applique le thème avant l'affichage (pas de flash) ;
 * il reprend la même clé et la même règle que `pickTheme`.
 */

export type Theme = "light" | "dark";

export const THEME_KEY = "mini-foot:theme";

/** Thème à appliquer : le choix enregistré s'il est valide, sinon celui du système. */
export function pickTheme(
  saved: string | null | undefined,
  systemLight: boolean
): Theme {
  if (saved === "light" || saved === "dark") return saved;
  return systemLight ? "light" : "dark";
}

const readSaved = (): string | null => {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
};

function apply(theme: Theme, button: HTMLElement): void {
  document.documentElement.dataset.theme = theme;
  const label =
    theme === "light" ? "Passer en mode sombre" : "Passer en mode clair";
  button.title = label;
  button.setAttribute("aria-label", label);
}

/** Branche le bouton soleil / lune. */
export function initTheme(button: HTMLElement): void {
  const system = window.matchMedia("(prefers-color-scheme: light)");
  apply(pickTheme(readSaved(), system.matches), button);
  // Tant qu'on n'a rien choisi, le thème suit celui du système
  system.addEventListener("change", () => {
    if (!readSaved()) apply(pickTheme(null, system.matches), button);
  });
  button.onclick = () => {
    const next: Theme =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Stockage interdit : le choix ne vaut que pour cette visite
    }
    apply(next, button);
  };
}
