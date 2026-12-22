# tejaswath.github.io

My portfolio: **https://tejaswath.github.io**

Every picture on the page is text. One canvas draws around ten thousand characters, and they rearrange into a lighthouse, a map or a mountain as you scroll. Each project comes with something to try.

## What is real and what is made up

| Part | Data |
| --- | --- |
| Manual search | The manual is invented. The search is real and runs in your browser: keywords plus word vectors. `tests/manual-questions.ts` has the questions it is measured on. |
| Map of Sweden | Real ads from [SweJobs](https://github.com/Tejaswath/swejobs), as they were on 22 December 2026 |
| Nordic grid | The example values from the [Carbon-Aware Compute Advisor](https://github.com/Tejaswath/carbon-aware-advisor), not live ones |
| Mountain | Made-up customers. The scores are calculated as you drag, the way [DriftWatch](https://github.com/Tejaswath/Driftwatch) does it. |
| Town | Made up. The scores in the text next to it are from my thesis. |
| Globe | Day and night follow the current time |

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

- `src/field` draws and moves the characters (WebGL2, no framework)
- `src/scenes` has one file per picture
- `src/lib` has the logic behind the demos: search, routing, drift, map projection
- `src/ui` has the controls next to each picture
- `scripts` turns the source data into the small files in `src/data` and `public/data`

## Credits

Maps from [Natural Earth](https://www.naturalearthdata.com). Word vectors cut down from [potion-base-4M](https://huggingface.co/minishlab/potion-base-4M) by Minish. Fonts: Martian Mono and Familjen Grotesk. Licences are in [`public/credits.txt`](public/credits.txt).
