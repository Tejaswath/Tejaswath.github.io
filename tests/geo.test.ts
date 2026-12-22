import { describe, expect, it } from 'vitest';
import maps from '../src/data/maps.json';
import { inside, project, sunAt, unproject } from '../src/lib/geo';

describe('maps', () => {
  it('goes to the map and back', () => {
    for (const [lon, lat] of [[18.07, 59.33], [11.97, 57.71], [31, 70], [5, 58]] as const) {
      const [a, b] = unproject(...project(lon, lat, 16), 16);
      expect(a).toBeCloseTo(lon, 6);
      expect(b).toBeCloseTo(lat, 6);
    }
  });

  it('puts Swedish cities in Sweden and others outside', () => {
    const hit = (lon: number, lat: number) => inside(maps.sweden, ...project(lon, lat, 16));
    expect(hit(15.62, 58.41)).toBe(true); // Linköping
    expect(hit(14.64, 63.18)).toBe(true); // Östersund
    expect(hit(10.75, 59.91)).toBe(false); // Oslo
    expect(hit(24.94, 60.17)).toBe(false); // Helsinki
  });
});

describe('sun', () => {
  it('stands over the right tropic at the solstices and the equator at the equinox', () => {
    expect(sunAt(Date.UTC(2026, 11, 21, 21)).lat).toBeCloseTo(-23.44, 1);
    expect(sunAt(Date.UTC(2026, 5, 21, 9)).lat).toBeCloseTo(23.44, 1);
    expect(Math.abs(sunAt(Date.UTC(2026, 2, 20, 15)).lat)).toBeLessThan(0.3);
  });

  it('is south of Greenwich around noon', () => {
    // The equation of time moves solar noon by up to 16 minutes, which is 4 degrees.
    for (let month = 0; month < 12; month++) expect(Math.abs(sunAt(Date.UTC(2026, month, 15, 12)).lon)).toBeLessThan(4.3);
  });
});
