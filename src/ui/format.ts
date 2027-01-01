import { minuteLabel, playedSeconds } from "../sim/clock";
import { shootoutScore } from "../sim/shootout";
import type { EventKind, MatchState, Side } from "../sim/types";

/** Chronomètre du tableau d'affichage, ex. « 23:45 » ; continue après 45:00 pendant le temps additionnel. */
export function formatClock(S: MatchState): string {
  if (S.over) return "FIN";
  if (S.shootout) return "T.A.B.";
  const gs = playedSeconds(S);
  const m = String(Math.floor(gs / 60)).padStart(2, "0");
  const s = String(Math.floor(gs % 60)).padStart(2, "0");
  return `${m}:${s}`;
}

/** Période en cours. */
export function formatPeriod(S: MatchState): string {
  if (S.over) return "Terminé";
  if (S.shootout) return "Tirs au but";
  return S.half === 1 ? "1re mi-temps" : "2e mi-temps";
}

/** Temps additionnel annoncé, ex. « +3 » (vide s'il n'est pas encore annoncé). */
export function formatAdded(S: MatchState): string {
  return S.added !== null && !S.over && !S.shootout ? `+${S.added}` : "";
}

/** Ligne des tirs au but sous le score, ex. « t.a.b. 4 – 3  ●●○●● | ●●●○○ » (vide s'il n'y en a pas). */
export function formatShootout(S: MatchState): string {
  const so = S.shootout;
  if (!so) return "";
  const [a, b] = shootoutScore(so);
  const marks = (k: boolean[]) => k.map((v) => (v ? "●" : "○")).join("");
  return `t.a.b. ${a} – ${b}   ${marks(so.kicks[0]) || "·"} | ${marks(so.kicks[1]) || "·"}`;
}

/** Nom court d'un joueur pour le tableau d'affichage : sans le prénom (« Virgil van Dijk » → « van Dijk »). */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  return words.length > 1 ? words.slice(1).join(" ") : name;
}

/** Buteurs d'une équipe, ex. « Dembélé 12', 45+1' (pen.) · Hakimi 70' ». */
export function scorersLine(S: MatchState, t: Side): string {
  const by = new Map<string, string[]>();
  for (const g of S.goals.filter((x) => x.team === t)) {
    const key = shortName(g.name) + (g.ownGoal ? " (c.s.c.)" : "");
    const list = by.get(key) ?? [];
    list.push(minuteLabel(g.minute, g.extra) + (g.penalty ? " (pen.)" : ""));
    by.set(key, list);
  }
  return [...by].map(([n, mins]) => `${n} ${mins.join(", ")}`).join(" · ");
}

export const EVENT_ICON: Record<EventKind, string> = {
  goal: "⚽",
  yellow: "🟨",
  red: "🟥",
  offside: "🚩",
  corner: "⛳",
  penalty: "🎯",
  sub: "🔁",
  whistle: "⏱️",
  shootout: "🥅",
  info: "•",
};

export type StatRow = [
  label: string,
  left: string,
  right: string,
  leftValue: number,
  rightValue: number,
];

/** Lignes du tableau de statistiques (valeurs affichées et valeurs brutes pour les barres). */
export function statRows(S: MatchState): StatRow[] {
  const total = S.poss[0] + S.poss[1];
  const p0 = total > 0 ? Math.round((S.poss[0] / total) * 100) : 50;
  const pair = (label: string, v: [number, number]): StatRow => [
    label,
    String(v[0]),
    String(v[1]),
    v[0],
    v[1],
  ];
  return [
    ["Possession", `${p0}%`, `${100 - p0}%`, p0, 100 - p0],
    pair("Tirs", S.shots),
    pair("Cadrés", S.onTarget),
    pair("Passes", S.passes),
    pair("Corners", S.corners),
    pair("Hors-jeu", S.offsides),
    pair("Fautes", S.fouls),
    pair("Cartons jaunes", S.yellows),
    pair("Cartons rouges", S.reds),
    pair("Arrêts", S.saves),
    pair("Tacles", S.tackles),
  ];
}
