/** Tabs in a frame. The arrow keys move between them, as screen readers expect. */
export function tabs(frame: HTMLElement) {
  const all = [...frame.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const open = (tab: HTMLButtonElement) => {
    for (const t of all) {
      const on = t === tab;
      const panel = document.getElementById(t.getAttribute('aria-controls')!)!;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panel.toggleAttribute('data-off', !on);
      panel.inert = !on;
    }
  };
  all.forEach((tab, i) => {
    tab.addEventListener('click', () => open(tab));
    tab.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = all[(to + all.length) % all.length]!;
      next.focus();
      open(next);
    });
  });
  for (const t of all) document.getElementById(t.getAttribute('aria-controls')!)!.inert = t.getAttribute('aria-selected') !== 'true';
}
