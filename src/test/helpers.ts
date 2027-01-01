import { TEAMS } from "../data/teams";
import { createMatch } from "../sim/match";
import type { MatchState, Phase, Player, Side } from "../sim/types";

/** Match déterministe prêt à être manipulé dans un test. */
export function testMatch(
  playersPerTeam = 5,
  seed = 42,
  a = 0,
  b = 1
): MatchState {
  return createMatch({
    teamA: TEAMS[a]!,
    teamB: TEAMS[b]!,
    duration: 180,
    playersPerTeam,
    seed,
  });
}

/** Ballon libre et immobile à la position donnée. */
export function freeBall(
  S: MatchState,
  x: number,
  y: number,
  vx = 0,
  vy = 0
): void {
  Object.assign(S.ball, {
    x,
    y,
    vx,
    vy,
    z: 0,
    vz: 0,
    owner: null,
    kind: null,
    target: null,
  });
}

/** Place un joueur à l'arrêt, prêt à toucher le ballon. */
export function place(p: Player, x: number, y: number): Player {
  Object.assign(p, { x, y, vx: 0, vy: 0, cool: 0, tcd: 0 });
  return p;
}

export const teamOf = (S: MatchState, t: Side): Player[] =>
  S.players.filter((p) => p.team === t);
export const keeperOf = (S: MatchState, t: Side): Player =>
  teamOf(S, t).find((p) => p.role === "GK")!;
export const outfieldOf = (S: MatchState, t: Side): Player[] =>
  teamOf(S, t).filter((p) => p.role !== "GK");

/** Écarte tous les joueurs dans un coin pour isoler une situation. */
export function parkEveryone(S: MatchState): void {
  S.players.forEach((p, i) =>
    place(p, 60 + (i % 10) * 6, 60 + Math.floor(i / 10) * 6)
  );
}

/** Met l'équipe t en possession, dans la phase de jeu donnée. */
export function inPhase(S: MatchState, t: Side, phase: Phase): void {
  Object.assign(S.plan, { team: t, phase, t: 0 });
}
