import { describe, expect, it } from "vitest";
import {
  atan2,
  clamp,
  colorDist,
  cos,
  exp,
  hexToRgb,
  hyp,
  ln,
  segDist,
  sin,
} from "./math";

describe("clamp", () => {
  it("borne une valeur", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
  });
});

describe("segDist", () => {
  it("mesure la distance perpendiculaire au segment", () => {
    expect(segDist(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
  });
  it("mesure la distance à l’extrémité la plus proche hors du segment", () => {
    expect(segDist(13, 4, 0, 0, 10, 0)).toBeCloseTo(5);
    expect(segDist(-3, 0, 0, 0, 10, 0)).toBeCloseTo(3);
  });
  it("gère un segment réduit à un point", () => {
    expect(segDist(3, 4, 0, 0, 0, 0)).toBeCloseTo(5);
  });
});

describe("couleurs", () => {
  it("convertit un hexadécimal en RGB", () => {
    expect(hexToRgb("#ff8000")).toEqual([255, 128, 0]);
    expect(hexToRgb("00ff00")).toEqual([0, 255, 0]);
  });
  it("refuse une couleur invalide", () => {
    expect(() => hexToRgb("#fff")).toThrow();
    expect(() => hexToRgb("rouge")).toThrow();
  });
  it("mesure la distance entre deux couleurs", () => {
    expect(colorDist("#000000", "#000000")).toBe(0);
    expect(colorDist("#000000", "#ffffff")).toBeCloseTo(Math.sqrt(3) * 255);
  });
});

describe("fonctions au résultat fixe, le même dans tous les navigateurs", () => {
  const close = (a: number, b: number): void =>
    expect(Math.abs(a - b)).toBeLessThanOrEqual(
      1e-14 * Math.max(1, Math.abs(b))
    );

  it("sin, cos : proches de celles du navigateur, même loin de zéro", () => {
    for (let x = -400; x <= 400; x += 0.0917) {
      close(sin(x), Math.sin(x));
      close(cos(x), Math.cos(x));
    }
    expect(sin(0)).toBe(0);
    expect(cos(0)).toBe(1);
  });

  it("atan2 : tous les quadrants et les axes", () => {
    for (let a = -Math.PI; a <= Math.PI; a += 0.00731)
      for (const r of [1e-3, 1, 950])
        close(
          atan2(Math.sin(a) * r, Math.cos(a) * r),
          Math.atan2(Math.sin(a) * r, Math.cos(a) * r)
        );
    for (const [y, x] of [
      [0, 0],
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
      [-0, -1],
      [-0, 1],
    ] as const)
      expect(atan2(y, x)).toBe(Math.atan2(y, x));
  });

  it("exp et ln", () => {
    for (let x = -30; x <= 30; x += 0.0173)
      expect(Math.abs(exp(x) / Math.exp(x) - 1)).toBeLessThan(1e-14);
    for (let x = 0.001; x < 50; x += 0.0131) close(ln(x), Math.log(x));
    expect(exp(0)).toBe(1);
    expect(ln(1)).toBe(0);
  });

  it("hyp : distance en deux ou trois dimensions", () => {
    expect(hyp(3, 4)).toBe(5);
    expect(hyp(2, 3, 6)).toBe(7);
  });
});
