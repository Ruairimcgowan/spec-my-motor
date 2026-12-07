import { describe, expect, it } from "vitest";
import { parseSpec } from "./spec";
import { specFromSearchParams, specToSearchParams } from "./spec-url";

const fromQuery = (q: string) => {
  const p: Record<string, string[]> = {};
  new URLSearchParams(q).forEach((v, k) => (p[k] ??= []).push(v));
  return specFromSearchParams(p);
};

describe("spec ⇄ URL", () => {
  it("round-trips a full spec", () => {
    const spec = parseSpec({
      make: "BMW",
      models: ["M3"],
      yearMin: 2021,
      priceMax: 65000,
      mileageMax: 30000,
      location: { lat: 54.5973, lng: -5.9301, label: "Belfast" },
      radiusMiles: 50,
      paintCodes: ["475", "C4P"],
      mustHave: ["48C", "610"],
      niceToHave: ["688"],
      allOptions: true,
      maxMissing: 2,
    });
    const q = specToSearchParams(spec).toString();
    expect(fromQuery(q)).toEqual(spec);
  });

  it("reads human-friendly values like £60,000", () => {
    expect(fromQuery("price_max=%C2%A360%2C000").priceMax).toBe(60000);
  });

  it("accepts comma-separated lists", () => {
    expect(fromQuery("must=494,610").mustHave).toEqual(["494", "610"]);
  });

  it("drops invalid values instead of failing", () => {
    const spec = fromQuery("year_min=abc&must=<script>&must=494&near=99");
    expect(spec.yearMin).toBeUndefined();
    expect(spec.mustHave).toEqual(["494"]);
    expect(spec.maxMissing).toBeUndefined();
  });

  it("ignores unknown towns", () => {
    expect(fromQuery("town=Atlantis&radius=10").location).toBeUndefined();
  });

  it("defaults the radius to 50 miles when a town is given", () => {
    expect(fromQuery("town=Newry").radiusMiles).toBe(50);
  });
});
