# SpecMyMotor — rules for Claude Code

**SpecMyMotor — "Spec it like new. Find it used."** A used-car search by exact factory spec.
The full product plan is in `docs/PLAN.md`. Read it before making architectural changes.

@AGENTS.md

## Rules (from PLAN.md section 10)

- Do **not** write scrapers or automated fetchers for Auto Trader, UsedCarsNI, Facebook Marketplace, Gumtree or any site without a written agreement or an official API. Deep links only.
- Never bypass bot protection, CAPTCHAs or rate limits.
- Don't store private sellers' personal data. Dealer business contact details only.
- Every option on a car must record its `source` and `confidence`. The UI must label anything not from a build sheet as "likely" or "mentioned by seller".
- Matching/scoring stays deterministic and covered by tests. AI never decides whether a car matches; it only produces structured input.
- External paid APIs go through provider interfaces with a mock implementation, caching and spend caps. Default to the mock in development.
- Keep secrets in `.env` (never commit). Provide `.env.example`.
- Explain changes in plain English. The owner is not a deep expert in the stack: when you make an architectural choice, say what it is and why in a sentence or two.
- Small, working steps: finish and test each phase before starting the next.

## Naming

- Product name: **SpecMyMotor**. Code identifiers: `specmymotor` (lowercase) or `SpecMyMotor` (types/components).
- "Build sheet" is the name of the car page tab listing decoded factory options.

## Project map

- `src/db/schema.ts` — the whole data model (Drizzle). Change it, then `npm run db:generate` and `npm run db:migrate`.
- `src/lib/spec.ts` — the `SearchSpec` shape everything speaks.
- `src/lib/matching/` — the deterministic matcher and scorer (pure functions, heavily tested).
- `src/lib/search/` — runs a spec against the database (SQL hard filters + matcher).
- `src/lib/alerts/` — saved-search alert matching and emails.
- `src/lib/decode/` — `DecodeProvider` interface, mock + real provider, cache and spend caps.
- `src/lib/ingest/` — dealer feed importer (CSV/XML/JSON), consent check, sold/removed detection.
- `src/lib/extract/` — deterministic "options mentioned in the description" extractor (no AI).
- `src/lib/admin/` — data and operations behind `/admin` (dealers + consent, add car, jobs);
  `analytics.ts` is the pilot metrics page (saved searches, alerts, click-throughs, per dealer).
- `src/lib/analytics.ts` — first-party event log. Page views are sent from the browser
  (`<TrackView>`), never during server render (renders can run twice per request).
- `src/lib/compare.ts` — side-by-side comparison (`/compare` and the assistant's `compare_cars`).
- `src/lib/privacy.ts` — data export, account deletion and retention (the privacy page quotes it).
- `src/lib/found/` — the private shortlist (`/shortlist`): adverts the user pastes in, read by fixed
  rules (`parse.ts`), scored by the same matcher, with notes and price history. Never fetches the advert.
- `src/lib/models.ts` — one place for model names and generations ("M340i" is a 3 Series, G20).
- `src/lib/jobs/` + `src/lib/worker.ts` — Postgres job queue and the worker tick (feeds, jobs, alerts).
- `src/lib/ai/` — the optional AI layer (kill switch: `AI_ENABLED=false`): `provider.ts` (Claude via the
  Anthropic SDK, prices), `index.ts` (cache + daily spend cap + usage log around every call),
  `extract.ts` (listing text and photos → "mentioned by seller" / "likely" options),
  `assistant.ts` (the `/assistant` chat; read-only tools over our own search).
- `src/lib/nl/` — plain English → `SearchSpec`. `rules.ts` is the no-AI parser (always available,
  tested against `tests/fixtures/nl-queries.ts`); `index.ts` tries Claude first and validates its
  answer against our own lists, falling back to the rules.
- `src/seed/` — option catalogue (with verification sources) and demo listings.
- `samples/feeds/` — example dealer feeds in each format.
- `scripts/` — migrate, reset, seed, worker, import-feed.

## Commands

- `npm run dev` — run the site at http://localhost:3000
- `npm test` — unit + integration tests (uses `TEST_DATABASE_URL`)
- `npm run db:reset` — wipe, migrate and seed the dev database
- `npm run db:seed-catalog` — update only the option catalogue (`db:seed` refuses once real dealers exist)
- `npm run lint`, `npm run typecheck`, `npm run format`

## Next.js notes

This project uses Next.js 16 with **Cache Components** on. Pages that read the database,
cookies or search params must do so inside a component wrapped in `<Suspense>` (or call
`await connection()` inside one). See `node_modules/next/dist/docs/` before using a Next API.
