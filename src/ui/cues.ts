/**
 * Bruitages : ce qu'il faut faire entendre, déduit de l'état du match avant et après un pas de simulation.
 * Le moteur n'en sait rien : on regarde seulement le ballon, les événements et le score.
 */
import { hyp } from "../core/math";
import type { MatchState, RestartKind } from "../sim/types";

/**
 * - kick / shot : frappe de balle (passe, dégagement, déviation) ou tir
 * - whistle : coup de sifflet bref (coup d'envoi, faute, hors-jeu, carton)
 * - half / final : deux coups de sifflet (mi-temps), trois (fin du match)
 * - goal : la foule exulte
 * - fanfare : remise du trophée
 * - tear / flip / shine : ouverture d'un booster, carte retournée, carte rare
 * - charge / chargeLong / boom : tension qui monte (Or, Légende), puis explosion
 */
export type Cue =
  | "kick"
  | "shot"
  | "whistle"
  | "half"
  | "final"
  | "goal"
  | "fanfare"
  | "tear"
  | "flip"
  | "shine"
  | "charge"
  | "chargeLong"
  | "boom";

/** Ce qu'on retient de l'état du match avant un pas. */
export interface Watch {
  vx: number;
  vy: number;
  events: number;
  goals: number;
  shootoutGoals: number;
  restart: RestartKind | null;
}

/** Un ballon libre qui part à au moins cette vitesse… */
const KICK_MIN_SPEED = 150;
/** …après un changement de vitesse au moins aussi grand vient d'être frappé (le frottement seul n'y arrive pas). */
const KICK_MIN_CHANGE = 100;

const shootoutGoals = (S: MatchState): number =>
  S.shootout
    ? S.shootout.kicks[0].filter(Boolean).length +
      S.shootout.kicks[1].filter(Boolean).length
    : 0;

export function watch(S: MatchState): Watch {
  return {
    vx: S.ball.vx,
    vy: S.ball.vy,
    events: S.events.length,
    goals: S.goals.length,
    shootoutGoals: shootoutGoals(S),
    restart: S.restart?.kind ?? null,
  };
}

/** Bruitages à jouer pour ce qui s'est passé depuis `before`. */
export function cuesBetween(before: Watch, S: MatchState): Cue[] {
  const cues: Cue[] = [];
  const b = S.ball;
  const change = hyp(b.vx - before.vx, b.vy - before.vy);
  if (
    !b.owner &&
    hyp(b.vx, b.vy) >= KICK_MIN_SPEED &&
    change >= KICK_MIN_CHANGE
  )
    cues.push(b.kind === "shot" ? "shot" : "kick");

  let whistle: Cue | null = null;
  for (const e of S.events.slice(before.events)) {
    if (e.kind === "whistle")
      whistle = S.over
        ? "final"
        : e.text.startsWith("Mi-temps")
          ? "half"
          : "whistle";
    else if (
      e.kind === "yellow" ||
      e.kind === "red" ||
      e.kind === "offside" ||
      e.kind === "penalty"
    )
      whistle ??= "whistle";
  }
  // Coup franc ou penalty accordé : l'arbitre siffle la faute
  const restart = S.restart?.kind ?? null;
  if (
    restart !== before.restart &&
    (restart === "freekick" || restart === "penalty")
  )
    whistle ??= "whistle";
  if (whistle) cues.push(whistle);

  if (S.goals.length > before.goals || shootoutGoals(S) > before.shootoutGoals)
    cues.push("goal");
  return cues;
}
