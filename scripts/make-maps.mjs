// Turns Natural Earth's country outlines (public domain, through the world-atlas package) into the
// small maps this page draws. Usage: node scripts/make-maps.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { inside, project } from '../src/lib/geo.ts';

const read = (name) => JSON.parse(fs.readFileSync(createRequire(import.meta.url).resolve(`world-atlas/${name}`), 'utf8'));
const world = read('countries-10m.json');
const countries = feature(world, world.objects.countries).features;
const shape = (name) => {
  const g = countries.find((c) => c.properties.name === name).geometry;
  return (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((polygon) => polygon[0]);
};

/** Douglas-Peucker: drop points that bend the line by less than `tolerance` kilometres. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0];
  const [bx, by] = points.at(-1);
  const len = Math.hypot(bx - ax, by - ay);
  let far = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const d = len ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / len : Math.hypot(x - ax, y - ay);
    if (d > far) [far, at] = [d, i];
  }
  return far <= tolerance ? [points[0], points.at(-1)] : [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}
const area = (p) => Math.abs(p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0) / 2);

/** Projected rings in whole kilometres, without islands smaller than `least` square kilometres. */
const rings = (name, meridian, tolerance, least, keep = () => true) =>
  shape(name)
    .filter((ring) => keep(ring[0]))
    .map((ring) => ring.map(([lon, lat]) => project(lon, lat, meridian)))
    .filter((ring) => area(ring) > least)
    .map((ring) => {
      const half = ring.length >> 1; // A closed ring starts and ends at the same point, so simplify it in two halves.
      return [...simplify(ring.slice(0, half + 1), tolerance).slice(0, -1), ...simplify(ring.slice(half), tolerance)].flatMap((p) => p.map(Math.round));
    });

const mainland = ([lon, lat]) => lat < 72 && lon > 3;
const maps = {
  sweden: rings('Sweden', 16, 2.2, 250),
  nordic: Object.fromEntries(['Sweden', 'Norway', 'Finland', 'Denmark'].map((name) => [name, rings(name, 16, 6, 700, mainland)])),
};

// The globe only needs land or water, one bit per degree.
const flat = read('land-110m.json');
const land = feature(flat, flat.objects.land).features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)).map((polygon) => polygon.map((ring) => ring.flat()));
const bits = new Uint8Array((360 * 180) / 8);
for (let row = 0; row < 180; row++) {
  for (let col = 0; col < 360; col++) {
    if (land.some((polygon) => inside(polygon, col - 179.5, 89.5 - row))) bits[(row * 360 + col) >> 3] |= 1 << (col & 7);
  }
}

fs.mkdirSync('src/data', { recursive: true });
fs.writeFileSync('src/data/maps.json', JSON.stringify(maps));
fs.writeFileSync('src/data/land.ts', `/** Land on Earth, one bit per degree, from 180 W and 90 N. Made by scripts/make-maps.mjs from Natural Earth. */\nexport const LAND = '${Buffer.from(bits).toString('base64')}';\n`);
const points = (r) => r.reduce((s, x) => s + x.length / 2, 0);
console.log('Sweden', maps.sweden.length, 'rings', points(maps.sweden), 'points |', Object.entries(maps.nordic).map(([k, v]) => `${k} ${v.length}/${points(v)}`).join(', '), '| maps.json', (fs.statSync('src/data/maps.json').size / 1024).toFixed(1), 'KB, land.ts', (fs.statSync('src/data/land.ts').size / 1024).toFixed(1), 'KB');
