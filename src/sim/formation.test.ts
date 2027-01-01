import { describe, expect, it } from "vitest";
import {
  FORMATIONS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  distribute,
  formationSlots,
  linesFor,
  makeFormation,
  playerRadius,
} from "./formation";

describe("makeFormation", () => {
  for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
    it(`place ${n} joueurs dont un seul gardien, en premier`, () => {
      const f = makeFormation(n);
      expect(f).toHaveLength(n);
      expect(f[0]!.role).toBe("GK");
      expect(f.filter((s) => s.role === "GK")).toHaveLength(1);
      for (const s of f) {
        expect(s.fx).toBeGreaterThan(0);
        expect(s.fx).toBeLessThan(0.5); // tout le monde démarre dans son camp
        expect(s.fy).toBeGreaterThan(0);
        expect(s.fy).toBeLessThan(1);
      }
    });
  }

  it("garde la formation 1-2-2 d’origine à 5 joueurs", () => {
    expect(makeFormation(5).map((s) => s.role)).toEqual([
      "GK",
      "D",
      "D",
      "A",
      "A",
    ]);
  });

  it("à 11 joueurs : 3 défenseurs, 4 milieux, 3 attaquants", () => {
    const roles = makeFormation(11).map((s) => s.role);
    expect(roles.filter((r) => r === "D")).toHaveLength(3);
    expect(roles.filter((r) => r === "M")).toHaveLength(4);
    expect(roles.filter((r) => r === "A")).toHaveLength(3);
  });

  it("à 2 joueurs : un gardien et un milieu", () => {
    expect(makeFormation(2).map((s) => s.role)).toEqual(["GK", "M"]);
  });

  it.each([0, 1, 31, 2.5, NaN])("refuse %s joueurs", (n) => {
    expect(() => makeFormation(n)).toThrow(RangeError);
  });
});

describe("répartition en lignes", () => {
  it("ajoute des lignes quand il y a plus de joueurs", () => {
    expect([1, 2, 6, 7, 12, 13, 20, 21, 29].map(linesFor)).toEqual([
      1, 2, 2, 3, 3, 4, 4, 5, 5,
    ]);
  });
  it("distribue tous les joueurs, à un près par ligne", () => {
    for (let out = 1; out <= 29; out++) {
      const per = distribute(out, linesFor(out));
      expect(per.reduce((a, b) => a + b, 0)).toBe(out);
      expect(Math.max(...per) - Math.min(...per)).toBeLessThanOrEqual(1);
    }
  });
});

describe("playerRadius", () => {
  it("rétrécit quand le terrain se remplit, sans passer sous 6", () => {
    expect(playerRadius(5)).toBe(11);
    expect(playerRadius(11)).toBeLessThan(11);
    expect(playerRadius(30)).toBe(6);
    for (let n = 2; n < 30; n++)
      expect(playerRadius(n + 1)).toBeLessThanOrEqual(playerRadius(n));
  });
});

describe("formations à 11", () => {
  it("chaque formation : un gardien, 10 joueurs de champ, des postes distincts, de la défense vers l’attaque", () => {
    expect(FORMATIONS).toContain("4-4-2");
    for (const f of FORMATIONS) {
      const slots = formationSlots(f);
      expect(slots).toHaveLength(11);
      expect(slots.filter((s) => s.role === "GK")).toHaveLength(1);
      expect(slots[0]!.role).toBe("GK");
      expect(
        new Set(slots.map((s) => `${s.fx.toFixed(3)}|${s.fy.toFixed(3)}`)).size
      ).toBe(11);
      for (const s of slots) {
        expect(s.fx).toBeLessThan(0.5);
        expect(s.fy).toBeGreaterThan(0);
        expect(s.fy).toBeLessThan(1);
      }
    }
    const roles = formationSlots("4-2-3-1").map((s) => s.post ?? s.role);
    expect(
      ["D", "M", "A"].map((r) => roles.filter((x) => x === r).length)
    ).toEqual([4, 5, 1]);
  });

  it("formation inconnue : erreur", () => {
    expect(() => formationSlots("9-0-1")).toThrow(RangeError);
  });
});
