/**
 * Phase 2 "done when": adding a new listing that matches a saved search triggers an email.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import { matchNewSavedSearch, unsubscribeSig, verifyUnsubscribeSig } from "@/lib/alerts";
import { setListingStatus, setVehicleOptions, upsertListing, upsertVehicle } from "@/lib/listings";
import { createSavedSearch } from "@/lib/saved-searches";
import { parseSpec, type SearchSpecInput } from "@/lib/spec";
import { runWorkerTick } from "@/lib/worker";
import { resetAndSeed } from "./helpers";

let db: DB;
let userId: string;
let dealerId: number;

beforeEach(async () => {
  db = await resetAndSeed();
  const [u] = await db.insert(t.users).values({ email: "buyer@example.com" }).returning();
  userId = u.id;
  const [d] = await db
    .select()
    .from(t.dealers)
    .where(eq(t.dealers.slug, "kestrel-prestige-belfast"));
  dealerId = d.id;
});
afterAll(closeDb);

async function save(spec: SearchSpecInput, extra: { alertFrequency?: "instant" | "daily" } = {}) {
  const s = await createSavedSearch(db, {
    userId,
    name: "Green M3 with buckets",
    spec: parseSpec(spec),
    ...extra,
  });
  await matchNewSavedSearch(db, s.id);
  return s;
}

let refN = 0;
async function addCar(opts: { paint: string; codes: string[]; price?: number; title?: string }) {
  const vehicleId = await upsertVehicle(db, {
    vin: `WBATEST0000${String(++refN).padStart(6, "0")}`,
    make: "BMW",
    model: "M3",
    generation: "G80",
    body: "Saloon",
    trim: "Competition",
    variant: "M3 Competition xDrive",
    fuel: "Petrol",
    transmission: "Automatic",
    drivetrain: "AWD",
    modelYear: 2024,
    paintCode: opts.paint,
    paintName: opts.paint === "C4G" ? "Isle of Man Green metallic" : "Other",
    decodedAt: new Date(),
    decodeProvider: "test",
  });
  await setVehicleOptions(
    db,
    vehicleId,
    "build_sheet",
    [opts.paint, ...opts.codes].map((code) => ({ code, source: "build_sheet", confidence: 1 })),
  );
  return upsertListing(
    db,
    {
      dealerId,
      source: "manual",
      sourceRef: `TEST-${refN}`,
      price: opts.price ?? 66995,
      mileage: 5000,
      title: opts.title ?? "2024 BMW M3 Competition xDrive",
    },
    vehicleId,
  );
}

const outbox = () => db.select().from(t.emailOutbox).orderBy(desc(t.emailOutbox.id));

/**
 * A worker tick tomorrow at `hour`:00 UTC. Not a fixed date: jobs are queued at the real time
 * and only run once "now" passes it, and sent emails older than the retention period are purged.
 */
const tomorrowAt = (hour: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
};

describe("alerts", () => {
  const spec = {
    make: "BMW",
    models: ["M3"],
    paintCodes: ["C4G"],
    mustHave: ["48C", "610"],
    maxMissing: 1,
  };

  it("emails the user when a matching car is listed", async () => {
    await save(spec);
    await runWorkerTick(db);
    expect(await outbox()).toHaveLength(0); // nothing new yet: existing matches were marked seen

    await addCar({
      paint: "C4G",
      codes: ["48C", "610", "688"],
      title: "2024 BMW M3 Competition xDrive (new arrival)",
    });
    const r = await runWorkerTick(db);
    expect(r.instantEmails).toBe(1);

    const [email] = await outbox();
    expect(email.to).toBe("buyer@example.com");
    expect(email.subject).toContain("New match: 2024 BMW M3 Competition xDrive (new arrival)");
    expect(email.text).toContain("/cars/");
    expect(email.html).toContain("✓ M Carbon bucket seats");
    expect(email.html).toContain("Stop alerts for this search");
    expect(email.sentAt).not.toBeNull();
  });

  it("never emails about the same car twice", async () => {
    await save(spec);
    await addCar({ paint: "C4G", codes: ["48C", "610"] });
    await runWorkerTick(db);
    await runWorkerTick(db);
    expect(await outbox()).toHaveLength(1);
  });

  it("sends near-miss alerts, saying what's missing", async () => {
    await save(spec);
    await addCar({ paint: "C4G", codes: ["610"] }); // no bucket seats
    await runWorkerTick(db);
    const [email] = await outbox();
    expect(email.subject).toContain("Near miss");
    expect(email.text).toContain("missing: M Carbon bucket seats");
  });

  it("ignores cars that don't match", async () => {
    await save(spec);
    await addCar({ paint: "475", codes: ["610"] }); // wrong colour AND no buckets: 2 missing > maxMissing 1
    await runWorkerTick(db);
    expect(await outbox()).toHaveLength(0);
  });

  it("doesn't email about a car that sold before the alert went out", async () => {
    await save(spec, { alertFrequency: "daily" });
    const { listingId } = await addCar({ paint: "C4G", codes: ["48C", "610"] });
    await runWorkerTick(db, tomorrowAt(3)); // before digest hour: queued only
    await setListingStatus(db, listingId, "sold");
    await runWorkerTick(db, tomorrowAt(9));
    expect(await outbox()).toHaveLength(0);
  });

  it("daily searches get one digest instead of instant emails", async () => {
    await save(spec, { alertFrequency: "daily" });
    await addCar({ paint: "C4G", codes: ["48C", "610"] });
    await addCar({ paint: "C4G", codes: ["48C", "610", "688"] });
    await runWorkerTick(db, tomorrowAt(3));
    expect(await outbox()).toHaveLength(0);
    const r = await runWorkerTick(db, tomorrowAt(9));
    expect(r.digestEmails).toBe(1);
    const [email] = await outbox();
    expect(email.subject).toBe("2 new cars for “Green M3 with buckets”");
  });

  it("a price drop into budget re-triggers matching", async () => {
    await save({ ...spec, priceMax: 60000 });
    await addCar({ paint: "C4G", codes: ["48C", "610"], price: 64995 });
    await runWorkerTick(db);
    expect(await outbox()).toHaveLength(0);
    await addCar({ paint: "C4G", codes: ["48C", "610"], price: 59995 }); // new listing under budget
    await runWorkerTick(db);
    expect(await outbox()).toHaveLength(1);
  });

  it("paused searches get no alerts", async () => {
    const s = await save(spec);
    await db.update(t.savedSearches).set({ active: false }).where(eq(t.savedSearches.id, s.id));
    await addCar({ paint: "C4G", codes: ["48C", "610"] });
    await runWorkerTick(db);
    expect(await outbox()).toHaveLength(0);
  });

  it("unsubscribe links are signed", () => {
    expect(verifyUnsubscribeSig(12, unsubscribeSig(12))).toBe(true);
    expect(verifyUnsubscribeSig(13, unsubscribeSig(12))).toBe(false);
    expect(verifyUnsubscribeSig(12, "nope")).toBe(false);
  });
});
