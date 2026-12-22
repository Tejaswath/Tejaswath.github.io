// Boils an export of open SweJobs roles down to what the map needs.
// Usage: node scripts/make-roles.mjs jobs.json 2026-12-22
import fs from 'node:fs';

const [, , source, day] = process.argv;
if (!source || !/^\d{4}-\d\d-\d\d$/.test(day ?? '')) throw new Error('Usage: node scripts/make-roles.mjs jobs.json YYYY-MM-DD');

/** [name, longitude, latitude, other spellings] */
const CITIES = [
  ['Stockholm', 18.07, 59.33, 'Bromma'], ['Göteborg', 11.97, 57.71, 'Gothenburg'], ['Malmö', 13.0, 55.6, 'Malmo'], ['Lund', 13.19, 55.7], ['Södertälje', 17.63, 59.2],
  ['Linköping', 15.62, 58.41], ['Solna', 18.0, 59.36], ['Sundbyberg', 17.97, 59.36], ['Tranås', 14.98, 58.04], ['Östersund', 14.64, 63.18], ['Västerås', 16.55, 59.61],
  ['Sundsvall', 17.31, 62.39], ['Karlstad', 13.5, 59.38], ['Umeå', 20.26, 63.83, 'Umea'], ['Mjölby', 15.13, 58.33], ['Karlskoga', 14.52, 59.33], ['Borås', 12.94, 57.72],
  ['Jönköping', 14.16, 57.78, 'Huskvarna'], ['Ludvika', 15.19, 60.15], ['Uppsala', 17.64, 59.86], ['Växjö', 14.81, 56.88, 'Vaxjo'], ['Mölndal', 12.01, 57.66],
  ['Trollhättan', 12.29, 58.28], ['Nacka', 18.16, 59.31], ['Boden', 21.69, 65.83], ['Järfälla', 17.83, 59.42], ['Lidingö', 18.13, 59.37], ['Vallentuna', 18.08, 59.53],
  ['Örebro', 15.21, 59.27, 'Orebro'], ['Skövde', 13.85, 58.39], ['Varberg', 12.25, 57.11], ['Gävle', 17.14, 60.67], ['Upplands Väsby', 17.91, 59.52], ['Tibro', 14.16, 58.42],
  ['Norrköping', 16.19, 58.59], ['Botkyrka', 17.83, 59.2], ['Karlskrona', 15.59, 56.16], ['Sandviken', 16.77, 60.62], ['Älmhult', 14.14, 56.55], ['Luleå', 22.15, 65.58],
  ['Köping', 16.0, 59.51], ['Nyköping', 17.01, 58.75, 'Nykoping'], ['Sävsjö', 14.66, 57.4], ['Åmål', 12.7, 59.05], ['Arboga', 15.84, 59.39], ['Forsmark', 18.17, 60.37],
  ['Oskarshamn', 16.45, 57.26], ['Borlänge', 15.44, 60.48], ['Väröbacka', 12.18, 57.23],
];

/** The most specific city named in an ad's place field, so "Stockholm - Solna" is Solna. */
function cityOf(place) {
  const found = CITIES.findIndex(([name, , , alias], i) => i > 0 && [name, alias].some((n) => n && new RegExp(`(^|[^\\p{L}])${n}($|[^\\p{L}])`, 'iu').test(place)));
  return found > 0 ? found : /stockholm|bromma/i.test(place) ? 0 : -1;
}

// The same rules as SweJobs itself.
const SENIOR = /\b(senior|sr\.?|lead|principal|staff|architect|head of|manager|erfaren|erfarna)\b/i;
function tier(j) {
  const years = typeof j.years_required_min === 'number' ? j.years_required_min : null;
  const stage = String(j.career_stage ?? 'unknown').toLowerCase();
  if ((years !== null && years >= 3) || stage === 'senior' || stage === 'mid') return 3;
  if (j.headline && SENIOR.test(j.headline)) return 3;
  if (years === 0 || stage === 'graduate' || stage === 'trainee' || j.is_grad_program) return 0;
  return stage === 'junior' || (years !== null && years <= 2) ? 1 : 2;
}

const jobs = JSON.parse(fs.readFileSync(source, 'utf8')).filter((j) => j.is_target_role && j.reason_codes?.includes('country:SE'));
const roles = jobs.map((j) => {
  const age = j.published_at ? Math.max(0, Math.floor((Date.parse(`${day}T12:00:00Z`) - Date.parse(j.published_at)) / 864e5)) : -1;
  const t = tier(j);
  const title = j.headline.replace(/\s+/g, ' ').trim();
  return [cityOf(j.municipality ?? ''), age, (t === 3 ? 1 : 0) | (j.reason_codes.includes('lang:sv') ? 2 : 0) | (t < 2 ? 4 : 0), title.length > 80 ? `${title.slice(0, 78).trimEnd()}…` : title];
});
fs.writeFileSync('src/data/roles.json', JSON.stringify({ day, cities: CITIES.map(([name, lon, lat]) => [name, lon, lat]), roles }));
const n = (f) => roles.filter(f).length;
console.log(`${roles.length} roles | no city ${n((r) => r[0] < 0)} | no date ${n((r) => r[1] < 0)} | senior ${n((r) => r[2] & 1)}, may need Swedish ${n((r) => r[2] & 2)}, junior ${n((r) => r[2] & 4)}, over 14 days ${n((r) => r[1] > 14)}`);
console.log('unplaced:', [...new Set(jobs.filter((j) => cityOf(j.municipality ?? '') < 0).map((j) => j.municipality))].join(' | '));
console.log('largest:', CITIES.map(([name], i) => [name, n((r) => r[0] === i)]).sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x.join(' ')).join(', '), '|', (fs.statSync('src/data/roles.json').size / 1024).toFixed(0), 'KB');
