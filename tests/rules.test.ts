import { describe, expect, it } from 'vitest';
import ads from '../src/data/ads.json';
import { decide, readAd } from '../src/lib/rules';
import answers from './answers.json';

const today = new Date(2026, 11, 22);

describe('reading a job ad', () => {
  // The answers were saved by running the job board's own Python code, see scripts/make-rules.py.
  it.each(answers.map(({ text, answer }) => [text.split('\n')[0]!, text, answer] as const))('agrees with SweJobs about “%s”', (_, text, answer) => {
    expect(readAd(text, today)).toMatchObject(answer);
  });

  it('covers the ads in the demo', () => {
    expect(answers.slice(0, ads.length).map((a) => a.text)).toEqual(ads.map((a) => a.text));
    expect(ads.map((ad) => decide(readAd(ad.text, today)))).toEqual(['out', 'in', 'out']);
  });

  it('marks the words it went by, where they are in the original text', () => {
    const marked = (text: string) => Object.fromEntries(readAd(text, today).marks.map(({ fact, from, to }) => [fact, text.slice(from, to)]));
    expect(marked(ads[0]!.text)).toEqual({ swedish: 'fluent in Swedish', years: 'at least 3 years', deadline: 'Apply by 31 January 2027' });
    expect(marked(ads[2]!.text)).toMatchObject({ swedish: 'svenska i tal och skrift', citizenship: 'Svenskt medborgarskap', clearance: 'säkerhetsprövning', years: 'Minst fem års erfarenhet' });
    // An emoji takes two places in a string, which must not push the marks off the words.
    expect(marked('Developer 🚀🚀\nYou are fluent in Swedish 🇸🇪 and have 4 years of experience.')).toMatchObject({ swedish: 'fluent in Swedish', years: '4 years of experience' });
    expect(marked('Developer\n\nFluent   in\nSwedish.   Two   years of experience.')).toMatchObject({ swedish: 'Fluent   in\nSwedish', years: 'Two   years of experience' });
  });

  it('keeps senior roles off the junior list without leaving them out', () => {
    expect(decide(readAd('Senior Developer\nBuild things.', today))).toBe('senior');
    expect(decide(readAd('Developer\nAt least 4 years of experience.', today))).toBe('senior');
    expect(decide(readAd('Developer\nBuild things.', today))).toBe('in');
  });

  it('copes with an empty box and a wall of text', { timeout: 2000 }, () => {
    expect(readAd('', today).marks).toEqual([]);
    const long = `${'We build things for people. '.repeat(400)}Fluent Swedish.`;
    expect(readAd(long, today).swedish).toBe(true);
  });
});
