import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import first from '../src/data/first.json';
import { manual } from '../src/data/manual';
import { ManualSearch, type Mode, stem } from '../src/lib/search';
import { vectorsFrom } from '../src/lib/vectors';
import { heldOut, tuned, uncovered } from './manual-questions';

const file = (name: string) => fs.readFileSync(new URL(`../public/data/${name}`, import.meta.url));
const vectors = vectorsFrom(file('words.txt').toString('utf8').split('\n'), new Uint8Array(file('words.bin')));
const search = new ManualSearch(manual, vectors);
const firstRight = (set: [string, number][], mode: Mode) => set.filter(([q, page]) => search.search(q, mode).hits[0]?.passage.page === page).length;

const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('manual search', () => {
  it('puts the right page first for 28 of 30 questions kept aside, more than words or meaning alone', () => {
    expect(heldOut).toHaveLength(30);
    expect((['words', 'meaning', 'both'] as const).map((mode) => firstRight(heldOut, mode))).toEqual([21, 23, 28]);
    expect(page).toContain('28 of 30 test questions. Words alone get 21, and meaning alone 23.');
  });

  it('puts the right page in the top three for nearly every question', () => {
    const all = [...tuned, ...heldOut];
    const inTop = all.filter(([q, page]) => search.search(q).hits.some((h) => h.passage.page === page)).length;
    expect(inTop).toBeGreaterThanOrEqual(58);
  });

  it('finds an error code exactly, however it is typed', () => {
    for (const q of ['E07', 'e07', 'E-07', 'e 7', 'error 7', 'error code 07', 'what is E07?', 'error e07 again']) expect(search.search(q).hits[0]!.passage.page).toBe(15);
    expect(search.search('40-118').hits[0]!.passage.page).toBe(41);
    expect(search.search('the 40-118 gear').hits[0]!.passage.page).toBe(41);
    expect(search.search('error 11').hits[0]!.passage.page).toBe(21);
  });

  // The page opens with this answer. After a change to the search, `npx vitest run -u` writes it again.
  it('opens with the same answer the search gives', async () => {
    const short = (n: number) => Number(n.toFixed(3));
    const { found, hits } = search.search(first.question, 'both', 4);
    const answer = { question: first.question, found, hits: hits.map(({ passage, score, words, meaning, links }) => ({ page: passage.page, score: short(score), words: short(words), meaning: short(meaning), links: links.map((l) => ({ ...l, strength: short(l.strength) })) })) };
    await expect(`${JSON.stringify(answer, null, 2)}\n`).toMatchFileSnapshot('../src/data/first.json');
  });

  it('says so when the manual has no answer', () => {
    const refused = [...uncovered.tuned, ...uncovered.heldOut].filter((q) => search.search(q).found !== 'yes').length;
    expect(refused).toBeGreaterThanOrEqual(19);
    expect(search.search('how do I make coffee?').found).toBe('none');
  });

  it('shows how much of the question is on each page', () => {
    expect(search.search('E07').hits[0]!.words).toBe(1);
    expect(search.search('thunder hit the station').hits[0]).toMatchObject({ passage: { page: 39 }, words: 0 });
    for (const { words, meaning } of search.search('how do I make coffee', 'both', manual.length).hits) {
      expect(words).toBeLessThan(0.5);
      expect(meaning).toBeLessThanOrEqual(1);
    }
  });

  it('needs both searches: words miss the thunder, and meaning is not sure about the code', () => {
    expect(search.search('thunder hit the station', 'words').hits[0]!.passage.page).not.toBe(39);
    expect((['meaning', 'both'] as const).map((mode) => search.search('E07', mode).found)).toEqual(['close', 'yes']);
  });

  it('shows which words it lined up', () => {
    const [best] = search.search('the motor is making an odd grinding noise').hits;
    expect(best!.passage.page).toBe(41);
    expect(best!.links.find((l) => l.asked === 'grinding')).toMatchObject({ found: 'grinding', same: true });
  });

  it('answers empty, odd and very long input without failing', () => {
    for (const q of ['', '   ', 'the of and', '???', '🐦🐦', 'ÅÄÖ', '<script>alert(1)</script>', 'zzzzqqqq'.repeat(40), 'ice '.repeat(3000)]) {
      const a = search.search(q);
      expect(['yes', 'close', 'none']).toContain(a.found);
      for (const h of a.hits) expect(Number.isFinite(h.score)).toBe(true);
    }
    expect(search.search('').hits).toEqual([]);
  });

  it('works on words alone before the vectors have loaded', () => {
    const plain = new ManualSearch(manual, () => null);
    expect(plain.search('grinding noise', 'words').hits[0]!.passage.page).toBe(41);
  });

  it('stems without touching codes', () => {
    expect(stem('nesting')).toBe(stem('nests'));
    expect(stem('e07')).toBe('e07');
  });
});
