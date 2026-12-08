/**
 * Guard rails around every AI call:
 *   - kill switch: nothing runs unless AI_ENABLED=true and ANTHROPIC_API_KEY is set;
 *   - cache: identical requests are answered from ai_cache, free;
 *   - daily spend cap (AI_DAILY_CAP_PENCE), checked before each call;
 *   - every call recorded in api_usage (provider "anthropic") with its estimated cost.
 * Callers always have a rule-based fallback for when this returns null.
 */
import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { config } from "@/lib/config";
import {
  AnthropicAiProvider,
  estimatePence,
  type AiProvider,
  type AiStructuredRequest,
  type AiUsage,
} from "./provider";

export { estimatePence, type AiProvider } from "./provider";

export type AiKind = "ai_parse" | "ai_extract" | "ai_vision" | "ai_chat";

let override: AiProvider | null | undefined;

/** Tests (and only tests) swap in a fake provider. Pass undefined to go back to normal. */
export function setAiProviderForTests(p: AiProvider | null | undefined) {
  override = p;
}

/** The provider, or null when AI is switched off. */
export function getAiProvider(): AiProvider | null {
  if (override !== undefined) return override;
  if (!config.ai.enabled) return null;
  return new AnthropicAiProvider(config.ai.apiKey);
}

export const aiEnabled = () => getAiProvider() !== null;

const startOfUtcDay = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export async function aiSpentTodayPence(db: DB, now = new Date()) {
  const [row] = await db
    .select({ pence: sql<number>`coalesce(sum(${t.apiUsage.costPence}), 0)::float8` })
    .from(t.apiUsage)
    .where(
      and(eq(t.apiUsage.provider, "anthropic"), gte(t.apiUsage.createdAt, startOfUtcDay(now))),
    );
  return row.pence;
}

export async function aiBudgetLeft(db: DB, now = new Date()) {
  return (await aiSpentTodayPence(db, now)) < config.ai.dailyCapPence;
}

export async function recordAiUsage(
  db: DB,
  kind: AiKind,
  model: string,
  usage: AiUsage | null,
  opts: { ref?: string; error?: string; refused?: boolean } = {},
) {
  await db.insert(t.apiUsage).values({
    provider: "anthropic",
    kind,
    ref: opts.ref?.slice(0, 200) ?? null,
    costPence: usage ? estimatePence(model, usage) : 0,
    success: !opts.error && !opts.refused,
    error: opts.error?.slice(0, 500) ?? (opts.refused ? "refused" : null),
    meta: usage ? { model, ...usage } : { model },
  });
}

const cacheKey = (kind: string, model: string, input: unknown) =>
  createHash("sha256")
    .update(JSON.stringify([kind, model, input]))
    .digest("hex");

/**
 * Run one structured AI request with cache, cap and usage recording.
 * Returns null if AI is off, over budget, refused, or failed — callers fall back to rules.
 */
export async function runStructured<T>(
  db: DB,
  kind: AiKind,
  req: AiStructuredRequest<T>,
  opts: { cacheInput: unknown; ref?: string; now?: Date },
): Promise<{ output: T; cached: boolean } | null> {
  const provider = getAiProvider();
  if (!provider) return null;

  const key = cacheKey(kind, req.model, opts.cacheInput);
  const [hit] = await db.select().from(t.aiCache).where(eq(t.aiCache.cacheKey, key));
  if (hit) {
    const parsed = req.schema.safeParse(hit.output);
    if (parsed.success) return { output: parsed.data, cached: true };
  }

  if (!(await aiBudgetLeft(db, opts.now))) return null;

  try {
    const r = await provider.structured(req);
    await recordAiUsage(db, kind, r.model, r.usage, { ref: opts.ref, refused: r.refused });
    if (!r.output) return null;
    // Validate again: the SDK checks the shape, this also applies our own refinements.
    const parsed = req.schema.safeParse(r.output);
    if (!parsed.success) return null;
    await db
      .insert(t.aiCache)
      .values({ cacheKey: key, kind, model: req.model, output: parsed.data as object })
      .onConflictDoNothing();
    return { output: parsed.data, cached: false };
  } catch (err) {
    await recordAiUsage(db, kind, req.model, null, { ref: opts.ref, error: String(err) });
    console.error(`AI ${kind} failed`, err);
    return null;
  }
}
