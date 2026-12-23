/**
 * Per-dealer field mapping: which column/element in a dealer's feed holds the price, the
 * registration, and so on. Stored on the dealer (`dealers.feed_mapping`) and edited in the admin
 * area. Fields not mapped explicitly are found by common names ("Price", "price", "Reg"...).
 */
import { z } from "zod";
import type { RawRecord } from "./parse";

export const FEED_FIELDS = [
  "sourceRef",
  "vin",
  "vrm",
  "make",
  "model",
  "variant",
  "trim",
  "body",
  "fuel",
  "transmission",
  "year",
  "firstRegistered",
  "price",
  "mileage",
  "colour",
  "title",
  "description",
  "options",
  "photos",
  "url",
  "status",
] as const;
export type FeedField = (typeof FEED_FIELDS)[number];

export const feedMappingSchema = z.object({
  /** For XML/JSON: dot path to the list of cars, e.g. "stock.vehicle". */
  listPath: z.string().optional(),
  /** Our field → the dealer's column/element name. */
  fields: z.partialRecord(z.enum(FEED_FIELDS), z.string()).default({}),
  /** How lists inside one field are separated (options, photos). Default: "|" or ";" or ",". */
  listSeparator: z.string().optional(),
  /** Used when the feed has no make column (single-brand dealers). */
  defaultMake: z.string().optional(),
});
export type FeedMapping = z.infer<typeof feedMappingSchema>;

/** Common names for each field, tried (case-insensitively) when there's no explicit mapping. */
const ALIASES: Record<FeedField, string[]> = {
  sourceRef: [
    "stock_id",
    "stockid",
    "stock_number",
    "stockno",
    "stock_ref",
    "id",
    "ref",
    "reference",
  ],
  vin: ["vin", "chassis", "chassis_number", "vehicle_identification_number"],
  vrm: ["vrm", "reg", "registration", "reg_number", "registration_number", "plate", "numberplate"],
  make: ["make", "manufacturer", "brand"],
  model: ["model", "model_name", "range"],
  variant: ["variant", "derivative", "version"],
  trim: ["trim", "trim_level", "grade"],
  body: ["body", "body_type", "bodystyle", "body_style"],
  fuel: ["fuel", "fuel_type", "fueltype"],
  transmission: ["transmission", "gearbox"],
  year: ["year", "model_year", "manufactured_year"],
  firstRegistered: ["first_registered", "registration_date", "reg_date", "date_registered"],
  price: ["price", "retail_price", "asking_price", "sale_price", "price_gbp"],
  mileage: ["mileage", "miles", "odometer"],
  colour: ["colour", "color", "exterior_colour", "paint"],
  title: ["title", "headline", "name", "advert_title"],
  description: ["description", "comments", "advert_text", "notes"],
  options: ["options", "features", "equipment", "extras", "standard_options"],
  photos: ["photos", "images", "image_urls", "pictures", "photo_urls", "images.image"],
  url: ["url", "link", "advert_url", "vehicle_url"],
  status: ["status", "sold", "availability"],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, "_");

export type MappedCar = Partial<Record<FeedField, string>>;

export function mapRecord(rec: RawRecord, mapping: FeedMapping): MappedCar {
  const byNorm = new Map(Object.entries(rec).map(([k, v]) => [norm(k), v]));
  const out: MappedCar = {};
  for (const f of FEED_FIELDS) {
    const explicit = mapping.fields[f];
    const value = explicit
      ? (rec[explicit] ?? byNorm.get(norm(explicit)))
      : ALIASES[f].map((a) => byNorm.get(norm(a))).find((v) => v !== undefined && v !== "");
    if (value !== undefined && value !== "") out[f] = value;
  }
  if (!out.make && mapping.defaultMake) out.make = mapping.defaultMake;
  // A yes/no column called "sold" means something different from "availability: yes".
  if (out.status && /^(true|yes|y|1)$/i.test(out.status.trim())) {
    const column = mapping.fields.status ?? ALIASES.status.find((a) => byNorm.get(norm(a)));
    if (column && /sold/i.test(column)) out.status = "sold";
  }
  return out;
}

export function splitList(value: string | undefined, sep?: string): string[] {
  if (!value) return [];
  const separator = sep ?? (value.includes("|") ? "|" : value.includes(";") ? ";" : ",");
  return value
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** "£23,995" → 23995; "23995.00" → 23995. */
export function parseMoney(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number.parseFloat(v.replace(/[£,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export function parseIntLoose(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number.parseInt(v.replace(/[,\s]|miles?/gi, ""), 10);
  return Number.isFinite(n) ? n : null;
}

/** Miles from "45,000", "45k", "45.5k miles" or "30,000 km" (converted). */
export function parseMileage(v: string | undefined): number | null {
  const m = v
    ?.toLowerCase()
    .match(/(\d[\d,\s]*(?:\.\d+)?)\s*(k(?!m)|thousand)?\s*(km|kms|kilomet)?/);
  if (!m) return null;
  let n = Number.parseFloat(m[1].replace(/[,\s]/g, ""));
  if (!Number.isFinite(n)) return null;
  if (m[2]) n *= 1000;
  if (m[3]) n *= 0.621371;
  return Math.round(n);
}

/** Accepts 2021-03-01, 01/03/2021 (UK order) or just a year. Returns YYYY-MM-DD or null. */
export function parseUkDate(v: string | undefined): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/**
 * What a feed's status means. "Sold STC" is sold. "Reserved", "under offer" and "deposit taken"
 * take the car off the site, and it comes back by itself if the feed later shows it as available.
 */
export function parseStatus(v: string | undefined): "live" | "sold" | "removed" {
  const s = (v ?? "").trim().toLowerCase();
  if (/\b(not|un)[\s-]?(sold|reserved)\b/.test(s)) return "live";
  if (/\bsold\b/.test(s)) return "sold";
  if (/\b(reserved|under offer|deposit|on hold|unavailable|not available)\b/.test(s))
    return "removed";
  return "live";
}
