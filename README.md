# Open Hall UK

Find a community hall in ten UK cities. Describe your event in plain words, and see which halls fit, what they cost, and what you still need to ask.

**Live site:** https://passportpowell.github.io/open-hall-uk/

> "Birthday party for 60 in Leeds, step-free, under £200"

That becomes a set of filters you can see and change, two halls that fit with a price for each, and two more that might fit once you've asked them something.

## The 3D hall

The home and hall pages set out a 3D hall for your booking. The search box, the controls and the room describe the same thing, so changing one changes the others. Sit in any chair, turn the lights on for an evening, compare up to three rooms side by side, and see a week of prices at once. It's built with three.js and loads after the page works. See `DESIGN.md`.

## How the search works

```mermaid
flowchart LR
  A[What the visitor types] --> F[Fixed rules<br>in the browser]
  F -->|straight away| E[Filters on the page]
  A --> B[Search service<br>limits and checks]
  B --> C[Free AI model<br>fills in a form]
  C --> D[Clean-up<br>drops anything unexpected]
  D -->|when it answers| M[Combine both readings]
  F --> M
  M --> E
  E --> G[Ordinary code picks halls<br>and works out the cost]
```

Fixed rules read the sentence first, so there's an answer in well under a second. The AI then checks that reading and corrects the filters. Free models can take half a minute, so nobody is made to wait for one. If you change a filter in the meantime, the late answer is thrown away.

The AI has one job: turning a sentence into filters. It never sees the list of halls, and it doesn't choose halls, work out prices or write anything the visitor reads about a hall. Ordinary, tested code does that from `src/data/venues.json`. So the AI can misread a request, but it can't invent a price or claim a hall is accessible.

Some choices worth knowing about:

- **Unknown is an answer.** Step-free access, toilets and kitchens are `yes`, `no` or `unknown`. A hall with an unknown goes in the "you'll need to ask" list with the question to ask.
- **Guesses are shown.** If you don't say how long you need, the page prices 4 hours for a one-off or 2 hours a week for a regular booking, and labels it as a guess.
- **The right price, or none.** Bramham Village Hall is £18 an hour, but £170 on a Saturday evening. Evening, weekend, party and kitchen charges are stored separately and used when they apply. Where we know a published rate doesn't cover a time, the page says to ask.
- **It costs nothing to run.** The service refuses to call any model that isn't free. It stops at 45 searches a day across the site, under OpenRouter's limit of 50 for free models. If the first free model is busy, the next one is tried.
- **It still works without AI.** When the allowance runs out you keep the first answer, and the page says the AI didn't check it.
- **Prompt injection has little to gain.** The model can only fill in a form, and each field is checked. Free text is only kept if the visitor typed those exact words.
- **Searches aren't saved.** Requests go only to providers that agree not to keep them. Visitors are counted using a hash that changes every day.

## How well does it read requests?

`test/search-cases.json` has 40 example searches with the answers expected. A second AI model wrote them without seeing the search code. 24 are for development and 16 are held out, and the scoring script never prints the held-out ones.

| Reader | Development | Held out |
| --- | --- | --- |
| Fixed rules | 21 of 24 | 7 of 16 |
| AI alone | 15 of 24 | 9 of 16 |
| Both combined, as the site uses | 23 of 24 | 9 of 16 |

Scored on 22 December 2026 with free models. The rules and the combining step were adjusted using the development cases, so the held-out column is the fairer guide. It's a small set, and 9 of 16 leaves plenty of room to improve. That's why the page shows what it understood and lets you change it.

The two make different mistakes, which is why they're combined. The AI followed "party for thirty, sorry, make that fifty", which trips up simple rules. But it also put Whitby in Bristol, and gave no answer to 2 of the 40 within 50 seconds. A typical answer took 24 seconds. So the AI can correct the rules, but it can't add a number the visitor didn't type or swap a place they named (`src/lib/combine.mjs`).

A search only counts as right if every field checked is right. Run it yourself:

```sh
npm run evaluate                                  # fixed rules, no key needed
OPENROUTER_API_KEY=... npm run evaluate -- --ai   # all three, uses 40 free requests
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
| `src/lib/combine.mjs` | Puts the rules and the AI's reading together |
| `src/lib/search.mjs` | Decides which halls fit, which to ask, and why |
| `src/lib/pricing.mjs` | Prices, in whole pence |
| `src/art/chairs.mjs` | Draws the chairs, on the page and while you type |
| `worker/` | The search service, a Cloudflare Worker with one shared usage counter |
| `scripts/evaluate.mjs` | Scores a reader against the example searches |
| `scripts/sync-p06-fsa.py` | Refreshes food hygiene ratings from a local copy of the open data |

[DESIGN.md](DESIGN.md) explains the look and the thinking behind it.

The site is built with [Astro](https://astro.build/) as static pages and published to GitHub Pages when `main` changes.

## Limits

- There are 84 rooms, so this shows the idea working. It isn't a full directory.
- Prices and access details were read from each hall's website on 2 December 2026. Nobody has visited the halls, and prices change.
- It doesn't know whether a hall is free on your date, or whether it accepts your kind of event.

## Data

Food hygiene ratings contain public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) from the Food Standards Agency. Everything else comes from the halls' own websites, linked from each page.
