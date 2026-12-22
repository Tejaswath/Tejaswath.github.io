import type { Lch } from './lib/color';

/** Every scene is a different night: dark, but never black. */
export const nights = {
  aubergine: [0.24, 0.055, 335],
  baltic: [0.25, 0.045, 238],
  pine: [0.25, 0.04, 168],
  ember: [0.25, 0.045, 48],
  oxblood: [0.24, 0.062, 14],
  moss: [0.26, 0.038, 118],
  indigo: [0.245, 0.065, 282],
} satisfies Record<string, Lch>;

export type Night = keyof typeof nights;

/** Colour roles in the field. Orange is now and yours, blue is before, red is over the limit. */
export const INK = 0;
export const LAMP = 1;
export const FROST = 2;
export const ALARM = 3;
export const ROLES = 4;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The colour of a character in a given role, from faint (0) to bright (1). */
export function roleColor(role: number, tone: number, hue: number): Lch {
  const t = tone ** 0.85;
  if (role === LAMP) return [mix(0.4, 0.86, t), mix(0.07, 0.155, t), mix(58, 80, t)];
  if (role === FROST) return [mix(0.38, 0.88, t), mix(0.05, 0.07, t), 222];
  if (role === ALARM) return [mix(0.4, 0.74, t), mix(0.1, 0.18, t), 30];
  return [mix(0.315, 0.95, t), mix(0.05, 0.02, t), hue];
}

export const textColors = (hue: number) => ({
  text: [0.945, 0.014, hue] as Lch,
  soft: [0.81, 0.03, hue] as Lch,
  line: [0.5, 0.05, hue] as Lch,
});

export const lamp: Lch = [0.84, 0.15, 78];
