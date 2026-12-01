import { describe, expect, it } from 'vitest';
import { pickTheme } from './theme';

describe('thème clair ou sombre', () => {
  it('le choix enregistré l’emporte sur le système', () => {
    expect(pickTheme('light', false)).toBe('light');
    expect(pickTheme('dark', true)).toBe('dark');
  });

  it('sans choix (ou un choix abîmé), on suit le système', () => {
    expect(pickTheme(null, true)).toBe('light');
    expect(pickTheme(undefined, false)).toBe('dark');
    expect(pickTheme('bleu', true)).toBe('light');
  });
});
