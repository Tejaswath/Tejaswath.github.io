type Child = Node | string | null | false;
type Props = Record<string, string | number | boolean | EventListener | undefined>;

function fill<E extends Element>(el: E, props: Props, children: Child[]): E {
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else if (value !== false && value !== undefined) el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return el;
}

/** Create an element. `on…` props become listeners, everything else becomes an attribute. */
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]) => fill(document.createElement(tag), props, children);

/** The same for the parts of a drawing. */
export const s = <K extends keyof SVGElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]) => fill(document.createElementNS('http://www.w3.org/2000/svg', tag), props, children);

/** Run once, the first time an element comes near the window. A negative margin waits until it is well inside. */
export function whenNear(el: Element, run: () => void, margin = '50% 0px') {
  const watch = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      watch.disconnect();
      run();
    },
    { rootMargin: margin },
  );
  watch.observe(el);
}

/** True for people who asked their device for less motion. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
