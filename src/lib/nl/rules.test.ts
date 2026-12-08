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
