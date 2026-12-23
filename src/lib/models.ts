/**
 * Model names and generations, in one place.
 *
 * Dealers and buyers write the same car many ways ("M3 Competition", "3 Series M3", "320d",
 * "A4 Avant"). Everything that stores or searches for a car goes through here, so they all end
 * up with the same model name and, where it's certain, the same generation. Pure functions.
 */

const lc = (s: string | null | undefined) => (s ?? "").toLowerCase();

type Family = { make: string; re: RegExp; name: (m: RegExpMatchArray) => string };
const fixed = (make: string, re: RegExp, name: string): Family => ({ make, re, name: () => name });

/** Order matters: the most specific pattern first ("SQ5" before "Q5"). */
const FAMILIES: Family[] = [
  { make: "BMW", re: /\bix([123])?\b/, name: (m) => `iX${m[1] ?? ""}` },
  { make: "BMW", re: /\bx([1-7])\b/, name: (m) => `X${m[1]}` },
  fixed("BMW", /\bxm\b/, "XM"),
  { make: "BMW", re: /\bm([234568])\b/, name: (m) => `M${m[1]}` },
  { make: "BMW", re: /\bi([34578])\b/, name: (m) => `i${m[1]}` },
  { make: "BMW", re: /\bz([34])\b/, name: (m) => `Z${m[1]}` },
  { make: "BMW", re: /\b([1-8])[\s-]?series\b/, name: (m) => `${m[1]} Series` },
  // Engine badges: 320d, 118i, 530e, M340i, M135i...
  {
    make: "BMW",
    re: /\bm?([1-8])(?:1[4-8]|2[0358]|3[0-5]|4[05]|50|60)(?:i|d|e|xd|xi)\b/,
    name: (m) => `${m[1]} Series`,
  },
  { make: "Audi", re: /\brs[\s-]?q([38])\b/, name: (m) => `RS Q${m[1]}` },
  { make: "Audi", re: /\brs[\s-]?([3-7])\b/, name: (m) => `RS${m[1]}` },
  { make: "Audi", re: /\bsq([25678])\b/, name: (m) => `SQ${m[1]}` },
  { make: "Audi", re: /\bs([1345678])\b/, name: (m) => `S${m[1]}` },
  { make: "Audi", re: /\bq([2-8])\b/, name: (m) => `Q${m[1]}` },
  { make: "Audi", re: /\ba([46])\s+allroad\b/, name: (m) => `A${m[1]} Allroad` },
  { make: "Audi", re: /\ba([1-8])\b/, name: (m) => `A${m[1]}` },
  fixed("Audi", /\btts\b/, "TTS"),
  fixed("Audi", /\btt[\s-]?rs\b/, "TT RS"),
  fixed("Audi", /\btt\b/, "TT"),
  fixed("Audi", /\br8\b/, "R8"),
  fixed("Audi", /\be-?tron\b/, "e-tron"),
  fixed("Porsche", /\btaycan\b/, "Taycan"),
  fixed("Porsche", /\b911\b/, "911"),
  fixed("Porsche", /\bcayenne\b/, "Cayenne"),
  fixed("Porsche", /\bmacan\b/, "Macan"),
  fixed("Porsche", /\bpanamera\b/, "Panamera"),
  fixed("Porsche", /\bboxster\b/, "Boxster"),
  fixed("Porsche", /\bcayman\b/, "Cayman"),
  fixed("Volkswagen", /\bgolf\b/, "Golf"),
  fixed("Volkswagen", /\bpolo\b/, "Polo"),
  fixed("Volkswagen", /\btiguan\b/, "Tiguan"),
  fixed("Volkswagen", /\btouareg\b/, "Touareg"),
  fixed("Volkswagen", /\barteon\b/, "Arteon"),
  { make: "Tesla", re: /\bmodel\s+([3ysx])\b/, name: (m) => `Model ${m[1].toUpperCase()}` },
  {
    make: "Mercedes-Benz",
    re: /\b([abcegs])[\s-]class\b/,
    name: (m) => `${m[1].toUpperCase()}-Class`,
  },
  // Mercedes engine badges: C 220 d, C43, A35, E300de...
  {
    make: "Mercedes-Benz",
    re: /\b([aces])\s?(?:1[68]0|2[0235]0|3[05]0|35|4[035]0?|53|63)\s?(?:d|e|de)?\b/,
    name: (m) => `${m[1].toUpperCase()}-Class`,
  },
  fixed("Land Rover", /\bdefender\b/, "Defender"),
  fixed("Skoda", /\boctavia\b/, "Octavia"),
  fixed("Skoda", /\bsuperb\b/, "Superb"),
  fixed("Cupra", /\bformentor\b/, "Formentor"),
];

export type FoundModel = { make: string; model: string; index: number; length: number };

/** Every model name in some text, longest-specific first, never counting the same words twice. */
export function modelsIn(text: string, make?: string | null): FoundModel[] {
  const t = lc(text);
  const taken: [number, number][] = [];
  const out: FoundModel[] = [];
  for (const f of FAMILIES) {
    if (make && f.make.toLowerCase() !== make.toLowerCase()) continue;
    for (const m of t.matchAll(new RegExp(f.re.source, "g"))) {
      const s = m.index!;
      const e = s + m[0].length;
      if (taken.some(([a, b]) => s < b && e > a)) continue;
      taken.push([s, e]);
      out.push({ make: f.make, model: f.name(m), index: s, length: m[0].length });
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

/** The model line a make + model name belongs to, or null if we don't know that model. */
export function modelFamily(make: string, model: string | null | undefined): string | null {
  return modelsIn(model ?? "", make)[0]?.model ?? null;
}

type Identity = {
  make: string;
  model: string;
  variant?: string | null;
  body?: string | null;
  generation?: string | null;
  modelYear?: number | null;
  firstRegistered?: string | null;
};

/** Generation names dealers write, and what our option catalogue calls that generation. */
const GENERATION_WORDS: Record<string, [RegExp, string][]> = {
  M3: [
    [/\bg8[01]\b/, "G80"],
    [/\bf80\b/, "F80"],
  ],
  "3 Series": [
    [/\bg2[01]\b/, "G20"],
    [/\bf3[014]\b/, "F30"],
  ],
  A4: [
    [/\bb9(\.5)?\b/, "B9"],
    [/\bb8(\.5)?\b/, "B8"],
  ],
};
GENERATION_WORDS.S4 = GENERATION_WORDS.A4;
GENERATION_WORDS["C-Class"] = [
  [/\b[wsca]205\b/, "W205"],
  [/\b[ws]204\b/, "W204"],
  [/\b[ws]206\b/, "W206"],
];

/**
 * Generation from the year, only where the year settles it. In changeover years (2019 for the
 * 3 Series, 2015 for the A4, 2014 and 2021 for the C-Class) either is possible, so the answer is null rather than a guess.
 */
function generationForYear(model: string, year: number): string | null {
  if (model === "M3") return year >= 2021 ? "G80" : year >= 2014 && year <= 2019 ? "F80" : null;
  if (model === "3 Series")
    return year >= 2020 ? "G20" : year >= 2012 && year <= 2018 ? "F30" : null;
  if (model === "A4" || model === "S4")
    return year >= 2016 ? "B9" : year >= 2008 && year <= 2014 ? "B8" : null;
  if (model === "C-Class") {
    if (year >= 2022) return "W206";
    if (year >= 2015 && year <= 2020) return "W205";
    return year >= 2008 && year <= 2013 ? "W204" : null;
  }
  if (model === "Taycan") return "J1"; // the only one so far
  return null;
}

/** Tidy a car's model name, and fill in body and generation when the details make them clear. */
export function identify<T extends Identity>(v: T, extraText = ""): T {
  const out = { ...v, model: v.model.trim() };
  const known = modelFamily(v.make, v.model);
  // "3 Series" + "M3 Competition" is an M3; "A4" + "S4 TDI" is an S4.
  const inVariant = modelFamily(v.make, v.variant);
  const sporty =
    (known === "3 Series" && inVariant === "M3") || (known === "A4" && inVariant === "S4");
  const model = sporty ? inVariant : known;
  if (model) {
    // Keep what the tidier name drops: "320d" as a model becomes variant "320d".
    if (!v.variant && lc(v.model.trim()) !== lc(model)) out.variant = v.model.trim();
    out.model = model;
  }
  const words = lc(`${v.model} ${v.variant ?? ""} ${v.body ?? ""}`);
  if (/^(bmw|audi)$/i.test(v.make) && (!v.body || /estate|touring|avant/i.test(v.body))) {
    if (/\b(touring|avant|estate)\b/.test(words))
      out.body = v.make.toLowerCase() === "bmw" ? "Touring" : "Avant";
  }
  if (!v.generation && model) {
    const text = `${words} ${lc(extraText)}`;
    const said = GENERATION_WORDS[model]?.find(([re]) => re.test(text))?.[1];
    const year = v.modelYear ?? (v.firstRegistered ? Number(v.firstRegistered.slice(0, 4)) : null);
    out.generation = said ?? (year ? generationForYear(model, year) : null);
  }
  return out;
}

/**
 * Could these two descriptions be the same physical car? Used before trusting a number plate,
 * because plates move between cars. Only a clear contradiction counts: a different make, a
 * different model line, or years more than two apart.
 */
export function couldBeSameCar(
  a: { make?: string | null; model?: string | null; modelYear?: number | null },
  b: { make?: string | null; model?: string | null; modelYear?: number | null },
): boolean {
  if (a.make && b.make && lc(a.make) !== lc(b.make)) return false;
  const make = a.make ?? b.make;
  if (make) {
    const [fa, fb] = [modelFamily(make, a.model), modelFamily(make, b.model)];
    // "3 Series" can be how one source describes an M3 (and A4 an S4), so those pairs pass.
    const loose = (x: string, y: string) =>
      (x === "3 Series" && y === "M3") || (x === "A4" && y === "S4");
    if (fa && fb && fa !== fb && !loose(fa, fb) && !loose(fb, fa)) return false;
  }
  if (a.modelYear && b.modelYear && Math.abs(a.modelYear - b.modelYear) > 2) return false;
  return true;
}
