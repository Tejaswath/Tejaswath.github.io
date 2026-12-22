import { calm } from './dom';

/** Follows the device until someone picks light or dark. The choice is remembered on their device. */
export function theme(button: HTMLButtonElement) {
  const root = document.documentElement;
  const device = matchMedia('(prefers-color-scheme: dark)');
  const dark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : device.matches);
  const show = () => {
    button.setAttribute('aria-pressed', String(dark()));
    // The bars around the page, on phones that colour them.
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = getComputedStyle(root).backgroundColor;
  };
  button.addEventListener('click', () => {
    const next = dark() ? 'light' : 'dark';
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
  device.addEventListener('change', show);
  button.hidden = false;
  show();
}
