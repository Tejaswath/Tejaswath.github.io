import { describe, expect, it } from 'vitest';
import roles from '../src/data/roles.json';
import { ks, psi, shares, statusOf } from '../src/lib/drift';
import { normals, seeded } from '../src/lib/noise';
import { example, kilos, plan, type Reading } from '../src/lib/routing';
import { buildTown, scoreMarks } from '../src/lib/town';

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

  it('turns grams and kilowatt hours into kilograms', () => {
    expect(kilos(75, 100)).toBeCloseTo(7.5);
  });
});

describe('drift', () => {
  it('is zero for identical distributions and never negative', () => {
    const a = [0.1, 0.2, 0.4, 0.2, 0.1];
    expect(psi(a, a)).toBeCloseTo(0);
    expect(psi(a, [0.2, 0.2, 0.2, 0.2, 0.2])).toBeGreaterThan(0);
  });

  it('matches a value worked out by hand', () => {
    // (0.6-0.5)ln(0.6/0.5) + (0.4-0.5)ln(0.4/0.5)
    expect(psi([0.5, 0.5], [0.6, 0.4])).toBeCloseTo(0.1 * Math.log(1.2) - 0.1 * Math.log(0.8), 5);
  });

  it('survives empty bins', () => {
    expect(Number.isFinite(psi([1, 0], [0, 1]))).toBe(true);
  });

  it('uses the limits from the project', () => {
    expect([0.05, 0.1, 0.24, 0.25].map(statusOf)).toEqual(['green', 'yellow', 'yellow', 'red']);
  });

  it('tells a shift from chance', () => {
    const next = normals(seeded(3));
    const a = Array.from({ length: 1500 }, () => next());
    const same = Array.from({ length: 400 }, () => next());
    const moved = same.map((x) => x + 0.6);
    expect(ks(a, same).p).toBeGreaterThan(0.05);
    expect(ks(a, moved).p).toBeLessThan(0.001);
    expect(ks([1, 2, 3], [4, 5, 6]).distance).toBe(1);
  });

  it('puts every value in a bin', () => {
    expect(shares([-5, 0, 5, 10, 99], 0, 10).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
});

describe('roles snapshot', () => {
  it('has the numbers the page talks about', () => {
    const left = (f: (r: (typeof roles.roles)[number]) => boolean) => roles.roles.filter(f).length;
    expect(roles.roles).toHaveLength(593);
    expect(left((r) => !((r[2] as number) & 1))).toBe(458);
    expect(left((r) => !((r[2] as number) & 3))).toBe(270);
    expect(roles.roles.every((r) => (r[0] as number) < roles.cities.length && typeof r[3] === 'string')).toBe(true);
  });
});

describe('town', () => {
  const { buildings } = buildTown();
  const fresh = new Set(buildings.flatMap((b, i) => (b.isNew ? [i] : [])));

  it('has a handful of new buildings among old ones, the same on every visit', () => {
    expect(fresh.size).toBeGreaterThanOrEqual(5);
    expect(buildings.length).toBeGreaterThanOrEqual(16);
    expect(buildTown()).toEqual(buildTown());
  });

  it('never lets buildings overlap', () => {
    buildings.forEach((a, i) =>
      buildings.slice(i + 1).forEach((b) => expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)),
    );
  });

  it('scores marks by shared area over total area', () => {
    expect(scoreMarks(buildings, fresh)).toMatchObject({ iou: 1, wrong: 0, found: fresh.size });
    expect(scoreMarks(buildings, new Set())).toMatchObject({ iou: 0, found: 0 });
    const two = [{ x: 0, y: 0, w: 10, h: 10, isNew: true }, { x: 20, y: 0, w: 10, h: 10, isNew: true }, { x: 40, y: 0, w: 20, h: 10, isNew: false }];
    expect(scoreMarks(two, new Set([0])).iou).toBeCloseTo(0.5);
    expect(scoreMarks(two, new Set([0, 2])).iou).toBeCloseTo(100 / 400);
  });
});
