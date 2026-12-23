import { describe, expect, it } from "vitest";
import { catalogSeed } from "@/seed/catalog";
import { featureLabel } from "@/lib/matching/catalog";
import { parseSpec } from "@/lib/spec";
import { HOME_EXAMPLES } from "./examples";

/** The distinctive words of a catalogue name: "Isle of Man Green metallic" → isle, man, green. */
const words = (name: string) =>
  name
    .toLowerCase()
    .replace(/\(.*?\)|metallic|non-metallic|pearl effect|\bii\b|\b(of|and|the|with|m)\b/g, " ")
    .split(/[^a-z0-9&]+/)
    .filter((w) => w.length > 1);

describe("home page examples", () => {
  it.each(HOME_EXAMPLES.map((e) => [e.label, e.spec] as const))(
    "%s searches for what it says",
    (label, input) => {
      const spec = parseSpec(input);
      const text = label.toLowerCase();
      const refs = [...(spec.paintCodes ?? []), ...spec.mustHave, ...spec.niceToHave];
      for (const ref of refs) {
        if (ref.startsWith("feature:")) {
          // "heated steering wheel" → the label must mention heated and wheel.
          const key = words(featureLabel(ref.slice(8))).filter((w) => w !== "steering");
          expect(
            key.every((w) => text.includes(w)),
            `${ref} in "${label}"`,
          ).toBe(true);
          continue;
        }
        const entry = catalogSeed.find((o) => o.make === spec.make && o.code === ref);
        expect(entry, `${spec.make} ${ref} is in the catalogue`).toBeDefined();
        // At least one distinctive word of the option's name appears in the label
        // (a label saying "Isle of Man Green" must not search for Brooklyn Grey).
        const hits = words(entry!.name).filter((w) => text.includes(w));
        expect(hits.length, `"${entry!.name}" (${ref}) in "${label}"`).toBeGreaterThan(0);
      }
    },
  );
});
