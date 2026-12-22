import { clamp } from './noise';

/** Counts per bin, as shares that add up to 1. Values outside the range land in the first or last bin. */
export function shares(values: ArrayLike<number>, lo: number, hi: number, bins = 10): number[] {
  const out = new Array<number>(bins).fill(0);
  for (let i = 0; i < values.length; i++) out[Math.floor(clamp((values[i]! - lo) / (hi - lo), 0, 0.999999) * bins)]! += 1 / values.length;
  return out;
}

/** Population stability index, computed the way DriftWatch does it. */
export function psi(expected: number[], current: number[], epsilon = 1e-6): number {
  const safe = (xs: number[]) => {
    const clipped = xs.map((x) => Math.max(epsilon, x));
    const sum = clipped.reduce((a, b) => a + b, 0);
    return clipped.map((x) => x / sum);
  };
  const e = safe(expected);
  const c = safe(current);
  return e.reduce((sum, x, i) => sum + (c[i]! - x) * Math.log(c[i]! / x), 0);
}

export type Status = 'green' | 'yellow' | 'red';
export const statusOf = (value: number): Status => (value >= 0.25 ? 'red' : value >= 0.1 ? 'yellow' : 'green');

/** Two-sample Kolmogorov-Smirnov test: the widest gap between the two running totals, and how likely it is by chance. */
export function ks(a: ArrayLike<number>, b: ArrayLike<number>): { distance: number; p: number } {
  const x = Float64Array.from(a).sort();
  const y = Float64Array.from(b).sort();
  let i = 0;
  let j = 0;
  let distance = 0;
  while (i < x.length && j < y.length) {
    const at = Math.min(x[i]!, y[j]!);
    while (i < x.length && x[i]! <= at) i++;
    while (j < y.length && y[j]! <= at) j++;
    distance = Math.max(distance, Math.abs(i / x.length - j / y.length));
  }
  const n = Math.sqrt((x.length * y.length) / (x.length + y.length));
  const l = (n + 0.12 + 0.11 / n) * distance;
  if (l < 0.2) return { distance, p: 1 };
  let p = 0;
  for (let k = 1; k <= 100; k++) p += (k % 2 ? 2 : -2) * Math.exp(-2 * k * k * l * l);
  return { distance, p: clamp(p) };
}
