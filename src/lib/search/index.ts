/**
 * Runs a SearchSpec against the database:
 * 1. SQL does the cheap hard filters (status, make, model, year, price, mileage).
 * 2. The deterministic matcher (src/lib/matching) does options, packs, distance and scoring.
 */
import { and, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import {
  CatalogIndex,
  evaluate,
  matchAll,
  type Candidate,
  type CatalogOption,
  type MatchResult,
  type OptionSource,
} from "@/lib/matching";
import type { SearchSpec } from "@/lib/spec";

export type ListingCard = {
  listingId: number;
  vehicleId: number;
  title: string;
  price: number;
  mileage: number | null;
  status: "live" | "sold" | "removed";
  firstSeenAt: Date;
  make: string;
  model: string;
  generation: string | null;
  variant: string | null;
  trim: string | null;
  body: string | null;
  fuel: string | null;
  modelYear: number | null;
  paintCode: string | null;
  paintName: string | null;
  wheelName: string | null;
  hasBuildSheet: boolean;
  dealerName: string;
  dealerTown: string | null;
  dealerIsDemo: boolean;
};

export type SearchHit = { card: ListingCard; result: MatchResult };

// --- Catalogue -----------------------------------------------------------------------------

let catalogCache: { at: number; index: CatalogIndex; rows: CatalogOption[] } | null = null;
const CATALOG_TTL_MS = 60_000;

export async function loadCatalogRows(db: DB): Promise<CatalogOption[]> {
  const rows = await db
    .select()
    .from(t.optionCatalog)
    .orderBy(t.optionCatalog.make, t.optionCatalog.category, t.optionCatalog.name);
  return rows.map((r) => ({
    make: r.make,
    code: r.code,
    name: r.name,
    category: r.category,
    isPack: r.isPack,
    packContents: r.packContents,
    appliesTo: r.appliesTo,
    exclusiveGroup: r.exclusiveGroup,
    feature: r.feature,
    alternativeGroup: r.alternativeGroup,
    alternativeRank: r.alternativeRank,
  }));
}

/** The catalogue index, cached in memory for a minute (it changes rarely). */
export async function loadCatalog(db: DB, fresh = false): Promise<CatalogIndex> {
  if (!fresh && catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS)
    return catalogCache.index;
  const rows = await loadCatalogRows(db);
  catalogCache = { at: Date.now(), index: new CatalogIndex(rows), rows };
  return catalogCache.index;
}

export function invalidateCatalogCache() {
  catalogCache = null;
}

// --- Candidates ----------------------------------------------------------------------------

const lower = (col: SQL | typeof t.vehicles.make) => sql`lower(${col})`;

function hardFilterSql(spec: SearchSpec, includeInactive: boolean): SQL[] {
  const where: SQL[] = [];
  if (!includeInactive) where.push(eq(t.listings.status, "live"));
  if (spec.make) where.push(sql`${lower(t.vehicles.make)} = ${spec.make.toLowerCase()}`);
  if (spec.models?.length)
    where.push(
      inArray(
        sql`lower(${t.vehicles.model})`,
        spec.models.map((m) => m.toLowerCase()),
      ),
    );
  if (spec.generations?.length) where.push(inArray(t.vehicles.generation, spec.generations));
  if (spec.yearMin !== undefined) where.push(gte(t.vehicles.modelYear, spec.yearMin));
  if (spec.yearMax !== undefined) where.push(lte(t.vehicles.modelYear, spec.yearMax));
  if (spec.priceMin !== undefined) where.push(gte(t.listings.price, spec.priceMin));
  if (spec.priceMax !== undefined) where.push(lte(t.listings.price, spec.priceMax));
  if (spec.mileageMax !== undefined)
    where.push(sql`(${t.listings.mileage} is null or ${t.listings.mileage} <= ${spec.mileageMax})`);
  return where;
}

/** Load cars (with their options) that pass the SQL-level hard filters. */
export async function loadCandidates(
  db: DB,
  spec: SearchSpec,
  opts: { listingIds?: number[]; includeInactive?: boolean } = {},
): Promise<{ candidates: Candidate[]; cards: Map<number, ListingCard> }> {
  const where = hardFilterSql(spec, opts.includeInactive ?? false);
  if (opts.listingIds)
    where.push(inArray(t.listings.id, opts.listingIds.length ? opts.listingIds : [-1]));

  const rows = await db
    .select({
      listingId: t.listings.id,
      vehicleId: t.vehicles.id,
      title: t.listings.title,
      price: t.listings.price,
      mileage: t.listings.mileage,
      status: t.listings.status,
      firstSeenAt: t.listings.firstSeenAt,
      make: t.vehicles.make,
      model: t.vehicles.model,
      generation: t.vehicles.generation,
      variant: t.vehicles.variant,
      trim: t.vehicles.trim,
      body: t.vehicles.body,
      fuel: t.vehicles.fuel,
      transmission: t.vehicles.transmission,
      drivetrain: t.vehicles.drivetrain,
      modelYear: t.vehicles.modelYear,
      paintCode: t.vehicles.paintCode,
      paintName: t.vehicles.paintName,
      wheelName: t.vehicles.wheelName,
      decodedAt: t.vehicles.decodedAt,
      dealerName: t.dealers.name,
      dealerTown: t.dealers.town,
      dealerIsDemo: t.dealers.isDemo,
      lat: t.dealers.lat,
      lng: t.dealers.lng,
    })
    .from(t.listings)
    .innerJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .innerJoin(t.dealers, eq(t.dealers.id, t.listings.dealerId))
    .where(and(...where));

  const vehicleIds = rows.map((r) => r.vehicleId);
  const optRows = vehicleIds.length
    ? await db
        .select({
          vehicleId: t.vehicleOptions.vehicleId,
          code: t.vehicleOptions.optionCode,
          source: t.vehicleOptions.source,
          confidence: t.vehicleOptions.confidence,
        })
        .from(t.vehicleOptions)
        .where(inArray(t.vehicleOptions.vehicleId, vehicleIds))
    : [];
  const optsByVehicle = new Map<
    number,
    { code: string; source: OptionSource; confidence: number }[]
  >();
  for (const o of optRows) {
    const list = optsByVehicle.get(o.vehicleId) ?? [];
    list.push({ code: o.code, source: o.source, confidence: o.confidence });
    optsByVehicle.set(o.vehicleId, list);
  }

  const candidates: Candidate[] = [];
  const cards = new Map<number, ListingCard>();
  for (const r of rows) {
    candidates.push({
      listingId: r.listingId,
      make: r.make,
      model: r.model,
      generation: r.generation,
      body: r.body,
      fuel: r.fuel,
      transmission: r.transmission,
      drivetrain: r.drivetrain,
      modelYear: r.modelYear,
      price: r.price,
      mileage: r.mileage,
      lat: r.lat,
      lng: r.lng,
      status: r.status,
      options: optsByVehicle.get(r.vehicleId) ?? [],
    });
    cards.set(r.listingId, {
      listingId: r.listingId,
      vehicleId: r.vehicleId,
      title: r.title,
      price: r.price,
      mileage: r.mileage,
      status: r.status,
      firstSeenAt: r.firstSeenAt,
      make: r.make,
      model: r.model,
      generation: r.generation,
      variant: r.variant,
      trim: r.trim,
      body: r.body,
      fuel: r.fuel,
      modelYear: r.modelYear,
      paintCode: r.paintCode,
      paintName: r.paintName,
      wheelName: r.wheelName,
      hasBuildSheet: r.decodedAt !== null,
      dealerName: r.dealerName,
      dealerTown: r.dealerTown,
      dealerIsDemo: r.dealerIsDemo,
    });
  }
  return { candidates, cards };
}

// --- Search --------------------------------------------------------------------------------

export type SearchResults = {
  matches: SearchHit[];
  nearMisses: SearchHit[];
  catalog: CatalogIndex;
};

export async function runSearch(db: DB, spec: SearchSpec): Promise<SearchResults> {
  const catalog = await loadCatalog(db);
  const { candidates, cards } = await loadCandidates(db, spec);
  const { matches, nearMisses } = matchAll(candidates, spec, catalog);
  return {
    matches: matches.map((m) => ({ card: cards.get(m.listingId)!, result: m })),
    nearMisses: nearMisses.map((m) => ({ card: cards.get(m.listingId)!, result: m })),
    catalog,
  };
}

/** Evaluate specific listings against a spec (used by alerts when a listing is new). */
export async function evaluateListings(db: DB, spec: SearchSpec, listingIds: number[]) {
  const catalog = await loadCatalog(db);
  const { candidates, cards } = await loadCandidates(db, spec, { listingIds });
  return candidates.map((c) => ({
    card: cards.get(c.listingId)!,
    result: evaluate(c, spec, catalog),
  }));
}

// --- Facets for the search form ------------------------------------------------------------

export type ModelFacet = { make: string; model: string; generation: string | null; count: number };

export async function loadModelFacets(db: DB): Promise<ModelFacet[]> {
  const rows = await db
    .select({
      make: t.vehicles.make,
      model: t.vehicles.model,
      generation: t.vehicles.generation,
      count: sql<number>`count(*)::int`,
    })
    .from(t.listings)
    .innerJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .where(eq(t.listings.status, "live"))
    .groupBy(t.vehicles.make, t.vehicles.model, t.vehicles.generation)
    .orderBy(t.vehicles.make, t.vehicles.model);
  return rows;
}
