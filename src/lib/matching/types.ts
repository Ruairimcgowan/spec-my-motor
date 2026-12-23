/** Plain data types for the matcher. No database or framework code in here. */

export type OptionSource = "build_sheet" | "trim_standard" | "listing_text" | "photo_ai";

export type CatalogOption = {
  make: string;
  code: string;
  name: string;
  category: string;
  isPack: boolean;
  packContents: string[];
  appliesTo: string[];
  exclusiveGroup: string | null;
  feature: string | null;
  /**
   * Options that are alternatives to each other (LED or Laserlight headlights, cruise or adaptive
   * cruise): a car has one of them. "All the options" counts each group once, as its best member
   * (highest rank; members with equal rank are equally good, e.g. carbon buckets or comfort seats).
   */
  alternativeGroup?: string | null;
  alternativeRank?: number | null;
};

/** One option recorded against a car. */
export type VehicleOption = {
  code: string;
  source: OptionSource;
  confidence: number; // 0–1
};

/** A car-for-sale as the matcher sees it. */
export type Candidate = {
  listingId: number;
  make: string;
  model: string;
  generation: string | null;
  body: string | null;
  fuel: string | null;
  transmission: string | null;
  drivetrain: string | null;
  modelYear: number | null;
  price: number;
  mileage: number | null;
  lat: number | null;
  lng: number | null;
  status: "live" | "sold" | "removed";
  options: VehicleOption[];
};

/** How an option is present on a car after pack expansion. */
export type PresentOption = {
  code: string;
  source: OptionSource;
  confidence: number;
  /** Set when the option is present because a pack containing it is present. */
  viaPack: string | null;
};

/** A single requirement: satisfied by ANY of `codes` (e.g. a feature → several codes). */
export type Requirement = {
  ref: string; // what the user asked for: "494", "feature:heated_front_seats", "paint"
  label: string; // human-readable
  codes: string[];
};

export type RequirementResult = {
  requirement: Requirement;
  status: "confirmed" | "likely" | "missing";
  /** Best evidence found (null when missing). */
  match: PresentOption | null;
};

export type MatchResult = {
  listingId: number;
  /** False if a hard filter (price, year, distance…) failed. Such cars are never shown. */
  passesFilters: boolean;
  failedFilters: string[];
  distanceMiles: number | null;
  mustHave: RequirementResult[];
  niceToHave: RequirementResult[];
  missing: Requirement[];
  /** True if every must-have is present (confirmed or likely). */
  isFullMatch: boolean;
  /** True if not a full match but missing ≤ spec.maxMissing must-haves. */
  isNearMiss: boolean;
  /** 0–100: confidence-weighted share of nice-to-haves present (100 when none were asked). */
  score: number;
};
