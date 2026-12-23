/**
 * The shortlist: cars a user found on other sites and pasted in. Each one is read into the same
 * shape as any other car and scored by the same deterministic matcher against their saved
 * searches. Private to the user: these never appear in search, and we never visit the advert.
 */
import { and, desc, eq, inArray, or, type SQL } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { decode, type DecodeOutcome } from "@/lib/decode";
import { extractOptionsFromText } from "@/lib/extract/text-options";
import { normaliseVin, normaliseVrm } from "@/lib/listings";
import { evaluate, expandOptions, type CatalogIndex, type MatchResult } from "@/lib/matching";
import { identify } from "@/lib/models";
import { loadCatalog, loadCatalogRows } from "@/lib/search";
import type { SearchSpec } from "@/lib/spec";
import { codesFromBuildSheet, parseAdvert, removeContactDetails } from "./parse";

export type FoundCar = typeof t.foundCars.$inferSelect;
export type FoundStatus = FoundCar["status"];
export const FOUND_STATUSES: Record<FoundStatus, string> = {
  considering: "Considering",
  viewed: "Viewed",
  rejected: "Ruled out",
  gone: "Sold or gone",
};
export const MAX_FOUND_CARS = 200;

/** A problem to show the user, not a bug. */
export class FoundCarError extends Error {}

const own = (userId: string, id: number) =>
  and(eq(t.foundCars.id, id), eq(t.foundCars.userId, userId));

async function textOptions(
  db: DB,
  car: { make: string; generation: string | null; modelYear: number | null },
  text: string,
): Promise<t.FoundOption[]> {
  const found = extractOptionsFromText(text, await loadCatalogRows(db), car);
  return found.map((o) => ({ ...o, source: "listing_text" as const }));
}

const cleanUrl = (raw?: string | null) => {
  const s = raw?.trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    u.hash = "";
    return u.toString();
  } catch {
    throw new FoundCarError("That link isn't a full web address (it should start with https://).");
  }
};

/**
 * Add a pasted advert. Pasting the same car again (same link, registration or VIN) refreshes it
 * and records the price, so pasting is also how you track a price.
 */
export async function addFoundCar(
  db: DB,
  userId: string,
  input: { text: string; url?: string | null; price?: number | null },
  now = new Date(),
): Promise<{ id: number; isNew: boolean }> {
  const text = removeContactDetails(input.text.trim().slice(0, 20_000));
  const url = cleanUrl(input.url);
  if (!text) throw new FoundCarError("Paste the advert's text first.");
  const p = parseAdvert(text);
  if (!p.make || !p.model)
    throw new FoundCarError(
      "I couldn't tell which car this is. Add a first line with the make and model, e.g. “BMW M3 Competition 2022”.",
    );
  const price = input.price ?? p.price;
  if (!price) throw new FoundCarError("I couldn't find a price. Fill in the price box.");

  const facts = {
    title: p.title,
    make: p.make,
    model: p.model,
    generation: p.generation,
    variant: p.variant,
    body: p.body,
    fuel: p.fuel,
    transmission: p.transmission,
    modelYear: p.modelYear,
    vrm: p.vrm,
    vin: p.vin,
    mileage: p.mileage,
  };
  const options = await textOptions(db, facts, text);

  const same: SQL[] = [];
  if (url) same.push(eq(t.foundCars.url, url));
  if (p.vrm) same.push(eq(t.foundCars.vrm, p.vrm));
  if (p.vin) same.push(eq(t.foundCars.vin, p.vin));
  const [existing] = same.length
    ? await db
        .select()
        .from(t.foundCars)
        .where(and(eq(t.foundCars.userId, userId), or(...same)))
        .limit(1)
    : [];

  return db.transaction(async (tx) => {
    if (existing) {
      // Fill gaps and refresh the seller's claims; keep the user's corrections and build sheet.
      const gaps = Object.fromEntries(
        Object.entries(facts).filter(
          ([k, v]) => v !== null && (existing as Record<string, unknown>)[k] === null,
        ),
      );
      await tx
        .update(t.foundCars)
        .set({
          ...gaps,
          mileage: p.mileage ?? existing.mileage,
          url: url ?? existing.url,
          price,
          advertText: text,
          options: [...existing.options.filter((o) => o.source === "build_sheet"), ...options],
          updatedAt: now,
        })
        .where(eq(t.foundCars.id, existing.id));
      if (existing.price !== price)
        await tx.insert(t.foundCarPrices).values({ foundCarId: existing.id, price, seenAt: now });
      return { id: existing.id, isNew: false };
    }
    const mine = await tx.$count(t.foundCars, eq(t.foundCars.userId, userId));
    if (mine >= MAX_FOUND_CARS)
      throw new FoundCarError(
        `Your shortlist is full (${MAX_FOUND_CARS} cars). Delete some first.`,
      );
    const [row] = await tx
      .insert(t.foundCars)
      .values({ ...facts, userId, url, price, advertText: text, options, updatedAt: now })
      .returning({ id: t.foundCars.id });
    await tx.insert(t.foundCarPrices).values({ foundCarId: row.id, price, seenAt: now });
    return { id: row.id, isNew: true };
  });
}

export async function getFoundCar(db: DB, userId: string, id: number) {
  const [car] = await db.select().from(t.foundCars).where(own(userId, id));
  if (!car) return null;
  const prices = await db
    .select()
    .from(t.foundCarPrices)
    .where(eq(t.foundCarPrices.foundCarId, id))
    .orderBy(t.foundCarPrices.seenAt, t.foundCarPrices.id);
  return { car, prices };
}

export async function listFoundCars(db: DB, userId: string) {
  const cars = await db
    .select()
    .from(t.foundCars)
    .where(eq(t.foundCars.userId, userId))
    .orderBy(desc(t.foundCars.updatedAt), desc(t.foundCars.id));
  const prices = cars.length
    ? await db
        .select()
        .from(t.foundCarPrices)
        .where(
          inArray(
            t.foundCarPrices.foundCarId,
            cars.map((c) => c.id),
          ),
        )
        .orderBy(t.foundCarPrices.seenAt, t.foundCarPrices.id)
    : [];
  return cars.map((car) => {
    const mine = prices.filter((p) => p.foundCarId === car.id);
    return { car, prices: mine, priceChange: car.price - (mine[0]?.price ?? car.price) };
  });
}

export type FoundCarPatch = Partial<
  Pick<
    FoundCar,
    | "make"
    | "model"
    | "variant"
    | "body"
    | "fuel"
    | "transmission"
    | "modelYear"
    | "mileage"
    | "vrm"
    | "vin"
    | "status"
    | "notes"
    | "price"
  >
>;

/** Correct what we read, change the price, or update status and notes. */
export async function updateFoundCar(
  db: DB,
  userId: string,
  id: number,
  patch: FoundCarPatch,
  now = new Date(),
) {
  const [car] = await db.select().from(t.foundCars).where(own(userId, id));
  if (!car) throw new FoundCarError("That car isn't on your shortlist.");
  const next = { ...car, ...patch };
  if (patch.vin) next.vin = normaliseVin(patch.vin);
  if (patch.vrm) next.vrm = normaliseVrm(patch.vrm);
  if (next.vin && next.vin.length !== 17) throw new FoundCarError("A VIN has 17 characters.");
  const factsChanged = (["make", "model", "variant", "body", "modelYear"] as const).some(
    (k) => k in patch && patch[k] !== car[k],
  );
  let { generation, options } = car;
  if (factsChanged) {
    const tidy = identify({ ...next, generation: null as string | null }, car.advertText);
    next.model = tidy.model;
    next.body = tidy.body ?? null;
    next.variant = tidy.variant ?? null;
    generation = tidy.generation ?? null;
    // Codes belong to a make, so a different make means reading the text again from scratch.
    const kept = next.make === car.make ? options.filter((o) => o.source === "build_sheet") : [];
    options = [
      ...kept,
      ...(await textOptions(db, { ...next, generation }, `${car.title}\n${car.advertText}`)),
    ];
  }
  await db.transaction(async (tx) => {
    await tx
      .update(t.foundCars)
      .set({ ...next, generation, options, updatedAt: now })
      .where(own(userId, id));
    if (next.price !== car.price)
      await tx.insert(t.foundCarPrices).values({ foundCarId: id, price: next.price, seenAt: now });
  });
}

export async function deleteFoundCar(db: DB, userId: string, id: number) {
  await db.delete(t.foundCars).where(own(userId, id));
}

const withBuildSheet = (
  options: t.FoundOption[],
  codes: string[],
  evidence: string,
): t.FoundOption[] => [
  ...options.filter((o) => o.source !== "build_sheet"),
  ...[...new Set(codes)].map((code) => ({
    code,
    source: "build_sheet" as const,
    confidence: 1,
    evidence,
  })),
];

/** Use a build sheet the user has (dealer print-out, datacard, decoder page): free and exact. */
export async function addPastedBuildSheet(db: DB, userId: string, id: number, text: string) {
  const [car] = await db.select().from(t.foundCars).where(own(userId, id));
  if (!car) throw new FoundCarError("That car isn't on your shortlist.");
  const catalog = await loadCatalog(db);
  const { codes, unknown } = codesFromBuildSheet(
    text.slice(0, 20_000),
    (code) => catalog.get(car.make, code)?.code,
  );
  if (!codes.length)
    throw new FoundCarError(
      `No ${car.make} option codes I know were in that text. Nothing changed.`,
    );
  await db
    .update(t.foundCars)
    .set({
      options: withBuildSheet(car.options, codes, "Build sheet you pasted"),
      updatedAt: new Date(),
    })
    .where(own(userId, id));
  return { codes, unknown };
}

/** Look the build sheet up with the paid decoder (cached, capped, and checked it's this car). */
export async function decodeFoundCar(db: DB, userId: string, id: number): Promise<DecodeOutcome> {
  const [car] = await db.select().from(t.foundCars).where(own(userId, id));
  if (!car) throw new FoundCarError("That car isn't on your shortlist.");
  const outcome = await decode(db, {
    vin: car.vin,
    vrm: car.vrm,
    makeHint: car.make,
    modelHint: car.model,
    yearHint: car.modelYear,
  });
  if (outcome.status === "decoded") {
    const r = outcome.result;
    const codes = [r.paint, r.wheels, r.upholstery, ...r.options].flatMap((o) =>
      o ? [o.code] : [],
    );
    const tidy = identify(r);
    await db
      .update(t.foundCars)
      .set({
        model: tidy.model,
        generation: tidy.generation ?? car.generation,
        variant: tidy.variant ?? car.variant,
        body: tidy.body ?? car.body,
        fuel: r.fuel ?? car.fuel,
        transmission: r.transmission ?? car.transmission,
        modelYear: r.modelYear ?? car.modelYear,
        options: withBuildSheet(car.options, codes, `Decoded via ${outcome.provider}`),
        updatedAt: new Date(),
      })
      .where(own(userId, id));
  }
  return outcome;
}

export const hasBuildSheet = (car: Pick<FoundCar, "options">) =>
  car.options.some((o) => o.source === "build_sheet");

/** Score a shortlisted car against a spec. Distance is ignored: adverts don't give us one. */
export function evaluateFound(car: FoundCar, spec: SearchSpec, catalog: CatalogIndex): MatchResult {
  return evaluate(
    {
      listingId: car.id,
      make: car.make,
      model: car.model,
      generation: car.generation,
      body: car.body,
      fuel: car.fuel,
      transmission: car.transmission,
      drivetrain: null,
      modelYear: car.modelYear,
      price: car.price,
      mileage: car.mileage,
      lat: null,
      lng: null,
      status: "live",
      options: car.options,
    },
    // Adverts rarely say which wheels are driven, so an unknown isn't held against the car.
    { ...spec, location: undefined, radiusMiles: undefined, drivetrains: undefined },
    catalog,
  );
}

/** The car's options with their names, packs opened out, best evidence first. */
export function foundOptions(car: FoundCar, catalog: CatalogIndex) {
  return [...expandOptions(car.make, car.options, catalog).values()]
    .map((evidence) => {
      const c = catalog.get(car.make, evidence.code);
      return {
        code: evidence.code,
        name: c?.name ?? evidence.code,
        category: c?.category ?? "other",
        evidence,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Best first: fits the spec, then fewest missing, best score, cheapest. */
export function rankFound<T extends { car: FoundCar; result: MatchResult | null }>(rows: T[]): T[] {
  const active = (r: T) => (r.car.status === "rejected" || r.car.status === "gone" ? 1 : 0);
  const n = (r: T, f: (m: MatchResult) => number) => (r.result ? f(r.result) : 0);
  return [...rows].sort(
    (a, b) =>
      active(a) - active(b) ||
      n(a, (m) => m.failedFilters.length) - n(b, (m) => m.failedFilters.length) ||
      n(a, (m) => m.missing.length) - n(b, (m) => m.missing.length) ||
      n(b, (m) => m.score) - n(a, (m) => m.score) ||
      a.car.price - b.car.price,
  );
}
