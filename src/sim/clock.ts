import type { EventKind, MatchState, Pending, Side } from "./types";

/** Durée affichée d'un match : 2 × 45 minutes. */
export const GAME_MINUTES = 90;
export const HALF_MINUTES = GAME_MINUTES / 2;

/** Secondes de jeu affichées pour une seconde réelle. */
const scale = (S: MatchState): number => (GAME_MINUTES * 60) / S.dur;

/** Temps réglementaire affiché, en secondes (0 à 5400) : s'arrête à 45:00 et 90:00 pendant le temps additionnel. */
export const gameSeconds = (S: MatchState): number => S.time * scale(S);
/** Secondes déjà jouées dans le temps additionnel de la mi-temps en cours. */
export const extraSeconds = (S: MatchState): number => S.extra * scale(S);
/** Temps de jeu total écoulé, temps additionnel compris. */
export const playedSeconds = (S: MatchState): number =>
  gameSeconds(S) + extraSeconds(S);
/** Durée réelle d'une minute de jeu. */
export const realMinute = (S: MatchState): number => S.dur / GAME_MINUTES;

/** Minute de jeu en cours (1 à 90) ; pendant le temps additionnel, reste à 45 ou 90. */
export const minute = (S: MatchState): number => {
  if (S.added !== null) return S.half === 1 ? HALF_MINUTES : GAME_MINUTES;
  return Math.min(
    S.half === 1 ? HALF_MINUTES : GAME_MINUTES,
    Math.floor(gameSeconds(S) / 60) + 1
  );
};

/** Minute du temps additionnel (« 45+2' » → 2), 0 hors du temps additionnel. */
export const extraMinute = (S: MatchState): number =>
  S.added !== null && S.extra > 0 ? Math.floor(extraSeconds(S) / 60) + 1 : 0;

/** Minute affichée, ex. « 23' » ou « 45+2' ». */
export const minuteLabel = (m: number, extra: number): string =>
  extra > 0 ? `${m}+${extra}'` : `${m}'`;

/** Ajoute une ligne au résumé du match. */
export function log(
  S: MatchState,
  text: string,
  team: Side | null,
  kind: EventKind = "info"
): void {
  S.events.push({ minute: minute(S), extra: extraMinute(S), text, team, kind });
}

/** Arrête le jeu quelques secondes avec un bandeau, puis exécute l'action prévue. */
export function pauseFor(
  S: MatchState,
  banner: string,
  seconds: number,
  then: Pending
): void {
  S.banner = banner;
  S.freeze = seconds;
  S.pending = then;
}
