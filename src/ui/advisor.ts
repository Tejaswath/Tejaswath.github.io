import { type Case, example, HOME, kilos, plan, type Reading, type Zone, ZONES } from '../lib/routing';
import type { Night } from '../night/night';
import { choices, h } from './dom';

const KWH = 500;
const LIMIT = 40;

/** Where each region's name goes on the map, and its place among the six the picture knows. */
const PLACES: Record<Zone, { x: number; y: number; level: number; near: string }> = {
  SE1: { x: 135, y: 470, level: 0, near: 'Luleå' },
  SE2: { x: -45, y: 110, level: 1, near: 'Sundsvall' },
  SE3: { x: -75, y: -345, level: 2, near: 'Stockholm' },
  SE4: { x: -150, y: -655, level: 3, near: 'Malmö' },
  NO1: { x: -345, y: -170, level: 4, near: 'Oslo' },
  FI: { x: 440, y: 130, level: 5, near: 'Finland' },
};

interface Moment {
  readings: Reading[];
  /** Where the job is, or null once it has been postponed. */
  at: Zone | null;
  running: boolean;
  target: Zone | null;
}

/** The map: a name and a reading for each region, and the job on its way between two of them. */
export function gridOnMap(root: HTMLElement) {
  const labels = new Map(
    ZONES.map((zone) => {
      const name = h('span', {}, `${zone}, ${PLACES[zone].near}`);
      const grams = h('strong', {});
      return [zone, { name, grams, el: h('p', { class: 'zone' }, name, grams) }];
    }),
  );
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const route = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement;
  const job = h('span', { class: 'job' });
  svg.append(route);
  root.append(svg, ...[...labels.values()].map((l) => l.el), job);

  let night: Night | null = null;
  let moment: Moment | null = null;
  /** How far along its route the job is. */
  let along = 0;
  let last = 0;

  const show = (next: Moment) => {
    moment = next;
    root.classList.toggle('postponed', !next.at);
    for (const { zone, grams } of next.readings) {
      const { el, grams: value } = labels.get(zone)!;
      value.textContent = `${grams} g`;
      el.classList.toggle('over', grams > LIMIT);
      el.classList.toggle('lit', zone === next.target || (next.running && zone === next.at));
    }
    if (night) {
      night.levels = [0, 0, 0, 0, 0, 0];
      if (next.target) night.levels[PLACES[next.target].level] = 0.5;
      if (next.running && next.at) night.levels[PLACES[next.at].level] = 1;
      night.wake();
    }
  };

  const place = (night: Night) => {
    const box = root.getBoundingClientRect();
    // The names wait until the camera has arrived.
    root.style.opacity = String(Math.max(0, night.zones * 5 - 4));
    if (box.bottom < 0 || box.top > innerHeight || night.zones < 0.8 || !moment) return;
    const spot = (zone: Zone) => {
      const s = night.find(PLACES[zone].x, PLACES[zone].y, 4);
      return { x: s.x - box.left, y: s.y - box.top };
    };
    for (const [zone, { el }] of labels) {
      const s = spot(zone);
      el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%)`;
    }
    const from = spot(HOME);
    const target = moment.target ?? (moment.at !== HOME ? moment.at : null);
    const to = spot(target ?? HOME);
    // From beside one name to just below the other, over open water, so the route crosses no text.
    const [a, b] = [{ x: from.x + labels.get(HOME)!.name.offsetWidth / 2 + 24, y: from.y - 4 }, { x: to.x + 14, y: to.y + 50 }];
    const bend = { x: Math.max(a.x, b.x) + Math.abs(a.y - b.y) * 0.12, y: (a.y + b.y) / 2 };
    route.setAttribute('d', target ? `M${a.x} ${a.y}Q${bend.x} ${bend.y} ${b.x} ${b.y}` : '');

    const now = performance.now();
    const goal = moment.at && moment.at !== HOME ? 1 : 0;
    const step = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    along = matchMedia('(prefers-reduced-motion: reduce)').matches ? goal : Math.min(1, Math.max(0, along + Math.sign(goal - along) * Math.min(Math.abs(goal - along), step / 0.9)));
    const t = along * along * (3 - 2 * along);
    const curve = (p: number, q: number, r: number) => (1 - t) ** 2 * p + 2 * (1 - t) * t * q + t * t * r;
    job.style.transform = `translate(${curve(a.x, bend.x, b.x)}px, ${curve(a.y, bend.y, b.y)}px)`;
    if (along !== goal) night.wake();
  };

  return {
    show,
    connect(to: Night) {
      night = to;
      night.follow(place);
      if (moment) show(moment);
    },
  };
}

/** The manager's side: what the agent says, and the three ways to answer. */
export function advisor(root: HTMLElement, show: (moment: Moment) => void) {
  let kind: Case = 'route';
  const said = h('p', { class: 'verdict', role: 'status' });
  const actions = h('p', { class: 'actions' });
  root.append(
    choices<Case>('case', 'The grid today', [['route', `${HOME} is over the limit`], ['clean', `${HOME} is clean`], ['dirty', 'Everywhere is over']], kind, (v) => {
      kind = v;
      ask();
    }).el,
    said,
    actions,
  );
  const button = (label: string, run: () => void, quiet = false) => h('button', { type: 'button', class: quiet ? 'quiet' : 'strong', onclick: run }, label);
  const kg = (grams: number) => `${kilos(grams, KWH)} kg`;

  function ask() {
    const readings = example(kind, LIMIT);
    const home = readings.find((r) => r.zone === HOME)!.grams;
    const next = plan(readings, HOME, LIMIT);
    if (next.action === 'run_now_local') {
      said.textContent = `${HOME} is at ${home} g, within the limit. The job runs there, and you’re never asked.`;
      actions.replaceChildren();
      show({ readings, at: HOME, running: true, target: null });
      return;
    }
    const target = next.action === 'route_to_clean_region' ? next : null;
    said.textContent = target
      ? `${HOME} is at ${home} g and ${target.zone} is at ${target.grams} g. The agent has stopped and waits for you.`
      : `${HOME} is at ${home} g, and no other region is under the limit. The agent has stopped and waits for you.`;
    show({ readings, at: HOME, running: false, target: target?.zone ?? null });

    const decide = (text: string, at: Zone | null) => () => {
      said.textContent = text;
      show({ readings, at, running: Boolean(at), target: null });
      const again = () => {
        ask();
        actions.querySelector('button')?.focus({ preventScroll: true });
      };
      const back = button('Decide again', again, true);
      actions.replaceChildren(back);
      back.focus({ preventScroll: true });
    };
    const compared = target ? `, ${kg(home - target.grams)} ` : '';
    actions.replaceChildren(
      ...(target ? [button(`Move it to ${target.zone}`, decide(`The job runs in ${target.zone} and causes ${kg(target.grams)} of CO₂${compared}less than in ${HOME}.`, target.zone))] : []),
      button('Run it here', decide(`The job runs in ${HOME} and causes ${kg(home)} of CO₂${compared ? `${compared}more than in ${target!.zone}` : ''}.`, HOME), Boolean(target)),
      button('Postpone it', decide('The job is postponed. Nothing runs, and nothing is emitted.', null), true),
    );
  }
  ask();
}
