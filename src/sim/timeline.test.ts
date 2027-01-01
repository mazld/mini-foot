import { describe, expect, it } from "vitest";
import { TEAMS } from "../data/teams";
import type { SeededRng } from "../core/random";
import { createMatch, runToEnd, step } from "./match";
import { PHOTO_EVERY, STEP, Timeline } from "./timeline";
import type { MatchState } from "./types";

const make =
  (seed = 7, allowDraw = false) =>
  () =>
    createMatch({
      teamA: TEAMS[2]!,
      teamB: TEAMS[5]!,
      duration: 120,
      playersPerTeam: 5,
      seed,
      allowDraw,
    });

/** Ce qui doit être identique entre deux matchs au même instant. */
const fingerprint = (S: MatchState) => ({
  tick: S.tick,
  time: S.time,
  score: S.score,
  rng: (S.rng as SeededRng).state,
  ball: {
    x: S.ball.x,
    y: S.ball.y,
    vx: S.ball.vx,
    vy: S.ball.vy,
    owner: S.ball.owner?.num ?? null,
  },
  players: S.players.map((p) => [p.x, p.y, p.vx, p.vy, p.fatigue, p.morale]),
  events: S.events.map((e) => e.text),
});

describe("frise du match", () => {
  const T = new Timeline(make());
  T.advance();

  it("joue tout le match en coulisse", () => {
    expect(T.done).toBe(true);
    expect(T.length).toBe(T.known);
    expect(T.marks.at(-1)!.kind).toBe("end");
    expect(T.marks.some((m) => m.kind === "half")).toBe(true);
  });

  it("retrouve exactement le match à n’importe quel instant", () => {
    for (const tick of [
      0,
      1,
      PHOTO_EVERY - 1,
      PHOTO_EVERY,
      PHOTO_EVERY + 137,
      Math.floor(T.length / 2),
      T.length,
    ]) {
      const live = make()();
      while (live.tick < tick && !live.over) step(live, STEP);
      expect(fingerprint(T.at(tick))).toEqual(fingerprint(live));
    }
  });

  it("un match repris en cours finit comme le match d’origine", () => {
    const straight = runToEnd(make()());
    const resumed = runToEnd(T.at(Math.floor(T.length * 0.4)));
    expect(fingerprint(resumed)).toEqual(fingerprint(straight));
  });

  it("chaque copie est indépendante", () => {
    const a = T.at(PHOTO_EVERY + 10);
    for (let i = 0; i < 200; i++) step(a, STEP);
    expect(fingerprint(T.at(PHOTO_EVERY + 10))).not.toEqual(fingerprint(a));
    expect(T.at(PHOTO_EVERY + 10).tick).toBe(PHOTO_EVERY + 10);
  });

  it("place les buts un peu avant l’action, dans l’ordre", () => {
    const final = runToEnd(make()());
    const goals = T.marks.filter((m) => m.kind === "goal");
    expect(goals).toHaveLength(final.goals.length);
    for (const g of goals) {
      expect(g.at).toBeLessThan(g.tick);
      expect(T.at(g.tick).goals.length).toBeGreaterThan(
        T.at(g.tick - 1).goals.length
      );
    }
    const ticks = T.marks.map((m) => m.tick);
    expect(ticks).toEqual([...ticks].sort((a, b) => a - b));
  });

  it("avance par morceaux : la longueur est estimée tant que le match n’est pas fini", () => {
    const P = new Timeline(make());
    expect(P.advance(100)).toBe(false);
    expect(P.known).toBe(100);
    expect(P.length).toBeGreaterThan(P.known);
    expect(P.at(10_000).tick).toBe(100); // on ne peut pas aller plus loin que ce qui est connu
  });

  it("repère la séance de tirs au but et chaque tir", () => {
    // On cherche un match nul (graines fixes : le résultat est toujours le même)
    for (let seed = 1; seed < 60; seed++) {
      const P = new Timeline(make(seed));
      P.advance();
      if (!P.marks.some((m) => m.kind === "shootout")) continue;
      const kicks = P.marks.filter((m) => m.kind === "kick");
      expect(kicks.length).toBeGreaterThanOrEqual(6);
      const shootout = P.at(P.length).shootout!;
      expect(kicks.map((k) => !k.miss)).toEqual(
        kicks.map((k, i) => shootout.kicks[k.team!][Math.floor(i / 2)])
      );
      expect(kicks[0]!.tick).toBeGreaterThan(
        P.marks.find((m) => m.kind === "shootout")!.tick
      );
      return;
    }
    throw new Error("aucun match nul trouvé");
  });
});
