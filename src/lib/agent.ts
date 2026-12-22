/** The example from the project's own demo mode: two grid regions, with their grams of CO₂ per kWh, and one job. */
export const HOME = { name: 'Stockholm', grams: 75 };
export const CLEANER = { name: 'Luleå', grams: 25 };
export const KWH = 500;
export const LIMIT = 40;

export type Choice = 'run_local' | 'route' | 'postpone';

/** The project's policy: at or under the limit it just runs. Over it, a manager decides, and moving is only offered to a region within the limit. */
export function policy(limit: number, home = HOME.grams, cleaner = CLEANER.grams): Choice[] {
  if (home <= limit) return [];
  return cleaner <= limit ? ['run_local', 'route', 'postpone'] : ['run_local', 'postpone'];
}

export const kilos = (grams: number) => (grams * KWH) / 1000;
