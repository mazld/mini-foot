import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../core/random';
import { BOOSTER_SIZE, boosterDay, boosterReady, dayKey, drawBooster, msUntilNextBooster } from './booster';
import { CATALOG, type PlayerCard, RARITIES } from './cards';

describe('booster du jour', () => {
  it('donne 8 cartes distinctes, jamais déjà possédées, dont au moins une Argent ou mieux', () => {
    const rng = mulberry32(1);
    const owned = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const b = drawBooster(rng, owned);
      expect(b).toHaveLength(BOOSTER_SIZE);
      expect(new Set(b.map((c) => c.id)).size).toBe(BOOSTER_SIZE);
      expect(b.some((c) => c.rarity !== 'bronze')).toBe(true);
      for (const c of b) {
        expect(owned.has(c.id)).toBe(false);
        owned.add(c.id);
      }
    }
  });

  it('les Légendes restent rares', () => {
    const rng = mulberry32(2);
    let legends = 0;
    let total = 0;
    for (let i = 0; i < 2000; i++) {
      const b = drawBooster(rng, new Set());
      total += b.length;
      legends += b.filter((c) => c.rarity === 'legend').length;
    }
    expect(legends / total).toBeLessThan(0.05);
    expect(legends).toBeGreaterThan(0);
  });

  it('range les cartes de la moins rare à la plus rare', () => {
    const b = drawBooster(mulberry32(3), new Set());
    const ranks = b.map((c) => RARITIES.indexOf(c.rarity));
    expect([...ranks].sort((x, y) => x - y)).toEqual(ranks);
  });

  it('prend la rareté voisine quand une rareté est épuisée', () => {
    const noLegend = new Set(CATALOG.filter((c) => c.rarity === 'legend' || c.rarity === 'gold').map((c) => c.id));
    for (let i = 0; i < 200; i++) {
      const b = drawBooster(mulberry32(i), noLegend);
      expect(b).toHaveLength(BOOSTER_SIZE);
      for (const c of b) expect(['bronze', 'silver']).toContain(c.rarity);
    }
  });

  it('rend ce qui reste quand la collection est presque complète', () => {
    const few: PlayerCard[] = CATALOG.slice(0, 3);
    expect(drawBooster(mulberry32(4), new Set(), few)).toHaveLength(3);
    expect(drawBooster(mulberry32(4), new Set(CATALOG.map((c) => c.id)))).toEqual([]);
  });

  it('un booster par jour, à partir de midi (pas besoin de veiller jusqu’à minuit)', () => {
    const morning = new Date(2026, 11, 16, 9, 0);
    const noon = new Date(2026, 11, 16, 12, 0);
    expect(boosterReady(null, morning)).toBe(true);
    // Ouvert le matin : le suivant arrive à midi le jour même
    expect(boosterReady(boosterDay(morning), morning)).toBe(false);
    expect(boosterReady(boosterDay(morning), new Date(2026, 11, 16, 11, 59))).toBe(false);
    expect(boosterReady(boosterDay(morning), noon)).toBe(true);
    // Ouvert l'après-midi : rien à minuit, le suivant arrive le lendemain à midi
    const evening = new Date(2026, 11, 16, 23, 30);
    expect(boosterReady(boosterDay(evening), new Date(2026, 11, 17, 0, 1))).toBe(false);
    expect(boosterReady(boosterDay(evening), new Date(2026, 11, 17, 12, 0))).toBe(true);
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(msUntilNextBooster(morning)).toBe(3 * 3600 * 1000);
    expect(msUntilNextBooster(evening)).toBe(12.5 * 3600 * 1000);
    expect(msUntilNextBooster(noon)).toBe(24 * 3600 * 1000);
  });
});
