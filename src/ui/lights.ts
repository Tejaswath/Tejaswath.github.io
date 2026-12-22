import type { Night, Spot } from '../night/night';
import { h } from './dom';

export interface Places {
  /** The day the jobs were collected, as YYYY-MM-DD. */
  day: string;
  total: number;
  cities: [name: string, x: number, y: number, jobs: number][];
  roles: [x: number, y: number, city: number, age: number, title: string][];
}

/** Cities with a name on the map, and the side the name goes on. The first three also fit on a phone. */
const NAMED: [name: string, side: 'left' | 'right'][] = [
  ['Stockholm', 'right'],
  ['Göteborg', 'left'],
  ['Malmö', 'right'],
  ['Linköping', 'right'],
  ['Karlskrona', 'right'],
  ['Luleå', 'right'],
];

/** "18 December", from the day of the snapshot and how many days old the ad was. */
export function posted(day: string, age: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - age);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** The closest light to a point on the screen, if there is one within reach. */
export function closest(spots: Spot[], x: number, y: number, reach: number): number {
  let best = -1;
  let distance = reach;
  spots.forEach((s, i) => {
    const d = Math.hypot(s.x - x, s.y - y);
    if (s.front && d < distance) [best, distance] = [i, d];
  });
  return best;
}

export function lightsOnMap(hero: HTMLElement, root: HTMLElement, night: Night, { day, cities, roles }: Places) {
  const ring = h('span', { class: 'ring' });
  const tip = h('p', { class: 'tip', role: 'status' });
  let picked = -1;
  let held = false;

  const names = NAMED.map(([name, side]) => {
    const city = cities.findIndex((c) => c[0] === name);
    const here = roles.flatMap((r, i) => (r[2] === city ? [i] : []));
    let turn = 0;
    const el = h('button', { type: 'button', class: 'city', onclick: () => pick(here[turn++ % here.length]!, true) }, name, ' ', h('span', {}, String(here.length)));
    el.setAttribute('aria-label', `${name}, ${here.length} jobs. Show one`);
    const [, x, y] = cities[city]!;
    // Most of the city's lights fall within this many kilometres of its middle.
    const reach = here.map((i) => Math.abs(roles[i]![0] - x)).sort((a, b) => a - b)[Math.floor(here.length * 0.9)]!;
    return { el, x, y, reach, side };
  });
  root.append(...names.map((n) => n.el), ring, tip);

  function pick(i: number, hold = false) {
    held = hold;
    if (i === picked) return;
    picked = i;
    root.classList.toggle('picked', i >= 0);
    if (i >= 0) {
      const [, , city, age, title] = roles[i]!;
      tip.replaceChildren(h('strong', {}, title), h('span', {}, `${cities[city]![0]}${age < 0 ? '' : `, posted ${posted(day, age)}`}`));
    }
    place(night);
  }

  function place(night: Night) {
    // The names fade as the page starts to move, and are gone for the keyboard too.
    const fade = 1 + hero.getBoundingClientRect().top / (innerHeight * 0.3);
    root.style.opacity = String(Math.max(0, fade));
    root.hidden = fade <= 0;
    if (root.hidden) return;
    const box = root.getBoundingClientRect();
    for (const { el, x, y, reach, side } of names) {
      const s = night.find(x, y);
      el.hidden = !s.front;
      const [cy, width] = [s.y - box.top, el.offsetWidth];
      const left = night.find(x - reach, y).x - box.left - 11 - width;
      const right = night.find(x + reach, y).x - box.left + 11;
      // Names keep to their side of the city unless that would push them off the screen.
      const fits = side === 'right' ? right + width < box.width - 4 : left > 4;
      el.style.transform = `translate(${(side === 'right') === fits ? right : left}px, ${cy}px) translateY(-50%)`;
    }
    if (picked < 0) return;
    const [x, y] = roles[picked]!;
    const s = night.find(x, y);
    ring.style.transform = `translate(${s.x - box.left}px, ${s.y - box.top}px)`;
    const width = tip.offsetWidth;
    const left = Math.min(box.width - width - 12, Math.max(12, s.x - box.left - width / 2));
    const above = s.y - box.top - tip.offsetHeight - 18;
    tip.style.transform = `translate(${left}px, ${above < 12 ? s.y - box.top + 18 : above}px)`;
  }

  const at = (e: PointerEvent, reach: number) =>
    closest(
      roles.map(([x, y]) => night.find(x, y)),
      e.clientX,
      e.clientY,
      reach,
    );
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (e.target as Element).closest('a, button')) return;
    const i = at(e, 22);
    if (i >= 0 || !held) pick(i);
  });
  hero.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('a, button')) pick(at(e, e.pointerType === 'mouse' ? 22 : 44), true);
  });
  hero.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') pick(-1);
  });
  hero.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') pick(-1);
  });
  night.follow(place);
}
