import maps from '../data/maps.json';
import { glyphOf } from '../field/atlas';
import { samplePicture } from '../field/shapes';
import { inside, project, unproject } from '../lib/geo';
import { clamp, noise2, smooth } from '../lib/noise';
import { HOME, type Reading, type Zone, ZONES } from '../lib/routing';
import { ALARM, INK, LAMP } from '../nights';
import { bounds, put, trace } from './draw';
import { type Frame, type Scene, Slots } from './scene';

const RAMP = [...'.:-=+*#%@'].map(glyphOf);
const BLOCK = { cols: 9, rows: 3 };
const JOB = BLOCK.cols * BLOCK.rows;

/** Where each region's label goes, and the job under it. */
const CENTRE: Record<Zone, [lon: number, lat: number]> = { SE1: [19.4, 67.2], SE2: [15.6, 63.7], SE3: [15.2, 60.1], SE4: [14.6, 56.9], NO1: [10.2, 61.0], FI: [26.6, 63.9] };

export interface GridState {
  readings: Reading[];
  limit: number;
  /** Where the job is, and what it's doing. */
  at: Zone;
  job: 'running' | 'asking' | 'postponed';
  /** The region the agent suggests, while it waits for an answer. */
  target: Zone | null;
}

/** The Nordic grid regions. The heavier the characters, the more carbon in the power. */
export class Nordic implements Scene {
  readonly night = 'ember' as const;
  slots = new Slots(0);
  light = 120;
  push = 0.5;
  lit = 0.42;

  private frame: Frame | null = null;
  private n = 0;
  private zone = new Int8Array(0); // -1 sea, 99 other land, otherwise an index into ZONES
  private shore = new Uint8Array(0);
  private path: number[] = [];
  private spots = new Map<Zone, [x: number, y: number]>();
  private from: Zone = HOME;
  private trip = 1;
  private heat = new Float32Array(ZONES.length);

  constructor(private state: GridState) {}

  show(next: GridState) {
    if (next.at !== this.state.at) {
      this.from = this.state.at;
      this.trip = 0;
    }
    this.state = next;
    if (this.frame) this.route();
  }

  layout(f: Frame) {
    this.frame = f;
    this.n = f.cols * f.rows;
    this.slots = new Slots(this.n + JOB).grid(f);
    const { stage } = f;
    const top = stage.top + (f.small ? 10 : 84);
    const w = stage.right - stage.left;
    const rings = Object.values(maps.nordic).flat();
    const b = bounds(rings);
    const scale = Math.min((stage.bottom - top - (f.small ? 8 : 40)) / (b.y1 - b.y0), (w - (f.small ? 16 : 0)) / (b.x1 - b.x0));
    const x0 = stage.left + (w - (b.x1 - b.x0) * scale) / 2;
    const y0 = top + (stage.bottom - top - (b.y1 - b.y0) * scale) / 2;
    const to = (x: number, y: number): [number, number] => [x0 + (x - b.x0) * scale, y0 + (y - b.y0) * scale];

    const pic = samplePicture(f.cols, f.rows, (ctx, pw, ph) => {
      ctx.scale(pw / f.w, ph / f.h);
      ctx.lineJoin = 'round';
      ctx.lineWidth = f.cw * 0.5;
      Object.values(maps.nordic).forEach((shape) => {
        trace(ctx, shape, to);
        ctx.fillStyle = 'rgb(0,255,0)';
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgb(255,0,0)';
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      });
    });
    this.zone = new Int8Array(this.n).fill(-1);
    this.shore = new Uint8Array(this.n);
    for (let i = 0; i < this.n; i++) {
      if (pic.green[i]! > 0.3) {
        const x = (this.slots.x[i]! - x0) / scale + b.x0;
        const y = (this.slots.y[i]! - y0) / scale + b.y0;
        const country = Object.entries(maps.nordic).find(([, shape]) => inside(shape, x, y))?.[0];
        if (country) this.zone[i] = regionOf(country, ...unproject(x, y, 16));
      }
      if (pic.light[i]! > 0.13) this.shore[i] = f.matcher.match(pic.patch, i * 6);
    }
    // A dark seam between neighbouring regions.
    const seam: number[] = [];
    for (let i = 0; i < this.n - f.cols - 1; i++) {
      const z = this.zone[i]!;
      if (z >= 0 && [i + 1, i + f.cols].some((j) => this.zone[j]! >= 0 && this.zone[j] !== z)) seam.push(i);
    }
    for (const i of seam) this.zone[i] = -2;

    for (const z of ZONES) this.spots.set(z, to(...project(...CENTRE[z], 16)));
    this.route();
  }

  /** The dotted line from home to the region the agent suggests. */
  private route() {
    const f = this.frame!;
    this.path = [];
    if (!this.state.target) return;
    const [ax, ay] = this.place(HOME);
    const [bx, by] = this.place(this.state.target);
    const bend = (by < ay ? 1 : -1) * Math.hypot(bx - ax, by - ay) * 0.42;
    for (let k = 0; k <= 220; k++) {
      const u = k / 220;
      const x = ax + (bx - ax) * u + Math.sin(u * Math.PI) * bend;
      const y = ay + (by - ay) * u;
      const i = Math.floor(y / f.ch) * f.cols + Math.floor(x / f.cw);
      if (this.path.at(-1) !== i && i >= 0 && i < this.n) this.path.push(i);
    }
  }

  /** Centre of the job when it's in a region. */
  private place(z: Zone): [number, number] {
    const [x, y] = this.spots.get(z)!;
    return [x, y + this.frame!.ch * 3.5];
  }

  update(t: number, dt: number) {
    const f = this.frame!;
    const { slots, zone, shore, state, heat } = this;
    ZONES.forEach((z, k) => {
      const grams = state.readings.find((r) => r.zone === z)?.grams ?? 0;
      heat[k]! += (grams - heat[k]!) * (1 - Math.exp(-dt * 5));
    });
    for (let i = 0; i < this.n; i++) {
      const z = zone[i]!;
      const x = slots.x[i]!;
      const y = slots.y[i]!;
      slots.role[i] = INK;
      if (z === -1) {
        slots.glyph[i] = shore[i]!;
        slots.tone[i] = shore[i] ? 0.26 : 0;
      } else if (z === -2) {
        slots.glyph[i] = 0;
      } else if (z === 99) {
        slots.glyph[i] = shore[i] || RAMP[0]!;
        slots.tone[i] = shore[i] ? 0.26 : 0.13;
      } else {
        const drift = noise2(x * 0.024 + t * 0.16, y * 0.03 - t * 0.1);
        const w = clamp(heat[z]! / 105 + (drift - 0.5) * 0.2);
        slots.glyph[i] = RAMP[Math.round(w * (RAMP.length - 1))]!;
        slots.tone[i] = 0.26 + w * 0.5;
        slots.role[i] = heat[z]! > state.limit ? ALARM : INK;
      }
    }

    const asking = state.job === 'asking';
    if (asking) {
      this.path.forEach((i, k) => {
        const on = (k - t * 11) % 7;
        const lit = (on < 0 ? on + 7 : on) < 3;
        slots.glyph[i] = glyphOf(lit ? 'o' : '.');
        slots.tone[i] = lit ? 0.95 : 0.5;
        slots.role[i] = LAMP;
      });
    }

    for (const z of ZONES) {
      const [x, y] = this.spots.get(z)!;
      const text = `${z} ${state.readings.find((r) => r.zone === z)?.grams ?? ''}`;
      const col = Math.round(x / f.cw - text.length / 2);
      const row = Math.floor(y / f.ch);
      for (const dr of [-1, 0, 1]) put(slots, f, col - 1, row + dr, ' '.repeat(text.length + 2), 0, INK);
      put(slots, f, col, row, text, 1, INK);
    }

    this.trip = Math.min(1, this.trip + dt / 1.9);
    const [ax, ay] = this.place(this.from);
    const [bx, by] = this.place(state.at);
    const bend = (by < ay ? 1 : -1) * Math.hypot(bx - ax, by - ay) * 0.42;
    for (let k = 0; k < JOB; k++) {
      const s = this.n + k;
      const c = k % BLOCK.cols;
      const r = Math.floor(k / BLOCK.cols);
      // Characters leave one after another and arrive in the same order.
      const u = smooth(0, 1, clamp(this.trip * 1.5 - (c / BLOCK.cols) * 0.5));
      slots.x[s] = ax + (bx - ax) * u + Math.sin(u * Math.PI) * bend + (c - (BLOCK.cols - 1) / 2) * f.cw;
      slots.y[s] = ay + (by - ay) * u + (r - (BLOCK.rows - 1) / 2) * f.ch;
      const beat = Math.floor(t * 7 + k * 1.7) % 3;
      slots.glyph[s] = glyphOf(state.job === 'postponed' ? 'z' : state.job === 'asking' ? '?' : '#%@'[beat]!);
      slots.tone[s] = state.job === 'postponed' ? 0.55 : asking ? 0.78 + 0.22 * Math.sin(t * 4) : 1;
      slots.role[s] = LAMP;
      // Keep the map from showing through the job.
      const i = Math.floor(slots.y[s]! / f.ch) * f.cols + Math.floor(slots.x[s]! / f.cw);
      if (i >= 0 && i < this.n) slots.glyph[i] = 0;
    }
  }
}

/** Rough borders, by latitude, the same way the project's own map does it. */
function regionOf(country: string, lon: number, lat: number): number {
  const index = (z: Zone) => ZONES.indexOf(z);
  if (country === 'Finland') return index('FI');
  if (country === 'Sweden') return index(lat >= 65.5 ? 'SE1' : lat >= 61.5 ? 'SE2' : lat >= 57.5 ? 'SE3' : 'SE4');
  if (country === 'Norway' && lat < 62 && lon > 8.2) return index('NO1');
  return 99;
}
