const RAD = Math.PI / 180;
export const EARTH = 6371;

/**
 * Map a place to kilometres on a flat map (transverse Mercator around one meridian), x to the east
 * and y to the south. True to shape in a long, narrow country like Sweden.
 */
export function project(lon: number, lat: number, meridian: number): [x: number, y: number] {
  const l = (lon - meridian) * RAD;
  const p = lat * RAD;
  return [EARTH * Math.atanh(Math.cos(p) * Math.sin(l)), -EARTH * Math.atan2(Math.tan(p), Math.cos(l))];
}

/** Where the sun stands straight overhead, in degrees. Good to about a quarter of a degree. */
export function sunAt(ms: number): { lon: number; lat: number } {
  const d = ms / 86400000 - 10957.5; // Days since noon on 1 January 2000, UTC.
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const right = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD;
  const sidereal = 280.46061837 + 360.98564736629 * d;
  const lon = (((right - sidereal) % 360) + 540) % 360;
  return { lon: lon - 180, lat: Math.asin(Math.sin(e) * Math.sin(l)) / RAD };
}

/** Is a point inside a set of rings? Rings are flat lists: x, y, x, y… */
export function inside(rings: readonly (readonly number[])[], x: number, y: number): boolean {
  let hit = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const yi = ring[i + 1]!;
      const yj = ring[j + 1]!;
      if (yi > y !== yj > y && x < ((ring[j]! - ring[i]!) * (y - yi)) / (yj - yi) + ring[i]!) hit = !hit;
    }
  }
  return hit;
}

/** The way back from `project`. */
export function unproject(x: number, y: number, meridian: number): [lon: number, lat: number] {
  const d = -y / EARTH;
  return [meridian + Math.atan2(Math.sinh(x / EARTH), Math.cos(d)) / RAD, Math.asin(Math.sin(d) / Math.cosh(x / EARTH)) / RAD];
}
