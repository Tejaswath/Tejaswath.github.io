# tejaswath.github.io

My portfolio: **https://tejaswath.github.io**

One page, built with TypeScript, Vite and WebGL2. No framework, no analytics, no cookies, and nothing is loaded from other sites.

## Run it

```
npm install
npm run dev
npm test
npm run build
```

Pushing to `main` runs the tests and publishes the site.

## Where things are

- `src/night` draws the map and moves the camera as you scroll
- `src/ui` has the three demos: the carbon advisor, the photo comparison and the manual search
- `src/lib` has the search itself
- `scripts/make-places.py` turns a SweJobs export into the lights on the map, `scripts/make-vectors.mjs` cuts down the word vectors

## Data

- Lights: 521 open jobs from SweJobs on 22 December 2026, each near the city in the ad
- Terrain: real elevation, with the mountains drawn about 14 times too high
- Carbon advisor: the example numbers from the project's demo mode, not live readings
- Photos: Helsinki in 2009 and 2026. The outlines come from the city's building records, not from my thesis models
- Manual: made up. The search is real and runs in the browser

Credits and licences are in [credits.txt](public/credits.txt).
