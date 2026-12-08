/** Admin operations: dealers with consent, adding a car by registration, dashboard numbers. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import {
  addListingByRegistration,
  createDealer,
  dashboardStats,
  retryJob,
  setDealerConsent,
  setDealerFeed,
} from "@/lib/admin";
import { resetAndSeed } from "./helpers";

let db: DB;
beforeEach(async () => {
  db = await resetAndSeed();
});
afterAll(closeDb);

const base = {
  name: "Harbour View Motors",
  town: "Bangor",
  postcode: "bt20",
  phone: "028 9649 6010",
  email: "sales@harbourview.example",
  website: "",
  address: "",
  feedType: "manual" as const,
  feedUrl: "",
};

describe("dealers", () => {
  it("requires a note saying how the dealer consented", async () => {
    await expect(createDealer(db, { ...base, consent: true, consentNotes: "" })).rejects.toThrow(
      /how and when/,
    );
    const d = await createDealer(db, {
      ...base,
      consent: true,
      consentNotes: "Signed pilot agreement, 3 Dec 2026",
    });
    expect(d).toMatchObject({
      slug: "harbour-view-motors-bangor",
      postcode: "BT20",
      town: "Bangor",
    });
    expect(d.consentGivenAt).not.toBeNull();
    expect(d.lat).toBeCloseTo(54.65, 1);
  });

  it("rejects non-https feed URLs and bad emails", async () => {
    await expect(
      createDealer(db, { ...base, consent: false, feedUrl: "http://x.example/feed.csv" }),
    ).rejects.toThrow();
    await expect(createDealer(db, { ...base, consent: false, email: "nope" })).rejects.toThrow();
  });

  it("withdrawing consent takes the dealer's cars off the site", async () => {
    const [d] = await db
      .select()
      .from(t.dealers)
      .where(eq(t.dealers.slug, "kestrel-prestige-belfast"));
    await setDealerConsent(db, d.id, { given: false, notes: "Asked to leave the pilot" });
    const live = await db
      .select()
      .from(t.listings)
      .where(and(eq(t.listings.dealerId, d.id), eq(t.listings.status, "live")));
    expect(live).toHaveLength(0);
    const [after] = await db.select().from(t.dealers).where(eq(t.dealers.id, d.id));
    expect(after.consentGivenAt).toBeNull();
    expect(after.consentNotes).toMatch(/Consent withdrawn/);
  });

  it("validates the feed field mapping JSON", async () => {
    await expect(
      setDealerFeed(db, 1, { feedType: "csv", feedUrl: null, mappingJson: "{oops" }),
    ).rejects.toThrow(/valid JSON/);
    await expect(
      setDealerFeed(db, 1, {
        feedType: "csv",
        feedUrl: null,
        mappingJson: '{"fields":{"notAField":"x"}}',
      }),
    ).rejects.toThrow(/Field mapping/);
    await setDealerFeed(db, 1, {
      feedType: "csv",
      feedUrl: "https://dealer.example/stock.csv",
      mappingJson: '{"fields":{"price":"Cost"}}',
    });
    const [d] = await db.select().from(t.dealers).where(eq(t.dealers.id, 1));
    expect(d.feedMapping).toEqual({ fields: { price: "Cost" } });
  });
});

describe("add a car by registration", () => {
  it("creates the listing, reads the description and decodes the build", async () => {
    const r = await addListingByRegistration(db, {
      dealerId: 1,
      vrm: "xkz 4242",
      vin: "",
      make: "bmw",
      model: "M3",
      price: 64995,
      mileage: 12000,
      description: "Carbon buckets and Harman Kardon.",
      url: "",
      decodeNow: true,
    });
    expect(r.decode.status).toBe("decoded");
    const [l] = await db.select().from(t.listings).where(eq(t.listings.id, r.listingId));
    expect(l).toMatchObject({ vrm: "XKZ4242", source: "manual", sourceRef: "REG-XKZ4242" });
    expect(l.title).toMatch(/BMW M3/);
    const opts = await db
      .select()
      .from(t.vehicleOptions)
      .where(eq(t.vehicleOptions.vehicleId, r.vehicleId));
    expect(opts.some((o) => o.source === "build_sheet")).toBe(true);
    expect(opts.filter((o) => o.source === "listing_text").map((o) => o.optionCode)).toEqual(
      expect.arrayContaining(["48C", "688"]),
    );
  });

  it("refuses a dealer without consent", async () => {
    const d = await createDealer(db, { ...base, consent: false });
    await expect(
      addListingByRegistration(db, {
        dealerId: d.id,
        vrm: "AKZ1",
        vin: "",
        make: "BMW",
        model: "M3",
        price: 50000,
        url: "",
      }),
    ).rejects.toThrow(/no consent/);
  });
});

describe("dashboard and jobs", () => {
  it("counts things", async () => {
    const s = await dashboardStats(db);
    expect(s.listings.live).toBeGreaterThan(40);
    expect(s.dealers.consented).toBe(s.dealers.total);
    expect(s.decode).toMatchObject({ provider: "mock", todayPence: 0 });
  });

  it("retries a failed job", async () => {
    const [j] = await db
      .insert(t.jobs)
      .values({ type: "match_listing", payload: { listingId: 1 }, status: "failed", attempts: 5 })
      .returning();
    await retryJob(db, j.id);
    const [after] = await db.select().from(t.jobs).where(eq(t.jobs.id, j.id));
    expect(after).toMatchObject({ status: "pending", attempts: 0 });
  });
});
