/**
 * Trim guides: how each model's trims compare, for the trim map on the search page.
 *
 * `level` is how much comes as standard (1 = entry, 5 = top spec); `character` runs from
 * -2 (comfort/luxury) to +2 (sporty/track). Both are our editorial summary of the UK range,
 * not a manufacturer ranking, and the page says so. A listing belongs to a trim by its variant
 * (for performance models such as the M340i, where `variant` is set) or else by its trim name.
 */

export type TrimGuideEntry = {
  name: string;
  years?: string;
  level: number;
  character: number;
  summary: string;
  /** Match listings by variant (prefix) instead of trim name. */
  variant?: string;
  /** Which side of the dot its label goes, when the default would collide with a neighbour. */
  labelSide?: "left" | "right";
};

export type TrimGuide = {
  make: string;
  model: string;
  generation: string;
  /** Axis ends, left (low character) and right (high character). */
  axis: [string, string];
  trims: TrimGuideEntry[];
};

export const TRIM_GUIDES: TrimGuide[] = [
  {
    make: "BMW",
    model: "3 Series",
    generation: "G20",
    axis: ["Comfort", "Sporty"],
    trims: [
      {
        name: "SE",
        years: "2019–2022",
        level: 1,
        character: -1.2,
        summary: "The entry trim: smaller wheels and a softer, comfort-focused setup.",
      },
      {
        name: "Sport",
        years: "2019–2022",
        level: 2,
        character: -0.2,
        summary: "Adds sports seats, larger alloys and gloss black details over SE.",
      },
      {
        name: "M Sport",
        level: 3,
        character: 1,
        summary:
          "The most popular UK trim: M bodykit, lowered M Sport suspension, M steering wheel and sports seats.",
      },
      {
        name: "M Sport Pro",
        years: "2022 on",
        level: 4,
        character: 1.5,
        summary:
          "M Sport plus extras such as bigger wheels, M Sport brakes and gloss Shadow Line trim.",
      },
      {
        name: "M340i / M340d",
        level: 5,
        character: 1.9,
        variant: "M340",
        summary:
          "The six-cylinder performance models, with xDrive four-wheel drive and more equipment as standard.",
      },
    ],
  },
  {
    make: "BMW",
    model: "M3",
    generation: "G80",
    axis: ["Everyday", "Track"],
    trims: [
      {
        name: "Competition xDrive",
        years: "2021 on",
        level: 3,
        character: 0.2,
        variant: "M3 Competition xDrive",
        labelSide: "left",
        summary:
          "Four-wheel drive (with a rear-drive mode): the quickest off the line and the easiest all-year M3.",
      },
      {
        name: "Competition",
        years: "2021 on",
        level: 3,
        character: 1.3,
        variant: "M3 Competition",
        summary: "Rear-wheel drive only: the more playful, traditional M3.",
      },
      {
        name: "CS",
        years: "2023–2024",
        level: 5,
        character: 2,
        summary: "A lighter, more powerful limited edition with lots of carbon fibre.",
      },
    ],
  },
  {
    make: "Audi",
    model: "A4",
    generation: "B9",
    axis: ["Comfort", "Sporty"],
    trims: [
      {
        name: "SE",
        years: "2016–2018",
        level: 1,
        character: -1.4,
        summary: "The entry trim, with comfort suspension.",
      },
      {
        name: "Technik",
        years: "2019 on",
        level: 1.4,
        character: -1.1,
        summary: "Replaced SE as the entry trim, with more equipment as standard.",
      },
      {
        name: "Sport",
        level: 2,
        character: 0,
        summary: "Sports seats, larger alloys and firmer sport suspension.",
      },
      {
        name: "S line",
        level: 3,
        character: 0.9,
        summary: "S line bumpers and badges, S line sport suspension and bigger wheels.",
      },
      {
        name: "Black Edition",
        level: 3.6,
        character: 1.5,
        summary: "S line with black styling details and larger wheels.",
      },
      {
        name: "Vorsprung",
        years: "2019 on",
        level: 5,
        character: 0.4,
        summary:
          "Nearly everything as standard, typically Matrix LED lights, a head-up display, Bang & Olufsen audio and adaptive suspension.",
      },
    ],
  },
  {
    make: "Audi",
    model: "S4",
    generation: "B9",
    axis: ["Comfort", "Sporty"],
    trims: [
      {
        name: "S4",
        level: 2.5,
        character: 1,
        summary: "The standard S4: V6 power and quattro with a generous specification.",
      },
      {
        name: "Black Edition",
        level: 3.5,
        character: 1.6,
        summary: "Black styling details and larger wheels.",
      },
      {
        name: "Vorsprung",
        level: 5,
        character: 1,
        summary: "The fully loaded S4, with most options as standard.",
      },
    ],
  },
  {
    make: "Porsche",
    model: "Taycan",
    generation: "J1",
    axis: ["Comfort", "Track"],
    trims: [
      {
        name: "Taycan",
        years: "2021 on",
        level: 1,
        character: -0.6,
        variant: "Taycan",
        summary: "The rear-wheel-drive base model: still quick, and the longest range per kWh.",
      },
      {
        name: "4",
        level: 1.5,
        character: -0.9,
        variant: "4",
        summary: "Four-wheel drive. Mostly sold as the Cross Turismo, with raised air suspension.",
      },
      {
        name: "4S",
        level: 2,
        character: 0,
        variant: "4S",
        summary: "The most popular Taycan: more power and four-wheel drive.",
      },
      {
        name: "GTS",
        years: "2022 on",
        level: 3,
        character: 1.5,
        variant: "GTS",
        summary:
          "The driver's choice: a sportier chassis setup, with Sport Chrono and sportier interior trim as standard.",
      },
      {
        name: "Turbo",
        level: 4,
        character: 0.4,
        variant: "Turbo",
        summary: "Much more power, with more equipment as standard, such as air suspension.",
      },
      {
        name: "Turbo S",
        level: 5,
        character: 0.8,
        variant: "Turbo S",
        summary: "The fastest road-focused Taycan, very highly specified, with ceramic brakes.",
      },
      {
        name: "Turbo GT",
        years: "2025 on",
        // Track-focused: fewer comfort features as standard than a Turbo S.
        level: 4.5,
        character: 2,
        variant: "Turbo GT",
        summary: "A lighter, track-focused flagship.",
      },
    ],
  },
];

export function trimGuideFor(make: string, model: string): TrimGuide | undefined {
  return TRIM_GUIDES.find((g) => g.make.toLowerCase() === make.toLowerCase() && g.model === model);
}

/** Which guide entry a listing belongs to: exact variant first, then trim name. */
export function trimOf(
  guide: TrimGuide,
  car: { variant: string | null; trim: string | null },
): TrimGuideEntry | undefined {
  const byVariant = guide.trims
    .filter((t) => t.variant && car.variant?.startsWith(t.variant))
    // The longest wins: "M3 Competition xDrive" isn't "M3 Competition", "Turbo S" isn't "Turbo".
    .sort((a, b) => b.variant!.length - a.variant!.length)[0];
  return byVariant ?? guide.trims.find((t) => !t.variant && t.name === car.trim);
}

/** How many of the given cars fall into each trim (by name). */
export function trimCounts(
  guide: TrimGuide,
  cars: { variant: string | null; trim: string | null }[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of cars) {
    const t = trimOf(guide, c);
    if (t) out[t.name] = (out[t.name] ?? 0) + 1;
  }
  return out;
}
