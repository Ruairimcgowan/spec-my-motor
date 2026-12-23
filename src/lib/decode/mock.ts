/**
 * The default decode provider for development and tests. It costs nothing and never touches the
 * network.
 *
 * - For the demo cars (seed data) it returns each car's true factory build, so decoding a car
 *   that only had "mentioned by seller" options turns them into confirmed build-sheet facts.
 * - For any other VIN/registration it answers "no data". It must never make up a build for a real
 *   car, because the site shows builds as confirmed facts.
 * - Automated tests set DECODE_MOCK_INVENT=true to get a plausible made-up build instead, always
 *   the same one for the same VIN/registration.
 * - VINs or registrations containing "NOTFOUND" return "no data", and "FAIL" throws, so the
 *   error paths can be tested.
 */
import { config } from "@/lib/config";
import { catalogSeed } from "@/seed/catalog";
import { generateListings, randomBuild, rng, VARIANTS, type Build } from "@/seed/listings";
import { normaliseVin, normaliseVrm } from "@/lib/listings";
import type { DecodeProvider, DecodeRequest, DecodeResult } from "./types";

const nameOf = (make: string, code: string) =>
  catalogSeed.find((c) => c.make === make && c.code === code)?.name;

let demoIndex: Map<string, ReturnType<typeof generateListings>[number]> | null = null;
function demoCars() {
  if (!demoIndex) {
    demoIndex = new Map();
    for (const l of generateListings()) {
      demoIndex.set(`vin:${normaliseVin(l.vin)}`, l);
      demoIndex.set(`vrm:${normaliseVrm(l.vrm)}`, l);
    }
  }
  return demoIndex;
}

/** FNV-1a: a small, stable string hash used to seed the random build. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function fromBuild(
  b: Pick<Build, "paint" | "wheel" | "upholstery" | "codes" | "trim" | "body" | "year"> & {
    variant: (typeof VARIANTS)[number];
  },
  ids: { vin: string | null; vrm: string | null },
  firstRegistered: string | null,
): DecodeResult {
  const v = b.variant;
  const opt = (code: string | null) => (code ? { code, name: nameOf(v.make, code) } : null);
  return {
    ...ids,
    make: v.make,
    model: v.model,
    generation: v.generation,
    body: b.body,
    trim: b.trim,
    variant: v.variant,
    engine: v.engine,
    fuel: v.fuel,
    powerPs: v.powerPs,
    transmission: v.transmission,
    drivetrain: v.drivetrain,
    modelYear: b.year,
    firstRegistered,
    paint: opt(b.paint),
    wheels: opt(b.wheel),
    upholstery: opt(b.upholstery),
    options: b.codes.map((code) => ({ code, name: nameOf(v.make, code) })),
  };
}

export class MockDecodeProvider implements DecodeProvider {
  readonly name = "mock";
  constructor(
    readonly costPence = 0,
    private readonly invent = config.decode.mockInvent,
  ) {}

  async decode(req: DecodeRequest): Promise<DecodeResult | null> {
    const vin = req.vin ? normaliseVin(req.vin) : null;
    const vrm = req.vrm ? normaliseVrm(req.vrm) : null;
    const key = vin ?? vrm;
    if (!key) return null;
    if (key.includes("FAIL")) throw new Error("Mock provider failure (requested by test VIN)");
    if (key.includes("NOTFOUND")) return null;

    // Demo cars: return their real build.
    const demo =
      (vin && demoCars().get(`vin:${vin}`)) || (vrm && demoCars().get(`vrm:${vrm}`)) || null;
    if (demo) {
      const variant = VARIANTS.find(
        (x) => x.variant === demo.vehicle.variant && x.make === demo.vehicle.make,
      );
      // Demo Taycans arrive already decoded; the mock has no Porsche builds to return.
      if (!variant) return null;
      return fromBuild(
        {
          variant,
          trim: demo.vehicle.trim,
          body: demo.vehicle.body,
          year: demo.vehicle.modelYear,
          ...demo.buildSheet,
        },
        { vin: normaliseVin(demo.vin), vrm: normaliseVrm(demo.vrm) },
        demo.vehicle.firstRegistered,
      );
    }

    if (!this.invent) return null;

    // Tests only: a made-up but plausible build, stable for this VIN/registration.
    const r = rng(hash(key));
    let make = req.makeHint ?? null;
    if (vin?.startsWith("WBA") || vin?.startsWith("WBS")) make = "BMW";
    if (vin?.startsWith("WAU") || vin?.startsWith("WUA")) make = "Audi";
    const sameMake = VARIANTS.filter((x) => !make || x.make.toLowerCase() === make.toLowerCase());
    const sameModel = sameMake.filter(
      (x) => x.model.toLowerCase() === req.modelHint?.trim().toLowerCase(),
    );
    const candidates = sameModel.length ? sameModel : sameMake;
    if (candidates.length === 0) return null; // a make the mock knows nothing about
    const variant = candidates[Math.floor(r() * candidates.length)];
    const b = randomBuild(r, variant);
    if (req.yearHint) b.year = req.yearHint;
    return fromBuild(
      b,
      { vin, vrm },
      `${b.year}-${String(1 + (hash(key) % 12)).padStart(2, "0")}-01`,
    );
  }
}
