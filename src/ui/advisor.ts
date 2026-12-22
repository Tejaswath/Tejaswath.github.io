import type { Night } from '../night/night';
import { h } from './dom';

/** The example from the project's own demo mode: two grid regions, with their grams of CO₂ per kWh. */
export const HOME = { name: 'Stockholm', grams: 75, x: -75, y: -345, level: 2 };
export const CLEANER = { name: 'Luleå', grams: 25, x: 135, y: 470, level: 0 };
export const KWH = 500;
const kg = (grams: number) => `${(grams * KWH) / 1000} kg`;

type Choice = 'waiting' | 'move' | 'stay' | 'postpone';
const OPTIONS: [choice: Choice, label: string, result: string][] = [
  ['move', `Move it to ${CLEANER.name}`, `The job runs in ${CLEANER.name} and causes ${kg(CLEANER.grams)} of CO₂ instead of ${kg(HOME.grams)}.`],
  ['stay', `Run it in ${HOME.name}`, `The job runs in ${HOME.name} and causes ${kg(HOME.grams)} of CO₂ instead of ${kg(CLEANER.grams)}.`],
  ['postpone', 'Postpone it', 'The job is postponed. Nothing runs for now.'],
];

/** Three ways to answer the agent, and what each one does on the map. */
export function advisor(root: HTMLElement, map: HTMLElement) {
  let night: Night | null = null;
  let choice: Choice = 'waiting';
  /** How far along its route the job is, from 0 to 1. */
  let along = 0;
  let last = 0;

  const result = h('p', { class: 'verdict', role: 'status' });
  const buttons = OPTIONS.map(([value, label, text]) =>
    h('button', { type: 'button', class: 'option', onclick: () => {
      choice = value;
      result.textContent = text;
      show();
    } }, label),
  );
  root.append(h('div', { class: 'options' }, ...buttons), result);

  const label = ({ name, grams }: typeof HOME) => {
    const text = h('span', {}, name);
    return { text, el: h('p', { class: 'zone' }, text, h('strong', {}, `${grams} g`)) };
  };
  const [home, cleaner] = [label(HOME), label(CLEANER)];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const route = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement;
  const job = h('span', { class: 'job' });
  svg.append(route);
  map.append(svg, home.el, cleaner.el, job);

  const moving = () => choice === 'waiting' || choice === 'move';

  function show() {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(OPTIONS[i]![0] === choice)));
    home.el.classList.toggle('lit', choice === 'stay');
    cleaner.el.classList.toggle('lit', moving());
    map.classList.toggle('postponed', choice === 'postpone');
    if (!night) return;
    night.levels = [0, 0, 0, 0, 0, 0];
    night.levels[HOME.level] = choice === 'stay' ? 1 : 0;
    night.levels[CLEANER.level] = choice === 'move' ? 1 : choice === 'waiting' ? 0.5 : 0;
    night.wake();
  }

  function place(night: Night) {
    const box = map.getBoundingClientRect();
    // The names wait until the camera has arrived.
    map.style.opacity = String(Math.max(0, night.zones * 5 - 4));
    if (box.bottom < 0 || box.top > innerHeight || night.zones < 0.8) return;
    const [from, to] = [HOME, CLEANER].map(({ x, y }) => {
      const s = night.find(x, y, 4);
      return { x: s.x - box.left, y: s.y - box.top };
    }) as [{ x: number; y: number }, { x: number; y: number }];
    home.el.style.transform = `translate(${from.x}px, ${from.y}px) translate(-50%, -50%)`;
    cleaner.el.style.transform = `translate(${to.x}px, ${to.y}px) translate(-50%, -50%)`;

    // Over open water, from beside one name to just below the other.
    const [a, b] = [{ x: from.x + home.text.offsetWidth / 2 + 24, y: from.y - 4 }, { x: to.x + 14, y: to.y + 50 }];
    const bend = { x: Math.max(a.x, b.x) + Math.abs(a.y - b.y) * 0.12, y: (a.y + b.y) / 2 };
    route.setAttribute('d', moving() ? `M${a.x} ${a.y}Q${bend.x} ${bend.y} ${b.x} ${b.y}` : '');

    const now = performance.now();
    const goal = choice === 'move' ? 1 : 0;
    const step = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    along = matchMedia('(prefers-reduced-motion: reduce)').matches ? goal : Math.min(1, Math.max(0, along + Math.sign(goal - along) * Math.min(Math.abs(goal - along), step / 0.9)));
    const t = along * along * (3 - 2 * along);
    const curve = (p: number, q: number, r: number) => (1 - t) ** 2 * p + 2 * (1 - t) * t * q + t * t * r;
    job.style.transform = `translate(${curve(a.x, bend.x, b.x)}px, ${curve(a.y, bend.y, b.y)}px)`;
    if (along !== goal) night.wake();
  }

  show();
  return {
    connect(to: Night) {
      night = to;
      night.follow(place);
      show();
    },
  };
}
