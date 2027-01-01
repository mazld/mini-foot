import { describe, expect, it } from "vitest";
import { teamById } from "../data/teams";
import { GoalWatcher } from "./goalstyle";
import { createMatch, step } from "./match";

describe("style des buts", () => {
  it("décrit chaque but, sans changer le match", () => {
    const opts = {
      teamA: teamById("psg"),
      teamB: teamById("om"),
      playersPerTeam: 5,
      seed: 5,
      duration: 60,
    };
    const S = createMatch(opts);
    const ref = createMatch(opts);
    const w = new GoalWatcher();
    for (let i = 0; i < 1_000_000 && !S.over; i++) {
      w.watch(S);
      step(S, 1 / 60);
      w.seen(S);
    }
    for (let i = 0; i < 1_000_000 && !ref.over; i++) step(ref, 1 / 60);
    expect(S.goals.length).toBeGreaterThan(0);
    expect(w.styles).toHaveLength(S.goals.length);
    expect(S.events).toEqual(ref.events);
    for (const s of w.styles) {
      expect(s.dist).toBeGreaterThanOrEqual(0);
      expect(s.dist).toBeLessThan(110);
      expect(s.move).toBeGreaterThanOrEqual(0);
    }
    // Les passes relevées suivent le compteur du moteur (à quelques passes manquées près)
    const seen = w.passCount[0] + w.passCount[1];
    const engine = S.passes[0] + S.passes[1];
    expect(seen).toBeGreaterThanOrEqual(engine * 0.9);
    expect(seen).toBeLessThanOrEqual(engine * 1.3);
  });
});
