/**
 * Trim guides: how each model's trims build on each other, for the trim flow on the search page.
 *
 * Most UK ranges are a ladder — each trim adds equipment to the one before — that often splits
 * near the top into a sporty-looking branch (M Sport, S line, R-Line, AMG Line, SportLine), a
 * comfort/luxury branch (Vorsprung, Laurin & Klement, Exclusive), and performance models built
 * on the sporty trims (M340i, GTI, vRS). So each trim names the trim it builds on (`after`) and
 * its `kind`; that describes any manufacturer's range, whatever the trims are called.
 *
 * This is our editorial summary of the UK range, not a manufacturer ranking, and the page says
 * so. A listing belongs to a trim by its variant (for models such as the M340i, where `variant`
 * is set) or else by its trim name.
 */

export type TrimKind = "core" | "sporty" | "luxury" | "performance" | "edition";

/** Short labels for the flow's boxes ("core" is "Entry" on the first trim, "Step up" after). */
export const TRIM_KIND_LABELS: Record<TrimKind, string> = {
  core: "Step up",
  sporty: "Sporty look",
  luxury: "Luxury",
  performance: "Performance",
  edition: "Edition",
};

export type TrimGuideEntry = {
  name: string;
  /** The trim this one builds on. Absent for the entry trim. */
  after?: string;
  kind: TrimKind;
  years?: string;
  summary: string;
  /** Match listings by variant (prefix) instead of trim name. */
  variant?: string;
};

export type TrimGuide = {
  make: string;
  model: string;
  generation: string;
  trims: TrimGuideEntry[];
};

export const TRIM_GUIDES: TrimGuide[] = [
  {
    make: "BMW",
    model: "3 Series",
    generation: "G20",
    trims: [
      {
        name: "SE",
        kind: "core",
        years: "2019–2022",
        summary: "The entry trim: smaller wheels and a softer, comfort-focused setup.",
      },
      {
        name: "Sport",
        after: "SE",
        kind: "core",
        years: "2019–2022",
        summary: "Adds sports seats, larger alloys and gloss black details over SE.",
      },
      {
        name: "M Sport",
        after: "Sport",
        kind: "sporty",
        summary:
          "The most popular UK trim: M bodykit, lowered M Sport suspension, M steering wheel and sports seats.",
      },
      {
        name: "M Sport Pro",
        after: "M Sport",
        kind: "sporty",
        years: "2022 on",
        summary:
          "M Sport plus extras such as bigger wheels, M Sport brakes and gloss Shadow Line trim.",
      },
      {
        name: "M340i / M340d",
        after: "M Sport",
        kind: "performance",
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
    trims: [
      {
        name: "Competition",
        kind: "performance",
        years: "2021 on",
        variant: "M3 Competition",
        summary: "Rear-wheel drive only: the more playful, traditional M3.",
      },
      {
        name: "Competition xDrive",
        after: "Competition",
        kind: "performance",
        years: "2021 on",
        variant: "M3 Competition xDrive",
        summary:
          "Four-wheel drive (with a rear-drive mode): the quickest off the line and the easiest all-year M3.",
      },
      {
        name: "CS",
        after: "Competition",
        kind: "edition",
        years: "2023–2024",
        summary: "A lighter, more powerful limited edition with lots of carbon fibre.",
      },
    ],
  },
  {
    make: "Audi",
    model: "A4",
    generation: "B9",
    trims: [
      {
        name: "SE",
        kind: "core",
        years: "2016–2018",
        summary: "The entry trim until 2018, with comfort suspension.",
      },
      {
        name: "Technik",
        after: "SE",
        kind: "core",
        years: "2019 on",
        summary: "Replaced SE as the entry trim in 2019, with more equipment as standard.",
      },
      {
        name: "Sport",
        after: "Technik",
        kind: "core",
        summary: "Sports seats, larger alloys and firmer sport suspension.",
      },
      {
        name: "S line",
        after: "Sport",
        kind: "sporty",
        summary: "S line bumpers and badges, S line sport suspension and bigger wheels.",
      },
      {
        name: "Black Edition",
        after: "S line",
        kind: "edition",
        summary: "S line with black styling details and larger wheels.",
      },
      {
        name: "Vorsprung",
        after: "S line",
        kind: "luxury",
        years: "2019 on",
        summary:
          "Nearly everything as standard, typically Matrix LED lights, a head-up display, Bang & Olufsen audio and adaptive suspension.",
      },
    ],
  },
  {
    make: "Audi",
    model: "S4",
    generation: "B9",
    trims: [
      {
        name: "S4",
        kind: "performance",
        summary: "The standard S4: V6 power and quattro with a generous specification.",
      },
      {
        name: "Black Edition",
        after: "S4",
        kind: "edition",
        summary: "Black styling details and larger wheels.",
      },
      {
        name: "Vorsprung",
        after: "S4",
        kind: "luxury",
        summary: "The fully loaded S4, with most options as standard.",
      },
    ],
  },
  {
    make: "Mercedes-Benz",
    model: "C-Class",
    generation: "W205",
    trims: [
      {
        name: "SE",
        kind: "core",
        years: "2014–2018",
        summary: "The entry trim, with comfort suspension.",
      },
      {
        name: "Sport",
        after: "SE",
        kind: "core",
        summary: "Adds larger alloys, LED headlights and more equipment over SE.",
      },
      {
        name: "AMG Line",
        after: "Sport",
        kind: "sporty",
        summary:
          "The most popular UK trim: AMG bodystyling, AMG alloys, sports suspension and an AMG Line interior.",
      },
      {
        name: "AMG Line Premium",
        after: "AMG Line",
        kind: "core",
        summary: "AMG Line plus an equipment pack, typically ambient lighting and KEYLESS-GO.",
      },
      {
        name: "AMG Line Premium Plus",
        after: "AMG Line Premium",
        kind: "core",
        summary:
          "The best-equipped AMG Line, typically adding a panoramic roof, Burmester sound and memory seats.",
      },
      {
        name: "AMG Line Night Edition",
        after: "AMG Line",
        kind: "edition",
        summary: "AMG Line with black styling details.",
      },
      {
        name: "C 43 AMG",
        after: "AMG Line",
        kind: "performance",
        variant: "C 43",
        summary: "The six-cylinder AMG performance model with four-wheel drive.",
      },
    ],
  },
  {
    make: "Porsche",
    model: "Taycan",
    generation: "J1",
    trims: [
      {
        name: "Taycan",
        kind: "core",
        years: "2021 on",
        variant: "Taycan",
        summary: "The rear-wheel-drive base model: still quick, and the longest range per kWh.",
      },
      {
        name: "4",
        after: "Taycan",
        kind: "core",
        variant: "4",
        summary: "Four-wheel drive. Mostly sold as the Cross Turismo, with raised air suspension.",
      },
      {
        name: "4S",
        after: "4",
        kind: "core",
        variant: "4S",
        summary: "The most popular Taycan: more power and four-wheel drive.",
      },
      {
        name: "GTS",
        after: "4S",
        kind: "sporty",
        years: "2022 on",
        variant: "GTS",
        summary:
          "The driver's choice: a sportier chassis setup, with Sport Chrono and sportier interior trim as standard.",
      },
      {
        name: "Turbo",
        after: "4S",
        kind: "performance",
        variant: "Turbo",
        summary: "Much more power, with more equipment as standard, such as air suspension.",
      },
      {
        name: "Turbo S",
        after: "Turbo",
        kind: "performance",
        variant: "Turbo S",
        summary: "The fastest road-focused Taycan, very highly specified, with ceramic brakes.",
      },
      {
        name: "Turbo GT",
        after: "Turbo S",
        kind: "performance",
        years: "2025 on",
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

export type TrimNode = TrimGuideEntry & { col: number; row: number };

/**
 * Lays the trims out as a left-to-right flow: each trim one column right of the trim it builds
 * on; leaves take one row each (in order), and a trim with branches sits level with its first
 * branch, so a plain ladder stays on one straight line.
 */
export function layoutTrimFlow(guide: TrimGuide): {
  nodes: TrimNode[];
  cols: number;
  rows: number;
} {
  const children = (name?: string) => guide.trims.filter((t) => t.after === name);
  const nodes: TrimNode[] = [];
  let nextRow = 0;
  const place = (t: TrimGuideEntry, col: number): number => {
    const kids = children(t.name);
    const kidRows = kids.map((k) => place(k, col + 1));
    const row = kidRows.length ? kidRows[0] : nextRow++;
    nodes.push({ ...t, col, row });
    return row;
  };
  for (const root of children(undefined)) place(root, 0);
  return {
    nodes,
    cols: Math.max(...nodes.map((n) => n.col)) + 1,
    rows: Math.max(...nodes.map((n) => n.row)) + 1,
  };
}

/** The main path, for the one-line summary: entry trim, then each first branch. */
export function trimLadder(guide: TrimGuide): string[] {
  const out: string[] = [];
  let t = guide.trims.find((x) => !x.after);
  while (t) {
    out.push(t.name);
    t = guide.trims.find((x) => x.after === t!.name);
  }
  return out;
}
