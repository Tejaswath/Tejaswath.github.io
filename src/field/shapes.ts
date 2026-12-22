import { ASCII_COUNT, SHAPE } from './atlas';

const LEVELS = 7;

/**
 * Picks the character whose own shape fits a patch of picture best, instead of only matching
 * brightness. A roof edge becomes "/", a horizon becomes "_", so outlines stay sharp.
 */
export class Matcher {
  private cache = new Int16Array(LEVELS ** SHAPE).fill(-1);

  constructor(private shapes: Float32Array) {}

  /** `patch` holds six brightness values, 0-1, read from `at`: two across, three down. */
  match(patch: ArrayLike<number>, at = 0): number {
    let key = 0;
    for (let s = 0; s < SHAPE; s++) {
      const v = patch[at + s]!;
      key = key * LEVELS + Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * (LEVELS - 1));
    }
    const hit = this.cache[key]!;
    if (hit >= 0) return hit;

    let rest = key;
    const q = new Array<number>(SHAPE);
    for (let s = SHAPE - 1; s >= 0; s--) {
      q[s] = (rest % LEVELS) / (LEVELS - 1);
      rest = Math.floor(rest / LEVELS);
    }
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < ASCII_COUNT; i++) {
      let d = 0;
      for (let s = 0; s < SHAPE; s++) {
        const e = this.shapes[i * SHAPE + s]! - q[s]!;
        d += e * e;
      }
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return (this.cache[key] = best);
  }
}

/** Pixels per cell when a picture is painted before being turned into characters. */
export const PX = 4;
export const PY = 6;

export interface Sampled {
  /** Six brightness values per cell, from the red channel. */
  patch: Float32Array<ArrayBuffer>;
  /** Mean brightness per cell. */
  light: Float32Array<ArrayBuffer>;
  /** Mean green and blue per cell: spare channels a scene can use for its own marks. */
  green: Float32Array<ArrayBuffer>;
  blue: Float32Array<ArrayBuffer>;
}

/** Paint a picture at PX x PY pixels per cell, then read it back cell by cell. */
export function samplePicture(cols: number, rows: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): Sampled {
  const canvas = document.createElement('canvas');
  canvas.width = cols * PX;
  canvas.height = rows * PY;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  paint(ctx, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const n = cols * rows;
  const out: Sampled = { patch: new Float32Array(n * SHAPE), light: new Float32Array(n), green: new Float32Array(n), blue: new Float32Array(n) };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let y = 0; y < PY; y++) {
        for (let x = 0; x < PX; x++) {
          const p = ((r * PY + y) * canvas.width + c * PX + x) * 4;
          const s = (y >> 1) * 2 + (x >> 1);
          out.patch[i * SHAPE + s]! += data[p]! / 1020;
          red += data[p]!;
          green += data[p + 1]!;
          blue += data[p + 2]!;
        }
      }
      out.light[i] = red / (255 * PX * PY);
      out.green[i] = green / (255 * PX * PY);
      out.blue[i] = blue / (255 * PX * PY);
    }
  }
  return out;
}
