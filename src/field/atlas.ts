/** Every character the field can draw. Index 0 is a space, which is never drawn. */
export const CHARS = (() => {
  let s = '';
  for (let c = 32; c < 127; c++) s += String.fromCharCode(c);
  return s + 'ÅÄÖåäöéü°';
})();

export const ASCII_COUNT = 95;
export const SPACE = 0;
export const FONT = '"Martian Mono Variable"';

const index = new Map([...CHARS].map((ch, i) => [ch, i]));
const swaps: Record<string, string> = { '–': '-', '—': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '\n': ' ' };

/** Position of a character in the atlas. Anything unknown becomes a question mark. */
export function glyphOf(ch: string): number {
  return index.get(swaps[ch] ?? ch) ?? index.get('?')!;
}

/** Brighter characters are also bolder. */
export const WEIGHTS = [260, 420, 620, 800] as const;

const SUB_X = 2;
const SUB_Y = 3;
export const SHAPE = SUB_X * SUB_Y;

export interface Atlas {
  canvas: HTMLCanvasElement;
  /** Tiles per row and number of rows in the texture. */
  cols: number;
  rows: number;
  /** Size of one tile in CSS pixels. Larger than a cell, so wide strokes aren't cut. */
  tileW: number;
  tileH: number;
  /** For each ASCII character: how much ink sits in each of 2 x 3 patches, scaled 0-1. */
  shapes: Float32Array;
}

export function buildAtlas(cw: number, ch: number, dpr: number): Atlas {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const font = (weight: number, px: number) => `normal normal ${weight} condensed ${px}px ${FONT}, monospace`;

  ctx.font = font(500, 100);
  const px = (cw / (ctx.measureText('0').width / 100)) * 1.03;
  const tw = Math.ceil(cw * dpr * 1.7);
  const th = Math.ceil(ch * dpr * 1.35);
  const cols = 32;
  const rows = Math.ceil((CHARS.length * WEIGHTS.length) / cols);
  canvas.width = cols * tw;
  canvas.height = rows * th;

  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  WEIGHTS.forEach((weight, w) => {
    ctx.font = font(weight, px * dpr);
    for (let i = 1; i < CHARS.length; i++) {
      const n = w * CHARS.length + i;
      const x = (n % cols) * tw + tw / 2;
      const y = Math.floor(n / cols) * th + th / 2;
      ctx.fillText(CHARS[i]!, x, Math.round(y + px * dpr * 0.36));
    }
  });

  return { canvas, cols, rows, tileW: tw / dpr, tileH: th / dpr, shapes: measure(ctx, cols, tw, th, cw * dpr, ch * dpr) };
}

function measure(ctx: CanvasRenderingContext2D, cols: number, tw: number, th: number, cellW: number, cellH: number) {
  const out = new Float32Array(ASCII_COUNT * SHAPE);
  const { data, width } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const bold = 2 * CHARS.length;
  for (let i = 0; i < ASCII_COUNT; i++) {
    const n = bold + i;
    const left = (n % cols) * tw + (tw - cellW) / 2;
    const top = Math.floor(n / cols) * th + (th - cellH) / 2;
    for (let s = 0; s < SHAPE; s++) {
      const x0 = Math.round(left + ((s % SUB_X) * cellW) / SUB_X);
      const x1 = Math.round(left + (((s % SUB_X) + 1) * cellW) / SUB_X);
      const y0 = Math.round(top + (Math.floor(s / SUB_X) * cellH) / SUB_Y);
      const y1 = Math.round(top + ((Math.floor(s / SUB_X) + 1) * cellH) / SUB_Y);
      let sum = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += data[(y * width + x) * 4 + 3]!;
      out[i * SHAPE + s] = sum / (255 * Math.max(1, (x1 - x0) * (y1 - y0)));
    }
  }
  for (let s = 0; s < SHAPE; s++) {
    let max = 0;
    for (let i = 0; i < ASCII_COUNT; i++) max = Math.max(max, out[i * SHAPE + s]!);
    if (max > 0) for (let i = 0; i < ASCII_COUNT; i++) out[i * SHAPE + s]! /= max;
  }
  return out;
}
