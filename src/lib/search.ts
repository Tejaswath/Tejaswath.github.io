export interface Passage {
  page: number;
  title: string;
  text: string;
}

export type Mode = 'words' | 'meaning' | 'both';

/** A word in the question and the closest word in the passage. */
export interface Link {
  asked: string;
  found: string;
  same: boolean;
  strength: number;
}

export interface Hit {
  passage: Passage;
  score: number;
  /** How much of the question is on the page, from 0 to 1. Rare words count for more. */
  words: number;
  /** How close the two are in meaning, from 0 to 1. */
  meaning: number;
  links: Link[];
}

export interface Answer {
  hits: Hit[];
  /** 'close' means these pages are the nearest, but may not answer it. 'none' means the manual doesn't cover it. */
  found: 'yes' | 'close' | 'none';
}

/** Looks up what a word means as a list of numbers. Null for words it has never seen. */
export type Vectors = (word: string) => Float32Array | null;

const STOP = new Set(
  'a an and are at be been but by can could did do does for from get got had has have how i if in into is it its just me my no not of off on once one or our out should so some than that the their them then there these they this to too up us was we were what when where which who whom why will with wont won t s don doesn isn you your'.split(' '),
);

/** "E-07", "e 7" and "error code 7" all mean E07. */
const codes = (s: string) => s.replace(/\be(?:rror)?(?: code)?[\s-]*0?(\d{1,2})\b(?!-)/g, (_, n: string) => `e${n.padStart(2, '0')}`);

export const words = (s: string) => codes(s.toLowerCase()).match(/[a-z]*\d[a-z\d-]*|[a-zåäöéü]+/g) ?? [];
const content = (s: string) => words(s).filter((w) => !STOP.has(w));

/** Rough stemming, so "nesting" finds "nests". Codes such as E07 are left alone. */
export function stem(w: string): string {
  if (/\d/.test(w) || w.length < 5) return w.length === 4 && w.endsWith('s') ? w.slice(0, 3) : w;
  return w.replace(/(ings|ing|ies|ers|er|ed|es|s|y|e)$/, '');
}

const unit = (v: Float32Array) => {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
};
const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
};

const K1 = 1.2;
const B = 0.75;

/** Settled on the questions in tests/manual-questions.ts, then checked on questions it hadn't seen. */
const SURE = 0.43;
const MAYBE = 0.31;
/** Two words closer than this mean roughly the same thing. Below it, a match counts for nothing. */
const RELATED = 0.35;

interface Doc {
  passage: Passage;
  terms: string[];
  unique: { word: string; stem: string; vec: Float32Array | null }[];
  title: Float32Array | null;
  body: Float32Array | null;
}

/**
 * The same three steps as a real manual search, small enough for a browser: find by words (BM25),
 * find by meaning (word vectors), then rerank by lining up each word of the question with the passage.
 */
export class ManualSearch {
  private docs: Doc[];
  private seen = new Map<string, number>();
  private meanLength: number;

  constructor(
    passages: Passage[],
    private vectors: Vectors,
  ) {
    this.docs = passages.map((passage) => {
      const w = [...content(passage.title), ...content(passage.title), ...content(passage.text)];
      return {
        passage,
        terms: w.map(stem),
        unique: [...new Set(w)].map((word) => ({ word, stem: stem(word), vec: this.unitVector(word) })),
        title: this.average(passage.title),
        body: this.average(`${passage.title}. ${passage.text}`),
      };
    });
    for (const d of this.docs) for (const t of new Set(d.terms)) this.seen.set(t, (this.seen.get(t) ?? 0) + 1);
    this.meanLength = this.docs.reduce((a, d) => a + d.terms.length, 0) / this.docs.length;
  }

  private unitVector(word: string) {
    const v = this.vectors(word);
    return v && unit(v);
  }

  private average(text: string): Float32Array | null {
    let sum: Float32Array | null = null;
    for (const w of words(text)) {
      const v = this.vectors(w);
      if (!v) continue;
      sum ??= new Float32Array(v.length);
      for (let i = 0; i < v.length; i++) sum[i]! += v[i]!;
    }
    return sum && unit(sum);
  }

  private rarity(term: string) {
    const n = this.seen.get(term) ?? 0;
    return Math.log(1 + (this.docs.length - n + 0.5) / (n + 0.5));
  }

  private byWords(terms: string[]): number[] {
    return this.docs.map((d) =>
      terms.reduce((sum, t) => {
        const f = d.terms.filter((x) => x === t).length;
        return f ? sum + (this.rarity(t) * f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.terms.length) / this.meanLength)) : sum;
      }, 0),
    );
  }

  private byMeaning(query: string): number[] {
    const q = this.average(query);
    return this.docs.map((d) => (q && d.title && d.body ? 0.5 * dot(q, d.title) + 0.5 * dot(q, d.body) : 0));
  }

  /** For every word asked, the closest word in the passage. */
  private lineUp(asked: string[], d: Doc): Link[] {
    return asked.map((a) => {
      const s = stem(a);
      const v = this.unitVector(a);
      let best: Link = { asked: a, found: '', same: false, strength: 0 };
      for (const u of d.unique) {
        const same = u.stem === s;
        const strength = same ? 1 : v && u.vec ? dot(v, u.vec) : 0;
        if (strength > best.strength) best = { asked: a, found: u.word, same, strength };
      }
      return best;
    });
  }

  search(query: string, mode: Mode = 'both', limit = 3): Answer {
    const asked = [...new Set(content(query))].slice(0, 24);
    if (!asked.length) return { hits: [], found: 'none' };
    const terms = asked.map(stem);
    const lexical = this.byWords(terms);
    const semantic = this.byMeaning(query);
    const weights = terms.map((t) => this.rarity(t));
    const total = weights.reduce((a, b) => a + b, 0);

    const hits = this.docs
      .map((d, i): Hit => {
        const links = this.lineUp(asked, d);
        const fit = links.reduce((sum, l, k) => sum + (Math.max(0, l.strength - RELATED) / (1 - RELATED)) * weights[k]!, 0) / total;
        const shared = links.reduce((sum, l, k) => sum + (l.same ? weights[k]! : 0), 0) / total;
        const code = links.some((l) => l.same && /\d/.test(l.asked));
        const score = mode === 'words' ? lexical[i]! : mode === 'meaning' ? semantic[i]! : semantic[i]! + 0.35 * fit + (code ? 1 : 0);
        return { passage: d.passage, score, words: shared, meaning: Math.max(0, semantic[i]!), links };
      })
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    const best = hits[0]?.score ?? 0;
    // Counting words can't tell a good match from a lucky one, so it never says no.
    const found = mode === 'words' ? (best > 0 ? 'yes' : 'none') : best >= SURE ? 'yes' : best >= MAYBE ? 'close' : 'none';
    return { hits, found };
  }
}
