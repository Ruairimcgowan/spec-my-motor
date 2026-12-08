/**
 * Demo listings: ~50 realistic cars across the BMW G20 3 Series, BMW G80 M3 and Audi B9 A4/S4.
 *
 * Generated with a fixed random seed, so every run produces exactly the same cars. A handful of
 * hand-written "scenario" cars sit alongside the random ones to demonstrate exact matches and
 * near misses (see SCENARIOS at the bottom).
 *
 * About 1 in 5 cars has no build sheet: their options come from the dealer's description
 * ("mentioned by seller", confidence 0.7) and from the trim's standard equipment.
 *
 * Registrations follow the NI format (three letters including Z, up to four digits) but are
 * made up; VINs use the real manufacturer prefix (WBA = BMW, WAU = Audi) with made-up serials.
 */
import { catalogSeed, trimStandardSeed } from "./catalog";
import { dealerSeed } from "./dealers";

export type SeedOption = {
  code: string;
  source: "build_sheet" | "trim_standard" | "listing_text";
  confidence: number;
  evidence?: string;
};

export type ListingSeed = {
  ref: string;
  dealerSlug: string;
  status: "live" | "sold" | "removed";
  daysAgo: number;
  price: number;
  mileage: number;
  vrm: string;
  vin: string;
  title: string;
  description: string;
  vehicle: {
    make: string;
    model: string;
    generation: string;
    body: string;
    trim: string;
    variant: string;
    engine: string;
    fuel: string;
    powerPs: number;
    transmission: string;
    drivetrain: string;
    modelYear: number;
    firstRegistered: string;
    paintCode: string | null;
    paintName: string | null;
    interiorCode: string | null;
    interiorName: string | null;
    wheelCode: string | null;
    wheelName: string | null;
    decoded: boolean;
  };
  options: SeedOption[];
  /**
   * The car's true factory build, even when the listing has no build sheet yet. The mock decode
   * provider returns this, so "decoding" a demo car reveals what it really has.
   */
  buildSheet: { paint: string; wheel: string | null; upholstery: string | null; codes: string[] };
};

// ---------------------------------------------------------------------------------------------
// Deterministic random numbers (mulberry32)
// ---------------------------------------------------------------------------------------------
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type R = () => number;
const pick = <T>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const chance = (r: R, p: number) => r() < p;
const between = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

function weighted<T>(r: R, xs: readonly [T, number][]): T {
  const total = xs.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of xs) {
    if ((x -= w) < 0) return v;
  }
  return xs[xs.length - 1][0];
}

const nameOf = (make: string, code: string) =>
  catalogSeed.find((c) => c.make === make && c.code === code)?.name ?? code;

const VIN_CHARS = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";
function fakeVin(r: R, wmi: string) {
  let s = wmi;
  while (s.length < 17) s += VIN_CHARS[Math.floor(r() * VIN_CHARS.length)];
  return s;
}
const LETTERS = "ABCDEFGHJKLMNOPRSTUVWXY";
function fakeNiVrm(r: R) {
  const l1 = LETTERS[Math.floor(r() * LETTERS.length)];
  const l2 = LETTERS[Math.floor(r() * LETTERS.length)];
  return `${l1}${l2}Z ${between(r, 100, 9999)}`;
}

/** Dealers price to end in 95 or 995. */
function dealerPrice(raw: number) {
  return Math.max(4995, Math.round(raw / 500) * 500 - 5);
}

// ---------------------------------------------------------------------------------------------
// Model definitions
// ---------------------------------------------------------------------------------------------

export type Variant = {
  make: "BMW" | "Audi";
  model: string;
  generation: string;
  variant: string;
  trims: string[];
  bodies: string[];
  engine: string;
  fuel: string;
  powerPs: number;
  transmission: string;
  drivetrain: string;
  years: [number, number];
  /** Rough used price (£) for the oldest year at average mileage, and the step per newer year. */
  basePrice: number;
  yearStep: number;
};

export const VARIANTS: Variant[] = [
  {
    make: "BMW",
    model: "3 Series",
    generation: "G20",
    variant: "320i",
    trims: ["Sport", "M Sport"],
    bodies: ["Saloon"],
    engine: "2.0 petrol",
    fuel: "Petrol",
    powerPs: 184,
    transmission: "Automatic",
    drivetrain: "RWD",
    years: [2019, 2023],
    basePrice: 15500,
    yearStep: 1700,
  },
  {
    make: "BMW",
    model: "3 Series",
    generation: "G20",
    variant: "320d",
    trims: ["Sport", "M Sport"],
    bodies: ["Saloon"],
    engine: "2.0 diesel",
    fuel: "Diesel",
    powerPs: 190,
    transmission: "Automatic",
    drivetrain: "RWD",
    years: [2019, 2024],
    basePrice: 16000,
    yearStep: 1800,
  },
  {
    make: "BMW",
    model: "3 Series",
    generation: "G20",
    variant: "320d xDrive",
    trims: ["M Sport"],
    bodies: ["Saloon"],
    engine: "2.0 diesel",
    fuel: "Diesel",
    powerPs: 190,
    transmission: "Automatic",
    drivetrain: "AWD",
    years: [2020, 2024],
    basePrice: 18000,
    yearStep: 1900,
  },
  {
    make: "BMW",
    model: "3 Series",
    generation: "G20",
    variant: "330e",
    trims: ["Sport", "M Sport"],
    bodies: ["Saloon"],
    engine: "2.0 petrol plug-in hybrid",
    fuel: "Plug-in hybrid",
    powerPs: 292,
    transmission: "Automatic",
    drivetrain: "RWD",
    years: [2020, 2025],
    basePrice: 17500,
    yearStep: 2100,
  },
  {
    make: "BMW",
    model: "3 Series",
    generation: "G20",
    variant: "M340i xDrive",
    trims: ["M Sport"],
    bodies: ["Saloon"],
    engine: "3.0 petrol",
    fuel: "Petrol",
    powerPs: 374,
    transmission: "Automatic",
    drivetrain: "AWD",
    years: [2019, 2025],
    basePrice: 27000,
    yearStep: 2600,
  },
  {
    make: "BMW",
    model: "M3",
    generation: "G80",
    variant: "M3 Competition",
    trims: ["Competition"],
    bodies: ["Saloon"],
    engine: "3.0 petrol (S58)",
    fuel: "Petrol",
    powerPs: 510,
    transmission: "Automatic",
    drivetrain: "RWD",
    years: [2021, 2023],
    basePrice: 49000,
    yearStep: 3800,
  },
  {
    make: "BMW",
    model: "M3",
    generation: "G80",
    variant: "M3 Competition xDrive",
    trims: ["Competition"],
    bodies: ["Saloon"],
    engine: "3.0 petrol (S58)",
    fuel: "Petrol",
    powerPs: 510,
    transmission: "Automatic",
    drivetrain: "AWD",
    years: [2022, 2025],
    basePrice: 55500,
    yearStep: 4200,
  },
  {
    make: "Audi",
    model: "A4",
    generation: "B9",
    variant: "35 TFSI",
    trims: ["Sport", "S line"],
    bodies: ["Saloon", "Avant"],
    engine: "2.0 petrol",
    fuel: "Petrol",
    powerPs: 150,
    transmission: "Automatic",
    drivetrain: "FWD",
    years: [2019, 2023],
    basePrice: 14000,
    yearStep: 1500,
  },
  {
    make: "Audi",
    model: "A4",
    generation: "B9",
    variant: "40 TFSI",
    trims: ["S line", "Black Edition"],
    bodies: ["Saloon", "Avant"],
    engine: "2.0 petrol",
    fuel: "Petrol",
    powerPs: 204,
    transmission: "Automatic",
    drivetrain: "FWD",
    years: [2019, 2024],
    basePrice: 16000,
    yearStep: 1700,
  },
  {
    make: "Audi",
    model: "A4",
    generation: "B9",
    variant: "40 TDI quattro",
    trims: ["S line", "Black Edition", "Vorsprung"],
    bodies: ["Saloon", "Avant"],
    engine: "2.0 diesel",
    fuel: "Diesel",
    powerPs: 204,
    transmission: "Automatic",
    drivetrain: "AWD",
    years: [2019, 2024],
    basePrice: 17000,
    yearStep: 1800,
  },
  {
    make: "Audi",
    model: "S4",
    generation: "B9",
    variant: "S4 TDI quattro",
    trims: ["S4", "Vorsprung"],
    bodies: ["Saloon", "Avant"],
    engine: "3.0 V6 diesel",
    fuel: "Diesel",
    powerPs: 341,
    transmission: "Automatic",
    drivetrain: "AWD",
    years: [2019, 2023],
    basePrice: 25000,
    yearStep: 2400,
  },
];

const BMW_G20_PAINTS: [string, number][] = [
  ["475", 5],
  ["A96", 4],
  ["C4P", 3],
  ["300", 2],
  ["C31", 3],
  ["C3Z", 2],
  ["C4W", 2],
  ["668", 1],
  ["416", 1],
  ["A75", 1],
];
const BMW_G80_PAINTS: [string, number][] = [
  ["475", 3],
  ["C4P", 4],
  ["C4G", 3],
  ["C31", 3],
  ["300", 2],
  ["C4H", 2],
  ["C3G", 1],
  ["C3Z", 1],
];
const AUDI_PAINTS: [string, number][] = [
  ["LY9T", 5],
  ["LS9R", 3],
  ["LX5H", 3],
  ["LZ7S", 4],
  ["LY9C", 2],
  ["LZ7G", 2],
  ["LX7L", 2],
  ["LX7H", 1],
];

const AUDI_WHEELS = [
  '17" 5-arm design',
  '18" 5-arm Y-spoke design',
  '18" 10-spoke star design',
  '19" 5-V-spoke star design (Audi Sport)',
];

// ---------------------------------------------------------------------------------------------
// Options per model (probability of each optional extra)
// ---------------------------------------------------------------------------------------------

function g20Options(
  r: R,
  v: Variant,
  trim: string,
  year: number,
): { codes: string[]; wheel: string; upholstery: string } {
  const lci = year >= 2023;
  const codes = new Set<string>(["5A2", "302"]);
  if (trim === "M Sport") ["337", "704", "715", "481"].forEach((c) => codes.add(c));
  if (lci || chance(r, 0.55)) codes.add("6U3");
  if (lci || chance(r, 0.5)) codes.add("4UR");
  if (chance(r, 0.8)) codes.add("494");
  if (chance(r, 0.55)) codes.add("3AG");
  if (chance(r, 0.4)) codes.add("430");
  if (chance(r, 0.4)) codes.add("5AS");
  if (chance(r, 0.15)) codes.add("5AU");
  if (chance(r, 0.25)) codes.add("5AL");
  if (chance(r, 0.25)) codes.add("403");
  if (chance(r, 0.2)) codes.add("459");
  if (chance(r, 0.2)) codes.add("5DN");
  if (chance(r, 0.45)) codes.add("2TB");
  // Packs: listed by pack code only, to exercise pack expansion.
  if (chance(r, 0.3)) codes.add("ZGM");
  else {
    if (chance(r, 0.3)) codes.add("248");
    if (chance(r, 0.3)) codes.add("322");
    if (chance(r, 0.4)) codes.add("6NW");
  }
  if (chance(r, 0.3)) codes.add("Z0J");
  else {
    if (chance(r, 0.2)) codes.add("610");
    if (chance(r, 0.3)) codes.add("688");
  }
  if (chance(r, 0.25)) codes.add("Z0C");
  else if (chance(r, 0.3)) codes.add("5AC");
  if (v.variant === "M340i xDrive") {
    codes.add("2T4");
    codes.add("2NH");
    if (chance(r, 0.5)) codes.add("2VF");
    if (chance(r, 0.4)) codes.add("760");
  } else if (trim === "M Sport" && chance(r, 0.2)) codes.add("ZMS");
  if (codes.has("6NW") || codes.has("ZGM")) codes.add("6WD");
  const wheel =
    trim === "Sport"
      ? "780"
      : lci
        ? weighted(r, [
            ["848M", 2],
            ["791M", 1],
          ])
        : weighted(r, [
            ["790M", 2],
            ["791M", 1],
            ["792M", 1],
          ]);
  const upholstery = weighted(r, [
    ["MAH7", 5],
    ["MAMU", 2],
    ["MAPQ", 1],
    ["MAOI", 1],
  ]);
  return { codes: [...codes], wheel, upholstery };
}

function g80Options(r: R): { codes: string[]; wheel: string; upholstery: string | null } {
  const codes = new Set<string>(["6U3", "302", "2VF", "494", "3AG"]);
  if (chance(r, 0.4)) codes.add("248");
  if (chance(r, 0.5)) codes.add("322");
  if (chance(r, 0.5)) codes.add("430");
  if (chance(r, 0.6)) codes.add("4UR");
  if (chance(r, 0.55)) codes.add("610");
  if (chance(r, 0.6)) codes.add("688");
  if (chance(r, 0.5)) codes.add("6NW");
  if (chance(r, 0.2)) codes.add("6U8");
  if (chance(r, 0.3)) codes.add("5DN");
  if (chance(r, 0.4)) codes.add("5AS");
  if (chance(r, 0.3)) codes.add("5AU");
  if (chance(r, 0.6)) codes.add("5AC");
  if (chance(r, 0.4)) codes.add("5AZ");
  if (chance(r, 0.5)) codes.add("7M9");
  if (chance(r, 0.2)) codes.add("71C");
  const buckets = chance(r, 0.35);
  if (buckets) codes.add("48C");
  else {
    codes.add("459");
    if (chance(r, 0.3)) codes.add("453"); // ventilation can't be combined with buckets (48C)
  }
  if (chance(r, 0.3)) codes.add("7ME");
  else if (chance(r, 0.3)) codes.add("403"); // sunroof can't be combined with 7ME
  if (codes.has("6NW")) codes.add("6WD");
  let wheel = weighted(r, [
    ["1T6", 2],
    ["1T7", 2],
    ["1T8", 1],
    ["1T9", 2],
  ]);
  if (chance(r, 0.15)) {
    codes.add("2NK");
    wheel = "1T8"; // ordering guide: 2NK requires 1T8 (or 1U0)
  }
  // 48C cannot be ordered with VATQ/VBTQ — bucket-seat upholstery code not verified, so left blank.
  const upholstery = buckets
    ? null
    : weighted(r, [
        ["VATQ", 3],
        ["VBTQ", 1],
      ]);
  return { codes: [...codes], wheel, upholstery };
}

function b9Options(r: R, v: Variant, trim: string, year: number): string[] {
  const facelift = year >= 2020;
  const codes = new Set<string>();
  const upper = trim === "Black Edition" || trim === "Vorsprung" || v.model === "S4";
  if (upper || chance(r, 0.5)) codes.add("9S8");
  if (chance(r, 0.75)) codes.add("4A3");
  if (chance(r, 0.6)) codes.add("7X2");
  if (chance(r, 0.5)) codes.add("KA2");
  if (trim === "Vorsprung" || chance(r, 0.25)) codes.add("8T5");
  else codes.add("8T6");
  if (trim === "Vorsprung" || chance(r, 0.2)) codes.add("KS1");
  if (trim === "Vorsprung" || chance(r, 0.25)) codes.add("3FU");
  if (chance(r, 0.3)) codes.add("6XL");
  if (trim === "Vorsprung" || chance(r, 0.25)) codes.add("WB3");
  else {
    if (chance(r, 0.3)) codes.add("4I3");
    if (chance(r, 0.2)) codes.add("9VS");
  }
  if (chance(r, 0.4)) codes.add("WB4");
  if (trim !== "Sport" && chance(r, 0.2)) codes.add("WB7");
  else if (chance(r, 0.3)) codes.add("QQ2");
  const matrix = trim === "Vorsprung" || v.model === "S4" || chance(r, 0.3);
  if (matrix) codes.add(facelift ? "8IY" : "8G4");
  else if (facelift) codes.add("8IT");
  return [...codes];
}

// ---------------------------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------------------------

function describe(make: string, opts: string[], extra: string[]): string {
  const highlights = opts
    .filter((c) => {
      const cat = catalogSeed.find((e) => e.make === make && e.code === c);
      return (
        cat &&
        !["paint", "wheels", "upholstery"].includes(cat.category) &&
        !["302", "5A2"].includes(c)
      );
    })
    .map((c) => nameOf(make, c));
  return [
    ...extra,
    highlights.length ? `Highlights: ${highlights.join(", ")}.` : "",
    "Full service history. Two keys. HPI clear. Finance available, part exchange welcome.",
  ]
    .filter(Boolean)
    .join(" ");
}

export type Build = {
  variant: Variant;
  trim: string;
  body: string;
  year: number;
  paint: string;
  wheel: string | null;
  wheelName: string | null;
  upholstery: string | null;
  interiorName: string | null;
  codes: string[];
};

function buildListing(
  r: R,
  i: number,
  b: Build,
  opts: {
    decoded: boolean;
    dealerSlug?: string;
    status?: ListingSeed["status"];
    price?: number;
    mileage?: number;
    mention?: string[];
  },
): ListingSeed {
  const { variant: v } = b;
  const age = 2026.9 - b.year;
  const mileage =
    opts.mileage ?? Math.max(1500, Math.round((age * between(r, 5500, 11000)) / 100) * 100);
  const expected = age * 8000;
  const price =
    opts.price ??
    dealerPrice(
      v.basePrice +
        (b.year - v.years[0]) * v.yearStep -
        (mileage - expected) * 0.06 +
        b.codes.length * 120,
    );
  const month = between(r, 1, 12);
  const vin = fakeVin(r, v.make === "BMW" ? "WBA" : "WAU");
  const paintName = nameOf(v.make, b.paint);
  const title =
    `${b.year} ${v.make} ${v.model === "M3" || v.model === "S4" ? v.variant : `${v.model} ${v.variant}`} ${b.trim === "Competition" || b.trim === "S4" ? "" : b.trim} ${b.body === "Saloon" ? "" : b.body}`
      .replace(/\s+/g, " ")
      .trim();

  // Everything a build sheet would list: paint, wheels, upholstery and options.
  const all = [
    b.paint,
    ...(b.wheel ? [b.wheel] : []),
    ...(b.upholstery ? [b.upholstery] : []),
    ...b.codes,
  ];
  let options: SeedOption[];
  // Dealers mention most options, but rarely all of them.
  const mentioned = opts.mention ?? all.filter((c) => c === b.paint || chance(r, 0.75));
  if (opts.decoded) {
    options = all.map((code) => ({ code, source: "build_sheet" as const, confidence: 1 }));
  } else {
    const std =
      trimStandardSeed.find(
        (t) => t.make === v.make && t.generation === v.generation && t.trim === b.trim,
      )?.codes ?? [];
    const fromText: SeedOption[] = mentioned.map((code) => ({
      code,
      source: "listing_text",
      confidence: 0.7,
      evidence: `Description mentions "${nameOf(v.make, code)}"`,
    }));
    const fromTrim: SeedOption[] = std.map((code) => ({
      code,
      source: "trim_standard",
      confidence: 0.9,
    }));
    options = [...fromTrim, ...fromText.filter((o) => !std.includes(o.code))];
  }
  const intro = `${b.year} ${v.make} ${v.variant} ${b.trim} ${b.body.toLowerCase()} in ${paintName}${b.interiorName ? ` with ${b.interiorName}` : ""}.`;
  const description = describe(v.make, opts.decoded ? b.codes : mentioned, [intro]);

  return {
    ref: `DEMO-${String(i).padStart(3, "0")}`,
    dealerSlug: opts.dealerSlug ?? pick(r, dealerSeed).slug,
    status: opts.status ?? "live",
    daysAgo: between(r, 0, 40),
    price,
    mileage,
    vrm: fakeNiVrm(r),
    vin,
    title,
    description,
    vehicle: {
      make: v.make,
      model: v.model,
      generation: v.generation,
      body: b.body,
      trim: b.trim,
      variant: v.variant,
      engine: v.engine,
      fuel: v.fuel,
      powerPs:
        v.make === "BMW" && v.generation === "G80" && b.year >= 2024 && v.drivetrain === "AWD"
          ? 530
          : v.powerPs,
      transmission: v.transmission,
      drivetrain: v.drivetrain,
      modelYear: b.year,
      firstRegistered: `${b.year}-${String(month).padStart(2, "0")}-01`,
      paintCode: opts.decoded ? b.paint : null,
      paintName,
      interiorCode: opts.decoded ? b.upholstery : null,
      interiorName: b.interiorName,
      wheelCode: opts.decoded ? b.wheel : null,
      wheelName: b.wheelName,
      decoded: opts.decoded,
    },
    options,
    buildSheet: { paint: b.paint, wheel: b.wheel, upholstery: b.upholstery, codes: b.codes },
  };
}

export function randomBuild(r: R, v: Variant): Build {
  const trim = pick(r, v.trims);
  const body = pick(r, v.bodies);
  const year = between(r, v.years[0], v.years[1]);
  if (v.make === "BMW" && v.generation === "G20") {
    const o = g20Options(r, v, trim, year);
    return {
      variant: v,
      trim,
      body,
      year,
      paint: weighted(r, BMW_G20_PAINTS),
      wheel: o.wheel,
      wheelName: nameOf("BMW", o.wheel),
      upholstery: o.upholstery,
      interiorName: nameOf("BMW", o.upholstery),
      codes: o.codes,
    };
  }
  if (v.make === "BMW") {
    const o = g80Options(r);
    return {
      variant: v,
      trim,
      body,
      year,
      paint: weighted(r, BMW_G80_PAINTS),
      wheel: o.wheel,
      wheelName: nameOf("BMW", o.wheel),
      upholstery: o.upholstery,
      interiorName: o.upholstery
        ? nameOf("BMW", o.upholstery)
        : "Merino leather (M Carbon bucket seats)",
      codes: o.codes,
    };
  }
  return {
    variant: v,
    trim,
    body,
    year,
    paint: weighted(r, AUDI_PAINTS),
    wheel: null,
    wheelName: pick(r, AUDI_WHEELS),
    upholstery: null,
    interiorName: weighted(r, [
      ["Black leather", 3],
      ["Rock Grey leather", 1],
      ["Black Alcantara/leather", 1],
    ]),
    codes: b9Options(r, v, trim, year),
  };
}

const variant = (name: string) => VARIANTS.find((v) => v.variant === name)!;

/**
 * Hand-written cars that make the demo searches interesting:
 * 1. "Black Sapphire M3 Competition xDrive, carbon buckets, HUD, Harman Kardon, under £70k":
 *    two exact matches + near misses (wrong colour; no buckets; buckets only mentioned by seller).
 * 2. "Portimao Blue 330e M Sport with the Technology Pack, heated seats and a sunroof":
 *    one exact match, one missing only the sunroof.
 * 3. "Navarra Blue S4 with head-up display and Bang & Olufsen": one exact, one via the pack.
 */
function scenarios(r: R): ListingSeed[] {
  const out: ListingSeed[] = [];
  const m3x = variant("M3 Competition xDrive");
  const base80 = ["6U3", "302", "2VF", "494", "3AG", "459", "4UR", "5AC", "322"];
  const m3 = (
    i: number,
    paint: string,
    codes: string[],
    o: Parameters<typeof buildListing>[3],
    year = 2023,
  ) =>
    buildListing(
      r,
      i,
      {
        variant: m3x,
        trim: "Competition",
        body: "Saloon",
        year,
        paint,
        wheel: "1T9",
        wheelName: nameOf("BMW", "1T9"),
        upholstery: codes.includes("48C") ? null : "VATQ",
        interiorName: codes.includes("48C")
          ? "Merino leather (M Carbon bucket seats)"
          : nameOf("BMW", "VATQ"),
        codes: [...base80.filter((c) => !(codes.includes("48C") && c === "459")), ...codes],
      },
      o,
    );
  out.push(
    m3(901, "475", ["48C", "610", "688", "7M9", "5AZ"], {
      decoded: true,
      dealerSlug: "kestrel-prestige-belfast",
      price: 64995,
      mileage: 14200,
    }),
  );
  out.push(
    m3(
      902,
      "475",
      ["48C", "610", "688", "2NK"],
      { decoded: true, dealerSlug: "larchfield-autos-lisburn", price: 68495, mileage: 9800 },
      2024,
    ),
  );
  out.push(
    m3(903, "C4P", ["48C", "610", "688"], {
      decoded: true,
      dealerSlug: "kestrel-prestige-belfast",
      price: 62995,
      mileage: 17600,
    }),
  );
  out.push(
    m3(904, "475", ["610", "688", "453"], {
      decoded: true,
      dealerSlug: "harbourview-autos-bangor",
      price: 61495,
      mileage: 21000,
    }),
  );
  out.push(
    m3(905, "475", ["48C", "610", "688"], {
      decoded: false,
      dealerSlug: "loughshore-premium-craigavon",
      price: 63995,
      mileage: 16400,
      mention: ["475", "48C", "610", "688"],
    }),
  );

  const e330 = variant("330e");
  const g20 = (i: number, codes: string[], o: Parameters<typeof buildListing>[3]) =>
    buildListing(
      r,
      i,
      {
        variant: e330,
        trim: "M Sport",
        body: "Saloon",
        year: 2023,
        paint: "C31",
        wheel: "848M",
        wheelName: nameOf("BMW", "848M"),
        upholstery: "MAH7",
        interiorName: nameOf("BMW", "MAH7"),
        codes: ["5A2", "302", "337", "704", "715", "481", "6U3", "4UR", "494", "3AG", ...codes],
      },
      o,
    );
  out.push(
    g20(906, ["Z0J", "403", "ZGM", "6WD"], {
      decoded: true,
      dealerSlug: "ravensdale-car-co-newry",
      price: 31495,
      mileage: 18800,
    }),
  );
  out.push(
    g20(907, ["Z0J", "430"], {
      decoded: true,
      dealerSlug: "larchfield-autos-lisburn",
      price: 29995,
      mileage: 24500,
    }),
  );

  const s4 = variant("S4 TDI quattro");
  const audi = (i: number, codes: string[], o: Parameters<typeof buildListing>[3]) =>
    buildListing(
      r,
      i,
      {
        variant: s4,
        trim: "Vorsprung",
        body: "Avant",
        year: 2022,
        paint: "LX5H",
        wheel: null,
        wheelName: AUDI_WHEELS[3],
        upholstery: null,
        interiorName: "Black Nappa leather",
        codes: ["9S8", "4A3", "7X2", "KA2", "8T5", "3FU", "8IY", "WB4", ...codes],
      },
      o,
    );
  out.push(
    audi(908, ["KS1", "9VS", "4I3"], {
      decoded: true,
      dealerSlug: "silverbirch-motor-house-ballymena",
      price: 38995,
      mileage: 27400,
    }),
  );
  out.push(
    audi(909, ["KS1", "WB3"], {
      decoded: true,
      dealerSlug: "whinstone-performance-coleraine",
      price: 36495,
      mileage: 33100,
    }),
  );
  return out;
}

export function generateListings(): ListingSeed[] {
  const r = rng(20261207);
  const plan: [string, number][] = [
    ["320i", 3],
    ["320d", 4],
    ["320d xDrive", 3],
    ["330e", 4],
    ["M340i xDrive", 5],
    ["M3 Competition", 4],
    ["M3 Competition xDrive", 5],
    ["35 TFSI", 3],
    ["40 TFSI", 3],
    ["40 TDI quattro", 4],
    ["S4 TDI quattro", 3],
  ];
  const out: ListingSeed[] = [];
  let i = 1;
  for (const [name, n] of plan) {
    for (let k = 0; k < n; k++) {
      const decoded = !chance(r, 0.2);
      const status = weighted<ListingSeed["status"]>(r, [
        ["live", 18],
        ["sold", 1],
        ["removed", 1],
      ]);
      out.push(buildListing(r, i++, randomBuild(r, variant(name)), { decoded, status }));
    }
  }
  // Taycans come from their own random sequence, so adding them didn't change any other car.
  return [...out, ...scenarios(r), ...taycans(rng(20261208))];
}

// ---------------------------------------------------------------------------------------------
// Porsche Taycan (J1). Hand-written rather than generated: Porsche paint and wheel codes aren't in
// the catalogue (they couldn't be verified), so these cars carry paint names only, and all have
// decoded build sheets of the Taycan options we do list.
// ---------------------------------------------------------------------------------------------
type TaycanSpec = {
  i: number;
  variant: string;
  body: "Saloon" | "Sport Turismo" | "Cross Turismo";
  year: number;
  paint: string;
  powerPs: number;
  battery: string;
  drivetrain: "RWD" | "AWD";
  codes: string[];
  price: number;
  mileage: number;
  dealerSlug: string;
  status?: ListingSeed["status"];
};

const TAYCANS: TaycanSpec[] = [
  {
    i: 920,
    variant: "4S",
    body: "Saloon",
    year: 2021,
    paint: "Frozen Blue Metallic",
    powerPs: 571,
    battery: "Performance Battery Plus",
    drivetrain: "AWD",
    codes: ["9VJ", "JH1", "KS1", "1BK", "4D3", "8LH"],
    price: 46995,
    mileage: 31200,
    dealerSlug: "kestrel-prestige-belfast",
  },
  {
    i: 921,
    variant: "4",
    body: "Cross Turismo",
    year: 2022,
    paint: "Volcano Grey Metallic",
    powerPs: 476,
    battery: "Performance Battery Plus",
    drivetrain: "AWD",
    codes: ["1BK", "3FG", "4A4"],
    price: 49995,
    mileage: 22800,
    dealerSlug: "silverbirch-motor-house-ballymena",
  },
  {
    i: 922,
    variant: "GTS",
    body: "Sport Turismo",
    year: 2023,
    paint: "Jet Black Metallic",
    powerPs: 598,
    battery: "Performance Battery Plus",
    drivetrain: "AWD",
    codes: ["8LH", "0N5", "1BK", "JH1", "3FG"],
    price: 74995,
    mileage: 12400,
    dealerSlug: "whinstone-performance-coleraine",
  },
  {
    i: 923,
    variant: "Turbo",
    body: "Saloon",
    year: 2020,
    paint: "Carrara White Metallic",
    powerPs: 680,
    battery: "Performance Battery Plus",
    drivetrain: "AWD",
    codes: ["1BK", "0N5", "KS1", "9R1"],
    price: 54995,
    mileage: 38900,
    dealerSlug: "larchfield-autos-lisburn",
  },
  {
    i: 924,
    variant: "Taycan",
    body: "Saloon",
    year: 2022,
    paint: "Ice Grey Metallic",
    powerPs: 408,
    battery: "Performance Battery",
    drivetrain: "RWD",
    codes: ["4A4"],
    price: 39995,
    mileage: 27600,
    dealerSlug: "harbourview-autos-bangor",
  },
  {
    i: 925,
    variant: "4S",
    body: "Saloon",
    year: 2025,
    paint: "Gentian Blue Metallic",
    powerPs: 544,
    battery: "Performance Battery",
    drivetrain: "AWD",
    codes: ["9VJ", "JH1", "KS1", "4D3", "1BK"],
    price: 89995,
    mileage: 4100,
    dealerSlug: "kestrel-prestige-belfast",
  },
  {
    i: 926,
    variant: "Turbo S",
    body: "Saloon",
    year: 2021,
    paint: "Jet Black Metallic",
    powerPs: 761,
    battery: "Performance Battery Plus",
    drivetrain: "AWD",
    codes: ["9VJ", "0N5", "9R1", "KS1", "JH1", "8LH", "1BK", "4D3"],
    price: 64995,
    mileage: 24300,
    dealerSlug: "loughshore-premium-craigavon",
  },
  {
    i: 927,
    variant: "4S",
    body: "Cross Turismo",
    year: 2024,
    paint: "Frozen Blue Metallic",
    powerPs: 571,
    battery: "Performance Battery Plus",
    drivetrain: "AWD",
    codes: ["1BK", "3FG", "KS1"],
    price: 79995,
    mileage: 9800,
    dealerSlug: "ravensdale-car-co-newry",
    status: "sold",
  },
];

function taycans(r: R): ListingSeed[] {
  return TAYCANS.map((t) => {
    const name = `Taycan${t.variant === "Taycan" ? "" : ` ${t.variant}`}`;
    const highlights = t.codes.map((c) => nameOf("Porsche", c));
    return {
      ref: `DEMO-${t.i}`,
      dealerSlug: t.dealerSlug,
      status: t.status ?? "live",
      daysAgo: between(r, 0, 40),
      price: t.price,
      mileage: t.mileage,
      vrm: fakeNiVrm(r),
      vin: fakeVin(r, "WP0"),
      title: `${t.year} Porsche ${name}${t.body === "Saloon" ? "" : ` ${t.body}`}`,
      description: [
        `${t.year} Porsche ${name} ${t.body.toLowerCase()} in ${t.paint}, ${t.battery}.`,
        `Highlights: ${highlights.join(", ")}.`,
        "Full Porsche service history. Two keys. Balance of battery warranty.",
      ].join(" "),
      vehicle: {
        make: "Porsche",
        model: "Taycan",
        generation: "J1",
        body: t.body,
        trim: t.variant,
        variant: t.variant,
        engine: `Electric, ${t.battery}`,
        fuel: "Electric",
        powerPs: t.powerPs,
        transmission: "Automatic",
        drivetrain: t.drivetrain,
        modelYear: t.year,
        firstRegistered: `${t.year}-${String(between(r, 1, 12)).padStart(2, "0")}-01`,
        paintCode: null,
        paintName: t.paint,
        interiorCode: null,
        interiorName: "Black leather",
        wheelCode: null,
        wheelName: null,
        decoded: true,
      },
      options: t.codes.map((code) => ({ code, source: "build_sheet" as const, confidence: 1 })),
      buildSheet: { paint: "", wheel: null, upholstery: null, codes: t.codes },
    };
  });
}
