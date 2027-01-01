import { describe, expect, it } from "vitest";
import { TEAMS } from "../data/teams";
import { emblemBox, fitFont, monogramColor } from "./badge";
import { CREST_SIDES, CREST_TOPS } from "../sim/types";
import { luminance } from "./kit";

describe("blason", () => {
  // Largeur approchée d'un texte en gras : ~0.68 × la taille par caractère
  const widthOf = (text: string) => (size: number) => size * 0.68 * text.length;

  it("le sigle de chaque club tient dans la largeur du chef de l’écusson", () => {
    const w = 46;
    const maxW = w * 0.68;
    for (const t of TEAMS) {
      const size = fitFont(widthOf(t.short), maxW, 16);
      expect(widthOf(t.short)(size)).toBeLessThanOrEqual(maxW + 1e-9);
      expect(size).toBeLessThanOrEqual(16);
    }
  });

  it("l’emblème laisse la place aux ornements, sans sortir du cadre", () => {
    expect(emblemBox({ side: "none", top: "none" }, 100, 112)).toEqual({
      x: 0,
      y: 0,
      w: 100,
      h: 112,
    });
    for (const side of CREST_SIDES)
      for (const top of CREST_TOPS) {
        const b = emblemBox({ side, top }, 100, 112);
        expect(b.y + b.h).toBeLessThanOrEqual(112 + 1e-9);
        expect(b.x * 2 + b.w).toBeCloseTo(100);
        if (top !== "none") expect(b.y).toBeGreaterThan(112 * 0.17);
        if (side !== "none") expect(b.x).toBeGreaterThan(14);
      }
  });

  it("un sigle court garde la taille maximale, un long est réduit", () => {
    expect(fitFont(widthOf("OM"), 30, 16)).toBe(16);
    expect(fitFont(widthOf("SCP07"), 30, 16)).toBeLessThan(16);
  });

  it("le sigle se lit sur la couleur du blason", () => {
    for (const t of TEAMS) {
      const k = t.crestKit ?? t.kit;
      expect(
        Math.abs(luminance(monogramColor(k)) - luminance(k.p)),
        t.id
      ).toBeGreaterThan(0.4);
    }
  });
});
