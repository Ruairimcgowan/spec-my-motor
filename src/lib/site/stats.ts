/** Headline numbers for the landing page. */
import { eq, isNotNull, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";

export async function siteStats(db: DB) {
  const [row] = await db
    .select({
      live: sql<number>`count(*)::int`,
      decoded: sql<number>`count(*) filter (where ${t.vehicles.decodedAt} is not null)::int`,
      dealers: sql<number>`count(distinct ${t.listings.dealerId})::int`,
    })
    .from(t.listings)
    .leftJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .where(eq(t.listings.status, "live"));
  const [opts] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(t.optionCatalog)
    .where(isNotNull(t.optionCatalog.code));
  return { ...row, catalogOptions: opts.n };
}
