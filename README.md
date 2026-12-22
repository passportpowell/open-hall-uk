# Open Hall UK

Find a community hall in ten UK cities. Describe your event in plain words, and see which halls fit, what they cost, and what you still need to ask.

**Live site:** https://passportpowell.github.io/open-hall-uk/

> "Birthday party for 60 in Leeds, step-free, under £200"

That becomes a set of filters you can see and change, two halls that fit with a price for each, and two more that might fit once you've asked them something.

## How the search works

```mermaid
flowchart LR
  A[What the visitor types] --> B[Search service<br>limits and checks]
  B --> C[Free AI model<br>fills in a form]
  C --> D[Clean-up<br>drops anything unexpected]
  D --> E[Filters on the page]
  B -. limit reached or no answer .-> F[Fixed rules<br>in the browser]
  F --> E
  E --> G[Ordinary code picks halls<br>and works out the cost]
```

The AI has one job: turning a sentence into filters. It never sees the list of halls, and it doesn't choose halls, work out prices or write anything the visitor reads about a hall. Ordinary, tested code does that from `src/data/venues.json`. So the AI can misread a request, but it can't invent a price or claim a hall is accessible.

Some choices worth knowing about:

- **Unknown is an answer.** Step-free access, toilets and kitchens are `yes`, `no` or `unknown`. A hall with an unknown goes in the "you'll need to ask" list with the question to ask.
- **Guesses are shown.** If you don't say how long you need, the page prices 4 hours and labels it as a guess.
- **The right price for the day.** Bramham Village Hall is £18 an hour, but £170 on a Saturday evening. Evening, weekend and package prices are stored separately and used when they apply.
- **It costs nothing to run.** The service refuses to call any model that isn't free. It stops at 45 searches a day across the site, under OpenRouter's limit of 50 for free models.
- **It still works without AI.** When the allowance runs out, fixed rules in the browser read the sentence instead, and the page says so.
- **Prompt injection has little to gain.** Replies are checked against a fixed list of fields. Free text is only kept if the visitor typed those exact words.
- **Searches aren't saved.** Requests go only to providers that agree not to keep them. Visitors are counted using a hash that changes every day.

## How well does it read requests?

`test/search-cases.json` has 40 example searches with the answers expected. They were written by someone who hadn't seen the search code. 24 are for development and 16 are held out, and the scoring script never prints the held-out ones.

| Reader | Development | Held out |
| --- | --- | --- |
| Fixed rules | 21 of 24 | 7 of 16 |

The AI search is built and tested but not switched on yet. Its score will go here once it has been measured.

A search only counts as right if every field checked is right. Run it yourself:

```sh
npm run evaluate                                  # fixed rules, no key needed
OPENROUTER_API_KEY=... npm run evaluate -- --ai   # the AI model
```

## Run it

You need Node.js 22.15 or newer.

```sh
npm ci
npm test
npm run dev
```

The site works without the search service. To run the service as well, put `OPENROUTER_API_KEY` and `VISITOR_SECRET` (any long random text) in `worker/.dev.vars`, add your local address to `ALLOWED_ORIGINS`, then:

```sh
npx wrangler dev --config worker/wrangler.jsonc
PUBLIC_SEARCH_API=http://localhost:8787/search npm run dev
```

## What's where

| Path | What it does |
| --- | --- |
| `src/lib/criteria.mjs` | The filters a search can set, and the clean-up for untrusted replies |
| `src/lib/read-query.mjs` | The fixed-rules reader |
| `src/lib/search.mjs` | Decides which halls fit, which to ask, and why |
| `src/lib/pricing.mjs` | Prices, in whole pence |
| `worker/` | The search service, a Cloudflare Worker with one shared usage counter |
| `scripts/evaluate.mjs` | Scores a reader against the example searches |
| `scripts/sync-p06-fsa.py` | Refreshes food hygiene ratings from a local copy of the open data |

The site is built with [Astro](https://astro.build/) as static pages and published to GitHub Pages when `main` changes.

## Limits

- There are 84 rooms, so this shows the idea working. It isn't a full directory.
- Prices and access details were read from each hall's website on 2 December 2026. Nobody has visited the halls, and prices change.
- It doesn't know whether a hall is free on your date, or whether it accepts your kind of event.

## Data

Food hygiene ratings contain public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) from the Food Standards Agency. Everything else comes from the halls' own websites, linked from each page.
