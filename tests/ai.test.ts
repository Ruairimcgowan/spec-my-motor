/**
 * Phase 4: the AI layer, tested with a fake provider (no network, no API key).
 * What matters here is the guard rails: validation, caching, the spend cap, fallbacks, and that
 * AI output is only ever structured input labelled with its evidence.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { and, eq } from "drizzle-orm";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import { setAiProviderForTests, type AiProvider } from "@/lib/ai";
import type { AiResult, AiStructuredRequest } from "@/lib/ai/provider";
import { askAssistant } from "@/lib/ai/assistant";
import {
  extractListingText,
  inferFromPhotos,
  photoConfidence,
  queueAiGapFilling,
} from "@/lib/ai/extract";
import { upsertListing, upsertVehicle } from "@/lib/listings";
import { parseQuery, type AiQuery } from "@/lib/nl";
import { runSearch } from "@/lib/search";
import { parseSpec } from "@/lib/spec";
import { resetAndSeed } from "./helpers";

class FakeProvider implements AiProvider {
  readonly name = "fake";
  calls: AiStructuredRequest<unknown>[] = [];
  messageCalls: Anthropic.Beta.MessageCreateParamsNonStreaming[] = [];
  constructor(
    private answers: unknown[] = [],
    private messages: Anthropic.Beta.BetaMessage[] = [],
  ) {}
  async structured<T>(req: AiStructuredRequest<T>): Promise<AiResult<T>> {
    this.calls.push(req as AiStructuredRequest<unknown>);
    const a = this.answers.shift();
    if (a instanceof Error) throw a;
    const usage = { inputTokens: 2000, outputTokens: 300, cacheReadTokens: 0, cacheWriteTokens: 0 };
    if (a === "refuse") return { output: null, refused: true, model: req.model, usage };
    return { output: a as T, refused: false, model: req.model, usage };
  }
  async message(params: Anthropic.Beta.MessageCreateParamsNonStreaming) {
    // Copy: the loop mutates its messages array after the call.
    this.messageCalls.push(structuredClone(params));
    return this.messages.shift()!;
  }
}

const emptyQuery: AiQuery = {
  make: null,
  models: [],
  generations: [],
  bodies: [],
  fuels: [],
  transmissions: [],
  drivetrains: [],
  yearMin: null,
  yearMax: null,
  priceMin: null,
  priceMax: null,
  mileageMax: null,
  town: null,
  radiusMiles: null,
  paintCodes: [],
  wheelCodes: [],
  upholsteryCodes: [],
  mustHave: [],
  niceToHave: [],
  allOptions: false,
  notUnderstood: [],
};

let db: DB;
const env = { ...process.env };
beforeEach(async () => {
  db = await resetAndSeed();
});
afterEach(() => {
  setAiProviderForTests(undefined);
  process.env = { ...env };
});
afterAll(closeDb);

const usage = () => db.select().from(t.apiUsage).where(eq(t.apiUsage.provider, "anthropic"));

describe("plain-English search", () => {
  const text = "Green M3 with carbon buckets and massage seats under 70k";

  it("uses the rules when AI is off", async () => {
    const r = await parseQuery(db, text);
    expect(r.source).toBe("rules");
    expect(r.spec).toMatchObject({
      make: "BMW",
      models: ["M3"],
      mustHave: ["48C"],
      priceMax: 70000,
    });
  });

  it("uses the AI's answer, but drops anything not in our lists", async () => {
    const fake = new FakeProvider([
      {
        ...emptyQuery,
        make: "BMW",
        models: ["M3", "M5"],
        paintCodes: ["C4G", "ZZZ"],
        mustHave: ["48C", "9VS"], // 9VS is an Audi code
        priceMax: 70000,
        town: "Atlantis",
        notUnderstood: ["massage seats"],
      } satisfies AiQuery,
    ]);
    setAiProviderForTests(fake);
    const r = await parseQuery(db, text);
    expect(r.source).toBe("ai");
    expect(r.spec).toMatchObject({
      make: "BMW",
      models: ["M3"],
      paintCodes: ["C4G"],
      mustHave: ["48C"],
      priceMax: 70000,
      maxMissing: 1,
    });
    expect(r.spec.location).toBeUndefined();
    expect(r.unmatched).toEqual(
      expect.arrayContaining(["massage seats", "Atlantis", "(ignored unknown option 9VS)"]),
    );
    // The catalogue went in the (cached) system prompt.
    expect(fake.calls[0].system).toContain("48C\tseats\tM Carbon bucket seats");
    const [u] = await usage();
    expect(u).toMatchObject({ kind: "ai_parse", success: true });
    expect(u.costPence).toBeGreaterThan(0);
    expect(u.costPence).toBeLessThan(1); // a Haiku call is a fraction of a penny
  });

  it("keeps a make we don't list, so the search finds nothing rather than other cars", async () => {
    setAiProviderForTests(
      new FakeProvider([{ ...emptyQuery, make: "mercedes", mustHave: ["feature:head_up_display"] }]),
    );
    const r = await parseQuery(db, "Mercedes C-Class with HUD");
    expect(r.spec.make).toBe("Mercedes-Benz");
    expect((await runSearch(db, r.spec)).matches).toHaveLength(0);
  });

  it("answers repeat questions from the cache", async () => {
    const fake = new FakeProvider([{ ...emptyQuery, make: "BMW", models: ["M3"] }]);
    setAiProviderForTests(fake);
    await parseQuery(db, "An M3");
    const again = await parseQuery(db, "an m3 ");
    expect(again.source).toBe("ai");
    expect(fake.calls).toHaveLength(1);
  });

  it("falls back to the rules when over the daily cap", async () => {
    process.env.AI_DAILY_CAP_PENCE = "0";
    const fake = new FakeProvider([{ ...emptyQuery }]);
    setAiProviderForTests(fake);
    expect((await parseQuery(db, text)).source).toBe("rules");
    expect(fake.calls).toHaveLength(0);
  });

  it("falls back to the rules when the AI fails or declines", async () => {
    setAiProviderForTests(new FakeProvider([new Error("network down"), "refuse"]));
    expect((await parseQuery(db, text)).source).toBe("rules");
    expect((await parseQuery(db, `${text}!`)).source).toBe("rules");
    const rows = await usage();
    expect(rows.map((r) => r.success)).toEqual([false, false]);
    expect(rows[0].error).toContain("network down");
    expect(rows[1].error).toBe("refused");
  });
});

async function addCar(opts: { vrm?: string; description?: string; photos?: string[] }) {
  const vehicleId = await upsertVehicle(db, {
    vrm: opts.vrm ?? null,
    make: "BMW",
    model: "M3",
    generation: "G80",
  });
  const { listingId } = await upsertListing(
    db,
    {
      dealerId: 1,
      source: "manual",
      sourceRef: `AI-${Math.random()}`,
      price: 60000,
      title: "BMW M3 Competition",
      description: opts.description ?? null,
      photoUrls: opts.photos ?? [],
    },
    vehicleId,
  );
  return { vehicleId, listingId };
}

const optionsOf = (vehicleId: number, source: "listing_text" | "photo_ai") =>
  db
    .select()
    .from(t.vehicleOptions)
    .where(and(eq(t.vehicleOptions.vehicleId, vehicleId), eq(t.vehicleOptions.source, source)));

describe("listing text extraction", () => {
  it("keeps only catalogue codes whose quoted words are really in the advert", async () => {
    const description =
      "Superb M3. Fitted with the M Drivers Pack (top speed raised), heated seats and a HUD.";
    setAiProviderForTests(
      new FakeProvider([
        {
          options: [
            { code: "7ME", quote: "M Drivers Pack" }, // real quote → kept
            { code: "2NK", quote: "carbon ceramic brakes" }, // not in the text → dropped
            { code: "XYZ", quote: "heated seats" }, // not a real code → dropped
          ],
        },
      ]),
    );
    const { vehicleId, listingId } = await addCar({ description });
    const codes = await extractListingText(db, listingId);
    // 494 and 610 come from the rule-based extractor, 7ME from the AI.
    expect(codes.sort()).toEqual(["494", "610", "7ME"]);
    const rows = await optionsOf(vehicleId, "listing_text");
    expect(rows.every((r) => r.confidence === 0.7)).toBe(true);
    expect(rows.find((r) => r.optionCode === "7ME")?.evidence).toBe(
      'Description mentions "M Drivers Pack"',
    );
  });

  it("works without AI using the rules alone", async () => {
    const { listingId } = await addCar({ description: "Carbon buckets and Harman Kardon" });
    expect((await extractListingText(db, listingId)).sort()).toEqual(["48C", "688"]);
  });
});

describe("photo inference", () => {
  it("stores only confident sightings, at low confidence, labelled likely", async () => {
    setAiProviderForTests(
      new FakeProvider([
        {
          options: [
            { code: "48C", confidence: 0.95, seen: "carbon bucket seats in photo 2" },
            { code: "403", confidence: 0.4, seen: "maybe a sunroof" },
            { code: "688", confidence: 0.99, seen: "speaker grille" }, // not a visible-category candidate
          ],
        },
      ]),
    );
    const { vehicleId, listingId } = await addCar({
      photos: ["https://example.com/a.jpg", "http://insecure.example/b.jpg"],
    });
    expect(await inferFromPhotos(db, listingId)).toEqual(["48C"]);
    const [row] = await optionsOf(vehicleId, "photo_ai");
    expect(row.confidence).toBeGreaterThanOrEqual(0.5);
    expect(row.confidence).toBeLessThanOrEqual(0.6);

    const { matches } = await runSearch(db, parseSpec({ make: "BMW", mustHave: ["48C"] }));
    const hit = matches.find((m) => m.card.listingId === listingId)!;
    expect(hit.result.mustHave[0].status).toBe("likely");
  });

  it("never looks at photos when the car can be decoded instead", async () => {
    const fake = new FakeProvider([]);
    setAiProviderForTests(fake);
    const { listingId } = await addCar({ vrm: "ABZ 1234", photos: ["https://example.com/a.jpg"] });
    expect(await inferFromPhotos(db, listingId)).toEqual([]);
    expect(fake.calls).toHaveLength(0);
  });

  it("maps model confidence into the 0.5–0.6 band", () => {
    expect(photoConfidence(0.59)).toBeNull();
    expect(photoConfidence(0.6)).toBe(0.5);
    expect(photoConfidence(1)).toBe(0.6);
  });

  it("queues gap-filling jobs only when AI is on", async () => {
    const { listingId } = await addCar({ description: "HUD", photos: ["https://x.example/1.jpg"] });
    expect(await queueAiGapFilling(db, listingId)).toEqual({ text: false, photos: false });
    setAiProviderForTests(new FakeProvider());
    expect(await queueAiGapFilling(db, listingId)).toEqual({ text: true, photos: true });
    const jobs = await db.select().from(t.jobs);
    expect(jobs.map((j) => j.type).sort()).toContain("infer_from_photos");
  });
});

describe("assistant", () => {
  const msg = (
    content: Anthropic.Beta.BetaContentBlock[],
    stop: string,
  ): Anthropic.Beta.BetaMessage =>
    ({
      id: "msg",
      type: "message",
      role: "assistant",
      model: "claude-haiku-5-5",
      content,
      stop_reason: stop,
      usage: { input_tokens: 3000, output_tokens: 200 },
    }) as unknown as Anthropic.Beta.BetaMessage;

  it("is off without AI", async () => {
    const r = await askAssistant(db, [{ role: "user", text: "Any green M3s?" }]);
    expect(r.status).toBe("off");
  });

  it("searches with the deterministic search and reports what it found", async () => {
    const fake = new FakeProvider(
      [],
      [
        msg(
          [
            {
              type: "tool_use",
              id: "tu1",
              name: "search_cars",
              input: {
                ...emptyQuery,
                make: "BMW",
                models: ["M3"],
                paintCodes: ["475"],
                mustHave: ["48C"],
              },
            } as Anthropic.Beta.BetaToolUseBlock,
          ],
          "tool_use",
        ),
        msg(
          [
            {
              type: "text",
              text: "I found some Black Sapphire M3s.",
              citations: null,
            } as Anthropic.Beta.BetaTextBlock,
          ],
          "end_turn",
        ),
      ],
    );
    setAiProviderForTests(fake);
    const r = await askAssistant(db, [{ role: "user", text: "Black Sapphire M3 with buckets?" }]);
    expect(r.status).toBe("ok");
    expect(r.text).toBe("I found some Black Sapphire M3s.");
    expect(r.listingIds.length).toBeGreaterThan(0);
    expect(r.searchHref).toContain("paint=475");

    // The second call carried the tool result back.
    const second = fake.messageCalls[1].messages;
    const toolResult = (second.at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[])[0];
    expect(toolResult.tool_use_id).toBe("tu1");
    expect(String(toolResult.content)).toContain('"matchCount"');
    expect((await usage()).filter((u) => u.kind === "ai_chat")).toHaveLength(2);
  });

  it("returns tool input errors to the model instead of crashing", async () => {
    const fake = new FakeProvider(
      [],
      [
        msg(
          [
            {
              type: "tool_use",
              id: "tu1",
              name: "get_car",
              input: { listingId: "nope" },
            } as Anthropic.Beta.BetaToolUseBlock,
          ],
          "tool_use",
        ),
        msg(
          [{ type: "text", text: "Sorry.", citations: null } as Anthropic.Beta.BetaTextBlock],
          "end_turn",
        ),
      ],
    );
    setAiProviderForTests(fake);
    await askAssistant(db, [{ role: "user", text: "Tell me about car nope" }]);
    const result = (
      fake.messageCalls[1].messages.at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[]
    )[0];
    expect(result.is_error).toBe(true);
  });

  it("compares cars side by side and links to the comparison page", async () => {
    const ids = (
      await db.select({ id: t.listings.id }).from(t.listings).orderBy(t.listings.id).limit(2)
    ).map((r) => r.id);
    const fake = new FakeProvider(
      [],
      [
        msg(
          [
            {
              type: "tool_use",
              id: "tu1",
              name: "compare_cars",
              input: { listingIds: ids },
            } as Anthropic.Beta.BetaToolUseBlock,
          ],
          "tool_use",
        ),
        msg(
          [
            {
              type: "text",
              text: "Here's how they differ.",
              citations: null,
            } as Anthropic.Beta.BetaTextBlock,
          ],
          "end_turn",
        ),
      ],
    );
    setAiProviderForTests(fake);
    const r = await askAssistant(db, [{ role: "user", text: "Compare those two" }]);
    expect(r.compareHref).toBe(`/compare?id=${ids[0]}&id=${ids[1]}`);
    expect(r.listingIds).toEqual(ids);
    const result = (
      fake.messageCalls[1].messages.at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[]
    )[0];
    const body = JSON.parse(String(result.content));
    expect(body.cars).toHaveLength(2);
    expect(Array.isArray(body.differences)).toBe(true);
  });
});
