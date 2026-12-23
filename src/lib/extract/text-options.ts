/**
 * Finds factory options mentioned in a dealer's description ("Carbon buckets, HUD, Harman
 * Kardon...") using a fixed phrase list — no AI, fully deterministic and tested.
 *
 * Everything found here is stored with source "listing_text" (shown as "Mentioned by seller")
 * and confidence 0.7: a dealer saying it doesn't make it a build-sheet fact.
 *
 * The optional AI extractor (src/lib/ai) produces the same output shape and falls back to this.
 */

export type CatalogEntryLite = {
  make: string;
  code: string;
  name: string;
  category: string;
  appliesTo: string[];
};

export type TextOption = { code: string; confidence: number; evidence: string };

export const LISTING_TEXT_CONFIDENCE = 0.7;

/** "Premium sound system" names the upgrade on any brand, so it maps to each brand's own. */
const PREMIUM_AUDIO = [
  "premium sound system",
  "premium sound",
  "premium audio",
  "upgraded sound system",
  "upgraded stereo",
  "high-end sound",
  "high end sound",
];

/** Extra ways dealers write each option, keyed "Make:CODE". Lower-case. */
const ALIASES: Record<string, string[]> = {
  // BMW
  "BMW:48C": ["carbon bucket seats", "carbon buckets", "bucket seats", "m carbon seats"],
  "BMW:494": ["heated seats", "heated front seats", "seat heating"],
  "BMW:453": ["ventilated seats", "cooled seats", "seat ventilation"],
  "BMW:459": ["memory seats", "electric memory seats", "electric seats with memory"],
  "BMW:248": ["heated steering wheel", "heated wheel"],
  "BMW:322": ["comfort access", "keyless entry", "keyless"],
  "BMW:403": ["sunroof", "electric sunroof", "glass sunroof", "sun roof"],
  "BMW:430": ["auto dimming mirrors", "auto-dimming mirrors"],
  "BMW:4UR": ["ambient lighting", "ambient lights"],
  "BMW:6U3": ["live cockpit professional", "professional navigation", "pro nav", "navigation plus"],
  "BMW:610": ["head-up display", "head up display", "hud"],
  "BMW:6NW": ["wireless charging", "wireless charger", "wireless phone charging"],
  "BMW:6WD": ["wifi hotspot", "wi-fi hotspot"],
  "BMW:6U8": ["gesture control"],
  "BMW:688": ["harman kardon", "harman/kardon", "harman-kardon", ...PREMIUM_AUDIO],
  "BMW:3AG": ["reversing camera", "rear camera", "rear view camera", "reverse camera"],
  "BMW:5DN": ["parking assistant plus", "surround view", "360 camera", "360 degree camera"],
  "BMW:5AS": ["driving assistant"],
  "BMW:5AU": ["driving assistant professional", "adaptive cruise", "active cruise control"],
  "BMW:5AC": ["high beam assistant", "high-beam assist", "high beam assist"],
  "BMW:552": ["adaptive led headlights", "adaptive headlights"],
  "BMW:5AZ": ["laserlight", "laser lights", "laser headlights"],
  // "M Sport" on its own means the M Sport package (longer phrases like "M Sport brakes" win).
  "BMW:337": ["m sport"],
  "BMW:704": ["m sport suspension"],
  "BMW:2VF": ["adaptive m suspension", "adaptive suspension", "adaptive dampers"],
  "BMW:2NH": ["m sport brakes"],
  "BMW:2NK": ["carbon ceramic brakes", "carbon ceramics", "ceramic brakes"],
  "BMW:2T4": ["m sport differential", "m differential"],
  "BMW:7ME": ["m driver's package", "m drivers package", "m driver package", "m drivers pack"],
  "BMW:715": ["m aerodynamics package", "m aero package", "m aero kit"],
  "BMW:760": ["shadow line", "shadowline"],
  "BMW:7M9": ["extended shadow line", "extended shadowline"],
  "BMW:71C": ["m carbon exterior", "carbon exterior pack", "carbon exterior package"],
  "BMW:ZGM": ["comfort pack"],
  "BMW:Z0J": ["technology pack", "tech pack"],
  "BMW:Z0C": ["visibility pack"],
  "BMW:ZMS": ["m sport plus pack", "m sport plus"],
  // Audi
  "Audi:9S8": ["virtual cockpit"],
  "Audi:KS1": ["head-up display", "head up display", "hud"],
  "Audi:9VS": ["bang & olufsen", "bang and olufsen", "b&o sound", "b&o", ...PREMIUM_AUDIO],
  "Audi:KA2": ["rear view camera", "reversing camera", "rear camera", "reverse camera"],
  "Audi:7X2": ["parking system plus", "front and rear parking sensors", "front & rear sensors"],
  "Audi:8T5": ["adaptive cruise control", "adaptive cruise"],
  "Audi:8T6": ["cruise control"],
  "Audi:3FU": ["panoramic sunroof", "panoramic roof", "pan roof", "sunroof"],
  "Audi:4I3": ["keyless entry", "convenience key", "keyless go"],
  "Audi:4A3": ["heated seats", "heated front seats"],
  "Audi:QQ2": ["ambient lighting", "ambient lights"],
  "Audi:WB3": ["comfort and sound pack", "comfort & sound pack"],
  "Audi:WB4": ["technology pack", "tech pack"],
  "Audi:WB7": ["light and vision pack", "light & vision pack"],
  // Porsche
  "Porsche:9VJ": [
    "burmester",
    "burmester audio",
    "burmester sound",
    "burmester sound system",
    ...PREMIUM_AUDIO,
  ],
  "Porsche:JH1": [
    "passenger display",
    "passenger screen",
    "passenger touchscreen",
    "front passenger display",
  ],
  "Porsche:KS1": ["head-up display", "head up display", "hud"],
  "Porsche:8LH": ["sport chrono", "sports chrono", "sport chrono package", "sport chrono pack"],
  "Porsche:0N5": [
    "rear axle steering",
    "rear-axle steering",
    "rear wheel steering",
    "four wheel steering",
    "4 wheel steering",
  ],
  "Porsche:9R1": ["night vision", "night vision assist"],
  "Porsche:1BK": ["air suspension", "adaptive air suspension", "adaptive suspension"],
  "Porsche:3FG": ["panoramic roof", "panoramic glass roof", "glass roof", "pano roof"],
  "Porsche:4D3": ["ventilated seats", "cooled seats", "seat ventilation"],
  "Porsche:4A4": ["heated seats", "heated front seats", "heated rear seats"],
  // Mercedes-Benz
  "Mercedes-Benz:810": [
    "burmester",
    "burmester audio",
    "burmester sound",
    "burmester sound system",
    ...PREMIUM_AUDIO,
  ],
  "Mercedes-Benz:413": [
    "panoramic roof",
    "panoramic sunroof",
    "panoramic glass roof",
    "pano roof",
    "pan roof",
    "sunroof",
  ],
  "Mercedes-Benz:889": ["keyless go", "keyless-go", "keyless entry", "keyless"],
  "Mercedes-Benz:873": ["heated seats", "heated front seats", "seat heating"],
  "Mercedes-Benz:218": ["reversing camera", "rear camera", "rear view camera", "reverse camera"],
  "Mercedes-Benz:235": [
    "active parking assist",
    "active park assist",
    "park assist",
    "parking assistant",
    "self parking",
  ],
  "Mercedes-Benz:241": ["memory seats", "electric memory seats", "electric seats with memory"],
  "Mercedes-Benz:877": ["ambient lighting", "ambient lights"],
  "Mercedes-Benz:531": [
    "comand",
    "comand online",
    "comand navigation",
    "sat nav",
    "satnav",
    "navigation",
  ],
  "Mercedes-Benz:631": ["led headlights", "led lights"],
  "Mercedes-Benz:772": ["amg bodystyling", "amg body styling", "amg bodykit", "amg body kit"],
  "Mercedes-Benz:486": ["sports suspension", "sport suspension"],
  "Mercedes-Benz:871": ["electric boot", "powered boot", "electric tailgate", "power tailgate"],
  "Mercedes-Benz:249": ["auto dimming mirrors", "auto-dimming mirrors"],
  "Mercedes-Benz:551": ["alarm"],
  "Mercedes-Benz:513": ["traffic sign assist", "traffic sign recognition"],
  "Mercedes-Benz:440": ["cruise control"],
  "Mercedes-Benz:P29": ["amg line interior"],
  "Mercedes-Benz:P31": ["amg line exterior"],
  "Mercedes-Benz:141A": ["artico", "artico leather", "man-made leather"],
};

/** Phrases that need the model year to pick the right code. */
const YEAR_DEPENDENT: { make: string; phrases: string[]; pick: (year?: number) => string }[] = [
  {
    make: "Audi",
    phrases: ["matrix led headlights", "matrix led", "matrix headlights"],
    pick: (year) => (year && year >= 2020 ? "8IY" : "8G4"),
  },
];

/** Paint names without the finish ("Black Sapphire metallic" → "black sapphire"). */
function paintCore(name: string) {
  return name
    .toLowerCase()
    .replace(/\((non-)?metallic\)|metallic|pearl effect|non-metallic|ii\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function phrasesFor(entry: CatalogEntryLite): string[] {
  const out = new Set<string>();
  const full = entry.name
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  // Wheels and upholstery have long, specific names; dealers rarely write them exactly, so only
  // the exact name counts (no loose aliases that could match the wrong design).
  if (full.length >= 4) out.add(full);
  if (entry.category === "paint") {
    const core = paintCore(entry.name);
    if (core.length >= 4) out.add(core);
  }
  if (entry.category === "wheels") {
    const style = entry.name.match(/style (\d{3,4}M?)/i);
    if (style && !/1T\d/.test(entry.code)) out.add(`style ${style[1].toLowerCase()}`);
  }
  for (const a of ALIASES[`${entry.make}:${entry.code}`] ?? []) out.add(a);
  return [...out];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Words around a phrase that mean the car *doesn't* have it. The negative must apply to the option
 * itself: "no sunroof", "doesn't have a sunroof", "no sunroof or HUD" — but not "non smoker heated
 * seats" or "not many miles, HUD".
 */
const FILLER = String.raw`(?:\s+(?:a|an|any|the|have|has|having|come|comes|fitted|equipped|with|include|includes|factory|optional|original|front|rear|electric))*`;
const NEGATIVE = String.raw`\b(?:no|not|without|lacks|lacking|missing|except|doesn't|does\s+not|hasn't)`;
const NEGATED_BEFORE = new RegExp(
  `${NEGATIVE}${FILLER}\\s*$|${NEGATIVE}\\s[\\w -]{1,40}\\s(?:or|nor)${FILLER}\\s*$`,
);
/** "could be fitted with …", "option to add …": it isn't on the car now. */
const HYPOTHETICAL_BEFORE =
  /\b(?:(?:can|could|may|would)\s+(?:be\s+)?(?:have|add|added|fit|fitted|upgraded|retrofitted|specced)|option\s+to\s+(?:add|fit)|available\s+with)(?:\s+(?:a|an|the|with|to))*\s*$/;
/** "sunroof delete", "HUD available on request", "tow bar not fitted". */
const ABSENT_AFTER =
  /^[ \t]*(?:is\s+|are\s+)?(?:delete[d]?\b|not\s+(?:fitted|included|present|on\s+this)|available(?:\s+(?:on\s+request|as\s+an|at\s+extra|for\s+an|to\s+order)|\s*(?:[.,;)\n]|$))|can\s+be\s+(?:added|fitted|retrofitted)|optional\b|at\s+extra\s+cost|extra\s+cost)/;

/**
 * Find catalogue options mentioned in `text`. Longest phrases win (so "adaptive cruise control"
 * isn't also counted as "cruise control"), and negated mentions ("no sunroof") are skipped.
 */
export function extractOptionsFromText(
  text: string,
  catalog: CatalogEntryLite[],
  car: { make: string; generation?: string | null; modelYear?: number | null },
): TextOption[] {
  if (!text?.trim()) return [];
  const make = car.make.toLowerCase();
  const entries = catalog.filter(
    (c) =>
      c.make.toLowerCase() === make &&
      (!car.generation || c.appliesTo.length === 0 || c.appliesTo.includes(car.generation)),
  );
  const yearPhrases = new Set(
    YEAR_DEPENDENT.filter((y) => y.make.toLowerCase() === make).flatMap((y) => y.phrases),
  );
  const candidates: { phrase: string; code: string }[] = [];
  for (const e of entries)
    for (const p of phrasesFor(e))
      if (!yearPhrases.has(p)) candidates.push({ phrase: p, code: e.code });
  for (const y of YEAR_DEPENDENT)
    if (y.make.toLowerCase() === make) {
      const code = y.pick(car.modelYear ?? undefined);
      if (entries.some((e) => e.code === code))
        for (const p of y.phrases) candidates.push({ phrase: p, code });
    }
  candidates.sort((a, b) => b.phrase.length - a.phrase.length);

  // Normalise text but keep length identical, so indexes line up with the original for evidence.
  const lower = text.toLowerCase().replace(/[’‘]/g, "'");
  const taken = new Array<boolean>(lower.length).fill(false);
  const found = new Map<string, TextOption>();
  for (const { phrase, code } of candidates) {
    const re = new RegExp(`(?<![a-z0-9])${escapeRe(phrase)}(?![a-z0-9])`, "g");
    for (const m of lower.matchAll(re)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (taken.slice(start, end).some(Boolean)) continue;
      for (let i = start; i < end; i++) taken[i] = true;
      const before = lower.slice(Math.max(0, start - 60), start);
      const after = lower.slice(end, end + 40);
      if (NEGATED_BEFORE.test(before) || HYPOTHETICAL_BEFORE.test(before)) continue;
      if (ABSENT_AFTER.test(after)) continue;
      if (!found.has(code))
        found.set(code, {
          code,
          confidence: LISTING_TEXT_CONFIDENCE,
          evidence: `Description mentions "${text.slice(start, end)}"`,
        });
    }
  }
  return [...found.values()];
}
