import { describe, expect, it } from "vitest";
import { normName, squadOf } from "../data/squads";
import { teamById } from "../data/teams";
import { CATALOG, RARITIES, cardById, cardPrice, playerRating } from "./cards";

describe("catalogue des cartes", () => {
  it("une seule carte par joueur", () => {
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length);
    expect(CATALOG.length).toBeGreaterThan(4000);
  });

  it("un joueur de club et de sélection garde son club et affiche sa sélection", () => {
    const c = cardById(normName("Kylian Mbappé"))!;
    expect(c.team).toBe("rma");
    expect(c.nation).toBe("wc-fra");
    expect(teamById(c.team).flag).toBeUndefined();
  });

  it("les joueurs sans club dans la base gardent leur sélection", () => {
    const nationOnly = CATALOG.filter((c) => teamById(c.team).flag);
    expect(nationOnly.length).toBeGreaterThan(0);
    for (const c of nationOnly) expect(c.nation).toBeUndefined();
  });

  it("deux joueurs différents de même nom ont chacun leur carte", () => {
    const kaba = CATALOG.filter((c) => c.name === "Mohamed Kaba");
    expect(kaba.map((c) => c.team).sort()).toEqual(["gil", "lec"]);
    // Le premier garde son identifiant : les collections existantes ne changent pas
    expect(cardById(normName("Mohamed Kaba"))!.team).toBe("gil");
  });

  it("note déterministe, entre 0 et 100", () => {
    const st = teamById("psg").st;
    expect(playerRating("Ousmane Dembélé", "FW", 10, st)).toBe(
      playerRating("Ousmane Dembélé", "FW", 10, st)
    );
    for (const c of CATALOG) {
      expect(c.rating).toBeGreaterThanOrEqual(0);
      expect(c.rating).toBeLessThanOrEqual(100);
      expect(c.stats).toHaveLength(6);
      for (const [, v] of c.stats) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(99);
      }
    }
  });

  it("les notes occupent toute l’échelle, sans paquet au milieu", () => {
    const ratings = CATALOG.map((c) => c.rating);
    expect(Math.min(...ratings)).toBeLessThan(10);
    expect(Math.max(...ratings)).toBeGreaterThanOrEqual(97);
    for (let b = 0; b < 100; b += 10) {
      const n = ratings.filter((r) => r >= b && r < b + 10).length;
      expect(n).toBeGreaterThan(0);
      expect(n / ratings.length).toBeLessThan(0.3);
    }
  });

  it("un grand numéro (réserviste) est moins bien noté, à profil égal", () => {
    const st = teamById("psg").st;
    expect(playerRating("Test Joueur", "MF", 8, st)).toBeGreaterThan(
      playerRating("Test Joueur", "MF", 38, st)
    );
  });

  it("les raretés forment une pyramide proche des parts visées", () => {
    const share = (r: string): number =>
      CATALOG.filter((c) => c.rarity === r).length / CATALOG.length;
    expect(share("bronze")).toBeCloseTo(0.45, 1);
    expect(share("silver")).toBeCloseTo(0.35, 1);
    expect(share("gold")).toBeCloseTo(0.18, 1);
    expect(share("legend")).toBeGreaterThanOrEqual(0.01);
    expect(share("legend")).toBeLessThanOrEqual(0.03);
    // Une rareté supérieure n'a jamais une note plus basse
    for (let i = 1; i < RARITIES.length; i++) {
      const lower = Math.max(
        ...CATALOG.filter((c) => c.rarity === RARITIES[i - 1]).map(
          (c) => c.rating
        )
      );
      const upper = Math.min(
        ...CATALOG.filter((c) => c.rarity === RARITIES[i]).map((c) => c.rating)
      );
      expect(upper).toBeGreaterThanOrEqual(lower);
    }
  });

  it("les meilleurs joueurs d’un grand club valent plus que ceux de Ligue 2", () => {
    const best = (team: string): number =>
      Math.max(...squadOf(team).map((p) => cardById(normName(p.name))!.rating));
    expect(best("psg")).toBeGreaterThan(best("dfco"));
  });

  it("le prix augmente avec la note", () => {
    for (let r = 1; r <= 100; r++)
      expect(cardPrice(r)).toBeGreaterThanOrEqual(cardPrice(r - 1));
    expect(cardPrice(99)).toBeGreaterThan(cardPrice(5) * 50);
  });
});
