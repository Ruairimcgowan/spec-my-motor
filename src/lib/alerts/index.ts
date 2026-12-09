/**
 * Saved-search alerts.
 *
 * Flow: a listing is added or a car is decoded → `matchListing` checks it against every active
 * saved search (using the same deterministic matcher as search) → new hits go into
 * `alert_matches` with notified_at = null → `sendInstantAlerts` / `sendDailyDigests` email them
 * and stamp notified_at, so nobody is told about the same car twice.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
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
    if (inserted.length) created.push({ savedSearchId: search.id, listingId });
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

type PendingHit = { matchId: number; card: ListingCard; result: MatchResult };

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
<div style="font-size:15px;font-weight:bold">${formatPrice(h.card.price)}</div>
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
    `${h.card.title} — ${formatPrice(h.card.price)}`,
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
  const stale: number[] = [];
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
      if (!r || !qualifies(search, r.result)) stale.push(m.id);
      else hits.push({ matchId: m.id, card: r.card, result: r.result });
    }
    hits.sort(
      (a, b) =>
        Number(b.result.isFullMatch) - Number(a.result.isFullMatch) ||
        b.result.score - a.result.score,
    );
    if (hits.length) out.set(search.id, hits);
  }
  if (stale.length)
    await db
      .update(t.alertMatches)
      .set({ notifiedAt: new Date() })
      .where(inArray(t.alertMatches.id, stale));
  return out;
}

async function emailFor(db: DB, search: SavedSearch, hits: PendingHit[]) {
  const catalog = await loadCatalog(db);
  const spec = specOf(search);
  const query = specToSearchParams(spec).toString();
  const full = hits.filter((h) => h.result.isFullMatch).length;
  const subject =
    hits.length === 1
      ? `${full ? "New match" : "Near miss"}: ${hits[0].card.title} — ${formatPrice(hits[0].card.price)}`
      : `${hits.length} new cars for “${search.name}”`;
  const intro = `<p style="font-size:14px">New ${hits.length === 1 ? "car" : "cars"} for your search <strong>${escapeHtml(search.name)}</strong>:<br><span style="color:#5f6670;font-size:12px">${escapeHtml(describeSpec(spec, catalog))}</span></p>`;
  const html = layoutEmail(
    subject,
    intro +
      hits.map((h) => carHtml(h, query)).join("") +
      `<p style="font-size:12px;color:#5f6670">✓ = on the car's build sheet. ~ = likely (mentioned by the seller or standard on the trim) — check with the dealer.</p>`,
    `<a href="${config.appUrl}/account">Manage your alerts</a> · <a href="${unsubscribeUrl(search.id)}">Stop alerts for this search</a>`,
  );
  const text = [
    `New cars for your search "${search.name}"`,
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
    await db
      .update(t.alertMatches)
      .set({ notifiedAt: now })
      .where(
        inArray(
          t.alertMatches.id,
          hits.map((h) => h.matchId),
        ),
      );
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
