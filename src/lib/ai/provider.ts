/**
 * The AI provider interface. The app only talks to Claude through this, so tests use a fake
 * provider and nothing here is called when AI is switched off (AI_ENABLED=false).
 *
 * Everything the AI produces is *structured input* (a search spec, a list of option codes with
 * evidence). It never decides whether a car matches — the deterministic matcher does that.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export type AiUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

export type AiResult<T> = {
  /** null when the model declined or the output didn't validate. */
  output: T | null;
  refused: boolean;
  model: string;
  usage: AiUsage;
};

export type AiStructuredRequest<T> = {
  model: string;
  /** Stable instructions (cached by the API between calls). */
  system: string;
  content: string | Anthropic.Beta.BetaContentBlockParam[];
  schema: z.ZodType<T>;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
};

export interface AiProvider {
  readonly name: string;
  /** One request → one schema-validated JSON object. */
  structured<T>(req: AiStructuredRequest<T>): Promise<AiResult<T>>;
  /** Raw Messages API call, for the assistant's tool loop. */
  message(
    params: Anthropic.Beta.MessageCreateParamsNonStreaming,
  ): Promise<Anthropic.Beta.BetaMessage>;
}

const usageOf = (u: Anthropic.Beta.BetaUsage): AiUsage => ({
  inputTokens: u.input_tokens,
  outputTokens: u.output_tokens,
  cacheReadTokens: u.cache_read_input_tokens ?? 0,
  cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
});

/**
 * Larger Claude models can decline a request on a safety classifier false positive. For those,
 * we ask the API to retry on a suitable fallback model automatically ("fallbacks: default").
 * Haiku has no server-side fallback, so a refusal there just means "no AI answer" and the
 * rule-based fallback runs instead.
 */
function fallbackParams(model: string) {
  if (!/^claude-(opus|sonnet|fable)-5/.test(model)) return {};
  return {
    betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[],
    fallbacks: "default" as const,
  };
}

export class AnthropicAiProvider implements AiProvider {
  readonly name = "anthropic";
  private client: Anthropic;
  constructor(apiKey: string) {
    // Two automatic retries on network errors / 429 / 5xx; 60s per attempt is plenty here.
    this.client = new Anthropic({ apiKey, maxRetries: 2, timeout: 60_000 });
  }

  async structured<T>(req: AiStructuredRequest<T>): Promise<AiResult<T>> {
    const response = await this.client.beta.messages.parse({
      model: req.model,
      max_tokens: req.maxTokens ?? 4000,
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: req.content }],
      output_config: {
        format: betaZodOutputFormat(req.schema),
        effort: req.effort ?? "low",
      },
      ...fallbackParams(req.model),
    });
    const refused = response.stop_reason === "refusal";
    return {
      output: refused ? null : ((response.parsed_output as T | null) ?? null),
      refused,
      model: response.model,
      usage: usageOf(response.usage),
    };
  }

  message(params: Anthropic.Beta.MessageCreateParamsNonStreaming) {
    return this.client.beta.messages.create({ ...params, ...fallbackParams(params.model) });
  }
}

/**
 * Approximate list prices in US dollars per million tokens, used only to estimate spend for the
 * daily cap. Check https://platform.claude.com/docs/en/about-claude/pricing if you change model.
 */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};
/** Pounds per dollar, for the estimate. Deliberately a little pessimistic. */
const GBP_PER_USD = 0.85;

/** Estimated cost in pence. Unknown models are priced like the most expensive one. */
export function estimatePence(model: string, u: AiUsage) {
  const p = PRICES[model] ?? { input: 10, output: 50 };
  const usd =
    (u.inputTokens * p.input +
      u.cacheWriteTokens * p.input * 1.25 +
      u.cacheReadTokens * p.input * 0.1 +
      u.outputTokens * p.output) /
    1_000_000;
  return usd * GBP_PER_USD * 100;
}
