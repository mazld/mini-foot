import { describe, expect, it } from "vitest";
import { TEAMS, teamById } from "../data/teams";
import {
  accelRate,
  bmiOf,
  legs,
  makeAttributes,
  nerve,
  powerOf,
  shakiness,
  tire,
} from "./attributes";
import { createMatch, runToEnd } from "./match";
import type { Attributes, MatchState, Player } from "./types";

const ST = teamById("psg").st;

describe("caractéristiques des joueurs", () => {
  it("sont toujours les mêmes pour un même joueur", () => {
    expect(makeAttributes("Kylian Mbappé", "A", ST)).toEqual(
      makeAttributes("Kylian Mbappé", "A", ST)
    );
    expect(makeAttributes("Kylian Mbappé", "A", ST)).not.toEqual(
      makeAttributes("Ousmane Dembélé", "A", ST)
    );
  });

  it("restent plausibles, et les gardiens sont plus grands que les milieux", () => {
    const avg = (role: "GK" | "M", k: keyof Attributes) => {
      let s = 0;
      for (let i = 0; i < 300; i++)
        s += makeAttributes(`Joueur ${i}`, role, ST)[k];
      return s / 300;
    };
    expect(avg("GK", "height")).toBeGreaterThan(avg("M", "height") + 7);
    for (let i = 0; i < 300; i++) {
      const a = makeAttributes(`Joueur ${i}`, "D", ST);
      expect(a.height).toBeGreaterThanOrEqual(163);
      expect(a.height).toBeLessThanOrEqual(203);
      expect(bmiOf(a)).toBeGreaterThan(19);
      expect(bmiOf(a)).toBeLessThan(28.5);
      for (const k of [
        "acc",
        "endurance",
        "composure",
        "aggression",
        "discipline",
        "risk",
      ] as const) {
        expect(a[k]).toBeGreaterThanOrEqual(1);
        expect(a[k]).toBeLessThanOrEqual(10);
      }
    }
  });

  it("un costaud gagne en puissance mais perd en vivacité", () => {
    const light = {
      attr: { ...makeAttributes("A", "M", ST), weight: 64, acc: 6 },
      fatigue: 0,
    } as Player;
    const heavy = { attr: { ...light.attr, weight: 94 }, fatigue: 0 } as Player;
    expect(powerOf(heavy.attr)).toBeGreaterThan(powerOf(light.attr));
    expect(accelRate(heavy)).toBeLessThan(accelRate(light));
  });

  it("la fatigue ralentit et le moral aide à garder son sang-froid", () => {
    const p = {
      attr: makeAttributes("B", "M", ST),
      fatigue: 0,
      morale: 0,
    } as Player;
    const tired = { ...p, fatigue: 1 };
    expect(legs(tired)).toBeLessThan(legs(p));
    expect(accelRate(tired)).toBeLessThan(accelRate(p));
    expect(nerve({ ...p, morale: 1 })).toBeGreaterThan(
      nerve({ ...p, morale: -1 })
    );
  });
});

describe("pendant le match", () => {
  const match = (): MatchState =>
    createMatch({
      teamA: TEAMS[0]!,
      teamB: TEAMS[1]!,
      playersPerTeam: 5,
      home: 0,
      seed: 7,
      allowDraw: true,
      duration: 30,
    });

  it("les joueurs se fatiguent, et les plus endurants moins vite", () => {
    const S = match();
    const a = S.players[1]!;
    const b = { ...a, attr: { ...a.attr, endurance: 10 }, fatigue: 0 };
    const c = { ...a, attr: { ...a.attr, endurance: 1 }, fatigue: 0 };
    for (const p of [b, c]) {
      p.vx = 220;
      p.vy = 0;
      for (let i = 0; i < 300; i++) tire(S, p, 1 / 60);
    }
    expect(b.fatigue).toBeGreaterThan(0);
    expect(c.fatigue).toBeGreaterThan(b.fatigue);
    runToEnd(S);
    expect(S.players.some((p) => p.fatigue > 0.1)).toBe(true);
  });

  it("un joueur sans sang-froid tremble plus quand on le presse", () => {
    const S = match();
    const p = S.players.find((q) => q.team === 0 && q.role !== "GK")!;
    const o = S.players.find((q) => q.team === 1)!;
    o.x = p.x + S.pr * 2;
    o.y = p.y;
    const cool = shakiness(S, { ...p, attr: { ...p.attr, composure: 10 } });
    const nervous = shakiness(S, { ...p, attr: { ...p.attr, composure: 1 } });
    expect(nervous).toBeGreaterThan(cool);
    expect(cool).toBeGreaterThanOrEqual(1);
  });
});
