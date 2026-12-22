import map from '../data/regions.json';
import { h, s } from './dom';

/** The example from the project's own demo mode: two grid regions, with their grams of CO₂ per kWh. */
export const HOME = { name: 'Stockholm', region: 'SE_3', grams: 75, at: map.places.Stockholm };
export const CLEANER = { name: 'Luleå', region: 'SE_1', grams: 25, at: map.places.Lulea };
export const KWH = 500;
export const LIMIT = 40;
const kg = (grams: number) => `${(grams * KWH) / 1000} kg`;

const OPTIONS = [
  ['move', `Move it to ${CLEANER.name}`, `It runs in ${CLEANER.name} and causes ${kg(CLEANER.grams)} of CO₂ instead of ${kg(HOME.grams)}.`],
  ['stay', `Run it in ${HOME.name}`, `It runs in ${HOME.name} and causes ${kg(HOME.grams)} of CO₂ instead of ${kg(CLEANER.grams)}.`],
  ['postpone', 'Postpone it', 'It is postponed. Nothing runs for now.'],
] as const;

/** A job waits in one grid region. Three ways to answer the agent, and what each one does on the map. */
export function advisor(root: HTMLElement) {
  const result = h('p', { class: 'result', role: 'status' }, 'Pick one to see what it means in CO₂.');
  const buttons = OPTIONS.map(([choice, label, text]) =>
    h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
      root.dataset.choice = choice;
      result.textContent = text;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(OPTIONS[i]![0] === choice)));
    } }, label),
  );

  // From one place to the other, over open water.
  const [[x1, y1], [x2, y2]] = [HOME.at, CLEANER.at] as [[number, number], [number, number]];
  const route = `M${x1} ${y1}Q${Math.max(x1, x2) + 150} ${(y1 + y2) / 2} ${x2} ${y2}`;
  const place = ({ name, grams, at: [x, y] }: { name: string; grams: number; at: number[] }, kind: string) =>
    h('p', { class: `place ${kind}`, style: `left:${(x! / map.width) * 100}%;top:${(y! / map.height) * 100}%` }, name, h('strong', {}, `${grams} g`));

  root.dataset.choice = 'none';
  root.append(
    h(
      'div',
      { class: 'map', 'aria-hidden': true },
      s(
        'svg',
        { viewBox: `0 0 ${map.width} ${map.height}` },
        ...Object.entries(map.regions).map(([id, d]) => s('path', { class: `region ${id === HOME.region ? 'home' : id === CLEANER.region ? 'cleaner' : ''}`, d })),
        s('path', { class: 'route', d: route }),
        s('circle', { class: 'job', r: 20, style: `offset-path:path("${route}")` }),
      ),
      place(HOME, ''),
      place(CLEANER, 'cleanest'),
    ),
    h(
      'div',
      { class: 'card' },
      h('p', { class: 'question' }, `A ${KWH} kWh job is waiting in ${HOME.name}.`),
      h('p', {}, `The grid there is at ${HOME.grams} g of CO₂ per kWh. The limit is ${LIMIT} g. ${CLEANER.name} is at ${CLEANER.grams} g.`),
      h('div', { class: 'options' }, ...buttons),
      result,
    ),
  );
}
