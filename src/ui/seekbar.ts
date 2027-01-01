/**
 * Curseur du match, sous les boutons : on se place où on veut dans le temps,
 * et les moments forts (buts, cartons, mi-temps, tirs au but) sont marqués dessus.
 */
import type { Mark, Timeline } from "../sim/timeline";
import type { MatchState } from "../sim/types";
import { byId } from "./dom";
import { EVENT_ICON } from "./format";

/** En glissant le curseur près d'un moment fort (en fraction de la frise), on s'y arrête. */
export const SNAP = 0.008;

/** Position où aller quand on lâche le curseur en `tick` : un moment fort tout proche l'attire. */
export function snapTo(
  tick: number,
  marks: readonly Mark[],
  length: number,
  snap = SNAP
): number {
  let best: Mark | null = null;
  for (const m of marks) {
    const d = Math.abs(m.tick - tick);
    if (d <= snap * length && (!best || d < Math.abs(best.tick - tick)))
      best = m;
  }
  return best ? best.at : tick;
}

const ICON: Record<Mark["kind"], string> = {
  goal: EVENT_ICON.goal,
  yellow: "",
  red: "",
  penalty: EVENT_ICON.penalty,
  half: "MT",
  shootout: "TAB",
  kick: "",
  end: "FIN",
};

export interface SeekBar {
  /** Nouveau match : la frise repart de zéro (aux couleurs des deux équipes). */
  reset(timeline: Timeline | null, S?: MatchState): void;
  /** À chaque image : position du match affiché, et frise complétée au fil du calcul. */
  update(S: MatchState): void;
}

/** `onSeek` reçoit le pas où se placer. */
export function initSeekBar(onSeek: (tick: number) => void): SeekBar {
  const host = byId("seek");
  const range = byId<HTMLInputElement>("seekRange");
  const marksHost = byId("seekMarks");
  let timeline: Timeline | null = null;
  let drawnMarks = -1;
  let drawnLength = -1;
  let dragging = false;

  const pct = (tick: number): string =>
    `${(tick / Math.max(1, timeline?.length ?? 1)) * 100}%`;

  function drawMarks(): void {
    if (!timeline) return;
    drawnMarks = timeline.marks.length;
    drawnLength = timeline.length;
    marksHost.replaceChildren(
      ...timeline.marks.map((m) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `mk mk-${m.kind}${m.miss ? " miss" : ""}`;
        b.style.left = pct(m.tick);
        b.title = m.label;
        b.setAttribute("aria-label", m.label);
        b.textContent = ICON[m.kind];
        if (m.team !== null) b.dataset.team = String(m.team);
        b.onclick = () => onSeek(m.at);
        return b;
      })
    );
  }

  range.addEventListener("pointerdown", () => (dragging = true));
  window.addEventListener("pointerup", () => (dragging = false));
  range.addEventListener("input", () => {
    if (!timeline) return;
    onSeek(snapTo(Number(range.value), timeline.marks, timeline.length));
  });

  return {
    reset(t, S) {
      timeline = t;
      if (S)
        S.teams.forEach((team, i) =>
          host.style.setProperty(`--t${i}`, team.k.p)
        );
      drawnMarks = -1;
      marksHost.replaceChildren();
      host.hidden = !t;
    },
    update(S) {
      if (!timeline) return;
      const length = timeline.length;
      if (timeline.marks.length !== drawnMarks || length !== drawnLength)
        drawMarks();
      range.max = String(length);
      if (!dragging) range.value = String(S.tick);
      host.style.setProperty("--pos", pct(S.tick));
      host.style.setProperty("--known", pct(timeline.known));
      host.classList.toggle("busy", !timeline.done);
    },
  };
}
