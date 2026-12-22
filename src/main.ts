import { agent } from './ui/agent';
import { compare } from './ui/compare';
import { copy } from './ui/copy';
import { desk } from './ui/manual';
import { pipeline } from './ui/pipeline';
import { reader } from './ui/reader';
import { tabs } from './ui/tabs';
import { theme } from './ui/theme';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

theme($<HTMLButtonElement>('theme'));
pipeline($('flow'));
reader($('reader'));
tabs($('swejobs'));
desk($('desk'));
agent($('advisor'));
compare($('pair'));
tabs($('models'));
copy($<HTMLButtonElement>('copy'), 'tejaswath009@gmail.com');
