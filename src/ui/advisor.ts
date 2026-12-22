import { type Case, example, HOME, kilos, plan } from '../lib/routing';
import type { GridState } from '../scenes/nordic';
import { choices, h } from './dom';

const KWH = 100;

export const startState = (): GridState => ({ readings: example('route', 40), limit: 40, at: HOME, job: 'asking', target: 'SE1' });

export function advisorDemo(root: HTMLElement, show: (state: GridState) => void) {
  let kind: Case = 'route';
  let limit = 40;
  const said = h('p', { class: 'verdict', role: 'status' });
  const actions = h('p', { class: 'links' });

  root.append(
    h('h3', {}, 'You are the manager'),
    h('p', {}, `A ${KWH} kWh job is waiting in ${HOME}, the region around Stockholm. The grams per kWh are the project's own example values, not live ones.`),
    choices<Case>('case', 'Today', [['route', `${HOME} is over the limit`], ['clean', `${HOME} is clean`], ['dirty', 'Everywhere is over']], kind, (v) => {
      kind = v;
      ask();
    }).el,
    choices<string>('limit', 'Limit', [['20', '20 g'], ['40', '40 g'], ['80', '80 g']], '40', (v) => {
      limit = Number(v);
      ask();
    }).el,
    said,
    actions,
  );

  const button = (label: string, run: () => void, plain = false) => h('button', { type: 'button', class: plain ? 'plain' : undefined, onclick: run }, label);
  const kg = (grams: number) => `${kilos(grams, KWH).toFixed(1)} kg`;

  function ask() {
    const readings = example(kind, limit);
    const home = readings.find((r) => r.zone === HOME)!.grams;
    const next = plan(readings, HOME, limit);
    const base = { readings, limit, at: HOME, target: null } as const;

    if (next.action === 'run_now_local') {
      said.textContent = `${HOME} is at ${home} g, within your limit of ${limit} g. The job runs here, and you are never asked.`;
      actions.replaceChildren();
      show({ ...base, job: 'running' });
      return;
    }

    const target = next.action === 'route_to_clean_region' ? next : null;
    said.textContent = target
      ? `${HOME} is at ${home} g, over your limit of ${limit} g. ${target.zone} is at ${target.grams} g. The agent has stopped and waits for you.`
      : `${HOME} is at ${home} g, over your limit of ${limit} g, and so is every other region. The agent has stopped and waits for you.`;
    show({ ...base, job: 'asking', target: target?.zone ?? null });

    const decide = (text: string, state: Partial<GridState>) => () => {
      said.textContent = text;
      show({ ...base, job: 'running', ...state });
      const back = button('Decide again', ask, true);
      actions.replaceChildren(back);
      back.focus({ preventScroll: true });
    };
    actions.replaceChildren(
      ...(target
        ? [button(`Approve the move to ${target.zone}`, decide(`The job runs in ${target.zone} and causes ${kg(target.grams)} of CO2. In ${HOME} it would have been ${kg(home)}.`, { at: target.zone }))]
        : []),
      button('Run it here', decide(`The job runs in ${HOME} and causes ${kg(home)} of CO2${target ? `. In ${target.zone} it would have been ${kg(target.grams)}` : ''}.`, {}), Boolean(target)),
      button('Postpone it', decide('The job is postponed. Nothing runs and nothing is emitted.', { job: 'postponed' }), true),
    );
  }
  ask();
}
