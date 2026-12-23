import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import {
  FoundCarError,
  addFoundCar,
  addPastedBuildSheet,
  decodeFoundCar,
  deleteFoundCar,
  evaluateFound,
  getFoundCar,
  hasBuildSheet,
  listFoundCars,
  rankFound,
  updateFoundCar,
} from "@/lib/found";
import { deleteAccount, exportAccount } from "@/lib/privacy";
import { loadCatalog, runSearch } from "@/lib/search";
import { parseSpec } from "@/lib/spec";
import { resetAndSeed } from "./helpers";

let db: DB;
afterAll(closeDb);

const M3 = `BMW M3 Competition 2022
£58,995
21,000 miles
Isle of Man Green, carbon bucket seats, head-up display. Call 07700 900123`;
const spec = parseSpec({
  make: "BMW",
  models: ["M3"],
  paintCodes: ["C4G"],
  mustHave: ["610", "688"],
  priceMax: 60000,
});
let userId: string;
let otherId: string;

beforeAll(async () => {
  db = await resetAndSeed();
});
beforeEach(async () => {
  await db.delete(t.foundCars);
  await db.delete(t.users);
  const [a, b] = await db
    .insert(t.users)
    .values([{ email: "a@example.com" }, { email: "b@example.com" }])
    .returning();
  userId = a.id;
  otherId = b.id;
});

const get = async (id: number) => (await getFoundCar(db, userId, id))!;

describe("shortlist", () => {
  it("scores a pasted advert with the same matcher, labelled as the seller's words", async () => {
    const { id } = await addFoundCar(db, userId, {
      text: M3,
      url: "https://example.com/ad/1#photos",
    });
    const { car } = await get(id);
    expect(car).toMatchObject({
      make: "BMW",
      model: "M3",
      generation: "G80",
      price: 58995,
      url: "https://example.com/ad/1",
    });
    expect(car.advertText).not.toContain("900123");
    expect(car.options.every((o) => o.source === "listing_text" && o.confidence < 1)).toBe(true);
    const r = evaluateFound(car, spec, await loadCatalog(db));
    expect(r.failedFilters).toEqual([]);
    expect(r.missing.map((m) => m.ref)).toEqual(["688"]);
  });

  it("never shows in the main search", async () => {
    const before = (await runSearch(db, parseSpec({ make: "BMW", models: ["M3"] }))).matches.length;
    await addFoundCar(db, userId, { text: M3 });
    expect((await runSearch(db, parseSpec({ make: "BMW", models: ["M3"] }))).matches).toHaveLength(
      before,
    );
  });

  it("pasting the same car again records the new price and keeps notes and corrections", async () => {
    const url = "https://example.com/ad/1";
    const { id } = await addFoundCar(db, userId, { text: M3, url });
    await updateFoundCar(db, userId, id, {
      notes: "Ask about tyres",
      variant: "Competition xDrive",
    });
    const again = await addFoundCar(db, userId, { text: M3.replace("58,995", "56,995"), url });
    expect(again).toEqual({ id, isNew: false });
    const { car, prices } = await get(id);
    expect(car).toMatchObject({
      price: 56995,
      notes: "Ask about tyres",
      variant: "Competition xDrive",
    });
    expect(prices.map((p) => p.price)).toEqual([58995, 56995]);
    await addFoundCar(db, userId, { text: M3.replace("58,995", "56,995"), url });
    expect((await get(id)).prices).toHaveLength(2);
    expect((await listFoundCars(db, userId))[0].priceChange).toBe(-2000);
  });

  it("a pasted build sheet confirms options and survives a re-paste", async () => {
    const url = "https://example.com/ad/1";
    const { id } = await addFoundCar(db, userId, { text: M3, url });
    const r = await addPastedBuildSheet(db, userId, id, "S0610 S0688 9ZZ9Z");
    expect(r).toEqual({ codes: ["610", "688"], unknown: ["9ZZ9Z"] });
    await addFoundCar(db, userId, { text: M3, url });
    const { car } = await get(id);
    expect(hasBuildSheet(car)).toBe(true);
    const m = evaluateFound(car, spec, await loadCatalog(db));
    expect(m.isFullMatch).toBe(true);
    const status = Object.fromEntries(m.mustHave.map((x) => [x.requirement.label, x.status]));
    // Colour is only in the seller's words, so it stays "likely".
    expect(Object.values(status).sort()).toEqual(["confirmed", "confirmed", "likely"]);
    await expect(addPastedBuildSheet(db, userId, id, "nothing useful")).rejects.toThrow(
      FoundCarError,
    );
  });

  it("re-reads the options when the make is corrected", async () => {
    const { id } = await addFoundCar(db, userId, {
      text: "BMW 3 Series 2018, £20,000, head-up display",
    });
    await updateFoundCar(db, userId, id, { make: "Audi", model: "A4" });
    const { car } = await get(id);
    expect(car.generation).toBe("B9");
    expect(car.options.map((o) => o.code)).toEqual(["KS1"]);
  });

  it("explains what's wrong with an advert it can't use", async () => {
    const add = (text: string, url?: string) => addFoundCar(db, userId, { text, url });
    await expect(add("lovely car £5,000")).rejects.toThrow(/make and model/);
    await expect(add("BMW M3 2022")).rejects.toThrow(/price/);
    await expect(add(M3, "javascript:alert(1)")).rejects.toThrow(/web address/);
    expect(await addFoundCar(db, userId, { text: "BMW M3 2022", price: 50000 })).toMatchObject({
      isNew: true,
    });
  });

  it("keeps each user's cars private", async () => {
    const { id } = await addFoundCar(db, userId, { text: M3 });
    expect(await getFoundCar(db, otherId, id)).toBeNull();
    await expect(updateFoundCar(db, otherId, id, { notes: "x" })).rejects.toThrow(FoundCarError);
    await expect(addPastedBuildSheet(db, otherId, id, "610")).rejects.toThrow(FoundCarError);
    await expect(decodeFoundCar(db, otherId, id)).rejects.toThrow(FoundCarError);
    await deleteFoundCar(db, otherId, id);
    expect(await get(id)).toBeTruthy();
  });

  it("ranks fits first and ruled-out cars last", async () => {
    const catalog = await loadCatalog(db);
    await addFoundCar(db, userId, { text: M3, url: "https://example.com/1" });
    const full = await addFoundCar(db, userId, {
      text: `${M3} Harman Kardon`,
      url: "https://example.com/2",
    });
    const out = await addFoundCar(db, userId, {
      text: `${M3} Harman Kardon`,
      url: "https://example.com/3",
    });
    await updateFoundCar(db, userId, out.id, { status: "rejected" });
    const ranked = rankFound(
      (await listFoundCars(db, userId)).map((c) => ({
        ...c,
        result: evaluateFound(c.car, spec, catalog),
      })),
    );
    expect(ranked[0].car.id).toBe(full.id);
    expect(ranked[2].car.id).toBe(out.id);
  });

  it("is in the data download and goes when the account is deleted", async () => {
    await addFoundCar(db, userId, { text: M3 });
    const data = (await exportAccount(db, userId)) as unknown as {
      shortlist: { prices: unknown[] }[];
    };
    expect(data.shortlist[0].prices).toHaveLength(1);
    await deleteAccount(db, userId);
    expect(await db.select().from(t.foundCars).where(eq(t.foundCars.userId, userId))).toHaveLength(
      0,
    );
    expect(await db.select().from(t.foundCarPrices)).toHaveLength(0);
  });
});
