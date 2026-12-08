/**
 * Filling gaps for cars without a build sheet:
 *
 * 1. Listing text → options. The rule-based extractor always runs; with AI on, Claude also
 *    reads the dealer's description and returns option codes, each with the exact words that
 *    support it. We keep a code only if it's in our catalogue for that make AND the quoted words
 *    really appear in the description (so nothing can be invented). Stored as "listing_text"
 *    ("Mentioned by seller"), confidence 0.7.
 *
 * 2. Photos → options, only for cars with no VIN or registration to decode. Claude looks at up
 *    to 4 photos for things you can see (paint, wheels, sunroof, carbon trim…). Stored as
 *    "photo_ai" with low confidence (0.5–0.6) and always shown as "Likely (from photos)".
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { config } from "@/lib/config";
import {
  extractOptionsFromText,
  LISTING_TEXT_CONFIDENCE,
  type TextOption,
} from "@/lib/extract/text-options";
import { enqueue } from "@/lib/jobs";
import { rematchVehicle, setVehicleOptions } from "@/lib/listings";
import type { CatalogOption } from "@/lib/matching";
import { loadCatalogRows } from "@/lib/search";
import { aiEnabled, runStructured } from "./index";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9&'+/]+/g, " ")
    .trim();

function catalogFor(catalog: CatalogOption[], make: string, generation: string | null) {
  return catalog.filter(
    (c) =>
      c.make === make &&
      (!generation || c.appliesTo.length === 0 || c.appliesTo.includes(generation)),
  );
}

// ---------------------------------------------------------------------------------------------
// Listing text
// ---------------------------------------------------------------------------------------------

export const textExtractionSchema = z.object({
  options: z.array(z.object({ code: z.string(), quote: z.string() })),
});

const TEXT_SYSTEM = `You read a used-car dealer's advert and list the factory options it says the car has.

Use only codes from the catalogue given with the advert. For each option, copy the exact words from the advert that mention it into "quote" (a short phrase, word for word). Leave out options the advert says the car does NOT have, options it only hints at, and anything not in the catalogue. Paint colours, wheels and upholstery count as options when the catalogue lists them. If nothing matches, return an empty list.`;

/** Keep only AI answers that are in the catalogue and quoted word-for-word from the text. */
export function verifyTextOptions(
  found: z.infer<typeof textExtractionSchema>["options"],
  text: string,
  allowed: CatalogOption[],
): TextOption[] {
  const haystack = norm(text);
  const out = new Map<string, TextOption>();
  for (const o of found) {
    const entry = allowed.find((c) => c.code.toUpperCase() === o.code.toUpperCase());
    const quote = norm(o.quote);
    if (!entry || quote.length < 2 || !haystack.includes(quote)) continue;
    out.set(entry.code, {
      code: entry.code,
      confidence: LISTING_TEXT_CONFIDENCE,
      evidence: `Description mentions "${o.quote.trim().slice(0, 80)}"`,
    });
  }
  return [...out.values()];
}

/** Read a listing's description into "mentioned by seller" options. Returns the codes stored. */
export async function extractListingText(db: DB, listingId: number) {
  const [row] = await db
    .select({ listing: t.listings, vehicle: t.vehicles })
    .from(t.listings)
    .innerJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .where(eq(t.listings.id, listingId));
  if (!row) return [];
  const { listing, vehicle } = row;
  const text = [listing.title, listing.description].filter(Boolean).join("\n");
  const catalog = catalogFor(await loadCatalogRows(db), vehicle.make, vehicle.generation);
  const car = { make: vehicle.make, generation: vehicle.generation, modelYear: vehicle.modelYear };

  const found = new Map<string, TextOption>();
  for (const o of extractOptionsFromText(text, catalog, car)) found.set(o.code, o);

  if (text.trim() && catalog.length) {
    const ai = await runStructured(
      db,
      "ai_extract",
      {
        model: config.ai.modelFast,
        system: TEXT_SYSTEM,
        content: `Catalogue for this ${vehicle.make} ${vehicle.model} (code, name):\n${catalog
          .map((c) => `${c.code}\t${c.name}`)
          .join("\n")}\n\nAdvert:\n${text.slice(0, 6000)}`,
        schema: textExtractionSchema,
        maxTokens: 2000,
        effort: "low",
      },
      {
        cacheInput: { text, make: vehicle.make, gen: vehicle.generation },
        ref: `listing:${listingId}`,
      },
    );
    if (ai)
      for (const o of verifyTextOptions(ai.output.options, text, catalog))
        if (!found.has(o.code)) found.set(o.code, o);
  }

  const before = await db
    .select({ code: t.vehicleOptions.optionCode })
    .from(t.vehicleOptions)
    .where(
      and(eq(t.vehicleOptions.vehicleId, vehicle.id), eq(t.vehicleOptions.source, "listing_text")),
    );
  const options = [...found.values()];
  await setVehicleOptions(
    db,
    vehicle.id,
    "listing_text",
    options.map((o) => ({ ...o, source: "listing_text" as const })),
  );
  if (
    before
      .map((b) => b.code)
      .sort()
      .join() !==
    options
      .map((o) => o.code)
      .sort()
      .join()
  )
    await rematchVehicle(db, vehicle.id);
  return options.map((o) => o.code);
}

// ---------------------------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------------------------

/** Categories you can actually judge from photos. */
const VISIBLE = ["paint", "wheels", "exterior", "lighting", "seats", "upholstery", "trim"];
const VISIBLE_CODES = new Set(["403", "3FU", "6U3", "9S8"]); // sunroofs and big screens

export const photoSchema = z.object({
  options: z.array(
    z.object({
      code: z.string(),
      /** 0–1: how sure the model is that this is visible in the photos. */
      confidence: z.number(),
      seen: z.string(),
    }),
  ),
});

const PHOTO_SYSTEM = `You look at photos of a used car and say which factory options are clearly visible.

Use only codes from the candidate list given with the photos. For each, give your confidence from 0 to 1 and say briefly what you can see (e.g. "carbon bucket seats in photo 3"). Only list things you can actually see; leave out anything you'd be guessing. Similar-looking options (e.g. two wheel designs) need a confident view to tell apart.`;

/** Turn the model's confidence into a stored one: never above 0.6, never presented as fact. */
export function photoConfidence(modelConfidence: number) {
  if (!(modelConfidence >= 0.6)) return null;
  return Math.round((0.5 + ((Math.min(1, modelConfidence) - 0.6) / 0.4) * 0.1) * 100) / 100;
}

export async function inferFromPhotos(db: DB, listingId: number) {
  const [row] = await db
    .select({ listing: t.listings, vehicle: t.vehicles })
    .from(t.listings)
    .innerJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .where(eq(t.listings.id, listingId));
  if (!row) return [];
  const { listing, vehicle } = row;
  // Decoding is far better than guessing: only use photos when there's nothing to decode.
  if (vehicle.vin || vehicle.vrm || vehicle.decodedAt) return [];
  const photos = listing.photoUrls.filter((u) => u.startsWith("https://")).slice(0, 4);
  if (!photos.length) return [];
  const candidates = catalogFor(await loadCatalogRows(db), vehicle.make, vehicle.generation).filter(
    (c) => !c.isPack && (VISIBLE.includes(c.category) || VISIBLE_CODES.has(c.code)),
  );
  if (!candidates.length) return [];

  const ai = await runStructured(
    db,
    "ai_vision",
    {
      model: config.ai.modelVision,
      system: PHOTO_SYSTEM,
      content: [
        ...photos.map((url) => ({ type: "image" as const, source: { type: "url" as const, url } })),
        {
          type: "text" as const,
          text: `Car: ${vehicle.make} ${vehicle.model} ${vehicle.generation ?? ""}\nCandidates (code, name):\n${candidates
            .map((c) => `${c.code}\t${c.name}`)
            .join("\n")}`,
        },
      ],
      schema: photoSchema,
      maxTokens: 2000,
      effort: "low",
    },
    {
      cacheInput: { photos, make: vehicle.make, gen: vehicle.generation },
      ref: `listing:${listingId}`,
    },
  );
  if (!ai) return [];

  const options = ai.output.options
    .map((o) => {
      const entry = candidates.find((c) => c.code.toUpperCase() === o.code.toUpperCase());
      const confidence = photoConfidence(o.confidence);
      return entry && confidence
        ? {
            code: entry.code,
            source: "photo_ai" as const,
            confidence,
            evidence: `Photo: ${o.seen.slice(0, 100)}`,
          }
        : null;
    })
    .filter((o): o is NonNullable<typeof o> => !!o);
  await setVehicleOptions(db, vehicle.id, "photo_ai", options);
  await rematchVehicle(db, vehicle.id);
  return options.map((o) => o.code);
}

// ---------------------------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------------------------

/** After a listing is created or changed: queue the AI gap-filling that applies (AI on only). */
export async function queueAiGapFilling(db: DB, listingId: number) {
  if (!aiEnabled()) return { text: false, photos: false };
  const [row] = await db
    .select({ listing: t.listings, vehicle: t.vehicles })
    .from(t.listings)
    .innerJoin(t.vehicles, eq(t.vehicles.id, t.listings.vehicleId))
    .where(eq(t.listings.id, listingId));
  if (!row || row.vehicle.decodedAt) return { text: false, photos: false };
  const text = !!row.listing.description;
  const photos = !row.vehicle.vin && !row.vehicle.vrm && row.listing.photoUrls.length > 0;
  if (text) await enqueue(db, "extract_listing_text", { listingId });
  if (photos) await enqueue(db, "infer_from_photos", { listingId });
  return { text, photos };
}
