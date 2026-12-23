/**
 * Reads an advert the user pasted in (from any site) into car details. Fixed rules, no AI and no
 * network: we never visit the advert. Everything it finds can be corrected by hand afterwards.
 */
import { parseMileage } from "@/lib/ingest/mapping";
import { identify, modelsIn } from "@/lib/models";
import { firstMakeIn } from "@/lib/nl/rules";

export type ParsedAdvert = {
  title: string;
  make: string | null;
  model: string | null;
  generation: string | null;
  variant: string | null;
  body: string | null;
  fuel: string | null;
  transmission: string | null;
  modelYear: number | null;
  vrm: string | null;
  vin: string | null;
  price: number | null;
  mileage: number | null;
};

/** Take out contact details: we don't keep private sellers' personal data. */
export function removeContactDetails(text: string) {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email removed]")
    .replace(
      /(?<![\d£,.])(?:\+44[\s-]?(?:\(0\))?|0)\s?(?:\d[\s()-]?){9,10}(?!\d)/g,
      "[phone removed]",
    )
    .replace(/\b[A-Z]{1,2}\d{1,2}[A-Z]?\s?\d[A-Z]{2}\b/g, "[postcode removed]");
}

/** The asking price: the first £ amount that isn't a monthly payment, a deposit or an old price. */
export function priceIn(text: string): number | null {
  for (const m of text.matchAll(/£\s?(\d{1,3}(?:,\d{3})+|\d{3,7})(?:\.\d{2})?(k\b)?/gi)) {
    const before = text.slice(Math.max(0, m.index! - 24), m.index!).toLowerCase();
    const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 24).toLowerCase();
    if (
      /^\s*(?:\/|per|p)\s?\.?\s?(?:m|month|mth|cm)\b|^\s*(?:deposit|monthly|worth|of (?:extras|options))/.test(
        after,
      )
    )
      continue;
    if (
      /\b(?:was|deposit|rrp|new|from|save|saving|tax|cost|worth|extras|reduced by)[\s:]*(?:of\s*|over\s*)?$/.test(
        before,
      )
    )
      continue;
    const n = Number(m[1].replace(/,/g, ""));
    if (n >= 500) return n;
  }
  const short = text.match(/£\s?(\d{1,3}(?:\.\d{1,2})?)k\b/i);
  return short ? Math.round(Number(short[1]) * 1000) : null;
}

export function mileageIn(text: string): number | null {
  const re =
    /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s?k|\d{2,6})\s*(miles|mi\b|km\b)(?!\s*(?:away|from(?!\s+new)|per|warranty))/gi;
  for (const m of text.matchAll(re)) {
    const before = text.slice(Math.max(0, m.index! - 20), m.index!).toLowerCase();
    if (
      /\b(?:range|within|every|last|only|unlimited|up to)\s*(?:of\s*)?$/.test(before) &&
      !/only\s*$/.test(before)
    )
      continue;
    return parseMileage(`${m[1]} ${m[2].toLowerCase() === "km" ? "km" : ""}`);
  }
  const labelled = text.match(/\b(?:mileage|odometer)\s*:?\s*(\d[\d,]*(?:\.\d+)?\s?k?)\b/i);
  return labelled ? parseMileage(labelled[1]) : null;
}

/** GB plates (AB12 CDE) and Northern Ireland plates (NKZ 4410: always with an I or a Z). */
export function registrationIn(text: string): string | null {
  const labelled = text.match(
    /\b(?:reg(?:istration)?|vrm|plate)(?:\s*(?:no|number))?\s*[:.]\s*([A-Z0-9]{1,4}\s?[A-Z0-9]{1,4})\b/i,
  );
  if (labelled && /\d/.test(labelled[1]) && /[A-Z]/i.test(labelled[1]))
    return labelled[1].toUpperCase().replace(/\s/g, "");
  const gb = text.match(/\b([A-Z]{2}\d{2})\s?([A-Z]{3})\b/);
  if (gb) return gb[1] + gb[2];
  for (const m of text.matchAll(/\b([A-Z]{3})\s?(\d{1,4})\b/g))
    if (/[IZ]/.test(m[1])) return m[1] + m[2];
  return null;
}

export function vinIn(text: string): string | null {
  for (const m of text.matchAll(/\b[A-HJ-NPR-Z0-9]{17}\b/g))
    if (/\d/.test(m[0]) && /[A-Z]/.test(m[0])) return m[0];
  return null;
}

function yearIn(text: string, title: string): number | null {
  const max = new Date().getUTCFullYear() + 1;
  const ok = (y: number) => y >= 1980 && y <= max;
  const find = (s: string) =>
    [...s.matchAll(/(?<![£,.\d])\b((?:19|20)\d{2})\b(?!\s*(?:miles|mi\b|cc|kg|rpm|ps\b|bhp))/gi)]
      .map((m) => Number(m[1]))
      .find(ok);
  const plate = text.match(/\b(\d{2})\s?(?:plate|reg)\b/i);
  const fromPlate = plate ? Number(plate[1]) : null;
  return (
    find(title) ??
    (fromPlate && ok(2000 + (fromPlate % 50)) ? 2000 + (fromPlate % 50) : null) ??
    find(text) ??
    null
  );
}

const firstWord = (text: string, words: [RegExp, string][]) =>
  words
    .map(([re, name]) => ({ name, at: text.search(re) }))
    .filter((h) => h.at >= 0)
    .sort((a, b) => a.at - b.at)[0]?.name ?? null;

export function parseAdvert(text: string): ParsedAdvert {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const make = firstMakeIn(text) ?? modelsIn(text)[0]?.make ?? null;
  // The title is the first line that names the car; adverts often start with menu text.
  const names = (l: string) => firstMakeIn(l) === make || modelsIn(l, make).length > 0;
  const title = ((make && lines.find(names)) || lines[0] || "").slice(0, 140);
  const found = modelsIn(title, make)[0] ?? modelsIn(text, make)[0];

  // Whatever follows the model in the title is the variant: "BMW 3 Series 330e M Sport".
  const tail = modelsIn(title, make)[0]
    ? title
        .slice(found.index + found.length)
        .replace(/£.*$/, "")
        .replace(/^[\s,|–-]+/, "")
        .slice(0, 60)
        .trim()
    : "";
  const badge = found
    ? (modelsIn(title, make)[0] ? title : text).slice(found.index, found.index + found.length)
    : "";
  const isBadge = found && badge.toLowerCase() !== found.model.toLowerCase();
  const variant = [isBadge ? badge : "", tail].filter(Boolean).join(" ") || null;

  const car = identify(
    {
      make: make ?? "",
      model: found?.model ?? "",
      variant,
      body: firstWord(text, [
        [/\b(touring|avant|estate)\b/i, "Estate"],
        [/\b(saloon|sedan)\b/i, "Saloon"],
        [/\bcoup[eé]\b/i, "Coupe"],
        [/\b(convertible|cabriolet)\b/i, "Convertible"],
        [/\bhatchback\b/i, "Hatchback"],
        [/\bsuv\b/i, "SUV"],
      ]),
      generation: null as string | null,
      modelYear: yearIn(text, title),
    },
    text,
  );
  return {
    title,
    make,
    model: car.model || null,
    generation: car.generation ?? null,
    variant: car.variant ?? null,
    body: car.body === "Estate" && make === "BMW" ? "Touring" : (car.body ?? null),
    // "Electric" alone is usually "electric seats", so it only counts as a line or "fully electric".
    fuel: firstWord(text, [
      [/\b(plug[\s-]?in|phev|hybrid)\b/i, "Plug-in hybrid"],
      [/\bdiesel\b/i, "Diesel"],
      [/\bpetrol\b/i, "Petrol"],
      [
        /^\s*(?:fuel(?: type)?\s*:?\s*)?electric\s*$|\b(?:fully|pure|all)[\s-]electric\b/im,
        "Electric",
      ],
    ]),
    transmission: firstWord(text, [
      [/\b(automatic|auto|s[\s-]?tronic|steptronic|tiptronic|pdk|dct)\b/i, "Automatic"],
      [/\bmanual\b(?!\s*(?:book|pack))/i, "Manual"],
    ]),
    modelYear: car.modelYear ?? null,
    vrm: registrationIn(text),
    vin: vinIn(text),
    price: priceIn(text),
    mileage: mileageIn(text),
  };
}

/**
 * Option codes from a build sheet the user pasted (a dealer print-out, a VIN decoder page or a
 * datacard). BMW sheets often write 610 as "S0610" or "S610A". Returns the ones in our catalogue,
 * and code-like words that aren't, so nothing is dropped silently.
 */
export function codesFromBuildSheet(text: string, known: (code: string) => string | undefined) {
  const found = new Set<string>();
  const unknown = new Set<string>();
  for (const raw of text.toUpperCase().match(/\b[A-Z0-9]{3,6}\b/g) ?? []) {
    const bmw = raw.match(/^S?0?([0-9A-Z]{3})A?$/)?.[1];
    const hit = known(raw) ?? (bmw ? known(bmw) : undefined);
    if (hit) found.add(hit);
    else if (raw.length <= 5 && /\d/.test(raw) && !/^(19|20)\d{2}$/.test(raw)) unknown.add(raw);
  }
  return { codes: [...found], unknown: [...unknown] };
}
