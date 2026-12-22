/** Mark the link in the top bar that leads to the section in the middle of the window. */
export function markNav() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.bar nav a')];
  const owner = new Map<Element, HTMLAnchorElement | undefined>();
  let link: HTMLAnchorElement | undefined;
  for (const section of document.querySelectorAll('main > section')) {
    // A section without its own link belongs to the one before it, so every project counts as Projects.
    link = links.find((a) => a.hash === `#${section.id}`) ?? link;
    owner.set(section, link);
  }
  const update = () => {
    const now = [...owner.keys()].find((s) => s.getBoundingClientRect().bottom > innerHeight / 2);
    for (const a of links) {
      if (now && a === owner.get(now)) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  // Tells us each time a section crosses the middle of the window.
  const watch = new IntersectionObserver(update, { rootMargin: '-50% 0px' });
  for (const section of owner.keys()) watch.observe(section);
}
