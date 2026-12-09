/**
 * Adds the site owner's own car (a 2018 Mercedes C 220 d) as a test listing, with its factory
 * build sheet from the Mercedes datacard. Run by `npm run db:seed` after the demo data, so
 * reseeding keeps it; safe to run again (it updates the same dealer, car and listing).
 * The dealer is a demo one, so a reseed replaces it like the others and this puts it back.
 */
import { config } from "dotenv";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { isMain } from "./is-main";
config({ quiet: true });

const VIN = "WDD2050042R343710";

/** The car's datacard: every factory option code on it (not ones they include, like 220). */
const BUILD_SHEET = [
  "141A", "149U", "218", "235", "241", "249", "258", "413", "440", "486",
  "500", "513", "531", "551", "631", "736", "772", "782", "810", "871",
  "873", "877", "889", "P17", "P29", "P31", "P44", "P49", "U22", "U25",
]; // prettier-ignore

/** Adds or updates the owner's car; returns its listing id. */
export async function seedOwnerCar(db: DB, now = new Date()) {
  // A clearly labelled test dealer: demo, consent on record, no real address.
  const slug = "owner-test-listing";
  let [dealer] = await db.select().from(t.dealers).where(eq(t.dealers.slug, slug));
  if (!dealer)
    [dealer] = await db
      .insert(t.dealers)
      .values({
        slug,
        name: "Owner's car (test listing)",
        town: null,
        feedType: "manual",
        isDemo: true,
        consentGivenAt: now,
        consentNotes: "The site owner's own car, added for testing. Not for sale through a dealer.",
      })
      .returning();

  const values = {
    vin: VIN,
    vrm: "TEST205",
    make: "Mercedes-Benz",
    model: "C-Class",
    generation: "W205",
    body: "Saloon",
    trim: "AMG Line Premium Plus",
    variant: "C 220 d",
    engine: "2.1 diesel (OM 651)",
    fuel: "Diesel",
    powerPs: 170,
    transmission: "Automatic",
    drivetrain: "RWD",
    modelYear: 2018,
    firstRegistered: "2018-01-01",
    paintCode: "149U",
    paintName: "Polar White",
    interiorCode: "141A",
    interiorName: "ARTICO man-made leather, black/anthracite",
    wheelCode: "782",
    wheelName: '18" AMG multi-spoke alloy wheels',
    decodedAt: now,
    decodeProvider: "owner datacard",
  };
  const [existing] = await db.select().from(t.vehicles).where(eq(t.vehicles.vin, VIN));
  const [vehicle] = existing
    ? await db.update(t.vehicles).set(values).where(eq(t.vehicles.id, existing.id)).returning()
    : await db.insert(t.vehicles).values(values).returning();

  await db.delete(t.vehicleOptions).where(eq(t.vehicleOptions.vehicleId, vehicle.id));
  await db.insert(t.vehicleOptions).values(
    BUILD_SHEET.map((optionCode) => ({
      vehicleId: vehicle.id,
      optionCode,
      source: "build_sheet" as const,
      confidence: 1,
      evidence: "Mercedes-Benz datacard (owner-supplied)",
    })),
  );

  const listing = {
    dealerId: dealer.id,
    vehicleId: vehicle.id,
    source: "manual" as const,
    sourceRef: "REG-TEST205",
    url: null,
    price: 15000,
    mileage: 71000,
    vrm: "TEST205",
    vin: VIN,
    title: "2018 Mercedes-Benz C 220 d AMG Line Premium Plus",
    description:
      "The owner's own car, added as a test listing. Options are from its Mercedes-Benz datacard: panoramic sliding sunroof, Burmester surround sound, KEYLESS-GO, Active Parking Assist, reversing camera, memory driver's seat, heated front seats, COMAND Online navigation, ambient lighting, AMG Line interior and exterior, 18\" AMG alloys.",
    status: "live" as const,
    firstSeenAt: now,
    lastSeenAt: now,
  };
  const [old] = await db
    .select({ id: t.listings.id })
    .from(t.listings)
    .where(and(eq(t.listings.dealerId, dealer.id), eq(t.listings.sourceRef, listing.sourceRef)));
  const [row] = old
    ? await db.update(t.listings).set(listing).where(eq(t.listings.id, old.id)).returning()
    : await db.insert(t.listings).values(listing).returning();
  return row.id;
}

if (isMain(import.meta.url)) {
  (async () => {
    const { getDb, closeDb } = await import("@/db/client");
    const id = await seedOwnerCar(getDb());
    console.log(`Owner's car: listing ${id} (/cars/${id}).`);
    await closeDb();
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
