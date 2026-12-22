# tejaswath.github.io

My portfolio: **https://tejaswath.github.io**

It opens on Sweden at night, seen from orbit, with a light for every open software job that [SweJobs](https://github.com/Tejaswath/swejobs) had collected. As you scroll, the camera comes down: to the grid regions the [Carbon-Aware Compute Advisor](https://github.com/Tejaswath/carbon-aware-advisor) chooses between, to a harbour that became a neighbourhood, and to one page of a manual.

## What is real and what is made up

| Part | Data |
| --- | --- |
| Job lights | 521 real ads, as they were on 22 December 2026. Each light is near the city in the ad, not at the employer's address. Another 72 ads named no city, so they have no light. |
| Terrain | Real elevation, with mountains about 14 times too high. The globe is about half the size of the Earth, so the horizon is close enough to see. |
| Grid regions | Real borders. The readings are the example values from the advisor's demo mode, not live ones. |
| Harbour | Real aerial photos from 2009 and 2026. The outlines come from the city's building records, not from my thesis models. |
| Manual | The lighthouse is invented. The search is real and runs in your browser: keywords plus word vectors. `tests/manual-questions.ts` has the questions it is measured on. |

No analytics, no cookies, and nothing is loaded from other sites.

## Run it

```
npm install
npm run dev
npm test
npm run build
```

Pushing to `main` runs the tests and publishes the site.

## Where things are

- `src/night` draws the globe, the sky and the lights (WebGL2, no framework) and moves the camera as you scroll
- `src/ui` has the interactive parts: the map labels, the advisor, the photo comparison and the manual
- `src/lib` has the search and the routing rule
- `scripts/make-places.py` turns a SweJobs export into the lights, `scripts/make-vectors.mjs` cuts down the word vectors

## Credits

Terrain from Mapzen and Tilezen, photos and building records from the City of Helsinki (CC BY 4.0), grid regions from entsoe-py, word vectors from potion-base-4M. Details and licences are in [credits.txt](public/credits.txt).
