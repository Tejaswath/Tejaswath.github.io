import rules from '../data/rules.json';

export type Fact = 'swedish' | 'citizenship' | 'clearance' | 'years' | 'level' | 'visa' | 'deadline';
export type Stage = 'senior' | 'mid' | 'junior' | 'graduate' | 'trainee' | 'unknown';

/** Where in the ad a fact was found, as positions in the text that was pasted. */
export interface Mark {
  fact: Fact;
  from: number;
  to: number;
}

export interface Reading {
  swedish: boolean;
  citizenship: boolean;
  clearance: boolean;
  years: number | null;
  stage: Stage;
  visa: 'yes' | 'relocation' | 'no' | null;
  deadline: string | null;
  language: string;
  marks: Mark[];
}

const LETTER = '\\p{L}\\p{N}_';
const EDGE = `(?:(?<=[${LETTER}])(?![${LETTER}])|(?<![${LETTER}])(?=[${LETTER}]))`;

/** The rules are written for Python, where \b and \w know å, ä and ö. JavaScript's don't, so both are spelled out. */
function fromPython(pattern: string): RegExp {
  let out = '';
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === '\\') {
      const next = pattern[++i]!;
      out += next === 'b' ? EDGE : next === 'w' ? (inClass ? LETTER : `[${LETTER}]`) : c + next;
      continue;
    }
    if (c === '[') inClass = true;
    if (c === ']') inClass = false;
    out += c;
  }
  return new RegExp(out, 'giu');
}

const all = (patterns: string[]) => patterns.map(fromPython);
const R = {
  swedish: all(rules.swedish),
  citizenship: all(rules.citizenship),
  clearance: all(rules.clearance),
  clearanceNotice: fromPython(rules.clearanceNotice),
  noExperience: all(rules.noExperience),
  years: all(rules.years),
  numberBeforeYears: fromPython(rules.numberBeforeYears),
  seniorTitle: all(rules.seniorTitle),
  seniorText: all(rules.seniorText),
  junior: all(rules.junior),
  mid: all(rules.mid),
  graduate: all(rules.graduate),
  trainee: all(rules.trainee),
  visaNo: all(rules.visaNo),
  visaYes: all(rules.visaYes),
  relocation: all(rules.relocation),
  swedishTitle: fromPython(rules.swedishTitle),
  finnishTitle: fromPython(rules.finnishTitle),
  deadlines: all(rules.deadlines),
};
const numbers: Record<string, number> = rules.numberWords;
const months: Record<string, number> = rules.months;
const languages = Object.entries(rules.languageWords).map(([name, list]) => [name, new Set(list)] as const);

const found = (patterns: RegExp[], text: string) => patterns.some((p) => text.search(p) >= 0);

type Range = [from: number, to: number];

/** Tidied text that remembers where each character came from, so what is found can be marked in the original. */
class Tidy {
  private constructor(
    readonly text: string,
    private from: number[],
    private to: number[],
  ) {}

  static of(raw: string) {
    return new Tidy(raw, Array.from({ length: raw.length }, (_, i) => i), Array.from({ length: raw.length }, (_, i) => i + 1));
  }

  swap(pattern: RegExp, by: (match: string[]) => string): Tidy {
    let text = '';
    const from: number[] = [];
    const to: number[] = [];
    let last = 0;
    const keep = (end: number) => {
      text += this.text.slice(last, end);
      for (let i = last; i < end; i++) {
        from.push(this.from[i]!);
        to.push(this.to[i]!);
      }
    };
    for (const match of this.text.matchAll(pattern)) {
      keep(match.index);
      const put = by(match);
      last = match.index + match[0].length;
      text += put;
      for (let i = 0; i < put.length; i++) {
        from.push(this.from[match.index]!);
        to.push(this.to[last - 1]!);
      }
    }
    keep(this.text.length);
    return new Tidy(text, from, to);
  }

  find(patterns: RegExp[], only: (match: RegExpMatchArray) => boolean = () => true): Range[] {
    return patterns.flatMap((p) => [...this.text.matchAll(p)].filter(only).map((m): Range => [this.from[m.index!]!, this.to[m.index! + m[0].length - 1]!]));
  }
}

function language(title: string, text: string): string {
  const words = text.toLowerCase().match(/[a-zà-ÿ]+/g) ?? [];
  const counts = languages.map(([name, list]) => [name, words.filter((w) => list.has(w)).length] as const);
  const english = counts.find(([name]) => name === 'en')![1];
  if (counts.reduce((sum, [, n]) => sum + n, 0) >= 4) {
    const [name, n] = counts.filter(([other]) => other !== 'en').reduce((a, b) => (b[1] > a[1] ? b : a));
    return n >= 4 && n >= 1.5 * english ? name : 'en';
  }
  return title.search(R.finnishTitle) >= 0 ? 'fi' : title.search(R.swedishTitle) >= 0 ? 'sv' : 'en';
}

/** The career stage an ad is for, and the rules that settled it. */
function level(title: string, text: string, years: number | null): [Stage, RegExp[]] {
  const juniorTitle = found(R.junior, title);
  const seniorText = found(R.seniorText, text);
  const juniorText = found(R.junior, text);
  if (found(R.seniorTitle, title) && !juniorTitle) return ['senior', R.seniorTitle];
  if (found(R.trainee, text)) return ['trainee', R.trainee];
  if (found(R.graduate, text)) return ['graduate', R.graduate];
  if (seniorText && !juniorText) return ['senior', R.seniorText];
  if (juniorTitle) return ['junior', R.junior];
  // Stated years outrank "junior" in the text, which is often "you will mentor junior engineers".
  if (years !== null && years >= 5) return ['senior', []];
  if (years !== null && years >= 3) return ['mid', []];
  if (juniorText && !seniorText) return ['junior', R.junior];
  if (found(R.mid, text)) return ['mid', R.mid];
  if (years !== null && years >= 1) return ['junior', []];
  return ['unknown', []];
}

const DAY = 86_400_000;
const day = (year: number, month: number, date: number) => {
  const d = new Date(Date.UTC(year, month - 1, date));
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === date ? d.getTime() : null;
};

/** The closing date the ad states. Without a year it is the next time that day comes round. */
function deadline(tidy: Tidy, today: number): [string, Range] | null {
  const read = [
    ([, y, m, d]: string[]) => day(Number(y), Number(m), Number(d)),
    ([, d, m, y]: string[]) => dated(months[m!.toLowerCase()]!, Number(d), y),
    ([, m, d, y]: string[]) => dated(months[m!.toLowerCase()]!, Number(d), y),
  ];
  const dated = (month: number, date: number, year?: string) => {
    if (year) return day(Number(year), month, date);
    const now = new Date(today).getUTCFullYear();
    const next = day(now, month, date);
    return next !== null && next < today - 7 * DAY ? day(now + 1, month, date) : next;
  };
  for (const [i, pattern] of R.deadlines.entries()) {
    const match = tidy.text.matchAll(pattern).next().value;
    const at = match ? read[i]!(match) : null;
    if (at === null) continue;
    if (at < today - 7 * DAY || at > today + 400 * DAY) return null;
    return [new Date(at).toISOString().slice(0, 10), tidy.find([pattern])[0]!];
  }
  return null;
}

/** Reads a job ad with SweJobs' own rules. The first line counts as the title. */
export function readAd(raw: string, now = new Date()): Reading {
  const line = raw.split('\n', 1)[0]!;
  const title = line.length <= 140 ? line : '';
  const tidy = Tidy.of(raw).swap(/\s+/g, () => ' ');
  const { text } = tidy;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  // Universities write that "some posts" are classified. That sentence says nothing about this one.
  const plain = tidy.swap(R.clearanceNotice, () => ' ');
  // "Five years" and "four (4) years" are read as 5 and 4.
  const counted = tidy.swap(R.numberBeforeYears, ([, word]) => String(numbers[word!.toLowerCase()]));
  const asked = R.years.flatMap((p) => [...counted.text.matchAll(p)].flatMap((m) => m.slice(1).filter(Boolean).map(Number))).filter((n) => n < 40);
  const none = found(R.noExperience, text);
  const years = none ? 0 : asked.length ? Math.min(...asked) : null;

  const [stage, because] = level(title, text, years);
  const citizenship = found(R.citizenship, text);
  const clearance = found(R.clearance, plain.text);
  const visa = citizenship || clearance || found(R.visaNo, text) ? 'no' : found(R.visaYes, text) ? 'yes' : found(R.relocation, text) ? 'relocation' : null;
  const closes = deadline(tidy, today);

  const mark = (fact: Fact, ranges: Range[]) => ranges.map(([from, to]): Mark => ({ fact, from, to }));
  const inTitle = ([, to]: Range) => to <= title.length;
  return {
    swedish: found(R.swedish, text),
    citizenship,
    clearance,
    years,
    stage,
    visa,
    deadline: closes && closes[0],
    language: language(title, text),
    marks: [
      ...mark('swedish', tidy.find(R.swedish)),
      ...mark('citizenship', tidy.find(R.citizenship)),
      ...mark('clearance', plain.find(R.clearance)),
      ...mark('years', none ? tidy.find(R.noExperience) : counted.find(R.years, (m) => m.slice(1).some((n) => n !== undefined && Number(n) === years))),
      ...mark('level', because === R.seniorTitle ? tidy.find(because).filter(inTitle) : tidy.find(because)),
      ...mark('visa', tidy.find(visa === 'no' ? R.visaNo : visa === 'yes' ? R.visaYes : visa ? R.relocation : [])),
      ...mark('deadline', closes ? [closes[1]] : []),
    ],
  };
}

/** What the job board does with it: leaves it out for everyone, keeps it off the junior list, or shows it. */
export function decide(ad: Reading): 'out' | 'senior' | 'in' {
  if (ad.swedish || ad.citizenship || ad.clearance || ['fi', 'no', 'da', 'de'].includes(ad.language)) return 'out';
  if (ad.stage === 'senior' || (ad.years ?? 0) >= 3) return 'senior';
  return 'in';
}
