import placesUrl from './data/places.json?url';
import type { Rect } from './night/math';
import { Night } from './night/night';
import type { Stop } from './night/path';
import { dawnView, gridView, heroView, horizon, jobsView } from './night/views';
import { advisor, gridOnMap } from './ui/advisor';
import { compare } from './ui/compare';
import { lightsOnMap, type Places } from './ui/lights';
import { desk } from './ui/manual';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const topOf = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;

const grid = gridOnMap($('grid-map'));
advisor($('advisor-try'), grid.show);
compare($('compare'), $('pair'));
desk($('desk'));

/** Where the camera stands along the page. Measured again whenever the layout changes. */
function stops(): Stop[] {
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const screen = { width, height };
  const full: Rect = { left: 0, top: 0, ...screen };
  const aspect = screen.width / screen.height;

  // The horizon belongs just below the introduction, never behind it.
  const hero = heroView(aspect);
  const wanted = Math.max(screen.height * 0.4, $('intro').getBoundingClientRect().bottom + scrollY + 22);
  const heroFrame = { ...full, top: wanted - horizon(hero, full, screen) };
  const dawn = dawnView(aspect);
  const dawnFrame = { ...full, top: screen.height * 0.5 - horizon(dawn, full, screen) };

  const [jobs, carbon, thesis, contact] = ['swejobs', 'carbon', 'thesis', 'contact'].map((id) => topOf($(id))) as [number, number, number, number];
  const map = $('grid-map');
  const mapTop = topOf(map);
  return [
    { view: hero, frame: heroFrame, light: 1, zones: 0, dawn: 0, from: 0, to: 0 },
    { view: jobsView, frame: full, light: width < 900 ? 0.4 : 0.6, zones: 0, dawn: 0, from: jobs - screen.height * 0.12, to: carbon - screen.height },
    {
      view: gridView,
      get frame() {
        return map.getBoundingClientRect();
      },
      light: 1,
      zones: 1,
      dawn: 0,
      from: Math.max(carbon - screen.height * 0.25, Math.min(carbon, mapTop - screen.height * 0.5)),
      to: thesis,
    },
    // Out of sight behind the solid sections, then the sky brightens as the last one comes in.
    { view: dawn, frame: dawnFrame, light: 0.3, zones: 0, dawn: 0.1, from: thesis + 1, to: contact - screen.height },
    { view: dawn, frame: dawnFrame, light: 1, zones: 0, dawn: 1, from: contact - 2, to: Infinity },
  ];
}

/** True while something solid covers the whole window. */
const covered = () => scrollY > topOf($('thesis')) && scrollY + innerHeight < topOf($('contact'));

async function begin() {
  const places = (await (await fetch(placesUrl)).json()) as Places;
  const lights = places.roles.map(([x, y], i) => ({ x, y, size: 1.5 + ((i * 7919) % 997) ** 3 / 997 ** 3 * 2.4, seed: ((i * 104729) % 9973) / 9973 }));
  const glows = places.cities.map(([, x, y, jobs]) => ({ x, y, lights: jobs }));
  const night = await Night.start($<HTMLCanvasElement>('night'), lights, glows, stops, covered);
  document.documentElement.classList.add('has-night');
  lightsOnMap($('hero'), $('cities'), night, places);
  grid.connect(night);

  const pause = $<HTMLButtonElement>('pause');
  pause.hidden = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = false;
  pause.addEventListener('click', () => {
    paused = !paused;
    night.pause(paused);
    pause.textContent = paused ? 'Play motion' : 'Pause motion';
  });
}

begin().catch((error: unknown) => {
  // Without the picture, the page still has every word and photo.
  document.documentElement.classList.add('no-night');
  console.warn('The map could not start:', error);
});
