import { type Choice, CLEANER, HOME, kilos, KWH, LIMIT, policy } from '../lib/agent';
import { type Box, Diagram, pause, type Wire } from './diagram';
import { calm, h, whenNear } from './dom';

const BOXES: Box[] = [
  { id: 'check_primary_latest', at: '1 / 3 / auto / span 4', label: 'Read the local grid' },
  { id: 'evaluate_candidates', at: '2 / 3 / auto / span 4', label: 'Compare other regions' },
  { id: 'apply_policy', at: '3 / 3 / auto / span 4', label: 'Apply the limit' },
  { id: 'human_decision', at: '4 / 3 / auto / span 4', label: 'Ask a manager' },
  { id: 'execute_local', at: '5 / 1 / auto / span 2', label: 'Run it here' },
  { id: 'execute_routed', at: '5 / 3 / auto / span 2', label: 'Move it' },
  { id: 'postpone', at: '5 / 5 / auto / span 2', label: 'Postpone it' },
  { id: 'compute_metrics', at: '6 / 3 / auto / span 4', label: 'Work out the CO₂' },
  { id: 'generate_audit', at: '7 / 3 / auto / span 4', label: 'Write the report' },
];
const WIRES: Wire[] = [
  { from: 'check_primary_latest', to: 'evaluate_candidates' },
  { from: 'evaluate_candidates', to: 'apply_policy' },
  { from: 'apply_policy', to: 'human_decision' },
  { from: 'apply_policy', to: 'execute_local', side: true, label: 'Within the limit' },
  { from: 'human_decision', to: 'execute_local' },
  { from: 'human_decision', to: 'execute_routed' },
  { from: 'human_decision', to: 'postpone' },
  { from: 'execute_local', to: 'compute_metrics', into: true },
  { from: 'execute_routed', to: 'compute_metrics' },
  { from: 'postpone', to: 'compute_metrics' },
  { from: 'compute_metrics', to: 'generate_audit' },
];

/** What each choice does. As in the project, there is only a figure for the cleaner region if that one is within the limit. */
const DOES: Record<Choice, { node: string; button: string; chosen: string; says: string; co2: (cleaner: boolean) => string }> = {
  route: { node: 'execute_routed', button: `Move it to ${CLEANER.name}`, chosen: `You moved it to ${CLEANER.name}.`, says: `The job runs in ${CLEANER.name}.`, co2: () => `${kilos(CLEANER.grams)} kg of CO₂ instead of ${kilos(HOME.grams)} kg.` },
  run_local: { node: 'execute_local', button: `Run it in ${HOME.name}`, chosen: `You kept it in ${HOME.name}.`, says: `The job runs in ${HOME.name}.`, co2: (cleaner) => `${kilos(HOME.grams)} kg of CO₂.${cleaner ? ` In ${CLEANER.name} it would be ${kilos(CLEANER.grams)} kg.` : ''}` },
  postpone: { node: 'postpone', button: 'Postpone it', chosen: 'You postponed it.', says: 'The job waits. Nothing runs for now.', co2: (cleaner) => `Nothing yet. It would be ${kilos(HOME.grams)} kg of CO₂ in ${HOME.name}${cleaner ? ` and ${kilos(CLEANER.grams)} kg in ${CLEANER.name}` : ''}.` },
};

/** The agent goes through its steps one by one, stops when it needs a person, and goes on with their answer. */
export function agent(root: HTMLElement) {
  const diagram = new Diagram(BOXES, WIRES);
  const log = h('ol', { 'aria-live': 'polite' });
  const again = h('button', { type: 'button', class: 'press again', onclick: () => void run(), hidden: true }, 'Run it again');
  const value = h('output', { for: 'limit' });
  const limit = h('input', { id: 'limit', type: 'range', min: 10, max: 90, step: 5, value: LIMIT, oninput: () => show(), onchange: () => void run() });
  const show = () => {
    value.textContent = `${limit.value} g per kWh`;
    limit.setAttribute('aria-valuetext', `${limit.value} grams of CO₂ per kilowatt hour`);
  };
  root.append(h('div', { class: 'dial' }, h('label', { for: 'limit' }, 'Carbon limit'), limit, value), h('div', { class: 'agent' }, diagram.el, h('div', { class: 'log' }, log, again)));
  show();

  let turn = 0;
  const say = (node: string, ...what: (Node | string)[]) => {
    const line = h('li', {}, h('code', {}, node), ...what);
    log.append(line);
    if (!calm()) line.animate({ opacity: [0, 1], transform: ['translateY(6px)', 'none'] }, { duration: 260, easing: 'ease-out' });
    return line;
  };

  async function run() {
    const mine = ++turn;
    const max = Number(limit.value);
    const options = policy(max);
    let before = '';
    /** Go along the line to the next step and mark it as the current one. */
    const step = async (id: string, state = 'on') => {
      diagram.boxes.get(before)?.classList.replace('wait', 'on');
      if (before) {
        const dot = diagram.dot();
        const there = await diagram.move(dot, before, id, 420);
        dot.remove();
        if (!there || mine !== turn) return false;
        diagram.light(before, id);
      }
      diagram.boxes.get(id)!.classList.add(state);
      before = id;
      return true;
    };
    const finish = async (choice: Choice) => {
      const { node, says, co2 } = DOES[choice];
      if (!(await step(node))) return;
      say(node, says);
      await pause(420);
      if (mine !== turn || !(await step('compute_metrics'))) return;
      say('compute_metrics', co2(CLEANER.grams <= max));
      await pause(420);
      if (mine !== turn || !(await step('generate_audit'))) return;
      say('generate_audit', 'The report says what was decided.');
      again.hidden = false;
    };

    diagram.clear();
    log.replaceChildren();
    again.hidden = true;
    await step('check_primary_latest');
    say('check_primary_latest', `${HOME.name} is at ${HOME.grams} g of CO₂ per kWh.`);
    await pause(520);
    if (mine !== turn || !(await step('evaluate_candidates'))) return;
    say('evaluate_candidates', `${CLEANER.name} is at ${CLEANER.grams} g${CLEANER.grams <= max ? ', within the limit.' : '. That’s over the limit too.'}`);
    await pause(520);
    if (mine !== turn || !(await step('apply_policy'))) return;
    say('apply_policy', `${HOME.grams} g is ${options.length ? 'over' : 'within'} the limit of ${max} g.`);
    await pause(420);
    if (mine !== turn) return;
    if (!options.length) return finish('run_local');
    if (!(await step('human_decision', 'wait'))) return;
    const buttons = (Object.keys(DOES) as Choice[]).filter((c) => options.includes(c)).map((choice) =>
      h('button', { type: 'button', class: 'press', onclick: () => {
        // The answer takes the place of the buttons, and the keyboard stays where it was.
        asked.replaceChildren(h('code', {}, node), DOES[choice].chosen);
        asked.tabIndex = -1;
        asked.focus({ preventScroll: true });
        void finish(choice);
      } }, DOES[choice].button),
    );
    const node = options.includes('route') ? 'human_decision_routeable' : 'human_decision_no_route';
    const asked = say(node, `It needs ${KWH} kWh and it’s waiting for you.`, h('div', { class: 'options' }, ...buttons));
  }

  whenNear(root, () => void run(), '0px 0px -25% 0px');
}
