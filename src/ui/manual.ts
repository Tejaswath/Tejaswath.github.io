import first from '../data/first.json';
import { manual } from '../data/manual';
import { type Answer, type Hit, ManualSearch, type Mode, type Passage } from '../lib/search';
import { loadVectors } from '../lib/vectors';
import { calm, h, s, whenNear } from './dom';
import { figure } from './figures';

const EXAMPLES = [first.question, 'E07', 'how do I make coffee'];
/** The answer to the first example, worked out beforehand so that it's there from the start. */
const OPENING: Answer = { found: first.found as Answer['found'], hits: first.hits.map(({ page, ...hit }) => ({ ...hit, passage: manual.find((p) => p.page === page)! })) };
const MODES: [Mode, string][] = [['both', 'Both'], ['words', 'Words'], ['meaning', 'Meaning']];
const SHOWN = 4;
/** Two words this close count as a match worth pointing out. */
const CLOSE = 0.43;

type Child = Node | string;

function leaf(p: Passage, title: Child[], text: Child[]) {
  const drawing = h('div', { class: 'figure' });
  drawing.innerHTML = figure(p.page);
  return h('article', { class: 'leaf' }, h('p', { class: 'running' }, 'Lighthouse manual'), h('h3', {}, ...title), drawing, h('p', { class: 'body' }, ...text), h('p', { class: 'folio' }, String(p.page)));
}

/** A page of the manual, with the words that led to it marked. */
function marked({ passage, links }: Hit) {
  const found = new Set(links.filter((l) => l.same || l.strength >= CLOSE).map((l) => l.found));
  const mark = (words: string) => {
    const parts = words.split(/([a-zåäöéü\d-]+)/i);
    const hit = (i: number) => found.has((parts[i] ?? '').toLowerCase());
    // Words next to each other share one mark.
    return parts.map((part, i) => (hit(i) || (part === ' ' && hit(i - 1) && hit(i + 1)) ? h('mark', {}, part) : part));
  };
  return leaf(passage, mark(passage.title), mark(passage.text));
}

/** Search a made-up manual and see how the pages were ranked: by the words they share, by meaning, or both. */
export function desk(root: HTMLElement) {
  // Counting words works at once. Meaning needs a table that loads when someone gets close.
  let search = new ManualSearch(manual, () => null);
  let ready = false;
  let mode: Mode = 'both';
  let picked: number | null = null;

  const input = h('input', { id: 'ask', type: 'search', maxlength: 160, autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Search the manual', placeholder: 'Symptom, error code or task', value: EXAMPLES[0]!, oninput: () => ask() });
  const modes = MODES.map(([value, label]) =>
    h('button', { type: 'button', 'aria-pressed': String(value === mode), onclick: () => {
      by(value);
      ask();
    } }, label),
  );
  const by = (value: Mode) => {
    mode = value;
    modes.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i]![0] === mode)));
  };
  const examples = EXAMPLES.map((q) =>
    h('button', { type: 'button', class: 'press', 'aria-pressed': 'false', onclick: () => {
      input.value = q;
      ask();
    } }, q),
  );
  const lens = s('svg', { viewBox: '0 0 18 18', 'aria-hidden': 'true' }, s('circle', { cx: 7.75, cy: 7.75, r: 5.25 }), s('path', { d: 'M11.75 11.75l4 4' }));
  const verdict = h('p', { class: 'verdict' });
  const why = h('p', { class: 'why' });
  const list = h('div', { class: 'hits' });
  const page = h('div', { class: 'page' });

  root.append(
    h('form', { class: 'ask', role: 'search', onsubmit: (e) => e.preventDefault() }, h('label', { class: 'field' }, lens, input), h('div', { class: 'modes', role: 'group', 'aria-label': 'Search by' }, ...modes)),
    h('div', { class: 'examples' }, ...examples),
    h('div', { class: 'search' }, h('div', { class: 'ranked' }, h('div', { role: 'status' }, verdict, why), list), page),
  );

  /** One row per page of the manual, kept so a row can slide to its new place. */
  const rows = new Map<number, HTMLButtonElement>();
  const gauge = (name: string) => h('span', { class: 'gauge' }, name, h('i'));
  const row = ({ passage }: Hit) => {
    let button = rows.get(passage.page);
    if (!button) {
      button = h('button', { type: 'button', class: 'hit', onclick: () => {
        picked = passage.page;
        ask();
      } }, h('span', {}, passage.title), gauge('Words'), gauge('Meaning'));
      rows.set(passage.page, button);
    }
    return button;
  };

  let open = -1;
  function show(el: HTMLElement, number: number) {
    page.replaceChildren(el);
    if (number !== open && !calm()) el.animate({ opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, { duration: 260, easing: 'ease-out' });
    open = number;
  }

  function ask() {
    const empty = !input.value.trim();
    examples.forEach((b, i) => b.setAttribute('aria-pressed', String(input.value.trim() === EXAMPLES[i])));
    const opening = !ready && mode === 'both' && input.value === EXAMPLES[0];
    const used = ready || opening ? mode : 'words';
    const result: Answer = empty ? { hits: [], found: 'none' } : opening ? OPENING : search.search(input.value, used, SHOWN);
    const { hits, found } = result;
    const before = new Map([...rows].map(([n, el]) => [n, el.isConnected ? el.offsetTop : null]));
    const chosen = hits.find((hit) => hit.passage.page === picked) ?? (found === 'none' ? null : hits[0]!);
    if (!chosen || chosen.passage.page !== picked) picked = null;

    list.replaceChildren(
      ...hits.map((hit) => {
        const el = row(hit);
        const [words, meaning] = el.querySelectorAll<HTMLElement>('.gauge');
        words!.querySelector('i')!.style.setProperty('--v', hit.words.toFixed(3));
        meaning!.querySelector('i')!.style.setProperty('--v', hit.meaning.toFixed(3));
        words!.classList.toggle('unused', used === 'meaning');
        meaning!.classList.toggle('unused', used === 'words');
        el.setAttribute('aria-current', String(hit === chosen));
        return el;
      }),
    );
    for (const { passage } of hits) {
      const el = rows.get(passage.page)!;
      const was = before.get(passage.page);
      if (was != null && was !== el.offsetTop && !calm()) el.animate({ transform: [`translateY(${was - el.offsetTop}px)`, 'none'] }, { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }

    [verdict.textContent, why.textContent] = tell(result, empty, used);
    if (chosen) show(marked(chosen), chosen.passage.page);
    else show(h('div', { class: 'leaf blank' }, h('p', {}, empty ? 'The page with the answer opens here.' : 'No page opens, because none fits.')), 0);
  }

  ask();
  whenNear(root, async () => {
    try {
      search = new ManualSearch(manual, await loadVectors());
      ready = true;
      ask();
    } catch {
      // Without that table it still finds pages, by counting words.
      by('words');
      modes.forEach((b) => (b.disabled = b.getAttribute('aria-pressed') === 'false'));
      ask();
    }
  });
}

/** What it found, and how, in two short sentences. */
function tell({ found, hits: [best] }: Answer, empty: boolean, mode: Mode): [string, string] {
  if (empty) return ['Ask the manual something.', ''];
  if (mode === 'words') return [best ? `Page ${best.passage.page} shares the most words.` : 'No page has those words.', ''];
  if (!best || found === 'none') return [mode === 'both' ? 'The manual doesn’t cover that.' : 'No page is close in meaning.', best ? 'These come closest, but not close enough.' : ''];
  const { page } = best.passage;
  const near = best.links.find((l) => !l.same && l.strength >= CLOSE);
  const how = best.links.some((l) => l.same && /\d/.test(l.asked)) ? 'It has that exact code.' : near ? `It matched “${near.asked}” to “${near.found}”.` : '';
  if (mode === 'meaning') return [`Page ${page} is the closest in meaning.`, how];
  return [found === 'yes' ? `It’s on page ${page}.` : `Not sure. Page ${page} is the closest.`, how];
}
