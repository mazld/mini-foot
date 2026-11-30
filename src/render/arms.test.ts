import { describe, expect, it } from 'vitest';
import { hyp } from '../core/math';
import { testMatch } from '../test/helpers';
import { armPositions } from './arms';

const PR = 10;

function player(face: number, vx: number, vy: number, stride: number) {
  const p = testMatch().players[1]!;
  return Object.assign(p, { x: 100, y: 100, face, vx, vy, stride });
}

describe('armPositions', () => {
  it('à l’arrêt, les bras pendent de chaque côté, symétriques', () => {
    const [l, r] = armPositions(player(0, 0, 0, 1), PR);
    // regard vers la droite (+x) : les bras sont en haut et en bas
    expect(l.hand.x).toBeCloseTo(100);
    expect(r.hand.x).toBeCloseTo(100);
    expect(l.hand.y).toBeLessThan(100);
    expect(r.hand.y).toBeGreaterThan(100);
  });

  it('en courant, un bras va vers l’avant et l’autre vers l’arrière', () => {
    const [l, r] = armPositions(player(0, 150, 0, Math.PI / 2), PR);
    const fwdL = l.hand.x - 100;
    const fwdR = r.hand.x - 100;
    expect(Math.sign(fwdL)).toBe(-Math.sign(fwdR));
    expect(Math.abs(fwdL)).toBeGreaterThan(PR * 0.5);
  });

  it('les bras suivent la direction du regard', () => {
    const [l, r] = armPositions(player(Math.PI / 2, 0, 0, 0), PR); // regard vers le bas
    expect(l.hand.y).toBeCloseTo(100);
    expect(r.hand.y).toBeCloseTo(100);
    expect(l.hand.x).not.toBeCloseTo(r.hand.x);
  });

  it('les mains restent près du corps', () => {
    for (let s = 0; s < 6; s += 0.5) {
      for (const arm of armPositions(player(1, 200, 50, s), PR)) {
        expect(hyp(arm.hand.x - 100, arm.hand.y - 100)).toBeLessThan(PR * 1.9);
      }
    }
  });
});
