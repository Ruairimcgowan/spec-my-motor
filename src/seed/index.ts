/**
 * Writes the demo data into the database. Safe to re-run: it clears catalogue, dealers,
 * vehicles and listings first (users and their saved searches are kept).
 */
import { sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { catalogSeed, trimStandardSeed } from "./catalog";
import { dealerSeed } from "./dealers";
import { generateListings } from "./listings";

export async function seedDatabase(db: DB, now = new Date()) {
  await db.execute(
    sql`TRUNCATE option_catalog, trim_standard_options, vehicle_options, alert_matches, listings, vehicles, feed_runs, dealers RESTART IDENTITY CASCADE`,
  );

  await db.insert(t.optionCatalog).values(
    catalogSeed.map((c) => ({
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
      verified: c.verified,
      sourceNote: c.source,
    })),
  );

  await db
    .insert(t.trimStandardOptions)
    .values(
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
