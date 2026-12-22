import { calm, h, s } from './dom';

export interface Box {
  id: string;
  label: string;
  note?: string;
  /** The name of the step in the project's code. */
  code?: string;
  /** Where it goes in the grid, as a CSS grid-area. */
  at: string;
}

export interface Wire {
  from: string;
  to: string;
  /** Leaves from the left side of the first box and goes straight down to the second. */
  side?: boolean;
  /** Goes straight down from the first box and into the left side of the second. */
  into?: boolean;
  arrow?: boolean;
  /** Words halfway along the line. */
  label?: string;
}

const name = (from: string, to: string) => `${from} ${to}`;

/** A line that turns corners at right angles, with the corners rounded off. */
function elbow(x1: number, y1: number, x2: number, y2: number, down: boolean): string {
  const [dx, dy] = [x2 - x1, y2 - y1];
  if (Math.abs(down ? dx : dy) < 1.5) return down ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}H${x2}`;
  const r = Math.min(8, Math.abs(dx) / 2, Math.abs(dy) / 2);
  const [sx, sy] = [Math.sign(dx) * r, Math.sign(dy) * r];
  if (down) {
    const m = y1 + dy / 2;
    return `M${x1} ${y1}V${m - sy}Q${x1} ${m} ${x1 + sx} ${m}H${x2 - sx}Q${x2} ${m} ${x2} ${m + sy}V${y2}`;
  }
  const m = x1 + dx / 2;
  return `M${x1} ${y1}H${m - sx}Q${m} ${y1} ${m} ${y1 + sy}V${y2 - sy}Q${m} ${y2} ${m + sx} ${y2}H${x2}`;
}

/** Boxes laid out by CSS, joined by lines that are worked out from where the boxes ended up. */
export class Diagram {
  readonly el: HTMLElement;
  readonly boxes = new Map<string, HTMLElement>();
  private svg = s('svg', { 'aria-hidden': 'true' });
  private wires = new Map<string, { path: SVGPathElement; tip: SVGPathElement | null; tag: HTMLElement | null; wire: Wire }>();

  constructor(boxes: Box[], wires: Wire[], picked?: (box: Box) => void) {
    for (const wire of wires) {
      const path = s('path', { class: 'wire' });
      const tip = wire.arrow === false ? null : s('path', { class: 'tip' });
      const tag = wire.label === undefined ? null : h('p', { class: `tag ${wire.side ? 'over' : ''}` }, wire.label);
      this.wires.set(name(wire.from, wire.to), { path, tip, tag, wire });
      this.svg.append(path);
      if (tip) this.svg.append(tip);
    }
    for (const box of boxes) {
      const inside = [box.label, box.note ? h('small', {}, box.note) : null, box.code ? h('small', {}, h('code', {}, box.code)) : null];
      const style = `grid-area: ${box.at}`;
      this.boxes.set(box.id, picked ? h('button', { type: 'button', class: 'box', style, 'aria-pressed': 'false', 'data-id': box.id, onclick: () => picked(box) }, ...inside) : h('div', { class: 'box', style, 'data-id': box.id }, ...inside));
    }
    this.el = h('div', { class: 'diagram grid' }, this.svg, ...this.boxes.values(), ...[...this.wires.values()].map((w) => w.tag));
    const watch = new ResizeObserver(() => this.draw());
    watch.observe(this.el);
    for (const box of this.boxes.values()) watch.observe(box);
  }

  private draw() {
    const base = this.el.getBoundingClientRect();
    for (const { path, tip, tag, wire } of this.wires.values()) {
      const line = (d: string, end: string) => {
        path.setAttribute('d', d);
        tip?.setAttribute('d', end);
        if (!tag) return;
        const half = path.getPointAtLength(path.getTotalLength() * (wire.side ? 0.62 : 0.5));
        tag.style.left = `${half.x}px`;
        tag.style.top = `${half.y}px`;
      };
      const [a, b] = [this.boxes.get(wire.from)!.getBoundingClientRect(), this.boxes.get(wire.to)!.getBoundingClientRect()];
      if (wire.side) {
        const [x, y, end] = [b.left + b.width / 2 - base.left, a.top + a.height / 2 - base.top, b.top - base.top];
        line(`M${a.left - base.left} ${y}H${x + 8}Q${x} ${y} ${x} ${y + 8}V${end}`, `M${x} ${end}l-4 -7h8z`);
        continue;
      }
      if (wire.into) {
        const [x, y, end] = [a.left + a.width / 2 - base.left, b.top + b.height / 2 - base.top, b.left - base.left];
        line(`M${x} ${a.bottom - base.top}V${y - 8}Q${x} ${y} ${x + 8} ${y}H${end}`, `M${end} ${y}l-7 -4v8z`);
        continue;
      }
      const across = b.left >= a.right - 2;
      const [x1, y1, x2, y2] = across
        ? [a.right - base.left, a.top + a.height / 2 - base.top, b.left - base.left, b.top + b.height / 2 - base.top]
        : [a.left + a.width / 2 - base.left, a.bottom - base.top, b.left + b.width / 2 - base.left, b.top - base.top];
      line(elbow(x1, y1, x2, y2, !across), across ? `M${x2} ${y2}l-7 -4v8z` : `M${x2} ${y2}l-4 -7h8z`);
    }
  }

  /** Colour a line once something has gone along it. */
  light(from: string, to: string, on = true) {
    const it = this.wires.get(name(from, to));
    it?.path.classList.toggle('done', on);
    it?.tip?.classList.toggle('done', on);
  }

  /** Changes the words on a line for a moment. */
  tell(from: string, to: string, what: string) {
    const { tag } = this.wires.get(name(from, to))!;
    if (!tag) return;
    tag.textContent = what;
    if (!calm()) tag.animate({ opacity: [0, 1, 1, 0] }, { duration: 1500, easing: 'ease-out' }).onfinish = () => (tag.textContent = '');
  }

  clear() {
    for (const { path, tip } of this.wires.values()) {
      path.classList.remove('done');
      tip?.classList.remove('done');
    }
    for (const box of this.boxes.values()) box.classList.remove('on', 'wait');
    for (const dot of this.svg.querySelectorAll('.dot')) dot.remove();
  }

  dot(): SVGCircleElement {
    const dot = s('circle', { class: 'dot', r: 5.5, cx: -20, cy: -20 });
    this.svg.append(dot);
    return dot;
  }

  /** Moves a dot along a line. Gives false if it was taken away before it got there. */
  move(dot: SVGCircleElement, from: string, to: string, ms: number): Promise<boolean> {
    const { path } = this.wires.get(name(from, to))!;
    const put = (part: number) => {
      const p = path.getPointAtLength(part * path.getTotalLength());
      dot.setAttribute('cx', p.x.toFixed(1));
      dot.setAttribute('cy', p.y.toFixed(1));
    };
    return new Promise((done) => {
      const start = performance.now();
      const next = (now: number) => {
        if (!dot.isConnected) return done(false);
        const t = calm() ? 1 : Math.min(1, Math.max(0, (now - start) / ms));
        put(t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
        if (t < 1) requestAnimationFrame(next);
        else done(true);
      };
      requestAnimationFrame(next);
    });
  }
}

export const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, calm() ? 0 : ms));
