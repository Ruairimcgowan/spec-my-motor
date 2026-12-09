/**
 * The heart of SpecMyMotor: deterministic matching and scoring. Pure functions, no I/O.
 *
 * 1. Hard filters: make, model, generation, year, price, mileage, distance, status = live.
 * 2. Must-haves: the car must have all of them (after pack expansion). Paint/wheels/upholstery
 *    choices count as must-haves ("any one of these").
 * 3. Score: confidence-weighted share of nice-to-haves present (build sheet = 1.0,
 *    "mentioned by seller" ≈ 0.7, photo inference lower).
 * 4. Near misses: cars missing up to `maxMissing` must-haves, listing exactly what's missing.
 * 5. "All the options": every non-exclusive option for the model becomes a nice-to-have.
 */
import type { SearchSpec } from "@/lib/spec";
import type { CatalogIndex } from "./catalog";
import { distanceMiles } from "./geo";
import type {
  Candidate,
  MatchResult,
  PresentOption,
  Requirement,
  RequirementResult,
  VehicleOption,
} from "./types";

/** Below this confidence an option is not counted as present at all. */
export const MIN_PRESENT_CONFIDENCE = 0.5;

const SOURCE_RANK: Record<VehicleOption["source"], number> = {
  build_sheet: 4,
  trim_standard: 3,
  listing_text: 2,
  photo_ai: 1,
};

function better(a: PresentOption, b: PresentOption | undefined): boolean {
  if (!b) return true;
  if (a.confidence !== b.confidence) return a.confidence > b.confidence;
  if (SOURCE_RANK[a.source] !== SOURCE_RANK[b.source])
    return SOURCE_RANK[a.source] > SOURCE_RANK[b.source];
  // Prefer direct evidence over "via pack".
  return a.viaPack === null && b.viaPack !== null;
}

/**
 * The car's options after expansion: if a car has a pack, it has everything in the pack, and if
 * it has an option that includes others (Active Parking Assist includes the parking sensors), it
 * has those too, with the same source and confidence. `viaPack` names the outermost option they
 * came with. Where an option has several pieces of evidence (e.g. build sheet and listing text)
 * the strongest wins.
 */
export function expandOptions(
  make: string,
  options: VehicleOption[],
  catalog: CatalogIndex,
): Map<string, PresentOption> {
  const present = new Map<string, PresentOption>();
  const put = (p: PresentOption) => {
    const k = p.code.toUpperCase();
    if (better(p, present.get(k))) present.set(k, p);
  };
  for (const o of options) {
    put({ code: o.code, source: o.source, confidence: o.confidence, viaPack: null });
    const seen = new Set([o.code.toUpperCase()]);
    const walk = (code: string) => {
      for (const inner of catalog.get(make, code)?.packContents ?? []) {
        if (seen.has(inner.toUpperCase())) continue;
        seen.add(inner.toUpperCase());
        put({ code: inner, source: o.source, confidence: o.confidence, viaPack: o.code });
        walk(inner);
      }
    };
    walk(o.code);
  }
  return present;
}

export function evaluateRequirement(
  req: Requirement,
  present: Map<string, PresentOption>,
): RequirementResult {
  let best: PresentOption | null = null;
  for (const code of req.codes) {
    const p = present.get(code.toUpperCase());
    if (p && (best === null || better(p, best))) best = p;
  }
  if (!best || best.confidence < MIN_PRESENT_CONFIDENCE) {
    return { requirement: req, status: "missing", match: null };
  }
  return {
    requirement: req,
    status: best.source === "build_sheet" ? "confirmed" : "likely",
    match: best,
  };
}

const eq = (a: string | null | undefined, b: string) =>
  (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
const inList = (value: string | null, list: string[] | undefined) =>
  !list || list.length === 0 || list.some((x) => eq(value, x));

/** Hard filters. Returns the names of filters that failed (empty = passes). */
export function failedHardFilters(c: Candidate, spec: SearchSpec): string[] {
  const failed: string[] = [];
  if (c.status !== "live") failed.push("status");
  if (spec.make && !eq(c.make, spec.make)) failed.push("make");
  if (!inList(c.model, spec.models)) failed.push("model");
  if (!inList(c.generation, spec.generations)) failed.push("generation");
  if (!inList(c.body, spec.bodies)) failed.push("body");
  if (!inList(c.fuel, spec.fuels)) failed.push("fuel");
  if (!inList(c.transmission, spec.transmissions)) failed.push("transmission");
  if (!inList(c.drivetrain, spec.drivetrains)) failed.push("drivetrain");
  if (spec.yearMin !== undefined && (c.modelYear === null || c.modelYear < spec.yearMin))
    failed.push("yearMin");
  if (spec.yearMax !== undefined && (c.modelYear === null || c.modelYear > spec.yearMax))
    failed.push("yearMax");
  if (spec.priceMin !== undefined && c.price < spec.priceMin) failed.push("priceMin");
  if (spec.priceMax !== undefined && c.price > spec.priceMax) failed.push("priceMax");
  if (spec.mileageMax !== undefined && c.mileage !== null && c.mileage > spec.mileageMax)
    failed.push("mileageMax");
  if (spec.location && spec.radiusMiles !== undefined) {
    if (c.lat === null || c.lng === null) failed.push("distance");
    else if (distanceMiles(spec.location, { lat: c.lat, lng: c.lng }) > spec.radiusMiles)
      failed.push("distance");
  }
  return failed;
}

/** Build the list of must-have and nice-to-have requirements for one car's make/generation. */
export function buildRequirements(
  spec: SearchSpec,
  make: string,
  generation: string | null,
  catalog: CatalogIndex,
): { mustHave: Requirement[]; niceToHave: Requirement[] } {
  const mustHave: Requirement[] = [];
  if (spec.paintCodes?.length) mustHave.push(catalog.resolveChoice("paint", spec.paintCodes, make));
  if (spec.wheelCodes?.length)
    mustHave.push(catalog.resolveChoice("wheels", spec.wheelCodes, make));
  if (spec.upholsteryCodes?.length)
    mustHave.push(catalog.resolveChoice("upholstery", spec.upholsteryCodes, make));
  const mustRefs = new Set<string>();
  for (const ref of spec.mustHave) {
    if (mustRefs.has(ref)) continue;
    mustRefs.add(ref);
    mustHave.push(catalog.resolve(ref, make));
  }

  const niceRefs: string[] = [...spec.niceToHave];
  const mustCodes = new Set(mustHave.flatMap((r) => r.codes.map((c) => c.toUpperCase())));
  const seen = new Set<string>();
  const niceToHave: Requirement[] = [];
  for (const ref of niceRefs) {
    if (seen.has(ref) || mustRefs.has(ref)) continue;
    seen.add(ref);
    const req = catalog.resolve(ref, make);
    // Skip nice-to-haves already demanded as must-haves (e.g. via a feature) to avoid double counting.
    if (req.codes.length > 0 && req.codes.every((c) => mustCodes.has(c.toUpperCase()))) continue;
    niceToHave.push(req);
  }
  if (spec.allOptions) {
    // Everything else the model offers, skipping what's already asked for.
    const asked = new Set(
      [...mustHave, ...niceToHave].flatMap((r) => r.codes.map((c) => c.toUpperCase())),
    );
    for (const req of catalog.allOptionRequirements(make, generation)) {
      const codes = req.codes.map((c) => c.toUpperCase());
      if (codes.length && codes.every((c) => asked.has(c))) continue;
      codes.forEach((c) => asked.add(c));
      niceToHave.push(req);
    }
  }
  return { mustHave, niceToHave };
}

export function scoreNiceToHaves(results: RequirementResult[]): number {
  if (results.length === 0) return 100;
  const total = results.reduce((sum, r) => sum + (r.match ? r.match.confidence : 0), 0);
  return Math.round((100 * total) / results.length);
}

/** Evaluate one car against one spec. */
export function evaluate(c: Candidate, spec: SearchSpec, catalog: CatalogIndex): MatchResult {
  const failedFilters = failedHardFilters(c, spec);
  const distance =
    spec.location && c.lat !== null && c.lng !== null
      ? Math.round(distanceMiles(spec.location, { lat: c.lat, lng: c.lng }) * 10) / 10
      : null;
  const present = expandOptions(c.make, c.options, catalog);
  const { mustHave, niceToHave } = buildRequirements(spec, c.make, c.generation, catalog);
  const mustResults = mustHave.map((r) => evaluateRequirement(r, present));
  const niceResults = niceToHave.map((r) => evaluateRequirement(r, present));
  const missing = mustResults.filter((r) => r.status === "missing").map((r) => r.requirement);
  const maxMissing = spec.maxMissing ?? 0;
  return {
    listingId: c.listingId,
    passesFilters: failedFilters.length === 0,
    failedFilters,
    distanceMiles: distance,
    mustHave: mustResults,
    niceToHave: niceResults,
    missing,
    isFullMatch: missing.length === 0,
    isNearMiss: missing.length > 0 && missing.length <= maxMissing,
    score: scoreNiceToHaves(niceResults),
  };
}

export type RankedResult = MatchResult & { price: number };

/**
 * Run a spec over many cars: keep those passing hard filters that are full matches or near
 * misses, ordered with full matches first (best score, then most certain, then cheapest), then
 * near misses (fewest missing, best score, cheapest).
 */
export function matchAll(
  candidates: Candidate[],
  spec: SearchSpec,
  catalog: CatalogIndex,
): { matches: RankedResult[]; nearMisses: RankedResult[] } {
  const matches: RankedResult[] = [];
  const nearMisses: RankedResult[] = [];
  for (const c of candidates) {
    const r = evaluate(c, spec, catalog);
    if (!r.passesFilters) continue;
    if (r.isFullMatch) matches.push({ ...r, price: c.price });
    else if (r.isNearMiss) nearMisses.push({ ...r, price: c.price });
  }
  const likely = (r: MatchResult) => r.mustHave.filter((m) => m.status === "likely").length;
  // Best score first; on a tie, cars confirmed by a build sheet before "likely" ones; then cheapest.
  matches.sort(
    (a, b) =>
      b.score - a.score || likely(a) - likely(b) || a.price - b.price || a.listingId - b.listingId,
  );
  nearMisses.sort(
    (a, b) =>
      a.missing.length - b.missing.length ||
      b.score - a.score ||
      a.price - b.price ||
      a.listingId - b.listingId,
  );
  return { matches, nearMisses };
}
