/** Pilot analytics: totals, period comparison, per-dealer clicks and "not understood" phrases. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import { pilotMetrics } from "@/lib/admin/analytics";
import { resetAndSeed } from "./helpers";

let db: DB;
beforeEach(async () => {
  db = await resetAndSeed();
  await db.delete(t.events);
});
afterAll(closeDb);

const now = new Date("2026-12-08T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400_000);

describe("pilotMetrics", () => {
  it("counts the pilot measures for the period and the one before", async () => {
    const [dealer] = await db.select().from(t.dealers).limit(1);
    await db.insert(t.events).values([
      { name: "saved_search_created", createdAt: daysAgo(1) },
      { name: "saved_search_created", createdAt: daysAgo(2) },
      { name: "saved_search_created", createdAt: daysAgo(10) }, // previous 7-day period
      { name: "alert_sent", createdAt: daysAgo(1) },
      { name: "alert_sent", createdAt: daysAgo(1) },
      {
        name: "listing_view",
        props: { listingId: 1, dealerId: dealer.id, from: "alert" },
        createdAt: daysAgo(1),
      },
      { name: "dealer_click", props: { listingId: 1, dealerId: dealer.id }, createdAt: daysAgo(0) },
      {
        name: "nl_search",
        props: { q: "M3 with a tow bar", via: "rules", unmatched: ["a tow bar"] },
        createdAt: daysAgo(0),
      },
      {
        name: "nl_search",
        props: { q: "S4 tow bar", via: "ai", unmatched: ["A tow bar "] },
        createdAt: daysAgo(0),
      },
      { name: "search", createdAt: daysAgo(30) }, // outside both 7-day periods
    ]);

    const m = await pilotMetrics(db, 7, now);
    expect(m.totals.saved_search_created).toEqual({ current: 2, previous: 1 });
    expect(m.totals.alert_sent.current).toBe(2);
    expect(m.totals.search).toEqual({ current: 0, previous: 0 });
    expect(m.alertClickThroughs).toBe(1);
    expect(m.alertClickRate).toBe(0.5);

    const row = m.perDealer.find((d) => d.id === dealer.id)!;
    expect(row).toMatchObject({ views: 1, clicks: 1, fromAlerts: 1 });
    expect(m.perDealer[0].id).toBe(dealer.id); // most clicks first

    expect(m.nl.count).toBe(2);
    expect(m.nl.viaAi).toBe(1);
    expect(m.nl.topUnmatched).toEqual([["a tow bar", 2]]);

    expect(m.daily).toHaveLength(7);
    expect(m.daily.at(-1)!.day).toBe("2026-12-08");
    expect(m.daily.at(-2)!.counts.alert_sent).toBe(2);
  });
});
