import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manual } from '../src/data/manual';
import map from '../src/data/regions.json';
import { CLEANER, HOME, LIMIT } from '../src/ui/advisor';
import { figure } from '../src/ui/figures';

const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const files = [...page.matchAll(/(?:href|src|srcset)="([^"]+)"/g)].flatMap(([, value]) => value!.split(',').map((part) => part.trim().split(' ')[0]!)).filter((file) => file.startsWith('/') && file !== '/');

describe('the page', () => {
  it('has everything the code looks for', () => {
    const code = fs.readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const wanted = [...code.matchAll(/\$(?:<\w+>)?\('([\w-]+)'\)/g)].map((m) => m[1]!);
    expect(wanted.length).toBeGreaterThan(5);
    for (const id of wanted) expect(page).toContain(`id="${id}"`);
  });

  it('only links to sections and files that exist', () => {
    for (const [, id] of page.matchAll(/href="#([\w-]+)"/g)) expect(page).toContain(`id="${id}"`);
    expect(files.length).toBeGreaterThan(15);
    for (const file of files) expect(fs.existsSync(new URL(file.startsWith('/src/') ? `..${file}` : `../public${file}`, import.meta.url)), file).toBe(true);
  });

  it('loads nothing from other sites', () => {
    for (const [tag] of page.matchAll(/<(?:script|img|source|iframe)\b[^>]*>|<link\b[^>]*rel="(?:stylesheet|icon|preload)"[^>]*>/g)) expect(tag).not.toMatch(/(?:src|srcset|href)="(?:https?:)?\/\//);
  });
});

describe('the demos', () => {
  it('have a drawing for every page of the manual, with the part it is about picked out', () => {
    for (const p of manual) expect(figure(p.page), `page ${p.page}`).toContain('class="hot"');
  });

  it('put each city in its own grid region, or on its coast', () => {
    const kilometresTo = (path: string, [x, y]: [number, number]) => {
      const sides = path.split('z').filter(Boolean).flatMap((ring) => {
        const points = ring.slice(1).split('L').map((p) => p.split(' ').map(Number) as [number, number]);
        return points.map((p, i) => [...p, ...points[(i + 1) % points.length]!] as const);
      });
      // A line going east from a place inside crosses the border an odd number of times.
      const crossed = sides.filter(([ax, ay, bx, by]) => ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax);
      if (crossed.length % 2) return 0;
      return Math.min(...sides.map(([ax, ay, bx, by]) => {
        const along = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
        return Math.hypot(ax + along * (bx - ax) - x, ay + along * (by - ay) - y);
      }));
    };
    const regions = Object.entries(map.regions);
    expect(regions).toHaveLength(6);
    for (const city of [HOME, CLEANER]) expect(regions.filter(([, path]) => kilometresTo(path, city.at as [number, number]) < 10).map(([id]) => id)).toEqual([city.region]);
  });

  it('start with a job that is over the limit and a region that is under it', () => {
    expect(HOME.grams).toBeGreaterThan(LIMIT);
    expect(CLEANER.grams).toBeLessThan(LIMIT);
  });
});
