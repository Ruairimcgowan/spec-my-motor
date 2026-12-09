import { describe, expect, it } from "vitest";
import { parseSpec, type SearchSpecInput } from "@/lib/spec";
import { CatalogIndex } from "./catalog";
import { distanceMiles } from "./geo";
import { evaluate, expandOptions, failedHardFilters, matchAll } from "./match";
import type { Candidate, CatalogOption, VehicleOption } from "./types";

// A small, self-contained catalogue so these tests don't depend on seed data.
const opt = (
  o: Partial<CatalogOption> & Pick<CatalogOption, "make" | "code" | "name">,
): CatalogOption => ({
  category: "comfort",
  isPack: false,
  packContents: [],
  appliesTo: [],
  exclusiveGroup: null,
  feature: null,
  ...o,
});

const catalog = new CatalogIndex([
  opt({ make: "BMW", code: "494", name: "Seat heating", feature: "heated_front_seats" }),
  opt({
    make: "BMW",
    code: "248",
    name: "Steering wheel heating",
    feature: "heated_steering_wheel",
  }),
  opt({ make: "BMW", code: "610", name: "Head-Up Display", feature: "head_up_display" }),
  opt({ make: "BMW", code: "688", name: "Harman Kardon", feature: "premium_audio" }),
  opt({ make: "BMW", code: "403", name: "Sunroof", feature: "sunroof" }),
  opt({ make: "BMW", code: "48C", name: "M Carbon bucket seats", appliesTo: ["G80"] }),
  opt({
    make: "BMW",
    code: "475",
    name: "Black Sapphire",
    category: "paint",
    exclusiveGroup: "paint",
  }),
  opt({
    make: "BMW",
    code: "C4G",
    name: "Isle of Man Green",
    category: "paint",
    exclusiveGroup: "paint",
  }),
  opt({
    make: "BMW",
    code: "1T9",
    name: "826M Jet Black",
    category: "wheels",
    exclusiveGroup: "wheels",
  }),
  opt({
    make: "BMW",
    code: "Z0J",
    name: "Technology Pack",
    category: "pack",
    isPack: true,
    packContents: ["610", "688"],
  }),
  opt({
    make: "Mercedes-Benz",
    code: "235",
    name: "Active Parking Assist",
    feature: "parking_assistant",
    packContents: ["220"],
  }),
  opt({
    make: "Mercedes-Benz",
    code: "220",
    name: "PARKTRONIC",
    feature: "parking_sensors_front_rear",
  }),
  opt({
    make: "Mercedes-Benz",
    code: "P44",
    name: "Parking package",
    category: "pack",
    isPack: true,
    packContents: ["235"],
  }),
  opt({ make: "Audi", code: "4A3", name: "Heated front seats", feature: "heated_front_seats" }),
  opt({ make: "Audi", code: "KS1", name: "Head-up display", feature: "head_up_display" }),
  opt({
    make: "Audi",
    code: "LY9T",
    name: "Mythos Black",
    category: "paint",
    exclusiveGroup: "paint",
  }),
]);

const bs = (code: string): VehicleOption => ({ code, source: "build_sheet", confidence: 1 });
const txt = (code: string, confidence = 0.7): VehicleOption => ({
  code,
  source: "listing_text",
  confidence,
});

let nextId = 1;
function car(overrides: Partial<Candidate> = {}): Candidate {
  return {
    listingId: nextId++,
    make: "BMW",
    model: "M3",
    generation: "G80",
    body: "Saloon",
    fuel: "Petrol",
    transmission: "Automatic",
    drivetrain: "AWD",
    modelYear: 2022,
    price: 55000,
    mileage: 20000,
    lat: 54.5973, // Belfast
    lng: -5.9301,
    status: "live",
    options: [],
    ...overrides,
  };
}

const spec = (s: SearchSpecInput) => parseSpec(s);

describe("pack expansion", () => {
  it("gives a car every option in its packs, attributed to the pack", () => {
    const present = expandOptions("BMW", [bs("Z0J")], catalog);
    expect(present.get("610")).toMatchObject({
      source: "build_sheet",
      confidence: 1,
      viaPack: "Z0J",
    });
    expect(present.get("688")?.viaPack).toBe("Z0J");
  });

  it("gives a car what its options include, through packs too", () => {
    expect(expandOptions("Mercedes-Benz", [bs("235")], catalog).get("220")).toMatchObject({
      source: "build_sheet",
      viaPack: "235",
    });
    // Parking package → Active Parking Assist → PARKTRONIC, credited to the package.
    const present = expandOptions("Mercedes-Benz", [bs("P44")], catalog);
    expect(present.get("235")?.viaPack).toBe("P44");
    expect(present.get("220")?.viaPack).toBe("P44");
  });

  it("prefers direct evidence over a pack, and stronger evidence over weaker", () => {
    const present = expandOptions("BMW", [txt("Z0J"), bs("610")], catalog);
    expect(present.get("610")).toMatchObject({ source: "build_sheet", viaPack: null });
    expect(present.get("688")).toMatchObject({
      source: "listing_text",
      confidence: 0.7,
      viaPack: "Z0J",
    });
  });

  it("a must-have satisfied only via a pack counts as a match", () => {
    const r = evaluate(car({ options: [bs("Z0J")] }), spec({ mustHave: ["610"] }), catalog);
    expect(r.isFullMatch).toBe(true);
    expect(r.mustHave[0].match?.viaPack).toBe("Z0J");
  });
});

describe("must-haves", () => {
  it("full match when every must-have is present", () => {
    const r = evaluate(
      car({ options: [bs("494"), bs("610"), bs("688")] }),
      spec({ mustHave: ["494", "610", "688"] }),
      catalog,
    );
    expect(r.isFullMatch).toBe(true);
    expect(r.missing).toEqual([]);
    expect(r.mustHave.every((m) => m.status === "confirmed")).toBe(true);
  });

  it("lists exactly what is missing", () => {
    const r = evaluate(
      car({ options: [bs("494")] }),
      spec({ mustHave: ["494", "610", "688"], maxMissing: 2 }),
      catalog,
    );
    expect(r.isFullMatch).toBe(false);
    expect(r.isNearMiss).toBe(true);
    expect(r.missing.map((m) => m.ref)).toEqual(["610", "688"]);
    expect(r.missing.map((m) => m.label)).toEqual(["Head-Up Display", "Harman Kardon"]);
  });

  it("is not a near miss when missing more than maxMissing", () => {
    const r = evaluate(
      car({ options: [] }),
      spec({ mustHave: ["494", "610", "688"], maxMissing: 2 }),
      catalog,
    );
    expect(r.isNearMiss).toBe(false);
  });

  it("near misses are off by default (maxMissing = 0)", () => {
    const r = evaluate(car({ options: [] }), spec({ mustHave: ["494"] }), catalog);
    expect(r.isNearMiss).toBe(false);
    expect(r.isFullMatch).toBe(false);
  });

  it("an option mentioned by the seller satisfies a must-have but is labelled 'likely'", () => {
    const r = evaluate(car({ options: [txt("610")] }), spec({ mustHave: ["610"] }), catalog);
    expect(r.isFullMatch).toBe(true);
    expect(r.mustHave[0].status).toBe("likely");
  });

  it("evidence below 50% confidence does not count", () => {
    const r = evaluate(
      car({ options: [{ code: "610", source: "photo_ai", confidence: 0.4 }] }),
      spec({ mustHave: ["610"] }),
      catalog,
    );
    expect(r.isFullMatch).toBe(false);
  });

  it("a code the car's make doesn't have can never be satisfied", () => {
    const audi = car({ make: "Audi", model: "A4", generation: "B9", options: [bs("4A3")] });
    const r = evaluate(audi, spec({ mustHave: ["494"] }), catalog);
    expect(r.isFullMatch).toBe(false);
  });
});

describe("features (cross-brand)", () => {
  it("resolves a feature to the right code for each make", () => {
    const s = spec({ mustHave: ["feature:heated_front_seats", "feature:head_up_display"] });
    const bmw = evaluate(car({ options: [bs("494"), bs("610")] }), s, catalog);
    const audi = evaluate(
      car({ make: "Audi", model: "A4", generation: "B9", options: [bs("4A3"), bs("KS1")] }),
      s,
      catalog,
    );
    expect(bmw.isFullMatch).toBe(true);
    expect(audi.isFullMatch).toBe(true);
    expect(bmw.mustHave[0].requirement.label).toBe("Heated front seats");
  });

  it("a feature is satisfied via a pack too", () => {
    const r = evaluate(
      car({ options: [bs("Z0J")] }),
      spec({ mustHave: ["feature:premium_audio"] }),
      catalog,
    );
    expect(r.isFullMatch).toBe(true);
  });
});

describe("paint, wheels and upholstery choices", () => {
  it("car must have one of the chosen paints", () => {
    const s = spec({ paintCodes: ["475", "C4G"] });
    expect(evaluate(car({ options: [bs("C4G")] }), s, catalog).isFullMatch).toBe(true);
    const wrong = evaluate(car({ options: [] }), { ...s, maxMissing: 1 }, catalog);
    expect(wrong.isFullMatch).toBe(false);
    expect(wrong.isNearMiss).toBe(true);
    expect(wrong.missing[0].label).toBe("Paint: Black Sapphire or Isle of Man Green");
  });

  it("paint and wheels count as must-haves alongside options", () => {
    const s = spec({ paintCodes: ["475"], wheelCodes: ["1T9"], mustHave: ["48C"], maxMissing: 1 });
    const r = evaluate(car({ options: [bs("475"), bs("48C")] }), s, catalog);
    expect(r.mustHave).toHaveLength(3);
    expect(r.missing.map((m) => m.ref)).toEqual(["wheels"]);
    expect(r.isNearMiss).toBe(true);
  });
});

describe("scoring", () => {
  it("scores 100 when there are no nice-to-haves", () => {
    expect(evaluate(car(), spec({}), catalog).score).toBe(100);
  });

  it("is the share of nice-to-haves present", () => {
    const r = evaluate(
      car({ options: [bs("494"), bs("248")] }),
      spec({ niceToHave: ["494", "248", "610", "403"] }),
      catalog,
    );
    expect(r.score).toBe(50);
  });

  it("counts seller-mentioned options at their confidence", () => {
    const r = evaluate(
      car({ options: [bs("494"), txt("248", 0.7)] }),
      spec({ niceToHave: ["494", "248"] }),
      catalog,
    );
    expect(r.score).toBe(85); // (1 + 0.7) / 2
  });

  it("does not double count a nice-to-have already required as a must-have", () => {
    const r = evaluate(
      car({ options: [bs("494")] }),
      spec({ mustHave: ["494"], niceToHave: ["494", "248"] }),
      catalog,
    );
    expect(r.niceToHave.map((n) => n.requirement.ref)).toEqual(["248"]);
    expect(r.score).toBe(0);
  });
});

describe('"all the options"', () => {
  it("expands to every non-pack, non-exclusive option for the generation", () => {
    const r = evaluate(car({ generation: "G80" }), spec({ allOptions: true }), catalog);
    const refs = r.niceToHave.map((n) => n.requirement.ref).sort();
    expect(refs).toEqual(["248", "403", "48C", "494", "610", "688"]);
  });

  it("leaves out options that apply to other generations", () => {
    const r = evaluate(
      car({ model: "3 Series", generation: "G20" }),
      spec({ allOptions: true }),
      catalog,
    );
    expect(r.niceToHave.map((n) => n.requirement.ref)).not.toContain("48C");
  });

  it("ranks the most loaded car first", () => {
    const loaded = car({
      options: [bs("494"), bs("248"), bs("Z0J"), bs("403"), bs("48C")],
      price: 60000,
    });
    const basic = car({ options: [bs("494")], price: 50000 });
    const { matches } = matchAll([basic, loaded], spec({ allOptions: true }), catalog);
    expect(matches.map((m) => m.listingId)).toEqual([loaded.listingId, basic.listingId]);
    expect(matches[0].score).toBe(100);
  });
});

describe('"all the options" with alternatives', () => {
  // Headlights: LED < Laserlight. A car has one or the other, never both.
  const alt = new CatalogIndex([
    opt({ make: "BMW", code: "494", name: "Heated seats" }),
    opt({ make: "BMW", code: "5A2", name: "LED", alternativeGroup: "lights", alternativeRank: 1 }),
    opt({
      make: "BMW",
      code: "5AZ",
      name: "Laser",
      alternativeGroup: "lights",
      alternativeRank: 3,
    }),
    opt({
      make: "BMW",
      code: "48C",
      name: "Buckets",
      alternativeGroup: "seats",
      alternativeRank: 1,
    }),
    opt({
      make: "BMW",
      code: "459",
      name: "Memory",
      alternativeGroup: "seats",
      alternativeRank: 1,
    }),
  ]);

  it("counts each group once, as its best option", () => {
    const r = evaluate(car(), spec({ allOptions: true }), alt);
    expect(r.niceToHave.map((n) => n.requirement.codes)).toEqual([
      ["494"],
      ["5AZ"],
      ["48C", "459"],
    ]);
  });

  it("lets a fully loaded car score 100%", () => {
    const loaded = car({ options: [bs("494"), bs("5AZ"), bs("459")] });
    expect(evaluate(loaded, spec({ allOptions: true }), alt).score).toBe(100);
    // The lesser headlights don't count as the best.
    const led = car({ options: [bs("494"), bs("5A2"), bs("48C")] });
    expect(evaluate(led, spec({ allOptions: true }), alt).score).toBe(67);
  });

  it("doesn't repeat an option already asked for", () => {
    const r = evaluate(car(), spec({ allOptions: true, mustHave: ["5AZ"] }), alt);
    expect(r.niceToHave.map((n) => n.requirement.codes)).toEqual([["494"], ["48C", "459"]]);
  });
});

describe("hard filters", () => {
  it("passes when nothing is set", () => {
    expect(failedHardFilters(car(), spec({}))).toEqual([]);
  });

  it.each([
    [{ make: "Audi" }, "make"],
    [{ models: ["3 Series"] }, "model"],
    [{ generations: ["G20"] }, "generation"],
    [{ bodies: ["Touring"] }, "body"],
    [{ fuels: ["Diesel"] }, "fuel"],
    [{ transmissions: ["Manual"] }, "transmission"],
    [{ drivetrains: ["RWD"] }, "drivetrain"],
    [{ yearMin: 2023 }, "yearMin"],
    [{ yearMax: 2021 }, "yearMax"],
    [{ priceMin: 60000 }, "priceMin"],
    [{ priceMax: 50000 }, "priceMax"],
    [{ mileageMax: 10000 }, "mileageMax"],
  ] as [SearchSpecInput, string][])("%o fails %s", (s, expected) => {
    expect(failedHardFilters(car(), spec(s))).toEqual([expected]);
  });

  it("matches make and model case-insensitively", () => {
    expect(failedHardFilters(car(), spec({ make: "bmw", models: ["m3"] }))).toEqual([]);
  });

  it("excludes sold and removed listings", () => {
    expect(failedHardFilters(car({ status: "sold" }), spec({}))).toEqual(["status"]);
    expect(failedHardFilters(car({ status: "removed" }), spec({}))).toEqual(["status"]);
  });

  it("filters by distance from a location", () => {
    const belfast = { lat: 54.5973, lng: -5.9301 };
    const derryCar = car({ lat: 54.9966, lng: -7.3086 });
    expect(failedHardFilters(derryCar, spec({ location: belfast, radiusMiles: 30 }))).toEqual([
      "distance",
    ]);
    expect(failedHardFilters(derryCar, spec({ location: belfast, radiusMiles: 80 }))).toEqual([]);
  });

  it("cars that fail hard filters never appear, even as near misses", () => {
    const { matches, nearMisses } = matchAll(
      [car({ price: 90000, options: [] })],
      spec({ priceMax: 60000, mustHave: ["494"], maxMissing: 3 }),
      catalog,
    );
    expect(matches).toEqual([]);
    expect(nearMisses).toEqual([]);
  });
});

describe("ranking", () => {
  it("orders full matches by score then price, and near misses by fewest missing", () => {
    const a = car({ options: [bs("494"), bs("610")], price: 58000 });
    const b = car({ options: [bs("494"), bs("610"), bs("688")], price: 62000 });
    const c = car({ options: [bs("494"), bs("610")], price: 54000 });
    const d = car({ options: [], price: 40000 });
    const e = car({ options: [bs("494")], price: 45000 });
    const { matches, nearMisses } = matchAll(
      [a, b, c, d, e],
      spec({ mustHave: ["494", "610"], niceToHave: ["688"], maxMissing: 2 }),
      catalog,
    );
    expect(matches.map((m) => m.listingId)).toEqual([b.listingId, c.listingId, a.listingId]);
    expect(nearMisses.map((m) => m.listingId)).toEqual([e.listingId, d.listingId]);
  });
});

describe("certainty", () => {
  it("ranks build-sheet matches above seller-mentioned ones at the same score", () => {
    const likelyCheap = car({ options: [txt("610")], price: 40000 });
    const confirmed = car({ options: [bs("610")], price: 45000 });
    const { matches } = matchAll([likelyCheap, confirmed], spec({ mustHave: ["610"] }), catalog);
    expect(matches.map((m) => m.listingId)).toEqual([confirmed.listingId, likelyCheap.listingId]);
  });
});

describe("distance", () => {
  it("Belfast to Derry is about 64 miles as the crow flies", () => {
    const d = distanceMiles({ lat: 54.5973, lng: -5.9301 }, { lat: 54.9966, lng: -7.3086 });
    expect(d).toBeGreaterThan(60);
    expect(d).toBeLessThan(68);
  });
});
