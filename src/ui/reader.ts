import ads from '../data/ads.json';
import { decide, type Fact, readAd, type Reading } from '../lib/rules';
import { h, s } from './dom';

type Tone = 'no' | 'yes' | 'info';
const ICON: Record<Tone, string> = { no: 'M3 3l8 8M11 3l-8 8', yes: 'M2.5 7.5l3 3 6-7', info: 'M3 7h8' };
const LANGUAGE: Record<string, string> = { en: 'English', sv: 'Swedish', fi: 'Finnish', no: 'Norwegian', da: 'Danish', de: 'German' };
const LEVEL: Record<Reading['stage'], string> = { senior: 'Senior', mid: 'Mid-level', junior: 'Junior', graduate: 'New graduates', trainee: 'Trainee', unknown: 'Not stated' };

/** What the rules found, one line each: is it a problem, fine, or just good to know? */
function findings(ad: Reading): [label: string, tone: Tone, answer: string][] {
  const { years, stage } = ad;
  return [
    ['Swedish', ad.swedish ? 'no' : 'yes', ad.swedish ? 'Must be fluent' : 'Not required'],
    ['Citizenship', ad.citizenship ? 'no' : 'yes', ad.citizenship ? 'Citizenship or a work permit needed' : 'Not required'],
    ['Clearance', ad.clearance ? 'no' : 'yes', ad.clearance ? 'Security check needed' : 'Not required'],
    ['Experience', years === null ? 'info' : years >= 3 ? 'no' : 'yes', years === null ? 'Not stated' : years === 0 ? 'None needed' : `At least ${years} ${years === 1 ? 'year' : 'years'}`],
    ['Level', stage === 'senior' ? 'no' : stage === 'mid' || stage === 'unknown' ? 'info' : 'yes', LEVEL[stage]],
    ['Visa', ad.visa === 'yes' || ad.visa === 'relocation' ? 'yes' : 'info', ad.visa === 'yes' ? 'Offered' : ad.visa === 'relocation' ? 'Help with moving' : ad.visa === 'no' ? 'Not offered' : 'Not mentioned'],
    ['Closes', 'info', ad.deadline ? new Date(ad.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'Not stated'],
    ['Written in', ['en', 'sv'].includes(ad.language) ? 'info' : 'no', LANGUAGE[ad.language]!],
  ];
}

const VERDICT = { out: 'SweJobs leaves this one out.', senior: 'Shown, but not among the junior roles.', in: 'Nothing here rules you out.' };

/** Paste a job ad and see what SweJobs' rules make of it, with the words they went by marked in the text. */
export function reader(panel: HTMLElement) {
  const under = h('div', { class: 'under', 'aria-hidden': 'true' });
  const box = h('textarea', { 'aria-label': 'Job ad', spellcheck: 'false', maxlength: 8000, placeholder: 'Paste a job ad here, in English or Swedish. The first line is the title. It stays in your browser.', oninput: () => read() });
  const verdict = h('p', { class: 'verdict', role: 'status' });
  const list = h('dl', { class: 'facts-found' });
  const picks = ads.map((ad) => h('button', { type: 'button', class: 'press', 'aria-pressed': 'false', onclick: () => put(ad.text) }, ad.label));
  const own = h('button', { type: 'button', class: 'press', onclick: () => {
    put('');
    box.focus();
  } }, 'Paste your own');

  panel.append(
    h('div', { class: 'ad' }, h('div', { class: 'picks' }, ...picks, own), h('div', { class: 'sheet-of-text' }, under, box)),
    h('div', { class: 'findings' }, verdict, list),
  );

  function put(text: string) {
    box.value = text;
    box.parentElement!.scrollTop = 0;
    read();
  }

  function read() {
    const text = box.value;
    const ad = readAd(text);
    const rows = findings(ad);
    const tones = new Map<Fact, Tone>((['swedish', 'citizenship', 'clearance', 'years', 'level', 'visa', 'deadline'] as const).map((fact, i) => [fact, rows[i]![1]]));
    picks.forEach((pick, i) => pick.setAttribute('aria-pressed', String(ads[i]!.text === text)));

    // The same text lies under the box, with the marks in it. Where two marks meet, the first one wins.
    const parts: (Node | string)[] = [];
    let at = 0;
    for (const { fact, from, to } of [...ad.marks].sort((a, b) => a.from - b.from || b.to - a.to)) {
      if (from < at) continue;
      parts.push(text.slice(at, from), h('mark', { class: tones.get(fact) }, text.slice(from, to)));
      at = to;
    }
    under.replaceChildren(...parts, text.slice(at), '\n');

    verdict.textContent = text.trim() ? VERDICT[decide(ad)] : 'Paste an ad to see what it asks for.';
    list.replaceChildren(
      ...(text.trim() ? rows : []).map(([label, tone, answer]) => h('div', { class: tone }, s('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' }, s('path', { d: ICON[tone] })), h('dt', {}, label), h('dd', {}, answer))),
    );
  }

  put(ads[0]!.text);
}
