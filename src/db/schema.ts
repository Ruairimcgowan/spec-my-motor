/**
 * Database schema (Drizzle ORM). One file so the whole data model is readable in one place.
 *
 * Conventions:
 * - Money is stored in whole pounds for listings (dealers advertise in pounds) and in pence for
 *   API spend tracking (small amounts).
 * - Every timestamp is `timestamptz` (stored in UTC).
 * - Option codes are the manufacturer's own codes (BMW "SA" codes, Audi "PR" codes), always
 *   scoped by `make`, and mapped to names via `option_catalog`.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { SearchSpec } from "@/lib/spec";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();

// ---------------------------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------------------------

export const feedTypeEnum = pgEnum("feed_type", ["csv", "xml", "json", "manual"]);
export const listingSourceEnum = pgEnum("listing_source", ["seed", "dealer_feed", "manual"]);
export const listingStatusEnum = pgEnum("listing_status", ["live", "sold", "removed"]);
export const optionSourceEnum = pgEnum("option_source", [
  "build_sheet", // decoded from the manufacturer's build data — fact
  "trim_standard", // standard on the car's trim line — near-fact
  "listing_text", // mentioned in the dealer's description — "mentioned by seller"
  "photo_ai", // inferred from photos — "likely"
]);
export const optionCategoryEnum = pgEnum("option_category", [
  "pack",
  "paint",
  "wheels",
  "upholstery",
  "trim", // interior trim finishers
  "seats",
  "comfort",
  "tech",
  "audio",
  "safety",
  "driver_assistance",
  "lighting",
  "exterior",
  "performance",
  "other",
]);
export const alertFrequencyEnum = pgEnum("alert_frequency", ["instant", "daily"]);
export const jobStatusEnum = pgEnum("job_status", ["pending", "running", "done", "failed"]);

// ---------------------------------------------------------------------------------------------
// Users and sessions (email magic link)
// ---------------------------------------------------------------------------------------------

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  createdAt: createdAt(),
  lastLoginAt: ts("last_login_at"),
});

/** One-time login links. Only a hash of the token is stored. */
export const loginTokens = pgTable("login_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  redirectTo: text("redirect_to"),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: createdAt(),
});

/** Logged-in sessions. The cookie holds a random token; only its hash is stored. */
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------------------------------------
// Dealers and listings
// ---------------------------------------------------------------------------------------------

export const dealers = pgTable("dealers", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  town: text("town"),
  postcode: text("postcode"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  website: text("website"),
  phone: text("phone"),
  /** Business contact email only — never a private individual's. */
  email: text("email"),
  feedType: feedTypeEnum("feed_type").notNull().default("manual"),
  feedUrl: text("feed_url"),
  /** Per-dealer field mapping for the feed importer (see src/lib/ingest/mapping.ts). */
  feedMapping: jsonb("feed_mapping").$type<Record<string, unknown>>(),
  /** We only ingest dealers who agreed. Null = no consent = never ingested. */
  consentGivenAt: ts("consent_given_at"),
  consentNotes: text("consent_notes"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
});

/** One row per physical car, keyed by VIN and/or registration (VRM). */
export const vehicles = pgTable(
  "vehicles",
  {
    id: serial("id").primaryKey(),
    vin: text("vin").unique(),
    vrm: text("vrm").unique(),
    make: text("make").notNull(),
    model: text("model").notNull(), // e.g. "3 Series", "M3", "A4"
    generation: text("generation"), // e.g. "G20", "G80", "B9"
    body: text("body"), // "Saloon", "Touring", "Avant"
    trim: text("trim"), // "M Sport", "Competition", "S line"
    variant: text("variant"), // "330e", "M3 Competition xDrive", "40 TFSI quattro"
    engine: text("engine"),
    fuel: text("fuel"), // "Petrol", "Diesel", "Plug-in hybrid"
    powerPs: integer("power_ps"),
    transmission: text("transmission"), // "Automatic", "Manual"
    drivetrain: text("drivetrain"), // "RWD", "AWD"
    modelYear: smallint("model_year"),
    firstRegistered: date("first_registered"),
    paintCode: text("paint_code"),
    paintName: text("paint_name"),
    interiorCode: text("interior_code"),
    interiorName: text("interior_name"),
    wheelCode: text("wheel_code"),
    wheelName: text("wheel_name"),
    decodedAt: ts("decoded_at"),
    decodeProvider: text("decode_provider"),
    createdAt: createdAt(),
  },
  (t) => [index("vehicles_make_model_idx").on(t.make, t.model, t.generation)],
);

export const listings = pgTable(
  "listings",
  {
    id: serial("id").primaryKey(),
    dealerId: integer("dealer_id")
      .notNull()
      .references(() => dealers.id, { onDelete: "cascade" }),
    vehicleId: integer("vehicle_id").references(() => vehicles.id, { onDelete: "set null" }),
    source: listingSourceEnum("source").notNull(),
    /** The dealer's own stock ID (unique per dealer + source). */
    sourceRef: text("source_ref").notNull(),
    url: text("url"),
    price: integer("price").notNull(), // whole pounds
    mileage: integer("mileage"),
    vrm: text("vrm"),
    vin: text("vin"),
    title: text("title").notNull(),
    description: text("description"),
    photoUrls: text("photo_urls")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: listingStatusEnum("status").notNull().default("live"),
    /** Consecutive feed runs this listing was missing from. 2 = marked removed. */
    missedRuns: smallint("missed_runs").notNull().default(0),
    firstSeenAt: ts("first_seen_at").notNull().defaultNow(),
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
    statusChangedAt: ts("status_changed_at"),
  },
  (t) => [
    uniqueIndex("listings_source_ref_idx").on(t.dealerId, t.source, t.sourceRef),
    index("listings_status_idx").on(t.status),
    index("listings_vehicle_idx").on(t.vehicleId),
  ],
);

// ---------------------------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------------------------

/** The dictionary of factory options per brand. */
export const optionCatalog = pgTable(
  "option_catalog",
  {
    id: serial("id").primaryKey(),
    make: text("make").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    category: optionCategoryEnum("category").notNull(),
    isPack: boolean("is_pack").notNull().default(false),
    /** Codes included in a pack (same make). */
    packContents: text("pack_contents")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Generations this option applies to (e.g. {G20,G80}). Empty = all of this make. */
    appliesTo: text("applies_to")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /**
     * Mutually exclusive choice group: a car has at most one option per group ("paint",
     * "wheels", "upholstery", "seats"...). "All the options" skips these — the user picks one.
     */
    exclusiveGroup: text("exclusive_group"),
    /** Cross-brand feature key, e.g. "heated_front_seats", used for plain-English search. */
    feature: text("feature"),
    /** Approximate display colour for paint swatches (UI only). */
    swatchHex: text("swatch_hex"),
    /** Plain-English explanation shown when hovering over the option (UI only). */
    description: text("description"),
    /** Alternatives a car has one of (e.g. headlight types), and which is better: see matching. */
    alternativeGroup: text("alternative_group"),
    alternativeRank: integer("alternative_rank"),
    /** Where the code/name was verified, and whether it was. */
    verified: boolean("verified").notNull().default(false),
    sourceNote: text("source_note"),
  },
  (t) => [uniqueIndex("option_catalog_make_code_idx").on(t.make, t.code)],
);

/** Options that are standard on a trim line (used when there's no build sheet). */
export const trimStandardOptions = pgTable(
  "trim_standard_options",
  {
    make: text("make").notNull(),
    generation: text("generation").notNull(),
    trim: text("trim").notNull(),
    optionCode: text("option_code").notNull(),
  },
  (t) => [primaryKey({ columns: [t.make, t.generation, t.trim, t.optionCode] })],
);

export const vehicleOptions = pgTable(
  "vehicle_options",
  {
    vehicleId: integer("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "cascade" }),
    optionCode: text("option_code").notNull(),
    source: optionSourceEnum("source").notNull(),
    /** 0–1. Build sheet = 1. */
    confidence: real("confidence").notNull(),
    /** Short evidence, e.g. the sentence from the listing text that mentioned it. */
    evidence: text("evidence"),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.vehicleId, t.optionCode, t.source] }),
    index("vehicle_options_code_idx").on(t.optionCode),
  ],
);

// ---------------------------------------------------------------------------------------------
// Saved searches and alerts
// ---------------------------------------------------------------------------------------------

export const savedSearches = pgTable("saved_searches", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  naturalLanguageText: text("natural_language_text"),
  spec: jsonb("spec").$type<SearchSpec>().notNull(),
  /** Minimum score (0–100) for a full match to trigger an alert. */
  minScore: smallint("min_score").notNull().default(0),
  alertChannel: text("alert_channel").notNull().default("email"),
  alertFrequency: alertFrequencyEnum("alert_frequency").notNull().default("instant"),
  /** Also alert on near misses (missing up to spec.maxMissing must-haves). */
  includeNearMisses: boolean("include_near_misses").notNull().default(true),
  active: boolean("active").notNull().default(true),
  lastDigestAt: ts("last_digest_at"),
  createdAt: createdAt(),
});

export const alertMatches = pgTable(
  "alert_matches",
  {
    id: serial("id").primaryKey(),
    savedSearchId: integer("saved_search_id")
      .notNull()
      .references(() => savedSearches.id, { onDelete: "cascade" }),
    listingId: integer("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    score: smallint("score").notNull(),
    isNearMiss: boolean("is_near_miss").notNull().default(false),
    missingOptions: text("missing_options")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: createdAt(),
    notifiedAt: ts("notified_at"),
    /** The price when we last told the buyer about this car (whole pounds). */
    notifiedPrice: integer("notified_price"),
    /** Set when this is a price-drop alert: what the car cost last time they heard about it. */
    previousPrice: integer("previous_price"),
  },
  (t) => [uniqueIndex("alert_matches_search_listing_idx").on(t.savedSearchId, t.listingId)],
);

// ---------------------------------------------------------------------------------------------
// Paid API plumbing: decode cache, spend tracking, AI cache
// ---------------------------------------------------------------------------------------------

/** Never pay twice for the same car: provider responses are kept (see src/lib/decode). */
export const decodeCache = pgTable(
  "decode_cache",
  {
    id: serial("id").primaryKey(),
    provider: text("provider").notNull(),
    /** "vin:WBA..." or "vrm:AB12CDE" */
    lookupKey: text("lookup_key").notNull(),
    response: jsonb("response").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("decode_cache_key_idx").on(t.provider, t.lookupKey)],
);

export const apiUsage = pgTable(
  "api_usage",
  {
    id: serial("id").primaryKey(),
    provider: text("provider").notNull(), // "mock", "oneauto", "anthropic"
    kind: text("kind").notNull(), // "decode", "ai_parse", "ai_extract", "ai_vision", "ai_chat"
    ref: text("ref"), // VIN/VRM or cache key
    /** Pence, with decimals: a cheap AI call costs a fraction of a penny. */
    costPence: doublePrecision("cost_pence").notNull().default(0),
    success: boolean("success").notNull(),
    error: text("error"),
    meta: jsonb("meta"),
    createdAt: createdAt(),
  },
  (t) => [index("api_usage_created_idx").on(t.createdAt)],
);

export const aiCache = pgTable("ai_cache", {
  cacheKey: text("cache_key").primaryKey(), // sha256 of kind + model + input
  kind: text("kind").notNull(),
  model: text("model").notNull(),
  output: jsonb("output").notNull(),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------------------------------------
// Background jobs, feed runs, email outbox, analytics
// ---------------------------------------------------------------------------------------------

export const jobs = pgTable(
  "jobs",
  {
    id: serial("id").primaryKey(),
    type: text("type").notNull(), // "decode_vehicle", "match_listing", "extract_listing_text"...
    payload: jsonb("payload").notNull(),
    status: jobStatusEnum("status").notNull().default("pending"),
    attempts: smallint("attempts").notNull().default(0),
    runAfter: ts("run_after").notNull().defaultNow(),
    lastError: text("last_error"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("jobs_pending_idx").on(t.status, t.runAfter)],
);

export const feedRuns = pgTable("feed_runs", {
  id: serial("id").primaryKey(),
  dealerId: integer("dealer_id")
    .notNull()
    .references(() => dealers.id, { onDelete: "cascade" }),
  startedAt: ts("started_at").notNull().defaultNow(),
  finishedAt: ts("finished_at"),
  stats: jsonb("stats").$type<Record<string, number>>(),
  error: text("error"),
});

export const emailOutbox = pgTable("email_outbox", {
  id: serial("id").primaryKey(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  html: text("html").notNull(),
  text: text("text").notNull(),
  provider: text("provider").notNull(),
  providerMessageId: text("provider_message_id"),
  sentAt: ts("sent_at"),
  error: text("error"),
  createdAt: createdAt(),
});

/** First-party analytics. No third-party trackers, no IPs stored. */
export const events = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(), // "search", "saved_search_created", "alert_sent", "dealer_click"...
    userId: uuid("user_id"),
    path: text("path"),
    props: jsonb("props"),
    createdAt: createdAt(),
  },
  (t) => [index("events_name_created_idx").on(t.name, t.createdAt)],
);

// ---------------------------------------------------------------------------------------------
// Shortlist: adverts a user found elsewhere and pasted in. Private to that user, never searchable.
// ---------------------------------------------------------------------------------------------

export const foundCarStatusEnum = pgEnum("found_car_status", [
  "considering",
  "viewed",
  "rejected",
  "gone",
]);

export const foundCars = pgTable(
  "found_cars",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Link back to the advert. We store it, we never fetch it. */
    url: text("url"),
    title: text("title").notNull(),
    make: text("make").notNull(),
    model: text("model").notNull(),
    generation: text("generation"),
    variant: text("variant"),
    body: text("body"),
    fuel: text("fuel"),
    transmission: text("transmission"),
    modelYear: smallint("model_year"),
    vrm: text("vrm"),
    vin: text("vin"),
    price: integer("price").notNull(), // whole pounds, the latest
    mileage: integer("mileage"),
    /** What the user pasted, with phone numbers, emails and full postcodes taken out. */
    advertText: text("advert_text").notNull().default(""),
    /** Same evidence rules as everywhere: each option keeps its source and confidence. */
    options: jsonb("options").$type<FoundOption[]>().notNull().default([]),
    status: foundCarStatusEnum("status").notNull().default("considering"),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("found_cars_user_idx").on(t.userId)],
);

export type FoundOption = {
  code: string;
  source: "build_sheet" | "listing_text";
  confidence: number;
  evidence?: string | null;
};

/** Every price the user has recorded for a shortlisted car. */
export const foundCarPrices = pgTable(
  "found_car_prices",
  {
    id: serial("id").primaryKey(),
    foundCarId: integer("found_car_id")
      .notNull()
      .references(() => foundCars.id, { onDelete: "cascade" }),
    price: integer("price").notNull(),
    seenAt: ts("seen_at").notNull().defaultNow(),
  },
  (t) => [index("found_car_prices_car_idx").on(t.foundCarId)],
);
