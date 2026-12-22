import { describe, expect, it } from 'vitest';
import places from '../src/data/places.json';
import { BOX, GLOBE, invert, multiply, onGlobe, project, type Rect, upAt } from '../src/night/math';
import { mixViews, poseAt, type Stop } from '../src/night/path';
import { cameraFor, dawnView, gridView, heroView, horizon, jobsView } from '../src/night/views';

const city = (name: string) => places.cities.find((c) => c[0] === name) as [string, number, number, number];
const SCREENS = { laptop: [1440, 900], monitor: [2560, 1300], phone: [390, 844], small: [360, 640] } as const;

function look(view = heroView(1.6), [width, height]: readonly [number, number] = SCREENS.laptop) {
  const screen = { width, height };
  const { camera, eye } = cameraFor(view, { left: 0, top: 0, ...screen }, screen);
  return { at: (name: string) => project(camera, eye, onGlobe(city(name)[1], city(name)[2], 1), screen), camera, eye, screen };
}

describe('the globe', () => {
  it('touches the flat map in the middle and falls away from it evenly', () => {
    expect(onGlobe(0, 0)).toEqual([0, 0, -0]);
    for (const [x, y] of [[300, 0], [-500, 400], [0, -900]] as const) {
      const p = onGlobe(x, y, 5);
      expect(Math.hypot(p[0], p[1] + GLOBE, p[2])).toBeCloseTo(GLOBE + 5, 6);
      expect(p[1]).toBeLessThan(5);
      expect(Math.hypot(...upAt(p))).toBeCloseTo(1, 9);
    }
  });

  it('undoes its own camera', () => {
    const { camera } = look();
    const same = multiply(camera, invert(camera));
    same.forEach((v, i) => expect(v).toBeCloseTo(i % 5 ? 0 : 1, 3));
  });

  it('hides what is past the horizon', () => {
    const { camera, eye, screen } = look();
    expect(project(camera, eye, onGlobe(0, 2500), screen).front).toBe(false);
    expect(project(camera, eye, onGlobe(0, -2500), screen).front).toBe(false);
  });
});

describe('the views', () => {
  it('keep the three largest cities on every screen, the right way round', () => {
    for (const [width, height] of Object.values(SCREENS)) {
      const { at } = look(heroView(width / height), [width, height]);
      const [stockholm, goteborg, malmo] = ['Stockholm', 'Göteborg', 'Malmö'].map(at) as [ReturnType<typeof at>, ReturnType<typeof at>, ReturnType<typeof at>];
      for (const s of [stockholm, goteborg, malmo]) {
        expect(s.front).toBe(true);
        expect(s.x).toBeGreaterThan(20);
        expect(s.x).toBeLessThan(width - 20);
      }
      expect(stockholm.x).toBeGreaterThan(goteborg.x);
      expect(stockholm.y).toBeLessThan(goteborg.y);
      expect(goteborg.y).toBeLessThan(malmo.y);
    }
  });

  it('know where their horizon is', () => {
    for (const view of [heroView(1.6), jobsView, dawnView(1.6), heroView(0.46), dawnView(0.46)]) {
      const { screen, at } = look(view);
      const y = horizon(view, { left: 0, top: 0, ...screen }, screen);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(at('Stockholm').y);
    }
  });

  it('look straight down on the grid with north at the top', () => {
    const { at } = look(gridView);
    expect(at('Luleå').y).toBeLessThan(at('Stockholm').y);
    expect(at('Stockholm').y).toBeLessThan(at('Malmö').y);
    expect(at('Göteborg').x).toBeLessThan(at('Stockholm').x);
  });

  it('start and end exactly at the views they mix', () => {
    const [a, b] = [heroView(1.6), gridView];
    for (const [t, view] of [[0, a], [1, b]] as const) {
      const got = mixViews(a, b, t);
      [...got.eye, ...got.at, got.fov].forEach((v, i) => expect(v).toBeCloseTo([...view.eye, ...view.at, view.fov][i]!, 6));
    }
  });
});

describe('the camera path', () => {
  const frame: Rect = { left: 0, top: 0, width: 100, height: 100 };
  const stop = (light: number, from: number, to: number): Stop => ({ view: jobsView, frame, light, zones: 0, dawn: 0, from, to });
  const stops = [stop(1, 0, 0), stop(0.3, 500, 900), stop(0.8, 1400, Infinity)];
  const light = (scroll: number) => poseAt(scroll, stops).light;

  it('holds still at a stop and moves between them', () => {
    expect([light(-50), light(0), light(500), light(700), light(900), light(1400), light(99999)]).toEqual([1, 1, 0.3, 0.3, 0.3, 0.8, 0.8]);
    expect(light(250)).toBeCloseTo(0.65);
  });

  it('never jumps', () => {
    for (let y = -20; y < 1600; y++) expect(Math.abs(light(y + 1) - light(y))).toBeLessThan(0.004);
  });
});

describe('the lights', () => {
  it('are all on the map, in a known city, with counts that add up', () => {
    const counts = places.cities.map(() => 0);
    for (const [x, y, c, age, title] of places.roles as [number, number, number, number, string][]) {
      expect(x > BOX.left && x < BOX.right && y > BOX.bottom && y < BOX.top).toBe(true);
      expect(age).toBeGreaterThanOrEqual(-1);
      expect(title.length).toBeGreaterThan(0);
      counts[c]!++;
    }
    expect(counts).toEqual(places.cities.map((c) => c[3]));
    expect(places.roles.length).toBeLessThanOrEqual(places.total);
  });
});
