import { describe, expect, it } from "vitest";
import { catalogSeed } from "@/seed/catalog";
import { extractOptionsFromText } from "./text-options";

const catalog = catalogSeed.map((c) => ({
  make: c.make,
  code: c.code,
  name: c.name,
  category: c.category,
  appliesTo: c.appliesTo ?? [],
}));
const codes = (text: string, car: Parameters<typeof extractOptionsFromText>[2]) =>
  extractOptionsFromText(text, catalog, car)
    .map((o) => o.code)
    .sort();

describe("extractOptionsFromText", () => {
  const m3 = { make: "BMW", generation: "G80", modelYear: 2023 };

  it("finds options written the way dealers write them", () => {
    expect(
      codes(
        "Stunning M3 Comp in Black Sapphire. Carbon buckets, HUD, Harman/Kardon, heated seats.",
        m3,
      ),
    ).toEqual(["475", "48C", "494", "610", "688"].sort());
  });

  it("finds exact catalogue names (as in the demo descriptions)", () => {
    expect(codes("Highlights: Head-Up Display, M Carbon bucket seats.", m3)).toEqual(
      ["48C", "610"].sort(),
    );
  });

  it("prefers the longest phrase", () => {
    const audi = { make: "Audi", generation: "B9", modelYear: 2021 };
    expect(codes("Adaptive cruise control fitted", audi)).toEqual(["8T5"]);
    expect(codes("Cruise control fitted", audi)).toEqual(["8T6"]);
    expect(codes("Driving Assistant Professional", { make: "BMW", generation: "G20" })).toEqual([
      "5AU",
    ]);
  });

  it("skips negated mentions", () => {
    expect(codes("Great spec but no sunroof. Heated seats.", { make: "BMW" })).toEqual(["494"]);
    expect(codes("Supplied without carbon buckets", m3)).toEqual([]);
  });

  it.each([
    ["Non smoker heated seats", ["494"]],
    ["Not many miles, HUD", ["610"]],
    ["Not many miles HUD", ["610"]],
    ["No sunroof or HUD. Heated seats.", ["494"]],
    ["Doesn't have a sunroof", []],
    ["HUD available on request", []],
    ["Sunroof delete", []],
    ["Could be fitted with carbon buckets", []],
    ["Heated seats, available now", ["494"]],
    ["Heated seats available to view today", ["494"]],
    ["No accidents. HUD", ["610"]],
  ])("reads %j the way a person would", (text, want) => {
    expect(codes(text, m3)).toEqual(want);
  });

  it("respects the make and generation", () => {
    // Audi words in a BMW advert aren't Audi codes; bucket seats only exist on the G80.
    expect(codes("Virtual cockpit, bucket seats", { make: "BMW", generation: "G20" })).toEqual([]);
  });

  it("uses the model year where the code depends on it", () => {
    expect(codes("Matrix LED headlights", { make: "Audi", modelYear: 2019 })).toEqual(["8G4"]);
    expect(codes("Matrix LED headlights", { make: "Audi", modelYear: 2021 })).toEqual(["8IY"]);
  });

  it("records evidence and listing-text confidence", () => {
    const [o] = extractOptionsFromText("Fitted with a Harman Kardon stereo", catalog, m3);
    expect(o).toEqual({
      code: "688",
      confidence: 0.7,
      evidence: 'Description mentions "Harman Kardon"',
    });
  });

  it("returns nothing for empty text", () => {
    expect(codes("", m3)).toEqual([]);
  });
});
