import { describe, expect, it } from 'vitest';
import { FpsMeter } from './fps';

describe('FpsMeter', () => {
  it('donne la moyenne toutes les demi-secondes', () => {
    const m = new FpsMeter();
    let ready = false;
    for (let i = 0; i <= 31; i++) ready = m.tick((i * 1000) / 60) || ready;
    expect(ready).toBe(true);
    expect(m.fps).toBeCloseTo(60, 0);
    expect(m.worst).toBeCloseTo(1000 / 60, 1);
  });

  it('repère la plus longue image', () => {
    const m = new FpsMeter(100);
    m.tick(0);
    m.tick(10);
    m.tick(60);
    m.tick(70);
    expect(m.tick(100)).toBe(true);
    expect(m.fps).toBeCloseTo(40, 5);
    expect(m.worst).toBe(50);
  });
});
