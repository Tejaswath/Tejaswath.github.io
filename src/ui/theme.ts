import { calm } from './dom';

/** Light unless someone picks dark. The choice is remembered on their device. */
export function theme(button: HTMLButtonElement) {
  const root = document.documentElement;
  const browser = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
  const show = () => {
    button.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
    browser.content = getComputedStyle(root).getPropertyValue('--page').trim();
  };
  button.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const change = () => {
      root.dataset.theme = next;
      show();
    };
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Private windows may refuse. The theme still changes for this visit.
    }
    if ('startViewTransition' in document && !calm()) document.startViewTransition(change);
    else change();
  });
  button.hidden = false;
  show();
}
