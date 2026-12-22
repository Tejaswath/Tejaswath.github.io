import type { Globe, Place } from '../scenes/globe';
import { h } from './dom';
import { onStage } from './stage';

export const PLACES: (Place & { zone: string })[] = [
  { name: 'Hyderabad', lon: 78.48, lat: 17.38, zone: 'Asia/Kolkata' },
  { name: 'Karlskrona', lon: 15.59, lat: 56.16, zone: 'Europe/Stockholm' },
  { name: 'Christchurch', lon: 172.64, lat: -43.53, zone: 'Pacific/Auckland' },
];

export function globeDemo(root: HTMLElement, scene: Globe) {
  const section = root.closest('section')!;
  const clocks = PLACES.map((p) => ({ el: h('time'), format: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: p.zone }) }));
  root.append(
    h('p', {}, 'Drag the globe, or turn it to one of the three. Day and night are where they are right now.'),
    h('p', { class: 'examples places' }, ...PLACES.map((p, i) => h('span', {}, h('button', { type: 'button', class: 'plain', onclick: () => scene.goTo(p) }, p.name), ' ', clocks[i]!.el))),
  );
  const tick = () => clocks.forEach(({ el, format }) => (el.textContent = format.format(new Date())));
  tick();
  setInterval(tick, 10000);

  const stage = section.querySelector<HTMLElement>('.stage')!;
  stage.classList.add('drag', 'spin');
  let last: { x: number; y: number; t: number } | null = null;
  onStage(
    section,
    (x, y, e) => {
      if (e.type === 'pointerdown') {
        last = { x, y, t: e.timeStamp };
        scene.grab();
        stage.setPointerCapture(e.pointerId);
      } else if (last) {
        scene.turn(x - last.x, e.pointerType === 'mouse' ? y - last.y : 0, (e.timeStamp - last.t) / 1000);
        last = { x, y, t: e.timeStamp };
      }
    },
    () => {},
  );
  for (const end of ['pointerup', 'pointercancel'] as const) {
    stage.addEventListener(end, () => {
      if (last) scene.release();
      last = null;
    });
  }
}
