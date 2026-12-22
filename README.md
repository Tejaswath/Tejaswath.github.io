# tejaswath.github.io

My portfolio: **https://tejaswath.github.io**

One page, built with TypeScript and Vite. No framework, no analytics, no cookies, and nothing is loaded from other sites.

## Run it

```
npm install
npm run dev
npm test
npm run build
```

Pushing to `main` runs the tests and publishes the site.

## Where things are

- `index.html` has all the text
- `src/ui` has the three demos (manual search, carbon advisor, photo comparison), the dark theme and the copy button
- `src/lib` has the search itself
- `scripts/make-regions.py` draws the small map, `scripts/make-vectors.mjs` cuts down the word vectors

## Pictures and data

- SweJobs: the live site on 22 December 2026. The map behind it has a light for each of 521 open jobs that day, near the city in the ad. I rendered it with WebGL from real elevation data, and that code is in this repo at commit `f8ab87e`
- Manual search: the manual is made up. The search is real and runs in the browser
- Carbon advisor: the example numbers from the project's demo mode, not live readings
- Photos: Helsinki in 2009 and 2026. The outlines come from the city's building records, not from my thesis models

Credits and licences are in [credits.txt](public/credits.txt).
