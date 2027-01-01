import { bmiOf, buildLabel } from "../sim/attributes";
import type { Attributes, Role } from "../sim/types";
import { flagElement } from "./flags";

export interface CardInfo {
  name: string;
  num: number;
  nat?: string;
  role: Role;
  team: string;
  attr: Attributes;
  /** Pendant le match : fatigue (0 à 1) et moral (-1 à 1). */
  live?: () => { fatigue: number; morale: number };
}

const ROLE_NAME: Record<Role, string> = {
  GK: "Gardien",
  D: "Défenseur",
  M: "Milieu",
  A: "Attaquant",
};

/** Ligne « libellé, barre, note sur 10 ». */
const BARS: readonly (readonly [keyof Attributes, string, string])[] = [
  ["acc", "Accélération", "Démarrage et changements d’allure"],
  ["endurance", "Endurance", "La fatigue monte moins vite"],
  [
    "composure",
    "Sang-froid",
    "Garde sa précision sous pression et dans les moments chauds",
  ],
  [
    "aggression",
    "Agressivité",
    "Tacle plus tôt et plus fort, mais fait plus de fautes",
  ],
  [
    "discipline",
    "Discipline",
    "Tient son poste, revient défendre, évite le hors-jeu",
  ],
  [
    "risk",
    "Prise de risque",
    "Passes qui cassent les lignes, dribbles, frappes de loin",
  ],
];

/** Libellé du moral. */
export function moraleLabel(m: number): string {
  if (m > 0.45) return "En feu";
  if (m > 0.15) return "En confiance";
  if (m < -0.45) return "Abattu";
  if (m < -0.15) return "Touché";
  return "Normal";
}

const fmt = (n: number, d = 0) =>
  n.toLocaleString("fr-FR", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function bar(
  label: string,
  value: number,
  max: number,
  text: string,
  hint?: string,
  cls = ""
): HTMLElement {
  const row = el("div", `pc-stat ${cls}`);
  if (hint) row.title = hint;
  const track = el("div", "pc-bar");
  const fill = el("i");
  fill.style.width = `${Math.max(0, Math.min(1, value / max)) * 100}%`;
  track.append(fill);
  row.append(el("span", undefined, label), track, el("b", undefined, text));
  return row;
}

let open: { box: HTMLElement; close: () => void } | null = null;

/** Ferme la fiche ouverte, s'il y en a une. */
export function closePlayerCard(): void {
  open?.close();
}

/** Ouvre la fiche d'un joueur près de l'élément cliqué. */
export function showPlayerCard(anchor: HTMLElement, info: CardInfo): void {
  closePlayerCard();
  const a = info.attr;
  const box = el("div", "pcard");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", `Fiche de ${info.name}`);

  const head = el("div", "pc-head");
  const who = el("div", "pc-who");
  who.append(
    el("b", undefined, info.name),
    el("small", undefined, `${ROLE_NAME[info.role]} · ${info.team}`)
  );
  const shut = el("button", "pc-close", "✕");
  shut.type = "button";
  shut.setAttribute("aria-label", "Fermer");
  head.append(
    el("span", "pc-num", String(info.num)),
    flagElement(info.nat, 14),
    who,
    shut
  );

  const body = el("div", "pc-body");
  const physique = el("div", "pc-section");
  physique.append(el("div", "pc-title", "Physique"));
  const facts = el("div", "pc-facts");
  const fact = (k: string, v: string, hint: string) => {
    const f = el("div", "pc-fact");
    f.title = hint;
    f.append(el("small", undefined, k), el("b", undefined, v));
    return f;
  };
  facts.append(
    fact(
      "Taille",
      `${fmt(a.height / 100, 2)} m`,
      "Gagne les ballons aériens ; un gardien plonge plus loin"
    ),
    fact(
      "Poids",
      `${a.weight} kg`,
      "Les costauds gagnent les duels mais démarrent moins vite"
    ),
    fact("IMC", fmt(bmiOf(a), 1), "Indice de masse corporelle"),
    fact("Gabarit", buildLabel(a), "Corpulence, d’après la taille et le poids")
  );
  physique.append(facts);
  for (const [k, label, hint] of BARS.slice(0, 2))
    physique.append(bar(label, a[k], 10, String(a[k]), hint));

  const mental = el("div", "pc-section");
  mental.append(el("div", "pc-title", "Mental"));
  for (const [k, label, hint] of BARS.slice(2))
    mental.append(bar(label, a[k], 10, String(a[k]), hint));
  body.append(physique, mental);

  let timer = 0;
  if (info.live) {
    const now = el("div", "pc-section pc-live");
    const refresh = (): void => {
      const { fatigue, morale } = info.live!();
      const fresh = 1 - fatigue;
      now.replaceChildren(
        el("div", "pc-title", "En ce moment"),
        bar(
          "Fraîcheur",
          fresh,
          1,
          `${Math.round(fresh * 100)} %`,
          "Baisse avec les efforts : moins vite, moins précis, plus de fautes",
          fresh < 0.5 ? "warn" : ""
        ),
        bar(
          "Moral",
          morale + 1,
          2,
          moraleLabel(morale),
          "Monte après un but ou une belle action, baisse après une erreur",
          morale < -0.15 ? "warn" : ""
        )
      );
    };
    refresh();
    timer = window.setInterval(refresh, 500);
    body.append(now);
  }
  box.append(head, body);
  document.body.append(box);

  // Placée sous l'élément cliqué, sans sortir de l'écran
  const r = anchor.getBoundingClientRect();
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  let left = r.left + window.scrollX;
  let top = r.bottom + window.scrollY + 6;
  left = Math.min(
    left,
    window.scrollX + document.documentElement.clientWidth - w - 8
  );
  if (r.bottom + h + 6 > window.innerHeight && r.top - h - 6 > 0)
    top = r.top + window.scrollY - h - 6;
  box.style.left = `${Math.max(window.scrollX + 8, left)}px`;
  box.style.top = `${top}px`;

  const onDown = (e: PointerEvent): void => {
    if (!box.contains(e.target as Node) && !anchor.contains(e.target as Node))
      close();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") close();
  };
  const close = (): void => {
    window.clearInterval(timer);
    box.remove();
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("keydown", onKey);
    if (open?.box === box) open = null;
  };
  shut.onclick = close;
  document.addEventListener("pointerdown", onDown, true);
  document.addEventListener("keydown", onKey);
  open = { box, close };
}
