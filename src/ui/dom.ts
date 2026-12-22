type Child = Node | string | null | false;
type Props = Record<string, string | number | boolean | EventListener | undefined>;

/** Create an element. `on…` props become listeners, everything else becomes an attribute. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else if (value !== false && value !== undefined) el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return el;
}

/** Run once, the first time an element comes within half a screen of the window. */
export function whenNear(el: Element, run: () => void) {
  const watch = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      watch.disconnect();
      run();
    },
    { rootMargin: '50% 0px' },
  );
  watch.observe(el);
}
