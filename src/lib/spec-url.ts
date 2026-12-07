/**
 * Converts a SearchSpec to and from readable URL query parameters, so every search has a
 * shareable link, e.g. /search?make=BMW&model=M3&paint=475&must=48C&must=610&near=1
 */
import { townByName } from "@/lib/matching/geo";
import { searchSpecSchema, type SearchSpec } from "@/lib/spec";

type Params = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined): string[] =>
  (Array.isArray(v) ? v : v ? [v] : [])
    .flatMap((s) => s.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const int = (v: string | string[] | undefined) => {
  const s = one(v);
  if (!s) return undefined;
  const n = Number.parseInt(s.replace(/[£,\s]/g, ""), 10);
  return Number.isFinite(n) ? n : undefined;
};

/** Parse URL params into a valid spec. Invalid values are dropped rather than erroring. */
export function specFromSearchParams(p: Params): SearchSpec {
  const town = one(p.town);
  const t = town ? townByName(town) : undefined;
  const raw = {
    make: one(p.make),
    models: list(p.model),
    generations: list(p.gen),
    bodies: list(p.body),
    fuels: list(p.fuel),
    transmissions: list(p.trans),
    drivetrains: list(p.drive),
    yearMin: int(p.year_min),
    yearMax: int(p.year_max),
    priceMin: int(p.price_min),
    priceMax: int(p.price_max),
    mileageMax: int(p.miles_max),
    location: t ? { lat: t.lat, lng: t.lng, label: t.name } : undefined,
    radiusMiles: t ? (int(p.radius) ?? 50) : undefined,
    paintCodes: list(p.paint),
    wheelCodes: list(p.wheels),
    upholsteryCodes: list(p.uph),
    mustHave: list(p.must),
    niceToHave: list(p.nice),
    allOptions: one(p.all) === "1" || undefined,
    maxMissing: int(p.near),
  };
  // Drop empty arrays and invalid fields one at a time so one bad value doesn't kill the search.
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || (Array.isArray(v) && v.length === 0)) continue;
    const field = (
      searchSpecSchema.shape as Record<
        string,
        { safeParse: (x: unknown) => { success: boolean; data?: unknown } }
      >
    )[k];
    // For lists, keep the valid items and drop the bad ones.
    const value = Array.isArray(v) ? v.filter((item) => field.safeParse([item]).success) : v;
    if (Array.isArray(value) && value.length === 0) continue;
    const r = field.safeParse(value);
    if (r.success) cleaned[k] = r.data;
  }
  return searchSpecSchema.parse(cleaned);
}

/** Encode a spec as URL params (inverse of specFromSearchParams). */
export function specToSearchParams(spec: SearchSpec): URLSearchParams {
  const q = new URLSearchParams();
  const add = (k: string, v: string | number | undefined) => {
    if (v !== undefined && v !== "") q.append(k, String(v));
  };
  const addAll = (k: string, vs: string[] | undefined) => vs?.forEach((v) => add(k, v));
  add("make", spec.make);
  addAll("model", spec.models);
  addAll("gen", spec.generations);
  addAll("body", spec.bodies);
  addAll("fuel", spec.fuels);
  addAll("trans", spec.transmissions);
  addAll("drive", spec.drivetrains);
  add("year_min", spec.yearMin);
  add("year_max", spec.yearMax);
  add("price_min", spec.priceMin);
  add("price_max", spec.priceMax);
  add("miles_max", spec.mileageMax);
  if (spec.location?.label) {
    add("town", spec.location.label);
    add("radius", spec.radiusMiles);
  }
  addAll("paint", spec.paintCodes);
  addAll("wheels", spec.wheelCodes);
  addAll("uph", spec.upholsteryCodes);
  addAll("must", spec.mustHave);
  addAll("nice", spec.niceToHave);
  if (spec.allOptions) add("all", "1");
  add("near", spec.maxMissing);
  return q;
}

export function searchHref(spec: SearchSpec): string {
  const q = specToSearchParams(spec).toString();
  return q ? `/search?${q}` : "/search";
}
