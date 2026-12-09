/**
 * Writes the demo data into the database. It clears catalogue, dealers, vehicles and listings
 * first (users and their saved searches are kept), so it refuses to run when real (non-demo)
 * dealers exist. To update just the option catalogue on a live site, use `seedCatalog`
 * (`npm run db:seed-catalog`), which never touches dealers or cars.
 */
import { eq, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { catalogSeed, trimStandardSeed } from "./catalog";
import { dealerSeed } from "./dealers";
import { OPTION_ALTERNATIVES } from "./alternatives";
import { OPTION_DESCRIPTIONS } from "./descriptions";
import { generateListings } from "./listings";

const catalogRow = (c: (typeof catalogSeed)[number]) => ({
  make: c.make,
  code: c.code,
  name: c.name,
  category: c.category,
  isPack: c.isPack ?? false,
  packContents: c.packContents ?? [],
  appliesTo: c.appliesTo ?? [],
  exclusiveGroup: c.exclusiveGroup ?? null,
  feature: c.feature ?? null,
  swatchHex: c.swatchHex ?? null,
  description: OPTION_DESCRIPTIONS[`${c.make}:${c.code}`] ?? null,
  alternativeGroup: OPTION_ALTERNATIVES[`${c.make}:${c.code}`]?.[0] ?? null,
  alternativeRank: OPTION_ALTERNATIVES[`${c.make}:${c.code}`]?.[1] ?? null,
  verified: c.verified,
  sourceNote: c.source,
});

/** How many dealers are real (not demo seed data). */
export async function realDealerCount(db: DB) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(t.dealers)
    .where(eq(t.dealers.isDemo, false));
  return row.n;
}

/**
 * Add new catalogue entries and update existing ones (matched by make + code), and replace the
 * trim-standard lists. Dealers, cars and their options are left alone. Entries removed from the
 * seed file are kept, because cars may still refer to them.
 */
export async function seedCatalog(db: DB) {
  return db.transaction(async (tx) => {
    for (const c of catalogSeed) {
      const row = catalogRow(c);
      await tx
        .insert(t.optionCatalog)
        .values(row)
        .onConflictDoUpdate({
          target: [t.optionCatalog.make, t.optionCatalog.code],
          set: {
            name: row.name,
            category: row.category,
            isPack: row.isPack,
            packContents: row.packContents,
            appliesTo: row.appliesTo,
            exclusiveGroup: row.exclusiveGroup,
            feature: row.feature,
            swatchHex: row.swatchHex,
            description: row.description,
            alternativeGroup: row.alternativeGroup,
            alternativeRank: row.alternativeRank,
            verified: row.verified,
            sourceNote: row.sourceNote,
          },
        });
    }
    await tx.delete(t.trimStandardOptions);
    await tx.insert(t.trimStandardOptions).values(
      trimStandardSeed.flatMap((ts) =>
        ts.codes.map((optionCode) => ({
          make: ts.make,
          generation: ts.generation,
          trim: ts.trim,
          optionCode,
        })),
      ),
    );
    return { catalog: catalogSeed.length };
  });
}

export async function seedDatabase(db: DB, now = new Date(), opts: { force?: boolean } = {}) {
  const real = await realDealerCount(db);
  if (real > 0 && !opts.force)
    throw new Error(
      `This database has ${real} real dealer(s). Seeding would delete them and their cars. ` +
        "To update only the option catalogue run `npm run db:seed-catalog`.",
    );
  await db.execute(
    sql`TRUNCATE option_catalog, trim_standard_options, vehicle_options, alert_matches, listings, vehicles, feed_runs, dealers RESTART IDENTITY CASCADE`,
  );

  await db.insert(t.optionCatalog).values(catalogSeed.map(catalogRow));

  await db.insert(t.trimStandardOptions).values(
    trimStandardSeed.flatMap((ts) =>
      ts.codes.map((optionCode) => ({
        make: ts.make,
        generation: ts.generation,
        trim: ts.trim,
        optionCode,
      })),
    ),
  );

  const dealers = await db
    .insert(t.dealers)
    .values(
      dealerSeed.map((d) => ({
        slug: d.slug,
        name: d.name,
        town: d.town,
        postcode: d.postcode,
        lat: d.lat,
        lng: d.lng,
        phone: d.phone,
        feedType: "manual" as const,
        isDemo: true,
        consentGivenAt: now,
        consentNotes: "Demo dealer (fictional) — seed data.",
      })),
    )
    .returning({ id: t.dealers.id, slug: t.dealers.slug });
  const dealerId = new Map(dealers.map((d) => [d.slug, d.id]));

  const listings = generateListings();
  for (const l of listings) {
    const [vehicle] = await db
      .insert(t.vehicles)
      .values({
        vin: l.vin,
        vrm: l.vrm,
        make: l.vehicle.make,
        model: l.vehicle.model,
        generation: l.vehicle.generation,
        body: l.vehicle.body,
        trim: l.vehicle.trim,
        variant: l.vehicle.variant,
        engine: l.vehicle.engine,
        fuel: l.vehicle.fuel,
        powerPs: l.vehicle.powerPs,
        transmission: l.vehicle.transmission,
        drivetrain: l.vehicle.drivetrain,
        modelYear: l.vehicle.modelYear,
        firstRegistered: l.vehicle.firstRegistered,
        paintCode: l.vehicle.paintCode,
        paintName: l.vehicle.paintName,
        interiorCode: l.vehicle.interiorCode,
        interiorName: l.vehicle.interiorName,
        wheelCode: l.vehicle.wheelCode,
        wheelName: l.vehicle.wheelName,
        decodedAt: l.vehicle.decoded ? now : null,
        decodeProvider: l.vehicle.decoded ? "seed" : null,
      })
      .returning({ id: t.vehicles.id });

    if (l.options.length) {
      await db.insert(t.vehicleOptions).values(
        l.options.map((o) => ({
          vehicleId: vehicle.id,
          optionCode: o.code,
          source: o.source,
          confidence: o.confidence,
          evidence: o.evidence ?? null,
        })),
      );
    }

    const seen = new Date(now.getTime() - l.daysAgo * 86_400_000);
    await db.insert(t.listings).values({
      dealerId: dealerId.get(l.dealerSlug)!,
      vehicleId: vehicle.id,
      source: "seed",
      sourceRef: l.ref,
      url: null,
      price: l.price,
      mileage: l.mileage,
      vrm: l.vrm,
      vin: l.vin,
      title: l.title,
      description: l.description,
      status: l.status,
      firstSeenAt: seen,
      lastSeenAt: l.status === "live" ? now : seen,
      statusChangedAt: l.status === "live" ? null : now,
    });
  }

  return { catalog: catalogSeed.length, dealers: dealers.length, listings: listings.length };
}
