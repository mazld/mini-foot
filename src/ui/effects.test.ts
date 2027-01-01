import { describe, expect, it } from "vitest";
import { RARITIES } from "../sim/cards";
import { CARD_FX, type Fx, PACK_FX } from "./effects";

const levels: [string, Record<(typeof RARITIES)[number], Fx>][] = [
  ["paquet", PACK_FX],
  ["carte", CARD_FX],
];

describe("effets d’ouverture", () => {
  it.each(levels)(
    "%s : plus c’est rare, plus c’est spectaculaire",
    (_, table) => {
      for (let i = 1; i < RARITIES.length; i++) {
        const a = table[RARITIES[i - 1]!];
        const b = table[RARITIES[i]!];
        expect(b.sparks).toBeGreaterThan(a.sparks);
        for (const k of [
          "charge",
          "shake",
          "flash",
          "rings",
          "dim",
          "confetti",
        ] as const)
          expect(b[k], k).toBeGreaterThanOrEqual(a[k]);
      }
      // La Légende dépasse l'Or sur tous les plans
      for (const k of [
        "charge",
        "shake",
        "flash",
        "rings",
        "dim",
        "confetti",
      ] as const)
        expect(table.legend[k], k).toBeGreaterThan(table.gold[k]);
    }
  );

  it.each(levels)(
    "%s : reste supportable (pas d’attente interminable, un éclair jamais tout blanc)",
    (_, table) => {
      for (const r of RARITIES) {
        expect(table[r].charge).toBeLessThanOrEqual(2500);
        expect(table[r].flash).toBeLessThanOrEqual(0.8);
      }
    }
  );
});
