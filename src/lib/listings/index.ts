/**
 * Creating and updating listings and their vehicles. Every path that adds or changes a car
 * (seed, admin form, dealer feed, decoding) goes through here, so alert matching is always
 * triggered via the job queue.
 */
import { and, eq, ne, sql, type SQL } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { enqueue } from "@/lib/jobs";
import { couldBeSameCar, identify } from "@/lib/models";

export type VehicleInput = Partial<Omit<typeof t.vehicles.$inferInsert, "id" | "createdAt">> & {
  make: string;
  model: string;
};
export type OptionInput = {
  code: string;
  source: "build_sheet" | "trim_standard" | "listing_text" | "photo_ai";
  confidence: number;
  evidence?: string | null;
};
export type ListingInput = {
  dealerId: number;
  source: "seed" | "dealer_feed" | "manual";
  sourceRef: string;
  price: number;
  mileage?: number | null;
  vrm?: string | null;
  vin?: string | null;
  url?: string | null;
  title: string;
  description?: string | null;
  photoUrls?: string[];
};

/**
 * A tidy advert title from vehicle details without repeated words:
 * ("M3", "M3 Competition xDrive", trim "Competition") → "2023 BMW M3 Competition xDrive".
 */
export function composeTitle(v: {
  year?: number | null;
  make: string;
  model: string;
  variant?: string | null;
  trim?: string | null;
  body?: string | null;
}) {
  const words: string[] = [];
  // Already said? (whole-word match, so "S line" isn't hidden by "S4")
  const has = (s: string) => ` ${words.join(" ").toLowerCase()} `.includes(` ${s.toLowerCase()} `);
  const add = (s?: string | null) => {
    if (s && !has(s)) words.push(s);
  };
  if (v.year) words.push(String(v.year));
  add(v.make);
  if (!v.variant?.toLowerCase().startsWith(v.model.toLowerCase())) add(v.model);
  add(v.variant);
  add(v.trim);
  if (v.body && v.body !== "Saloon") add(v.body);
  return words.join(" ");
}

export const normaliseVrm = (vrm: string) => vrm.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const normaliseVin = (vin: string) => vin.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Find the vehicle for a car, or create it.
 *
 * - VIN first: it never changes.
 * - Then registration, but only if the details agree. Plates move between cars (private plates
 *   especially), so "same plate, different car" gets its own vehicle and takes over the plate.
 * - Then `knownId`, the vehicle already linked to this listing.
 *
 * Once a car is decoded its build-sheet facts stay put: a seller's advert only fills gaps.
 * `extraText` (e.g. the advert title) helps work out the generation ("G80 M3").
 */
export async function upsertVehicle(
  db: DB,
  v: VehicleInput,
  knownId?: number | null,
  extraText?: string,
) {
  const vin = v.vin ? normaliseVin(v.vin) : null;
  const vrm = v.vrm ? normaliseVrm(v.vrm) : null;
  const values = { ...identify(v, extraText), vin, vrm };
  const find = async (where: SQL) => (await db.select().from(t.vehicles).where(where))[0];
  const agrees = (e: typeof t.vehicles.$inferSelect) =>
    !(vin && e.vin && vin !== e.vin) && couldBeSameCar(e, values);

  let existing = vin ? await find(eq(t.vehicles.vin, vin)) : undefined;
  if (!existing && vrm) {
    const byPlate = await find(eq(t.vehicles.vrm, vrm));
    if (byPlate && agrees(byPlate)) existing = byPlate;
  }
  if (!existing && knownId) {
    const linked = await find(eq(t.vehicles.id, knownId));
    if (linked && agrees(linked)) existing = linked;
  }

  // The plate now belongs to this car: release it from any other.
  if (vrm)
    await db
      .update(t.vehicles)
      .set({ vrm: null })
      .where(and(eq(t.vehicles.vrm, vrm), existing ? ne(t.vehicles.id, existing.id) : undefined));

  if (existing) {
    const current = existing as Record<string, unknown>;
    const patch = Object.fromEntries(
      Object.entries(values).filter(
        ([k, val]) =>
          val !== null &&
          val !== undefined &&
          (k === "vrm" || !existing.decodedAt || current[k] === null),
      ),
    );
    if (Object.keys(patch).length)
      await db.update(t.vehicles).set(patch).where(eq(t.vehicles.id, existing.id));
    return existing.id;
  }
  const [row] = await db.insert(t.vehicles).values(values).returning({ id: t.vehicles.id });
  return row.id;
}

/** Replace a vehicle's options from one source (e.g. re-decoded build sheet, re-read listing text). */
export async function setVehicleOptions(
  db: DB,
  vehicleId: number,
  source: OptionInput["source"],
  options: OptionInput[],
) {
  await db
    .delete(t.vehicleOptions)
    .where(and(eq(t.vehicleOptions.vehicleId, vehicleId), eq(t.vehicleOptions.source, source)));
  const rows = options
    .filter((o) => o.source === source)
    .map((o) => ({
      vehicleId,
      optionCode: o.code,
      source: o.source,
      confidence: Math.max(0, Math.min(1, o.confidence)),
      evidence: o.evidence ?? null,
    }));
  if (rows.length) await db.insert(t.vehicleOptions).values(rows).onConflictDoNothing();
}

/**
 * Insert or update a listing (keyed by dealer + source + source ref). Returns the listing id
 * and whether it is new. Queues alert matching when the listing is new or its price changed.
 */
export async function upsertListing(
  db: DB,
  l: ListingInput,
  vehicleId: number | null,
  now = new Date(),
) {
  const [existing] = await db
    .select({ id: t.listings.id, price: t.listings.price, status: t.listings.status })
    .from(t.listings)
    .where(
      and(
        eq(t.listings.dealerId, l.dealerId),
        eq(t.listings.source, l.source),
        eq(t.listings.sourceRef, l.sourceRef),
      ),
    );
  const values = {
    ...l,
    vrm: l.vrm ? normaliseVrm(l.vrm) : null,
    vin: l.vin ? normaliseVin(l.vin) : null,
    vehicleId,
    photoUrls: l.photoUrls ?? [],
  };
  if (existing) {
    await db
      .update(t.listings)
      .set({
        ...values,
        status: "live",
        missedRuns: 0,
        lastSeenAt: now,
        statusChangedAt: existing.status === "live" ? undefined : now,
      })
      .where(eq(t.listings.id, existing.id));
    const changed = existing.price !== l.price || existing.status !== "live";
    if (changed) await enqueue(db, "match_listing", { listingId: existing.id });
    return { listingId: existing.id, isNew: false };
  }
  const [row] = await db
    .insert(t.listings)
    .values({ ...values, status: "live", firstSeenAt: now, lastSeenAt: now })
    .returning({ id: t.listings.id });
  await enqueue(db, "match_listing", { listingId: row.id });
  return { listingId: row.id, isNew: true };
}

export async function setListingStatus(
  db: DB,
  listingId: number,
  status: "live" | "sold" | "removed",
  now = new Date(),
) {
  await db
    .update(t.listings)
    .set({ status, statusChangedAt: now })
    .where(eq(t.listings.id, listingId));
}

/** Queue re-matching for every live listing of a vehicle (after decoding or text extraction). */
export async function rematchVehicle(db: DB, vehicleId: number) {
  const rows = await db
    .select({ id: t.listings.id })
    .from(t.listings)
    .where(and(eq(t.listings.vehicleId, vehicleId), eq(t.listings.status, "live")));
  for (const r of rows) await enqueue(db, "match_listing", { listingId: r.id });
}

export const countLive = (db: DB) =>
  db
    .select({ n: sql<number>`count(*)::int` })
    .from(t.listings)
    .where(eq(t.listings.status, "live"))
    .then((r) => r[0].n);
