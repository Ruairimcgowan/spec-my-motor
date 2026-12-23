/**
 * Plain-English search: "Black Sapphire M3 with carbon buckets under £70k" → SearchSpec.
 *
 * With AI on, Claude reads the request and picks values from fixed lists we give it (option
 * codes from our catalogue, towns, body styles…). Its answer is then checked here: anything not
 * on those lists is dropped and reported back to the user. With AI off, over budget or failing,
 * the rule-based parser (./rules.ts) does the job instead. Either way the result is only a
 * search spec — whether a car matches is decided by the deterministic matcher.
 */
import { z } from "zod";
import type { DB } from "@/db/client";
import { runStructured } from "@/lib/ai";
import { config } from "@/lib/config";
import { FEATURE_LABELS, type CatalogOption } from "@/lib/matching";
import { NI_TOWNS } from "@/lib/matching/geo";
import { modelsIn } from "@/lib/models";
import { loadCatalogRows, loadModelFacets } from "@/lib/search";
import { searchSpecSchema } from "@/lib/spec";
import { expandPackRefs } from "@/lib/packs";
import { cleanSpec, otherMakeIn, parseQueryRules, type ModelInfo, type ParsedQuery } from "./rules";

export { parseQueryRules, type ParsedQuery } from "./rules";

export const VOCAB = {
  bodies: ["Saloon", "Touring", "Avant", "Hatchback", "Coupe", "Convertible", "SUV"],
  fuels: ["Petrol", "Diesel", "Plug-in hybrid", "Electric"],
  transmissions: ["Automatic", "Manual"],
  drivetrains: ["AWD", "RWD", "FWD"],
};

const KNOWN_MODELS: ModelInfo[] = [
  { make: "BMW", model: "3 Series", generation: "G20" },
  { make: "BMW", model: "M3", generation: "G80" },
  { make: "Audi", model: "A4", generation: "B9" },
  { make: "Audi", model: "S4", generation: "B9" },
];

/** What we ask the model to fill in. Every field is required (null/[] when not mentioned). */
export const aiQuerySchema = z.object({
  make: z.string().nullable(),
  models: z.array(z.string()),
  generations: z.array(z.string()),
  bodies: z.array(z.string()),
  fuels: z.array(z.string()),
  transmissions: z.array(z.string()),
  drivetrains: z.array(z.string()),
  yearMin: z.number().nullable(),
  yearMax: z.number().nullable(),
  priceMin: z.number().nullable(),
  priceMax: z.number().nullable(),
  mileageMax: z.number().nullable(),
  town: z.string().nullable(),
  radiusMiles: z.number().nullable(),
  paintCodes: z.array(z.string()),
  wheelCodes: z.array(z.string()),
  upholsteryCodes: z.array(z.string()),
  mustHave: z.array(z.string()),
  niceToHave: z.array(z.string()),
  allOptions: z.boolean(),
  notUnderstood: z.array(z.string()),
});
export type AiQuery = z.infer<typeof aiQuerySchema>;

export function buildQuerySystemPrompt(catalog: CatalogOption[], models: ModelInfo[]) {
  const lines = catalog.map(
    (c) =>
      `${c.make}\t${c.code}\t${c.category}\t${c.name}${c.appliesTo.length ? `\t(${c.appliesTo.join("/")})` : ""}${c.feature ? `\tfeature:${c.feature}` : ""}`,
  );
  return `You turn a used-car buyer's request into search filters for SpecMyMotor, a Northern Ireland used-car search by exact factory specification.

Fill in every field of the output. Use null or [] for anything the buyer didn't mention. Only use values from the lists below; never invent option codes. If part of the request can't be expressed with these lists, put the buyer's words in notUnderstood.

Rules:
- make: one of ${[...new Set(models.map((m) => m.make))].join(", ")}, or null if the buyer didn't say.
- models / generations: from the models list.
- bodies: ${VOCAB.bodies.join(", ")}. "Estate" means Touring (BMW) or Avant (Audi).
- fuels: ${VOCAB.fuels.join(", ")}. transmissions: ${VOCAB.transmissions.join(", ")}. drivetrains: ${VOCAB.drivetrains.join(", ")} (xDrive and quattro are AWD).
- Prices are whole pounds; mileageMax is miles. "21 plate" means 2021.
- town: one of ${NI_TOWNS.map((t) => t.name).join(", ")}; radiusMiles only if they gave a distance.
- paintCodes / wheelCodes / upholsteryCodes: acceptable choices (any one will do), using codes of category paint / wheels / upholstery. A plain colour ("blue") means every paint of that colour for the make.
- mustHave: option codes the buyer requires. niceToHave: options they'd like but don't require ("ideally", "would be nice", "bonus").
- If the make is unknown, use "feature:<name>" references instead of codes, from the feature column.
- A pack code is fine when the buyer names the pack.
- allOptions: true only if they want every option ("fully loaded", "all the options", "top spec").

Models (make, model, generation):
${models.map((m) => `${m.make}\t${m.model}\t${m.generation ?? ""}`).join("\n")}

Option catalogue (make, code, category, name, generations, feature):
${lines.join("\n")}`;
}

/** Check the AI's answer against our lists; drop anything invalid. */
export function aiQueryToSpec(
  q: AiQuery,
  catalog: CatalogOption[],
  models: ModelInfo[],
): ParsedQuery {
  const unmatched = [...q.notUnderstood];
  const makes = [...new Set(models.map((m) => m.make))];
  const make = makes.find((m) => m.toLowerCase() === q.make?.toLowerCase());
  // A make we don't list is kept (so the search honestly finds nothing) rather than dropped.
  const otherMake = !make && q.make?.trim() ? (otherMakeIn(q.make) ?? q.make.trim()) : undefined;
  const inMake = (c: CatalogOption) => !make || c.make === make;
  const keep = (values: string[], allowed: string[]) =>
    values
      .map((v) => allowed.find((a) => a.toLowerCase() === v.toLowerCase()))
      .filter((v): v is string => !!v);
  const codes = (refs: string[], category?: string) =>
    refs.filter((r) => {
      if (!category && r.startsWith("feature:")) return r.slice(8) in FEATURE_LABELS;
      const ok = catalog.some(
        (c) => c.code === r && inMake(c) && (category ? c.category === category : true),
      );
      if (!ok) unmatched.push(`(ignored unknown option ${r})`);
      return ok;
    });
  const town = NI_TOWNS.find((t) => t.name.toLowerCase() === q.town?.toLowerCase());
  const year = (y: number | null) => (y && y >= 1990 && y <= 2100 ? Math.round(y) : undefined);
  const money = (n: number | null) => (n && n > 0 ? Math.round(n) : undefined);
  const nonPaint = (refs: string[]) =>
    refs.filter((r) => {
      const c = catalog.find((x) => x.code === r && inMake(x));
      return !c || !["paint", "wheels", "upholstery"].includes(c.category);
    });

  // A pack means its contents, so cars with them fitted separately match too.
  const { mustHave, niceToHave } = expandPackRefs(
    { mustHave: codes(nonPaint(q.mustHave)), niceToHave: codes(nonPaint(q.niceToHave)) },
    (code) => catalog.find((c) => c.code === code && inMake(c)),
  );
  const raw = {
    make: make ?? otherMake,
    models: keep(
      q.models,
      models.filter((m) => !make || m.make === make).map((m) => m.model),
    ),
    generations: keep(q.generations, models.map((m) => m.generation ?? "").filter(Boolean)),
    bodies: keep(q.bodies, VOCAB.bodies),
    fuels: keep(q.fuels, VOCAB.fuels),
    transmissions: keep(q.transmissions, VOCAB.transmissions),
    drivetrains: keep(q.drivetrains, VOCAB.drivetrains),
    yearMin: year(q.yearMin),
    yearMax: year(q.yearMax),
    priceMin: money(q.priceMin),
    priceMax: money(q.priceMax),
    mileageMax: money(q.mileageMax),
    location: town ? { lat: town.lat, lng: town.lng, label: town.name } : undefined,
    radiusMiles: town
      ? q.radiusMiles && q.radiusMiles > 0
        ? Math.round(q.radiusMiles)
        : 30
      : undefined,
    paintCodes: codes(q.paintCodes, "paint"),
    wheelCodes: codes(q.wheelCodes, "wheels"),
    upholsteryCodes: codes(q.upholsteryCodes, "upholstery"),
    mustHave,
    niceToHave,
    allOptions: q.allOptions || undefined,
    maxMissing: mustHave.length || q.allOptions ? 1 : undefined,
  };
  if (q.town && !town) unmatched.push(q.town);
  return {
    spec: searchSpecSchema.parse(cleanSpec(raw)),
    unmatched: [...new Set(unmatched)].slice(0, 5),
    source: "ai",
  };
}

/** The entry point used by the UI. Never throws for bad input; never needs AI. */
export async function parseQuery(db: DB, text: string): Promise<ParsedQuery> {
  const input = text.trim().slice(0, 500);
  const [catalog, facets] = await Promise.all([loadCatalogRows(db), loadModelFacets(db)]);
  const models = [...KNOWN_MODELS];
  for (const f of facets)
    if (!models.some((m) => m.make === f.make && m.model === f.model))
      models.push({ make: f.make, model: f.model, generation: f.generation });

  if (input) {
    const ai = await runStructured(
      db,
      "ai_parse",
      {
        model: config.ai.modelFast,
        system: buildQuerySystemPrompt(catalog, models),
        content: input,
        schema: aiQuerySchema,
        maxTokens: 4000,
        effort: "low",
      },
      { cacheInput: { input: input.toLowerCase(), catalog: catalog.length }, ref: input },
    );
    if (ai) {
      const parsed = aiQueryToSpec(ai.output, catalog, models);
      // A model outside the lists we gave the AI ("M4") must not widen into "any BMW".
      if (!parsed.spec.models?.length) {
        const named = modelsIn(input, parsed.spec.make);
        const make = parsed.spec.make ?? named[0]?.make;
        const found = [...new Set(named.filter((m) => m.make === make).map((m) => m.model))];
        if (found.length) {
          parsed.spec.make = make;
          parsed.spec.models = found;
        }
      }
      return parsed;
    }
  }
  return parseQueryRules(input, { catalog, models });
}
