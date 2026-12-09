import { describe, expect, it } from "vitest";
import { catalogSeed } from "@/seed/catalog";
import { NL_FIXTURES } from "../../../tests/fixtures/nl-queries";
import { parseQueryRules } from "./rules";

const catalog = catalogSeed.map((c) => ({
  make: c.make,
  code: c.code,
  name: c.name,
  category: c.category,
  isPack: c.isPack ?? false,
  packContents: c.packContents ?? [],
  appliesTo: c.appliesTo ?? [],
  exclusiveGroup: c.exclusiveGroup ?? null,
  feature: c.feature ?? null,
}));

describe("plain-English search (rule-based parser)", () => {
  it.each(NL_FIXTURES.map((f) => [f.text, f] as const))("%s", (_text, f) => {
    const { spec, unmatched } = parseQueryRules(f.text, { catalog });
    const { town, ...expected } = f.spec;
    for (const [k, v] of Object.entries(expected)) {
      const actual = (spec as Record<string, unknown>)[k];
      if (Array.isArray(v))
        expect([...((actual as unknown[]) ?? [])].sort(), k).toEqual([...v].sort());
      else expect(actual, k).toEqual(v);
    }
    if (town) expect(spec.location?.label).toBe(town);
    for (const k of f.absent ?? []) expect(spec[k], `${k} should be unset`).toBeUndefined();
    if (f.unmatched) expect(unmatched).toEqual(f.unmatched);
  });
});

describe("Porsche Taycan", () => {
  it("understands Taycan-specific options", () => {
    const { spec, unmatched } = parseQueryRules(
      "porsche taycan with burmester audio, passenger display, adaptive suspension and HUD",
      { catalog },
    );
    expect(spec).toMatchObject({ make: "Porsche", models: ["Taycan"] });
    // "Adaptive suspension" on a Taycan is its adaptive air suspension (1BK).
    expect(spec.mustHave.sort()).toEqual(["1BK", "9VJ", "JH1", "KS1"]);
    expect(unmatched).toEqual([]);
  });

  it("reads Sport Turismo and Cross Turismo as bodies", () => {
    const body = (t: string) => parseQueryRules(t, { catalog }).spec.bodies;
    expect(body("Taycan Cross Turismo with air suspension")).toEqual(["Cross Turismo"]);
    expect(body("taycan sport turismo")).toEqual(["Sport Turismo"]);
  });
});

describe("generic requests (no make)", () => {
  it("reads 'premium sound system' as the cross-brand feature", () => {
    const { spec, unmatched } = parseQueryRules("an estate with a premium sound system", {
      catalog,
    });
    expect(spec.make).toBeUndefined();
    expect(spec.mustHave).toEqual(["feature:premium_audio"]);
    expect(unmatched).toEqual([]);
  });
});

describe("Mercedes-Benz C-Class", () => {
  it("understands a C 220 d search with Mercedes options", () => {
    const { spec, unmatched } = parseQueryRules(
      "polar white c220d with burmester, panoramic roof and keyless go",
      { catalog },
    );
    expect(spec).toMatchObject({
      make: "Mercedes-Benz",
      models: ["C-Class"],
      fuels: ["Diesel"],
      paintCodes: ["149U"],
    });
    expect(spec.mustHave.sort()).toEqual(["413", "810", "889"]);
    expect(unmatched).toEqual([]);
  });
});

describe("makes we don't list yet", () => {
  it("searches for the asked-for make (finding nothing) instead of silently showing others", () => {
    const { spec, unmatched } = parseQueryRules(
      "volvo xc90 with premium sound, passenger display, massage seats and HUD",
      { catalog },
    );
    expect(spec.make).toBe("Volvo");
    // Features still count, so a saved search can alert when one is listed.
    expect(spec.mustHave.sort()).toEqual([
      "feature:head_up_display",
      "feature:passenger_display",
      "feature:premium_audio",
    ]);
    expect(unmatched).toEqual(["massage seats"]);
  });

  it("recognises common spellings", () => {
    const make = (t: string) => parseQueryRules(t, { catalog }).spec.make;
    expect(make("AMG C63 with a panoramic roof")).toBe("Mercedes-Benz");
    expect(make("VW Golf R estate")).toBe("Volkswagen");
    expect(make("Range Rover Sport with heated seats")).toBe("Land Rover");
  });

  it("doesn't mistake options for makes", () => {
    expect(parseQueryRules("anything with a heated seat", { catalog }).spec.make).toBeUndefined();
    expect(parseQueryRules("BMW M3 with heated seat", { catalog }).spec.make).toBe("BMW");
  });
});
