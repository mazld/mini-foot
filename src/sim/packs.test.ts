import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/random";
import { CATALOG, RARITIES, type Rarity } from "./cards";
import { newClub, spend } from "./club";
import { PACKS, drawPack, packAvailable, packById } from "./packs";

const rank = (r: Rarity): number => RARITIES.indexOf(r);

describe("packs de la boutique", () => {
  it("un pack par rareté, de plus en plus cher", () => {
    expect(PACKS.map((p) => p.id)).toEqual(RARITIES);
    const prices = PACKS.map((p) => p.price);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    expect(new Set(prices).size).toBe(prices.length);
    for (const p of PACKS)
      expect(RARITIES.reduce((s, r) => s + p.odds[r], 0)).toBeCloseTo(1);
  });

  it("donne des cartes distinctes, jamais possédées, dont une au moins de la rareté garantie", () => {
    for (const p of PACKS) {
      const owned = new Set<string>();
      const rng = mulberry32(5);
      for (let i = 0; i < 60; i++) {
        const cards = drawPack(rng, p, owned);
        expect(cards).toHaveLength(p.size);
        expect(
          cards.some((c) => rank(c.rarity) >= rank(p.id)),
          p.id
        ).toBe(true);
        expect(
          cards.filter((c) => c.rarity === "legend").length
        ).toBeLessThanOrEqual(1);
        for (const c of cards) {
          expect(owned.has(c.id)).toBe(false);
          owned.add(c.id);
        }
      }
    }
  });

  it("plus le pack est cher, meilleures sont les cartes, et les chances annoncées sont tenues", () => {
    const N = 3000;
    const means = PACKS.map((p) => {
      let sum = 0;
      let legends = 0;
      for (let i = 0; i < N; i++) {
        for (const c of drawPack(mulberry32(i * 7919 + 13), p, new Set())) {
          sum += c.rating;
          if (c.rarity === "legend") legends++;
        }
      }
      if (p.id === "bronze") expect(legends).toBe(0);
      if (p.id === "legend") expect(legends).toBe(N);
      if (p.id === "silver" || p.id === "gold")
        expect(Math.abs(legends / (N * p.size) - p.odds.legend)).toBeLessThan(
          0.005
        );
      return sum / (N * p.size);
    });
    for (let i = 1; i < means.length; i++)
      expect(means[i]! - means[i - 1]!).toBeGreaterThan(5);
  });

  it("n’est plus vendu quand la rareté garantie est épuisée ou qu’il ne reste pas assez de cartes", () => {
    const legends = new Set(
      CATALOG.filter((c) => c.rarity === "legend").map((c) => c.id)
    );
    expect(packAvailable(packById("legend"), new Set())).toBe(true);
    expect(packAvailable(packById("legend"), legends)).toBe(false);
    expect(packAvailable(packById("gold"), legends)).toBe(true);
    const almostAll = new Set(CATALOG.slice(0, -3).map((c) => c.id));
    expect(packAvailable(packById("bronze"), almostAll)).toBe(false);
  });
});

describe("dépenser des pièces", () => {
  it("retire le prix, ou refuse s’il manque des pièces", () => {
    const { save } = newClub("Test", 0, mulberry32(1));
    expect(spend(save, 150)!.coins).toBe(save.coins - 150);
    expect(spend(save, save.coins)!.coins).toBe(0);
    expect(spend(save, save.coins + 1)).toBeNull();
    expect(spend(save, -5)).toBeNull();
  });
});
