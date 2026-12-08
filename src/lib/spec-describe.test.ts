import { describe, expect, it } from "vitest";
import { CatalogIndex } from "./matching/catalog";
import type { CatalogOption } from "./matching";
import { parseSpec } from "./spec";
import { specChips } from "./spec-describe";

const opt = (code: string, name: string, category = "comfort"): CatalogOption =>
  ({
    make: "BMW",
    code,
    name,
    category,
    isPack: false,
    packContents: [],
    feature: null,
    appliesTo: [],
  }) as unknown as CatalogOption;

const catalog = new CatalogIndex([
  opt("610", "Head-up display"),
  opt("475", "Black Sapphire", "paint"),
]);

describe("specChips", () => {
  const spec = parseSpec({
    make: "BMW",
    models: ["M3"],
    priceMax: 70000,
    paintCodes: ["475"],
    mustHave: ["610"],
    niceToHave: ["feature:heated_seats"],
  });
  const chips = specChips(spec, catalog);

  it("lists every criterion with a readable label", () => {
    expect(chips.map((c) => c.label)).toEqual([
      "BMW",
      "M3",
      "Under £70,000",
      "Black Sapphire",
      "Head-up display",
      expect.stringMatching(/heated seats/i),
    ]);
  });

  it("removes exactly one criterion", () => {
    const hud = chips.find((c) => c.id === "must-610")!;
    expect(hud.without.mustHave).toEqual([]);
    expect(hud.without.paintCodes).toEqual(["475"]);
    const price = chips.find((c) => c.id === "price")!;
    expect(price.without.priceMax).toBeUndefined();
    expect(price.without.models).toEqual(["M3"]);
  });

  it("removing the make also removes its models", () => {
    const make = chips.find((c) => c.id === "make")!;
    expect(make.without.make).toBeUndefined();
    expect(make.without.models).toBeUndefined();
  });

  it("moves options between must-have and nice-to-have", () => {
    const hud = chips.find((c) => c.id === "must-610")!;
    expect(hud.toggled?.mustHave).toEqual([]);
    expect(hud.toggled?.niceToHave).toEqual(["feature:heated_seats", "610"]);
  });
});
