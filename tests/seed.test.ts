/** Seeding must never wipe real dealers; the catalogue can be updated on its own. */
import { afterAll, describe, expect, it } from "vitest";
import { closeDb } from "@/db/client";

afterAll(closeDb);

describe("seeding safety", () => {
  it("refuses to wipe real dealers, and seedCatalog leaves dealers and cars alone", async () => {
    const { getDb } = await import("@/db/client");
    const { seedCatalog, seedDatabase } = await import("@/seed");
    const schema = await import("@/db/schema");
    const { eq: eqOp, sql: sqlTag } = await import("drizzle-orm");
    const db = getDb();
    await seedDatabase(db, new Date(), { force: true });
    await db
      .insert(schema.dealers)
      .values({ slug: "real-dealer", name: "Real Dealer", isDemo: false });
    await expect(seedDatabase(db)).rejects.toThrow(/real dealer/);

    const count = async () =>
      (await db.select({ n: sqlTag<number>`count(*)::int` }).from(schema.listings))[0].n;
    const before = await count();
    await db
      .update(schema.optionCatalog)
      .set({ name: "Changed" })
      .where(eqOp(schema.optionCatalog.code, "48C"));
    await seedCatalog(db);
    const [opt] = await db
      .select()
      .from(schema.optionCatalog)
      .where(eqOp(schema.optionCatalog.code, "48C"));
    expect(opt.name).not.toBe("Changed");
    expect(await count()).toBe(before);
    expect(
      await db.select().from(schema.dealers).where(eqOp(schema.dealers.slug, "real-dealer")),
    ).toHaveLength(1);
    await seedDatabase(db, new Date(), { force: true }); // leave the test DB in its usual state
  });
});
