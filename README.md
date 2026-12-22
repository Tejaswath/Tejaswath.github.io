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
- `src/ui` has the demos, the tabs, the light and dark theme and the copy button
- `src/lib` has what the demos run on: SweJobs' rules, the manual search and the carbon advisor's policy
- `scripts/make-rules.py` copies the rules out of [SweJobs](https://github.com/Tejaswath/swejobs) and saves what its own Python code answers for 27 ads. The tests hold the browser version to those answers
- `scripts/make-vectors.mjs` cuts down the word vectors for the search

## What is real in the demos

- **SweJobs, how it works:** the real steps, with made-up ads
- **SweJobs, try it on an ad:** the job board's own rules, on made-up ads or on yours. What you paste stays in the browser
- **Manual search:** the manual is made up. The search is real: words (BM25), meaning (word vectors), then a rerank. It puts the right page first for 28 of 30 questions that were kept aside, against 21 for words alone and 23 for meaning alone
- **Carbon advisor:** the agent's own steps and policy, with the example numbers from the project's demo mode
- **Thesis:** the scores are from the thesis. The photos show the city of the second test, but are not from the dataset

Credits and licences are in [credits.txt](public/credits.txt).
