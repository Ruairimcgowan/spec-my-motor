# Running the pilot

A practical checklist for going from "works on my laptop" to a small Northern Ireland pilot with
you and 3–5 dealers. Plan section 8, Phase 5.

## 1. Deploy (about an hour)

1. **Database:** create a Postgres database on Neon or Supabase (free tier is fine). Copy its
   connection string.
2. **Website:** import the GitHub repo into Vercel. Under Settings → Environment Variables add
   everything from `.env.example`. These must be set:
   - `DATABASE_URL`: the connection string from step 1.
   - `APP_URL`: your site address, e.g. `https://specmymotor.co.uk`.
   - `SESSION_SECRET` and `CRON_SECRET`: different long random strings. Make each with
     `openssl rand -hex 32`.
   - `ADMIN_EMAILS`: your email address.
   - `CONTACT_EMAIL`.
   - `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM`. Verify your sending domain in
     Resend first, or sign-in emails won't arrive.
3. **Set up the database** (from your laptop, with `DATABASE_URL` pointing at the new database):
   `npm run db:migrate`, then `npm run db:seed` for the option catalogue.
   - The seed also adds the fictional demo dealers and cars. Before real buyers arrive, withdraw
     the demo dealers' consent at `/admin/dealers`, which takes their cars off the site. Demo
     cars are also marked "Demo listing".
4. **Background work:** something must call `https://<your site>/api/cron/tick` every few
   minutes with the header `Authorization: Bearer <CRON_SECRET>`.
   - On Vercel's paid plan, `vercel.json` already does this.
   - On the free plan, use any external scheduler that can call a URL with a header.
5. Sign in at `/login` with your admin email and open `/admin`. The dashboard should show the
   demo cars, no failed jobs and no spend.

Keep `DECODE_PROVIDER=mock` and `AI_ENABLED=false` until step 3 below. Until then real cars have no
build sheet: their options come from the dealer's text and are labelled "mentioned by seller".

## 2. Onboard a dealer (about 15 minutes each)

1. **Get written agreement.** An email reply is enough for the pilot. It should cover:
   - that we may show their stock, photos and business contact details on SpecMyMotor;
   - how they send stock (a feed link, a file, or registrations);
   - that it's free during the pilot;
   - that they can stop at any time, and their cars are removed straight away.

   Keep the email.

2. **Add the dealer** at `/admin/dealers`. Tick consent, and in the notes say how and when they
   agreed (e.g. "Email from J. Smith, 3 Jan 2027, saved in Dealers folder").
3. **Add their stock**, in one of three ways:
   - **Feed link:** paste it on the dealer's page. It must be https. It's fetched every 6 hours.
   - **File:** upload it at `/admin/feeds`.
   - **Registrations:** add cars one at a time at `/admin/cars`.
4. **Check the import** at `/admin/feeds` (rows imported or rejected, and why). If columns weren't
   recognised, set a field mapping on the dealer's page. `samples/feeds/` shows the formats.
5. **Open a few of their cars on the site** and check the options found in the dealer's text look
   right.

## 3. Switch on the paid parts (when the above works)

1. **Decoding:** confirm One Auto's (or another provider's) price and Northern Ireland coverage.
   Then:
   - Fix the two `TODO(verify)` lines in `src/lib/decode/oneauto.ts` from their documentation.
   - Set `DECODE_PROVIDER=oneauto`, your API key, and **low caps**: e.g. `DECODE_DAILY_CAP_PENCE=300`.
   - Add one car by registration and compare the build sheet with the dealer's paperwork.
   - Raise the caps only after that matches.
2. **AI:** set `AI_ENABLED=true` and `ANTHROPIC_API_KEY`, with `AI_DAILY_CAP_PENCE=200` (£2/day).
   - Try 10 plain-English searches and look at the chips each produces.
   - The admin dashboard shows the day's AI spend.

## 4. What to watch (weekly)

Open `/admin/analytics`:

- **The three pilot measures:** saved searches created, alerts sent, and click-throughs to
  dealers. "Alert → car views" shows whether alerts are useful.
- **By dealer:** what each dealer gets. Send them their numbers once a month.
- **"Asked for, but not understood":** options buyers want that aren't in the catalogue yet.
  Add them to `src/seed/catalog.ts`, with a source, then run `npm run db:seed-catalog`. That
  updates only the catalogue. **Don't** run `npm run db:seed` on the live database: it replaces
  everything with demo data, and it refuses to run once real dealers exist.

Also check:

- `/admin/jobs` for failed jobs.
- The dashboard's spend figures against your caps.

## 5. Before inviting the public

- Get the privacy notice (`/privacy`) reviewed and fill in the [bracketed] details. Register
  with the ICO if required.
- Confirm the `verified: false` catalogue entries (listed at `/admin/catalog`).
- Fill in the UsedCarsNI link format in `src/lib/deeplinks/index.ts` and check Auto Trader's
  year parameter.
