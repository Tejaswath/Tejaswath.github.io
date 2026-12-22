import { LAND } from '../data/land';
import { glyphOf } from '../field/atlas';
import { sunAt } from '../lib/geo';
import { clamp, noise2, smooth } from '../lib/noise';
import { INK, LAMP } from '../nights';
import { put } from './draw';
import { AT_ONCE, type Frame, type Scene, Slots } from './scene';

const RAD = Math.PI / 180;
const GROUND = [...':;=+*%#'].map(glyphOf);
const [DOT, STAR] = [...'.*'].map(glyphOf) as [number, number];

export interface Place {
  name: string;
  lon: number;
  lat: number;
}

type Vec = [x: number, y: number, z: number];
const vec = (lon: number, lat: number): Vec => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];

/** Earth, with day and night where they are right now. */
export class Globe implements Scene {
  readonly night = 'indigo' as const;
  slots = new Slots(0);
  light = 0;
  push = 0;
  lit = 0.42;

  private frame: Frame | null = null;
  private land: Uint8Array;
  private cx = 0;
  private cy = 0;
  radius = 1;
  private lon = 48;
  private lat = 30;
  private spin = 0;
  private goal: Place | null = null;
  private held = false;
  private arcs: Vec[][] = [];

  constructor(private places: Place[]) {
    const bytes = atob(LAND);
    this.land = Uint8Array.from(bytes, (c) => c.charCodeAt(0));
    for (let i = 0; i + 1 < places.length; i++) this.arcs.push(arc(vec(places[i]!.lon, places[i]!.lat), vec(places[i + 1]!.lon, places[i + 1]!.lat)));
  }

  goTo(place: Place) {
    this.goal = place;
    this.spin = 0;
  }

  grab() {
    this.held = true;
    this.goal = null;
    this.spin = 0;
  }

  /** Turn with the pointer, in pixels. */
  turn(dx: number, dy: number, dt: number) {
    const k = 1 / (this.radius * RAD);
    this.lon -= dx * k;
    this.lat = clamp(this.lat + dy * k, -70, 80);
    if (dt > 0) this.spin = clamp((-dx * k) / dt, -240, 240);
  }

  release() {
    this.held = false;
  }

  layout(f: Frame) {
    this.frame = f;
    this.slots = new Slots(f.cols * f.rows).grid(f);
    const { stage } = f;
    const w = stage.right - stage.left;
    const h = stage.bottom - stage.top;
    this.radius = Math.min(w * (f.small ? 0.43 : 0.47), (h - (f.small ? 20 : 130)) / 2);
    this.cx = stage.left + w * (f.small ? 0.5 : 0.52);
    this.cy = stage.top + h / 2 + (f.small ? 0 : 22);
  }

  private isLand(lon: number, lat: number): boolean {
    const row = Math.min(179, Math.max(0, Math.floor(90 - lat)));
    const col = (((Math.floor(lon + 180) % 360) + 360) % 360) + row * 360;
    return (this.land[col >> 3]! & (1 << (col & 7))) !== 0;
  }

  /** Earth coordinates to the view: x right, y up, z towards the reader. */
  private look([x, y, z]: Vec): Vec {
    const a = this.lon * RAD;
    const b = this.lat * RAD;
    const x1 = x * Math.cos(a) - z * Math.sin(a);
    const z1 = x * Math.sin(a) + z * Math.cos(a);
    return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
  }

  update(t: number, dt: number) {
    const f = this.frame!;
    const { slots, cx, cy, radius } = this;
    if (this.goal) {
      const k = 1 - Math.exp(-dt * 2.6);
      const d = ((this.goal.lon - this.lon + 540) % 360) - 180;
      this.lon += d * k;
      this.lat += (clamp(this.goal.lat * 0.8, -50, 55) - this.lat) * k;
    } else if (dt === AT_ONCE) {
      this.spin = 0;
    } else if (!this.held) {
      // Coasts after a throw, then settles into a slow turn.
      this.spin += (3.2 - this.spin) * (1 - Math.exp(-dt * 1.4));
      this.lon += this.spin * dt;
    }
    const sun = sunAt(Date.now());
    const s = this.look(vec(sun.lon, sun.lat));
    const a = this.lon;
    const sinB = Math.sin(this.lat * RAD);
    const cosB = Math.cos(this.lat * RAD);

    for (let i = 0; i < slots.count; i++) {
      const px = (slots.x[i]! - cx) / radius;
      const py = (cy - slots.y[i]!) / radius;
      const r2 = px * px + py * py;
      slots.role[i] = INK;
      if (r2 > 1) {
        const star = noise2(slots.x[i]! * 1.31, slots.y[i]! * 0.93);
        slots.glyph[i] = star > 0.955 ? STAR : star > 0.9 ? DOT : 0;
        slots.tone[i] = 0.18 + 0.14 * Math.sin(t * 1.2 + i);
        continue;
      }
      const pz = Math.sqrt(1 - r2);
      const day = smooth(-0.14, 0.2, px * s[0] + py * s[1] + pz * s[2]);
      const y = py * cosB + pz * sinB;
      const lat = Math.asin(clamp(y, -1, 1)) / RAD;
      const lon = a + Math.atan2(px, pz * cosB - py * sinB) / RAD;
      if (this.isLand(lon, lat)) {
        const w = clamp(0.12 + day * 0.68 + (noise2(lon * 0.35, lat * 0.35) - 0.5) * 0.4);
        slots.glyph[i] = GROUND[Math.round(w * (GROUND.length - 1))]!;
        slots.tone[i] = 0.27 + day * 0.62;
      } else {
        slots.glyph[i] = day > 0.3 || r2 > 0.94 ? DOT : 0;
        slots.tone[i] = r2 > 0.94 ? 0.32 + day * 0.3 : 0.12 + day * 0.14;
      }
    }

    const cell = (v: Vec, lift = 1): number => {
      const c = Math.floor((cx + v[0] * radius * lift) / f.cw);
      const r = Math.floor((cy - v[1] * radius * lift) / f.ch);
      return c < 0 || r < 0 || c >= f.cols || r >= f.rows ? -1 : r * f.cols + c;
    };
    for (const line of this.arcs) {
      line.forEach((p, k) => {
        const v = this.look(p);
        const lift = 1 + 0.16 * Math.sin((k / (line.length - 1)) * Math.PI);
        if (v[2] < 0 && Math.hypot(v[0], v[1]) * lift < 1) return;
        const i = cell(v, lift);
        if (i < 0) return;
        const on = ((k - t * 16) % 12 + 12) % 12 < 3;
        slots.glyph[i] = glyphOf(on ? 'o' : '.');
        slots.tone[i] = on ? 1 : 0.6;
        slots.role[i] = LAMP;
      });
    }
    for (const p of this.places) {
      const v = this.look(vec(p.lon, p.lat));
      if (v[2] < 0.08) continue;
      const i = cell(v);
      if (i < 0) continue;
      const row = Math.floor(i / f.cols);
      const col = i % f.cols;
      const left = col + p.name.length + 4 > f.cols;
      put(slots, f, left ? col - p.name.length - 2 : col - 1, row, left ? ` ${p.name} @ ` : ` @ ${p.name} `, 1, LAMP);
    }
  }
}

/** Points along the shortest way between two places. */
function arc(a: Vec, b: Vec): Vec[] {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const angle = Math.acos(clamp(dot, -1, 1));
  const n = Math.max(12, Math.round(angle * 60));
  return Array.from({ length: n + 1 }, (_, k): Vec => {
    const u = k / n;
    const p = Math.sin((1 - u) * angle) / Math.sin(angle);
    const q = Math.sin(u * angle) / Math.sin(angle);
    return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
  });
}
