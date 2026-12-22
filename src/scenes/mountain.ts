import { glyphOf } from '../field/atlas';
import { clamp, noise2 } from '../lib/noise';
import type { Status } from '../lib/drift';
import { ALARM, FROST, INK, LAMP } from '../nights';
import { put } from './draw';
import { type Frame, type Scene, Slots } from './scene';

const ROCK = [...'.:-=+*#'].map(glyphOf);
const RIPPLE = [...'-~=~_'].map(glyphOf);
const [UP, DOWN, PEAK, FLAT, DOT, WAVE, STAR] = [...'/\\^-.~*'].map(glyphOf) as [number, number, number, number, number, number, number];

/** This month's customers as a mountain, with the customers a model learned from as its reflection. */
export class Mountain implements Scene {
  readonly night = 'oxblood' as const;
  slots = new Slots(0);
  light = 120;
  push = 0.5;
  lit = 0.42;

  private frame: Frame | null = null;
  private now = new Float32Array(0);
  private before = new Float32Array(0);
  private shown = new Float32Array(0);
  private rough = new Float32Array(0);
  /** Pixels per unit of density, set so the customers the model knows always make the same height. */
  private scale = 1;
  private water = 0;
  private status: Status = 'green';
  private values: ArrayLike<number> = [];
  private learned: ArrayLike<number> = [];

  /** The incomes at the left and right edge of the picture. */
  private lo = 0;
  private hi = 1;

  /** `centre` is the income the model expects on average. The mountain stands there. */
  constructor(private centre: number) {}

  set(learned: ArrayLike<number>, values: ArrayLike<number>, status: Status) {
    const same = learned === this.learned;
    this.learned = learned;
    this.values = values;
    this.status = status;
    if (!this.frame) return;
    if (!same) this.measure();
    this.now = this.skyline(values);
  }

  /** Change in value for a drag of this many pixels. */
  perPixel() {
    return this.frame ? (this.hi - this.lo) / this.frame.w : 0;
  }

  layout(f: Frame) {
    this.frame = f;
    this.slots = new Slots(f.cols * f.rows).grid(f);
    // On wide screens the text has the left side, so the mountain stands to the right.
    const span = f.small ? 54000 : 70000;
    this.lo = this.centre - span * (f.small ? 0.5 : 0.7);
    this.hi = this.lo + span;
    this.water = Math.round((f.stage.top + (f.stage.bottom - f.stage.top) * (f.small ? 0.58 : 0.6)) / f.ch) * f.ch;
    this.rough = Float32Array.from({ length: f.cols }, (_, c) => 0.9 + noise2(c * 0.19, 7) * 0.11 + noise2(c * 0.55, 9) * 0.07);
    this.measure();
    this.now = this.skyline(this.values);
    this.shown = Float32Array.from(this.now);
  }

  private measure() {
    this.scale = 1;
    const tall = this.water - this.frame!.stage.top - (this.frame!.small ? 78 : 120);
    this.scale = tall / Math.max(...this.skyline(this.learned), 1e-9);
    this.before = this.skyline(this.learned);
  }

  /** Smooth the values into a skyline, in pixels per column. */
  private skyline(values: ArrayLike<number>): Float32Array<ArrayBuffer> {
    const f = this.frame!;
    const out = new Float32Array(f.cols);
    const width = ((this.hi - this.lo) / 60) * (f.small ? 1.5 : 1.25);
    for (let k = 0; k < values.length; k++) {
      const at = ((values[k]! - this.lo) / (this.hi - this.lo)) * f.cols;
      const reach = ((3 * width) / (this.hi - this.lo)) * f.cols;
      for (let c = Math.max(0, Math.floor(at - reach)); c <= Math.min(f.cols - 1, at + reach); c++) {
        const d = (((c + 0.5 - at) / f.cols) * (this.hi - this.lo)) / width;
        out[c]! += Math.exp(-0.5 * d * d);
      }
    }
    for (let c = 0; c < f.cols; c++) out[c]! *= (this.scale * this.rough[c]!) / Math.max(1, values.length);
    return out;
  }

  update(t: number, dt: number) {
    const f = this.frame!;
    const { slots, now, before, shown, water } = this;
    const ease = 1 - Math.exp(-dt * 9);
    for (let c = 0; c < f.cols; c++) shown[c]! += (now[c]! - shown[c]!) * ease;
    const loud = this.status === 'red' ? 1 : this.status === 'yellow' ? 0.72 : 0;

    for (let r = 0, i = 0; r < f.rows; r++) {
      const y = (r + 0.5) * f.ch;
      for (let c = 0; c < f.cols; c++, i++) {
        slots.role[i] = INK;
        if (y < water) {
          const up = water - y;
          const top = shown[c]!;
          const known = before[c]!;
          const slope = (shown[Math.min(f.cols - 1, c + 1)]! - shown[Math.max(0, c - 1)]!) / (2 * f.cw);
          if (up < top) {
            const edge = top - up < f.ch;
            const extra = up > known + f.ch * 0.6;
            const rock = noise2(c * 0.21 + slope * 0.4, r * 0.34);
            const sun = clamp(0.5 + slope * 0.16 + (rock - 0.5) * 0.9);
            const high = up / Math.max(top, 1);
            slots.glyph[i] = edge ? (slope > 0.9 ? UP : slope < -0.9 ? DOWN : slope > -0.25 && slope < 0.25 ? PEAK : FLAT) : ROCK[Math.round(sun * (ROCK.length - 1))]!;
            slots.tone[i] = edge ? 0.95 : 0.24 + sun * 0.4 + high * 0.14;
            slots.role[i] = extra && loud ? ALARM : LAMP;
            if (extra && loud) slots.tone[i] = Math.max(slots.tone[i]!, 0.5 + loud * 0.3);
          } else if (up < known && known - up < f.ch) {
            // Where the mountain used to end.
            slots.glyph[i] = DOT;
            slots.tone[i] = 0.75;
            slots.role[i] = FROST;
          } else {
            const star = noise2(c * 7.13, r * 9.31);
            slots.glyph[i] = star > 0.93 ? STAR : star > 0.86 ? DOT : 0;
            slots.tone[i] = 0.16 + 0.14 * Math.sin(t * 1.3 + c * 1.7 + r);
          }
        } else {
          const down = y - water;
          const sway = Math.sin(down * 0.085 - t * 1.7) * (0.5 + down * 0.011) + Math.sin(down * 0.21 + t * 1.1) * 0.5;
          const known = before[Math.round(clamp(c + sway, 0, f.cols - 1))]! * 0.74;
          const wave = noise2(c * 0.09 + t * 0.25, r * 0.7 - t * 0.35);
          if (down < known) {
            const edge = known - down < f.ch;
            slots.glyph[i] = RIPPLE[Math.floor(wave * 4.99)]!;
            slots.tone[i] = (edge ? 0.86 : 0.34 + wave * 0.42) * (1 - 0.35 * (down / Math.max(known, 1)));
            slots.role[i] = FROST;
          } else {
            slots.glyph[i] = wave > 0.6 ? WAVE : wave > 0.46 ? FLAT : 0;
            slots.tone[i] = 0.1 + wave * 0.12;
          }
        }
      }
    }
    const row = Math.round(water / f.ch);
    for (let k = 20; k <= 60; k += f.small ? 20 : 10) {
      const text = `${k} 000${k === 60 ? ' kr' : ''}`;
      const col = Math.round((((k * 1000 - this.lo) / (this.hi - this.lo)) * f.w) / f.cw - text.length / 2);
      if (!f.small && col * f.cw < f.text.right + 50) continue;
      put(slots, f, col - 1, row, ` ${text} `, 0.8, INK);
    }
  }
}
