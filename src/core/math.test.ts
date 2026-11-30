import { describe, expect, it } from 'vitest';
import { clamp, colorDist, hexToRgb, segDist } from './math';

describe('clamp', () => {
  it('borne une valeur', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
  });
});

describe('segDist', () => {
  it('mesure la distance perpendiculaire au segment', () => {
    expect(segDist(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
  });
  it('mesure la distance à l’extrémité la plus proche hors du segment', () => {
    expect(segDist(13, 4, 0, 0, 10, 0)).toBeCloseTo(5);
    expect(segDist(-3, 0, 0, 0, 10, 0)).toBeCloseTo(3);
  });
  it('gère un segment réduit à un point', () => {
    expect(segDist(3, 4, 0, 0, 0, 0)).toBeCloseTo(5);
  });
});

describe('couleurs', () => {
  it('convertit un hexadécimal en RGB', () => {
    expect(hexToRgb('#ff8000')).toEqual([255, 128, 0]);
    expect(hexToRgb('00ff00')).toEqual([0, 255, 0]);
  });
  it('refuse une couleur invalide', () => {
    expect(() => hexToRgb('#fff')).toThrow();
    expect(() => hexToRgb('rouge')).toThrow();
  });
  it('mesure la distance entre deux couleurs', () => {
    expect(colorDist('#000000', '#000000')).toBe(0);
    expect(colorDist('#000000', '#ffffff')).toBeCloseTo(Math.sqrt(3) * 255);
  });
});
