import { h } from './dom';

/** Two photos on top of each other, with a line to drag between them. */
export function compare(pair: HTMLElement) {
  const slider = h('input', { type: 'range', min: 0, max: 100, step: 0.1, value: 46, 'aria-label': 'How much of the 2011 photo to show', oninput: () => set(Number(slider.value)) });
  const set = (v: number) => {
    pair.style.setProperty('--at', `${v}%`);
    slider.setAttribute('aria-valuetext', `${Math.round(v)}% of 2011, the rest is 2016`);
  };
  pair.append(h('span', { class: 'edge' }), h('span', { class: 'year then' }, '2011'), h('span', { class: 'year today' }, '2016'), slider);
  set(46);
}
