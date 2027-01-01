import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/random";
import { testMatch } from "../test/helpers";
import {
  SKIN_TONES,
  TRAIT_LABEL,
  TRAIT_MODS,
  pickTrait,
  randomSkin,
} from "./people";

describe("couleurs de peau", () => {
  it("sont tirées dans la palette", () => {
    const rng = mulberry32(4);
    for (let i = 0; i < 100; i++) expect(SKIN_TONES).toContain(randomSkin(rng));
  });

  it("varient d’un joueur à l’autre dans un match", () => {
    const S = testMatch(11);
    const tones = new Set(S.players.map((p) => p.skin));
    expect(tones.size).toBeGreaterThan(4);
    for (const p of S.players) expect(SKIN_TONES).toContain(p.skin);
  });
});

describe("profils de joueurs", () => {
  it("le gardien est toujours « gardien »", () => {
    const rng = mulberry32(1);
    for (let i = 0; i < 20; i++)
      expect(pickTrait(rng, "GK", 0.5)).toBe("gardien");
  });

  it("les profils correspondent au poste", () => {
    const rng = mulberry32(2);
    const allowed = {
      D: ["defenseur", "recuperateur", "polyvalent"],
      M: ["meneur", "recuperateur", "dribbleur", "ailier", "polyvalent"],
      A: ["buteur", "dribbleur", "ailier", "polyvalent"],
    } as const;
    for (const role of ["D", "M", "A"] as const) {
      for (let i = 0; i < 200; i++)
        expect(allowed[role]).toContain(pickTrait(rng, role, rng()));
    }
  });

  it("pas d’ailier dans l’axe", () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 200; i++)
      expect(pickTrait(rng, "A", 0.5)).not.toBe("ailier");
  });

  it("chaque profil a un libellé et des effets", () => {
    for (const t of Object.keys(TRAIT_LABEL) as (keyof typeof TRAIT_LABEL)[]) {
      expect(TRAIT_LABEL[t].length).toBeGreaterThan(0);
      expect(TRAIT_MODS[t]).toBeDefined();
    }
    expect(TRAIT_MODS.buteur.shootRange).toBeGreaterThan(0);
    expect(TRAIT_MODS.meneur.passWant).toBeGreaterThan(1);
    expect(TRAIT_MODS.dribbleur.passWant).toBeLessThan(1);
    expect(TRAIT_MODS.ailier.wide).toBe(true);
  });

  it("un match mélange plusieurs profils", () => {
    const S = testMatch(11);
    expect(new Set(S.players.map((p) => p.trait)).size).toBeGreaterThan(3);
  });
});
