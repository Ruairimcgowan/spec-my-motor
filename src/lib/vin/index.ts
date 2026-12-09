/**
 * Free VIN check: what the 17 characters say on their own, with no paid lookup.
 *
 * A VIN identifies the manufacturer (characters 1–3) everywhere, but what the rest encodes
 * varies by make and market: Mercedes puts the model code in 4–9 and the steering side in 10,
 * Audi/VW and Porsche put a model code in 7–8 and the model year in 10, and European BMWs
 * don't reliably encode the year. So each make only reports what its scheme really carries,
 * and anything else is left to the paid decoder (which also gives the factory options).
 */

export type VinBasic = {
  vin: string;
  /** False if it isn't 17 letters/digits, or uses I, O or Q (never used in VINs). */
  valid: boolean;
  problem?: string;
  wmi: string;
  make?: string;
  /** Where the manufacturer is based (from the first 3 characters), not necessarily the factory. */
  country?: string;
  model?: string;
  generation?: string;
  body?: string;
  /** The specific engine/variant, when the model code is one we know. */
  variant?: string;
  /** The model code characters, as the make writes them (e.g. Mercedes "205.004"). */
  modelCode?: string;
  modelYear?: number;
  steering?: "Left-hand drive" | "Right-hand drive";
  /** Plain-English notes on what this VIN can't tell us. */
  notes: string[];
};

/** Manufacturer codes (WMI) for the makes buyers here are most likely to look up. */
const WMI: Record<string, [make: string, country: string]> = {
  WBA: ["BMW", "Germany"],
  WBS: ["BMW M", "Germany"],
  WBY: ["BMW i", "Germany"],
  WAU: ["Audi", "Germany"],
  WUA: ["Audi Sport", "Germany"],
  TRU: ["Audi", "Hungary"],
  WP0: ["Porsche", "Germany"],
  WP1: ["Porsche (SUV)", "Germany"],
  WDD: ["Mercedes-Benz", "Germany"],
  WDB: ["Mercedes-Benz", "Germany"],
  WDC: ["Mercedes-Benz (SUV)", "Germany"],
  WDF: ["Mercedes-Benz (van)", "Germany"],
  W1K: ["Mercedes-Benz", "Germany"],
  W1N: ["Mercedes-Benz (SUV)", "Germany"],
  W1V: ["Mercedes-Benz (van)", "Germany"],
  WME: ["smart", "Germany"],
  WVW: ["Volkswagen", "Germany"],
  WVG: ["Volkswagen (SUV)", "Germany"],
  WV1: ["Volkswagen Commercial Vehicles", "Germany"],
  WV2: ["Volkswagen Commercial Vehicles", "Germany"],
  TMB: ["Skoda", "Czech Republic"],
  VSS: ["SEAT / Cupra", "Spain"],
  SAL: ["Land Rover", "United Kingdom"],
  SAJ: ["Jaguar", "United Kingdom"],
  SAR: ["Rover / MG", "United Kingdom"],
  SCC: ["Lotus", "United Kingdom"],
  SCF: ["Aston Martin", "United Kingdom"],
  SBM: ["McLaren", "United Kingdom"],
  SCB: ["Bentley", "United Kingdom"],
  SCA: ["Rolls-Royce", "United Kingdom"],
  YV1: ["Volvo", "Sweden"],
  YV4: ["Volvo (SUV)", "Sweden"],
  LPS: ["Polestar", "China"],
  ZFF: ["Ferrari", "Italy"],
  ZHW: ["Lamborghini", "Italy"],
  ZAM: ["Maserati", "Italy"],
  ZAR: ["Alfa Romeo", "Italy"],
  JTD: ["Toyota", "Japan"],
  JTH: ["Lexus", "Japan"],
  SB1: ["Toyota", "United Kingdom"],
  KNA: ["Kia", "South Korea"],
  KMH: ["Hyundai", "South Korea"],
  "5YJ": ["Tesla", "United States"],
  LRW: ["Tesla", "China"],
  XP7: ["Tesla", "Germany"],
};

/** Makes whose 10th character is the model year (the standard 30-year letter/digit cycle). */
const YEAR_AT_10 = new Set([
  "Audi",
  "Audi Sport",
  "Porsche",
  "Porsche (SUV)",
  "Volkswagen",
  "Volkswagen (SUV)",
  "Skoda",
  "SEAT / Cupra",
  "Tesla",
]);
const YEAR_CODES = "ABCDEFGHJKLMNPRSTVWXY123456789"; // 2010 = A … 2039 = 9 (then repeats)

/** Model year from the 10th character: the latest year in the cycle not after next year. */
export function modelYearFrom(c: string, now = new Date()): number | undefined {
  const i = YEAR_CODES.indexOf(c);
  if (i < 0) return undefined;
  const latest = now.getUTCFullYear() + 1;
  let year = 2010 + i;
  while (year > latest) year -= 30;
  return year;
}

/** Mercedes-Benz model ranges ("Baureihe", characters 4–6) we can name. */
const MERCEDES_SERIES: Record<string, [model: string, generation: string]> = {
  "205": ["C-Class", "W205"],
  "206": ["C-Class", "W206"],
  "213": ["E-Class", "W213"],
  "214": ["E-Class", "W214"],
  "222": ["S-Class", "W222"],
  "223": ["S-Class", "W223"],
  "177": ["A-Class", "W177"],
  "118": ["CLA", "C118"],
  "247": ["B-Class", "W247"],
  "253": ["GLC", "X253"],
  "254": ["GLC", "X254"],
  "167": ["GLE", "V167"],
  "190": ["AMG GT", "C190"],
};
/** For W205/W206/W213/W214, the 7th character gives the body. */
const MERCEDES_BODY: Record<string, string> = {
  "0": "Saloon",
  "1": "Saloon (long wheelbase)",
  "2": "Estate",
  "3": "Coupé",
  "4": "Cabriolet",
};
const MERCEDES_BODY_SERIES = new Set(["205", "206", "213", "214"]);
/**
 * Exact model codes we've checked. 205.004: C 220 d / C 220 BlueTEC, OM 651 2.1 diesel,
 * 170 PS, about 2014–2018 (Schaeffler and Rexbo parts catalogues, Dec 2026).
 */
const MERCEDES_VARIANTS: Record<string, string> = {
  "205004": "C 220 d (C 220 BlueTEC), 2.1 diesel, 170 PS, built about 2014–2018",
};

/** Audi/VW-group model codes (characters 7–8). */
const AUDI_MODELS: Record<string, [model: string, generation: string]> = {
  "8W": ["A4 / S4 / RS 4", "B9"],
  "8K": ["A4 / S4 / RS 4", "B8"],
  F5: ["A5 / S5 / RS 5", "B9"],
  "4G": ["A6 / A7", "C7"],
  "4K": ["A6 / A7", "C8"],
  "8V": ["A3 / S3 / RS 3", "8V"],
  "8Y": ["A3 / S3 / RS 3", "8Y"],
  FY: ["Q5 / SQ5", "FY"],
  "4M": ["Q7 / Q8", "4M"],
};
const PORSCHE_MODELS: Record<string, [model: string, generation: string]> = {
  Y1: ["Taycan", "J1"],
  "99": ["911", "991 / 992"],
  "98": ["718 Boxster / Cayman", "982"],
  "97": ["Panamera", "970"],
  YA: ["Panamera", "971"],
  "95": ["Macan", "95B"],
  "9Y": ["Cayenne", "9Y"],
};

export function normaliseVinInput(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function decodeVinBasic(input: string, now = new Date()): VinBasic {
  const vin = normaliseVinInput(input);
  const notes: string[] = [];
  const base = { vin, wmi: vin.slice(0, 3), notes };
  if (vin.length !== 17)
    return { ...base, valid: false, problem: `A VIN has 17 characters; this has ${vin.length}.` };
  if (/[IOQ]/.test(vin))
    return {
      ...base,
      valid: false,
      problem: "VINs never use the letters I, O or Q (they look like 1 and 0). Check for a typo.",
    };

  const out: VinBasic = { ...base, valid: true };
  const [make, country] = WMI[out.wmi] ?? [];
  if (!make) {
    notes.push(`We don't recognise the manufacturer code ${out.wmi}.`);
    return out;
  }
  out.make = make;
  out.country = country;

  if (make.startsWith("Mercedes-Benz")) {
    const series = vin.slice(3, 6);
    out.modelCode = `${series}.${vin.slice(6, 9)}`;
    const known = MERCEDES_SERIES[series];
    if (known) [out.model, out.generation] = known;
    if (MERCEDES_BODY_SERIES.has(series)) out.body = MERCEDES_BODY[vin[6]];
    out.variant = MERCEDES_VARIANTS[vin.slice(3, 9)];
    if (vin[9] === "1") out.steering = "Left-hand drive";
    if (vin[9] === "2") out.steering = "Right-hand drive";
    notes.push("Mercedes VINs don't include the model year; the registration date shows it.");
  } else if (make.startsWith("Audi") || make.startsWith("Porsche")) {
    const code = vin.slice(6, 8);
    out.modelCode = code;
    const known = (make.startsWith("Audi") ? AUDI_MODELS : PORSCHE_MODELS)[code];
    if (known) [out.model, out.generation] = known;
  } else if (make.startsWith("BMW")) {
    out.modelCode = vin.slice(3, 7);
    notes.push(
      `BMW type code ${out.modelCode}: the model and year need a full decode for European cars.`,
    );
  }
  if (YEAR_AT_10.has(make)) out.modelYear = modelYearFrom(vin[9], now);
  if (!out.model && !make.startsWith("BMW"))
    notes.push("We don't have this make's model codes yet; a full decode gives the model.");
  notes.push("The factory options (packs, colour, extras) need a full decode.");
  return out;
}
