/**
 * Phase 3 "done when": a dealer feed imports, sold/removed cars are detected, cars are decoded,
 * and saved searches are alerted.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import { matchNewSavedSearch } from "@/lib/alerts";
import { FeedImportError, importFeed, runDueFeeds } from "@/lib/ingest";
import { createSavedSearch } from "@/lib/saved-searches";
import { parseSpec } from "@/lib/spec";
import { runWorkerTick } from "@/lib/worker";
import { resetAndSeed } from "./helpers";

let db: DB;
let dealerId: number;
const csv = readFileSync("samples/feeds/demo-stock.csv", "utf8");

beforeEach(async () => {
  db = await resetAndSeed();
  const [d] = await db
    .select()
    .from(t.dealers)
    .where(eq(t.dealers.slug, "kestrel-prestige-belfast"));
  dealerId = d.id;
});
afterAll(closeDb);

const feedListings = () =>
  db
    .select()
    .from(t.listings)
    .where(and(eq(t.listings.dealerId, dealerId), eq(t.listings.source, "dealer_feed")));
const byRef = async (ref: string) => (await feedListings()).find((l) => l.sourceRef === ref)!;

describe("dealer feed import", () => {
  it("imports the sample CSV and reports problems", async () => {
    const { stats, errors } = await importFeed(db, dealerId, csv, { type: "csv" });
    expect(stats).toMatchObject({
      rows: 6,
      valid: 5,
      invalid: 1,
      created: 5,
      sold: 1,
      decodeQueued: 3, // the two BMWs and the Audi with VINs; the sold car and the Ford are skipped
    });
    expect(errors).toEqual(["KP-1046: no valid price"]);

    const m3 = await byRef("KP-1041");
    expect(m3).toMatchObject({ price: 68995, mileage: 9800, vrm: "NKZ4410", status: "live" });
    expect(m3.photoUrls).toHaveLength(2);
    expect((await byRef("KP-1044")).status).toBe("sold");

    // Options in the text are stored as "mentioned by seller".
    const opts = await db
      .select()
      .from(t.vehicleOptions)
      .where(eq(t.vehicleOptions.vehicleId, m3.vehicleId!));
    expect(opts.map((o) => o.optionCode).sort()).toEqual(["248", "48C", "610", "688", "C4G"]);
    expect(opts.every((o) => o.source === "listing_text" && o.confidence === 0.7)).toBe(true);

    const [run] = await db.select().from(t.feedRuns);
    expect(run.finishedAt).not.toBeNull();
    expect(run.stats).toMatchObject({ created: 5 });
  });

  it("decodes the imported cars in the background (Ford skipped by the brand filter)", async () => {
    await importFeed(db, dealerId, csv, { type: "csv" });
    await runWorkerTick(db, new Date(), { skipFeeds: true });
    const m3 = await byRef("KP-1041");
    const [v] = await db.select().from(t.vehicles).where(eq(t.vehicles.id, m3.vehicleId!));
    expect(v).toMatchObject({ model: "M3", decodeProvider: "mock" });
    expect(v.decodedAt).not.toBeNull();
    const usage = await db.select().from(t.apiUsage);
    expect(usage).toHaveLength(3);
  });

  it("keeps one vehicle per car when the feed has no VIN or registration", async () => {
    await importFeed(db, dealerId, csv, { type: "csv" });
    const first = (await byRef("KP-1045")).vehicleId;
    expect(first).not.toBeNull();
    await importFeed(db, dealerId, csv, { type: "csv" });
    expect((await byRef("KP-1045")).vehicleId).toBe(first);
  });

  it("refuses dealers without consent", async () => {
    const [d] = await db
      .insert(t.dealers)
      .values({ slug: "no-consent", name: "No Consent Motors" })
      .returning();
    await expect(importFeed(db, d.id, csv, { type: "csv" })).rejects.toThrow(FeedImportError);
    expect(await db.select().from(t.listings).where(eq(t.listings.dealerId, d.id))).toHaveLength(0);
  });

  it("marks cars missing from two runs in a row as removed", async () => {
    await importFeed(db, dealerId, csv, { type: "csv" });
    const onlyOne = csv.split("\n").slice(0, 2).join("\n");
    const r1 = await importFeed(db, dealerId, onlyOne, { type: "csv" });
    expect(r1.stats).toMatchObject({ valid: 1, updated: 1, missing: 3, removed: 0 });
    expect((await byRef("KP-1042")).status).toBe("live");

    const r2 = await importFeed(db, dealerId, onlyOne, { type: "csv" });
    expect(r2.stats).toMatchObject({ removed: 3 });
    expect((await byRef("KP-1042")).status).toBe("removed");
    expect((await byRef("KP-1041")).status).toBe("live");

    // It comes back if it reappears.
    await importFeed(db, dealerId, csv, { type: "csv" });
    expect(await byRef("KP-1042")).toMatchObject({ status: "live", missedRuns: 0 });
  });

  it("changes nothing when a feed has no valid cars", async () => {
    await importFeed(db, dealerId, csv, { type: "csv" });
    await expect(importFeed(db, dealerId, "StockID,Price\n", { type: "csv" })).rejects.toThrow(
      /no cars/,
    );
    await expect(importFeed(db, dealerId, "Foo,Bar\n1,2\n", { type: "csv" })).rejects.toThrow(
      /No valid cars/,
    );
    const live = (await feedListings()).filter((l) => l.status === "live");
    expect(live).toHaveLength(4);
    const runs = await db.select().from(t.feedRuns);
    expect(runs.filter((r) => r.error?.includes("Nothing was changed"))).toHaveLength(2);
  });

  it("imports XML and JSON feeds", async () => {
    const xml = readFileSync("samples/feeds/demo-stock.xml", "utf8");
    const json = readFileSync("samples/feeds/demo-stock.json", "utf8");
    expect((await importFeed(db, dealerId, xml, { type: "xml" })).stats.created).toBe(2);
    // A second dealer feed format for the same dealer would normally replace the first; here we
    // only check JSON parses and imports (the XML cars then count as missing once).
    const r = await importFeed(db, dealerId, json, { type: "json" });
    expect(r.stats).toMatchObject({ created: 1, missing: 2 });
    const a4 = await byRef("KP-2002");
    expect(a4).toMatchObject({ price: 24250, mileage: 33500 });
  });

  it("alerts a saved search when a matching car arrives in a feed", async () => {
    const [u] = await db.insert(t.users).values({ email: "buyer@example.com" }).returning();
    const s = await createSavedSearch(db, {
      userId: u.id,
      name: "Green M3 with buckets",
      spec: parseSpec({ make: "BMW", models: ["M3"], paintCodes: ["C4G"], mustHave: ["48C"] }),
    });
    await matchNewSavedSearch(db, s.id);
    await importFeed(db, dealerId, csv, { type: "csv" });
    await runWorkerTick(db, new Date(), { skipFeeds: true });
    const emails = await db.select().from(t.emailOutbox);
    expect(emails.map((e) => e.subject)).toEqual([
      expect.stringContaining("2023 BMW M3 Competition xDrive"),
    ]);
  });

  it("fetches due feed URLs from the worker, at most every few hours", async () => {
    await db
      .update(t.dealers)
      .set({ feedUrl: "https://feeds.example/kestrel.csv", feedType: "csv" })
      .where(eq(t.dealers.id, dealerId));
    let fetches = 0;
    const fakeFetch = (async () => {
      fetches++;
      return new Response(csv);
    }) as unknown as typeof fetch;
    const now = new Date();
    expect(await runDueFeeds(db, now, fakeFetch)).toBe(1);
    expect(await runDueFeeds(db, new Date(now.getTime() + 3600_000), fakeFetch)).toBe(0);
    expect(await runDueFeeds(db, new Date(now.getTime() + 7 * 3600_000), fakeFetch)).toBe(1);
    expect(fetches).toBe(2);
    expect((await feedListings()).length).toBe(5);
  });
});
