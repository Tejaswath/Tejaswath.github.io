import { describe, expect, it } from 'vitest';
import { deal } from '../src/field/deal';
import { seeded } from '../src/lib/noise';
import { contrast } from '../src/lib/color';
import { nights, roleColor, textColors } from '../src/nights';

describe('deal', () => {
  it('gives every slot exactly one character, whatever is lit', () => {
    const rand = seeded(1);
    for (const n of [0, 1, 7, 500]) {
      for (const [p, s] of [[0.5, 0.5], [0, 1], [1, 0], [0.9, 0.02], [0.02, 0.9]] as const) {
        const x = Float32Array.from({ length: n }, () => rand() * 1000);
        const sx = Float32Array.from({ length: n }, () => rand() * 1000);
        const lit = (share: number) => Uint8Array.from({ length: n }, () => (rand() < share ? 1 : 0));
        const slots = deal(x, lit(p), sx, lit(s), rand);
        expect(new Set(slots).size).toBe(n);
        expect([...slots].every((i) => i >= 0 && i < n)).toBe(true);
      }
    }
  });

  it('sends bright characters to bright places first', () => {
    const x = Float32Array.from({ length: 100 }, (_, i) => i);
    const lit = Uint8Array.from({ length: 100 }, (_, i) => (i < 30 ? 1 : 0));
    const slots = deal(x, lit, x, lit, seeded(2));
    for (let i = 0; i < 30; i++) expect(slots[i]).toBeLessThan(30);
  });
});

describe('colours', () => {
  it('keeps text readable on every night', () => {
    for (const night of Object.values(nights)) {
      const { text, soft } = textColors(night[2]);
      expect(contrast(text, night)).toBeGreaterThan(9);
      expect(contrast(soft, night)).toBeGreaterThan(6);
      expect(contrast(roleColor(1, 1, night[2]), night)).toBeGreaterThan(6);
    }
  });
});
