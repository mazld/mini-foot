/**
 * Carte de joueur façon FIFA : cadre selon la rareté, note et poste, silhouette aux couleurs du maillot,
 * écusson et drapeau, six notes, prix. Inclinaison 3D qui suit le pointeur, reflet sur les cartes rares.
 */
import { teamById } from "../data/teams";
import { type PlayerCard, RARITY_LABEL } from "../sim/cards";
import type { Kit } from "../sim/types";
import { countryName, flagElement } from "./flags";
import { crestImg } from "./visuals";

export const POS_LABEL: Record<PlayerCard["pos"], string> = {
  GK: "GB",
  DF: "DEF",
  MF: "MIL",
  FW: "ATT",
};
export const POS_NAME: Record<PlayerCard["pos"], string> = {
  GK: "Gardien",
  DF: "Défenseur",
  MF: "Milieu",
  FW: "Attaquant",
};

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

const reducedMotion = (): boolean =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

let clipId = 0;

/** Silhouette (buste) avec le maillot de l'équipe. */
function silhouette(kit: Kit): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("pc-sil");
  const path = (
    d: string,
    fill: string,
    extra: Record<string, string> = {}
  ): void => {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", fill);
    for (const [k, v] of Object.entries(extra)) p.setAttribute(k, v);
    svg.append(p);
  };
  const body = "M14 100 C14 78 26 68 40 64 L50 72 L60 64 C74 68 86 78 86 100 Z";
  path(body, kit.p);
  // Motif du maillot, découpé à la forme du buste
  const clip = `pc-clip-${++clipId}`;
  const defs = document.createElementNS(ns, "defs");
  const cp = document.createElementNS(ns, "clipPath");
  cp.id = clip;
  const cpPath = document.createElementNS(ns, "path");
  cpPath.setAttribute("d", body);
  cp.append(cpPath);
  defs.append(cp);
  svg.append(defs);
  const g = document.createElementNS(ns, "g");
  g.setAttribute("clip-path", `url(#${clip})`);
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    transform?: string
  ): void => {
    const r = document.createElementNS(ns, "rect");
    for (const [k, v] of Object.entries({ x, y, width: w, height: h, fill }))
      r.setAttribute(k, String(v));
    if (transform) r.setAttribute("transform", transform);
    g.append(r);
  };
  switch (kit.pattern) {
    case "stripes":
      for (let x = 20; x < 86; x += 14) rect(x, 60, 7, 40, kit.s);
      break;
    case "hoops":
      for (let y = 70; y < 100; y += 12) rect(0, y, 100, 6, kit.s);
      break;
    case "halves":
      rect(50, 60, 50, 40, kit.s);
      break;
    case "diagonal":
      rect(-20, 84, 160, 40, kit.s, "rotate(-28 50 84)");
      break;
    case "sash":
      rect(-20, 80, 160, 9, kit.s, "rotate(-35 50 84)");
      break;
    case "band":
      rect(0, 78, 100, 9, kit.s);
      break;
    case "hechter":
      rect(42, 60, 16, 40, kit.s);
      rect(46, 60, 8, 40, kit.t ?? kit.p);
      break;
    case "plain":
      break;
  }
  svg.append(g);
  path("M40 64 L50 72 L60 64 L57 62 L50 68 L43 62 Z", kit.s);
  path(body, "none", { stroke: "rgba(0,0,0,.25)", "stroke-width": "1.5" });
  // Tête et cou, en ombre chinoise
  path("M44 52 L56 52 L57 63 L50 69 L43 63 Z", "rgba(15,20,30,.72)");
  const head = document.createElementNS(ns, "ellipse");
  for (const [k, v] of Object.entries({
    cx: "50",
    cy: "36",
    rx: "15",
    ry: "18",
    fill: "rgba(15,20,30,.72)",
  }))
    head.setAttribute(k, v);
  svg.append(head);
  return svg;
}

export interface CardOptions {
  /** Joueur recruté dans mon club : badge « Mon club » au lieu du prix. */
  inClub?: boolean;
  /** Inclinaison 3D au survol (désactivée si l'utilisateur limite les animations). */
  tilt?: boolean;
  /** Face cachée au départ (pour l'ouverture d'un booster). */
  faceDown?: boolean;
}

/** Élément de carte. La face avant est `.pc-front`, le dos `.pc-back`. */
export function cardElement(
  c: PlayerCard,
  opts: CardOptions = {}
): HTMLElement {
  const team = teamById(c.team);
  const card = el(
    "div",
    `pcard r-${c.rarity}${opts.inClub ? " in-club" : ""}${opts.faceDown ? " face-down" : ""}`
  );
  card.dataset.id = c.id;
  const nation = c.nat ? countryName(c.nat) : "";
  card.title = `${c.name} · ${POS_NAME[c.pos]} · ${team.name}${nation ? ` · ${nation}` : ""} · ${RARITY_LABEL[c.rarity]} ${c.rating}`;

  const inner = el("div", "pc-inner");
  const front = el("div", "pc-face pc-front");

  const top = el("div", "pc-top");
  const id = el("div", "pc-id");
  id.append(
    el("b", "pc-rating", String(c.rating)),
    el("span", "pc-pos", POS_LABEL[c.pos])
  );
  const marks = el("div", "pc-marks");
  marks.append(flagElement(c.nat, 12), crestImg(team, 22));
  top.append(id, marks);

  const art = el("div", "pc-art");
  art.append(silhouette(team.kit));

  const name = el("div", "pc-name", c.name);
  const stats = el("div", "pc-stats");
  for (const [k, v] of c.stats) {
    const s = el("span", "pc-stat");
    s.append(el("b", undefined, String(v)), el("small", undefined, k));
    stats.append(s);
  }
  const foot = el("div", "pc-foot");
  foot.append(
    el("span", "pc-rarity", RARITY_LABEL[c.rarity]),
    opts.inClub
      ? el("span", "pc-club", "✓ Mon club")
      : el("span", "pc-price", `${c.price.toLocaleString("fr-FR")} 🪙`)
  );

  front.append(top, art, name, stats, foot, el("div", "pc-shine"));
  const back = el("div", "pc-face pc-back");
  back.append(
    el("span", "pc-back-logo", "⚽"),
    el("small", undefined, "Mini Foot")
  );
  inner.append(front, back);
  card.append(inner);
  if (opts.tilt !== false) addTilt(card);
  return card;
}

/** Inclinaison qui suit le pointeur ; le reflet suit aussi (variables CSS --rx, --ry, --mx, --my). */
export function addTilt(card: HTMLElement): void {
  if (reducedMotion()) return;
  const reset = (): void => {
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
    card.classList.remove("tilting");
  };
  card.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    card.classList.add("tilting");
    card.style.setProperty("--ry", `${(x - 0.5) * 22}deg`);
    card.style.setProperty("--rx", `${(0.5 - y) * 22}deg`);
    card.style.setProperty("--mx", `${x * 100}%`);
    card.style.setProperty("--my", `${y * 100}%`);
  });
  card.addEventListener("pointerleave", reset);
}
