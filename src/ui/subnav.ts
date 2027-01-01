/** Sous-menu d'une page : des onglets qui restent visibles sous l'en-tête pendant le défilement. */

export interface SubTab<T extends string> {
  id: T;
  label: string;
  /** Pastille : quelque chose attend dans cette section. */
  badge?: boolean;
}

export function subnav<T extends string>(
  label: string,
  tabs: readonly SubTab<T>[],
  current: T,
  onPick: (id: T) => void
): HTMLElement {
  const nav = document.createElement("div");
  nav.className = "subnav";
  nav.setAttribute("role", "tablist");
  nav.setAttribute("aria-label", label);
  const pick = (id: T): void => {
    onPick(id);
    // Chaque section se lit depuis son début
    window.scrollTo(0, 0);
  };
  for (const t of tabs) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = t.label;
    b.dataset.focus = `subnav:${t.id}`;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(t.id === current));
    b.classList.toggle("waiting", !!t.badge);
    if (t.badge) b.setAttribute("aria-label", `${t.label} (en attente)`);
    b.onclick = () => pick(t.id);
    nav.append(b);
  }
  return nav;
}
