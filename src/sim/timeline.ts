/**
 * Frise du match : le moteur est déterministe, on peut donc jouer tout le match en coulisse,
 * en relever les moments forts, et revenir à n'importe quel instant.
 *
 * Pour aller vite, on photographie l'état du match à intervalles réguliers : se placer à un
 * instant, c'est repartir de la photo la plus proche et rejouer les quelques pas qui manquent.
 */
import { mulberry32, type SeededRng } from "../core/random";
import { minuteLabel } from "./clock";
import { step } from "./match";
import type { MatchState, Side } from "./types";

/** Pas de simulation (secondes réelles), le même que celui du match affiché. */
export const STEP = 1 / 60;
/** Une photo toutes les 10 secondes de jeu à ×1. */
export const PHOTO_EVERY = 600;
/** On arrive un peu avant un but, pour voir l'action. */
const GOAL_LEAD = 4 / STEP;
/** … un peu avant un carton, pour voir la faute. */
const CARD_LEAD = 2 / STEP;
/** … et juste avant un tir au but ou un penalty. */
const KICK_LEAD = 1.5 / STEP;

export type MarkKind =
  | "goal"
  | "yellow"
  | "red"
  | "penalty"
  | "half"
  | "shootout"
  | "kick"
  | "end";

/** Moment fort, placé sur la frise. */
export interface Mark {
  kind: MarkKind;
  /** Pas où il a eu lieu. */
  tick: number;
  /** Pas où se placer pour le voir (un peu avant). */
  at: number;
  label: string;
  team: Side | null;
  /** Tir au but ou penalty manqué. */
  miss?: boolean;
}

/** État du match à un instant, sans son générateur (une fonction ne se copie pas) : on garde son état à part. */
interface Photo {
  state: Omit<MatchState, "rng">;
  rng: number;
}

function photograph(S: MatchState): Photo {
  const { rng, ...state } = S;
  const seeded = rng as SeededRng;
  if (typeof seeded.state !== "number")
    throw new Error("Frise : le match doit avoir une graine");
  return { state: structuredClone(state), rng: seeded.state };
}

function develop(p: Photo): MatchState {
  const rng = mulberry32(0);
  rng.state = p.rng;
  return { ...structuredClone(p.state), rng };
}

export class Timeline {
  /** Le match joué en coulisse. */
  private readonly sim: MatchState;
  private readonly photos: Photo[] = [];
  private seen = 0;
  private goals = 0;
  readonly marks: Mark[] = [];

  /** `create` doit redonner exactement le match affiché (même graine). */
  constructor(create: () => MatchState) {
    this.sim = create();
    this.photos.push(photograph(this.sim));
  }

  /** Tout le match a été joué en coulisse. */
  get done(): boolean {
    return this.sim.over;
  }

  /** Nombre de pas déjà connus. */
  get known(): number {
    return this.sim.tick;
  }

  /** Longueur de la frise : exacte une fois le match joué, estimée avant. */
  get length(): number {
    if (this.sim.over) return this.sim.tick;
    // Temps réglementaire, plus un peu de temps additionnel
    return Math.max(
      this.sim.tick + 1,
      Math.round((this.sim.dur * 1.06) / STEP)
    );
  }

  /** Joue au plus `maxSteps` pas en coulisse ; renvoie vrai quand le match est fini. */
  advance(maxSteps = Infinity): boolean {
    const S = this.sim;
    for (let i = 0; i < maxSteps && !S.over; i++) {
      const half = S.half;
      const shootout = S.shootout !== null;
      step(S, STEP);
      if (half === 1 && S.half === 2)
        this.mark("half", S.tick, S.tick, "Mi-temps", null);
      if (!shootout && S.shootout)
        this.mark(
          "shootout",
          S.tick,
          S.tick,
          "Fin du temps réglementaire : tirs au but",
          null
        );
      this.collect();
      if (S.tick % PHOTO_EVERY === 0) this.photos.push(photograph(S));
      if (S.over) this.mark("end", S.tick, S.tick, "Fin du match", null);
    }
    return S.over;
  }

  private mark(
    kind: MarkKind,
    tick: number,
    at: number,
    label: string,
    team: Side | null
  ): void {
    this.marks.push({
      kind,
      tick,
      at: Math.max(0, Math.round(at)),
      label,
      team,
    });
  }

  /** Relève les événements marquants apparus au dernier pas. */
  private collect(): void {
    const S = this.sim;
    for (; this.seen < S.events.length; this.seen++) {
      const e = S.events[this.seen]!;
      const when = `${minuteLabel(e.minute, e.extra)} `;
      switch (e.kind) {
        case "goal":
          // (le « meilleur buteur » annoncé au coup de sifflet final est aussi un événement « but »)
          if (S.goals.length <= this.goals) break;
          this.goals++;
          this.mark("goal", S.tick, S.tick - GOAL_LEAD, when + e.text, e.team);
          break;
        case "yellow":
        case "red":
          this.mark(e.kind, S.tick, S.tick - CARD_LEAD, when + e.text, e.team);
          break;
        case "penalty":
          this.mark("penalty", S.tick, S.tick, when + e.text, e.team);
          break;
        case "shootout": {
          this.mark("kick", S.tick, S.tick - KICK_LEAD, e.text, e.team);
          const kicks = e.team === null ? undefined : S.shootout?.kicks[e.team];
          this.marks.at(-1)!.miss = kicks?.at(-1) === false;
          break;
        }
      }
    }
  }

  /** Le match tel qu'il était au pas `tick` (borné à ce qui est déjà connu). Une copie neuve à chaque appel. */
  at(tick: number): MatchState {
    const target = Math.max(0, Math.min(Math.round(tick), this.sim.tick));
    let i = this.photos.length - 1;
    while (i > 0 && this.photos[i]!.state.tick > target) i--;
    const S = develop(this.photos[i]!);
    while (S.tick < target && !S.over) step(S, STEP);
    return S;
  }
}
