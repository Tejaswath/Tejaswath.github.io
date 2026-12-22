import { manual } from '../data/manual';
import { testScores } from '../data/scores';
import { type Answer, type Hit, ManualSearch, type Passage } from '../lib/search';
import { loadVectors } from '../lib/vectors';
import { h, whenNear } from './dom';
import { cover, figure } from './figures';

const EXAMPLES = ['thunder hit the station', 'E07', 'is there an elevator', 'how do I make coffee'];
/** A page is drawn at this width and scaled to fit wherever it lies. */
const PAGE = 360;

const drawn = (tag: 'div' | 'span', cls: string, svg: string) => {
  const el = h(tag, { class: cls });
  el.innerHTML = svg;
  return el;
};

function sheet(p: Passage, text: Child[] = [p.text], title: Child[] = [p.title]) {
  return h('div', { class: 'sheet' }, h('p', { class: 'running' }, 'Lilla Glimt'), h('h4', {}, ...title), drawn('div', 'figure', figure(p.page)), h('p', { class: 'body' }, ...text), h('p', { class: 'folio' }, String(p.page)));
}
type Child = Node | string;

const front = () => h('div', { class: 'sheet cover' }, h('h4', {}, 'Lilla Glimt'), h('p', { class: 'body' }, 'Keeper’s manual'), drawn('div', 'figure', cover));
const contents = () =>
  h('div', { class: 'sheet contents' }, h('h4', {}, 'Contents'), h('ol', {}, ...manual.map((p) => h('li', {}, h('span', {}, p.title), h('span', {}, String(p.page))))));
const notes = () => h('div', { class: 'sheet notes' }, h('h4', {}, 'Notes'), h('div', { class: 'rules' }));

/** A manual on a desk. Ask it something and the page with the answer comes forward. */
export function desk(root: HTMLElement) {
  // Counting words works at once. Meaning needs a table that loads when someone gets close.
  let search = new ManualSearch(manual, () => null);
  let ready = false;

  const input = h('input', { id: 'ask', type: 'search', maxlength: 160, autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Symptom, error code or task', value: EXAMPLES[0]!, oninput: () => ask() });
  const verdict = h('p', { class: 'verdict', role: 'status' });
  const examples = EXAMPLES.map((q) =>
    h('button', { type: 'button', class: 'quiet', onclick: () => {
      input.value = q;
      ask();
    } }, q),
  );
  const slots = [front(), contents(), ...manual.map((p) => sheet(p)), notes()].map((page, i) => {
    const slot = h('div', { class: 'slot' }, page);
    slot.style.setProperty('--turn', `${(((i * 47) % 11) - 5) * 0.14}deg`);
    if (i >= 2 && i < 2 + manual.length) {
      slot.classList.add('can-open');
      slot.addEventListener('click', () => {
        input.value = '';
        say(`Page ${manual[i - 2]!.page}, opened by hand.`);
        shine(() => 0.32);
        open(i - 2, sheet(manual[i - 2]!));
      });
    }
    return slot;
  });
  const table = h('div', { class: 'table', 'aria-hidden': true }, ...slots);
  const opened = h('div', { class: 'opened' });
  const { questions, words, meaning, both } = testScores;

  root.append(
    h(
      'div',
      { class: 'ask' },
      h('h3', {}, 'Try a small version'),
      h('p', {}, 'I made up a manual, for a lighthouse that doesn’t exist.'),
      h('form', { role: 'search', onsubmit: (e) => e.preventDefault() }, h('label', { for: 'ask' }, 'What do you need?'), input),
      h('p', { class: 'examples' }, ...examples),
      verdict,
      h('p', { class: 'measured' }, `On ${questions} test questions it was not tuned on, matching words alone put the right page first ${words} times, meaning alone ${meaning} times, and both together ${both} times.`),
    ),
    h('div', { class: 'surface' }, table, opened),
  );

  const say = (s: string) => (verdict.textContent = s);
  const shine = (light: (i: number) => number) => slots.forEach((slot, i) => slot.style.setProperty('--shade', String(1 - light(i - 2))));

  const fit = () => {
    const slot = slots[0]!;
    table.style.setProperty('--scale', String(slot.clientWidth / PAGE));
  };
  new ResizeObserver(fit).observe(table);

  let current = -1;
  /** Lift a page off the desk, or swap the one that is up. */
  function open(i: number, page: HTMLElement | null) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const old = opened.firstElementChild as HTMLElement | null;
    const from = (n: number, el: HTMLElement) => {
      const [a, b] = [slots[n + 2]!.getBoundingClientRect(), el.getBoundingClientRect()];
      return `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`;
    };
    if (i === current && page && old) {
      old.replaceWith(page);
      return;
    }
    if (old && current >= 0) {
      const slot = slots[current + 2]!;
      const back = calm ? null : old.animate({ transform: from(current, old), opacity: [1, 1, 0] }, { duration: 260, easing: 'cubic-bezier(.4,0,.8,.4)' });
      const away = () => {
        old.remove();
        slot.classList.remove('up');
      };
      if (back) back.onfinish = away;
      else away();
    }
    current = page ? i : -1;
    if (!page) return;
    opened.append(page);
    slots[i + 2]!.classList.add('up');
    if (!calm) page.animate({ transform: [from(i, page), 'none'] }, { duration: 620, easing: 'cubic-bezier(.2,.9,.25,1)' });
  }

  function ask() {
    if (!input.value.trim()) {
      say('Every page is on the desk. Ask for one.');
      shine(() => 0.8);
      open(-1, null);
      return;
    }
    const result = search.search(input.value, ready ? 'both' : 'words', manual.length);
    const best = result.found === 'none' ? null : result.hits[0]!;
    say(tell(result));
    const top = result.hits[0]?.score || 1;
    const fits = new Map(result.hits.map((hit) => [manual.indexOf(hit.passage), hit.score / top]));
    shine((i) => (best ? 0.15 + 0.65 * Math.max(0, fits.get(i) ?? 0) ** 3 : 0.1));
    if (best) open(manual.indexOf(best.passage), marked(best));
    else open(-1, null);
  }

  shine(() => 0.8);
  whenNear(root, async () => {
    try {
      search = new ManualSearch(manual, await loadVectors());
      ready = true;
    } catch {
      say('Matching by meaning didn’t load, so this only counts words.');
    }
    ask();
  });
}

function tell({ found, hits }: Answer): string {
  if (found === 'none') return 'The manual doesn’t cover that.';
  const { passage, links } = hits[0]!;
  const near = links.filter((l) => !l.same && l.strength >= 0.43).slice(0, 2);
  const quote = (words: string[]) => words.map((w) => `“${w}”`).join(' and ');
  const why = near.length ? ` You wrote ${quote(near.map((l) => l.asked))}, the manual says ${quote(near.map((l) => l.found))}.` : '';
  return (found === 'yes' ? `Page ${passage.page} has it.` : `I’m not sure the manual covers that. Page ${passage.page} comes closest.`) + why;
}

/** The page again, with the words that led to it marked. */
function marked({ passage, links }: Hit): HTMLElement {
  const found = new Set(links.filter((l) => l.same || l.strength >= 0.43).map((l) => l.found));
  const mark = (s: string) => {
    const parts = s.split(/([a-zåäöéü\d-]+)/i);
    const hit = (i: number) => found.has((parts[i] ?? '').toLowerCase());
    // Words next to each other share one mark.
    return parts.map((part, i) => (hit(i) || (part === ' ' && hit(i - 1) && hit(i + 1)) ? h('mark', {}, part) : part));
  };
  return sheet(passage, mark(passage.text), mark(passage.title));
}
