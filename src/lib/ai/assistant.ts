/**
 * The chat assistant ("/assistant"). Claude answers questions about cars for sale using three
 * read-only tools over our own database:
 *   - search_cars: runs a search spec through the normal deterministic search;
 *   - get_car: one car's build sheet, with each option's evidence label;
 *   - find_options: looks up option codes in the catalogue;
 *   - compare_cars: two to four cars side by side (the options where they differ).
 * It cannot change anything, and whether a car matches is always decided by the matcher — the
 * assistant only chooses the filters and explains the results.
 *
 * The app runs the tool loop itself (a few calls per message, capped), so there's no extra
 * service to host. Each Claude call goes through the daily spend cap.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { DB } from "@/db/client";
import { loadCarDetail } from "@/lib/car-detail";
import { compareCars, MAX_COMPARE } from "@/lib/compare";
import { config } from "@/lib/config";
import { evidenceBadge } from "@/lib/matching";
import { buildQuerySystemPrompt, aiQuerySchema, aiQueryToSpec } from "@/lib/nl";
import type { ModelInfo } from "@/lib/nl/rules";
import { loadCatalogRows, loadModelFacets, runSearch } from "@/lib/search";
import { searchHref } from "@/lib/spec-url";
import { aiBudgetLeft, getAiProvider, recordAiUsage } from "./index";

export type ChatTurn = { role: "user" | "assistant"; text: string };
export type AssistantReply = {
  text: string;
  /** Listing ids the assistant looked at, for showing cards under the reply. */
  listingIds: number[];
  searchHref: string | null;
  /** Set when the assistant compared cars: a link to the same comparison page. */
  compareHref: string | null;
  status: "ok" | "off" | "over_budget" | "refused" | "error";
};

const MAX_TOOL_ROUNDS = 5;
const MAX_HISTORY = 12;

const KNOWN_MODELS: ModelInfo[] = [
  { make: "BMW", model: "3 Series", generation: "G20" },
  { make: "BMW", model: "M3", generation: "G80" },
  { make: "Audi", model: "A4", generation: "B9" },
  { make: "Audi", model: "S4", generation: "B9" },
];

const filterProps = z.toJSONSchema(aiQuerySchema) as {
  properties: Record<string, unknown>;
  required: string[];
};

export const ASSISTANT_TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "search_cars",
    description:
      "Search cars for sale with filters. Returns the best matches (with a score and which must-have options are confirmed by a build sheet or only likely) and near misses (with what they're missing). Use null or [] for filters the buyer didn't mention.",
    input_schema: {
      type: "object",
      properties: filterProps.properties,
      required: filterProps.required,
    } as Anthropic.Beta.BetaTool.InputSchema,
  },
  {
    name: "get_car",
    description:
      "Get one car's details and full option list. Each option says whether it is confirmed by the factory build sheet, standard on the trim, mentioned by the seller, or likely from photos.",
    input_schema: {
      type: "object",
      properties: { listingId: { type: "integer", description: "The car's listing id" } },
      required: ["listingId"],
    },
  },
  {
    name: "compare_cars",
    description:
      "Compare 2 to 4 cars side by side: price, mileage, year, colour, and the options where they differ (with each car's evidence). Options all of them share are listed once.",
    input_schema: {
      type: "object",
      properties: {
        listingIds: {
          type: "array",
          items: { type: "integer" },
          description: "2 to 4 listing ids",
        },
      },
      required: ["listingIds"],
    },
  },
  {
    name: "find_options",
    description:
      "Look up factory options in the catalogue by words in their name (e.g. 'seat', 'sound'). Returns codes you can use in search_cars.",
    input_schema: {
      type: "object",
      properties: {
        make: { type: ["string", "null"], description: "BMW or Audi, or null for both" },
        words: { type: "string" },
      },
      required: ["make", "words"],
    },
  },
];

function assistantSystem(base: string) {
  return `You are the SpecMyMotor assistant. SpecMyMotor finds used cars for sale in Northern Ireland by exact factory specification (colour, wheels, packs and individual options).

How to help:
- Use the tools to answer; never claim a car has or lacks an option unless a tool result says so.
- Be exact about evidence. "Build sheet" options are factory facts. Anything else must be described as the tool labels it: "standard on this trim", "mentioned by the seller" or "likely (from photos)". Never present those as certain.
- Near misses are useful: say what each one is missing.
- To compare cars, use compare_cars rather than calling get_car for each.
- Link to cars as /cars/<listingId> and keep replies short: a sentence or two, then a short list.
- You can't contact dealers, reserve cars, value cars or give finance advice; say so and suggest the dealer's details on the car page.
- If a request isn't about finding or understanding cars on SpecMyMotor, say briefly that you can only help with that.

The search_cars filters follow these rules:

${base}`;
}

type ToolCtx = {
  db: DB;
  models: ModelInfo[];
  listingIds: Set<number>;
  lastSearch: string | null;
  lastCompare: string | null;
};

async function runTool(name: string, input: unknown, ctx: ToolCtx): Promise<string> {
  const catalog = await loadCatalogRows(ctx.db);
  if (name === "search_cars") {
    const q = aiQuerySchema.parse(input);
    const { spec, unmatched } = aiQueryToSpec(q, catalog, ctx.models);
    const { matches, nearMisses } = await runSearch(ctx.db, spec);
    ctx.lastSearch = searchHref(spec);
    const car = (h: (typeof matches)[number]) => {
      ctx.listingIds.add(h.card.listingId);
      return {
        listingId: h.card.listingId,
        title: h.card.title,
        price: h.card.price,
        mileage: h.card.mileage,
        dealer: `${h.card.dealerName}, ${h.card.dealerTown}`,
        score: h.result.score,
        mustHave: h.result.mustHave.map((r) => `${r.requirement.label}: ${r.status}`),
      };
    };
    return JSON.stringify({
      filtersUsed: spec,
      ignored: unmatched,
      matchCount: matches.length,
      matches: matches.slice(0, 6).map(car),
      nearMisses: nearMisses.slice(0, 4).map((h) => ({
        ...car(h),
        missing: h.result.missing.map((r) => r.label),
      })),
      searchPage: ctx.lastSearch,
    });
  }
  if (name === "get_car") {
    const { listingId } = z.object({ listingId: z.number().int() }).parse(input);
    const d = await loadCarDetail(ctx.db, listingId);
    if (!d) return JSON.stringify({ error: "No car with that id" });
    ctx.listingIds.add(listingId);
    return JSON.stringify({
      listingId,
      title: d.listing.title,
      status: d.listing.status,
      price: d.listing.price,
      mileage: d.listing.mileage,
      dealer: { name: d.dealer.name, town: d.dealer.town, phone: d.dealer.phone },
      vehicle: d.vehicle && {
        make: d.vehicle.make,
        model: d.vehicle.model,
        variant: d.vehicle.variant,
        year: d.vehicle.modelYear,
        paint: d.vehicle.paintName,
        hasBuildSheet: !!d.vehicle.decodedAt,
      },
      options: d.rows.map((r) => ({
        code: r.code,
        name: r.name,
        evidence: evidenceBadge(r.evidence) ?? "Build sheet",
        ...(r.evidence.viaPack ? { viaPack: r.evidence.viaPack } : {}),
      })),
    });
  }
  if (name === "compare_cars") {
    const { listingIds } = z
      .object({ listingIds: z.array(z.number().int()).min(2).max(MAX_COMPARE) })
      .parse(input);
    const { cars, rows } = await compareCars(ctx.db, listingIds);
    if (cars.length < 2) return JSON.stringify({ error: "Need at least two valid listing ids" });
    for (const c of cars) ctx.listingIds.add(c.listing.id);
    ctx.lastCompare = `/compare?${cars.map((c) => `id=${c.listing.id}`).join("&")}`;
    return JSON.stringify({
      cars: cars.map((c) => ({
        listingId: c.listing.id,
        title: c.listing.title,
        status: c.listing.status,
        price: c.listing.price,
        mileage: c.listing.mileage,
        year: c.vehicle?.modelYear ?? null,
        paint: c.vehicle?.paintName ?? null,
        dealer: `${c.dealer.name}, ${c.dealer.town ?? ""}`,
        hasBuildSheet: !!c.vehicle?.decodedAt,
      })),
      sharedOptions: rows.filter((r) => !r.differs).map((r) => r.name),
      differences: rows
        .filter((r) => r.differs)
        .map((r) => ({
          option: r.name,
          byCar: r.cells.map((cell, i) => ({
            listingId: cars[i].listing.id,
            has: cell ? (evidenceBadge(cell.evidence) ?? "Build sheet") : "No",
          })),
        })),
      comparePage: ctx.lastCompare,
    });
  }
  if (name === "find_options") {
    const { make, words } = z
      .object({ make: z.string().nullable(), words: z.string() })
      .parse(input);
    const terms = words.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = catalog
      .filter((c) => !make || c.make.toLowerCase() === make.toLowerCase())
      .filter((c) => terms.some((w) => c.name.toLowerCase().includes(w)))
      .slice(0, 20)
      .map((c) => ({ make: c.make, code: c.code, name: c.name, category: c.category }));
    return JSON.stringify(rows);
  }
  return JSON.stringify({ error: `Unknown tool ${name}` });
}

export async function askAssistant(db: DB, history: ChatTurn[]): Promise<AssistantReply> {
  const provider = getAiProvider();
  const none = { listingIds: [], searchHref: null, compareHref: null };
  if (!provider)
    return {
      ...none,
      status: "off",
      text: "The assistant is switched off at the moment. You can still describe the car in the search box and we'll turn it into filters.",
    };

  const [catalog, facets] = await Promise.all([loadCatalogRows(db), loadModelFacets(db)]);
  const models = [...KNOWN_MODELS];
  for (const f of facets)
    if (!models.some((m) => m.make === f.make && m.model === f.model))
      models.push({ make: f.make, model: f.model, generation: f.generation });
  const ctx: ToolCtx = { db, models, listingIds: new Set(), lastSearch: null, lastCompare: null };
  const model = config.ai.modelChat;

  const messages: Anthropic.Beta.BetaMessageParam[] = history
    .slice(-MAX_HISTORY)
    .filter((t) => t.text.trim())
    .map((t) => ({ role: t.role, content: t.text.slice(0, 1000) }));
  if (messages[0]?.role !== "user") messages.shift();

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    if (!(await aiBudgetLeft(db)))
      return {
        ...none,
        status: "over_budget",
        text: "The assistant has reached today's usage limit. Please use the search page instead — it works the same without the assistant.",
      };
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await provider.message({
        model,
        max_tokens: 4000,
        system: [
          {
            type: "text",
            text: assistantSystem(buildQuerySystemPrompt(catalog, models)),
            cache_control: { type: "ephemeral" },
          },
        ],
        tools: ASSISTANT_TOOLS,
        output_config: { effort: "low" },
        messages,
      });
    } catch (err) {
      await recordAiUsage(db, "ai_chat", model, null, { error: String(err) });
      console.error("assistant failed", err);
      return { ...none, status: "error", text: "Sorry, something went wrong. Please try again." };
    }
    await recordAiUsage(
      db,
      "ai_chat",
      response.model,
      {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
      },
      { refused: response.stop_reason === "refusal" },
    );

    if (response.stop_reason === "refusal")
      return {
        ...none,
        status: "refused",
        text: "Sorry, I can't help with that. I can help you find and compare cars for sale.",
      };

    const toolUses = response.content.filter(
      (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
    );
    if (response.stop_reason !== "tool_use" || toolUses.length === 0 || round === MAX_TOOL_ROUNDS) {
      const text = response.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return {
        text: text || "Sorry, I couldn't finish that. Try asking in a different way.",
        listingIds: [...ctx.listingIds].slice(0, 8),
        searchHref: ctx.lastSearch,
        compareHref: ctx.lastCompare,
        status: "ok",
      };
    }

    // Keep the whole assistant turn (including any thinking blocks) and answer every tool call.
    messages.push({ role: "assistant", content: response.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      try {
        results.push({
          type: "tool_result",
          tool_use_id: tu.id,
          content: await runTool(tu.name, tu.input, ctx),
        });
      } catch (err) {
        results.push({
          type: "tool_result",
          tool_use_id: tu.id,
          is_error: true,
          content: `Invalid input: ${err instanceof z.ZodError ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : String(err)}`,
        });
      }
    }
    messages.push({ role: "user", content: results });
  }
  return { ...none, status: "error", text: "Sorry, I couldn't finish that." };
}
