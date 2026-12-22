import { glyphOf } from '../field/atlas';
import { samplePicture, type Sampled } from '../field/shapes';
import { noise2 } from '../lib/noise';
import { buildTown, TOWN } from '../lib/town';
import { ALARM, FROST, INK, LAMP } from '../nights';
import { type Frame, type Scene, Slots } from './scene';

const GRASS = [...".,'`., "].map(glyphOf);

/** A made-up town from above, twice. The earlier photo is on the left of the line, the later one on the right. */
export class TownScene implements Scene {
  readonly night = 'moss' as const;
  slots = new Slots(0);
  light = 0;
  push = 0;
  lit = 0.45;
  readonly town = buildTown();

  private frame: Frame | null = null;
  private glyph: [Uint8Array, Uint8Array] = [new Uint8Array(0), new Uint8Array(0)];
  private tone: [Float32Array, Float32Array] = [new Float32Array(0), new Float32Array(0)];
  private roof: [Uint8Array, Uint8Array] = [new Uint8Array(0), new Uint8Array(0)];
  private inside = new Uint8Array(0);
  /** Which building covers a cell, plus one. */
  private owner = new Uint8Array(0);
  private rim: { i: number; g: number; b: number }[] = [];
  private split = 0.5;
  private shown = 0.5;
  private marked: ReadonlySet<number> = new Set();
  private answer = false;
  private focus = -1;

  /** How far across the line stands, 0 to 1. */
  slide(split: number) {
    this.split = split;
  }

  mark(marked: ReadonlySet<number>, answer: boolean, focus = -1) {
    this.marked = marked;
    this.answer = answer;
    this.focus = focus;
  }

  /** Position across the town for a point on screen, 0 to 1. */
  across(x: number): number {
    const b = this.box();
    return Math.min(1, Math.max(0, (x - b.left) / (b.right - b.left)));
  }

  lineX(): number {
    const b = this.box();
    return b.left + (b.right - b.left) * this.split;
  }

  /** The building at a point, or -1. */
  at(x: number, y: number): number {
    const f = this.frame;
    if (!f) return -1;
    const c = Math.floor(x / f.cw);
    const r = Math.floor(y / f.ch);
    if (c < 0 || r < 0 || c >= f.cols || r >= f.rows) return -1;
    return this.owner[r * f.cols + c]! - 1;
  }

  private box() {
    const f = this.frame;
    if (!f) return { left: 0, right: 1, top: 0, bottom: 1 };
    const { stage } = f;
    return f.small ? { left: stage.left + 8, right: stage.right - 8, top: stage.top + 6, bottom: stage.bottom - 6 } : { left: stage.left - 10, right: stage.right - 20, top: stage.top + 84, bottom: stage.bottom - 44 };
  }

  layout(f: Frame) {
    this.frame = f;
    const n = f.cols * f.rows;
    this.slots = new Slots(n).grid(f);
    const box = this.box();
    const photos = (['before', 'after'] as const).map((photo) => samplePicture(f.cols, f.rows, (ctx, w, h) => this.paint(ctx, w, h, photo)));
    this.glyph = [new Uint8Array(n), new Uint8Array(n)];
    this.tone = [new Float32Array(n), new Float32Array(n)];
    this.roof = [new Uint8Array(n), new Uint8Array(n)];
    this.inside = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = this.slots.x[i]!;
      const y = this.slots.y[i]!;
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
      this.inside[i] = 1;
      photos.forEach((pic: Sampled, p) => {
        const light = pic.light[i]!;
        this.roof[p]![i] = pic.green[i]! > 0.4 ? 1 : 0;
        if (light > 0.075) {
          this.glyph[p]![i] = f.matcher.match(pic.patch, i * 6);
          this.tone[p]![i] = pic.green[i]! > 0.4 ? 0.3 + light * 0.68 : 0.12 + light * 0.72;
        } else if (pic.blue[i]! < 0.4) {
          const turf = noise2(x * 0.05 + p * 40, y * 0.045);
          this.glyph[p]![i] = GRASS[Math.floor(turf * 6.99)]!;
          this.tone[p]![i] = (p ? 0.1 : 0.14) + turf * 0.1;
        }
      });
    }
    this.owner = this.owners(f);
    this.rim = this.rims(f);
    this.shown = this.split;
  }

  /** Apply the town's position, size and tilt to a canvas. */
  private pose(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const f = this.frame!;
    const box = this.box();
    ctx.scale(w / f.w, h / f.h);
    ctx.beginPath();
    ctx.rect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    ctx.clip();
    ctx.translate(box.left, box.top);
    ctx.scale((box.right - box.left) / TOWN.w, (box.bottom - box.top) / TOWN.h);
    ctx.translate(TOWN.w / 2, TOWN.h / 2);
    ctx.rotate(TOWN.tilt);
    ctx.translate(-TOWN.w / 2, -TOWN.h / 2);
  }

  /** Red is brightness, green marks roofs, blue marks shadows. */
  private paint(ctx: CanvasRenderingContext2D, w: number, h: number, photo: 'before' | 'after') {
    this.pose(ctx, w, h);
    const later = photo === 'after';
    ctx.lineCap = 'butt';
    for (const r of this.town.roads) {
      ctx.strokeStyle = 'rgb(104,0,0)';
      ctx.lineWidth = r.width;
      ctx.beginPath();
      ctx.moveTo(r.x0, r.y0);
      ctx.lineTo(r.x1, r.y1);
      ctx.stroke();
    }
    const here = this.town.buildings.filter((b) => later || !b.isNew);
    const trees = this.town.trees.filter((t) => t.photo === 'both' || t.photo === photo);
    // The two photos were taken at different times of day, so the shadows differ.
    const [sx, sy] = later ? [2.6, 1.6] : [1.2, 2.4];
    ctx.fillStyle = 'rgb(0,0,255)';
    for (const b of here) ctx.fillRect(b.x + sx * 0.4, b.y + sy * 0.4, b.w + sx * 0.7, b.h + sy * 0.7);
    for (const t of trees) {
      ctx.fillStyle = 'rgb(70,0,0)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'rgb(128,0,0)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.3, t.r * 0.5, 0, 7);
      ctx.fill();
    }
    for (const b of here) {
      const long = b.w >= b.h;
      ctx.fillStyle = 'rgb(236,255,0)';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgb(118,255,0)';
      if (long) ctx.fillRect(b.x, b.y + b.h / 2, b.w, b.h / 2);
      else ctx.fillRect(b.x + b.w / 2, b.y, b.w / 2, b.h);
    }
  }

  /** Work out which building, if any, covers the middle of each cell. */
  private owners(f: Frame): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(f.cols * f.rows);
    const box = this.box();
    const cos = Math.cos(TOWN.tilt);
    const sin = Math.sin(TOWN.tilt);
    for (let i = 0; i < out.length; i++) {
      if (!this.inside[i]) continue;
      // The same steps as `pose`, backwards.
      const u = ((this.slots.x[i]! - box.left) / (box.right - box.left) - 0.5) * TOWN.w;
      const v = ((this.slots.y[i]! - box.top) / (box.bottom - box.top) - 0.5) * TOWN.h;
      const x = u * cos + v * sin + TOWN.w / 2;
      const y = v * cos - u * sin + TOWN.h / 2;
      out[i] = this.town.buildings.findIndex((b) => x > b.x - 0.3 && x < b.x + b.w + 0.3 && y > b.y - 0.3 && y < b.y + b.h + 0.3) + 1;
    }
    return out;
  }

  /** The cells just outside each building, with the line character that fits there. */
  private rims(f: Frame) {
    const out: { i: number; g: number; b: number }[] = [];
    const [bar, dash, corner] = ['|', '-', '+'].map(glyphOf) as [number, number, number];
    this.town.buildings.forEach((_, b) => {
      const own = (i: number) => this.owner[i] === b + 1;
      for (let r = 1; r < f.rows - 1; r++) {
        for (let c = 1; c < f.cols - 1; c++) {
          const i = r * f.cols + c;
          if (own(i)) continue;
          const side = own(i - 1) || own(i + 1);
          const flat = own(i - f.cols) || own(i + f.cols);
          const near = own(i - f.cols - 1) || own(i - f.cols + 1) || own(i + f.cols - 1) || own(i + f.cols + 1);
          if (side || flat || near) out.push({ i, b, g: side && flat ? corner : flat ? dash : side ? bar : corner });
        }
      }
    });
    return out;
  }

  update(t: number, dt: number) {
    const f = this.frame!;
    const { slots } = this;
    this.shown += (this.split - this.shown) * (1 - Math.exp(-dt * 18));
    const box = this.box();
    const line = Math.min(Math.floor(box.right / f.cw - 1), Math.max(Math.ceil(box.left / f.cw), Math.round((box.left + (box.right - box.left) * this.shown) / f.cw - 0.5)));
    const mid = Math.round((box.top + box.bottom) / 2 / f.ch);
    for (let r = 0, i = 0; r < f.rows; r++) {
      for (let c = 0; c < f.cols; c++, i++) {
        if (!this.inside[i]) {
          slots.glyph[i] = 0;
          slots.tone[i] = 0;
          continue;
        }
        if (c === line) {
          slots.glyph[i] = glyphOf('|');
          slots.tone[i] = 1;
          slots.role[i] = INK;
          continue;
        }
        const p = c > line ? 1 : 0;
        slots.glyph[i] = this.glyph[p]![i]!;
        slots.tone[i] = this.tone[p]![i]!;
        slots.role[i] = this.roof[p]![i] ? (p ? LAMP : FROST) : INK;
      }
    }
    for (const [d, ch] of [[-1, '<'], [1, '>']] as const) {
      const i = mid * f.cols + line + d;
      if (i < 0 || i >= slots.count) continue;
      slots.glyph[i] = glyphOf(ch);
      slots.tone[i] = 1;
      slots.role[i] = INK;
    }
    for (const { i, g, b } of this.rim) {
      const on = this.marked.has(b);
      const missed = this.answer && this.town.buildings[b]!.isNew && !on;
      const wrong = this.answer && !this.town.buildings[b]!.isNew && on;
      if (!on && !missed && b !== this.focus) continue;
      if (!this.inside[i]) continue;
      slots.glyph[i] = g;
      slots.tone[i] = missed ? 0.75 + 0.25 * Math.sin(t * 5) : on ? 1 : 0.6;
      slots.role[i] = missed || wrong ? ALARM : INK;
    }
  }
}
