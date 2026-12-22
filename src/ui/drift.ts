import { ks, psi, shares, statusOf } from '../lib/drift';
import { clamp, normals, seeded } from '../lib/noise';
import type { Mountain } from '../scenes/mountain';
import { h } from './dom';

export const MEAN = 42000;
const SPREAD = 6200;
const crowns = (x: number) => `${Math.round(x).toLocaleString('en-GB').replaceAll(',', ' ')} kr`;

export function driftDemo(root: HTMLElement, scene: Mountain) {
  // Made-up customers, the same ones on every visit.
  const next = normals(seeded(42));
  const learned = Float32Array.from({ length: 2000 }, () => MEAN + SPREAD * next());
  const month = Float32Array.from({ length: 400 }, () => next());
  const expected = shares(learned, MEAN - 3 * SPREAD, MEAN + 3 * SPREAD);

  let shift = 0;
  let split = 0;
  const slider = h('input', { id: 'income', type: 'range', min: -15000, max: 15000, step: 250, value: 0, oninput: () => {
    shift = Number(slider.value);
    apply();
  } });
  const average = h('output', { for: 'income' });
  const first = h('p', { class: 'verdict', role: 'status' });
  const second = h('p', { class: 'soft' });
  const jump = (label: string, to: number, apart: number) =>
    h('button', { type: 'button', class: 'plain', onclick: () => {
      shift = to;
      split = apart;
      slider.value = String(to);
      apply();
    } }, label);

  root.append(
    h('h3', {}, 'Drag the mountain'),
    h('p', {}, "The mountain is this month's 400 customers, sorted by income. The reflection is the customers the model learned from. I made them all up."),
    h('div', { class: 'slide' }, h('label', { for: 'income' }, 'Average income this month'), average, slider),
    h('p', { class: 'examples' }, 'Try ', jump('nothing changed', 0, 0), jump('incomes drop', -11000, 0), jump('same average, two groups', 0, 9500)),
    first,
    second,
  );

  function apply() {
    const values = month.map((z, i) => MEAN + shift + (split ? SPREAD * 0.6 * z + (i % 2 ? split : -split) : SPREAD * z));
    const score = psi(expected, shares(values, MEAN - 3 * SPREAD, MEAN + 3 * SPREAD));
    const status = statusOf(score);
    const test = ks(learned, values);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    average.textContent = crowns(Math.round(mean / 100) * 100);
    slider.setAttribute('aria-valuetext', average.textContent);
    first.className = `verdict ${status}`;
    first.textContent =
      `PSI ${score.toFixed(2)}. ` +
      { green: 'Under 0.1, so DriftWatch stays quiet.', yellow: 'Between 0.1 and 0.25, so DriftWatch marks the run yellow.', red: 'Over 0.25, so DriftWatch marks the run red and opens a GitHub issue.' }[status];
    second.textContent = `Kolmogorov-Smirnov: the widest gap between the two groups is ${Math.round(test.distance * 100)}%. ${
      test.p < 0.001 ? 'Chance would almost never do that.' : test.p < 0.05 ? 'That is unlikely to be chance.' : 'Chance alone can explain that.'
    }`;
    scene.set(learned, values, status);
  }

  const stage = root.closest('section')!.querySelector<HTMLElement>('.stage')!;
  stage.classList.add('drag');
  let held: { x: number; from: number } | null = null;
  stage.addEventListener('pointerdown', (e) => {
    held = { x: e.clientX, from: shift };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!held) return;
    shift = clamp(held.from + (e.clientX - held.x) * scene.perPixel(), -15000, 15000);
    slider.value = String(shift);
    apply();
  });
  for (const end of ['pointerup', 'pointercancel'] as const) stage.addEventListener(end, () => (held = null));
  apply();
}
