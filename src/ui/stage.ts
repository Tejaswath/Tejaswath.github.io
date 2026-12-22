export const wide = matchMedia('(min-width: 62rem)');

/** Sections whose picture fills the window and stays put while the text scrolls past. */
export const pinned = new WeakSet<Element>();

/** Where a section's picture starts in the window. */
export function offset(section: Element): number {
  const r = section.getBoundingClientRect();
  if (!pinned.has(section) || r.top > 0) return r.top;
  return Math.min(0, r.bottom - Math.min(innerHeight, r.height));
}

/** Report where the pointer is on a section's picture, in the picture's own coordinates. */
export function onStage(section: Element, move: (x: number, y: number, e: PointerEvent) => void, leave: () => void) {
  const stage = section.querySelector<HTMLElement>('.stage')!;
  const tell = (e: PointerEvent) => move(e.clientX, e.clientY - offset(section), e);
  stage.addEventListener('pointermove', tell);
  stage.addEventListener('pointerdown', tell);
  stage.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') leave();
  });
}
