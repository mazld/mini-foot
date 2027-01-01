/**
 * Compte rendu d'un match du club joué d'un coup : score, buteurs, déroulé et statistiques,
 * et de quoi regarder le match si on le souhaite.
 */
import type { EventKind, MatchState, Side } from "../sim/types";
import { eventElement, statElements } from "./board";
import { scorersLine } from "./format";
import { button, el } from "./share";
import { badgeElement } from "./visuals";

/** Le déroulé s'en tient aux moments forts : corners et hors-jeu se voient dans les statistiques. */
const SKIPPED: ReadonlySet<EventKind> = new Set(["corner", "offside", "info"]);

/** `S` : match terminé ; `result` : la ligne de résultat (« Victoire · +60 🪙 »). */
export function matchReport(
  S: MatchState,
  result: string,
  onWatch: () => void,
  onClose: () => void
): HTMLElement {
  const box = el("div", "box club-report");
  box.tabIndex = -1;
  box.style.setProperty("--ca", S.teams[0].k.p);
  box.style.setProperty("--cb", S.teams[1].k.p);
  box.setAttribute(
    "aria-label",
    `${S.teams[0].name} ${S.score[0]} à ${S.score[1]} ${S.teams[1].name}. ${result}`
  );

  const side = (t: Side): HTMLElement => {
    const team = el("div", "report-team");
    team.append(
      badgeElement(S.teams[t], 46),
      el("b", undefined, S.teams[t].name),
      el("small", undefined, scorersLine(S, t))
    );
    return team;
  };
  const score = el("div", "report-score");
  score.append(
    side(0),
    el("strong", undefined, `${S.score[0]} – ${S.score[1]}`),
    side(1)
  );

  const actions = el("div", "report-actions");
  actions.append(
    button("primary", "▶ Regarder le match", onWatch),
    button("ghost", "Fermer", onClose)
  );

  const events = el("div", "report-events");
  events.append(
    ...S.events
      .filter((e) => !SKIPPED.has(e.kind))
      .map((e) => eventElement(S, e))
  );
  const stats = el("div", "report-stats");
  stats.append(...statElements(S));
  const details = el("div", "report-details");
  const part = (title: string, content: HTMLElement): HTMLElement => {
    const p = el("div");
    p.append(el("span", "opt-label", title), content);
    return p;
  };
  details.append(part("Déroulé", events), part("Statistiques", stats));

  box.append(score, el("p", "club-result", result), actions, details);
  return box;
}
