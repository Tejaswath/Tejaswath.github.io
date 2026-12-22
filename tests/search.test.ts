import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manual } from '../src/data/manual';
import { ManualSearch, type Mode, stem } from '../src/lib/search';
import { vectorsFrom } from '../src/lib/vectors';
import { testScores } from '../src/data/scores';
import { heldOut, tuned, uncovered } from './manual-questions';

const file = (name: string) => fs.readFileSync(new URL(`../public/data/${name}`, import.meta.url));
const vectors = vectorsFrom(file('words.txt').toString('utf8').split('\n'), new Uint8Array(file('words.bin')));
const search = new ManualSearch(manual, vectors);
const firstRight = (set: [string, number][], mode: Mode) => set.filter(([q, page]) => search.search(q, mode).hits[0]?.passage.page === page).length;

describe('manual search', () => {
  it('scores what the page says it scores on the questions kept aside', () => {
    expect(heldOut).toHaveLength(testScores.questions);
    expect(firstRight(heldOut, 'words')).toBe(testScores.words);
    expect(firstRight(heldOut, 'meaning')).toBe(testScores.meaning);
    expect(firstRight(heldOut, 'both')).toBe(testScores.both);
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

  it('says so when the manual has no answer', () => {
    const refused = [...uncovered.tuned, ...uncovered.heldOut].filter((q) => search.search(q).found !== 'yes').length;
    expect(refused).toBeGreaterThanOrEqual(19);
    expect(search.search('how do I make coffee?').found).toBe('none');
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
