import { manual } from '../data/manual';
import { testScores } from '../data/scores';
import { type Answer, type Hit, ManualSearch, type Mode } from '../lib/search';
import { loadVectors } from '../lib/vectors';
import { choices, h, whenNear } from './dom';

const EXAMPLES = ['E07', 'is there an elevator', 'thunder hit the station', 'how do I make coffee'];

/** `show` gets the pages found, best first, or null while nobody is asking. */
export function manualDemo(root: HTMLElement, show: (pages: number[] | null) => void) {
  // Counting words works at once. Meaning needs a table that loads when someone gets close.
  let search = new ManualSearch(manual, () => null);
  let state: 'waiting' | 'ready' | 'failed' = 'waiting';
  let mode: Mode = 'both';

  const input = h('input', {
    id: 'ask',
    type: 'search',
    maxlength: 160,
    autocomplete: 'off',
    enterkeyhint: 'search',
    placeholder: 'Symptom, error code or task',
    oninput: () => answer(),
  });
  const verdict = h('p', { class: 'verdict', role: 'status' });
  const pages = h('ol', { class: 'pages' });
  const modes = choices<Mode>('match', 'Match by', [['words', 'Words'], ['meaning', 'Meaning'], ['both', 'Both']], mode, (m) => {
    mode = m;
    answer();
  });

  root.append(
    h('h3', {}, 'Try it on a manual I made up, for a lighthouse that doesn\'t exist'),
    h('form', { role: 'search', onsubmit: (e) => e.preventDefault() }, h('label', { for: 'ask' }, 'What do you need?'), input),
    h(
      'p',
      { class: 'examples' },
      'Try ',
      ...EXAMPLES.map((q) =>
        h('button', { type: 'button', class: 'plain', onclick: () => {
          input.value = q;
          answer();
        } }, q),
      ),
    ),
    modes.el,
    verdict,
    pages,
  );

  function answer() {
    const query = input.value;
    if (!query.trim()) {
      const { questions, words, meaning, both } = testScores;
      verdict.textContent = `On ${questions} test questions kept aside, words alone put the right page first ${words} times, meaning alone ${meaning} times, and both together ${both}.`;
      pages.replaceChildren();
      show(null);
      return;
    }
    const result = search.search(query, state === 'ready' ? mode : 'words');
    verdict.textContent = say(result);
    const hits = result.found === 'none' ? [] : result.hits;
    pages.replaceChildren(...hits.map(page));
    show(hits.map((hit) => manual.indexOf(hit.passage)));
  }

  function say({ found, hits }: Answer): string {
    if (found === 'none') return "The manual doesn't cover that.";
    const note = state === 'failed' ? " Matching by meaning didn't load, so this only counts words." : '';
    return (found === 'yes' ? `Page ${hits[0]!.passage.page} looks right.` : "I'm not sure the manual covers that. These pages come closest.") + note;
  }

  answer();
  whenNear(root, async () => {
    try {
      search = new ManualSearch(manual, await loadVectors());
      state = 'ready';
    } catch {
      state = 'failed';
      modes.set('words');
      mode = 'words';
    }
    if (input.value) answer();
  });
}

/** One page, with the words that led to it marked. */
function page({ passage, links }: Hit): HTMLElement {
  const used = links.filter((l) => l.same || l.strength >= 0.43);
  const marked = new Set(used.map((l) => l.found));
  const mark = (text: string) => text.split(/([a-zåäöéü\d-]+)/i).map((part) => (marked.has(part.toLowerCase()) ? h('mark', {}, part) : part));
  const near = used.filter((l) => !l.same);
  return h(
    'li',
    {},
    h('p', { class: 'where' }, h('span', { class: 'page' }, `Page ${passage.page}`), ' ', h('strong', {}, ...mark(passage.title))),
    h('p', {}, ...mark(passage.text)),
    near.length > 0 && h('p', { class: 'why' }, near.map((l) => `You wrote “${l.asked}”, the manual says “${l.found}”.`).join(' ')),
  );
}
