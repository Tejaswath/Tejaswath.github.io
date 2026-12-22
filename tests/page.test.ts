import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manual } from '../src/data/manual';
import { CLEANER, HOME, KWH } from '../src/ui/advisor';
import { figure } from '../src/ui/figures';

const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('the page', () => {
  it('gives the same example as the carbon advisor demo', () => {
    expect([HOME.grams, CLEANER.grams, KWH]).toEqual([75, 25, 500]);
    for (const part of [`a ${KWH} kWh job is waiting in ${HOME.name}`, `at ${HOME.grams} g of`, `${CLEANER.name} is at ${CLEANER.grams} g`]) expect(page).toContain(part);
  });

  it('has everything the code looks for', () => {
    const code = fs.readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const wanted = [...code.matchAll(/\$(?:<\w+>)?\('([\w-]+)'\)/g)].map((m) => m[1]!);
    expect(wanted.length).toBeGreaterThan(8);
    for (const id of wanted) expect(page).toContain(`id="${id}"`);
  });

  it('only links to sections and files that exist', () => {
    for (const [, id] of page.matchAll(/href="#([\w-]+)"/g)) expect(page).toContain(`id="${id}"`);
    for (const [, file] of page.matchAll(/(?:href|src)="\/([\w./-]+)"/g)) expect(fs.existsSync(new URL(file!.startsWith('src/') ? `../${file}` : `../public/${file}`, import.meta.url)), file).toBe(true);
  });

  it('has a drawing for every page of the manual, with the part it is about picked out', () => {
    for (const p of manual) expect(figure(p.page), `page ${p.page}`).toContain('class="hot"');
  });
});
