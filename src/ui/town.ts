import { scoreMarks } from '../lib/town';
import { clamp } from '../lib/noise';
import type { TownScene } from '../scenes/town';
import { h } from './dom';
import { onStage } from './stage';

export function townDemo(root: HTMLElement, scene: TownScene) {
  const section = root.closest('section')!;
  const { buildings } = scene.town;
  const fresh = buildings.filter((b) => b.isNew).length;
  const marked = new Set<number>();
  let answer = false;
  let split = 0.5;

  const slider = h('input', { id: 'split', type: 'range', min: 0, max: 100, value: 50, 'aria-valuetext': 'Half earlier photo, half later photo', oninput: () => slide(Number(slider.value) / 100) });
  const said = h('p', { class: 'verdict', role: 'status' });
  const boxes = buildings.map((_, i) =>
    h('input', {
      type: 'checkbox',
      'aria-label': `Building ${i + 1}, ${buildings[i]!.isNew ? 'only in the later photo' : 'in both photos'}`,
      onchange: () => toggle(i),
      onfocus: () => scene.mark(marked, answer, i),
      onblur: () => scene.mark(marked, answer),
    }),
  );

  root.append(
    h('h3', {}, 'Find what was built'),
    h('p', {}, `The town is made up. Drag the line to wipe between the earlier photo in blue and the later one in orange, then click the ${fresh} buildings that are new.`),
    h('div', { class: 'slide' }, h('label', { for: 'split' }, 'Move the line'), slider),
    h('fieldset', { class: 'marks' }, h('legend', {}, 'Mark buildings with the keyboard'), ...boxes),
    h(
      'p',
      { class: 'links' },
      h('button', { type: 'button', onclick: () => score() }, 'Score my marks'),
      h('button', { type: 'button', class: 'plain', onclick: () => reveal() }, 'Show the answer'),
      h('button', { type: 'button', class: 'plain', onclick: () => clear() }, 'Clear'),
    ),
    said,
  );

  const count = () => (marked.size === 1 ? '1 building marked.' : `${marked.size} buildings marked.`);

  function slide(to: number) {
    split = clamp(to);
    slider.value = String(Math.round(split * 100));
    slider.setAttribute('aria-valuetext', `${Math.round(split * 100)}% earlier photo`);
    scene.slide(split);
  }

  function toggle(i: number) {
    if (marked.has(i)) marked.delete(i);
    else marked.add(i);
    boxes[i]!.checked = marked.has(i);
    answer = false;
    said.textContent = marked.size ? count() : 'Nothing marked yet.';
    scene.mark(marked, answer);
  }

  function score() {
    const s = scoreMarks(buildings, marked);
    if (!marked.size) {
      said.textContent = 'Nothing marked yet. Click a building that is only in the later photo.';
      return;
    }
    const extra = s.wrong ? ` ${s.wrong} of your marks ${s.wrong === 1 ? 'was' : 'were'} already there.` : '';
    said.textContent = `Your IoU is ${s.iou.toFixed(3)}. You found ${s.found} of ${s.total} new buildings.${extra} ${
      s.iou === 1 ? 'A perfect score, on a much easier town than the real photos.' : 'IoU is the area you got right, divided by everything you marked or missed.'
    }`;
    answer = s.iou === 1;
    scene.mark(marked, answer);
  }

  function reveal() {
    answer = true;
    slide(0);
    said.textContent = `The ${fresh} new buildings are outlined.`;
    scene.mark(marked, answer);
  }

  function clear() {
    marked.clear();
    boxes.forEach((b) => (b.checked = false));
    answer = false;
    said.textContent = 'Nothing marked yet.';
    slide(0.5);
    scene.mark(marked, answer);
  }

  // Drag anywhere to move the line, click a building to mark it.
  const stage = section.querySelector<HTMLElement>('.stage')!;
  stage.classList.add('drag');
  let start: { x: number; y: number; split: number; moved: boolean } | null = null;
  onStage(
    section,
    (x, y, e) => {
      if (e.type === 'pointerdown') {
        start = { x, y, split, moved: false };
        stage.setPointerCapture(e.pointerId);
      } else if (start) {
        if (Math.abs(x - start.x) > 5) start.moved = true;
        if (start.moved) slide(scene.across(x) - scene.across(start.x) + start.split);
      } else {
        const over = scene.at(x, y);
        stage.style.cursor = over >= 0 ? 'pointer' : '';
      }
    },
    () => {},
  );
  stage.addEventListener('pointerup', () => {
    if (start && !start.moved) {
      const i = scene.at(start.x, start.y);
      if (i >= 0) toggle(i);
    }
    start = null;
  });
  stage.addEventListener('pointercancel', () => (start = null));
  clear();
}
