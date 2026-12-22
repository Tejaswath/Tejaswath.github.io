/** Puts some text on the clipboard and says so for a moment. */
export function copy(button: HTMLButtonElement, text: string) {
  if (!navigator.clipboard) return;
  const label = button.textContent!;
  let back = 0;
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Couldn’t copy';
    }
    clearTimeout(back);
    back = window.setTimeout(() => (button.textContent = label), 2000);
  });
}
