import news from '../data/new-buildings.json';
import { h } from './dom';

/** Two photos on top of each other, with a line to drag between them. */
export function compare(pair: HTMLElement) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${news.width} ${news.height}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', news.path);
  svg.append(path);

  const slider = h('input', {
    type: 'range',
    min: 0,
    max: 100,
    step: 0.1,
    value: 42,
    'aria-label': 'How much of the 2009 photo to show',
    oninput: () => set(Number(slider.value)),
  });
  const set = (v: number) => {
    pair.style.setProperty('--at', `${v}%`);
    slider.setAttribute('aria-valuetext', `${Math.round(v)}% of 2009, the rest is 2026`);
  };

  pair.append(svg, h('span', { class: 'edge' }), h('span', { class: 'year then' }, '2009'), h('span', { class: 'year today' }, '2026'), slider);
  pair.classList.add('ready');
  set(42);
}
