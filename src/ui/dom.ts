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

/** A row of choices where exactly one is on. Real radio buttons, so arrow keys work. */
export function choices<T extends string>(name: string, legend: string, options: [value: T, label: string][], start: T, onpick: (value: T) => void) {
  const set = h('fieldset', { class: 'choices' }, h('legend', {}, legend));
  for (const [value, label] of options) {
    set.append(
      h(
        'label',
        {},
        h('input', { type: 'radio', name, value, checked: value === start, onchange: () => onpick(value) }),
        h('span', {}, label),
      ),
    );
  }
  return {
    el: set,
    set(value: T) {
      const input = set.querySelector<HTMLInputElement>(`input[value="${value}"]`);
      if (input) input.checked = true;
    },
  };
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
