import { describe, expect, it } from "vitest";
import { BR } from "../sim/field";
import { ballRadius, ballShadow, withAlpha } from "./draw";

describe("ballon dessiné en hauteur", () => {
  it("au sol : taille normale, ombre collée", () => {
    expect(ballRadius(0)).toBe(BR);
    const s = ballShadow(0);
    expect(s.r).toBe(BR);
    expect(Math.hypot(s.dx, s.dy)).toBeLessThan(5);
  });

  it("en l’air : le ballon grossit, son ombre grossit, s’écarte et pâlit", () => {
    const low = ballShadow(5);
    const high = ballShadow(40);
    expect(ballRadius(40)).toBeGreaterThan(ballRadius(5));
    expect(high.r).toBeGreaterThan(low.r);
    expect(Math.hypot(high.dx, high.dy)).toBeGreaterThan(
      Math.hypot(low.dx, low.dy) + 20
    );
    expect(high.alpha).toBeLessThan(low.alpha);
    expect(high.alpha).toBeGreaterThan(0);
  });
});

describe("couleurs du champ de vision", () => {
  it("ajoute une transparence aux couleurs des maillots", () => {
    expect(withAlpha("#ff8000", 0.3)).toBe("rgba(255,128,0,0.3)");
    expect(withAlpha("#fff", 0)).toBe("rgba(255,255,255,0)");
  });
});
