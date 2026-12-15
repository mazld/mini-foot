import { describe, expect, it } from 'vitest';
import { Sfx, soundOn } from './sound';

describe('bruitages', () => {
  it('sont activés sauf si on les a coupés', () => {
    expect(soundOn(null)).toBe(true);
    expect(soundOn('on')).toBe(true);
    expect(soundOn('off')).toBe(false);
  });

  it('restent silencieux tant que le navigateur n’a pas autorisé le son', () => {
    const sfx = new Sfx(false);
    expect(() => sfx.play('goal')).not.toThrow();
  });
});
