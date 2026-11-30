import { describe, expect, it } from 'vitest';
import { TEAMS } from '../data/teams';
import { fitFont, monogramColor } from './badge';
import { luminance } from './kit';

describe('blason', () => {
  // Largeur approchée d'un texte en gras : ~0.68 × la taille par caractère
  const widthOf = (text: string) => (size: number) => size * 0.68 * text.length;

  it('le sigle de chaque club tient dans la largeur du chef de l’écusson', () => {
    const w = 46;
    const maxW = w * 0.68;
    for (const t of TEAMS) {
      const size = fitFont(widthOf(t.short), maxW, 16);
      expect(widthOf(t.short)(size)).toBeLessThanOrEqual(maxW + 1e-9);
      expect(size).toBeLessThanOrEqual(16);
    }
  });

  it('un sigle court garde la taille maximale, un long est réduit', () => {
    expect(fitFont(widthOf('OM'), 30, 16)).toBe(16);
    expect(fitFont(widthOf('SCP07'), 30, 16)).toBeLessThan(16);
  });

  it('le sigle se lit sur la couleur du blason', () => {
    for (const t of TEAMS) {
      expect(Math.abs(luminance(monogramColor(t.kit)) - luminance(t.kit.p))).toBeGreaterThan(0.4);
    }
  });
});
