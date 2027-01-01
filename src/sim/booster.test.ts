import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/random";
import {
  BOOSTER_SIZE,
  boosterDay,
  boosterReady,
  dayKey,
  drawBooster,
  msUntilNextBooster,
} from "./booster";
import { CATALOG, type PlayerCard, RARITIES } from "./cards";

describe("booster du jour", () => {
  it("donne 8 cartes distinctes, jamais déjà possédées, dont au moins une Argent ou mieux", () => {
    const rng = mulberry32(1);
    const owned = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const b = drawBooster(rng, owned);
      expect(b).toHaveLength(BOOSTER_SIZE);
      expect(new Set(b.map((c) => c.id)).size).toBe(BOOSTER_SIZE);
      expect(b.some((c) => c.rarity !== "bronze")).toBe(true);
      for (const c of b) {
        expect(owned.has(c.id)).toBe(false);
        owned.add(c.id);
      }
    }
  });

  it("une Légende toutes les 3 semaines environ, jamais deux dans le même booster, une Or environ un jour sur deux", () => {
    const N = 10000;
    let legend = 0;
    let gold = 0;
    for (let i = 0; i < N; i++) {
      // Une graine par booster, comme le tout premier booster de N joueurs différents
      const b = drawBooster(mulberry32(i * 7919 + 13), new Set());
      const n = b.filter((c) => c.rarity === "legend").length;
      expect(n).toBeLessThanOrEqual(1);
      legend += n;
      if (b.some((c) => c.rarity === "gold")) gold++;
    }
    expect(legend / N).toBeGreaterThan(0.03);
    expect(legend / N).toBeLessThan(0.07);
    expect(gold / N).toBeGreaterThan(0.4);
    expect(gold / N).toBeLessThan(0.6);
  });

  it("les Légendes ne deviennent pas plus fréquentes au fil des jours", () => {
    let first = 0;
    let last = 0;
    for (let p = 0; p < 120; p++) {
      const rng = mulberry32(p + 1);
      const owned = new Set<string>();
      for (let day = 0; day < 60; day++) {
        for (const c of drawBooster(rng, owned)) {
          owned.add(c.id);
          if (c.rarity !== "legend") continue;
          if (day < 30) first++;
          else last++;
        }
      }
    }
    // Environ 1,4 Légende par mois et par joueur, le premier mois comme le deuxième
    for (const n of [first, last]) {
      expect(n / 120).toBeGreaterThan(0.9);
      expect(n / 120).toBeLessThan(2.1);
    }
  });

  it("des notes variées : toutes les tranches de niveau sortent, aucune n’écrase les autres", () => {
    const N = 5000;
    const bands = Array.from({ length: 10 }, () => 0);
    let wide = 0;
    for (let i = 0; i < N; i++) {
      const r = drawBooster(mulberry32(i * 104729 + 7), new Set()).map(
        (c) => c.rating
      );
      for (const x of r) bands[Math.min(9, Math.floor(x / 10))]!++;
      if (Math.max(...r) - Math.min(...r) >= 25) wide++;
    }
    const share = bands.map((n) => n / (N * BOOSTER_SIZE));
    expect(Math.max(...share)).toBeLessThan(0.3);
    // De 10 à 80, chaque tranche de 10 points sort régulièrement
    for (const s of share.slice(1, 8)) expect(s).toBeGreaterThan(0.015);
    // Presque chaque booster mélange joueurs faibles et forts
    expect(wide / N).toBeGreaterThan(0.9);
  });

  it("range les cartes de la moins rare à la plus rare", () => {
    const b = drawBooster(mulberry32(3), new Set());
    const ranks = b.map((c) => RARITIES.indexOf(c.rarity));
    expect([...ranks].sort((x, y) => x - y)).toEqual(ranks);
  });

  it("prend la rareté voisine quand une rareté est épuisée", () => {
    const noLegend = new Set(
      CATALOG.filter((c) => c.rarity === "legend" || c.rarity === "gold").map(
        (c) => c.id
      )
    );
    for (let i = 0; i < 200; i++) {
      const b = drawBooster(mulberry32(i), noLegend);
      expect(b).toHaveLength(BOOSTER_SIZE);
      for (const c of b) expect(["bronze", "silver"]).toContain(c.rarity);
    }
  });

  it("rend ce qui reste quand la collection est presque complète", () => {
    const few: PlayerCard[] = CATALOG.slice(0, 3);
    expect(drawBooster(mulberry32(4), new Set(), few)).toHaveLength(3);
    expect(
      drawBooster(mulberry32(4), new Set(CATALOG.map((c) => c.id)))
    ).toEqual([]);
  });

  it("un booster par jour, à partir de midi (pas besoin de veiller jusqu’à minuit)", () => {
    const morning = new Date(2026, 11, 16, 9, 0);
    const noon = new Date(2026, 11, 16, 12, 0);
    expect(boosterReady(null, morning)).toBe(true);
    // Ouvert le matin : le suivant arrive à midi le jour même
    expect(boosterReady(boosterDay(morning), morning)).toBe(false);
    expect(
      boosterReady(boosterDay(morning), new Date(2026, 11, 16, 11, 59))
    ).toBe(false);
    expect(boosterReady(boosterDay(morning), noon)).toBe(true);
    // Ouvert l'après-midi : rien à minuit, le suivant arrive le lendemain à midi
    const evening = new Date(2026, 11, 16, 23, 30);
    expect(
      boosterReady(boosterDay(evening), new Date(2026, 11, 17, 0, 1))
    ).toBe(false);
    expect(
      boosterReady(boosterDay(evening), new Date(2026, 11, 17, 12, 0))
    ).toBe(true);
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(msUntilNextBooster(morning)).toBe(3 * 3600 * 1000);
    expect(msUntilNextBooster(evening)).toBe(12.5 * 3600 * 1000);
    expect(msUntilNextBooster(noon)).toBe(24 * 3600 * 1000);
  });
});
