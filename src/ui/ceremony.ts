/**
 * Cérémonie de fin de compétition : le podium monte marche par marche, le vainqueur soulève le trophée,
 * confettis, fanfare et clameur, puis les récompenses individuelles.
 */
import { teamById } from "../data/teams";
import {
  type Competition,
  type Fixture,
  standings,
  topScorers,
} from "../sim/competition";
import { minuteLabel } from "../sim/match";
import {
  GOAL_TAG_LABEL,
  HIGHLIGHT_LABEL,
  bestGoals,
  bestMatches,
} from "../sim/highlights";
import { competitionStats, podium } from "../sim/stats";
import type { TeamDef } from "../sim/types";
import type { Cue } from "./cues";
import { crestImg } from "./visuals";

export interface CeremonyHooks {
  /** Revoir un match (et éventuellement un but précis) à l'écran. */
  watch: (f: Fixture, goal?: number) => void;
  play: (cue: Cue) => void;
}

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
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let stopConfetti: (() => void) | null = null;

/** Ouvre la cérémonie par-dessus l'écran de compétition. */
export function showCeremony(
  c: Competition,
  host: HTMLElement,
  hooks: CeremonyHooks
): void {
  const p = podium(c);
  if (!p) return;
  const cup = c.config.format === "cup";
  const calm = reducedMotion();
  host.classList.toggle("calm", calm);

  const step = (place: 1 | 2 | 3, ids: string[]): HTMLElement => {
    const col = el("div", `cer-step p${place}`);
    const who = el("div", "cer-who");
    for (const id of ids) {
      const t = teamById(id);
      const one = el("div", "cer-team");
      one.append(
        crestImg(t, place === 1 ? 72 : 52),
        el("b", undefined, t.name)
      );
      who.append(one);
    }
    if (place === 1) who.prepend(el("div", "cer-trophy", "🏆"));
    const block = el("div", "cer-block");
    block.append(el("span", undefined, String(place)));
    col.append(who, block);
    return col;
  };
  const stage = el("div", "cer-podium");
  stage.append(
    step(2, p.second ? [p.second] : []),
    step(1, [p.first]),
    step(3, p.third)
  );

  const champ = teamById(p.first);
  const head = el("div", "cer-head");
  head.append(
    el("small", undefined, "Cérémonie de remise des trophées"),
    el(
      "h2",
      undefined,
      cup ? `${champ.name} remporte la coupe !` : `Titre pour ${champ.name} !`
    )
  );
  const detail = el("p", "cer-detail", subtitle(c, p.first));
  head.append(detail);

  // Récompenses individuelles
  const awards = el("div", "cer-awards");
  const award = (
    icon: string,
    title: string,
    main: string,
    sub: string,
    team?: TeamDef,
    onClick?: () => void
  ): void => {
    const a = el(
      onClick ? "button" : "div",
      `cer-award${onClick ? " cer-link" : ""}`
    );
    if (onClick) {
      (a as HTMLButtonElement).type = "button";
      a.onclick = () => {
        close();
        onClick();
      };
    }
    const txt = el("span", "cer-award-text");
    txt.append(
      el("small", undefined, title),
      el("b", undefined, main),
      el("span", undefined, sub)
    );
    a.append(el("span", "cer-award-icon", icon), txt);
    if (team) a.append(crestImg(team, 22));
    if (onClick) a.append(el("span", "cer-play", "▶"));
    awards.append(a);
  };
  const scorer = topScorers(c, 1)[0];
  if (scorer)
    award(
      "👟",
      "Meilleur buteur",
      scorer.name,
      `${scorer.goals} but${scorer.goals > 1 ? "s" : ""}`,
      teamById(scorer.team)
    );
  const goal = bestGoals(c, 1)[0];
  if (goal) {
    const g = goal.goal;
    const tags = goal.tags.map((t) => GOAL_TAG_LABEL[t]).join(" · ");
    award(
      "✨",
      "Plus beau but",
      g.name,
      `${minuteLabel(g.minute, g.extra)}${tags ? ` · ${tags}` : ""}`,
      teamById(g.team),
      () => hooks.watch(goal.fixture, goal.index)
    );
  }
  const match = bestMatches(c, 1)[0];
  if (match) {
    const { fixture: f, result: r } = match;
    const tags = match.tags.map((t) => HIGHLIGHT_LABEL[t]).join(" · ");
    award(
      "🎬",
      "Match de la compétition",
      `${teamById(f.home).short} ${r.score[0]}–${r.score[1]} ${teamById(f.away).short}`,
      tags || "le plus spectaculaire",
      undefined,
      () => hooks.watch(f)
    );
  }
  const st = competitionStats(c);
  if (st.bestAttack)
    award(
      "⚡",
      "Meilleure attaque",
      teamById(st.bestAttack.team).name,
      `${st.bestAttack.scored} buts`,
      teamById(st.bestAttack.team)
    );
  if (st.bestDefense)
    award(
      "🧱",
      "Meilleure défense",
      teamById(st.bestDefense.team).name,
      `${st.bestDefense.conceded} but${st.bestDefense.conceded > 1 ? "s" : ""} encaissé${st.bestDefense.conceded > 1 ? "s" : ""}`,
      teamById(st.bestDefense.team)
    );

  const closeBtn = el("button", "primary cer-close", "Voir le bilan");
  closeBtn.type = "button";
  const canvas = el("canvas", "cer-confetti");
  const panel = el("div", "cer-panel");
  panel.append(head, stage, awards, closeBtn);
  host.replaceChildren(canvas, panel);
  host.hidden = false;
  document.body.classList.add("cer-open");
  // Relance les animations CSS à chaque ouverture
  host.classList.remove("play");
  void host.offsetWidth;
  host.classList.add("play");

  const timers: number[] = [];
  const later = (ms: number, fn: () => void): void => {
    timers.push(window.setTimeout(fn, calm ? 0 : ms));
  };
  later(250, () => hooks.play("whistle"));
  later(2300, () => {
    hooks.play("fanfare");
    hooks.play("goal");
    if (!calm) {
      stopConfetti?.();
      stopConfetti = confetti(canvas, [
        champ.kit.p,
        champ.kit.s,
        champ.kit.t ?? "#facc15",
        "#facc15",
        "#ffffff",
      ]);
    }
  });

  function close(): void {
    timers.forEach(clearTimeout);
    stopConfetti?.();
    stopConfetti = null;
    host.hidden = true;
    host.classList.remove("play");
    document.body.classList.remove("cer-open");
    document.removeEventListener("keydown", onKey);
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);
  closeBtn.onclick = close;
  closeBtn.focus({ preventScroll: true });
}

function subtitle(c: Competition, id: string): string {
  if (c.config.format === "cup") {
    const final = c.rounds[c.rounds.length - 1]!.fixtures[0]!;
    const r = c.results[final.id]!;
    const w = final.home === id ? 0 : 1;
    const other = teamById(w === 0 ? final.away : final.home);
    return `Finale gagnée ${r.score[w]}–${r.score[1 - w]} contre ${other.name}${r.pens ? `, ${r.pens[w]}-${r.pens[1 - w]} aux tirs au but` : ""}`;
  }
  const table = standings(c);
  const row = table[0]!;
  const gap = row.points - (table[1]?.points ?? 0);
  return `${row.points} points · ${row.won} victoires · ${gap > 0 ? `${gap} point${gap > 1 ? "s" : ""} d’avance` : "à la différence de buts"}`;
}

/** Pluie de confettis aux couleurs du champion ; renvoie de quoi l'arrêter. */
function confetti(canvas: HTMLCanvasElement, colors: string[]): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = (): void => {
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
  };
  resize();
  window.addEventListener("resize", resize);
  const W = (): number => canvas.width;
  const H = (): number => canvas.height;
  const bits = Array.from({ length: 220 }, (_, i) => ({
    x: (Math.random() * 0.6 + 0.2) * W(),
    y: H() * 0.45,
    vx: (Math.random() - 0.5) * 16 * dpr,
    vy: -(Math.random() * 14 + 8) * dpr,
    w: (Math.random() * 6 + 5) * dpr,
    h: (Math.random() * 4 + 3) * dpr,
    a: Math.random() * Math.PI,
    va: (Math.random() - 0.5) * 0.3,
    color: colors[i % colors.length]!,
  }));
  let raf = 0;
  const t0 = performance.now();
  const tick = (now: number): void => {
    ctx.clearRect(0, 0, W(), H());
    let alive = 0;
    for (const b of bits) {
      b.vy += 0.32 * dpr;
      b.vx *= 0.99;
      b.vy *= 0.99;
      b.x += b.vx;
      b.y += b.vy;
      b.a += b.va;
      if (b.y > H() + 20) continue;
      alive++;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      ctx.fillStyle = b.color;
      ctx.fillRect(
        -b.w / 2,
        (-b.h / 2) * Math.abs(Math.cos(b.a * 2)),
        b.w,
        b.h * Math.abs(Math.cos(b.a * 2)) + 0.5
      );
      ctx.restore();
    }
    if (alive > 0 && now - t0 < 9000) raf = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, W(), H());
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    ctx.clearRect(0, 0, W(), H());
  };
}
