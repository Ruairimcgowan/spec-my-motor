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

describe("makes we don't list yet", () => {
  it("searches for the asked-for make (finding nothing) instead of silently showing others", () => {
    const { spec, unmatched } = parseQueryRules(
      "porsche taycan with burmester audio, passenger display, adaptive suspension and HUD",
      { catalog },
    );
    expect(spec.make).toBe("Porsche");
    // Features still count, so a saved search can alert when one is listed.
    expect(spec.mustHave).toEqual(
      expect.arrayContaining(["feature:head_up_display", "feature:adaptive_suspension"]),
    );
    expect(spec.mustHave.every((r) => r.startsWith("feature:"))).toBe(true);
    expect(unmatched).toEqual(["burmester audio", "passenger display"]);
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
