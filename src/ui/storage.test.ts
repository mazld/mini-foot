import { describe, expect, it } from 'vitest';
import { DEFAULTS, STORAGE_KEY, VIEW_KEY, loadSettings, loadView, sanitize, sanitizeCup, saveSettings, saveView } from './storage';

const known = (id: string) => ['psg', 'om', 'liv'].includes(id);

describe('sauvegarde des réglages', () => {
  it('relit ce qui a été enregistré', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const s = { teamA: 'liv', teamB: 'psg', players: 11, duration: 300, home: 1 as const };
    saveSettings(storage, s);
    expect(mem.has(STORAGE_KEY)).toBe(true);
    expect(loadSettings(storage, known)).toEqual(s);
  });

  it('remplace les valeurs inconnues ou abîmées par les valeurs par défaut', () => {
    expect(sanitize({ teamA: 'nantes', teamB: 'liv', players: 30, duration: 42, home: 'x' }, known)).toEqual({
      ...DEFAULTS,
      teamB: 'liv',
    });
    expect(loadSettings({ getItem: () => '{pas du json' }, known)).toEqual(DEFAULTS);
    expect(loadSettings(undefined, known)).toEqual(DEFAULTS);
  });

  it('ne plante pas si le stockage est interdit', () => {
    expect(() => saveSettings({ setItem: () => { throw new Error('quota'); } }, DEFAULTS)).not.toThrow();
  });
});

describe('préférences d’affichage', () => {
  it('le champ de vision est caché par défaut, et l’option est retenue', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(loadView(storage)).toEqual({ vision: false, replays: true });
    saveView(storage, { vision: true, replays: false });
    expect(mem.has(VIEW_KEY)).toBe(true);
    expect(loadView(storage)).toEqual({ vision: true, replays: false });
    // Ancienne sauvegarde, sans l'option des ralentis : ils sont activés
    mem.set(VIEW_KEY, '{"vision":true}');
    expect(loadView(storage)).toEqual({ vision: true, replays: true });
    mem.set(VIEW_KEY, '{abîmé');
    expect(loadView(storage)).toEqual({ vision: false, replays: true });
    expect(loadView(undefined)).toEqual({ vision: false, replays: true });
  });
});

describe('réglages de compétition', () => {
  it('garde une sélection valide et écarte les clubs inconnus ou en double', () => {
    expect(sanitizeCup({ teams: ['psg', 'om', 'nantes', 'om'], format: 'cup', players: 11, duration: 180 }, known, ['liv'])).toEqual({
      teams: ['psg', 'om'],
      format: 'cup',
      players: 11,
      duration: 180,
    });
  });

  it('revient aux valeurs par défaut si tout est abîmé', () => {
    expect(sanitizeCup({ teams: ['psg'], format: 'x', players: 2, duration: 1 }, known, ['psg', 'liv'])).toEqual({
      teams: ['psg', 'liv'],
      format: 'league2',
      players: 5,
      duration: 90,
    });
  });
});
