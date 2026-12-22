import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manual } from '../src/data/manual';
import { CLEANER, HOME, kilos, LIMIT, policy } from '../src/lib/agent';
import { figure } from '../src/ui/figures';

const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const files = [...page.matchAll(/(?:href|src|srcset)="([^"]+)"/g)].flatMap(([, value]) => value!.split(',').map((part) => part.trim().split(' ')[0]!)).filter((file) => file.startsWith('/') && file !== '/');
const tags = (pattern: RegExp) => [...page.matchAll(pattern)].map(([tag]) => tag);
const value = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

describe('the page', () => {
  it('has everything the code looks for', () => {
    const code = fs.readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const wanted = [...code.matchAll(/\$(?:<\w+>)?\('([\w-]+)'\)/g)].map((m) => m[1]!);
    expect(wanted.length).toBeGreaterThan(5);
    for (const id of wanted) expect(page).toContain(`id="${id}"`);
  });

  it('has a panel for every tab, with only the chosen one open', () => {
    const tabs = tags(/<button[^>]*role="tab"[^>]*>/g);
    const panels = tags(/<div[^>]*role="tabpanel"[^>]*>/g);
    expect(tabs).toHaveLength(5);
    expect(tabs.map((tab) => [value(tab, 'aria-controls'), value(tab, 'id')])).toEqual(panels.map((panel) => [value(panel, 'id'), value(panel, 'aria-labelledby')]));
    tabs.forEach((tab, i) => expect(value(tab, 'aria-selected') === 'true').toBe(!panels[i]!.includes('data-off')));
  });

  it('only links to sections and files that exist', () => {
    for (const [, id] of page.matchAll(/href="#([\w-]+)"/g)) expect(page).toContain(`id="${id}"`);
    expect(files.length).toBeGreaterThan(15);
    for (const file of files) expect(fs.existsSync(new URL(/^\/(src|node_modules)\//.test(file) ? `..${file}` : `../public${file}`, import.meta.url)), file).toBe(true);
  });

  it('loads nothing from other sites', () => {
    for (const tag of tags(/<(?:script|img|source|iframe)\b[^>]*>|<link\b[^>]*rel="(?:stylesheet|icon|preload)"[^>]*>/g)) expect(tag).not.toMatch(/(?:src|srcset|href)="(?:https?:)?\/\//);
  });

  it('draws every score as long as the number next to it', () => {
    const scores = [...page.matchAll(/<td style="--v: ([\d.]+)">([\d.]+)<\/td>/g)];
    expect(scores).toHaveLength(9);
    for (const [, length, number] of scores) expect(Number(length).toFixed(3)).toBe(number);
  });
});

describe('the demos', () => {
  it('have a drawing for every page of the manual, with the part it is about picked out', () => {
    for (const p of manual) expect(figure(p.page), `page ${p.page}`).toContain('class="hot"');
  });

  it('ask a manager only when the grid is over the limit, and offer to move only within it', () => {
    expect(policy(HOME.grams)).toEqual([]);
    expect(policy(HOME.grams - 1)).toEqual(['run_local', 'route', 'postpone']);
    expect(policy(CLEANER.grams)).toEqual(['run_local', 'route', 'postpone']);
    expect(policy(CLEANER.grams - 1)).toEqual(['run_local', 'postpone']);
    expect(policy(LIMIT)).toContain('route');
    expect([kilos(HOME.grams), kilos(CLEANER.grams)]).toEqual([37.5, 12.5]);
  });
});
