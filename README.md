# SpecMyMotor

**Spec it like new. Find it used.**

Find a used car by exact factory spec — model, trim, colour, wheels, packs and individual
options — and get an alert the moment one is listed. Starting market: Northern Ireland,
premium brands (BMW 3 Series G20, BMW M3 G80, Audi A4/S4 B9 in the demo data).

- Product plan: [`docs/PLAN.md`](docs/PLAN.md)
- Running the pilot (deploy, onboard dealers, what to watch): [`docs/PILOT.md`](docs/PILOT.md)
- Rules the code follows (and a map of the code): [`CLAUDE.md`](CLAUDE.md)

## Getting started

You need Node.js 22+ and Postgres 16 (installed locally, or via Docker).

```bash
npm install
cp .env.example .env          # then edit values if needed
docker compose up -d          # skip if you run Postgres yourself
npm run db:migrate
npm run db:seed
npm run dev                   # http://localhost:3000
```

The demo data is fictional: 9 dealers in real Northern Ireland towns, ~50 cars with made-up
registrations and VINs. To use the admin area, put your email in `ADMIN_EMAILS` in `.env`,
sign in at `/login`, and open `/admin`. In development, emails aren't really sent: sign-in links
and alerts appear at `/admin/outbox` (and the sign-in page shows the link directly).

## Commands

| Command                                                 | What it does                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `npm run dev`                                           | Run the site locally                                          |
| `npm test`                                              | All tests (uses `TEST_DATABASE_URL`, which is wiped each run) |
| `npm run worker`                                        | Background worker: loops every 30s (`-- --once` for one tick) |
| `npm run feed:import -- --dealer <slug> --file <path>`  | Import a dealer stock file (CSV, XML or JSON)                 |
| `npm run db:seed-catalog`                               | Update the option catalogue only (safe on a live database)    |
| `npm run db:reset`                                      | Wipe, migrate and re-seed the dev database                    |
| `npm run db:generate`                                   | Create a migration after changing `src/db/schema.ts`          |
| `npm run db:migrate`                                    | Apply migrations                                              |
| `npm run lint` / `npm run typecheck` / `npm run format` | Code checks                                                   |

## What's where on the site

| Page                                    | What it's for                                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/`                                     | Landing page with the plain-English search box                                                     |
| `/search`                               | Search by spec: must-haves, nice-to-haves, score, near misses, links to other sites                |
| `/cars/<id>`                            | A car, with its **Build sheet** tab (every option labelled by evidence)                            |
| `/compare?id=1&id=2`                    | Two to four cars side by side (tick "Compare" on search results)                                   |
| `/account`                              | Saved searches and alerts; download or delete your data                                            |
| `/assistant`                            | Chat assistant (signed in, AI switched on)                                                         |
| `/how-it-works`, `/dealers`, `/privacy` | Public information pages (privacy notice is a **draft for legal review**)                          |
| `/admin`                                | Dashboard, dealers + consent, add a car by registration, feeds, jobs, catalogue, emails, analytics |

## How the pieces fit

- **Search and matching** are plain code and SQL, heavily tested. The same spec always gives the
  same answer. AI never decides whether a car matches.
- **Every option on a car records where it came from** (`build_sheet`, `trim_standard`,
  `listing_text`, `photo_ai`) and how confident we are. Anything not from a build sheet is
  labelled "Standard on this trim", "Mentioned by seller" or "Likely (from photos)".
- **Dealer stock** comes only from dealers who have agreed (consent is recorded in the admin
  area). We don't scrape other sites — for those we only build links to their own search pages.
- **Background work** (fetching feeds, decoding options, matching saved searches, sending
  alerts, deleting old data) runs in a "tick". Run it with `npm run worker`, or have a scheduler
  call `GET /api/cron/tick` with `Authorization: Bearer $CRON_SECRET`. `vercel.json` asks for
  every 5 minutes; Vercel's free plan only allows daily cron jobs, so on that plan use an
  external scheduler (any service that can call a URL) instead.

## Paid services (all off or mocked by default)

| Service                    | Setting                                      | Default                              | Guard rails                                                           |
| -------------------------- | -------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------- |
| Option decoding (One Auto) | `DECODE_PROVIDER=oneauto`, `ONEAUTO_API_KEY` | `mock` (free, uses demo data)        | Cached forever, brand filter, daily + monthly caps                    |
| Email (Resend)             | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`    | `outbox` (stored, viewable in admin) | —                                                                     |
| AI (Anthropic Claude)      | `AI_ENABLED=true`, `ANTHROPIC_API_KEY`       | off                                  | Cache, daily spend cap `AI_DAILY_CAP_PENCE`, per-user assistant limit |

With AI off, everything still works: plain-English search uses a keyword reader, and option
extraction from adverts uses a phrase list. Decoding and AI spend are shown on the admin dashboard.

AI models (change in `.env`): `AI_MODEL_FAST` (search parsing and advert reading) and
`AI_MODEL_CHAT` (assistant) default to `claude-haiku-5-5`, the cheapest; `AI_MODEL_VISION`
(photos, only for cars with nothing to decode) defaults to `claude-sonnet-5-5`.

## Before going live — things to check

- **Option catalogue:** each entry in `src/seed/catalog.ts` records where its code was checked.
  Entries marked `verified: false` (shown at `/admin/catalog`) need confirming against a
  manufacturer price list.
- **One Auto adapter** (`src/lib/decode/oneauto.ts`) was written from public descriptions and
  has never been called; the endpoint path and auth header are marked `TODO(verify)`. Test it
  with one car and a low cap first.
- **UsedCarsNI deep links:** the URL format is a TODO in `src/lib/deeplinks/index.ts`; the
  Auto Trader `year-from` parameter is unverified.
- **Resend and Anthropic** integrations are built to their documented APIs but haven't been run
  with real keys.
- **Privacy notice** (`/privacy`) is a draft with [bracketed] placeholders and needs legal review.
- Set `APP_URL`, a long random `SESSION_SECRET`, `CRON_SECRET`, `CONTACT_EMAIL` and
  `ADMIN_EMAILS` in production.
