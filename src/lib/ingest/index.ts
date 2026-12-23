/**
 * Dealer stock-feed importer.
 *
 * Only dealers who have given consent (a written agreement, recorded on the dealer with
 * `consent_given_at`) are ever imported. We read the feed the dealer gives us — an uploaded file
 * or a URL they host for us. This is not a scraper: it never visits public listing sites.
 *
 * For each car in the feed:
 *   - create/update the vehicle (by VIN, else registration) and the listing (by stock ID);
 *   - read options mentioned in the description/options text (source "listing_text");
 *   - queue a factory-build decode if the car hasn't been decoded (brand filter + caps apply);
 *   - new listings and price changes queue alert matching.
 * Cars missing from 2 runs in a row are marked "removed"; cars flagged sold in the feed are
 * marked "sold". A run with zero valid cars changes nothing (it's probably a broken feed).
 */
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { queueAiGapFilling } from "@/lib/ai/extract";
import { needsDecode, queueDecode } from "@/lib/decode";
import { extractOptionsFromText } from "@/lib/extract/text-options";
import {
  composeTitle,
  normaliseVin,
  normaliseVrm,
  rematchVehicle,
  setListingStatus,
  setVehicleOptions,
  upsertListing,
  upsertVehicle,
} from "@/lib/listings";
import { loadCatalogRows } from "@/lib/search";
import {
  feedMappingSchema,
  mapRecord,
  parseIntLoose,
  parseMileage,
  parseMoney,
  parseStatus,
  parseUkDate,
  splitList,
  type FeedMapping,
  type MappedCar,
} from "./mapping";
import { parseFeed, type FeedType } from "./parse";

export { parseFeed, sniffFeedType, type FeedType } from "./parse";
export { feedMappingSchema, FEED_FIELDS, type FeedMapping } from "./mapping";

/** Missing from this many consecutive runs → marked removed. */
export const MISSED_RUNS_TO_REMOVE = 2;
/** How often the worker re-fetches a dealer's feed URL. */
export const FEED_INTERVAL_HOURS = 6;

export type ImportStats = {
  rows: number;
  valid: number;
  invalid: number;
  created: number;
  updated: number;
  sold: number;
  missing: number;
  removed: number;
  decodeQueued: number;
};

export class FeedImportError extends Error {}

export type ValidatedCar = {
  sourceRef: string;
  price: number;
  make: string;
  model: string;
  title: string;
  vin: string | null;
  vrm: string | null;
  mapped: MappedCar;
};

/** Check one mapped record has what we need. Returns the problem as text if not. */
export function validateCar(m: MappedCar): ValidatedCar | string {
  const price = parseMoney(m.price);
  const vin = m.vin ? normaliseVin(m.vin) : null;
  const vrm = m.vrm ? normaliseVrm(m.vrm) : null;
  const sourceRef = m.sourceRef?.trim() || vin || vrm;
  if (!sourceRef) return "no stock ID, VIN or registration";
  if (!price) return `${sourceRef}: no valid price`;
  if (!m.make || !m.model) return `${sourceRef}: make and model are required`;
  if (vin && vin.length !== 17) return `${sourceRef}: VIN must be 17 characters`;
  const year = parseIntLoose(m.year);
  const title =
    m.title?.trim() ||
    composeTitle({
      year,
      make: m.make,
      model: m.model,
      variant: m.variant,
      trim: m.trim,
      body: m.body,
    });
  return {
    sourceRef,
    price,
    make: m.make.trim(),
    model: m.model.trim(),
    title,
    vin,
    vrm,
    mapped: m,
  };
}

/** Canonical make spelling, so "bmw" and "AUDI" match the catalogue. */
export function canonicalMake(make: string) {
  const m = make.trim();
  if (/^b\.?m\.?w\.?$/i.test(m)) return "BMW";
  if (/^audi$/i.test(m)) return "Audi";
  if (/^(mercedes([ -]benz)?|merc)$/i.test(m)) return "Mercedes-Benz";
  return m.replace(/\b\w/g, (c) => c.toUpperCase());
}

async function hasPendingDecode(db: DB, vehicleId: number) {
  const rows = await db.execute(sql`
    select 1 from jobs where type = 'decode_vehicle' and status in ('pending', 'running')
      and (payload->>'vehicleId')::int = ${vehicleId} limit 1`);
  return rows.length > 0;
}

/** Import one feed's contents for one dealer. */
export async function importFeed(
  db: DB,
  dealerId: number,
  content: string,
  opts: { type: FeedType; mapping?: FeedMapping; now?: Date },
): Promise<{ runId: number; stats: ImportStats; errors: string[] }> {
  const now = opts.now ?? new Date();
  const [dealer] = await db.select().from(t.dealers).where(eq(t.dealers.id, dealerId));
  if (!dealer) throw new FeedImportError(`Dealer ${dealerId} not found`);
  if (!dealer.consentGivenAt)
    throw new FeedImportError(
      `${dealer.name} has no consent on record. Record the dealer's agreement before importing.`,
    );

  const [run] = await db
    .insert(t.feedRuns)
    .values({ dealerId, startedAt: now })
    .returning({ id: t.feedRuns.id });
  const stats: ImportStats = {
    rows: 0,
    valid: 0,
    invalid: 0,
    created: 0,
    updated: 0,
    sold: 0,
    missing: 0,
    removed: 0,
    decodeQueued: 0,
  };
  const errors: string[] = [];

  try {
    const mapping = feedMappingSchema.parse(opts.mapping ?? dealer.feedMapping ?? {});
    const records = parseFeed(opts.type, content, mapping.listPath);
    stats.rows = records.length;
    const catalog = (await loadCatalogRows(db)).map((c) => ({
      make: c.make,
      code: c.code,
      name: c.name,
      category: c.category,
      appliesTo: c.appliesTo,
    }));

    const seen = new Set<string>();
    const plates = new Map<string, string>();
    const note = (problem: string) => {
      if (errors.length < 50) errors.push(problem);
    };
    const importCar = async (car: ValidatedCar) => {
      const m = car.mapped;
      const make = canonicalMake(car.make);
      const year = parseIntLoose(m.year);

      // The vehicle already linked to this stock ID, for cars with no VIN or a changed plate.
      const [prev] = await db
        .select({ vehicleId: t.listings.vehicleId })
        .from(t.listings)
        .where(
          and(
            eq(t.listings.dealerId, dealerId),
            eq(t.listings.source, "dealer_feed"),
            eq(t.listings.sourceRef, car.sourceRef),
          ),
        );
      const vehicleId = await upsertVehicle(
        db,
        {
          vin: car.vin,
          vrm: car.vrm,
          make,
          model: car.model,
          variant: m.variant ?? null,
          trim: m.trim ?? null,
          body: m.body ?? null,
          fuel: m.fuel ?? null,
          transmission: m.transmission ?? null,
          modelYear: year && year > 1950 && year < 2100 ? year : null,
          firstRegistered: parseUkDate(m.firstRegistered),
          paintName: m.colour ?? null,
        },
        prev?.vehicleId,
        car.title,
      );

      const { listingId, isNew } = await upsertListing(
        db,
        {
          dealerId,
          source: "dealer_feed",
          sourceRef: car.sourceRef,
          price: car.price,
          mileage: parseMileage(m.mileage),
          vrm: car.vrm,
          vin: car.vin,
          url: m.url?.startsWith("http") ? m.url : null,
          title: car.title,
          description:
            [
              m.description,
              m.options
                ? `Options: ${splitList(m.options, mapping.listSeparator).join(", ")}.`
                : "",
            ]
              .filter(Boolean)
              .join("\n\n") || null,
          photoUrls: splitList(m.photos, mapping.listSeparator)
            .filter((u) => u.startsWith("https://"))
            .slice(0, 30),
        },
        vehicleId,
        now,
      );
      if (isNew) stats.created++;
      else stats.updated++;

      const status = parseStatus(m.status);
      if (status !== "live") {
        await setListingStatus(db, listingId, status, now);
        if (status === "sold") stats.sold++;
        return;
      }

      const [v] = await db.select().from(t.vehicles).where(eq(t.vehicles.id, vehicleId));
      // Options the dealer mentions. Kept even after decoding (the build sheet wins in matching).
      // The colour column counts too: "Black Sapphire" there is a paint option.
      const text = [m.title, m.colour, m.description, m.options].filter(Boolean).join("\n");
      const found = extractOptionsFromText(text, catalog, {
        make,
        generation: v.generation,
        modelYear: v.modelYear,
      });
      const before = await db
        .select({ code: t.vehicleOptions.optionCode })
        .from(t.vehicleOptions)
        .where(
          and(
            eq(t.vehicleOptions.vehicleId, vehicleId),
            eq(t.vehicleOptions.source, "listing_text"),
          ),
        );
      await setVehicleOptions(
        db,
        vehicleId,
        "listing_text",
        found.map((o) => ({ ...o, source: "listing_text" as const })),
      );
      const changed =
        before
          .map((b) => b.code)
          .sort()
          .join() !==
        found
          .map((f) => f.code)
          .sort()
          .join();
      if (changed && !isNew) await rematchVehicle(db, vehicleId);
      // With AI on: a closer read of the description, and photos when there's nothing to decode.
      if (!v.decodedAt && (isNew || changed)) await queueAiGapFilling(db, listingId);

      if (needsDecode(v) && !(await hasPendingDecode(db, vehicleId))) {
        await queueDecode(db, vehicleId);
        stats.decodeQueued++;
      }
    };

    for (const rec of records) {
      const car = validateCar(mapRecord(rec, mapping));
      if (typeof car === "string") {
        stats.invalid++;
        note(car);
        continue;
      }
      if (seen.has(car.sourceRef)) {
        stats.invalid++;
        note(`${car.sourceRef}: appears twice in the feed (second copy ignored)`);
        continue;
      }
      seen.add(car.sourceRef);
      if (car.vrm) {
        const other = plates.get(car.vrm);
        if (other) note(`${car.sourceRef}: has the same registration as ${other} in this feed`);
        plates.set(car.vrm, car.sourceRef);
      }
      // One bad car must never stop the rest of the feed.
      try {
        await importCar(car);
        stats.valid++;
      } catch (err) {
        console.error(`Feed import: ${car.sourceRef} failed`, err);
        stats.invalid++;
        note(`${car.sourceRef}: couldn't be saved (the rest of the feed carried on)`);
      }
    }

    if (stats.valid === 0) {
      throw new FeedImportError(
        records.length === 0
          ? "The feed contained no cars. Nothing was changed."
          : "No valid cars in the feed (check the field mapping). Nothing was changed.",
      );
    }

    // Cars no longer in the feed: count the miss, and remove after MISSED_RUNS_TO_REMOVE.
    const missing = await db
      .select({ id: t.listings.id, missedRuns: t.listings.missedRuns })
      .from(t.listings)
      .where(
        and(
          eq(t.listings.dealerId, dealerId),
          eq(t.listings.source, "dealer_feed"),
          eq(t.listings.status, "live"),
          notInArray(t.listings.sourceRef, [...seen]),
        ),
      );
    for (const l of missing) {
      const missedRuns = l.missedRuns + 1;
      if (missedRuns >= MISSED_RUNS_TO_REMOVE) {
        await db
          .update(t.listings)
          .set({ missedRuns, status: "removed", statusChangedAt: now })
          .where(eq(t.listings.id, l.id));
        stats.removed++;
      } else {
        await db.update(t.listings).set({ missedRuns }).where(eq(t.listings.id, l.id));
        stats.missing++;
      }
    }

    await db
      .update(t.feedRuns)
      .set({
        finishedAt: new Date(),
        stats,
        error: errors.length ? errors.slice(0, 20).join("\n") : null,
      })
      .where(eq(t.feedRuns.id, run.id));
    return { runId: run.id, stats, errors };
  } catch (err) {
    await db
      .update(t.feedRuns)
      .set({
        finishedAt: new Date(),
        stats,
        error: String(err instanceof Error ? err.message : err),
      })
      .where(eq(t.feedRuns.id, run.id));
    throw err;
  }
}

/** Download a dealer's own feed from the URL they gave us (with their agreement). */
export async function fetchDealerFeed(url: string, fetchImpl: typeof fetch = fetch) {
  if (!/^https:\/\//.test(url)) throw new FeedImportError("Feed URLs must use https://");
  const res = await fetchImpl(url, {
    headers: { "user-agent": "SpecMyMotor feed importer (dealer-authorised)" },
    signal: AbortSignal.timeout(30_000),
    redirect: "follow",
  });
  if (!res.ok) throw new FeedImportError(`Feed URL returned HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > 20_000_000) throw new FeedImportError("Feed is larger than 20 MB");
  return text;
}

/** Worker step: re-import consented dealers whose feed URL is due. Never throws. */
export async function runDueFeeds(db: DB, now = new Date(), fetchImpl: typeof fetch = fetch) {
  const dealers = await db
    .select()
    .from(t.dealers)
    .where(
      and(
        sql`${t.dealers.consentGivenAt} is not null`,
        sql`${t.dealers.feedUrl} is not null`,
        inArray(t.dealers.feedType, ["csv", "xml", "json"]),
      ),
    );
  let ran = 0;
  for (const d of dealers) {
    const [last] = await db.execute(sql`
      select max(started_at) as at from feed_runs where dealer_id = ${d.id}`);
    const lastAt = (last as { at: string | Date | null })?.at;
    if (lastAt && now.getTime() - new Date(lastAt).getTime() < FEED_INTERVAL_HOURS * 3600_000)
      continue;
    ran++;
    let content: string;
    try {
      content = await fetchDealerFeed(d.feedUrl!, fetchImpl);
    } catch (err) {
      await db
        .insert(t.feedRuns)
        .values({ dealerId: d.id, startedAt: now, finishedAt: now, error: String(err) });
      continue;
    }
    // importFeed records its own failures in feed_runs.
    await importFeed(db, d.id, content, { type: d.feedType as FeedType, now }).catch(() => {});
  }
  return ran;
}
