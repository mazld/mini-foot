import { describe, expect, it } from 'vitest';
import { contrastText, luminance } from './kit';

describe('couleurs du maillot', () => {
  it('mesure la luminosité', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(luminance('#fdd20e')).toBeGreaterThan(luminance('#0b1f4b'));
  });

  it('choisit un texte lisible', () => {
    expect(contrastText('#ffffff')).toBe('#111111');
    expect(contrastText('#fdd20e')).toBe('#111111');
    expect(contrastText('#0b1f4b')).toBe('#ffffff');
  });
});
