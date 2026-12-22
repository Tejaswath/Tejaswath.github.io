import { advisor } from './ui/advisor';
import { compare } from './ui/compare';
import { copy } from './ui/copy';
import { whenNear } from './ui/dom';
import { desk } from './ui/manual';
import { theme } from './ui/theme';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

theme($<HTMLButtonElement>('theme'));
desk($('desk'));
advisor($('advisor'));
compare($('pair'));
copy($<HTMLButtonElement>('copy'), 'tejaswath009@gmail.com');

// The lights come on once the map is really in view.
const night = $('night');
whenNear(night, async () => {
  await night.querySelector<HTMLImageElement>('.on img')!.decode().catch(() => {});
  night.classList.add('lit');
}, '0px 0px -25% 0px');
