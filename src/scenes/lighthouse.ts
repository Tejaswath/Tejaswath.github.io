import { glyphOf } from '../field/atlas';
import { samplePicture } from '../field/shapes';
import { clamp, noise2, smooth } from '../lib/noise';
import { ALARM, INK, LAMP } from '../nights';
import { type Frame, type Scene, Slots } from './scene';

const DUST = [0, glyphOf('.'), glyphOf(':'), glyphOf('-')];
const WAVES = ['_', '~', '-', '~', '.', '-'].map(glyphOf);

interface Page {
  x: number;
  y: number;
}

/** A lighthouse in the dark, with the whole manual printed on the sky. Its beam finds the page. */
export class Lighthouse implements Scene {
  readonly night = 'baltic' as const;
  slots = new Slots(0);
  light = 130;
  push = 0.7;
  lit = 0.5;

  private texts: string[];
  private rest = new Float32Array(0);
  private shape = new Uint8Array(0);
  private kind = new Uint8Array(0); // 0 sky, 1 sea, 2 tower and rock
  private paint = new Uint8Array(0);
  private page = new Int16Array(0);
  private angle = new Float32Array(0);
  private far = new Float32Array(0);
  private pages: Page[] = [];
  private lamp: Page = { x: 0, y: 0 };
  private reach = 1;
  private beam = -2.5;
  private spread = 0.13;
  private strength = 1;
  private found: number[] | null = null;
  private glow: Float32Array;

  constructor(passages: { page: number; title: string; text: string }[]) {
    this.texts = passages.map((p) => `${p.page} ${p.title}. ${p.text}`);
    this.glow = new Float32Array(passages.length);
  }

  /** Point the beam at these pages, best first. Null lets it sweep, an empty list finds only sea. */
  show(found: number[] | null) {
    this.found = found;
  }

  layout(f: Frame) {
    const n = f.cols * f.rows;
    this.slots = new Slots(n).grid(f);
    this.rest = new Float32Array(n);
    this.shape = new Uint8Array(n);
    this.kind = new Uint8Array(n);
    this.paint = new Uint8Array(n);
    this.page = new Int16Array(n).fill(-1);
    this.angle = new Float32Array(n);
    this.far = new Float32Array(n);

    const { stage } = f;
    const w = stage.right - stage.left;
    const height = stage.bottom - stage.top;
    const sea = stage.top + height * 0.87;
    const tall = Math.min(height * 0.46, w * 0.95);
    const cx = stage.left + w * (f.small ? 0.76 : 0.72);
    const foot = sea - height * 0.025;
    const half = tall * 0.115;
    this.lamp = { x: cx, y: foot - tall * 0.905 };
    this.reach = Math.hypot(w, height);

    const pic = samplePicture(f.cols, f.rows, (ctx, pw, ph) => {
      ctx.scale(pw / f.w, ph / f.h);
      const at = (u: number) => foot - tall * u;
      const wide = (u: number) => half * (1 - 0.42 * u);
      const poly = (points: [number, number][], fill: string | CanvasGradient) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.fill();
      };
      const band = (u0: number, u1: number, light: number, shade: number, blue: number) => {
        const g = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
        g.addColorStop(0, `rgb(${light},0,${blue})`);
        g.addColorStop(0.42, `rgb(${light * 0.86},0,${blue})`);
        g.addColorStop(1, `rgb(${shade},0,${blue})`);
        poly([[cx - wide(u0), at(u0)], [cx + wide(u0), at(u0)], [cx + wide(u1), at(u1)], [cx - wide(u1), at(u1)]], g);
      };
      // Rock, tower, red band, gallery, lamp room, roof.
      const rock: [number, number][] = [[cx - half * 5.2, sea + 2]];
      for (let i = 0; i <= 26; i++) {
        const u = i / 26;
        rock.push([cx + half * (-5.2 + 9.4 * u), foot + 4 - Math.sin(u * Math.PI) * tall * 0.035 - noise2(i * 0.9, 3) * tall * 0.05 + (1 - Math.sin(u * Math.PI)) * 14]);
      }
      rock.push([cx + half * 4.2, sea + 2]);
      poly(rock, 'rgb(74,0,0)');
      band(0, 0.8, 236, 92, 0);
      band(0.3, 0.52, 150, 62, 255);
      ctx.fillStyle = '#000';
      for (const u of [0.13, 0.4, 0.66]) ctx.fillRect(cx - half * 0.12, at(u) - tall * 0.03, half * 0.24, tall * 0.045);
      ctx.fillStyle = 'rgb(225,0,0)';
      ctx.fillRect(cx - half * 0.98, at(0.825), half * 1.96, tall * 0.026);
      ctx.fillStyle = 'rgb(255,255,0)';
      ctx.fillRect(cx - half * 0.44, at(0.955), half * 0.88, tall * 0.13);
      poly([[cx - half * 0.66, at(0.955)], [cx + half * 0.66, at(0.955)], [cx, at(1.04)]], 'rgb(190,0,0)');
      ctx.fillStyle = 'rgb(200,0,0)';
      ctx.fillRect(cx - 1.6, at(1.1), 3.2, tall * 0.07);
    });

    for (let i = 0; i < n; i++) {
      const x = this.slots.x[i]!;
      const y = this.slots.y[i]!;
      this.angle[i] = Math.atan2(y - this.lamp.y, x - this.lamp.x);
      this.far[i] = Math.hypot(x - this.lamp.x, y - this.lamp.y);
      if (pic.light[i]! > 0.05) {
        this.kind[i] = 2;
        this.shape[i] = f.matcher.match(pic.patch, i * 6);
        this.rest[i] = 0.16 + pic.light[i]! * 0.84;
        this.paint[i] = pic.green[i]! > 0.3 ? LAMP : pic.blue[i]! > 0.45 ? ALARM : INK;
      } else if (y > sea) {
        this.kind[i] = 1;
      }
    }
    this.print(f, sea, [cx - half * 1.7, this.lamp.y - tall * 0.2, cx + half * 1.7]);
  }

  /** Lay the manual out over the sky as small pages, clear of the tower. */
  private print(f: Frame, sea: number, [left, top, right]: [number, number, number]) {
    const { stage } = f;
    const c0 = Math.ceil((stage.left + (f.small ? 10 : 0)) / f.cw);
    const c1 = Math.floor((stage.right - (f.small ? 10 : 0)) / f.cw);
    const r0 = Math.ceil((stage.top + (f.small ? 6 : 76)) / f.ch);
    const r1 = Math.floor((sea - f.ch * 2) / f.ch);
    let spots: [number, number][] = [];
    let bw = 0;
    let bh = 0;
    // Take the largest pages that still fit all of them.
    for (const [tw, th] of [[30, 7], [26, 7], [24, 6], [21, 6], [19, 5], [17, 5], [15, 4], [13, 3], [12, 2]] as const) {
      const across = Math.max(1, Math.floor((c1 - c0 + 3) / (tw + 3)));
      const gap = across > 1 ? (c1 - c0 - across * tw) / (across - 1) : 0;
      spots = [];
      for (let r = r0; r + th <= r1; r += th + 1) {
        for (let k = 0; k < across; k++) {
          const c = Math.round(c0 + k * (tw + gap));
          const clear = (r + th) * f.ch < top || (c + tw) * f.cw < left || c * f.cw > right;
          if (clear) spots.push([c, r]);
        }
      }
      bw = tw;
      bh = th;
      if (spots.length >= this.texts.length) break;
    }
    this.pages = this.texts.map((text, p) => {
      const spot = spots[Math.floor((p * spots.length) / this.texts.length)] ?? spots[p % Math.max(1, spots.length)] ?? [c0, r0];
      const [c, r] = spot;
      wrap(text, bw).slice(0, bh).forEach((line, k) => {
        [...line].forEach((ch, j) => {
          const i = (r + k) * f.cols + c + j;
          if (i < this.slots.count && this.kind[i] === 0) {
            this.page[i] = p;
            this.shape[i] = glyphOf(ch);
          }
        });
      });
      return { x: (c + bw / 2) * f.cw, y: (r + bh / 2) * f.ch };
    });
  }

  update(t: number, dt: number) {
    const { slots, rest, shape, kind, paint, page, angle, far, glow, lamp } = this;
    const best = this.found?.[0];

    let want = -Math.PI / 2 + Math.sin(t * 0.32) * 1.42;
    let wide = 0.13;
    let power = 0.75;
    if (best !== undefined) {
      const p = this.pages[best]!;
      want = Math.atan2(p.y - lamp.y, p.x - lamp.x);
      wide = clamp(80 / Math.max(80, Math.hypot(p.x - lamp.x, p.y - lamp.y)), 0.12, 0.34);
      power = 1;
    } else if (this.found) {
      want = -Math.PI + 0.02 + Math.sin(t * 0.9) * 0.05;
      power = 0.45;
    }
    const ease = 1 - Math.exp(-dt * (this.found ? 4.2 : 1.6));
    this.beam += (want - this.beam) * ease;
    this.spread += (wide - this.spread) * ease;
    this.strength += (power - this.strength) * ease;
    for (let p = 0; p < glow.length; p++) {
      const rank = this.found ? this.found.indexOf(p) : -1;
      glow[p]! += ((rank === 0 ? 1 : rank > 0 ? 0.5 : 0) - glow[p]!) * (1 - Math.exp(-dt * 5));
    }
    const quiet = this.found ? 0.6 : 1;

    for (let i = 0; i < slots.count; i++) {
      const k = kind[i]!;
      if (k === 2) {
        slots.glyph[i] = shape[i]!;
        slots.role[i] = paint[i]!;
        slots.tone[i] = paint[i] === LAMP ? 0.92 + 0.08 * Math.sin(t * 5 + i) : rest[i]!;
        continue;
      }
      const x = slots.x[i]!;
      const y = slots.y[i]!;
      if (k === 1) {
        const roll = noise2(x * 0.016 + t * 0.32, y * 0.09 - t * 0.12);
        const crest = noise2(x * 0.05 - t * 0.5, y * 0.22 + t * 0.2);
        const under = Math.max(0, 1 - Math.abs(x - lamp.x) / (26 + (y - lamp.y) * 0.07));
        const shine = under * smooth(0.42, 0.75, crest);
        slots.glyph[i] = WAVES[Math.floor((roll * 0.6 + crest * 0.4) * 5.99)]!;
        slots.tone[i] = 0.1 + roll * roll * 0.26 + shine * 0.6;
        slots.role[i] = shine > 0.25 ? LAMP : INK;
        continue;
      }
      let off = Math.abs(angle[i]! - this.beam);
      if (off > Math.PI) off = 2 * Math.PI - off;
      const cone = Math.exp(-((off / this.spread) ** 2)) * this.strength * (1 - 0.55 * Math.min(1, far[i]! / this.reach));
      const p = page[i]!;
      if (p < 0) {
        const dust = cone * (0.55 + 0.45 * noise2(x * 0.03 - t * 0.6, y * 0.05));
        slots.glyph[i] = DUST[dust < 0.14 ? 0 : dust < 0.42 ? 1 : dust < 0.68 ? 2 : 3]!;
        slots.tone[i] = dust * 0.62;
        slots.role[i] = LAMP;
        continue;
      }
      const g = glow[p]!;
      slots.glyph[i] = shape[i]!;
      slots.tone[i] = Math.max(0.13 * quiet + 0.05 * noise2(x * 0.01, y * 0.01 + t * 0.1), cone * 0.75, g * 0.95);
      slots.role[i] = cone > 0.2 || g > 0.2 ? LAMP : INK;
    }
  }
}

/** Break text into lines of at most `width` characters. */
export function wrap(text: string, width: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1]!;
    if (last && last.length + 1 + word.length > width) lines.push(word.slice(0, width));
    else lines[lines.length - 1] = last ? `${last} ${word}` : word.slice(0, width);
  }
  return lines;
}
