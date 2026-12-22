"""Turns an export of open SweJobs roles into the lights on the map.

Usage: python scripts/make-places.py jobs.json 2026-12-22      (needs Pillow)

A light goes near the city named in the ad, not at the employer's address. The spread around each
city is random but repeatable, and lights that would land in water are moved.
"""
import json, math, random, re, sys
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent.parent
LEFT, RIGHT, BOTTOM, TOP = -800, 850, -930, 900  # the map in kilometres, as in src/night/math.ts

# name, longitude, latitude, other spellings
CITIES = [
    ('Stockholm', 18.07, 59.33, 'Bromma'), ('Göteborg', 11.97, 57.71, 'Gothenburg'), ('Malmö', 13.0, 55.6, 'Malmo'), ('Lund', 13.19, 55.7), ('Södertälje', 17.63, 59.2),
    ('Linköping', 15.62, 58.41), ('Solna', 18.0, 59.36), ('Sundbyberg', 17.97, 59.36), ('Tranås', 14.98, 58.04), ('Östersund', 14.64, 63.18), ('Västerås', 16.55, 59.61),
    ('Sundsvall', 17.31, 62.39), ('Karlstad', 13.5, 59.38), ('Umeå', 20.26, 63.83, 'Umea'), ('Mjölby', 15.13, 58.33), ('Karlskoga', 14.52, 59.33), ('Borås', 12.94, 57.72),
    ('Jönköping', 14.16, 57.78, 'Huskvarna'), ('Ludvika', 15.19, 60.15), ('Uppsala', 17.64, 59.86), ('Växjö', 14.81, 56.88, 'Vaxjo'), ('Mölndal', 12.01, 57.66),
    ('Trollhättan', 12.29, 58.28), ('Nacka', 18.16, 59.31), ('Boden', 21.69, 65.83), ('Järfälla', 17.83, 59.42), ('Lidingö', 18.13, 59.37), ('Vallentuna', 18.08, 59.53),
    ('Örebro', 15.21, 59.27, 'Orebro'), ('Skövde', 13.85, 58.39), ('Varberg', 12.25, 57.11), ('Gävle', 17.14, 60.67), ('Upplands Väsby', 17.91, 59.52), ('Tibro', 14.16, 58.42),
    ('Norrköping', 16.19, 58.59), ('Botkyrka', 17.83, 59.2), ('Karlskrona', 15.59, 56.16), ('Sandviken', 16.77, 60.62), ('Älmhult', 14.14, 56.55), ('Luleå', 22.15, 65.58),
    ('Köping', 16.0, 59.51), ('Nyköping', 17.01, 58.75, 'Nykoping'), ('Sävsjö', 14.66, 57.4), ('Åmål', 12.7, 59.05), ('Arboga', 15.84, 59.39), ('Forsmark', 18.17, 60.37),
    ('Oskarshamn', 16.45, 57.26), ('Borlänge', 15.44, 60.48), ('Väröbacka', 12.18, 57.23),
]


def city_of(place):
    """The most specific city named in an ad's place field, so "Stockholm - Solna" is Solna."""
    for i, (name, _, _, *other) in enumerate(CITIES):
        if i and any(re.search(rf'(?<!\w){n}(?!\w)', place, re.I) for n in (name, *other)):
            return i
    return 0 if re.search('stockholm|bromma', place, re.I) else None


def on_map(lon, lat):
    """Kilometres east and north of 62.5°N 17°E (Lambert azimuthal equal-area)."""
    lon, lat, lon0, lat0 = map(math.radians, (lon, lat, 17, 62.5))
    k = 6371 * math.sqrt(2 / (1 + math.sin(lat0) * math.sin(lat) + math.cos(lat0) * math.cos(lat) * math.cos(lon - lon0)))
    return k * math.cos(lat) * math.sin(lon - lon0), k * (math.cos(lat0) * math.sin(lat) - math.sin(lat0) * math.cos(lat) * math.cos(lon - lon0))


def main(source, day):
    noon = datetime.fromisoformat(day).replace(hour=12, tzinfo=timezone.utc)
    jobs = [j for j in json.loads(Path(source).read_text('utf8')) if j['is_target_role'] and 'country:SE' in (j['reason_codes'] or [])]
    ground = Image.open(ROOT / 'public/night/ground.webp').convert('L')
    chance = random.Random(7)

    def land(x, y):
        return ground.getpixel((int((x - LEFT) / (RIGHT - LEFT) * ground.width), int((TOP - y) / (TOP - BOTTOM) * ground.height))) > 60

    where = [city_of(j['municipality'] or '') for j in jobs]
    middles = [on_map(lon, lat) for _, lon, lat, *_ in CITIES]
    roles = []
    for job, city in zip(jobs, where):
        if city is None:
            continue
        spread = 2 + 1.35 * math.sqrt(where.count(city))
        for attempt in range(200):
            x, y = (m + chance.gauss(0, spread) * (1 + attempt / 60) for m in middles[city])
            if land(x, y):
                break
        published = job.get('published_at')
        age = max(0, (noon - datetime.fromisoformat(published.replace('Z', '+00:00'))).days) if published else -1
        title = re.sub(r'\s+', ' ', job['headline']).strip()
        roles.append([round(x, 1), round(y, 1), city, age, title if len(title) <= 80 else title[:78].rstrip() + '…'])

    cities = [[c[0], round(x, 1), round(y, 1), where.count(i)] for i, (c, (x, y)) in enumerate(zip(CITIES, middles))]
    out = {'day': day, 'total': len(jobs), 'cities': cities, 'roles': roles}
    (ROOT / 'src/data/places.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), 'utf8')
    print(f'{len(roles)} of {len(jobs)} roles placed. No known city:', sorted({j['municipality'] or '' for j, c in zip(jobs, where) if c is None}))


if __name__ == '__main__':
    main(*sys.argv[1:])
