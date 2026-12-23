/**
 * A DecodeProvider turns a VIN or registration into the car's factory build: model details plus
 * the list of option codes fitted at the factory. Real providers charge per lookup, so every call
 * goes through `decode()` in ./index.ts, which caches forever and enforces spend caps.
 */

export type DecodeRequest = {
  vin?: string | null;
  vrm?: string | null;
  /** The make we expect (from the dealer feed). Used for the brand filter before paying. */
  makeHint?: string | null;
  /** The model we expect. */
  modelHint?: string | null;
  /** The year we expect. With make and model, it catches a plate that has moved to another car. */
  yearHint?: number | null;
};

export type DecodedOption = { code: string; name?: string };

export type DecodeResult = {
  vin: string | null;
  vrm: string | null;
  make: string;
  model: string;
  generation?: string | null;
  body?: string | null;
  trim?: string | null;
  variant?: string | null;
  engine?: string | null;
  fuel?: string | null;
  powerPs?: number | null;
  transmission?: string | null;
  drivetrain?: string | null;
  modelYear?: number | null;
  firstRegistered?: string | null; // YYYY-MM-DD
  paint?: DecodedOption | null;
  upholstery?: DecodedOption | null;
  wheels?: DecodedOption | null;
  /** Every other factory option code (packs included). */
  options: DecodedOption[];
};

export interface DecodeProvider {
  /** Stored with cache rows and on the vehicle ("mock", "oneauto"). */
  readonly name: string;
  /** What one successful lookup costs, in pence. The mock simulates a cost so caps can be tested. */
  readonly costPence: number;
  /** Returns null when the provider has no data for this car (not an error). Throws on failure. */
  decode(req: DecodeRequest): Promise<DecodeResult | null>;
}

export type DecodeOutcome =
  | { status: "decoded"; result: DecodeResult; cached: boolean; provider: string }
  | { status: "not_found"; provider: string }
  /** We got a build, but for a different car (usually a private plate that has moved). */
  | { status: "mismatch"; found: string; provider: string }
  | { status: "skipped_brand"; make: string }
  | { status: "cap_reached"; cap: "daily" | "monthly"; spentPence: number; capPence: number }
  | { status: "no_identifier" }
  | { status: "error"; error: string; provider: string };
