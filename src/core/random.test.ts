import { describe, expect, it } from "vitest";
import { mulberry32, pick, range, shuffle } from "./random";

describe("mulberry32", () => {
  it("produit la même suite pour la même graine", () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });
  it("produit des suites différentes pour des graines différentes", () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
  it("reprend exactement là où il en était à partir de son état", () => {
    const a = mulberry32(42);
    for (let i = 0; i < 10; i++) a();
    const b = mulberry32(0);
    b.state = a.state;
    for (let i = 0; i < 20; i++) expect(b()).toBe(a());
  });
  it("reste dans [0, 1)", () => {
    const r = mulberry32(7);
    for (let i = 0; i < 10_000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("outils aléatoires", () => {
  it("range reste dans l’intervalle demandé", () => {
    const r = mulberry32(9);
    for (let i = 0; i < 1000; i++) {
      const v = range(r, -2, 3);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThan(3);
    }
  });
  it("shuffle renvoie une permutation sans modifier l’original", () => {
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffle(mulberry32(5), src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...out].sort((a, b) => a - b)).toEqual(src);
  });
  it("pick choisit un élément de la liste et refuse une liste vide", () => {
    const r = mulberry32(3);
    for (let i = 0; i < 50; i++)
      expect(["a", "b", "c"]).toContain(pick(r, ["a", "b", "c"]));
    expect(() => pick(r, [])).toThrow();
  });
});
