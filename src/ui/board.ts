import { TRAIT_LABEL } from "../data/people";
import { LEAGUE_LABEL } from "../data/teams";
import { minuteLabel } from "../sim/clock";
import { planLabel } from "../sim/strategy";
import { flagElement } from "./flags";
import { stadiumLabel } from "./setup";
import type { MatchEvent, MatchState, Player, Side } from "../sim/types";
import { byId } from "./dom";
import {
  EVENT_ICON,
  formatAdded,
  formatClock,
  formatPeriod,
  formatShootout,
  scorersLine,
  statRows,
} from "./format";
import { closePlayerCard, showPlayerCard } from "./playercard";
import { badgeElement, kitElement } from "./visuals";

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** Petit carton dessiné en CSS. */
const cardChip = (color: "yellow" | "red", count?: number): HTMLElement => {
  const c = el("span", `card-chip ${color}`);
  if (count && count > 1) c.textContent = String(count);
  return c;
};

/** Prépare le tableau d'affichage pour un nouveau match. */
export function initBoard(S: MatchState): void {
  const [A, B] = S.teams;
  // Nom complet, ou sigle sur petit écran (voir .sb-short dans style.css)
  for (const [id, t] of [
    ["nameA", A],
    ["nameB", B],
  ] as const) {
    const name = byId(id);
    name.replaceChildren(
      el("span", "sb-long", t.name),
      el("span", "sb-short", t.short)
    );
    name.title = t.name;
  }
  const league = (t: typeof A): string =>
    t.id.startsWith("duel-") ? "Défi entre amis" : LEAGUE_LABEL[t.league];
  byId("leagueA").textContent = league(A);
  byId("leagueB").textContent = league(B);
  byId("crestA").replaceChildren(badgeElement(A, 46));
  byId("crestB").replaceChildren(badgeElement(B, 46));
  byId("kitA").replaceChildren(kitElement(A.k, 22));
  byId("kitB").replaceChildren(kitElement(B.k, 22));
  const board = byId("board");
  board.style.setProperty("--ca", A.k.p);
  board.style.setProperty("--cb", B.k.p);
  byId("stadium").textContent = `🏟️ ${stadiumLabel(S.teams[S.home])}`;
  byId("log").replaceChildren();
  carrierKey = "";
  renderLineups(S);
}

let carrierKey = "";

/**
 * Porteur du ballon, sous le chrono. Pendant une passe ou un tir, on garde le dernier
 * joueur qui l'a touché, en grisé : le nom ne clignote pas à chaque passe.
 */
function updateCarrier(S: MatchState): void {
  const b = S.ball;
  const p = b.owner ?? b.last;
  const key = p ? `${p.team}|${p.num}|${b.owner ? 1 : 0}` : "";
  if (key === carrierKey) return;
  carrierKey = key;
  const host = byId("carrier");
  host.classList.toggle("loose", !b.owner);
  if (!p) {
    host.replaceChildren();
    return;
  }
  host.style.setProperty("--tc", S.teams[p.team].k.p);
  host.replaceChildren(
    el("span", "sb-dot"),
    flagElement(p.nat, 10),
    el("b", undefined, String(p.num)),
    el("span", "sb-carrier-name", p.name)
  );
}

/** Jauge de fraîcheur de chaque joueur affiché, mise à jour pendant le match. */
const fitness = new Map<Player, HTMLElement>();

function lineupRow(S: MatchState, p: Player): HTMLElement {
  const row = el("div", `lu-row${p.red ? " off" : ""}`);
  row.tabIndex = 0;
  row.title = `Fiche de ${p.name}`;
  const open = () =>
    showPlayerCard(row, {
      ...p,
      team: S.teams[p.team].name,
      live: () => ({ fatigue: p.fatigue, morale: p.morale }),
    });
  row.onclick = open;
  row.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  };
  const fit = el("span", "lu-fit");
  fit.title = "Fraîcheur";
  fit.append(el("i"));
  fitness.set(p, fit);
  const skin = el("span", "skin");
  skin.style.background = p.skin;
  const name = el("span", "lu-name", p.name);
  const marks = el("span", "lu-marks");
  const goals = S.goals.filter(
    (g) => g.team === p.team && !g.ownGoal && g.name === p.name
  ).length;
  if (goals > 0)
    marks.append(el("span", "lu-goal", "⚽".repeat(Math.min(goals, 4))));
  if (p.yellow > 0) marks.append(cardChip("yellow", p.yellow));
  if (p.red) marks.append(cardChip("red"));
  row.append(
    skin,
    el("b", "lu-num", String(p.num)),
    flagElement(p.nat),
    name,
    marks,
    fit,
    el("small", "lu-trait", p.role === "GK" ? "Gardien" : TRAIT_LABEL[p.trait])
  );
  return row;
}

/** Compositions : chaque joueur avec sa couleur de peau, son numéro, son nom, ses buts et ses cartons. */
export function renderLineups(S: MatchState): void {
  fitness.clear();
  closePlayerCard();
  byId("lineups").replaceChildren(
    ...S.teams.map((team, i) => {
      const t = i as Side;
      const col = el("div", "lu-col scroll");
      const head = el("div", "lu-head");
      const title = el("div");
      title.append(
        el("b", undefined, team.name),
        el("br"),
        el("small", undefined, team.tactic.label)
      );
      head.append(badgeElement(team, 30), title);
      col.append(head);
      const onPitch = S.players.filter((p) => p.team === t);
      const order = { GK: 0, D: 1, M: 2, A: 3 } as const;
      for (const p of [...onPitch].sort(
        (a, c) => order[a.role] - order[c.role] || a.num - c.num
      ))
        col.append(lineupRow(S, p));
      for (const p of S.sentOff.filter((q) => q.team === t))
        col.append(lineupRow(S, p));
      if (S.bench[t].length > 0) {
        col.append(el("div", "lu-bench-title", "Remplaçants"));
        const bench = el("div", "lu-bench");
        for (const b of S.bench[t]) {
          const item = el("span", "lu-bench-item");
          item.append(
            el("b", undefined, String(b.num)),
            flagElement(b.nat, 10),
            document.createTextNode(b.name)
          );
          bench.append(item);
        }
        col.append(bench);
      }
      return col;
    })
  );
}

let lineupKey = "";

/** Met à jour le score, l'horloge, les buteurs et les cartons. */
export function updateScore(S: MatchState): void {
  byId("scA").textContent = String(S.score[0]);
  byId("scB").textContent = String(S.score[1]);
  byId("clock").textContent = formatClock(S);
  byId("added").textContent = formatAdded(S);
  byId("period").textContent = formatPeriod(S);
  updateCarrier(S);
  byId("tab").textContent = formatShootout(S);
  for (const [t, k] of [
    [0, "A"],
    [1, "B"],
  ] as const) {
    byId(`goals${k}`).textContent = scorersLine(S, t);
    const plan = byId(`plan${k}`);
    const label = planLabel(S, t);
    if (plan.textContent !== label) {
      plan.textContent = label;
      plan.dataset.phase = S.plan.team === t ? S.plan.phase : "defense";
    }
    const cards = byId(`cards${k}`);
    cards.replaceChildren();
    if (S.yellows[t] > 0) cards.append(cardChip("yellow", S.yellows[t]));
    if (S.reds[t] > 0) cards.append(cardChip("red", S.reds[t]));
  }
  // Les compositions ne changent qu'avec un but, un carton ou une entrée en jeu
  const key = `${S.goals.length}|${S.yellows}|${S.reds}|${S.players.length}|${S.bench[0].length}|${S.bench[1].length}`;
  if (key !== lineupKey) {
    lineupKey = key;
    renderLineups(S);
  }
}

/** Statistiques face à face, avec une barre aux couleurs des deux équipes (et la fraîcheur des joueurs). */
export function updateStats(S: MatchState): void {
  for (const [p, fit] of fitness) {
    const fresh = 1 - p.fatigue;
    (fit.firstChild as HTMLElement).style.width = `${Math.round(fresh * 100)}%`;
    fit.classList.toggle("low", fresh < 0.5);
    fit.title = `Fraîcheur : ${Math.round(fresh * 100)} %`;
  }
  byId("stats").replaceChildren(...statElements(S));
}

/** Une ligne par statistique, avec sa barre partagée entre les deux équipes (couleurs --ca et --cb). */
export function statElements(S: MatchState): HTMLElement[] {
  return statRows(S).map(([label, a, b, va, vb]) => {
    const row = el("div", "srow");
    const line = el("div", "srow-line");
    line.append(
      el("b", undefined, a),
      el("span", undefined, label),
      el("b", undefined, b)
    );
    const bar = el("div", "srow-bar");
    const total = va + vb;
    const left = el("i", "l");
    const right = el("i", "r");
    left.style.width = `${total > 0 ? (va / total) * 100 : 50}%`;
    right.style.width = `${total > 0 ? (vb / total) * 100 : 50}%`;
    bar.append(left, right);
    row.append(line, bar);
    return row;
  });
}

/** Une ligne du fil du match. */
export function eventElement(S: MatchState, ev: MatchEvent): HTMLElement {
  const row = el("div", `ev ev-${ev.kind}`);
  row.style.setProperty(
    "--tc",
    ev.team === null ? "#64748b" : S.teams[ev.team].k.p
  );
  const icon =
    ev.kind === "yellow" || ev.kind === "red"
      ? cardChip(ev.kind)
      : el("span", "ev-icon", EVENT_ICON[ev.kind]);
  row.append(
    el("span", "ev-min", minuteLabel(ev.minute, ev.extra)),
    icon,
    el("span", "ev-text", ev.text)
  );
  return row;
}

/** Ajoute au résumé les événements apparus depuis le dernier appel ; renvoie le nouvel index. */
export function appendEvents(S: MatchState, from: number): number {
  const log = byId("log");
  for (const ev of S.events.slice(from)) log.prepend(eventElement(S, ev));
  return S.events.length;
}
