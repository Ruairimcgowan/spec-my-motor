/**
 * Plain-English search → SearchSpec, using fixed rules (no AI).
 *
 * This is the fallback when AI is switched off, over budget or unavailable, and it is good
 * enough for most queries: "Black Sapphire M3 with carbon buckets and HUD under £70k near
 * Belfast". It only ever produces a spec; matching is done by the deterministic matcher.
 */
import { extractOptionsFromText } from "@/lib/extract/text-options";
import type { CatalogOption } from "@/lib/matching";
import { NI_TOWNS } from "@/lib/matching/geo";
import { modelsIn } from "@/lib/models";
import { expandPackRefs } from "@/lib/packs";
import { searchSpecSchema, type SearchSpec } from "@/lib/spec";

export type ParsedQuery = {
  spec: SearchSpec;
  /** Parts of the request we couldn't turn into a filter (shown to the user). */
  unmatched: string[];
  source: "rules" | "ai";
};

export type ModelInfo = { make: string; model: string; generation?: string | null };

/** Models we know how people write. Others are matched by their exact name. */
const MODEL_PATTERNS: { re: RegExp; make: string; model: string; fuels?: string[] }[] = [
  { re: /\bm3\b/, make: "BMW", model: "M3" },
  { re: /\b3[\s-]?series\b|\b3er\b/, make: "BMW", model: "3 Series" },
  { re: /\b330e\b/, make: "BMW", model: "3 Series", fuels: ["Plug-in hybrid"] },
  { re: /\b3[12]0d\b/, make: "BMW", model: "3 Series", fuels: ["Diesel"] },
  { re: /\b3[12]0i\b|\bm340i\b/, make: "BMW", model: "3 Series", fuels: ["Petrol"] },
  { re: /\bm340d\b/, make: "BMW", model: "3 Series", fuels: ["Diesel"] },
  { re: /\ba4\b/, make: "Audi", model: "A4" },
  { re: /\bs4\b/, make: "Audi", model: "S4" },
  { re: /\btaycan\b/, make: "Porsche", model: "Taycan", fuels: ["Electric"] },
  {
    re: /\bc\s?(?:200|220|250|300)\s?d\b/,
    make: "Mercedes-Benz",
    model: "C-Class",
    fuels: ["Diesel"],
  },
  { re: /\bc[\s-]?class\b|\bc\s?(?:180|200|300|43|63)\b/, make: "Mercedes-Benz", model: "C-Class" },
];
const MAKES: [RegExp, string][] = [
  [/\bbmw\b|\bbeemer\b|\bbimmer\b/, "BMW"],
  [/\baudi\b/, "Audi"],
  [/\bporsche\b/, "Porsche"],
  [/\bmercedes(?:[- ]benz)?\b|\bmerc\b|\bamg\b/, "Mercedes-Benz"],
];
/**
 * Makes we don't list yet. Recognising them lets us say so honestly (and search for that make,
 * which finds nothing for now) instead of silently showing BMWs and Audis.
 */
export const OTHER_MAKES: [RegExp, string][] = [
  [/\bvolkswagen\b|\bvw\b/, "Volkswagen"],
  [/\btesla\b/, "Tesla"],
  [/\brange rover\b|\bland rover\b/, "Land Rover"],
  [/\bjaguar\b/, "Jaguar"],
  [/\bvolvo\b/, "Volvo"],
  [/\blexus\b/, "Lexus"],
  [/\btoyota\b/, "Toyota"],
  [/\bford\b/, "Ford"],
  [/\bskoda\b/, "Skoda"],
  [/\bcupra\b/, "Cupra"],
  [/\bseat (?:leon|ateca|ibiza|arona|tarraco)\b/, "SEAT"],
  [/\bmini\b/, "MINI"],
  [/\bkia\b/, "Kia"],
  [/\bhyundai\b/, "Hyundai"],
  [/\bgenesis\b/, "Genesis"],
  [/\bpolestar\b/, "Polestar"],
  [/\bnissan\b/, "Nissan"],
  [/\bhonda\b/, "Honda"],
  [/\bmazda\b/, "Mazda"],
  [/\bpeugeot\b/, "Peugeot"],
  [/\bvauxhall\b/, "Vauxhall"],
  [/\brenault\b/, "Renault"],
  [/\balfa romeo\b|\balfa\b/, "Alfa Romeo"],
  [/\bmaserati\b/, "Maserati"],
  [/\bbentley\b/, "Bentley"],
  [/\baston martin\b/, "Aston Martin"],
  [/\bmclaren\b/, "McLaren"],
  [/\bferrari\b/, "Ferrari"],
  [/\blamborghini\b/, "Lamborghini"],
];

/** The first make named in some text, listed or not. */
export function firstMakeIn(text: string): string | undefined {
  const t = text.toLowerCase();
  const hits = [...MAKES, ...OTHER_MAKES]
    .map(([re, make]) => ({ make, at: t.search(re) }))
    .filter((h) => h.at >= 0);
  return hits.sort((a, b) => a.at - b.at)[0]?.make;
}

/** The proper name for a make we don't list, if the text names one. */
export function otherMakeIn(text: string): string | undefined {
  const t = text.toLowerCase();
  return OTHER_MAKES.find(([re]) => re.test(t))?.[1];
}

const GENERATIONS: [RegExp, string, string][] = [
  [/\bg20\b/, "BMW", "G20"],
  [/\bg80\b/, "BMW", "G80"],
  [/\bb9(\.5)?\b/, "Audi", "B9"],
  [/\bj1(\.[12])?\b/, "Porsche", "J1"],
  [/\bw205\b|\bs205\b/, "Mercedes-Benz", "W205"],
];
const BODIES: [RegExp, string[]][] = [
  [/\btouring\b/, ["Touring"]],
  [/\bavant\b/, ["Avant"]],
  [/\bcross[\s-]?turismo\b/, ["Cross Turismo"]],
  [/\bsport[\s-]?turismo\b/, ["Sport Turismo"]],
  [
    /\bestate\b|\bwagon\b|\bshooting[\s-]?brake\b/,
    ["Touring", "Avant", "Sport Turismo", "Cross Turismo"],
  ],
  [/\bsaloon\b|\bsedan\b/, ["Saloon"]],
];
/** Body names one make uses, so "estate" on a BMW search doesn't also ask for a Sport Turismo. */
const BODY_MAKE: Record<string, string> = {
  Touring: "BMW",
  Avant: "Audi",
  "Sport Turismo": "Porsche",
  "Cross Turismo": "Porsche",
};
const FUELS: [RegExp, string][] = [
  [/\bdiesel\b/, "Diesel"],
  [/\bpetrol\b|\bgas(oline)?\b/, "Petrol"],
  [/\b(plug[\s-]?in|phev|hybrid)\b/, "Plug-in hybrid"],
  [/\belectric\b|\bev\b/, "Electric"],
];
const TRANSMISSIONS: [RegExp, string][] = [
  [/\bmanual\b|\bstick\b/, "Manual"],
  [/\bauto(matic)?\b/, "Automatic"],
];
const DRIVETRAINS: [RegExp, string][] = [
  [
    /\bx[\s-]?drive\b|\bquattro\b|\bawd\b|\b4wd\b|\ball[\s-]wheel[\s-]drive\b|\bfour[\s-]wheel[\s-]drive\b/,
    "AWD",
  ],
  [/\brwd\b|\brear[\s-]wheel[\s-]drive\b/, "RWD"],
];
const COLOUR_WORDS = ["black", "white", "grey", "gray", "blue", "green", "red", "yellow", "silver"];
const ALL_OPTIONS =
  /\b(all|every)(\s+of)?(\s+the)?\s+(options|extras|toys|boxes\s+ticked)\b|\bfully[\s-](loaded|specc?ed)\b|\btop[\s-]spec\b|\bmax(ed)?[\s-](out\s+)?spec\b|\bevery\s+option\b|\bhigh[\s-]spec\b/;
const NICE_MARKER =
  /\b(ideally|preferably|would\s+be\s+nice|nice\s+to\s+have|bonus|if\s+possible|optionally|happy\s+without)\b/g;
const MUST_MARKER = /\b(must|need|needs|has\s+to|have\s+to|essential|definitely)\b/g;

/** "30k" → 30000, "£30,000" → 30000, "30 grand" → 30000. */
function amount(num: string, suffix?: string) {
  const n = Number.parseFloat(num.replace(/,/g, ""));
  if (!Number.isFinite(n)) return undefined;
  return Math.round(suffix && /^(k|grand|thousand)$/i.test(suffix) ? n * 1000 : n);
}

class Spans {
  private taken: boolean[];
  constructor(len: number) {
    this.taken = new Array(len).fill(false);
  }
  free(start: number, end: number) {
    return !this.taken.slice(start, end).some(Boolean);
  }
  take(start: number, end: number) {
    for (let i = start; i < end; i++) this.taken[i] = true;
  }
  /** Every match of `re` in `text` that doesn't overlap something already used. */
  *matches(text: string, re: RegExp) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
    for (const m of text.matchAll(g)) {
      const s = m.index!;
      const e = s + m[0].length;
      if (!this.free(s, e)) continue;
      this.take(s, e);
      yield m;
    }
  }
  isTaken(i: number) {
    return this.taken[i];
  }
}

const uniq = <T>(xs: T[]) => [...new Set(xs)];

export function parseQueryRules(
  input: string,
  ctx: { catalog: CatalogOption[]; models?: ModelInfo[] },
): ParsedQuery {
  const text = input.toLowerCase().replace(/[’‘]/g, "'").replace(/[–—]/g, "-");
  const spans = new Spans(text.length);
  const spec: Record<string, unknown> = {};
  const push = (key: string, ...values: unknown[]) => {
    spec[key] = uniq([...((spec[key] as unknown[]) ?? []), ...values]);
  };

  // --- Money, mileage, years (numbers first, so "30k" isn't mistaken for anything else) -------
  const num = String.raw`(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|grand|thousand)?`;
  for (const m of spans.matches(
    text,
    new RegExp(
      String.raw`(?:under|below|less than|fewer than|max(?:imum)?|up to|no more than|<)\s*${num}\s*(?:miles|mi\b|on the clock)`,
    ),
  )) {
    spec.mileageMax = amount(m[1], m[2]);
  }
  for (const m of spans.matches(text, /\blow[\s-]mileage\b|\blow[\s-]miles\b/)) {
    void m;
    spec.mileageMax ??= 30000;
  }
  for (const m of spans.matches(
    text,
    new RegExp(String.raw`(?:between\s*)?£\s*${num}\s*(?:-|to|and)\s*£?\s*${num}`),
  )) {
    spec.priceMin = amount(m[1], m[2] ?? m[4]);
    spec.priceMax = amount(m[3], m[4]);
  }
  for (const m of spans.matches(
    text,
    new RegExp(
      String.raw`(?:under|below|less than|max(?:imum)?|up to|no more than|budget(?:\s+of)?|<)\s*£?\s*${num}(?!\s*(?:miles|mi\b))`,
    ),
  )) {
    const v = amount(m[1], m[2]);
    if (v && v >= 1000) spec.priceMax = v;
  }
  for (const m of spans.matches(
    text,
    new RegExp(String.raw`(?:over|above|more than|at least|from)\s*£\s*${num}`),
  )) {
    spec.priceMin = amount(m[1], m[2]);
  }
  for (const m of spans.matches(text, new RegExp(String.raw`£\s*${num}`))) {
    spec.priceMax ??= amount(m[1], m[2]);
  }
  for (const m of spans.matches(text, /\b(20[12]\d)\s*(?:-|to)\s*(20[12]\d)\b/)) {
    spec.yearMin = Number(m[1]);
    spec.yearMax = Number(m[2]);
  }
  for (const m of spans.matches(text, /\b(?:newer than|after)\s+(20[12]\d)\b/)) {
    spec.yearMin = Number(m[1]) + 1;
  }
  for (const m of spans.matches(
    text,
    /\b(?:from|since)\s+(20[12]\d)\b|\b(20[12]\d)\s*(?:\+|or newer|or later|and newer|onwards|on\b)/,
  )) {
    spec.yearMin = Number(m[1] ?? m[2]);
  }
  for (const m of spans.matches(text, /\b(?:older than|before)\s+(20[12]\d)\b/)) {
    spec.yearMax = Number(m[1]) - 1;
  }
  for (const m of spans.matches(text, /\b(?:up to|no newer than)\s+(20[12]\d)\b/)) {
    spec.yearMax = Number(m[1]);
  }
  for (const m of spans.matches(
    text,
    /\b(1[5-9]|2[0-6]|[67][5-9])\s*plate\s*(?:or newer|\+|onwards)?/,
  )) {
    // UK plates: "21" = Mar 2021, "71" = Sep 2021.
    const p = Number(m[1]);
    spec.yearMin = 2000 + (p >= 50 ? p - 50 : p);
  }
  for (const m of spans.matches(text, /\b(20[12]\d)\b/)) {
    spec.yearMin ??= Number(m[1]);
    spec.yearMax ??= Number(m[1]);
  }

  // --- Location ---------------------------------------------------------------------------------
  const townNames = NI_TOWNS.map((t) => t.name);
  const townAlt = [...townNames, "Derry", "Londonderry"]
    .sort((a, b) => b.length - a.length)
    .map((n) => n.toLowerCase().replace(/[~]/g, "."))
    .join("|");
  for (const m of spans.matches(
    text,
    new RegExp(
      String.raw`(?:within\s+(\d{1,3})\s*(?:miles|mi)\s+(?:of|from)\s+|near\s+|around\s+|in\s+|close to\s+|from\s+)?\b(${townAlt})\b`,
    ),
  )) {
    const name = m[2].startsWith("derry") || m[2] === "londonderry" ? "Derry~Londonderry" : m[2];
    const town = NI_TOWNS.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (town) {
      spec.location = { lat: town.lat, lng: town.lng, label: town.name };
      spec.radiusMiles = m[1] ? Number(m[1]) : 30;
    }
  }

  // --- Make, model, generation, body, fuel, gearbox, drive -------------------------------------
  for (const [re, make] of MAKES) for (const _ of spans.matches(text, re)) spec.make = make;
  // A make we don't list: remember it, but read options as cross-brand features (below).
  let otherMake: string | undefined;
  if (!spec.make)
    for (const [re, make] of OTHER_MAKES)
      for (const _ of spans.matches(text, re)) otherMake ??= make;
  for (const [re, make, gen] of GENERATIONS)
    for (const _ of spans.matches(text, re)) {
      spec.make ??= make;
      push("generations", gen);
    }
  for (const p of MODEL_PATTERNS)
    for (const _ of spans.matches(text, p.re)) {
      if (spec.make && spec.make !== p.make) continue;
      spec.make = p.make;
      push("models", p.model);
      if (p.fuels) push("fuels", ...p.fuels);
    }
  for (const mi of ctx.models ?? []) {
    const re = new RegExp(
      String.raw`\b${mi.model.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\b`,
    );
    for (const _ of spans.matches(text, re)) {
      spec.make ??= mi.make;
      if (spec.make === mi.make) push("models", mi.model);
    }
  }
  // Models we don't have an option list for ("M4", "Taycan") are kept too. Dropping them would
  // quietly show every other car of that make instead.
  let otherModel: string | undefined;
  for (const m of modelsIn(text, (spec.make as string | undefined) ?? otherMake)) {
    if (!spans.free(m.index, m.index + m.length)) continue;
    const listed = MAKES.some(([, name]) => name === m.make);
    if (!listed && spec.make) continue;
    if (listed ? spec.make && spec.make !== m.make : otherMake && otherMake !== m.make) continue;
    spans.take(m.index, m.index + m.length);
    if (listed) {
      spec.make = m.make;
      push("models", m.model);
    } else {
      otherMake = m.make;
      otherModel ??= m.model;
    }
  }
  for (const [re, bodies] of BODIES)
    for (const _ of spans.matches(text, re))
      push(
        "bodies",
        ...bodies.filter((b) => !spec.make || !BODY_MAKE[b] || BODY_MAKE[b] === spec.make),
      );
  for (const [re, fuel] of FUELS) for (const _ of spans.matches(text, re)) push("fuels", fuel);
  for (const [re, tr] of TRANSMISSIONS)
    for (const _ of spans.matches(text, re)) push("transmissions", tr);
  for (const [re, dr] of DRIVETRAINS)
    for (const _ of spans.matches(text, re)) push("drivetrains", dr);

  // --- "All the options" ----------------------------------------------------------------------
  for (const _ of spans.matches(text, ALL_OPTIONS)) spec.allOptions = true;

  // --- Options, paint, wheels, upholstery -----------------------------------------------------
  const make = spec.make as string | undefined;
  const makes = make ? [make] : uniq(ctx.catalog.map((c) => c.make));
  const generation =
    (spec.generations as string[] | undefined)?.length === 1
      ? (spec.generations as string[])[0]
      : undefined;
  const lite = ctx.catalog.map((c) => ({ ...c, appliesTo: c.appliesTo ?? [] }));
  const niceStarts = [...text.matchAll(NICE_MARKER)].map((m) => m.index!);
  const mustStarts = [...text.matchAll(MUST_MARKER)].map((m) => m.index!);
  const isNice = (pos: number) => {
    const nice = Math.max(-1, ...niceStarts.filter((i) => i <= pos));
    const must = Math.max(-1, ...mustStarts.filter((i) => i <= pos));
    if (nice < 0 || must > nice) return false;
    // A sentence break between the marker and the option ends the "nice to have" part.
    return !/[.;!?]/.test(text.slice(nice, pos));
  };

  for (const mk of makes) {
    const found = extractOptionsFromText(input, lite, {
      make: mk,
      generation,
      modelYear: (spec.yearMin as number | undefined) ?? null,
    });
    for (const f of found) {
      const snippet = f.evidence.match(/"(.*)"$/)?.[1]?.toLowerCase() ?? "";
      const pos = text.indexOf(snippet);
      if (pos >= 0 && !spans.free(pos, pos + snippet.length)) continue;
      const entry = ctx.catalog.find((c) => c.make === mk && c.code === f.code);
      if (!entry) continue;
      if (pos >= 0) spans.take(pos, pos + snippet.length);
      if (entry.category === "paint") push("paintCodes", entry.code);
      else if (entry.category === "wheels") push("wheelCodes", entry.code);
      else if (entry.category === "upholstery") push("upholsteryCodes", entry.code);
      else {
        // With no make, use the cross-brand feature so either brand can match.
        const ref = !make && entry.feature ? `feature:${entry.feature}` : entry.code;
        if (!make && !entry.feature) continue;
        push(isNice(pos) ? "niceToHave" : "mustHave", ref);
      }
    }
  }
  // Plain colour words: any paint of that colour.
  for (const word of COLOUR_WORDS) {
    for (const _ of spans.matches(text, new RegExp(String.raw`\b${word}\b`))) {
      const w = word === "gray" ? "grey" : word;
      const codes = ctx.catalog
        .filter(
          (c) =>
            c.category === "paint" &&
            makes.includes(c.make) &&
            (!generation || c.appliesTo.length === 0 || c.appliesTo.includes(generation)) &&
            new RegExp(String.raw`\b${w}\b`, "i").test(c.name),
        )
        .map((c) => c.code);
      if (codes.length) push("paintCodes", ...codes);
    }
  }
  // A pack means its contents, so cars with them fitted separately match too.
  if (make) {
    const packs = expandPackRefs(
      {
        mustHave: (spec.mustHave as string[] | undefined) ?? [],
        niceToHave: (spec.niceToHave as string[] | undefined) ?? [],
      },
      (code) => ctx.catalog.find((c) => c.make === make && c.code === code),
    );
    spec.mustHave = packs.mustHave;
    spec.niceToHave = packs.niceToHave;
  }
  // Something can't be both a must-have and a nice-to-have.
  if (spec.niceToHave && spec.mustHave)
    spec.niceToHave = (spec.niceToHave as string[]).filter(
      (r) => !(spec.mustHave as string[]).includes(r),
    );
  if ((spec.mustHave as string[] | undefined)?.length || spec.allOptions) spec.maxMissing = 1;
  // Searching for the make we don't list finds nothing today, honestly, and a saved search
  // alerts the buyer if one is ever listed.
  if (otherMake) {
    spec.make = otherMake;
    if (otherModel) spec.models = [otherModel];
  }

  // --- What we didn't understand: items in a "with …" list that matched nothing -------------
  const unmatched: string[] = [];
  const withList = text.match(/\b(?:with|has|having|plus|and|,)\s+(.+)$/);
  if (withList) {
    const start = withList.index! + withList[0].length - withList[1].length;
    let offset = start;
    for (const part of withList[1].split(/(,|\band\b|\bwith\b|\bplus\b|\.|;)/)) {
      const s = offset;
      offset += part.length;
      const trimmed = part.trim();
      if (!trimmed || /^(,|and|with|plus|\.|;)$/.test(trimmed)) continue;
      let anyTaken = false;
      for (let i = s; i < s + part.length; i++) if (spans.isTaken(i)) anyTaken = true;
      const words = trimmed
        .replace(
          /\b(a|an|the|ideally|preferably|must have|must|needs?|nice to have|if possible|bonus|would be nice)\b/g,
          "",
        )
        .trim();
      if (!anyTaken && words.length > 2 && !NOISE.test(words))
        unmatched.push(input.slice(s, s + part.length).trim());
    }
  }

  return {
    spec: searchSpecSchema.parse(cleanSpec(spec)),
    unmatched: uniq(unmatched).slice(0, 5),
    source: "rules",
  };
}

/** Words that don't need reporting as "not understood". */
const NOISE =
  /^(it|one|that|this|please|thanks?|ta|cheers|good condition|fsh|full service history|history|low miles|warranty|finance|a good one|something|anything|nice|really|something nice)$/;

/** Drop invalid fields one at a time so one bad value doesn't spoil the whole search. */
export function cleanSpec(raw: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || (Array.isArray(v) && v.length === 0)) continue;
    const field = (
      searchSpecSchema.shape as Record<
        string,
        { safeParse: (x: unknown) => { success: boolean; data?: unknown } }
      >
    )[k];
    const r = field?.safeParse(v);
    if (r?.success) out[k] = r.data;
  }
  return out;
}
