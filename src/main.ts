import { buildAtlas, FONT } from './field/atlas';
import { Field } from './field/field';
import { type QuietRect, Renderer } from './field/renderer';
import { Matcher } from './field/shapes';
import { css, lchToRgb } from './lib/color';
import { nights } from './nights';
import { cvText, helloText } from './data/text';
import { AT_ONCE, type Box, type Frame, type Pointer, type Scene } from './scenes/scene';
import { LitPage } from './scenes/page';
import { Lighthouse } from './scenes/lighthouse';
import { manual } from './data/manual';
import { manualDemo } from './ui/manual';
import { rolesDemo } from './ui/roles';
import { offset, pinned, wide } from './ui/stage';
import { Sweden } from './scenes/sweden';
import { Nordic } from './scenes/nordic';
import { Mountain } from './scenes/mountain';
import { advisorDemo, startState } from './ui/advisor';
import { driftDemo, MEAN } from './ui/drift';
import { TownScene } from './scenes/town';
import { Globe } from './scenes/globe';
import { townDemo } from './ui/town';
import { globeDemo, PLACES } from './ui/globe';
import { markNav } from './ui/nav';

const canvas = document.querySelector<HTMLCanvasElement>('#field')!;
const sections = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
const quietEls = [...document.querySelectorAll<HTMLElement>('[data-quiet]')];
const page = document.documentElement;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const at = (id: string) => document.getElementById(id)!;

const myName = () => (innerWidth < 620 ? ['TEJAS', 'WATH', 'BARLA'] : ['TEJASWATH', 'BARLA']);
const name = new LitPage('aubergine', cvText, myName());
const hello = new LitPage('aubergine', helloText, ['HEJ']);
const lighthouse = new Lighthouse(manual);
const sweden = new Sweden();
const grid = new Nordic(startState());
const drift = new Mountain(MEAN);
const town = new TownScene();
const globe = new Globe(PLACES);
const scenes: Record<string, Scene> = { name, lighthouse, sweden, grid, drift, town, globe, hello };

manualDemo(at('manual'), (pages) => lighthouse.show(pages));
rolesDemo(at('roles'), sweden);
advisorDemo(at('advisor'), (state) => grid.show(state));
driftDemo(at('drift'), drift);
townDemo(at('town'), town);
globeDemo(at('globe'), globe);
markNav();

const whenIdle = (run: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 400 }) : setTimeout(run, 50));

async function start() {
  let renderer: Renderer;
  try {
    renderer = new Renderer(canvas);
  } catch {
    page.classList.remove('field'); // The page is complete without pictures.
    return;
  }
  await Promise.all([260, 800].map((w) => document.fonts.load(`${w} 16px ${FONT}`)));

  const field = new Field();
  const pointer: Pointer & { cx: number; cy: number } = { x: 0, y: 0, cx: -1, cy: -1, inside: false, down: false, stir: 0 };
  let active: HTMLElement | null = null;
  let paused = reduced.matches;
  let clock = 0;
  let last = 0;
  /** While motion is paused, frames are only drawn for a moment after something happens. */
  let awake = 0;
  const wake = () => (awake = performance.now() + 1200);
  const trial = { time: 0, frames: 0 };
  const word = document.querySelector<HTMLInputElement>('#word')!;

  /** Put the reader's own words in the lights, or my name when there are none. */
  function write() {
    const lines = word.value.trim().toUpperCase().split(/\s+/).filter(Boolean).slice(0, 3);
    name.write(lines.length ? lines : myName());
  }

  /** Pictures that still have to be prepared, with the space each one gets. */
  const waiting = new Map<HTMLElement, Frame>();
  let shape = '';

  function layout() {
    const w = page.clientWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const now = [w, h, dpr, page.scrollHeight, wide.matches].join();
    if (now === shape) return;
    shape = now;

    write();
    const cw = Math.min(9.6, Math.max(4.7, 3.3 + w * 0.0026));
    const ch = cw * 1.95;
    const atlas = buildAtlas(cw, ch, dpr);
    const matcher = new Matcher(atlas.shapes);
    renderer.resize(w, canvas.clientHeight, dpr);
    renderer.setAtlas(atlas);

    for (const el of sections) {
      const own = el.getBoundingClientRect();
      const box = el.querySelector('.stage')!.getBoundingClientRect();
      const words = el.querySelector('.head, .intro')!.getBoundingClientRect();
      // Big words are part of the page's layout. Every other picture gets the whole window where there's room.
      const hold = wide.matches && own.height >= h - 1 && !(scenes[el.dataset.scene!] instanceof LitPage);
      if (hold) pinned.add(el);
      else pinned.delete(el);
      const tall = hold ? h : own.height;
      const within = (r: DOMRect): Box => ({ left: r.left - own.left, right: r.right - own.left, top: r.top - own.top, bottom: r.bottom - own.top });
      waiting.set(el, {
        w: own.width,
        h: tall,
        cols: Math.ceil(own.width / cw),
        rows: Math.ceil(tall / ch),
        cw,
        ch,
        stage: hold ? { ...within(box), top: 0, bottom: h } : within(box),
        text: within(words),
        small: !wide.matches,
        atlas,
        matcher,
      });
    }

    // Only the picture on screen has to be ready now. The others get made while the reader reads.
    const el = current() ?? sections[0]!;
    prepare(el);
    field.resize(scenes[el.dataset.scene!]!.slots.count);
    active = null; // The next frame puts every character straight into place.
    whenIdle(prepareNext);
    wake();
  }

  function prepare(el: HTMLElement) {
    const frame = waiting.get(el);
    if (!frame) return;
    waiting.delete(el);
    const scene = scenes[el.dataset.scene!]!;
    scene.layout(frame);
    if (scene.slots.count > field.size) field.resize(scene.slots.count);
    if (scene === hello) at('count').textContent = `The last one is ${hello.slots.glyph.reduce((n, g) => n + (g ? 1 : 0), 0).toLocaleString('en-GB')} characters.`;
  }

  function prepareNext() {
    const next = waiting.keys().next().value;
    if (!next) return;
    prepare(next);
    whenIdle(prepareNext);
  }

  /** The section that fills most of the window. */
  function current(): HTMLElement | null {
    let best: HTMLElement | null = null;
    let most = 0;
    for (const el of sections) {
      const r = el.getBoundingClientRect();
      const seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) + (el === active ? innerHeight * 0.06 : 0);
      if (seen > most) {
        most = seen;
        best = el;
      }
    }
    return best;
  }

  function enter(el: HTMLElement) {
    prepare(el);
    const scene = scenes[el.dataset.scene!]!;
    const before = active;
    active = el;
    page.style.setProperty('--night', css(nights[scene.night]));
    themeColor.content = `rgb(${lchToRgb(nights[scene.night]).map(Math.round).join(', ')})`;
    scene.update(clock, paused ? AT_ONCE : 0, pointer);
    if (!before) {
      field.place(scene);
      renderer.tint(nights[scene.night][2], 1);
    } else field.fly(scene, offset(before) - offset(el));
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    // A frame's timestamp can lie before the moment we started counting, and time must never run backwards.
    const gap = Math.max(0, now - last);
    const dt = Math.min(1 / 30, gap / 1000);
    last = now;
    if (paused) {
      if (now > awake) return;
    } else {
      clock += dt;
      // Without a graphics chip this can crawl, and a still page beats a stuttering one.
      if (trial.time < 2500 && !waiting.size) {
        trial.time += Math.min(gap, 400);
        trial.frames++;
        if (trial.time >= 2500 && trial.frames < 40) pause(true);
      }
    }
    const el = current();
    if (!el) return;
    if (el !== active) enter(el);
    const scene = scenes[el.dataset.scene!]!;
    const top = offset(el);
    pointer.stir *= Math.exp(-dt * 5);
    pointer.x = pointer.cx;
    pointer.y = pointer.cy - top;
    scene.update(clock, paused ? AT_ONCE : dt, pointer);
    renderer.tint(nights[scene.night][2], 1 - Math.exp(-dt * 3.2));
    const count = field.step(dt, clock, top, pointer);
    const quiet: QuietRect[] = [];
    for (const q of quietEls) {
      const r = q.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && r.width) quiet.push(r);
    }
    renderer.draw(field.bytes, count, quiet);
  }

  page.classList.add('field');
  document.body.classList.add('field-on');
  layout();

  addEventListener('pointermove', (e) => {
    if (pointer.inside) pointer.stir = Math.min(1, pointer.stir + Math.hypot(e.clientX - pointer.cx, e.clientY - pointer.cy) / 130);
    pointer.cx = e.clientX;
    pointer.cy = e.clientY;
    pointer.inside = true;
  });
  page.addEventListener('pointerleave', () => (pointer.inside = false));
  addEventListener('pointerdown', (e) => {
    pointer.down = true;
    if (active && !(e.target as Element).closest('a, button, input, label')) field.knock(e.clientX, e.clientY - offset(active), 330);
  });
  addEventListener('pointerup', (e) => {
    pointer.down = false;
    if (e.pointerType !== 'mouse') pointer.inside = false;
  });

  let wait = 0;
  new ResizeObserver(() => {
    clearTimeout(wait);
    wait = window.setTimeout(layout, 120);
  }).observe(document.body);

  word.addEventListener('input', () => {
    write();
    if (active?.id === 'top') field.swap();
  });
  document.querySelector('#write')!.addEventListener('submit', (e) => e.preventDefault());

  const motion = document.querySelector<HTMLButtonElement>('#motion')!;
  function pause(on: boolean) {
    paused = field.still = on;
    motion.textContent = on ? 'Play motion' : 'Pause motion';
    wake();
  }
  motion.addEventListener('click', () => pause(!paused));
  reduced.addEventListener('change', () => pause(reduced.matches));
  pause(paused);
  for (const type of ['scroll', 'pointermove', 'pointerdown', 'input', 'click', 'keydown', 'focusin']) addEventListener(type, wake, { passive: true, capture: true });

  last = performance.now();
  requestAnimationFrame(frame);
}

void start();
