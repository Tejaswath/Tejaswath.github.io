/** Lightness 0-1, chroma, hue in degrees. */
export type Lch = readonly [l: number, c: number, h: number];

const gamma = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const byte = (x: number) => Math.round(Math.min(1, Math.max(0, gamma(x))) * 255);

/** OKLCH to sRGB bytes, clipped to what a screen can show. */
export function lchToRgb([l, c, h]: Lch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    byte(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    byte(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    byte(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  ];
}

export const css = ([l, c, h]: Lch) => `oklch(${l} ${c} ${h})`;

/** WCAG contrast ratio between two colours. */
export function contrast(a: Lch, b: Lch): number {
  const lum = (x: Lch) => {
    const [r, g, bl] = lchToRgb(x).map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
