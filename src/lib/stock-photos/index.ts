/**
 * Picks a stand-in photo for a car we have no photo of: same make and generation, and the same
 * colour family, preferring the same body, model, facelift and exact paint. Pure and
 * deterministic (the same car always gets the same photo), so it's safe to call during render.
 */
import { STOCK_PHOTOS } from "./data";

export type ColourFamily =
  | "white"
  | "black"
  | "silver"
  | "light grey"
  | "dark grey"
  | "blue"
  | "dark blue"
  | "green"
  | "red"
  | "yellow";

export type StockPhoto = {
  src: string;
  width: number;
  height: number;
  make: string;
  model: string;
  generation: string;
  body: string;
  /** Model years this look applies to (inclusive); absent when it didn't change. */
  years?: [number, number];
  colour: ColourFamily;
  /** The exact paint, only when the photo's source names it. */
  paint?: string;
  /** What the photo shows, for the caption, e.g. "BMW 320i M Sport (G20, facelift)". */
  shows: string;
  author: string;
  licence: string;
  licenceUrl?: string;
  sourceUrl: string;
};

export type StockPhotoCar = {
  id: number;
  make: string;
  model: string;
  generation: string | null;
  body: string | null;
  modelYear: number | null;
  paintName: string | null;
};

// Checked in order: specific paint names before the generic colour words they contain
// ("Mineral Grey" is grey, "Mineral White" is white).
const FAMILY_RULES: [RegExp, ColourFamily][] = [
  [/tanzanite|navarra|phytonic|gentian|dark blue|navy/, "dark blue"],
  [/manhattan|daytona|mineral grey|dravit|volcano|dark grey|graphite/, "dark grey"],
  [/brooklyn|skyscraper|quantum|nardo|grey|gray/, "light grey"],
  [/florett|silver/, "silver"],
  [/white/, "white"],
  [/black/, "black"],
  [/blue/, "blue"],
  [/green/, "green"],
  [/red/, "red"],
  [/yellow/, "yellow"],
];

/** Colour family of a paint name, or null when we can't tell. */
export function colourFamily(paintName: string | null): ColourFamily | null {
  if (!paintName) return null;
  const name = paintName.toLowerCase();
  return FAMILY_RULES.find(([re]) => re.test(name))?.[1] ?? null;
}

/** "Tanzanite Blue II metallic" and "Tanzanite Blue" are the same paint. */
function samePaint(a: string, b: string) {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\(?non-metallic\)?|metallic|pearl effect|\bii\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  return norm(a) === norm(b);
}

export function pickStockPhoto(
  car: StockPhotoCar,
  photos: StockPhoto[] = STOCK_PHOTOS,
): StockPhoto | null {
  const family = colourFamily(car.paintName);
  if (!family || !car.generation) return null;
  let best: StockPhoto[] = [];
  let bestScore = -1;
  for (const p of photos) {
    if (p.make !== car.make || p.generation !== car.generation || p.colour !== family) continue;
    const yearsMatch =
      !p.years ||
      (car.modelYear !== null && car.modelYear >= p.years[0] && car.modelYear <= p.years[1]);
    const score =
      (p.body === car.body ? 8 : 0) +
      (p.model === car.model ? 4 : 0) +
      (p.paint && car.paintName && samePaint(p.paint, car.paintName) ? 1 : 0) +
      (yearsMatch ? 2 : 0);
    if (score > bestScore) [best, bestScore] = [[p], score];
    else if (score === bestScore) best.push(p);
  }
  // Spread equally good photos across cars, so five black M3s don't all look identical.
  return best.length ? best[car.id % best.length] : null;
}

/** The caption's colour wording: the exact paint when the photo is known to be it. */
export function stockPhotoColour(photo: StockPhoto, paintName: string | null): string {
  if (photo.paint && paintName && samePaint(photo.paint, paintName)) return `in ${photo.paint}`;
  return `in a similar ${photo.colour}`;
}

export { STOCK_PHOTOS };
