export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The map is flat: kilometres east (x) and north (y) of 62.5°N 17°E. It is then bent over a globe
 * about half the size of the Earth, which brings the horizon close enough to see.
 */
export const GLOBE = 3400;
export const BOX = { left: -800, right: 850, bottom: -930, top: 900 };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A point on the map, `h` kilometres up, in the space the camera moves in. */
export function onGlobe(x: number, y: number, h = 0): Vec3 {
  const r = Math.hypot(x, y);
  const angle = r / GLOBE;
  const k = r ? (Math.sin(angle) / r) * (GLOBE + h) : 0;
  return [x * k, Math.cos(angle) * (GLOBE + h) - GLOBE, -y * k];
}

/** Which way is up at a point in space. */
export const upAt = (p: Vec3): Vec3 => unit([p[0], p[1] + GLOBE, p[2]]);

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r]! * b[c * 4 + k]!;
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

/** Gauss-Jordan with row swaps. */
export function invert(m: Mat4): Mat4 {
  const a = Array.from(m);
  const out = Array.from({ length: 16 }, (_, i) => (i % 5 ? 0 : 1));
  const swap = (M: number[], p: number, q: number) => {
    for (let c = 0; c < 4; c++) [M[c * 4 + p], M[c * 4 + q]] = [M[c * 4 + q]!, M[c * 4 + p]!];
  };
  for (let c = 0; c < 4; c++) {
    let pivot = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(a[c * 4 + r]!) > Math.abs(a[c * 4 + pivot]!)) pivot = r;
    swap(a, c, pivot);
    swap(out, c, pivot);
    const d = a[c * 4 + c]!;
    for (let k = 0; k < 4; k++) {
      a[k * 4 + c]! /= d;
      out[k * 4 + c]! /= d;
    }
    for (let r = 0; r < 4; r++) {
      if (r === c) continue;
      const f = a[c * 4 + r]!;
      for (let k = 0; k < 4; k++) {
        a[k * 4 + r]! -= f * a[k * 4 + c]!;
        out[k * 4 + r]! -= f * out[k * 4 + c]!;
      }
    }
  }
  return new Float32Array(out);
}

export function lookAt(eye: Vec3, at: Vec3, up: Vec3): Mat4 {
  const z = unit([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]);
  const x = unit(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

const NEAR = 20;
const FAR = 7000;

/** A lens that frames its picture in one part of the screen and lets the scene run on past the edges. */
export function lens(fov: number, frame: Rect, screen: { width: number; height: number }): Mat4 {
  const f = 1 / Math.tan((fov * Math.PI) / 360);
  const x = ((frame.left + frame.width / 2) / screen.width) * 2 - 1;
  const y = 1 - ((frame.top + frame.height / 2) / screen.height) * 2;
  const m = new Float32Array(16);
  m[0] = (f * frame.height) / screen.width;
  m[5] = (f * frame.height) / screen.height;
  m[8] = -x;
  m[9] = -y;
  m[10] = (FAR + NEAR) / (NEAR - FAR);
  m[11] = -1;
  m[14] = (2 * FAR * NEAR) / (NEAR - FAR);
  return m;
}

/** Where a point lands on the screen, in CSS pixels. `front` is false behind the camera or past the horizon. */
export function project(camera: Mat4, eye: Vec3, p: Vec3, screen: { width: number; height: number }) {
  const w = camera[3]! * p[0] + camera[7]! * p[1] + camera[11]! * p[2] + camera[15]!;
  const x = (camera[0]! * p[0] + camera[4]! * p[1] + camera[8]! * p[2] + camera[12]!) / w;
  const y = (camera[1]! * p[0] + camera[5]! * p[1] + camera[9]! * p[2] + camera[13]!) / w;
  const facing = dot(upAt(p), unit([eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]]));
  return { x: ((x + 1) / 2) * screen.width, y: ((1 - y) / 2) * screen.height, front: w > 0 && facing > 0.02 };
}
