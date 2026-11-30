import { describe, expect, it } from 'vitest';
import { shortName } from './draw';

describe('nom affiché au-dessus du porteur', () => {
  it('garde le nom de famille, même composé', () => {
    expect(shortName('Kylian Mbappé')).toBe('Mbappé');
    expect(shortName('Zakaria El Ouahdi')).toBe('El Ouahdi');
    expect(shortName('Daniel Heuer Fernandes')).toBe('Heuer Fernandes');
  });

  it('un nom en un seul mot reste tel quel', () => {
    expect(shortName('Pedri')).toBe('Pedri');
    expect(shortName('  Vitinha ')).toBe('Vitinha');
  });

  it('un nom trop long se réduit au dernier mot', () => {
    expect(shortName('Jean Philippe Krasso Gnamien Ouattara')).toBe('Ouattara');
  });
});
