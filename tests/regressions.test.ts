/** One test for each problem found in the December 2026 review, so none of them comes back. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import { decode, needsDecode } from "@/lib/decode";
import type { DecodeProvider, DecodeResult } from "@/lib/decode";
import { importFeed } from "@/lib/ingest";
import { runJobs } from "@/lib/jobs";
import { handlers } from "@/lib/jobs/handlers";
import { parseQueryRules } from "@/lib/nl";
import { createSavedSearch } from "@/lib/saved-searches";
import { loadCatalogRows, runSearch } from "@/lib/search";
import { parseSpec, type SearchSpecInput } from "@/lib/spec";
import { runWorkerTick } from "@/lib/worker";
import { resetAndSeed } from "./helpers";

let db: DB;
let dealerId: number;
const env = { ...process.env };
beforeEach(async () => {
  db = await resetAndSeed();
  const [d] = await db
    .select()
    .from(t.dealers)
    .where(eq(t.dealers.slug, "kestrel-prestige-belfast"));
  dealerId = d.id;
});
afterEach(() => {
  process.env = { ...env };
});
afterAll(closeDb);

const HEADER =
  "stock_id,vin,reg,make,model,variant,year,price,mileage,colour,title,description,status\n";
const feed = (...rows: string[]) =>
  importFeed(db, dealerId, HEADER + rows.join("\n"), { type: "csv" });
const car = async (ref: string) =>
  (
    await db
      .select({ listing: t.listings, vehicle: t.vehicles })
      .from(t.listings)
      .innerJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
      .where(and(eq(t.listings.dealerId, dealerId), eq(t.listings.sourceRef, ref)))
  )[0];
const found = async (ref: string, spec: SearchSpecInput) => {
  const { listing } = await car(ref);
  const { matches } = await runSearch(db, parseSpec(spec));
  return matches.some((m) => m.card.listingId === listing.id);
};
const tick = () => runWorkerTick(db, new Date(Date.now() + 5000), { skipFeeds: true });

describe("build sheets", () => {
  const row = "R1,,AB12CDE,BMW,3 Series,320d M Sport,2020,20000,40000,Mineral Grey,320d,Lovely,";

  it("never makes one up for a real car", async () => {
    process.env.DECODE_MOCK_INVENT = "false";
    await feed(row);
    await tick();
    const { vehicle } = await car("R1");
    expect(vehicle).toMatchObject({ variant: "320d M Sport", modelYear: 2020, decodedAt: null });
    const options = await db
      .select()
      .from(t.vehicleOptions)
      .where(eq(t.vehicleOptions.vehicleId, vehicle.id));
    expect(options.filter((o) => o.source === "build_sheet")).toEqual([]);
  });

  it("keeps decoded facts when the feed runs again", async () => {
    await feed(row);
    await tick();
    const decoded = (await car("R1")).vehicle;
    expect(decoded.decodedAt).not.toBeNull();
    await feed(row);
    expect((await car("R1")).vehicle).toEqual(decoded);
  });

  it("looks mock-decoded cars up again once a real provider is on", () => {
    const v = { vin: null, vrm: "AB12CDE", decodedAt: new Date(), decodeProvider: "mock" };
    expect(needsDecode(v)).toBe(false);
    process.env.DECODE_PROVIDER = "oneauto";
    expect(needsDecode(v)).toBe(true);
    expect(needsDecode({ ...v, decodeProvider: "oneauto" })).toBe(false);
  });

  it("won't use a build that belongs to the plate's previous car, and re-checks later", async () => {
    let calls = 0;
    let onPlate: Pick<DecodeResult, "model" | "modelYear"> = { model: "X5", modelYear: 2018 };
    const provider: DecodeProvider = {
      name: "fake",
      costPence: 100,
      decode: async () => {
        calls++;
        return { vin: null, vrm: "XYZ1234", make: "BMW", options: [], ...onPlate };
      },
    };
    const look = (now: Date) =>
      decode(
        db,
        { vrm: "XYZ1234", makeHint: "BMW", modelHint: "M3", yearHint: 2023 },
        { provider, now },
      );
    const day = (n: number) => new Date(Date.UTC(2027, 0, n, 12));
    expect(await look(day(1))).toMatchObject({ status: "mismatch", found: "2018 BMW X5" });
    expect((await look(day(2))).status).toBe("mismatch");
    expect(calls).toBe(1); // not paid for twice within the month
    onPlate = { model: "M3", modelYear: 2023 };
    expect((await look(day(40))).status).toBe("decoded");
    expect(calls).toBe(2);
  });
});

describe("feed import", () => {
  const p1 = "P1,WBA1111111111AAAA,XYZ1234,BMW,3 Series,330e,2020,25000,30000,White,a,b,";
  const p2 = "P2,,XYZ1234,BMW,X5,xDrive45e,2023,65000,3000,Red,c,d,";

  it("keeps two cars apart when a plate moves between them", async () => {
    await feed(p1);
    for (let run = 0; run < 3; run++) {
      const { errors } = await feed(p1, p2);
      expect(errors).toEqual(["P2: has the same registration as P1 in this feed"]);
    }
    const [a, b] = [(await car("P1")).vehicle, (await car("P2")).vehicle];
    expect(a.id).not.toBe(b.id);
    expect([a.model, b.model]).toEqual(["3 Series", "X5"]);
    // No stray vehicle records are left behind by the repeat runs.
    const red = await db.select().from(t.vehicles).where(eq(t.vehicles.model, "X5"));
    expect(red).toHaveLength(1);
  });

  it("carries on when a registration clashes with another car", async () => {
    await feed(
      "C1,,NEW1234,BMW,3 Series,330e,2020,25000,30000,White,a,b,",
      "C2,WBA2222222222AAAA,OLD1234,BMW,X5,x,2020,25000,30000,White,a,b,",
    );
    const { stats } = await feed(
      "C2,WBA2222222222AAAA,NEW1234,BMW,X5,x,2020,24000,30000,White,a,b,",
      "C3,,ZZZ1234,BMW,M3,x,2022,24000,30000,White,a,b,",
    );
    expect(stats).toMatchObject({ valid: 2, invalid: 0 });
    expect((await car("C2")).vehicle.vrm).toBe("NEW1234");
    expect(await car("C3")).toBeDefined();
  });

  it("carries on when one car can't be saved", async () => {
    const { stats, errors } = await feed(
      "E1,,,BMW,M3,x,2022,99999999999,30000,White,a,b,", // price too big for the database
      "E2,,,BMW,M3,x,2022,24000,30000,White,a,b,",
    );
    expect(stats).toMatchObject({ valid: 1, invalid: 1 });
    expect(errors[0]).toMatch(/^E1: couldn't be saved/);
    expect(await car("E2")).toBeDefined();
  });

  it("finds undecoded cars by generation, paint and tidy model name", async () => {
    await feed(
      "F1,,,BMW,M3 Competition,xDrive,2022,60000,45k,Black Sapphire,BMW M3,Carbon buckets,",
    );
    const m3 = { make: "BMW", models: ["M3"] };
    expect(await found("F1", m3)).toBe(true);
    expect(await found("F1", { ...m3, generations: ["G80"] })).toBe(true);
    expect(await found("F1", { ...m3, paintCodes: ["475"] })).toBe(true);
    expect((await car("F1")).listing.mileage).toBe(45000);
  });

  it("takes reserved cars off the site and brings them back", async () => {
    const row = (s: string) => `S1,,,BMW,M3,x,2022,60000,9000,White,a,b,${s}`;
    const other = "S2,,,BMW,M3,x,2022,60000,9000,White,a,b,";
    await feed(row("Reserved"), other);
    expect((await car("S1")).listing.status).toBe("removed");
    await feed(row(""), other);
    expect((await car("S1")).listing.status).toBe("live");
    await feed(row("Sold STC"), other);
    expect((await car("S1")).listing.status).toBe("sold");
  });
});

describe("plain-English search", () => {
  it.each([
    ["bmw m4 with carbon buckets", "BMW", ["M4"]],
    ["bmw x5 with sunroof", "BMW", ["X5"]],
    ["5 series heated seats", "BMW", ["5 Series"]],
    ["audi rs4 with b&o", "Audi", ["RS4"]],
    ["taycan with HUD", "Porsche", ["Taycan"]],
    ["porsche taycan with burmester audio", "Porsche", ["Taycan"]],
    ["bmw 330e under 30k", "BMW", ["3 Series"]],
  ])("%j keeps the model instead of showing everything", async (q, make, models) => {
    const { spec } = parseQueryRules(q, { catalog: await loadCatalogRows(db) });
    expect(spec).toMatchObject({ make, models });
  });
});

describe("alerts", () => {
  const row = (price: number) => `D1,,,BMW,M3,Probe,2022,${price},30000,White,a,b,`;
  beforeEach(async () => {
    const [u] = await db.insert(t.users).values({ email: "buyer@example.com" }).returning();
    await createSavedSearch(db, {
      userId: u.id,
      name: "M3 under 50k",
      spec: parseSpec({ make: "BMW", models: ["M3"], priceMax: 50000 }),
    });
  });
  const subjects = async () =>
    (await db.select().from(t.emailOutbox).orderBy(t.emailOutbox.id)).map((e) => e.subject);

  it("emails again when the price drops, but not for small changes or rises", async () => {
    await feed(row(48000));
    await tick();
    await feed(row(47950));
    await tick();
    await feed(row(49000));
    await tick();
    expect(await subjects()).toHaveLength(1);
    await feed(row(40000));
    await tick();
    await tick();
    expect(await subjects()).toEqual([
      expect.stringMatching(/^New match: .*£48,000/),
      expect.stringMatching(/^Price drop: .*£40,000/),
    ]);
    const [, drop] = await db.select().from(t.emailOutbox).orderBy(t.emailOutbox.id);
    expect(drop.text).toContain("was £48,000");
  });

  it("still alerts for a car that went over budget before its first email", async () => {
    await feed(row(48000));
    await runJobs(db, handlers, 50, new Date(Date.now() + 5000)); // matched, email not sent yet
    await feed(row(55000));
    await tick();
    expect(await subjects()).toHaveLength(0);
    await feed(row(45000));
    await tick();
    expect(await subjects()).toEqual([expect.stringMatching(/^New match: .*£45,000/)]);
  });
});

describe("background jobs", () => {
  it("retries jobs that were cut off part-way", async () => {
    await feed("J1,,,BMW,M3,x,2022,60000,9000,White,a,b,");
    await db.execute(
      sql`update jobs set status = 'running', attempts = 1, updated_at = now() - interval '2 hours'`,
    );
    const r = await runJobs(db, handlers, 50, new Date(Date.now() + 5000));
    expect(r.done).toBeGreaterThan(0);
    const stuck = await db.select().from(t.jobs).where(eq(t.jobs.status, "running"));
    expect(stuck).toHaveLength(0);
  });
});
