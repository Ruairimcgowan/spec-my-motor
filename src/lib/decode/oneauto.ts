/**
 * One Auto API adapter (https://www.oneautoapi.com), used when DECODE_PROVIDER=oneauto.
 *
 * ⚠️ UNVERIFIED. This was written without API access or public documentation for the exact
 * endpoint, so the URL path, auth header and response field names below are best guesses.
 * Before switching it on:
 *   1. Sign up and get the "factory options / build data" endpoint docs from One Auto.
 *   2. Fix ONEAUTO_PATH, the auth header and `mapOneAutoResponse()` to match.
 *   3. Save one real response as a test fixture and update decode.test.ts to use it.
 * Until then it is never used in development or tests (the mock is the default).
 *
 * The rest of the app doesn't care which provider is used: everything goes through the
 * DecodeProvider interface, the cache and the spend caps in ./index.ts.
 */
import type { DecodeProvider, DecodeRequest, DecodeResult, DecodedOption } from "./types";

const BASE_URL = process.env.ONEAUTO_BASE_URL ?? "https://api.oneautoapi.com";
// TODO(verify): real endpoint path for factory-fitted options.
const ONEAUTO_PATH = process.env.ONEAUTO_PATH ?? "/vehicle-data/factory-options";

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : null;
};
const first = (o: Json, ...keys: string[]) => {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};

/** Convert a provider response into our DecodeResult. Tolerant of a few likely field names. */
export function mapOneAutoResponse(json: unknown): DecodeResult | null {
  if (!json || typeof json !== "object") return null;
  const root = json as Json;
  const body = (first(root, "result", "data") as Json | undefined) ?? root;
  if (root.success === false || !body) return null;
  const vehicle = (first(body, "vehicle_details", "vehicle") as Json | undefined) ?? body;

  const make = str(first(vehicle, "manufacturer_desc", "make", "manufacturer"));
  const model = str(first(vehicle, "model_range_desc", "model_desc", "model"));
  if (!make || !model) return null;

  const rawOptions = (first(body, "factory_options", "options", "option_list") ?? []) as unknown[];
  const options: DecodedOption[] = [];
  let paint: DecodedOption | null = null;
  let upholstery: DecodedOption | null = null;
  let wheels: DecodedOption | null = null;
  for (const raw of Array.isArray(rawOptions) ? rawOptions : []) {
    const o = raw as Json;
    const code = str(first(o, "option_code", "code", "manufacturer_option_code"));
    if (!code) continue;
    const opt = { code, name: str(first(o, "option_desc", "description", "name")) ?? undefined };
    const cat = String(first(o, "option_category", "category", "type") ?? "").toLowerCase();
    if (!paint && /paint|colour|color/.test(cat)) paint = opt;
    else if (!upholstery && /uphol|interior/.test(cat)) upholstery = opt;
    else if (!wheels && /wheel|rim/.test(cat)) wheels = opt;
    else options.push(opt);
  }

  return {
    vin: str(first(vehicle, "vin", "vehicle_identification_number")),
    vrm: str(first(vehicle, "vrm", "registration", "vehicle_registration_mark")),
    make: make.replace(/^B\.?M\.?W\.?$/i, "BMW").replace(/^AUDI$/i, "Audi"),
    model,
    generation: str(first(vehicle, "series_code", "generation", "model_code")),
    body: str(first(vehicle, "body_type_desc", "body_type", "body")),
    trim: str(first(vehicle, "trim_desc", "trim")),
    variant: str(first(vehicle, "model_variant_desc", "variant", "derivative")),
    engine: str(first(vehicle, "engine_desc", "engine")),
    fuel: str(first(vehicle, "fuel_type_desc", "fuel_type", "fuel")),
    powerPs: num(first(vehicle, "power_ps", "engine_power_ps", "ps")),
    transmission: str(first(vehicle, "transmission_desc", "transmission")),
    drivetrain: str(first(vehicle, "drive_type_desc", "drivetrain", "drive_type")),
    modelYear: num(first(vehicle, "model_year", "year_of_manufacture")),
    firstRegistered: str(first(vehicle, "first_registration_date", "date_first_registered")),
    paint,
    upholstery,
    wheels,
    options,
  };
}

export class OneAutoDecodeProvider implements DecodeProvider {
  readonly name = "oneauto";
  constructor(
    private readonly apiKey: string,
    readonly costPence: number,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    if (!apiKey) throw new Error("ONEAUTO_API_KEY is not set");
  }

  async decode(req: DecodeRequest): Promise<DecodeResult | null> {
    const q = new URLSearchParams();
    if (req.vin) q.set("vehicle_identification_number", req.vin);
    else if (req.vrm) q.set("vehicle_registration_mark", req.vrm);
    else return null;
    const res = await this.fetchImpl(`${BASE_URL}${ONEAUTO_PATH}?${q}`, {
      // TODO(verify): header name One Auto expects for the key.
      headers: { "x-api-key": this.apiKey, accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`One Auto returned HTTP ${res.status}`);
    return mapOneAutoResponse(await res.json());
  }
}
