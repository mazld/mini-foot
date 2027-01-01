import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../core/random";
import type { Role } from "../../sim/types";
import { SQUADS, type SquadPlayer, parseSquads, pickLineup, squadOf } from ".";
import { STADIUMS } from "./nationalities";

describe("parseSquads", () => {
  it("lit les clubs et leurs joueurs", () => {
    const m = parseSquads(
      "\n## abc\n1|GK|Jean Gardien\n0|FW|Sans Numéro\n## xyz\n9|MF|Paul\n"
    );
    expect([...m.keys()]).toEqual(["abc", "xyz"]);
    expect(m.get("abc")).toEqual([
      { num: 1, pos: "GK", name: "Jean Gardien" },
      { num: 0, pos: "FW", name: "Sans Numéro" },
    ]);
  });

  it("refuse une ligne mal formée", () => {
    expect(() => parseSquads("## abc\n1|XX|Personne")).toThrow();
    expect(() => parseSquads("1|GK|Sans club")).toThrow();
  });

  it("connaît la nationalité de presque tous les joueurs, et chaque club a son stade", () => {
    let known = 0;
    let total = 0;
    for (const [id, squad] of SQUADS) {
      expect(STADIUMS[id], id).toBeDefined();
      for (const p of squad) {
        total++;
        if (p.nat) {
          known++;
          expect(p.nat).toMatch(/^[a-z]{2}(-[a-z]{3})?$/);
        }
      }
    }
    expect(known / total).toBeGreaterThan(0.95);
    expect(squadOf("psg").find((p) => p.name === "Achraf Hakimi")!.nat).toBe(
      "ma"
    );
    expect(squadOf("tot").find((p) => p.name === "Martín Dúbravka")!.nat).toBe(
      "sk"
    ); // accents différents
  });

  it("contient de vrais joueurs", () => {
    expect(squadOf("psg").map((p) => p.name)).toContain("Ousmane Dembélé");
    expect(squadOf("liv").map((p) => p.name)).toContain("Virgil van Dijk");
    expect(squadOf("inconnu")).toEqual([]);
  });
});

describe("pickLineup", () => {
  const squad: SquadPlayer[] = [
    { num: 1, pos: "GK", name: "G1" },
    { num: 16, pos: "GK", name: "G2" },
    { num: 4, pos: "DF", name: "D1" },
    { num: 8, pos: "MF", name: "M1" },
    { num: 9, pos: "FW", name: "A1" },
    { num: 0, pos: "FW", name: "A2" },
  ];

  it("met un gardien dans les buts et chaque joueur à son poste", () => {
    const roles: Role[] = ["GK", "D", "M", "A"];
    const { starters } = pickLineup(squad, roles, mulberry32(1));
    expect(["G1", "G2"]).toContain(starters[0]!.name);
    expect(starters[1]!.name).toBe("D1");
    expect(starters[2]!.name).toBe("M1");
    expect(["A1", "A2"]).toContain(starters[3]!.name);
  });

  it("complète avec d’autres postes puis des noms inventés quand l’effectif est trop court", () => {
    const roles: Role[] = ["GK", "D", "D", "D", "M", "A", "A", "A"];
    const { starters, bench } = pickLineup(squad, roles, mulberry32(2), 3);
    expect(starters).toHaveLength(8);
    const names = starters.map((p) => p.name);
    expect(new Set(names).size).toBe(8);
    // Les postes de champ ne prennent pas le deuxième gardien tant qu'on peut inventer un joueur
    expect(names.filter((n) => n === "G1" || n === "G2")).toHaveLength(1);
    const nums = [...starters, ...bench].map((p) => p.num);
    expect(new Set(nums).size).toBe(nums.length);
    for (const n of nums) expect(n).toBeGreaterThan(0);
    expect(bench.map((p) => p.name)).toContain(
      names.includes("G1") ? "G2" : "G1"
    );
  });

  it("est reproductible avec la même graine", () => {
    const roles: Role[] = ["GK", "D", "M", "A"];
    expect(pickLineup(squadOf("om"), roles, mulberry32(5))).toEqual(
      pickLineup(squadOf("om"), roles, mulberry32(5))
    );
  });
});
