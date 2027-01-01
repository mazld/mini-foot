import { describe, expect, it } from "vitest";
import {
  F,
  GB,
  GT,
  dirOf,
  fracOf,
  goalX,
  inGoalMouth,
  other,
  ownGoalX,
  toWorld,
} from "./field";

describe("terrain", () => {
  it("chaque équipe attaque le but adverse", () => {
    expect(goalX(0)).toBe(F.r);
    expect(goalX(1)).toBe(F.l);
    expect(ownGoalX(0)).toBe(F.l);
    expect(ownGoalX(1)).toBe(F.r);
    expect(dirOf(0)).toBe(1);
    expect(dirOf(1)).toBe(-1);
    expect(other(0)).toBe(1);
    expect(other(1)).toBe(0);
  });

  it("toWorld et fracOf sont inverses l’un de l’autre", () => {
    for (const t of [0, 1] as const) {
      for (const fx of [0, 0.25, 0.5, 0.9, 1]) {
        expect(fracOf(t, toWorld(t, fx, 0.5).x)).toBeCloseTo(fx);
      }
    }
  });

  it("les positions des deux équipes sont symétriques", () => {
    const a = toWorld(0, 0.2, 0.3);
    const b = toWorld(1, 0.2, 0.3);
    expect(a.x + b.x).toBeCloseTo(F.l + F.r);
    expect(a.y).toBe(b.y);
  });

  it("reconnaît la largeur du but", () => {
    expect(inGoalMouth(F.cy)).toBe(true);
    expect(inGoalMouth(GT - 1)).toBe(false);
    expect(inGoalMouth(GB + 1)).toBe(false);
  });
});
