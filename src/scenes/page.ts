import { FONT, glyphOf, SPACE } from '../field/atlas';
import { samplePicture } from '../field/shapes';
import { noise2, smooth } from '../lib/noise';
import { INK, type Night } from '../nights';
import { type Frame, type Scene, Slots } from './scene';

/**
 * A page of running text at night. Most of it is barely visible; the part inside big letters is lit,
 * and the pointer works as a lamp you can read the rest by.
 */
export class LitPage implements Scene {
  slots = new Slots(0);
  light = 190;
  push = 1;
  lit = 0.45;
  private mask = new Float32Array(0);
  /** How close each cell is to a letter. The page goes dark there, so the letters stand out. */
  private halo = new Float32Array(0);
  private frame: Frame | null = null;
  /** Seconds since the page was first shown. */
  private age = 0;

  constructor(
    readonly night: Night,
    private text: string,
    private lines: string[],
  ) {}

  /** Light up different words. Call `field.swap()` afterwards to move the characters over. */
  write(lines: string[]) {
    this.lines = lines;
    if (!this.frame) return;
    this.cut();
    this.shade();
  }

  layout(f: Frame) {
    this.frame = f;
    this.slots = new Slots(f.cols * f.rows).grid(f);
    this.cut();
    // The page itself. Cells inside the letters skip spaces, so the strokes stay solid.
    const ink = [...this.text].map(glyphOf);
    const solid = ink.filter((g) => g !== SPACE);
    for (let i = 0; i < this.slots.count; i++) this.slots.glyph[i] = this.mask[i]! > 0.3 ? solid[i % solid.length]! : ink[i % ink.length]!;
    this.shade();
  }

  /** Work out which cells fall inside the big letters. */
  private cut() {
    const f = this.frame!;
    const box = f.stage;
    const lines = this.lines;
    const longest = Math.max(...lines.map((l) => [...l].length), 1);
    this.mask = samplePicture(f.cols, f.rows, (ctx, w, h) => {
      const sx = w / f.w;
      const sy = h / f.h;
      const font = (px: number) => `normal normal ${f.small ? 700 : 760} condensed ${px}px ${FONT}, monospace`;
      ctx.font = font(100);
      const track = f.small ? 0.075 : 0.035;
      const advance = (ctx.measureText('0').width / 100 + track) * longest;
      const boxW = box.right - box.left;
      const pitch = (box.bottom - box.top) / lines.length;
      const px = Math.min(boxW / advance, pitch * 1.28);
      // Tall letters: stretch until the lines fill the space, within reason.
      const stretch = Math.min(2.5, Math.max(1, (pitch * 0.84) / (px * 0.735)));
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'alphabetic';
      ctx.font = font(px);
      ctx.letterSpacing = `${px * track}px`;
      lines.forEach((line, i) => {
        ctx.save();
        ctx.scale(sx, sy);
        ctx.translate(box.left - px * 0.03, box.top + pitch * i + pitch * 0.5 + px * 0.3675 * stretch);
        ctx.scale(1, stretch);
        ctx.fillText(line, 0, 0);
        ctx.restore();
      });
    }).light;
    this.halo = spread(this.mask, f.cols, f.rows);
  }

  private shade(t = 0) {
    const { slots, mask } = this;
    const f = this.frame!;
    for (let i = 0; i < slots.count; i++) {
      const x = slots.x[i]!;
      const y = slots.y[i]!;
      const m = mask[i]!;
      const drift = noise2(x * 0.006 + t * 0.09, y * 0.009 - t * 0.05);
      const page = (0.03 + drift * drift * 0.19) * (1 - 0.8 * smooth(0.02, 0.4, this.halo[i]!));
      // One slow band of light travels through the letters.
      const band = Math.max(0, 1 - Math.abs(((x + y * 0.6) / f.w - ((t * 0.075) % 1.7) + 0.25) * 5));
      const letters = 0.8 + 0.08 * drift + 0.2 * band * band;
      // First visit: the page is there, then the name comes up from the left.
      const on = smooth(0, 0.55, this.age - 0.25 - (x / f.w) * 0.85);
      slots.tone[i] = page + (letters - page) * smooth(0.22, 0.62, m) * on;
      slots.role[i] = INK;
    }
  }

  update(t: number, dt: number) {
    this.age += dt;
    this.shade(t);
  }
}

/** Blur a mask by a few cells in each direction. */
function spread(mask: Float32Array, cols: number, rows: number): Float32Array<ArrayBuffer> {
  const wide = new Float32Array(mask.length);
  const out = new Float32Array(mask.length);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let d = -3; d <= 3; d++) sum += mask[r * cols + Math.min(cols - 1, Math.max(0, c + d))]!;
      wide[r * cols + c] = sum / 7;
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let d = -1; d <= 1; d++) sum += wide[Math.min(rows - 1, Math.max(0, r + d)) * cols + c]!;
      out[r * cols + c] = sum / 3;
    }
  }
  return out;
}
