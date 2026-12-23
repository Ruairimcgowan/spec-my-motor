# SpecMyMotor — Build Plan

**Spec it like new. Find it used.**

A car search for buyers who know exactly what they want. Find a used car by **exact factory spec** — model, trim, colour, wheels, packs and individual options — and get an alert the moment one is listed.

Starting market: Northern Ireland, premium brands. Built to scale to the rest of the UK.

---

## 1. What we're building (and what we're not)

**Building**

- A structured database of cars for sale, where each car has its **decoded factory options** (from the manufacturer build sheet via the VIN/registration), not just make/model/price.
- Search by spec: hard requirements ("must have") and nice-to-haves, with a match score.
- Saved searches + alerts, including near-miss alerts ("9 of your 10 options, missing heated seats").
- An AI layer on top: plain-English search, "I want all the options", gap-filling from listing text and photos — always labelled with confidence.

**Not building (yet)**

- A "every listing in the UK" aggregator.
- Anything that scrapes Auto Trader, UsedCarsNI, Facebook Marketplace or Gumtree. Their terms forbid it and EU/UK database right makes it legally risky (see _Innoweb v Wegener_, CJEU C-202/12 — a car-ad meta search engine was found to infringe). We get data only from sources that have agreed to it.

**Brand and naming**

- Product name: **SpecMyMotor**. Strapline: **"Spec it like new. Find it used."** The strapline matters: without it, "spec my motor" can read as a free reg-check for a car you already own.
- Use "SpecMyMotor" for the app title, repo, package name, page titles and emails. Code identifiers: `specmymotor` (lowercase) or `SpecMyMotor` (types and components).
- Descriptive words (build sheet, spec sheet, factory options) are for features and SEO copy, not the brand. For example, every car page has a **"Build sheet"** tab showing its decoded factory options.
- Positioning: the friendly, plain-English, British/Irish "motor" tone. Built for spec-obsessed buyers, but never alienating for normal people.

**Design principle:** the core is deterministic (plain code + SQL). AI is a thin, optional layer that turns fuzzy input into structured queries. If the AI is switched off, search and alerts still work.

---

## 2. Tech stack

Keep it boring and cheap. Suggested defaults (change if you prefer):

| Concern          | Choice                                                                       | Why                                                     |
| ---------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| Language         | TypeScript everywhere                                                        | One language for web, workers and scripts               |
| Web app          | Next.js (App Router)                                                         | UI + API routes in one place                            |
| Database         | Postgres (Supabase or Neon)                                                  | Arrays/JSONB for option codes, good indexing, free tier |
| ORM / migrations | Drizzle                                                                      | Typed schema, simple migrations                         |
| Background jobs  | Scheduled worker (cron) + a simple job table                                 | Ingest feeds, decode options, run alert matching        |
| Email            | Resend (or similar)                                                          | Alert emails                                            |
| AI               | Anthropic API — small/cheap model for query parsing, vision model for photos | Called only when needed, results cached                 |
| Hosting          | Vercel (web) + Supabase/Neon (DB) + a cron worker                            | Low cost to start                                       |
| Tests            | Vitest                                                                       | Matching and scoring logic must be tested               |

---

## 3. Data model (first version)

```
dealers
  id, name, address, postcode, lat, lng, website, phone
  feed_type (csv | xml | json | manual), feed_url
  consent_given_at, consent_notes          -- we only ingest dealers who agreed

listings
  id, dealer_id, source ('dealer_feed' | 'manual' | 'ebay' ...), source_ref
  url, price, mileage, registration (vrm), vin (nullable)
  title, description, photo_urls[]
  first_seen_at, last_seen_at, status ('live' | 'sold' | 'removed')

vehicles                                    -- one row per physical car (keyed by VIN/VRM)
  id, vin, vrm, make, model, generation, body, trim, engine, transmission
  model_year, first_registered
  paint_code, paint_name, interior_code, interior_name, wheel_code, wheel_name
  decoded_at, decode_provider

option_catalog                              -- the "dictionary" of options per brand
  id, make, code, name, category ('pack' | 'comfort' | 'tech' | 'safety' | 'exterior' | 'wheels' | 'paint' | ...)
  is_pack, pack_contents[]                  -- codes included in a pack
  applies_to (models/generations, nullable)

vehicle_options
  vehicle_id, option_code
  source ('build_sheet' | 'listing_text' | 'photo_ai' | 'trim_standard')
  confidence (0–1)

saved_searches
  id, user_id, name, natural_language_text (nullable)
  spec JSONB   -- structured: make, model, generations, years, price/mileage range,
               --   distance, paint codes, wheel codes, must_have_options[], nice_to_have_options[]
  min_score, alert_channel ('email'), active

alert_matches
  saved_search_id, listing_id, score, missing_options[], notified_at

decode_cache / api_usage                    -- never pay twice for the same VIN; track spend
```

**Important:** options are stored as **manufacturer codes** (e.g. BMW three-character codes, Audi PR codes) and mapped to human names via `option_catalog`. Packs expand to their contents so that searching for "heated seats" also matches cars with a pack that includes them.

---

## 4. Matching and scoring (the heart of the product)

Deterministic, unit-tested, no AI.

1. **Hard filters** (SQL): make, model, generation, year, price, mileage, distance, status = live.
2. **Must-have options**: the car must have all of them (after pack expansion). Paint and wheels count as options.
3. **Score** = weighted share of nice-to-haves present. Build-sheet options count fully; AI-inferred options count at their confidence.
4. **Near misses**: return cars that miss up to N must-haves, listing exactly what's missing.
5. **"All the options"**: expand to every option code in `option_catalog` for that model/generation (excluding mutually exclusive choices like paint, where the user picks one), then score as nice-to-haves and sort by score.

Alert matching runs whenever a new listing is ingested or a car is decoded, against all active saved searches.

---

## 5. Data sources (in order)

1. **Seed/demo data**: a JSON file of realistic fake listings + decoded options for 2–3 models, so everything can be built and tested with no external access.
2. **Dealer feeds (with consent)**: CSV/XML/JSON import with a mapping config per dealer. Most dealer websites already run off a stock feed, so ask dealers to point it at us. Store consent on the dealer record.
3. **Manual entry**: an admin form to add a listing by registration (useful for the pilot).
4. **Deep links (no data copied)**: for each saved search, generate pre-filled search URLs on Auto Trader and UsedCarsNI so users can check those sites in one click. We do not fetch or store their results.
5. **Later, only with agreement**: eBay Browse API (needs eBay Partner Network approval; eBay results must be shown in a separate block, not mixed with ours, and refreshed within 6 hours), a licensing deal with UsedCarsNI, Gumtree, DoneDeal or another regional site, Auto Trader's AI/MCP endpoints if they open them to third parties. Facebook Marketplace has no read API and is out. See `docs/research/ni-dealer-sources.md`.

**Direction (Dec 2026): personal car finder first.** The owner is using this to find their own next
car. Cars on other sites come in by hand: the owner pastes the advert into `/shortlist`, which scores
it against their saved searches and keeps notes and prices. Nothing is fetched from those sites.
The dealer and business parts below stay in place but are on hold.

**Routes to dealer stock (checked dealer by dealer, 9 Dec 2026).** Details and quotes are in
`docs/research/ni-dealer-sources.md`.

We checked 24 Northern Ireland dealers: 4 prohibit reuse, 12 say nothing, 8 couldn't be read,
and none allow it. None of them publishes an open feed.

- **Prohibit:** Charles Hurst, Agnew/Sytner, Desmond Motors and MB Motors.
- **Say nothing:** Donnelly, Roadside, Eakin, and most small independents. Copyright and
  database right still apply, so this is not permission.
- **Couldn't read:** blocked by bot protection, mostly sites run by Click Dealer.

UsedCarsNI's terms forbid copying, and DoneDeal's API excludes marketplaces without written
approval. Every lawful route goes through the dealer's consent:

- **The dealer's stock software (best route)**: MotorDesk, Dragon2000, Click Dealer, Spidersnet
  and Car Dealer 5 already send NI dealers' stock to UsedCarsNI. The dealer asks its provider to
  add us as a destination. MotorDesk builds new feeds "usually free of charge".
- **Motors.co.uk**: a dealer can have a CSV export of its stock sent to an FTP location of its
  choice by emailing feedqueries@motors.co.uk. Our importer already reads CSV.
- **Auto Trader Connect**: the dealer nominates a partner, but the partner needs its own licence
  with Auto Trader, which may refuse a rival marketplace. Content that Auto Trader generates
  can't be passed on.
- **Direct licence**: MB Motors' terms invite licence requests.
- **Not routes:**
  - eBay Motors Pro: its upload login is import-only.
  - MarketCheck: its terms forbid storing data or competing with it.
  - Scraping any dealer or marketplace site (section 10).

The dealer embed idea (section 11) is the incentive that gets dealers to say yes.

**Factory option data (researched Dec 2026).** Options aren't in the VIN, and no free source covers
them at scale. Manufacturers now sell it directly, which beats decoder sites:

- **Mercedes-Benz Vehicle Data Hub** (https://vdh.mercedes-benz.com): "Vehicle Data (VIN/FIN)"
  returns factory data and standard and special equipment by VIN — datacard-level data.
  Business sign-up; pricing, terms and UK coverage are behind a Mercedes-Benz ID login. Ask
  whether showing the data on a public marketplace is allowed.
- **VW Group Info Services "VIN Specification"** (https://drivesomethinggreater.com/products/vin-specification):
  PR option codes with descriptions for VW, Audi, Skoda, SEAT and Cupra by VIN, under contract;
  there's a "Retail & Importer" variant. Ask the same questions.
- **BMW CarData**: owner-consented connected-car data; nothing found saying it includes factory
  options. BMW options stay with a decode provider (One Auto or similar).
- **Free, legitimate routes**: dealers can pull datacards/build sheets from their manufacturer
  systems and include option codes in their feed; owners can supply their own car's datacard (as
  done for the W205 test car); VW Group and Porsche cars carry an option-code sticker that a
  dealer could photograph, with the AI reading the codes (labelled by source, never deciding a
  match).
- **Not usable**: enthusiast decoder sites (e.g. lastvin.com) give no API, terms or data source,
  so building on them would be scraping without agreement (section 10).

---

## 6. Options decoding (paid per car, done once)

- Build a `DecodeProvider` interface with:
  - `MockProvider` (returns seed data — the default in development)
  - one real provider, chosen after comparing price and brand coverage. Candidates seen Dec 2026: One Auto API (OE Build Decode, ~£0.60–£1.50 per result depending on plan), VehicleMatic (spec and options by reg, advertised from ~10p), AutoGrab (factory-fitted options with confidence scores), FactorySpecs. **Check current pricing and NI (Northern Ireland registration) coverage before choosing.**
- Rules:
  - Decode each VIN/VRM **once**; cache forever.
  - Only decode configured brands (start with BMW + one other).
  - Daily and monthly spend caps in config; the job stops when a cap is hit.
  - Log every call in `api_usage`.

---

## 7. AI layer (added after the core works)

All AI calls: structured JSON output validated against a schema (e.g. Zod), cached, with a cheap model by default, and a kill switch in config.

1. **Plain-English search → `spec` JSON.** "Black G80 M3 Comp, carbon buckets, under £60k within 50 miles of Belfast" → structured spec, shown back to the user as editable filter chips before running.
2. **"All the options" / vague requests** → expanded via `option_catalog` (code, not AI, does the expansion; AI only spots the intent).
3. **Listing text extraction**: pull options mentioned in the dealer's description → `vehicle_options` with `source = listing_text`, confidence ~0.7.
4. **Photo inference** (fallback when there's no VIN/reg to decode): spot visible packs/wheels/badges → `source = photo_ai`, low confidence, always shown as "likely" in the UI. Never present an inferred option as fact.
5. **Chat assistant**: answers questions using the database through tools (search, get car, compare), not from its own memory.

---

## 8. Build phases

Each phase ends with something working and tested. Don't start the next one until the current one is done.

**Phase 0 — Setup**

- Next.js + TypeScript repo, Drizzle, Postgres, Vitest, ESLint/Prettier, `.env.example`.
- `CLAUDE.md` with the rules in section 10.
- Done when: `npm run dev` and `npm test` work, DB migrates.

**Phase 1 — Deterministic core on seed data**

- Schema + migrations, seed script (≈50 fake listings across 2–3 models with realistic option codes and a small `option_catalog`).
- Search page with filters, including option pickers (grouped by category, packs expandable).
- Car detail page showing options grouped by category with their source/confidence.
- Matching + scoring module with unit tests (must-haves, packs, near-misses, "all options").
- Done when: I can find "a car with options X, Y, Z in colour C" in the seed data and see near misses.

**Phase 2 — Accounts, saved searches, alerts**

- Simple auth (email magic link).
- Save a search, run the matcher on new listings, send alert emails (digest + instant).
- Done when: adding a new seed listing that matches triggers an email.

**Phase 3 — Real ingestion + decoding**

- Dealer feed importer (CSV/XML/JSON) with per-dealer field mapping, upserts, sold/removed detection (listing missing from feed for 2 runs).
- Admin: add dealer (with consent record), add listing by reg.
- `DecodeProvider` + one real provider behind a config flag, spend caps, cache.
- Done when: one real dealer feed (or a realistic sample) imports and decodes end to end within budget.

**Phase 4 — AI layer**

- Natural-language search → spec, "all the options", listing-text extraction, then photo inference, then chat.
- Done when: plain-English queries produce correct editable filters for 20 test phrases (keep them as fixtures).

**Phase 5 — Pilot**

- Deep links to Auto Trader / UsedCarsNI searches.
- Landing page, privacy policy, simple analytics.
- Onboard yourself + 3–5 NI dealers. Measure: saved searches created, alerts sent, click-throughs to dealers.

---

## 9. Costs to watch

- Option decoding: the main variable cost — per car, once. Spend caps are mandatory.
- AI: cheap model for parsing, cache identical queries, vision only when there's no reg/VIN.
- Hosting: free/low tiers until the pilot proves demand.

---

## 10. Rules for Claude Code (copy into CLAUDE.md)

- Do **not** write scrapers or automated fetchers for Auto Trader, UsedCarsNI, Facebook Marketplace, Gumtree or any site without a written agreement or an official API. Deep links only.
- Never bypass bot protection, CAPTCHAs or rate limits.
- Don't store private sellers' personal data. Dealer business contact details only.
- Every option on a car must record its `source` and `confidence`. The UI must label anything not from a build sheet as "likely" or "mentioned by seller".
- Matching/scoring stays deterministic and covered by tests. AI never decides whether a car matches; it only produces structured input.
- External paid APIs go through provider interfaces with a mock implementation, caching and spend caps. Default to the mock in development.
- Keep secrets in `.env` (never commit). Provide `.env.example`.
- Explain changes in plain English. I'm not a deep expert in the stack: when you make an architectural choice, say what it is and why in a sentence or two.
- Small, working steps: finish and test each phase before starting the next.

---

## 11. Open decisions (for me to answer)

- Starting brands (suggest BMW + one more, e.g. Audi or Porsche).
- Supabase vs Neon; Vercel vs other hosting.
- Which decode provider, after a price/coverage check with 10 real NI registrations.
- Business model to test first: buyer alert subscription, or dealer pays per lead.
- **Idea (Dec 2026): license the search to dealers as an embed.** Offer local dealers the
  spec search (and alerts) as a widget or white-label page on their own website, searching
  their own stock, in return for listing their cars on SpecMyMotor too. The dealer gets a
  better search than their website has and extra exposure; we get their stock with written
  permission. Notes before deciding:
  - Dealers don't usually charge to have their cars shown elsewhere (in UK classifieds the
    dealer pays for exposure), so the widget's main job is to make "yes" easy and to make
    the relationship stick, rather than to avoid a fee.
  - The real costs and risks are different, and the dealer agreement should cover them:
    the right to show their **photos** (often taken by a third-party photographer or
    supplied by a stock-feed company, who may own the copyright), and access to their
    **stock feed** (some feed and dealer-management-system providers charge to send a feed
    to a new destination).
  - Embedded on a dealer's site, the widget would handle their customers' searches and
    alert sign-ups, so the agreement needs to say who is the data controller (likely the
    dealer for their widget, with us as processor). Get legal advice on the terms.
  - Building it later means a per-dealer stock filter, an embeddable page or script with
    the dealer's branding, and per-dealer usage figures (the analytics page already counts
    click-throughs per dealer).

**Name: decided — SpecMyMotor.** Still to do (not code tasks):

- Register domains: specmymotor.co.uk and specmymotor.com (check availability first).
- Grab matching social handles.
- Before public launch: search "SpecMyMotor" on the UK IPO trade-mark search, then file a UK trade mark (roughly £170 for one class online, plus £50 per extra class). Classes to consider: 35 (online vehicle marketplace / advertising) and 42 (software as a service), maybe 9 (apps). Optional: a trade-mark attorney's clearance check first.
- An initial web search (Dec 2026) found no existing company, trade mark or app using the name. The nearest was "My Spec UK", an enthusiast car-showcase app, which is different enough.

**Things to know about competitors** (from Dec 2026 research): Auto Trader is building conversational AI search and plans MCP endpoints for AI agents. heycar offers personalised stock alerts. Carhuntr (trader-focused) alerts across Facebook Marketplace, Auto Trader, Gumtree and eBay. None seen doing factory-option-level matching, which is our USP.

---

## 12. First prompt for Claude Code

> Read PLAN.md. The product is called SpecMyMotor; use that name for the project, package and page titles. Set up Phase 0 exactly as described, then create the schema and seed data for Phase 1 (use realistic BMW option codes for a G20 3 Series and G80 M3, and one other model). Stop after the seed script runs and show me a summary of what's in the database before building the UI.
