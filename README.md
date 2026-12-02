# Open Hall UK

Open Hall UK is an independent static directory for comparing UK community halls, village halls and church halls by full booking-block cost, room-level accessibility evidence and official Food Standards Agency (FSA) kitchen hygiene ratings.

## Coverage

Coverage spans **ten UK cities across England, Scotland and Wales** (**London, Bristol, Manchester, Birmingham, Edinburgh, Leeds, Glasgow, Newcastle, Sheffield and Cardiff**) with **85 room listings across 64 direct venue operators**, joined deterministically with live **Food Standards Agency FHRS / FHIS** open-data records where venues operate registered kitchens or community cafes.

## Architecture

- **Framework:** [Astro 6](https://astro.build/) generating fully static HTML, structured Schema.org JSON-LD (`WebSite`, `ItemList`, `CivicStructure` with `amenityFeature`, `Dataset`, `BreadcrumbList`, `FAQPage`), XML sitemap, `llms.txt`, `robots.txt` and Open Graph social cards.
- **National Hubs:** Includes `/uk-hall-hire-prices/` (10-city UK cost benchmark), `/accessible-halls/` (room-level step-free & accessible-toilet directory), and `/halls-with-verified-kitchens/` (live FSA FHRS/FHIS kitchen directory).
- **Pricing Engine (`src/lib/pricing.mjs`):** Integer-pence booking-block calculator supporting recurring weekly blocks (1, 4, 8 or 12 sessions) and one-off daytime hires, explicitly itemising operator cleaning/caretaker fees separately from refundable deposits.
- **Public-Data Join (`scripts/sync-p06-fsa.py`):** Read-only Python sync script that joins exact `fhrs_id` keys from the local UK Public Data Engine SQLite snapshot into `src/data/p06-fsa-snapshot.json` with full record provenance (`recordId`, `sourceUrl`, `fetchedAtUtc`, `contentHash`).
- **Hosting:** Deployed automatically as static files via GitHub Actions to GitHub Pages (zero runtime server or database required). Compatible with Cloudflare Pages direct upload via `BASE_PATH="" npm run build`.

## Local Development

Requires Node.js 22+ (and Python 3.12+ to refresh FSA open-data snapshots):

```sh
npm ci
npm test
npm run dev
npm run build
npm run preview
```

To refresh the Food Standards Agency snapshot from a local UK Public Data Engine SQLite database:

```sh
npm run sync:p06
```

To notify IndexNow-compatible search engines (Bing, DuckDuckGo, Yandex, Seznam, Naver) after deploying new URLs:

```sh
npm run indexnow
```

To build for a root custom domain (for example, Cloudflare Pages or a custom `.co.uk` domain):

```sh
SITE_URL="https://example.co.uk" BASE_PATH="" npm run build
```

## Data Attribution & Integrity

- Every venue links directly to an operator-owned or council booking/tariff page. Missing tariffs display *Ask for a quote* rather than estimated figures.
- Kitchen hygiene records contain public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) from the Food Standards Agency.
- Basic listings are free. Optional labelled featured slots never alter booking-block calculations, accessibility verification flags or official hygiene ratings.
