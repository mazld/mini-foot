import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/random";
import { FIRST_NAMES, INITIALS, makeNames } from "./names";
import { STAT_LABELS, TEAMS, awayKit } from "./teams";

describe("équipes de base", () => {
  it("ont des notes entre 1 et 10 pour chaque statistique", () => {
    for (const t of TEAMS) {
      for (const [k] of STAT_LABELS) {
        expect(t.st[k]).toBeGreaterThanOrEqual(1);
        expect(t.st[k]).toBeLessThanOrEqual(10);
      }
    }
  });
  it("ont des noms uniques", () => {
    expect(new Set(TEAMS.map((t) => t.name)).size).toBe(TEAMS.length);
  });
});

describe("awayKit", () => {
  it("fait porter le maillot extérieur quand les couleurs se ressemblent", () => {
    const t = TEAMS[0]!;
    expect(awayKit(t, t)).toBe(t.alt);
  });
  it("garde le maillot domicile quand les couleurs sont différentes", () => {
    const jaune = TEAMS[0]!;
    const bleu = TEAMS[2]!;
    expect(awayKit(jaune, bleu)).toBe(bleu.kit);
  });
});

describe("makeNames", () => {
  it("utilise des prénoms seuls quand il y en a assez", () => {
    const names = makeNames(10, mulberry32(1));
    expect(names).toHaveLength(10);
    expect(new Set(names).size).toBe(10);
    for (const n of names) expect(FIRST_NAMES).toContain(n);
  });
  it("génère 60 noms uniques avec des initiales", () => {
    const names = makeNames(60, mulberry32(1));
    expect(new Set(names).size).toBe(60);
    for (const n of names) expect(n).toMatch(/^.+ [A-Z]\.$/);
  });
  it("est déterministe pour une même graine", () => {
    expect(makeNames(12, mulberry32(8))).toEqual(makeNames(12, mulberry32(8)));
  });
  it("refuse de générer plus de noms que possible", () => {
    expect(() =>
      makeNames(FIRST_NAMES.length * INITIALS.length + 1, mulberry32(1))
    ).toThrow(RangeError);
  });
});
