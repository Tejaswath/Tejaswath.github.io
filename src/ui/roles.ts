import { JUNIOR, type Role, type Roles, SENIOR, SWEDISH, type Sweden } from '../scenes/sweden';
import roles from '../data/roles.json';
import { h } from './dom';
import { onStage } from './stage';

const FILTERS = [
  { label: 'senior roles', hides: (r: Role) => (r[2] & SENIOR) !== 0 },
  { label: 'roles that may need Swedish', hides: (r: Role) => (r[2] & SWEDISH) !== 0 },
  { label: 'ads with no date or older than two weeks', hides: (r: Role) => r[1] < 0 || r[1] > 14 },
];

export function rolesDemo(root: HTMLElement, scene: Sweden) {
  const data = roles as unknown as Roles;
  const section = root.closest('section')!;
  const on = new Set<number>();
  const count = h('p', { class: 'verdict', role: 'status' });
  const tip = h('p', { class: 'tip', 'aria-hidden': 'true' });
  section.querySelector('.stage')!.append(tip);
  scene.load(data);

  const day = new Date(`${data.day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  root.append(
    h('h3', {}, `Software roles on SweJobs, ${day}`),
    h('p', {}, 'Each character is one role in Sweden. Heavier characters are newer ads, orange ones are junior or graduate roles.'),
    h(
      'fieldset',
      { class: 'checks' },
      h('legend', {}, 'Take away'),
      ...FILTERS.map(({ label }, i) =>
        h('label', {}, h('input', { type: 'checkbox', onchange: (e) => {
          if ((e.target as HTMLInputElement).checked) on.add(i);
          else on.delete(i);
          apply();
        } }), h('span', {}, label)),
      ),
    ),
    count,
  );

  const hidden = (r: Role) => [...on].some((i) => FILTERS[i]!.hides(r));
  function apply() {
    const left = data.roles.filter((r) => !hidden(r));
    const junior = left.filter((r) => r[2] & JUNIOR).length;
    count.textContent = `${on.size ? `${left.length} of ${data.roles.length} roles left` : `${data.roles.length} roles`}. ${junior} of them are junior or graduate roles.`;
    scene.drop(hidden);
  }
  apply();

  onStage(
    section,
    (x, y, e) => {
      const k = scene.at(x, y);
      scene.mark(k);
      tip.classList.toggle('on', k >= 0);
      if (k < 0) return;
      const [city, age, , title] = data.roles[k]!;
      const when = age < 0 ? 'no date given' : age === 0 ? 'posted that day' : age === 1 ? 'posted 1 day earlier' : `posted ${age} days earlier`;
      tip.replaceChildren(h('strong', {}, title), h('br'), `${city < 0 ? 'No city given' : data.cities[city]![0]}, ${when}`);
      const right = e.clientX > innerWidth * 0.62;
      tip.style.left = right ? '' : `${e.clientX + 16}px`;
      tip.style.right = right ? `${innerWidth - e.clientX + 16}px` : '';
      tip.style.top = `${Math.min(innerHeight - 90, e.clientY + 18)}px`;
    },
    () => {
      tip.classList.remove('on');
      scene.mark(-1);
    },
  );
}
