/**
 * The structured search spec. This is the single shape that the search page, saved searches,
 * alerts and the AI parser all produce/consume. Validated with Zod so that anything coming
 * from a URL, a form or an AI model is checked before it reaches the matcher.
 */
import { z } from "zod";

/**
 * An option requirement is either a manufacturer option code for the spec's make (e.g. "494"),
 * or a cross-brand feature key prefixed with "feature:" (e.g. "feature:heated_front_seats"),
 * which resolves to every code with that feature for the car's make.
 */
export const optionRefSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^(feature:[a-z0-9_]+|[A-Za-z0-9]{1,8})$/, "Not an option code or feature key");

export const searchSpecSchema = z.object({
  make: z.string().trim().min(1).max(40).optional(),
  models: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  generations: z.array(z.string().trim().min(1).max(20)).max(20).optional(),
  bodies: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  fuels: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  transmissions: z.array(z.string().trim().min(1).max(30)).max(5).optional(),
  drivetrains: z.array(z.string().trim().min(1).max(10)).max(5).optional(),
  yearMin: z.number().int().min(1950).max(2100).optional(),
  yearMax: z.number().int().min(1950).max(2100).optional(),
  priceMin: z.number().int().min(0).optional(),
  priceMax: z.number().int().min(0).optional(),
  mileageMax: z.number().int().min(0).optional(),
  /** Search centre and radius. */
  location: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      label: z.string().max(80).optional(),
    })
    .optional(),
  radiusMiles: z.number().int().min(1).max(1000).optional(),
  /** Acceptable paint codes — the car must have ONE of these (if any given). */
  paintCodes: z.array(optionRefSchema).max(30).optional(),
  /** Acceptable wheel codes — the car must have ONE of these (if any given). */
  wheelCodes: z.array(optionRefSchema).max(30).optional(),
  /** Acceptable upholstery codes — the car must have ONE of these (if any given). */
  upholsteryCodes: z.array(optionRefSchema).max(30).optional(),
  /** The car must have ALL of these (after pack expansion). */
  mustHave: z.array(optionRefSchema).max(60).default([]),
  /** Scored: the more of these, the higher the score. */
  niceToHave: z.array(optionRefSchema).max(200).default([]),
  /** "I want all the options": every non-exclusive option for the model becomes a nice-to-have. */
  allOptions: z.boolean().optional(),
  /** Near misses: also return cars missing up to this many must-haves. */
  maxMissing: z.number().int().min(0).max(10).optional(),
});

export type SearchSpec = z.infer<typeof searchSpecSchema>;
export type SearchSpecInput = z.input<typeof searchSpecSchema>;

export function parseSpec(input: unknown): SearchSpec {
  return searchSpecSchema.parse(input);
}

export function emptySpec(): SearchSpec {
  return searchSpecSchema.parse({});
}
