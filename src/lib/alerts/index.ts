/**
 * Saved-search alerts.
 *
 * Flow: a listing is added or a car is decoded → `matchListing` checks it against every active
 * saved search (using the same deterministic matcher as search) → new hits go into
 * `alert_matches` with notified_at = null → `sendInstantAlerts` / `sendDailyDigests` email them
 * and stamp notified_at, so nobody is told about the same car twice — unless its price drops by
 * at least MIN_PRICE_DROP since they last heard, which earns a "price drop" alert.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { trackEvent } from "@/lib/analytics";
import { config } from "@/lib/config";
import { escapeHtml, layoutEmail, sendEmail } from "@/lib/email";
import { formatMiles, formatPrice } from "@/lib/format";
import type { MatchResult } from "@/lib/matching";
import { evaluateListings, loadCandidates, loadCatalog, type ListingCard } from "@/lib/search";
import { describeSpec } from "@/lib/spec-describe";
import { parseSpec, type SearchSpec } from "@/lib/spec";
import { specToSearchParams } from "@/lib/spec-url";
import { matchAll } from "@/lib/matching";

/** A price cut smaller than this (in pounds) isn't worth another email. */
export const MIN_PRICE_DROP = 100;

type SavedSearch = typeof t.savedSearches.$inferSelect;

/** Does this result deserve an alert for this saved search? */
export function qualifies(
  search: Pick<SavedSearch, "minScore" | "includeNearMisses">,
  r: MatchResult,
) {
  if (!r.passesFilters) return false;
  if (r.isFullMatch) return r.score >= search.minScore;
  return search.includeNearMisses && r.isNearMiss;
}

function specOf(search: SavedSearch): SearchSpec {
  return parseSpec(search.spec);
}

/**
 * When a search is first saved, record what already matches as "seen" (notified now), so the
 * first email is only about cars listed after the search was saved.
 */
export async function matchNewSavedSearch(db: DB, savedSearchId: number, now = new Date()) {
  const [search] = await db
    .select()
    .from(t.savedSearches)
    .where(eq(t.savedSearches.id, savedSearchId));
  if (!search) return 0;
  const spec = specOf(search);
  const catalog = await loadCatalog(db);
  const { candidates } = await loadCandidates(db, spec);
  const { matches, nearMisses } = matchAll(candidates, spec, catalog);
  const rows = [...matches, ...nearMisses]
    .filter((r) => qualifies(search, r))
    .map((r) => ({
      savedSearchId,
      listingId: r.listingId,
      score: r.score,
      isNearMiss: !r.isFullMatch,
      missingOptions: r.missing.map((m) => m.label),
      notifiedAt: now,
      notifiedPrice: r.price,
    }));
  if (rows.length) await db.insert(t.alertMatches).values(rows).onConflictDoNothing();
  return rows.length;
}

/** Check one (new or changed) listing against all active saved searches. Returns new matches. */
export async function matchListing(db: DB, listingId: number) {
  const searches = await db.select().from(t.savedSearches).where(eq(t.savedSearches.active, true));
  const created: { savedSearchId: number; listingId: number }[] = [];
  for (const search of searches) {
    const spec = specOf(search);
    const [hit] = await evaluateListings(db, spec, [listingId]);
    if (!hit || !qualifies(search, hit.result)) continue;
    const inserted = await db
      .insert(t.alertMatches)
      .values({
        savedSearchId: search.id,
        listingId,
        score: hit.result.score,
        isNearMiss: !hit.result.isFullMatch,
        missingOptions: hit.result.missing.map((m) => m.label),
      })
      .onConflictDoNothing()
      .returning({ id: t.alertMatches.id });
    // Already told about this car: only a worthwhile price drop makes it news again.
    const reopened = inserted.length
      ? []
      : await db
          .update(t.alertMatches)
          .set({ notifiedAt: null, previousPrice: sql`${t.alertMatches.notifiedPrice}` })
          .where(
            and(
              eq(t.alertMatches.savedSearchId, search.id),
              eq(t.alertMatches.listingId, listingId),
              isNotNull(t.alertMatches.notifiedAt),
              gte(t.alertMatches.notifiedPrice, hit.card.price + MIN_PRICE_DROP),
            ),
          )
          .returning({ id: t.alertMatches.id });
    if (inserted.length || reopened.length) created.push({ savedSearchId: search.id, listingId });
  }
  return created;
}

// ---------------------------------------------------------------------------------------------
// Emails
// ---------------------------------------------------------------------------------------------

/** One-click unsubscribe link signed with the app secret (no login needed). */
export function unsubscribeSig(savedSearchId: number) {
  return createHmac("sha256", config.sessionSecret)
    .update(`unsub:${savedSearchId}`)
    .digest("base64url")
    .slice(0, 32);
}
export function verifyUnsubscribeSig(savedSearchId: number, sig: string) {
  const a = Buffer.from(unsubscribeSig(savedSearchId));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const unsubscribeUrl = (savedSearchId: number) =>
  `${config.appUrl}/unsubscribe?s=${savedSearchId}&sig=${unsubscribeSig(savedSearchId)}`;

/** Car links in alert emails carry from=alert so we can count alert click-throughs. */
const carUrl = (listingId: number, query: string) =>
  `${config.appUrl}/cars/${listingId}?${query ? `${query}&` : ""}from=alert`;

type PendingHit = {
  matchId: number;
  card: ListingCard;
  result: MatchResult;
  /** For a price drop: the price they were last told. */
  previousPrice: number | null;
};

function carHtml(h: PendingHit, query: string) {
  const url = carUrl(h.card.listingId, query);
  const chips = h.result.mustHave
    .map((r) =>
      r.status === "confirmed"
        ? `<span style="color:#065f46">✓ ${escapeHtml(r.requirement.label)}</span>`
        : r.status === "likely"
          ? `<span style="color:#92400e">~ ${escapeHtml(r.requirement.label)} (likely)</span>`
          : `<span style="color:#991b1b">✗ missing: ${escapeHtml(r.requirement.label)}</span>`,
    )
    .join(" &nbsp; ");
  return `<div style="border-top:1px solid #e2e3df;padding:12px 0">
<a href="${url}" style="font-weight:bold;color:#0b4d3b;font-size:15px;text-decoration:none">${escapeHtml(h.card.title)}</a>
<div style="font-size:15px;font-weight:bold">${formatPrice(h.card.price)}${h.previousPrice ? ` <span style="font-weight:normal;color:#065f46">price drop, was ${formatPrice(h.previousPrice)}</span>` : ""}</div>
<div style="font-size:13px;color:#5f6670">${escapeHtml([h.card.paintName, formatMiles(h.card.mileage), `${h.card.dealerName}${h.card.dealerTown ? `, ${h.card.dealerTown}` : ""}`].filter(Boolean).join(" · "))}</div>
${h.result.isFullMatch ? "" : `<div style="font-size:12px;font-weight:bold;color:#991b1b;margin-top:4px">Near miss</div>`}
<div style="font-size:12px;margin-top:4px">${chips}</div>
${h.result.niceToHave.length ? `<div style="font-size:12px;color:#5f6670">Nice-to-haves ${h.result.score}%</div>` : ""}
</div>`;
}

function carText(h: PendingHit, query: string) {
  const url = carUrl(h.card.listingId, query);
  const missing = h.result.missing.map((m) => m.label);
  return [
    `${h.card.title} — ${formatPrice(h.card.price)}${h.previousPrice ? ` (price drop, was ${formatPrice(h.previousPrice)})` : ""}`,
    [
      h.card.paintName,
      formatMiles(h.card.mileage),
      `${h.card.dealerName}, ${h.card.dealerTown ?? ""}`,
    ]
      .filter(Boolean)
      .join(" · "),
    missing.length ? `Near miss — missing: ${missing.join(", ")}` : "",
    url,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Load pending (un-notified) hits for the given searches, re-evaluated against current data. */
async function pendingHits(db: DB, searches: SavedSearch[]) {
  if (!searches.length) return new Map<number, PendingHit[]>();
  const pending = await db
    .select()
    .from(t.alertMatches)
    .where(
      and(
        isNull(t.alertMatches.notifiedAt),
        inArray(
          t.alertMatches.savedSearchId,
          searches.map((s) => s.id),
        ),
      ),
    );
  const out = new Map<number, PendingHit[]>();
  const stale: typeof pending = [];
  for (const search of searches) {
    const mine = pending.filter((p) => p.savedSearchId === search.id);
    if (!mine.length) continue;
    const results = await evaluateListings(
      db,
      specOf(search),
      mine.map((m) => m.listingId),
    );
    const byListing = new Map(results.map((r) => [r.card.listingId, r]));
    const hits: PendingHit[] = [];
    for (const m of mine) {
      const r = byListing.get(m.listingId);
      // Sold/removed since, or no longer matching (e.g. price went up): don't email.
      if (!r || !qualifies(search, r.result)) {
        stale.push(m);
        continue;
      }
      // Went back up before we could mention the drop: it's no longer a drop.
      const stillDrop = m.previousPrice !== null && r.card.price < m.previousPrice;
      if (m.previousPrice !== null && !stillDrop) stale.push(m);
      else
        hits.push({
          matchId: m.id,
          card: r.card,
          result: r.result,
          previousPrice: m.previousPrice,
        });
    }
    hits.sort(
      (a, b) =>
        Number(b.result.isFullMatch) - Number(a.result.isFullMatch) ||
        b.result.score - a.result.score,
    );
    if (hits.length) out.set(search.id, hits);
  }
  // Never emailed: forget it, so the car can alert properly if it qualifies again later.
  const forget = stale.filter((m) => m.previousPrice === null).map((m) => m.id);
  if (forget.length) await db.delete(t.alertMatches).where(inArray(t.alertMatches.id, forget));
  // They already know this car: just drop the pending price-drop alert.
  const settle = stale.filter((m) => m.previousPrice !== null).map((m) => m.id);
  if (settle.length)
    await db
      .update(t.alertMatches)
      .set({ notifiedAt: new Date(), previousPrice: null })
      .where(inArray(t.alertMatches.id, settle));
  return out;
}

async function emailFor(db: DB, search: SavedSearch, hits: PendingHit[]) {
  const catalog = await loadCatalog(db);
  const spec = specOf(search);
  const query = specToSearchParams(spec).toString();
  const full = hits.filter((h) => h.result.isFullMatch).length;
  const drops = hits.filter((h) => h.previousPrice).length;
  const subject =
    hits.length === 1
      ? `${hits[0].previousPrice ? "Price drop" : full ? "New match" : "Near miss"}: ${hits[0].card.title} — ${formatPrice(hits[0].card.price)}`
      : `${hits.length} ${drops === hits.length ? "price drops" : drops ? "new or reduced cars" : "new cars"} for “${search.name}”`;
  const what =
    drops === hits.length
      ? `Price drop${hits.length === 1 ? "" : "s"}`
      : `New ${drops ? "and reduced cars" : hits.length === 1 ? "car" : "cars"}`;
  const intro = `<p style="font-size:14px">${what} for your search <strong>${escapeHtml(search.name)}</strong>:<br><span style="color:#5f6670;font-size:12px">${escapeHtml(describeSpec(spec, catalog))}</span></p>`;
  const html = layoutEmail(
    subject,
    intro +
      hits.map((h) => carHtml(h, query)).join("") +
      `<p style="font-size:12px;color:#5f6670">✓ = on the car's build sheet. ~ = likely (mentioned by the seller or standard on the trim) — check with the dealer.</p>`,
    `<a href="${config.appUrl}/account">Manage your alerts</a> · <a href="${unsubscribeUrl(search.id)}">Stop alerts for this search</a>`,
  );
  const text = [
    `${what} for your search "${search.name}"`,
    "",
    ...hits.map((h) => carText(h, query) + "\n"),
    `Manage alerts: ${config.appUrl}/account`,
    `Stop alerts for this search: ${unsubscribeUrl(search.id)}`,
  ].join("\n");
  return { subject, html, text };
}

async function deliver(
  db: DB,
  search: SavedSearch & { email: string },
  hits: PendingHit[],
  now: Date,
) {
  const email = await emailFor(db, search, hits);
  const res = await sendEmail(db, { to: search.email, ...email });
  if (res.ok) {
    for (const h of hits)
      await db
        .update(t.alertMatches)
        .set({ notifiedAt: now, notifiedPrice: h.card.price, previousPrice: null })
        .where(eq(t.alertMatches.id, h.matchId));
    await trackEvent(db, "alert_sent", {
      userId: search.userId,
      props: { savedSearchId: search.id, cars: hits.length },
    });
  }
  return res.ok;
}

async function searchesWithEmail(db: DB, frequency: "instant" | "daily") {
  const rows = await db
    .select({ search: t.savedSearches, email: t.users.email })
    .from(t.savedSearches)
    .innerJoin(t.users, eq(t.users.id, t.savedSearches.userId))
    .where(and(eq(t.savedSearches.active, true), eq(t.savedSearches.alertFrequency, frequency)));
  return rows.map((r) => ({ ...r.search, email: r.email }));
}

/** Email each "instant" search's new matches (one email per search). */
export async function sendInstantAlerts(db: DB, now = new Date()) {
  const searches = await searchesWithEmail(db, "instant");
  const hits = await pendingHits(db, searches);
  let sent = 0;
  for (const s of searches) {
    const h = hits.get(s.id);
    if (h && (await deliver(db, s, h, now))) sent++;
  }
  return sent;
}

/** Once a day: email each "daily" search's new matches. */
export async function sendDailyDigests(db: DB, now = new Date()) {
  const due = (await searchesWithEmail(db, "daily")).filter(
    (s) => !s.lastDigestAt || now.getTime() - s.lastDigestAt.getTime() >= 20 * 3600 * 1000,
  );
  const hits = await pendingHits(db, due);
  let sent = 0;
  for (const s of due) {
    const h = hits.get(s.id);
    if (h && (await deliver(db, s, h, now))) sent++;
    await db.update(t.savedSearches).set({ lastDigestAt: now }).where(eq(t.savedSearches.id, s.id));
  }
  return sent;
}

/** Counts for the account page. */
export async function matchCounts(db: DB, savedSearchIds: number[]) {
  if (!savedSearchIds.length) return new Map<number, number>();
  const rows = await db
    .select({ id: t.alertMatches.savedSearchId, n: sql<number>`count(*)::int` })
    .from(t.alertMatches)
    .innerJoin(t.listings, eq(t.listings.id, t.alertMatches.listingId))
    .where(
      and(inArray(t.alertMatches.savedSearchId, savedSearchIds), eq(t.listings.status, "live")),
    )
    .groupBy(t.alertMatches.savedSearchId);
  return new Map(rows.map((r) => [r.id, r.n]));
}
