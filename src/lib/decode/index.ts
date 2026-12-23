/**
 * Decoding a car's factory build, safely:
 *
 *   1. Cache: a car is only paid for once (decode_cache). The exception is a registration whose
 *      stored build is clearly another car: plates move, so after 30 days it's looked up again.
 *   2. Brand filter: only brands listed in DECODE_BRANDS are sent to the paid provider.
 *   3. Spend caps: daily and monthly caps (DECODE_DAILY_CAP_PENCE / DECODE_MONTHLY_CAP_PENCE)
 *      are checked against api_usage before every paid call.
 *   4. Every call, success or failure, is recorded in api_usage for the admin spend view.
 *
 * `applyDecode()` then writes the result onto the vehicle as build-sheet options (confidence 1)
 * and queues alert re-matching.
 */
import { and, eq, gte, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { config } from "@/lib/config";
import { enqueue } from "@/lib/jobs";
import { normaliseVin, normaliseVrm, rematchVehicle, setVehicleOptions } from "@/lib/listings";
import { couldBeSameCar, identify } from "@/lib/models";
import { MockDecodeProvider } from "./mock";
import { OneAutoDecodeProvider } from "./oneauto";
import type { DecodeOutcome, DecodeProvider, DecodeRequest, DecodeResult } from "./types";

export * from "./types";
export { MockDecodeProvider } from "./mock";
export { mapOneAutoResponse, OneAutoDecodeProvider } from "./oneauto";

/** The provider chosen by DECODE_PROVIDER (mock unless explicitly switched). */
export function getDecodeProvider(): DecodeProvider {
  if (config.decode.provider === "oneauto")
    return new OneAutoDecodeProvider(config.decode.oneAutoApiKey, config.decode.costPence);
  // Free, except in tests, where it simulates the configured cost to exercise the spend caps.
  return new MockDecodeProvider(config.decode.mockInvent ? config.decode.costPence : 0);
}

function lookupKey(req: DecodeRequest) {
  if (req.vin && normaliseVin(req.vin).length === 17) return `vin:${normaliseVin(req.vin)}`;
  if (req.vrm && normaliseVrm(req.vrm)) return `vrm:${normaliseVrm(req.vrm)}`;
  return null;
}

/** How long we trust a stored build for a plate before checking whether the plate has moved. */
const PLATE_RECHECK_DAYS = 30;

const agrees = (req: DecodeRequest, r: DecodeResult) =>
  couldBeSameCar({ make: req.makeHint, model: req.modelHint, modelYear: req.yearHint }, r);
const describeBuild = (r: DecodeResult) =>
  [r.modelYear, r.make, r.variant ?? r.model].filter(Boolean).join(" ");

/**
 * Should we look this car up? Yes if it has never been decoded, or if its build came from the
 * mock and a real provider is now switched on.
 */
export function needsDecode(v: {
  vin: string | null;
  vrm: string | null;
  decodedAt: Date | null;
  decodeProvider: string | null;
}) {
  if (!v.vin && !v.vrm) return false;
  if (!v.decodedAt) return true;
  return v.decodeProvider === "mock" && config.decode.provider !== "mock";
}

const startOfUtcDay = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const startOfUtcMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/** Pence spent on decoding with this provider since `since`. */
export async function decodeSpend(db: DB, provider: string, since: Date) {
  const [row] = await db
    .select({ pence: sql<number>`coalesce(sum(${t.apiUsage.costPence}), 0)::float8` })
    .from(t.apiUsage)
    .where(
      and(
        eq(t.apiUsage.provider, provider),
        eq(t.apiUsage.kind, "decode"),
        gte(t.apiUsage.createdAt, since),
      ),
    );
  return row.pence;
}

export async function decodeBudget(db: DB, provider: string, now = new Date()) {
  const [today, month] = await Promise.all([
    decodeSpend(db, provider, startOfUtcDay(now)),
    decodeSpend(db, provider, startOfUtcMonth(now)),
  ]);
  return {
    todayPence: today,
    monthPence: month,
    dailyCapPence: config.decode.dailyCapPence,
    monthlyCapPence: config.decode.monthlyCapPence,
  };
}

/**
 * A previous decode from the cache only: never calls (or pays) the provider. `undefined` means
 * it hasn't been looked up; `null` means it was, and the provider had no data.
 */
export async function cachedDecode(
  db: DB,
  req: DecodeRequest,
  provider: DecodeProvider = getDecodeProvider(),
): Promise<DecodeResult | null | undefined> {
  const key = lookupKey(req);
  if (!key) return undefined;
  const [cached] = await db
    .select()
    .from(t.decodeCache)
    .where(and(eq(t.decodeCache.provider, provider.name), eq(t.decodeCache.lookupKey, key)));
  if (!cached) return undefined;
  const response = cached.response as DecodeResult | { notFound: true };
  return "notFound" in response ? null : response;
}

/** Look a car up, using the cache first and respecting brand filter and spend caps. */
export async function decode(
  db: DB,
  req: DecodeRequest,
  opts: { provider?: DecodeProvider; now?: Date } = {},
): Promise<DecodeOutcome> {
  const provider = opts.provider ?? getDecodeProvider();
  const now = opts.now ?? new Date();
  const key = lookupKey(req);
  if (!key) return { status: "no_identifier" };

  const [cached] = await db
    .select()
    .from(t.decodeCache)
    .where(and(eq(t.decodeCache.provider, provider.name), eq(t.decodeCache.lookupKey, key)));
  if (cached) {
    const response = cached.response as DecodeResult | { notFound: true };
    const result = "notFound" in response ? null : response;
    if (!result) return { status: "not_found", provider: provider.name };
    if (agrees(req, result))
      return { status: "decoded", result, cached: true, provider: provider.name };
    const age = now.getTime() - cached.createdAt.getTime();
    if (key.startsWith("vin:") || age < PLATE_RECHECK_DAYS * 86400_000)
      return { status: "mismatch", found: describeBuild(result), provider: provider.name };
    // Otherwise the plate has probably moved since: fall through and look it up again.
  }

  if (req.makeHint && !config.decode.brands.includes(req.makeHint.toLowerCase()))
    return { status: "skipped_brand", make: req.makeHint };

  const budget = await decodeBudget(db, provider.name, now);
  if (budget.todayPence + provider.costPence > budget.dailyCapPence)
    return {
      status: "cap_reached",
      cap: "daily",
      spentPence: budget.todayPence,
      capPence: budget.dailyCapPence,
    };
  if (budget.monthPence + provider.costPence > budget.monthlyCapPence)
    return {
      status: "cap_reached",
      cap: "monthly",
      spentPence: budget.monthPence,
      capPence: budget.monthlyCapPence,
    };

  try {
    const result = await provider.decode({
      vin: req.vin ? normaliseVin(req.vin) : null,
      vrm: req.vrm ? normaliseVrm(req.vrm) : null,
      makeHint: req.makeHint,
      modelHint: req.modelHint,
      yearHint: req.yearHint,
    });
    // Providers charge for "no data" answers too, so both are recorded at full cost and cached.
    await db.insert(t.apiUsage).values({
      provider: provider.name,
      kind: "decode",
      ref: key,
      costPence: provider.costPence,
      success: true,
      meta: { found: !!result },
      createdAt: now,
    });
    const response = result ?? { notFound: true };
    await db
      .insert(t.decodeCache)
      .values({ provider: provider.name, lookupKey: key, response, createdAt: now })
      .onConflictDoUpdate({
        target: [t.decodeCache.provider, t.decodeCache.lookupKey],
        set: { response, createdAt: now },
      });
    // Cache under the other identifier too, so a later lookup by VRM finds a VIN-decoded car.
    if (result?.vin && result?.vrm) {
      const other = key.startsWith("vin:")
        ? `vrm:${normaliseVrm(result.vrm)}`
        : `vin:${normaliseVin(result.vin)}`;
      await db
        .insert(t.decodeCache)
        .values({ provider: provider.name, lookupKey: other, response: result })
        .onConflictDoNothing();
    }
    if (!result) return { status: "not_found", provider: provider.name };
    if (!agrees(req, result))
      return { status: "mismatch", found: describeBuild(result), provider: provider.name };
    return { status: "decoded", result, cached: false, provider: provider.name };
  } catch (err) {
    await db.insert(t.apiUsage).values({
      provider: provider.name,
      kind: "decode",
      ref: key,
      costPence: 0,
      success: false,
      error: String(err).slice(0, 500),
      createdAt: now,
    });
    return { status: "error", error: String(err), provider: provider.name };
  }
}

/**
 * Write a decode result onto a vehicle: model details plus all factory options as build-sheet
 * facts (confidence 1). Other evidence (seller's text, trim standard) is kept alongside.
 */
export async function applyDecode(
  db: DB,
  vehicleId: number,
  result: DecodeResult,
  provider: string,
  now = new Date(),
) {
  const named = identify(result);
  const patch = Object.fromEntries(
    Object.entries({
      make: result.make,
      model: named.model,
      generation: named.generation,
      body: named.body,
      trim: result.trim,
      variant: named.variant,
      engine: result.engine,
      fuel: result.fuel,
      powerPs: result.powerPs,
      transmission: result.transmission,
      drivetrain: result.drivetrain,
      modelYear: result.modelYear,
      firstRegistered: result.firstRegistered,
      paintCode: result.paint?.code,
      paintName: result.paint?.name,
      interiorCode: result.upholstery?.code,
      interiorName: result.upholstery?.name,
      wheelCode: result.wheels?.code,
      wheelName: result.wheels?.name,
    }).filter(([, v]) => v !== null && v !== undefined && v !== ""),
  );
  await db
    .update(t.vehicles)
    .set({ ...patch, decodedAt: now, decodeProvider: provider })
    .where(eq(t.vehicles.id, vehicleId));
  // Fill in a missing VIN/registration, unless another vehicle row already owns it.
  for (const [col, value] of [
    ["vin", result.vin ? normaliseVin(result.vin) : null],
    ["vrm", result.vrm ? normaliseVrm(result.vrm) : null],
  ] as const) {
    if (!value) continue;
    const column = col === "vin" ? t.vehicles.vin : t.vehicles.vrm;
    const [owner] = await db
      .select({ id: t.vehicles.id })
      .from(t.vehicles)
      .where(eq(column, value));
    if (!owner)
      await db
        .update(t.vehicles)
        .set({ [col]: value })
        .where(and(eq(t.vehicles.id, vehicleId), sql`${column} is null`));
  }

  const codes = [result.paint, result.wheels, result.upholstery, ...result.options]
    .filter((o): o is NonNullable<typeof o> => !!o)
    .map((o) => o.code);
  await setVehicleOptions(
    db,
    vehicleId,
    "build_sheet",
    [...new Set(codes)].map((code) => ({ code, source: "build_sheet", confidence: 1 })),
  );
  await rematchVehicle(db, vehicleId);
}

/** Decode one vehicle by id and apply the result. Used by the job handler and the admin page. */
export async function decodeAndApply(
  db: DB,
  vehicleId: number,
  opts: { provider?: DecodeProvider; now?: Date; force?: boolean } = {},
): Promise<DecodeOutcome> {
  const [v] = await db.select().from(t.vehicles).where(eq(t.vehicles.id, vehicleId));
  if (!v) return { status: "no_identifier" };
  const outcome = await decode(
    db,
    { vin: v.vin, vrm: v.vrm, makeHint: v.make, modelHint: v.model, yearHint: v.modelYear },
    opts,
  );
  if (outcome.status === "decoded")
    await applyDecode(db, vehicleId, outcome.result, outcome.provider, opts.now);
  return outcome;
}

/** Queue a decode for a vehicle that has no build sheet yet. */
export async function queueDecode(db: DB, vehicleId: number, runAfter?: Date) {
  return enqueue(db, "decode_vehicle", { vehicleId }, runAfter);
}

/** Job handler: decode, and if the cap is reached try again after midnight (UTC). */
export async function decodeJob(db: DB, payload: Record<string, unknown>) {
  const vehicleId = Number(payload.vehicleId);
  const outcome = await decodeAndApply(db, vehicleId);
  if (outcome.status === "cap_reached") {
    const now = new Date();
    const retry =
      outcome.cap === "daily"
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5))
        : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 5));
    await queueDecode(db, vehicleId, retry);
  }
  if (outcome.status === "error") throw new Error(outcome.error); // retried with back-off
}
