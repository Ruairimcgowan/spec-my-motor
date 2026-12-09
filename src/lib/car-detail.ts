/** Everything the car page needs, in one place. */
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { expandOptions, type OptionSource, type PresentOption } from "@/lib/matching";
import { loadCatalog } from "@/lib/search";

export type BuildSheetRow = {
  code: string;
  name: string;
  category: string;
  isPack: boolean;
  packContents: { code: string; name: string }[];
  /** The pack or option this one came with ("Included with Active Parking Assist"), if any. */
  via: { code: string; name: string; isPack: boolean } | null;
  evidence: PresentOption;
  evidenceText: string | null;
  verifiedCode: boolean;
};

export async function loadCarDetail(db: DB, listingId: number) {
  const [row] = await db
    .select({ listing: t.listings, vehicle: t.vehicles, dealer: t.dealers })
    .from(t.listings)
    .innerJoin(t.dealers, eq(t.dealers.id, t.listings.dealerId))
    .leftJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .where(eq(t.listings.id, listingId));
  if (!row) return null;
  const { listing, vehicle, dealer } = row;

  const rawOptions = vehicle
    ? await db.select().from(t.vehicleOptions).where(eq(t.vehicleOptions.vehicleId, vehicle.id))
    : [];
  const catalog = await loadCatalog(db);
  const catalogRows = vehicle
    ? await db
        .select()
        .from(t.optionCatalog)
        .where(and(eq(t.optionCatalog.make, vehicle.make)))
    : [];
  const meta = new Map(catalogRows.map((c) => [c.code.toUpperCase(), c]));

  const present = vehicle
    ? expandOptions(
        vehicle.make,
        rawOptions.map((o) => ({
          code: o.optionCode,
          source: o.source as OptionSource,
          confidence: o.confidence,
        })),
        catalog,
      )
    : new Map<string, PresentOption>();
  const evidenceText = new Map(rawOptions.map((o) => [o.optionCode.toUpperCase(), o.evidence]));

  const rows: BuildSheetRow[] = [...present.values()].map((p) => {
    const c = meta.get(p.code.toUpperCase());
    return {
      code: p.code,
      name: c?.name ?? `Unknown option ${p.code}`,
      category: c?.category ?? "other",
      isPack: c?.isPack ?? false,
      packContents: (c?.packContents ?? []).map((code) => ({
        code,
        name: meta.get(code.toUpperCase())?.name ?? code,
      })),
      via: p.viaPack
        ? {
            code: p.viaPack,
            name: meta.get(p.viaPack.toUpperCase())?.name ?? p.viaPack,
            isPack: meta.get(p.viaPack.toUpperCase())?.isPack ?? false,
          }
        : null,
      evidence: p,
      evidenceText: p.viaPack ? null : (evidenceText.get(p.code.toUpperCase()) ?? null),
      verifiedCode: c?.verified ?? false,
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name));

  const sources = new Set(rawOptions.map((o) => o.source));
  return { listing, vehicle, dealer, rows, sources, catalog };
}
