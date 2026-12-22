import { h, whenNear } from './dom';
import { type Box, Diagram, pause, type Wire } from './diagram';

const CODE = 'https://github.com/Tejaswath/swejobs/blob/main/';

/** Every step, with what it does and the file that does it. */
const STEPS: (Box & { does: string; file: string })[] = [
  { id: 'api', at: '1 / 1', label: 'Public job API', note: 'Swedish employment service', does: 'JobTech, the open job API of Sweden’s employment service.', file: 'pipeline/jobtech.py' },
  { id: 'boards', at: '2 / 1', label: 'Career pages', note: 'More than 300 companies', does: 'More than 300 public boards on Teamtailor, Greenhouse, Lever, Ashby, Workday, SmartRecruiters and others.', file: 'pipeline/config/company_registry.json' },
  { id: 'arbeitnow', at: '3 / 1', label: 'Arbeitnow', note: 'Roles with visa sponsorship', does: 'A public job feed, read for roles that come with visa sponsorship.', file: 'pipeline/sources/arbeitnow.py' },
  { id: 'fetch', at: '2 / 2', label: 'Fetch', note: 'Python worker, every three hours', does: 'A Python worker on GitHub Actions. The database starts it every three hours.', file: '.github/workflows/ingest.yml' },
  { id: 'read', at: '2 / 3', label: 'Read the ad', note: 'Language, years, visa, deadline', does: 'Cleans up the text and looks for the deadline, years of experience, language, citizenship, clearance and visa help.', file: 'pipeline/ad_facts.py' },
  { id: 'check', at: '2 / 4', label: 'Check the rules', note: 'Swedish, citizenship, clearance', does: 'Fixed rules, not a language model, so an ad always gets the same answer. Python and TypeScript share the same test cases.', file: 'pipeline/classify.py' },
  { id: 'out', at: '3 / 4', label: 'Left out', note: 'None yet', does: 'Ads that need fluent Swedish, citizenship or a security clearance, and ads that aren’t for software roles.', file: 'docs/relevance_contract.md' },
  { id: 'save', at: '2 / 5', label: 'Save', note: 'Merge copies, close old ads', does: 'Copies of the same ad are merged, ads past their deadline are closed, and the rest is stored in PostgreSQL on Supabase.', file: 'pipeline/ingest.py' },
  { id: 'app', at: '1 / 6', label: 'Web app', note: 'Browse and track applications', does: 'Anyone can browse. Signed-in users track their applications, and the database keeps each user’s data private.', file: 'src/lib/jobEligibility.ts' },
  { id: 'extension', at: '2 / 6', label: 'Chrome extension', note: 'Saves jobs from other sites', does: 'Saves a job from another site to your own list.', file: 'extension/src/content.js' },
  { id: 'connector', at: '3 / 6', label: 'AI connector', note: 'Prepares applications as drafts', does: 'Lets an AI assistant prepare an application from your CV. It ends as a draft, and nothing is sent.', file: 'connector/tools.py' },
];

const WIRES: Wire[] = [
  { from: 'api', to: 'fetch' },
  { from: 'boards', to: 'fetch' },
  { from: 'arbeitnow', to: 'fetch' },
  { from: 'fetch', to: 'read' },
  { from: 'read', to: 'check' },
  { from: 'check', to: 'save' },
  { from: 'check', to: 'out', label: '' },
  { from: 'save', to: 'app' },
  { from: 'save', to: 'extension', arrow: false },
  { from: 'save', to: 'connector', arrow: false },
];

type Fate = 'shown' | 'swedish' | 'papers' | 'other' | 'copy';
/** Fourteen made-up ads: where each comes from, and what happens to it. */
const ADS: [from: string, fate: Fate][] = [
  ['boards', 'shown'], ['api', 'swedish'], ['boards', 'shown'], ['api', 'other'], ['arbeitnow', 'shown'], ['api', 'papers'], ['boards', 'shown'],
  ['api', 'swedish'], ['boards', 'copy'], ['api', 'shown'], ['boards', 'papers'], ['api', 'other'], ['arbeitnow', 'shown'], ['api', 'swedish'],
];
const WHY: Partial<Record<Fate, string>> = { swedish: 'Needs fluent Swedish', papers: 'Needs citizenship', other: 'Not a software role' };
const count = (fate: Fate) => ADS.filter(([, f]) => f === fate).length;

/** SweJobs from the outside in: job ads go through it as dots, and every step can be opened. */
export function pipeline(panel: HTMLElement) {
  const text = h('p', { role: 'status' });
  const again = h('button', { type: 'button', class: 'press', onclick: () => run() }, 'Send ads through');
  const diagram = new Diagram(STEPS, WIRES, (box) => explain(box.id));
  panel.append(diagram.el, h('div', { class: 'explain' }, text, again));

  const press = (id: string | null) => diagram.boxes.forEach((box, key) => box.setAttribute('aria-pressed', String(key === id)));
  function explain(id: string) {
    const step = STEPS.find((s) => s.id === id)!;
    press(id);
    text.replaceChildren(h('strong', {}, `${step.label}. `), step.does, ' ', h('a', { href: CODE + step.file }, 'See the code'));
  }

  let turn = 0;
  async function run() {
    const mine = ++turn;
    const left = diagram.boxes.get('out')!.querySelector('small')!;
    let gone = 0;
    diagram.clear();
    press(null);
    left.textContent = 'None yet';
    again.textContent = 'Start over';
    text.textContent = 'Fourteen made-up ads are on their way. Pick a step to see what it does.';
    await Promise.all(
      ADS.map(async ([from, fate], i) => {
        await pause(i * 250);
        if (mine !== turn) return;
        const dot = diagram.dot();
        const go = async (a: string, b: string, ms: number) => {
          const there = await diagram.move(dot, a, b, ms);
          if (there && mine === turn) await pause(90);
          return there && mine === turn;
        };
        if (!((await go(from, 'fetch', 750)) && (await go('fetch', 'read', 480)) && (await go('read', 'check', 480)))) return dot.remove();
        const good = fate === 'shown' || fate === 'copy';
        dot.classList.add(good ? 'good' : 'bad');
        if (!good) {
          diagram.tell('check', 'out', WHY[fate]!);
          if (await go('check', 'out', 520)) left.textContent = `${++gone} ${gone === 1 ? 'ad' : 'ads'}`;
        } else if ((await go('check', 'save', 480)) && fate === 'shown') await go('save', 'app', 750);
        dot.remove();
      }),
    );
    if (mine !== turn) return;
    again.textContent = 'Send them again';
    if (![...diagram.boxes.values()].some((b) => b.getAttribute('aria-pressed') === 'true'))
      text.textContent = `${count('shown')} of ${ADS.length} made it to the site. ${gone} were left out, and ${count('copy')} was a copy. Pick a step to see what it does.`;
  }

  text.textContent = 'Pick a step to see what it does.';
  whenNear(panel, () => void run(), '0px 0px -30% 0px');
}
