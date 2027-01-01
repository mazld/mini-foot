import { describe, expect, it } from "vitest";
import { teamById } from "../data/teams";
import { createMatch, step } from "../sim/match";
import type { MatchState } from "../sim/types";
import { type Cue, cuesBetween, watch } from "./cues";

const newMatch = (seed = 7): MatchState =>
  createMatch({
    teamA: teamById("psg"),
    teamB: teamById("om"),
    playersPerTeam: 5,
    seed,
    duration: 60,
  });

/** Joue le match pas à pas en relevant les bruitages. */
function play(S: MatchState, steps: number): Cue[] {
  const all: Cue[] = [];
  for (let i = 0; i < steps && !S.over; i++) {
    const w = watch(S);
    step(S, 1 / 60);
    all.push(...cuesBetween(w, S));
  }
  return all;
}

describe("bruitages du match", () => {
  it("siffle la mi-temps et la fin, et fait entendre les frappes", () => {
    const S = newMatch();
    const cues = play(S, 1_000_000);
    expect(S.over).toBe(true);
    // Le coup d'envoi est sifflé au lancement du match, avant le premier pas
    expect(cues[0]).toBe("kick");
    expect(cues.filter((c) => c === "half")).toHaveLength(1);
    expect(cues.filter((c) => c === "final")).toHaveLength(1);
    expect(cues.filter((c) => c === "kick").length).toBeGreaterThan(20);
    expect(cues.filter((c) => c === "shot").length).toBeGreaterThan(0);
    // Le dernier coup de sifflet est le sifflet final
    expect(
      cues
        .filter((c) => c === "whistle" || c === "half" || c === "final")
        .at(-1)
    ).toBe("final");
  });

  it("fait réagir la foule à chaque but", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const S = newMatch(seed);
      const cues = play(S, 1_000_000);
      const shootoutGoals = S.shootout
        ? S.shootout.kicks[0].filter(Boolean).length +
          S.shootout.kicks[1].filter(Boolean).length
        : 0;
      expect(cues.filter((c) => c === "goal")).toHaveLength(
        S.goals.length + shootoutGoals
      );
    }
  });

  it("ne change rien au match (le moteur reste déterministe)", () => {
    const a = newMatch(11);
    const b = newMatch(11);
    play(a, 3000);
    for (let i = 0; i < 3000 && !b.over; i++) step(b, 1 / 60);
    expect(a.score).toEqual(b.score);
    expect(a.ball.x).toBe(b.ball.x);
    expect(a.events).toEqual(b.events);
  });
});
