/**
 * Phase 1 "done when": find a car with options X, Y, Z in colour C in the seed data, and see
 * near misses.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, type DB } from "@/db/client";
import { runSearch } from "@/lib/search";
import { parseSpec } from "@/lib/spec";
import { resetAndSeed } from "./helpers";

let db: DB;
beforeAll(async () => {
  db = await resetAndSeed();
});
afterAll(closeDb);

const refOf = async (listingId: number) =>
  (await db.query.listings.findFirst({ where: (l, { eq }) => eq(l.id, listingId) }))!.sourceRef;

describe("search on seed data", () => {
  it("finds Black Sapphire M3s with carbon buckets, HUD and Harman Kardon, and shows near misses", async () => {
    const spec = parseSpec({
      make: "BMW",
      models: ["M3"],
      paintCodes: ["475"],
      mustHave: ["48C", "610", "688"],
      priceMax: 70000,
      maxMissing: 1,
    });
    const { matches, nearMisses } = await runSearch(db, spec);
    const matchRefs = await Promise.all(matches.map((m) => refOf(m.card.listingId)));
    const nearRefs = await Promise.all(nearMisses.map((m) => refOf(m.card.listingId)));

    // Exact matches from build sheets.
    expect(matchRefs).toEqual(expect.arrayContaining(["DEMO-901", "DEMO-902"]));
    // A car whose options are only mentioned by the seller still matches, but as "likely".
    expect(matchRefs).toContain("DEMO-905");
    const likely = matches.find(
      (m) => m.card.title && m.result.mustHave.some((r) => r.status === "likely"),
    );
    expect(likely).toBeDefined();

    // Near misses: Brooklyn Grey instead of Black Sapphire; no bucket seats.
    expect(nearRefs).toEqual(expect.arrayContaining(["DEMO-903", "DEMO-904"]));
    const greyCar = nearMisses.find((m) => m.result.missing[0]?.ref === "paint");
    expect(greyCar?.result.missing.map((x) => x.label)).toEqual(["Paint: Black Sapphire metallic"]);
    const noBuckets = nearMisses.find((m) => m.result.missing[0]?.ref === "48C");
    expect(noBuckets?.result.missing.map((x) => x.label)).toEqual(["M Carbon bucket seats"]);

    // Nothing over budget, nothing sold.
    for (const m of [...matches, ...nearMisses]) {
      expect(m.card.price).toBeLessThanOrEqual(70000);
      expect(m.card.status).toBe("live");
    }
  });

  it("matches options inside packs (Technology Pack gives HUD and Harman Kardon)", async () => {
    const spec = parseSpec({
      make: "BMW",
      models: ["3 Series"],
      paintCodes: ["C31"],
      mustHave: ["610", "688", "494", "403"],
      maxMissing: 1,
    });
    const { matches, nearMisses } = await runSearch(db, spec);
    const matchRefs = await Promise.all(matches.map((m) => refOf(m.card.listingId)));
    const nearRefs = await Promise.all(nearMisses.map((m) => refOf(m.card.listingId)));
    expect(matchRefs).toContain("DEMO-906");
    const hit = matches.find((m) => m.result.mustHave.some((r) => r.match?.viaPack === "Z0J"));
    expect(hit).toBeDefined();
    expect(nearRefs).toContain("DEMO-907"); // everything but the sunroof
    const near = nearMisses.find((m) => m.result.missing.some((x) => x.ref === "403"));
    expect(near?.result.missing.map((x) => x.label)).toEqual(["Glass sunroof, electric"]);
  });

  it("searches across brands by feature", async () => {
    const spec = parseSpec({ mustHave: ["feature:head_up_display", "feature:premium_audio"] });
    const { matches } = await runSearch(db, spec);
    const makes = new Set(matches.map((m) => m.card.make));
    expect(makes).toEqual(new Set(["BMW", "Audi", "Porsche"]));
  });

  it('"all the options" ranks the best-equipped cars first', async () => {
    const spec = parseSpec({ make: "BMW", models: ["M3"], allOptions: true });
    const { matches } = await runSearch(db, spec);
    expect(matches.length).toBeGreaterThan(5);
    for (let i = 1; i < matches.length; i++) {
      expect(matches[i - 1].result.score).toBeGreaterThanOrEqual(matches[i].result.score);
    }
  });

  it("filters by distance from a town", async () => {
    const spec = parseSpec({ location: { lat: 54.5973, lng: -5.9301 }, radiusMiles: 15 });
    const { matches } = await runSearch(db, spec);
    expect(matches.length).toBeGreaterThan(0);
    for (const m of matches) expect(m.result.distanceMiles!).toBeLessThanOrEqual(15);
    const towns = new Set(matches.map((m) => m.card.dealerTown));
    expect(towns.has("Derry~Londonderry")).toBe(false);
  });
});
