import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manual } from '../src/data/manual';
import buildings from '../src/data/new-buildings.json';
import places from '../src/data/places.json';
import { example, kilos, plan, type Reading } from '../src/lib/routing';
import { figure } from '../src/ui/figures';
import { closest, posted } from '../src/ui/lights';

const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('carbon advisor', () => {
  const at = (...r: [Reading['zone'], number][]): Reading[] => r.map(([zone, grams]) => ({ zone, grams }));

  it('follows the project: run here when home is within the limit', () => {
    expect(plan(at(['SE3', 20], ['NO1', 18]), 'SE3', 40)).toEqual({ action: 'run_now_local' });
    expect(plan(at(['SE3', 40], ['NO1', 1]), 'SE3', 40)).toEqual({ action: 'run_now_local' });
  });

  it('suggests the cleanest region that is within the limit', () => {
    expect(plan(at(['SE3', 62], ['NO1', 18]), 'SE3', 40)).toEqual({ action: 'route_to_clean_region', zone: 'NO1', grams: 18 });
    expect(plan(at(['SE3', 62], ['SE1', 39], ['FI', 12], ['NO1', 18]), 'SE3', 40)).toMatchObject({ zone: 'FI' });
  });

  it('asks a manager when nowhere is clean enough, even if somewhere is cleaner', () => {
    expect(plan(at(['SE3', 62], ['SE1', 59]), 'SE3', 40)).toEqual({ action: 'require_manager_decision' });
  });

  it('has example readings that lead to the three outcomes at every limit', () => {
    for (const limit of [20, 40, 80]) {
      expect(plan(example('clean', limit), 'SE3', limit).action).toBe('run_now_local');
      expect(plan(example('route', limit), 'SE3', limit)).toMatchObject({ action: 'route_to_clean_region', zone: 'SE1' });
      expect(plan(example('dirty', limit), 'SE3', limit).action).toBe('require_manager_decision');
    }
  });

  it('gives the same answer as the photo of the real app: 75 g at home, 25 g in SE1, 25 kg saved', () => {
    const readings = example('route', 40);
    const [home, target] = ['SE3', 'SE1'].map((z) => readings.find((r) => r.zone === z)!.grams) as [number, number];
    expect([home, target]).toEqual([75, 25]);
    expect([kilos(home, 500), kilos(target, 500), kilos(home - target, 500)]).toEqual([37.5, 12.5, 25]);
  });
});

describe('picking a light', () => {
  const spots = [{ x: 0, y: 0, front: true }, { x: 10, y: 0, front: true }, { x: 11, y: 0, front: false }];
  it('takes the closest one in reach, never one behind the globe', () => {
    expect(closest(spots, 11, 0, 20)).toBe(1);
    expect(closest(spots, 2, 1, 20)).toBe(0);
    expect(closest(spots, 100, 100, 20)).toBe(-1);
  });

  it('dates the ad from the day of the snapshot', () => {
    expect(posted('2026-12-22', 0)).toBe('22 December');
    expect(posted('2026-12-22', 25)).toBe('27 November');
  });
});

describe('the page', () => {
  it('names the day the lights were collected', () => {
    const day = new Date(`${places.day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    expect(page).toContain(day);
  });

  it('has everything the code looks for', () => {
    const code = fs.readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const wanted = [...code.matchAll(/\$(?:<\w+>)?\('([\w-]+)'\)/g)].map((m) => m[1]!);
    expect(wanted.length).toBeGreaterThan(8);
    for (const id of wanted) expect(page).toContain(`id="${id}"`);
  });

  it('only links to sections and files that exist', () => {
    for (const [, id] of page.matchAll(/href="#([\w-]+)"/g)) expect(page).toContain(`id="${id}"`);
    for (const [, file] of page.matchAll(/(?:href|src)="\/([\w./-]+)"/g)) expect(fs.existsSync(new URL(file!.startsWith('src/') ? `../${file}` : `../public/${file}`, import.meta.url)), file).toBe(true);
  });

  it('has a drawing for every page of the manual, with the part it is about picked out', () => {
    for (const p of manual) expect(figure(p.page), `page ${p.page}`).toContain('class="hot"');
  });

  it('has one outline per building at least', () => {
    expect(buildings.path.split('M').length - 1).toBeGreaterThanOrEqual(buildings.count);
  });
});
