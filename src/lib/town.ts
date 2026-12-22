import { seeded } from './noise';

/** The town is drawn in its own units, 80 wide and 98 tall, and stretched to fit the screen. */
export const TOWN = { w: 80, h: 98, tilt: -0.13 };

export interface Building {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Only in the later photo. */
  isNew: boolean;
}

export interface Tree {
  x: number;
  y: number;
  r: number;
  photo: 'both' | 'before' | 'after';
}

export interface Town {
  buildings: Building[];
  trees: Tree[];
  roads: { x0: number; y0: number; x1: number; y1: number; width: number }[];
}

const ACROSS = [-14, 9, 34, 58, 82];
const DOWN = [-16, 9, 33, 57, 81, 106];
const ROAD = 3.6;

/** Lay out a small town: blocks between roads, each split into lots with a building or some trees. */
export function buildTown(seed = 399): Town {
  const rand = seeded(seed);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const buildings: Building[] = [];
  const trees: Tree[] = [];
  const free: [x: number, y: number, w: number, h: number][] = [];

  for (let i = 0; i < ACROSS.length - 1; i++) {
    for (let j = 0; j < DOWN.length - 1; j++) {
      const x = ACROSS[i]! + ROAD;
      const y = DOWN[j]! + ROAD;
      const w = ACROSS[i + 1]! - x - ROAD / 2;
      const h = DOWN[j + 1]! - y - ROAD / 2;
      const sideways = rand() < 0.5;
      const lots: [number, number, number, number][] = sideways
        ? [[x, y, w, h / 2], [x, y + h / 2, w, h / 2]]
        : [[x, y, w / 2, h], [x + w / 2, y, w / 2, h]];
      for (const lot of lots) {
        const [lx, ly, lw, lh] = lot;
        const seen = lx > -3 && ly > 1 && lx + lw < 84 && ly + lh < 97;
        // New buildings only go where the whole lot is inside the picture.
        const inner = lx > 5 && ly > 8 && lx + lw < 77 && ly + lh < 90;
        if (seen && rand() < (inner ? 0.68 : 0.9)) {
          const bw = Math.max(7.5, lw * between(0.6, 0.82));
          const bh = Math.max(7, lh * between(0.58, 0.8));
          buildings.push({ x: lx + (lw - bw) * between(0.25, 0.75), y: ly + (lh - bh) * between(0.25, 0.75), w: bw, h: bh, isNew: false });
        } else if (inner) free.push(lot);
        else for (let k = 0; k < 2; k++) trees.push({ x: between(lx + 2, lx + lw - 2), y: between(ly + 2, ly + lh - 2), r: between(1.7, 3), photo: 'both' });
      }
    }
  }

  // Build on empty lots, and on a few that used to have trees.
  for (const [lx, ly, lw, lh] of free) {
    const trunk = () => ({ x: between(lx + 2.5, lx + lw - 2.5), y: between(ly + 2.5, ly + lh - 2.5), r: between(1.7, 2.8) });
    const built = buildings.filter((b) => b.isNew).length < 6;
    if (built) {
      const bw = Math.max(7.5, lw * between(0.62, 0.84));
      const bh = Math.max(7, lh * between(0.6, 0.82));
      buildings.push({ x: lx + (lw - bw) / 2, y: ly + (lh - bh) / 2, w: bw, h: bh, isNew: true });
      for (let k = 0; k < 2; k++) trees.push({ ...trunk(), photo: 'before' });
    } else for (let k = 0; k < 3; k++) trees.push({ ...trunk(), photo: k === 0 ? 'after' : 'both' });
  }

  const roads = [
    ...ACROSS.slice(1, -1).map((x) => ({ x0: x + ROAD / 2, y0: -30, x1: x + ROAD / 2, y1: 130, width: ROAD })),
    ...DOWN.slice(1, -1).map((y) => ({ x0: -30, y0: y + ROAD / 2, x1: 110, y1: y + ROAD / 2, width: ROAD })),
  ];
  return { buildings, trees, roads };
}

export interface Score {
  /** Shared area divided by total area, 0 to 1. */
  iou: number;
  found: number;
  wrong: number;
  total: number;
}

/** Intersection over union between the marked buildings and the ones that are really new. */
export function scoreMarks(buildings: Building[], marked: ReadonlySet<number>): Score {
  let shared = 0;
  let either = 0;
  let found = 0;
  let wrong = 0;
  buildings.forEach((b, i) => {
    const area = b.w * b.h;
    const on = marked.has(i);
    if (on && b.isNew) {
      shared += area;
      found++;
    } else if (on) wrong++;
    if (on || b.isNew) either += area;
  });
  return { iou: either ? shared / either : 0, found, wrong, total: buildings.filter((b) => b.isNew).length };
}
