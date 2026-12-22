import { glyphOf } from '../field/atlas';
import type { Frame, Slots } from './scene';

/** Write a word into the grid, one character per cell. */
export function put(slots: Slots, f: Frame, col: number, row: number, text: string, tone: number, role: number) {
  if (row < 0 || row >= f.rows) return;
  [...text].forEach((ch, k) => {
    const c = col + k;
    if (c < 0 || c >= f.cols) return;
    const i = row * f.cols + c;
    slots.glyph[i] = glyphOf(ch);
    slots.tone[i] = tone;
    slots.role[i] = role;
  });
}

/** Trace flat rings (x, y, x, y…) as one canvas path. */
export function trace(ctx: CanvasRenderingContext2D, rings: readonly (readonly number[])[], to: (x: number, y: number) => [number, number]) {
  ctx.beginPath();
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      const [x, y] = to(ring[i]!, ring[i + 1]!);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }
}

export function bounds(rings: readonly (readonly number[])[]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      x0 = Math.min(x0, ring[i]!);
      x1 = Math.max(x1, ring[i]!);
      y0 = Math.min(y0, ring[i + 1]!);
      y1 = Math.max(y1, ring[i + 1]!);
    }
  }
  return { x0, y0, x1, y1 };
}
