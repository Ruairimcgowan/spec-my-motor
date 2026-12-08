/**
 * Data and operations behind the admin area (/admin). Pages and server actions stay thin and
 * call these, so the logic is tested without a browser.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { queueAiGapFilling } from "@/lib/ai/extract";
import { config } from "@/lib/config";
import { decodeAndApply, decodeBudget, getDecodeProvider, queueDecode } from "@/lib/decode";
import { extractOptionsFromText } from "@/lib/extract/text-options";
import { canonicalMake } from "@/lib/ingest";
import { feedMappingSchema } from "@/lib/ingest/mapping";
import {
  composeTitle,
  normaliseVrm,
  setVehicleOptions,
  upsertListing,
  upsertVehicle,
} from "@/lib/listings";
import { NI_TOWNS } from "@/lib/matching/geo";
import { loadCatalogRows } from "@/lib/search";

const count = (q: Promise<{ n: number }[]>) => q.then((r) => r[0]?.n ?? 0);
const n = sql<number>`count(*)::int`;

export async function dashboardStats(db: DB, now = new Date()) {
  const weekAgo = new Date(now.getTime() - 7 * 86400_000);
  const [
    live,
    sold,
    removed,
    dealers,
    consented,
    vehicles,
    decoded,
    users,
    searches,
    alertsSent,
    jobsPending,
    jobsFailed,
    emailsWeek,
  ] = await Promise.all([
    count(db.select({ n }).from(t.listings).where(eq(t.listings.status, "live"))),
    count(db.select({ n }).from(t.listings).where(eq(t.listings.status, "sold"))),
    count(db.select({ n }).from(t.listings).where(eq(t.listings.status, "removed"))),
    count(db.select({ n }).from(t.dealers)),
    count(
      db
        .select({ n })
        .from(t.dealers)
        .where(sql`${t.dealers.consentGivenAt} is not null`),
    ),
    count(db.select({ n }).from(t.vehicles)),
    count(
      db
        .select({ n })
        .from(t.vehicles)
        .where(sql`${t.vehicles.decodedAt} is not null`),
    ),
    count(db.select({ n }).from(t.users)),
    count(db.select({ n }).from(t.savedSearches).where(eq(t.savedSearches.active, true))),
    count(
      db
        .select({ n })
        .from(t.alertMatches)
        .where(sql`${t.alertMatches.notifiedAt} >= ${weekAgo.toISOString()}::timestamptz`),
    ),
    count(db.select({ n }).from(t.jobs).where(eq(t.jobs.status, "pending"))),
    count(db.select({ n }).from(t.jobs).where(eq(t.jobs.status, "failed"))),
    count(
      db
        .select({ n })
        .from(t.emailOutbox)
        .where(sql`${t.emailOutbox.createdAt} >= ${weekAgo.toISOString()}::timestamptz`),
    ),
  ]);
  const provider = getDecodeProvider().name;
  const decodeSpend = await decodeBudget(db, provider, now);
  const aiSpend = await aiSpendToday(db, now);
  return {
    listings: { live, sold, removed },
    dealers: { total: dealers, consented },
    vehicles: { total: vehicles, decoded },
    users,
    activeSearches: searches,
    alertsSentThisWeek: alertsSent,
    emailsThisWeek: emailsWeek,
    jobs: { pending: jobsPending, failed: jobsFailed },
    decode: { provider, ...decodeSpend },
    ai: { enabled: config.ai.enabled, ...aiSpend },
  };
}

export async function aiSpendToday(db: DB, now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [row] = await db
    .select({ pence: sql<number>`coalesce(sum(${t.apiUsage.costPence}), 0)::float8`, n })
    .from(t.apiUsage)
    .where(
      and(
        eq(t.apiUsage.provider, "anthropic"),
        sql`${t.apiUsage.createdAt} >= ${start.toISOString()}::timestamptz`,
      ),
    );
  return { todayPence: row.pence, callsToday: row.n, dailyCapPence: config.ai.dailyCapPence };
}

// ---------------------------------------------------------------------------------------------
// Dealers
// ---------------------------------------------------------------------------------------------

const optional = z
  .string()
  .trim()
  .transform((s) => s || null)
  .nullable()
  .optional();

export const dealerInputSchema = z
  .object({
    name: z.string().trim().min(2, "Name is required"),
    town: z.enum(NI_TOWNS.map((t) => t.name) as [string, ...string[]]),
    address: optional,
    postcode: optional,
    phone: optional,
    email: z
      .string()
      .trim()
      .transform((s) => s || null)
      .pipe(z.email("Business email looks wrong").nullable()),
    website: optional,
    feedType: z.enum(["manual", "csv", "xml", "json"]),
    feedUrl: z
      .string()
      .trim()
      .transform((s) => s || null)
      .pipe(z.url({ protocol: /^https$/, error: "Feed URL must start with https://" }).nullable()),
    consent: z.boolean(),
    consentNotes: optional,
  })
  .refine((d) => !d.consent || (d.consentNotes && d.consentNotes.length >= 5), {
    message: "Say how and when the dealer agreed (e.g. 'Signed pilot agreement, 3 Dec 2026').",
    path: ["consentNotes"],
  });
export type DealerInput = z.input<typeof dealerInputSchema>;

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export async function createDealer(db: DB, input: DealerInput, now = new Date()) {
  const d = dealerInputSchema.parse(input);
  const town = NI_TOWNS.find((x) => x.name === d.town)!;
  let slug = slugify(`${d.name} ${d.town}`);
  const [clash] = await db.select().from(t.dealers).where(eq(t.dealers.slug, slug));
  if (clash) slug = `${slug}-${Date.now().toString(36)}`;
  const [row] = await db
    .insert(t.dealers)
    .values({
      slug,
      name: d.name,
      town: d.town,
      address: d.address,
      postcode: d.postcode?.toUpperCase() ?? null,
      lat: town.lat,
      lng: town.lng,
      phone: d.phone,
      email: d.email,
      website: d.website,
      feedType: d.feedType,
      feedUrl: d.feedUrl,
      consentGivenAt: d.consent ? now : null,
      consentNotes: d.consent ? d.consentNotes : null,
    })
    .returning();
  return row;
}

/** Record or withdraw consent. Withdrawing takes the dealer's cars off the site immediately. */
export async function setDealerConsent(
  db: DB,
  dealerId: number,
  consent: { given: true; notes: string } | { given: false; notes?: string },
  now = new Date(),
) {
  if (consent.given && consent.notes.trim().length < 5)
    throw new Error("Say how and when the dealer agreed.");
  await db
    .update(t.dealers)
    .set({
      consentGivenAt: consent.given ? now : null,
      consentNotes: consent.given
        ? consent.notes.trim()
        : `Consent withdrawn ${now.toISOString().slice(0, 10)}. ${consent.notes ?? ""}`.trim(),
    })
    .where(eq(t.dealers.id, dealerId));
  if (!consent.given)
    await db
      .update(t.listings)
      .set({ status: "removed", statusChangedAt: now })
      .where(and(eq(t.listings.dealerId, dealerId), eq(t.listings.status, "live")));
}

export async function setDealerFeed(
  db: DB,
  dealerId: number,
  feed: {
    feedType: "manual" | "csv" | "xml" | "json";
    feedUrl: string | null;
    mappingJson: string;
  },
) {
  if (feed.feedUrl && !feed.feedUrl.startsWith("https://"))
    throw new Error("Feed URL must start with https://");
  let mapping: unknown = null;
  if (feed.mappingJson.trim()) {
    try {
      mapping = JSON.parse(feed.mappingJson);
    } catch {
      throw new Error("Field mapping isn't valid JSON.");
    }
    const r = feedMappingSchema.safeParse(mapping);
    if (!r.success) throw new Error(`Field mapping: ${r.error.issues[0]?.message}`);
    mapping = r.data;
  }
  await db
    .update(t.dealers)
    .set({
      feedType: feed.feedType,
      feedUrl: feed.feedUrl || null,
      feedMapping: mapping as Record<string, unknown> | null,
    })
    .where(eq(t.dealers.id, dealerId));
}

export async function listDealers(db: DB) {
  return db
    .select({
      dealer: t.dealers,
      live: sql<number>`(select count(*)::int from listings l where l.dealer_id = ${t.dealers.id} and l.status = 'live')`,
      lastRunAt: sql<Date | null>`(select max(started_at) from feed_runs r where r.dealer_id = ${t.dealers.id})`,
    })
    .from(t.dealers)
    .orderBy(t.dealers.name);
}

// ---------------------------------------------------------------------------------------------
// Adding a car by hand ("add a listing by registration")
// ---------------------------------------------------------------------------------------------

export const manualListingSchema = z.object({
  dealerId: z.coerce.number().int().positive(),
  vrm: z
    .string()
    .trim()
    .transform(normaliseVrm)
    .pipe(z.string().regex(/^[A-Z0-9]{2,8}$/, "Enter a valid registration")),
  vin: z
    .string()
    .trim()
    .toUpperCase()
    .transform((s) => s.replace(/[^A-Z0-9]/g, "") || null)
    .pipe(z.string().length(17, "A VIN has 17 characters").nullable()),
  make: z.string().trim().min(1, "Make is required"),
  model: z.string().trim().min(1, "Model is required"),
  price: z.coerce.number().int().min(100, "Enter the price in pounds"),
  mileage: z.coerce.number().int().min(0).nullable().optional(),
  title: z.string().trim().optional(),
  description: z.string().trim().optional(),
  url: z
    .string()
    .trim()
    .transform((s) => s || null)
    .pipe(z.url({ protocol: /^https?$/ }).nullable()),
  decodeNow: z.boolean().default(true),
});
export type ManualListingInput = z.input<typeof manualListingSchema>;

/**
 * Add a car by registration: creates the vehicle and listing, reads options from the
 * description, then decodes the factory build (now, or queued).
 */
export async function addListingByRegistration(db: DB, input: ManualListingInput) {
  const d = manualListingSchema.parse(input);
  const [dealer] = await db.select().from(t.dealers).where(eq(t.dealers.id, d.dealerId));
  if (!dealer) throw new Error("Dealer not found");
  if (!dealer.consentGivenAt) throw new Error(`${dealer.name} has no consent on record.`);
  const make = canonicalMake(d.make);
  const vehicleId = await upsertVehicle(db, { vrm: d.vrm, vin: d.vin, make, model: d.model });
  const { listingId } = await upsertListing(
    db,
    {
      dealerId: d.dealerId,
      source: "manual",
      sourceRef: `REG-${d.vrm}`,
      price: d.price,
      mileage: d.mileage ?? null,
      vrm: d.vrm,
      vin: d.vin,
      url: d.url,
      title: d.title || `${make} ${d.model}`,
      description: d.description || null,
    },
    vehicleId,
  );
  if (d.description) {
    const catalog = await loadCatalogRows(db);
    const found = extractOptionsFromText(d.description, catalog, { make });
    await setVehicleOptions(
      db,
      vehicleId,
      "listing_text",
      found.map((o) => ({ ...o, source: "listing_text" as const })),
    );
  }
  const decode = d.decodeNow
    ? await decodeAndApply(db, vehicleId)
    : (await queueDecode(db, vehicleId), { status: "queued" as const });
  if (decode.status !== "decoded") await queueAiGapFilling(db, listingId);
  // A decoded title is better than "BMW M3".
  if (!d.title && decode.status === "decoded") {
    const r = decode.result;
    const title = composeTitle({ year: r.modelYear, ...r });
    await db.update(t.listings).set({ title }).where(eq(t.listings.id, listingId));
  }
  return { listingId, vehicleId, decode };
}

// ---------------------------------------------------------------------------------------------
// Jobs, feeds, outbox
// ---------------------------------------------------------------------------------------------

export async function jobSummary(db: DB) {
  const byStatus = await db
    .select({ type: t.jobs.type, status: t.jobs.status, n })
    .from(t.jobs)
    .groupBy(t.jobs.type, t.jobs.status)
    .orderBy(t.jobs.type);
  const failed = await db
    .select()
    .from(t.jobs)
    .where(eq(t.jobs.status, "failed"))
    .orderBy(desc(t.jobs.updatedAt))
    .limit(50);
  const retrying = await db
    .select()
    .from(t.jobs)
    .where(and(eq(t.jobs.status, "pending"), sql`${t.jobs.lastError} is not null`))
    .orderBy(desc(t.jobs.updatedAt))
    .limit(50);
  return { byStatus, failed, retrying };
}

export async function retryJob(db: DB, jobId: number) {
  await db
    .update(t.jobs)
    .set({ status: "pending", attempts: 0, runAfter: new Date(), updatedAt: new Date() })
    .where(and(eq(t.jobs.id, jobId), eq(t.jobs.status, "failed")));
}

export async function recentFeedRuns(db: DB, limit = 30) {
  return db
    .select({ run: t.feedRuns, dealerName: t.dealers.name })
    .from(t.feedRuns)
    .innerJoin(t.dealers, eq(t.dealers.id, t.feedRuns.dealerId))
    .orderBy(desc(t.feedRuns.id))
    .limit(limit);
}

export async function recentOutbox(db: DB, limit = 50) {
  return db.select().from(t.emailOutbox).orderBy(desc(t.emailOutbox.id)).limit(limit);
}

export async function recentApiUsage(db: DB, limit = 50) {
  return db.select().from(t.apiUsage).orderBy(desc(t.apiUsage.id)).limit(limit);
}

export async function recentListings(db: DB, limit = 60) {
  return db
    .select({
      listing: t.listings,
      dealerName: t.dealers.name,
      decodedAt: t.vehicles.decodedAt,
      decodeProvider: t.vehicles.decodeProvider,
    })
    .from(t.listings)
    .innerJoin(t.dealers, eq(t.dealers.id, t.listings.dealerId))
    .leftJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .orderBy(desc(t.listings.firstSeenAt), desc(t.listings.id))
    .limit(limit);
}
