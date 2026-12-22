export const ZONES = ['SE3', 'SE1', 'SE2', 'SE4', 'NO1', 'FI'] as const;
export type Zone = (typeof ZONES)[number];
export const HOME: Zone = 'SE3';

/** Grams of CO2 per kWh in one grid region. */
export interface Reading {
  zone: Zone;
  grams: number;
}

export type Plan =
  | { action: 'run_now_local' }
  | { action: 'route_to_clean_region'; zone: Zone; grams: number }
  | { action: 'require_manager_decision' };

/** The advisor's rule: stay if home is within the limit, otherwise suggest the cleanest region that is. */
export function plan(readings: Reading[], home: Zone, limit: number): Plan {
  const here = readings.find((r) => r.zone === home);
  if (here && here.grams <= limit) return { action: 'run_now_local' };
  const clean = readings.filter((r) => r.zone !== home && r.grams <= limit).sort((a, b) => a.grams - b.grams)[0];
  return clean ? { action: 'route_to_clean_region', ...clean } : { action: 'require_manager_decision' };
}

/** Kilograms of CO2 for a job of this size. */
export const kilos = (grams: number, kwh: number) => (grams * kwh) / 1000;

export type Case = 'clean' | 'route' | 'dirty';

/** The same example readings the project uses when it runs without live data. */
export function example(kind: Case, limit: number): Reading[] {
  return ZONES.map((zone, i) => {
    if (kind === 'clean') return { zone, grams: zone === HOME ? Math.max(1, limit - 15) : limit + 10 + i };
    if (kind === 'dirty') return { zone, grams: limit + 20 + i };
    return { zone, grams: zone === HOME ? limit + 35 : i === 1 ? Math.max(1, limit - 15) : limit + 12 + i };
  });
}
