import type { Pointer, Scene } from '../scenes/scene';
import { seeded } from '../lib/noise';
import { WEIGHTS } from './atlas';
import { deal } from './deal';
import { STRIDE } from './renderer';

/** Seconds a character takes to find its new place. */
const FLIGHT = 1.25;
const PUSH_RADIUS = 92;

/** The characters themselves: where each one is, where it's going and how it glows. */
export class Field {
  private n = 0;
  private x = new Float32Array(0);
  private y = new Float32Array(0);
  private vx = new Float32Array(0);
  private vy = new Float32Array(0);
  private slot = new Int32Array(0);
  /** Seconds since take-off. Negative while a character still waits its turn. */
  private age = new Float32Array(0);
  private heat = new Float32Array(0);
  private tone = new Float32Array(0);
  private alpha = new Float32Array(0);
  private floats = new Float32Array(0);
  bytes = new Uint8Array(0);
  private rand = seeded(7);
  scene: Scene | null = null;
  /** Reduced motion: nothing flies or gets pushed, pictures simply change. */
  still = false;

  get size() {
    return this.n;
  }

  /** Make room for n characters. Growing keeps everyone in place; after shrinking, call `place`. */
  resize(n: number) {
    if (n === this.n) return;
    const slots = Int32Array.from({ length: n }, (_, p) => (p < this.n ? this.slot[p]! : p));
    const grow = <T extends Float32Array | Int32Array>(old: T, make: (n: number) => T) => {
      const next = make(n);
      next.set(old.subarray(0, Math.min(old.length, n)) as never);
      return next;
    };
    const f = (k: number) => new Float32Array(k);
    this.x = grow(this.x, f);
    this.y = grow(this.y, f);
    this.vx = grow(this.vx, f);
    this.vy = grow(this.vy, f);
    this.age = grow(this.age, f);
    this.heat = grow(this.heat, f);
    this.tone = grow(this.tone, f);
    this.alpha = grow(this.alpha, f);
    this.slot = slots;
    const buffer = new ArrayBuffer(n * STRIDE);
    this.floats = new Float32Array(buffer);
    this.bytes = new Uint8Array(buffer);
    this.n = n;
  }

  /** Put every character straight into place, without flying. */
  place(scene: Scene) {
    this.scene = scene;
    const s = scene.slots;
    for (let p = 0; p < this.n; p++) {
      this.slot[p] = p;
      this.x[p] = p < s.count ? s.x[p]! : 0;
      this.y[p] = p < s.count ? s.y[p]! : 0;
      this.vx[p] = this.vy[p] = this.heat[p] = 0;
      this.age[p] = FLIGHT;
    }
  }

  /** Change scene. `shift` converts the old section's coordinates into the new one's. */
  fly(scene: Scene, shift: number) {
    this.scene = scene;
    const { n } = this;
    const s = scene.slots;
    const pLit = new Uint8Array(n);
    const sLit = new Uint8Array(n);
    const sx = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.y[i]! += shift;
      pLit[i] = this.alpha[i]! > 0.3 && this.tone[i]! > 0.3 ? 1 : 0;
      if (i < s.count) {
        sx[i] = s.x[i]!;
        sLit[i] = s.glyph[i]! && s.tone[i]! >= scene.lit ? 1 : 0;
      }
    }
    this.slot = deal(this.x, pLit, sx, sLit, this.rand);
    for (let p = 0; p < n; p++) this.age[p] = this.still ? FLIGHT : -(this.rand() * 0.32 + (this.x[p]! / 6000) * 0.5);
  }

  /** Same scene, new picture: only the characters that have to move do. */
  swap() {
    const s = this.scene!.slots;
    const lit = this.scene!.lit;
    const leaving: number[] = [];
    const needed: number[] = [];
    for (let p = 0; p < this.n; p++) {
      const i = this.slot[p]!;
      if (i >= s.count) continue;
      const wants = s.glyph[i]! !== 0 && s.tone[i]! >= lit;
      const has = this.tone[p]! >= lit;
      if (has && !wants) leaving.push(p);
      else if (!has && wants) needed.push(p);
    }
    const byX = (a: number, b: number) => this.x[a]! - this.x[b]!;
    leaving.sort(byX);
    needed.sort(byX);
    const k = Math.min(leaving.length, needed.length);
    for (let j = 0; j < k; j++) {
      const a = leaving[Math.floor((j * leaving.length) / k)]!;
      const b = needed[Math.floor((j * needed.length) / k)]!;
      [this.slot[a], this.slot[b]] = [this.slot[b]!, this.slot[a]!];
      this.age[a] = this.still ? FLIGHT : -this.rand() * 0.18;
      this.age[b] = this.still ? FLIGHT : -this.rand() * 0.18;
    }
  }

  /** A click sends a ring through the characters. */
  knock(x: number, y: number, radius: number) {
    if (this.still) return;
    for (let p = 0; p < this.n; p++) {
      const dx = this.x[p]! - x;
      const dy = this.y[p]! - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 0.01) continue;
      const f = (1 - d / radius) ** 2;
      this.vx[p]! += (dx / d) * f * 1500;
      this.vy[p]! += (dy / d) * f * 1500;
      this.heat[p] = Math.max(this.heat[p]!, f);
    }
  }

  /** Move everything one step and fill the buffer the renderer draws from. Returns how many to draw. */
  step(dt: number, t: number, offset: number, pointer: Pointer): number {
    const scene = this.scene!;
    const s = scene.slots;
    const { x, y, vx, vy, slot, age, heat, tone, alpha, floats, bytes, still } = this;
    const ease = 1 - Math.exp(-dt * 12);
    const fade = 1 - Math.exp(-dt * 8);
    const cool = Math.exp(-dt * 2.4);
    const light2 = scene.light * scene.light;
    const push2 = PUSH_RADIUS * PUSH_RADIUS;
    const flicker = Math.floor(t * 17);
    const weights = WEIGHTS.length;
    let count = 0;

    for (let p = 0; p < this.n; p++) {
      const i = slot[p]!;
      const live = i < s.count;
      let g = live ? s.glyph[i]! : 0;
      let target = live ? s.tone[i]! : 0;
      const shown = g !== 0 && target > 0.004;
      const a = (alpha[p]! += ((shown ? 1 : 0) - alpha[p]!) * fade);
      if (!shown && a < 0.012) {
        if (live) {
          x[p] = s.x[i]!;
          y[p] = s.y[i]!;
        }
        vx[p] = vy[p] = heat[p] = tone[p] = 0;
        age[p] = FLIGHT;
        continue;
      }

      let px = x[p]!;
      let py = y[p]!;
      const tx = live ? s.x[i]! : px;
      const ty = live ? s.y[i]! : py;
      let flying = 0;

      if (still) {
        px = tx;
        py = ty;
      } else if (live && s.fall[i]) {
        // Loose characters drop, bounce once and settle.
        vy[p]! += 2300 * dt;
        vx[p]! += (tx - px) * 9 * dt - vx[p]! * 2.2 * dt;
        px += vx[p]! * dt;
        py += vy[p]! * dt;
        if (py >= ty) {
          py = ty;
          vy[p]! *= -0.22;
          px += (tx - px) * (1 - Math.exp(-dt * 14));
          if (Math.abs(vy[p]!) < 60) vy[p] = 0;
        }
        age[p] = FLIGHT * 0.55;
      } else {
        const since = (age[p]! += dt);
        const u = since <= 0 ? 0 : since >= FLIGHT ? 1 : since / FLIGHT;
        flying = 1 - u;
        const dx = tx - px;
        const dy = ty - py;
        let ax = 0;
        let ay = 0;
        if (since > 0) {
          const k = 7 + 165 * u * u;
          const c = 1.72 * Math.sqrt(k);
          ax = dx * k - vx[p]! * c;
          ay = dy * k - vy[p]! * c;
        }
        if (flying > 0) {
          // Wind, so a change of scene looks like weather and not like a slideshow.
          const w = flying * flying * 1700;
          ax += w * Math.sin(py * 0.011 + t * 2 + (p % 11) * 0.2);
          ay += w * Math.cos(px * 0.009 - t * 1.6 + (p % 13) * 0.2);
        }
        if (pointer.inside && scene.push > 0 && pointer.stir > 0.02) {
          const ex = px - pointer.x;
          const ey = py - pointer.y;
          const d2 = ex * ex + ey * ey;
          if (d2 < push2 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const f = (1 - d / PUSH_RADIUS) ** 2 * 21000 * scene.push * pointer.stir;
            ax += ((ex - ey * 0.55) / d) * f;
            ay += ((ey + ex * 0.55) / d) * f;
          }
        }
        vx[p]! += ax * dt;
        vy[p]! += ay * dt;
        px += vx[p]! * dt;
        py += vy[p]! * dt;
        if (u === 1 && Math.abs(tx - px) + Math.abs(ty - py) < 0.35 && Math.abs(vx[p]!) + Math.abs(vy[p]!) < 9) {
          px = tx;
          py = ty;
          vx[p] = vy[p] = 0;
        }
      }
      x[p] = px;
      y[p] = py;

      let h = heat[p]! * cool;
      if (pointer.inside && scene.light > 0) {
        const ex = px - pointer.x;
        const ey = py - pointer.y;
        const d2 = ex * ex + ey * ey;
        if (d2 < light2) {
          const f = (1 - d2 / light2) ** 1.6;
          target += (1 - target) * f * 0.72;
          if (f * 0.85 > h) h += (f * 0.85 - h) * Math.min(1, dt * 16);
        }
      }
      heat[p] = h;

      const away = Math.abs(tx - px) + Math.abs(ty - py);
      if (away > 7 && !still && !(live && s.fall[i])) {
        // Off its spot, a character loses its letter. It finds it again on landing.
        g = 1 + ((p * 31 + (flicker + (p % 7)) * 17) % 94);
        if (flying > 0) target = Math.max(target, 0.2 + 0.4 * Math.min(1, away / 260));
      }
      const shade = (tone[p]! += (target - tone[p]!) * ease);

      const f = count * 4;
      floats[f] = px;
      floats[f + 1] = py + offset;
      const b = count * STRIDE + 8;
      bytes[b] = g;
      bytes[b + 1] = Math.min(weights - 1, Math.max(0, Math.floor(shade * weights)));
      bytes[b + 2] = Math.min(255, shade * 255);
      bytes[b + 3] = live ? s.role[i]! : 0;
      bytes[b + 4] = Math.min(255, h * 255);
      bytes[b + 5] = a * 255;
      count++;
    }
    return count;
  }
}
