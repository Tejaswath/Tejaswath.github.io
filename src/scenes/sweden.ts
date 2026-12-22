import maps from '../data/maps.json';
import { glyphOf } from '../field/atlas';
import { samplePicture } from '../field/shapes';
import { project } from '../lib/geo';
import { noise2 } from '../lib/noise';
import { INK, LAMP } from '../nights';
import { bounds, put, trace } from './draw';
import { type Frame, type Scene, Slots } from './scene';

/** City (-1 = none given), age in days (-1 = no date), flags, title. */
export type Role = readonly [city: number, age: number, flags: number, title: string];
export const SENIOR = 1;
export const SWEDISH = 2;
export const JUNIOR = 4;

export interface Roles {
  day: string;
  cities: [name: string, lon: number, lat: number][];
  roles: Role[];
}

/** Newer ads are heavier. */
function weigh(age: number): [ch: string, tone: number] {
  if (age < 0) return ['?', 0.5];
  if (age <= 3) return ['@', 1];
  if (age <= 7) return ['#', 0.9];
  if (age <= 14) return ['%', 0.8];
  if (age <= 30) return ['*', 0.68];
  if (age <= 90) return ['+', 0.56];
  return ['-', 0.48];
}

const LABELS: [city: string, side: 1 | -1][] = [['Stockholm', 1], ['Göteborg', -1], ['Malmö', -1], ['Luleå', 1], ['Umeå', 1], ['Sundsvall', 1], ['Östersund', -1], ['Karlskrona', 1], ['Uppsala', 1]];
const GROUND = ['.', "'", '`', ',', '.', '.'].map(glyphOf);

/** Sweden, drawn with one character for every open software role. */
export class Sweden implements Scene {
  readonly night = 'pine' as const;
  slots = new Slots(0);
  light = 90;
  push = 0;
  lit = 0.45;

  private frame: Frame | null = null;
  private data: Roles | null = null;
  private n = 0;
  private home = new Int32Array(0);
  private gone: Uint8Array = new Uint8Array(0);
  private land = new Uint8Array(0);
  private landTone = new Float32Array(0);
  private labels: { text: string; city: number; col: number; row: number; side: 1 | -1 }[] = [];
  private marked = -1;

  load(data: Roles) {
    this.data = data;
    this.gone = new Uint8Array(data.roles.length);
  }

  layout(f: Frame) {
    this.frame = f;
    this.n = f.cols * f.rows;
    const roles = this.data?.roles ?? [];
    this.slots = new Slots(this.n + roles.length).grid(f);
    const { stage } = f;
    const top = stage.top + (f.small ? 12 : 92);
    const height = (stage.bottom - top) * (f.small ? 0.84 : 0.87);
    const b = bounds(maps.sweden);
    const scale = Math.min(height / (b.y1 - b.y0), ((stage.right - stage.left) * 0.62) / (b.x1 - b.x0));
    const x0 = stage.left + (stage.right - stage.left) * (f.small ? 0.42 : 0.4) - ((b.x1 - b.x0) * scale) / 2;
    const to = (x: number, y: number): [number, number] => [x0 + (x - b.x0) * scale, top + (y - b.y0) * scale];

    const pic = samplePicture(f.cols, f.rows, (ctx, w, h) => {
      ctx.scale(w / f.w, h / f.h);
      trace(ctx, maps.sweden, to);
      ctx.fillStyle = 'rgb(0,255,0)';
      ctx.fill();
      ctx.strokeStyle = 'rgb(255,255,0)';
      ctx.lineWidth = f.cw * 0.62;
      ctx.lineJoin = 'round';
      ctx.stroke();
    });
    this.land = new Uint8Array(this.n);
    this.landTone = new Float32Array(this.n);
    const dry = (i: number) => pic.green[i]! > 0.35;
    for (let i = 0; i < this.n; i++) {
      if (pic.light[i]! > 0.1) {
        this.land[i] = f.matcher.match(pic.patch, i * 6);
        this.landTone[i] = 0.2 + pic.light[i]! * 0.34;
      } else if (dry(i)) {
        const n = noise2((i % f.cols) * 0.33, Math.floor(i / f.cols) * 0.6);
        this.land[i] = GROUND[Math.floor(n * 5.99)]!;
        this.landTone[i] = 0.1 + n * 0.12;
      }
    }

    // Give every role a cell near its city. Small cities choose first; big ones spill out to sea.
    this.home = new Int32Array(roles.length).fill(-1);
    const taken = new Uint8Array(this.n);
    const cities = this.data?.cities ?? [];
    const spot = cities.map(([, lon, lat]) => to(...project(lon, lat, 16)));
    const groups = new Map<number, number[]>();
    roles.forEach((r, k) => groups.set(r[0], [...(groups.get(r[0]) ?? []), k]));
    const fresh = (k: number) => (roles[k]![1] < 0 ? 9999 : roles[k]![1]);
    for (const [city, list] of [...groups].sort((a, z) => a[1].length - z[1].length)) {
      list.sort((a, z) => fresh(a) - fresh(z));
      const [cx, cy] = city < 0 ? [stage.left + (f.small ? 34 : 62), top + height * 0.2] : spot[city]!;
      const reach = 40 + Math.sqrt(list.length * f.cw * f.ch) * 1.6;
      const near: [cell: number, cost: number][] = [];
      for (let r = Math.max(0, Math.floor((cy - reach) / f.ch)); r <= Math.min(f.rows - 1, (cy + reach) / f.ch); r++) {
        for (let c = Math.max(1, Math.floor((cx - reach) / f.cw)); c <= Math.min(f.cols - 2, (cx + reach) / f.cw); c++) {
          const i = r * f.cols + c;
          const d = Math.hypot((c + 0.5) * f.cw - cx, ((r + 0.5) * f.ch - cy) * 1.12);
          if (!taken[i]) near.push([i, d * (dry(i) ? 1.45 : 1)]);
        }
      }
      near.sort((a, z) => a[1] - z[1]);
      list.forEach((k, j) => {
        const i = near[j]?.[0];
        if (i === undefined) return;
        this.home[k] = i;
        taken[i] = 1;
      });
    }

    this.labels = [];
    const busy = new Uint8Array(taken);
    const first = f.small ? 1 : Math.ceil(stage.left / f.cw);
    /** Write a city's name in the nearest free spot beside it, a few rows off if the closest row is full. */
    const name = (text: string, city: number, x: number, y: number, side: 1 | -1) => {
      const len = text.length + 4;
      for (const off of [0, 1, -1, 2, -2, 3, 4, 5, 6]) {
        const row = Math.min(f.rows - 1, Math.max(0, Math.floor(y / f.ch) + off));
        const free = (c: number) => c >= first && c < f.cols - 1 && !busy[row * f.cols + c] && !dry(row * f.cols + c);
        let run = 0;
        for (let c = Math.floor(x / f.cw) + side * 2; c >= first && c < f.cols; c += side) {
          run = free(c) ? run + 1 : 0;
          if (run < len + 1) continue;
          const col = side > 0 ? c - len + 1 : c;
          this.labels.push({ text, city, col, row, side });
          for (let k = 0; k < len; k++) busy[row * f.cols + col + k] = 1;
          return;
        }
      }
    };
    if (roles.length) {
      for (const [city, side] of LABELS) {
        const k = cities.findIndex(([n]) => n === city);
        if (k >= 0) name(city, k, spot[k]![0], spot[k]![1], side);
      }
      this.labels.push({ text: 'No city given', city: -1, col: Math.max(1, Math.floor((stage.left + (f.small ? 6 : 14)) / f.cw)), row: Math.floor((top + height * 0.2) / f.ch) - 5, side: 1 });
    }
    this.arrange();
  }

  /** Take these roles off the map. They fall to the bottom of the window. */
  drop(gone: (role: Role) => boolean) {
    this.data?.roles.forEach((r, k) => (this.gone[k] = gone(r) ? 1 : 0));
    if (this.frame) this.arrange();
  }

  /** The role drawn at a point, or -1. */
  at(x: number, y: number): number {
    const f = this.frame;
    if (!f) return -1;
    let best = -1;
    let least = f.cw * 1.7;
    for (let k = 0; k < this.home.length; k++) {
      if (this.home[k]! < 0) continue;
      const d = Math.hypot(this.slots.x[this.n + k]! - x, (this.slots.y[this.n + k]! - y) * 0.7);
      if (d < least) [best, least] = [k, d];
    }
    return best;
  }

  mark(role: number) {
    this.marked = role;
  }

  private arrange() {
    const f = this.frame!;
    const { slots, n, home, gone } = this;
    slots.glyph.fill(0);
    slots.role.fill(INK);
    for (let i = 0; i < n; i++) {
      slots.glyph[i] = this.land[i]!;
      slots.tone[i] = this.landTone[i]!;
    }
    const roles = this.data?.roles ?? [];
    const left = new Map<number, number>();
    const pile = new Uint16Array(f.cols);
    const order = roles.map((_, k) => k).sort((a, b) => (home[a]! % f.cols) - (home[b]! % f.cols));
    for (const k of order) {
      const [city, age, flags] = roles[k]!;
      const s = n + k;
      const cell = home[k]!;
      if (cell < 0) continue;
      const [ch, tone] = weigh(age);
      slots.glyph[s] = glyphOf(ch);
      slots.role[s] = flags & JUNIOR ? LAMP : INK;
      if (!gone[k]) {
        slots.x[s] = slots.x[cell]!;
        slots.y[s] = slots.y[cell]!;
        slots.tone[s] = tone;
        slots.fall[s] = 0;
        slots.glyph[cell] = 0;
        left.set(city, (left.get(city) ?? 0) + 1);
        continue;
      }
      // Land on the pile, rolling down to a lower neighbour like sand.
      let c = cell % f.cols;
      for (let step = 0; step < 90; step++) {
        const low = (side: number) => [1, 2, 3, 4].find((d) => c + side * d > 0 && c + side * d < f.cols - 1 && pile[c + side * d]! < pile[c]!) ?? 99;
        const [l, r] = [low(-1), low(1)];
        if (l === 99 && r === 99) break;
        c += l < r || (l === r && k % 2) ? -l : r;
      }
      slots.x[s] = (c + 0.5) * f.cw;
      slots.y[s] = (f.rows - 1.5 - pile[c]!) * f.ch;
      pile[c]!++;
      slots.tone[s] = 0.34;
      slots.fall[s] = 1;
    }
    for (const l of this.labels) {
      const text = `${l.text} ${left.get(l.city) ?? 0}`;
      put(slots, f, l.side > 0 ? l.col : l.col + l.text.length + 4 - text.length, l.row, text, 0.86, INK);
    }
  }

  update() {
    const roles = this.data?.roles;
    if (!roles || !this.frame) return;
    for (let k = 0; k < roles.length; k++) {
      const s = this.n + k;
      const [, tone] = weigh(roles[k]![1]);
      this.slots.tone[s] = k === this.marked ? 1 : this.gone[k] ? 0.34 : tone;
    }
  }
}
