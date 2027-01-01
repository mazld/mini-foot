import { LEAGUE_LABEL } from "../data/teams";
import type { League, TeamDef } from "../sim/types";
import { badgeElement } from "./visuals";

export interface TeamPicker {
  readonly value: TeamDef;
  set(team: TeamDef): void;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Liste déroulante des clubs avec leur logo, rangés par championnat, avec une recherche.
 * Clavier : ↑ ↓ pour se déplacer, Entrée pour choisir, Échap pour fermer.
 */
export function createTeamPicker(
  host: HTMLElement,
  teams: readonly TeamDef[],
  initial: TeamDef,
  onChange: (team: TeamDef) => void
): TeamPicker {
  let value = initial;
  let active = 0;
  let visible: TeamDef[] = [];

  const root = document.createElement("div");
  root.className = "tp";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tp-button";
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");

  const pop = document.createElement("div");
  pop.className = "tp-pop";
  pop.hidden = true;
  const search = document.createElement("input");
  search.className = "tp-search";
  search.placeholder = "Rechercher un club…";
  search.setAttribute("aria-label", "Rechercher un club");
  const list = document.createElement("div");
  list.className = "tp-list scroll";
  list.setAttribute("role", "listbox");
  pop.append(search, list);
  root.append(button, pop);
  host.replaceChildren(root);

  // Les blasons ne sont dessinés qu'une fois
  const items = new Map<TeamDef, HTMLElement>();
  for (const t of teams) {
    const item = document.createElement("div");
    item.className = "tp-item";
    item.setAttribute("role", "option");
    const name = document.createElement("span");
    name.className = "tp-name";
    name.textContent = t.name;
    item.append(badgeElement(t, 24), name);
    item.onmousedown = (e) => e.preventDefault(); // garder le focus sur la recherche
    item.onclick = () => choose(t);
    item.onmousemove = () => highlight(visible.indexOf(t));
    items.set(t, item);
  }

  function renderButton(): void {
    const label = document.createElement("span");
    label.className = "tp-label";
    const name = document.createElement("b");
    name.textContent = value.name;
    const league = document.createElement("small");
    league.textContent = LEAGUE_LABEL[value.league];
    label.append(name, league);
    const caret = document.createElement("span");
    caret.className = "tp-caret";
    caret.textContent = "▾";
    button.replaceChildren(badgeElement(value, 30), label, caret);
  }

  function renderList(): void {
    const q = norm(search.value.trim());
    visible = teams.filter(
      (t) => !q || norm(t.name).includes(q) || norm(t.short).includes(q)
    );
    list.replaceChildren();
    for (const league of Object.keys(LEAGUE_LABEL) as League[]) {
      const group = visible.filter((t) => t.league === league);
      if (group.length === 0) continue;
      const title = document.createElement("div");
      title.className = "tp-group";
      title.textContent = LEAGUE_LABEL[league];
      list.append(title, ...group.map((t) => items.get(t)!));
    }
    if (visible.length === 0) {
      const none = document.createElement("div");
      none.className = "tp-empty";
      none.textContent = "Aucun club trouvé";
      list.append(none);
    }
    // Ordre d'affichage = ordre de navigation au clavier
    visible = [...list.querySelectorAll(".tp-item")].map(
      (el) => [...items].find(([, v]) => v === el)![0]
    );
    for (const [t, el] of items) el.classList.toggle("selected", t === value);
    highlight(Math.max(0, visible.indexOf(value)));
  }

  function highlight(i: number): void {
    if (i < 0 || visible.length === 0) return;
    active = Math.min(i, visible.length - 1);
    for (const [t, el] of items)
      el.classList.toggle("active", t === visible[active]);
    items.get(visible[active]!)!.scrollIntoView({ block: "nearest" });
  }

  function open(): void {
    pop.hidden = false;
    button.setAttribute("aria-expanded", "true");
    search.value = "";
    renderList();
    search.focus();
  }

  function close(): void {
    pop.hidden = true;
    button.setAttribute("aria-expanded", "false");
  }

  function choose(t: TeamDef): void {
    close();
    button.focus();
    if (t === value) return;
    value = t;
    renderButton();
    onChange(t);
  }

  button.onclick = () => (pop.hidden ? open() : close());
  search.oninput = renderList;
  search.onkeydown = (e) => {
    if (e.key === "ArrowDown") highlight(active + 1);
    else if (e.key === "ArrowUp") highlight(active - 1);
    else if (e.key === "Enter" && visible[active]) choose(visible[active]!);
    else if (e.key === "Escape") {
      close();
      button.focus();
    } else return;
    e.preventDefault();
  };
  document.addEventListener("mousedown", (e) => {
    if (!pop.hidden && !root.contains(e.target as Node)) close();
  });

  renderButton();
  return {
    get value() {
      return value;
    },
    set(team: TeamDef) {
      value = team;
      renderButton();
    },
  };
}
