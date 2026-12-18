import { describe, expect, it } from 'vitest';
import type { Mark } from '../sim/timeline';
import { clampSeek, snapTo } from './seekbar';

const mark = (tick: number, at: number): Mark => ({ kind: 'goal', tick, at, label: '', team: 0 });

describe('curseur du match', () => {
  const marks = [mark(1000, 760), mark(5000, 4760)];

  it('un moment fort tout proche attire le curseur, un peu avant l’action', () => {
    expect(snapTo(1040, marks, 10_000)).toBe(760);
    expect(snapTo(4930, marks, 10_000)).toBe(4760);
  });

  it('loin des moments forts, le curseur reste où on le lâche', () => {
    expect(snapTo(3000, marks, 10_000)).toBe(3000);
    expect(snapTo(1200, marks, 10_000)).toBe(1200);
  });

  it('entre deux moments forts proches, le plus proche gagne', () => {
    expect(snapTo(1030, [mark(1000, 900), mark(1050, 950)], 10_000)).toBe(950);
  });
});

describe('match du club', () => {
  it('on ne va pas plus loin que le moment déjà regardé', () => {
    expect(clampSeek(5000, 1200)).toBe(1200);
    expect(clampSeek(300, 1200)).toBe(300);
    expect(clampSeek(5000, Infinity)).toBe(5000);
  });
});
