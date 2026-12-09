import { describe, expect, it } from "vitest";
import { catalogSeed } from "./catalog";
import { OPTION_ALTERNATIVES } from "./alternatives";
import { OPTION_DESCRIPTIONS } from "./descriptions";

describe("option descriptions", () => {
  it("describes every option except paints", () => {
    const missing = catalogSeed
      .filter((c) => c.category !== "paint" && !OPTION_DESCRIPTIONS[`${c.make}:${c.code}`])
      .map((c) => `${c.make}:${c.code} ${c.name}`);
    expect(missing).toEqual([]);
  });

  it("has no descriptions for codes that aren't in the catalogue", () => {
    const keys = new Set(catalogSeed.map((c) => `${c.make}:${c.code}`));
    expect(Object.keys(OPTION_DESCRIPTIONS).filter((k) => !keys.has(k))).toEqual([]);
  });
});

describe("option alternatives", () => {
  it("only names options in the catalogue, with positive ranks", () => {
    const keys = new Set(catalogSeed.map((c) => `${c.make}:${c.code}`));
    for (const [k, [, rank]] of Object.entries(OPTION_ALTERNATIVES)) {
      expect(keys.has(k), k).toBe(true);
      expect(rank, k).toBeGreaterThan(0);
    }
  });
});
