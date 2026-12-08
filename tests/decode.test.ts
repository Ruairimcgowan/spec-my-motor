/** Decoding: cache, brand filter, spend caps, applying a build sheet, and the job handler. */
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import {
  decode,
  decodeAndApply,
  decodeBudget,
  mapOneAutoResponse,
  MockDecodeProvider,
  OneAutoDecodeProvider,
  queueDecode,
} from "@/lib/decode";
import { runSearch } from "@/lib/search";
import { parseSpec } from "@/lib/spec";
import { runWorkerTick } from "@/lib/worker";
import { resetAndSeed } from "./helpers";

let db: DB;
const env = { ...process.env };
beforeEach(async () => {
  db = await resetAndSeed();
});
afterEach(() => {
  process.env = { ...env };
});
afterAll(closeDb);

const usage = () => db.select().from(t.apiUsage);
const listingByRef = async (ref: string) =>
  (await db.select().from(t.listings).where(eq(t.listings.sourceRef, ref)))[0];

describe("decode()", () => {
  const provider = new MockDecodeProvider(120);
  const vin = "WBA00000000TEST01";

  it("pays once per car: the second lookup comes from the cache", async () => {
    const a = await decode(db, { vin, makeHint: "BMW", modelHint: "M3" }, { provider });
    const b = await decode(db, { vin, makeHint: "BMW" }, { provider });
    expect(a).toMatchObject({ status: "decoded", cached: false });
    expect(b).toMatchObject({ status: "decoded", cached: true });
    if (a.status === "decoded") expect(a.result.model).toBe("M3");
    expect(await usage()).toHaveLength(1);
    expect((await usage())[0].costPence).toBe(120);
  });

  it("never sends brands outside DECODE_BRANDS to the provider", async () => {
    const r = await decode(db, { vrm: "ABZ 123", makeHint: "Ford" }, { provider });
    expect(r).toEqual({ status: "skipped_brand", make: "Ford" });
    expect(await usage()).toHaveLength(0);
  });

  it("stops at the daily cap, and at the monthly cap", async () => {
    process.env.DECODE_DAILY_CAP_PENCE = "250";
    process.env.DECODE_MONTHLY_CAP_PENCE = "400";
    const day1 = new Date("2026-12-08T10:00:00Z");
    const day2 = new Date("2026-12-09T10:00:00Z");
    const go = (n: number, now: Date) =>
      decode(db, { vin: `WBA0000000CAP${String(n).padStart(4, "0")}` }, { provider, now });
    expect((await go(1, day1)).status).toBe("decoded");
    expect((await go(2, day1)).status).toBe("decoded");
    expect(await go(3, day1)).toMatchObject({ status: "cap_reached", cap: "daily" });
    expect((await go(3, day2)).status).toBe("decoded"); // new day; month total now 360
    expect(await go(4, day2)).toMatchObject({ status: "cap_reached", cap: "monthly" });
    expect(await decodeBudget(db, "mock", day2)).toMatchObject({
      todayPence: 120,
      monthPence: 360,
    });
  });

  it("caches 'no data' answers but not failures", async () => {
    expect((await decode(db, { vin: "WBA0000NOTFOUND01" }, { provider })).status).toBe("not_found");
    expect((await decode(db, { vin: "WBA0000NOTFOUND01" }, { provider })).status).toBe("not_found");
    expect(await usage()).toHaveLength(1);

    expect((await decode(db, { vin: "WBA00000FAIL00001" }, { provider })).status).toBe("error");
    const failed = (await usage()).find((u) => !u.success)!;
    expect(failed.costPence).toBe(0);
    expect(await db.select().from(t.decodeCache)).toHaveLength(1);
  });

  it("needs a VIN or registration", async () => {
    expect(await decode(db, {}, { provider })).toEqual({ status: "no_identifier" });
  });
});

describe("decodeAndApply()", () => {
  it("turns 'mentioned by seller' into confirmed build-sheet facts", async () => {
    // DEMO-905: an M3 whose carbon buckets are only mentioned by the seller.
    const spec = parseSpec({ make: "BMW", models: ["M3"], mustHave: ["48C"] });
    const status = async () => {
      const { matches } = await runSearch(db, spec);
      const hit = matches.find((m) => m.card.title && m.card.listingId === l.id)!;
      return hit.result.mustHave[0].status;
    };
    const l = await listingByRef("DEMO-905");
    expect(await status()).toBe("likely");

    const outcome = await decodeAndApply(db, l.vehicleId!, { provider: new MockDecodeProvider() });
    expect(outcome.status).toBe("decoded");
    expect(await status()).toBe("confirmed");
    const [v] = await db.select().from(t.vehicles).where(eq(t.vehicles.id, l.vehicleId!));
    expect(v.decodedAt).not.toBeNull();
    expect(v.paintCode).toBe("475");
  });

  it("runs as a background job and re-queues itself after midnight when capped", async () => {
    process.env.DECODE_DAILY_CAP_PENCE = "0";
    const l = await listingByRef("DEMO-905");
    await queueDecode(db, l.vehicleId!);
    await runWorkerTick(db, new Date(), { skipFeeds: true });
    const pending = await db.select().from(t.jobs).where(eq(t.jobs.status, "pending"));
    expect(pending).toHaveLength(1);
    expect(pending[0].type).toBe("decode_vehicle");
    expect(pending[0].runAfter.getTime()).toBeGreaterThan(Date.now());

    process.env.DECODE_DAILY_CAP_PENCE = "500";
    await queueDecode(db, l.vehicleId!);
    await runWorkerTick(db, new Date(), { skipFeeds: true });
    const [v] = await db.select().from(t.vehicles).where(eq(t.vehicles.id, l.vehicleId!));
    expect(v.decodedAt).not.toBeNull();
  });
});

describe("One Auto adapter (unverified field names)", () => {
  const sample = {
    success: true,
    result: {
      vehicle_details: {
        vin: "WBA00000000ONEAU1",
        vrm: "NKZ1234",
        manufacturer_desc: "BMW",
        model_range_desc: "M3",
        model_variant_desc: "M3 Competition xDrive",
        model_year: 2023,
      },
      factory_options: [
        { option_code: "C4G", option_desc: "Isle of Man Green", option_category: "Paint" },
        { option_code: "48C", option_desc: "M Carbon bucket seats", option_category: "Seats" },
        { option_code: "1T7", option_desc: "Wheels 825M", option_category: "Wheels" },
      ],
    },
  };

  it("maps a response into a DecodeResult", () => {
    expect(mapOneAutoResponse(sample)).toMatchObject({
      make: "BMW",
      model: "M3",
      modelYear: 2023,
      paint: { code: "C4G" },
      wheels: { code: "1T7" },
      options: [{ code: "48C", name: "M Carbon bucket seats" }],
    });
    expect(mapOneAutoResponse({ success: false })).toBeNull();
  });

  it("calls the API with the key and handles 404 as 'no data'", async () => {
    const calls: string[] = [];
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push(`${url} ${(init?.headers as Record<string, string>)["x-api-key"]}`);
      return url.includes("NOTHING") ? new Response("", { status: 404 }) : Response.json(sample);
    }) as unknown as typeof fetch;
    const p = new OneAutoDecodeProvider("test-key", 120, fakeFetch);
    expect((await p.decode({ vrm: "NKZ1234" }))?.model).toBe("M3");
    expect(await p.decode({ vrm: "NOTHING" })).toBeNull();
    expect(calls[0]).toContain("vehicle_registration_mark=NKZ1234");
    expect(calls[0]).toContain("test-key");
  });
});
