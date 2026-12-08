import { describe, expect, it } from "vitest";
import { generateListings } from "@/seed/listings";
import { TRIM_GUIDES, trimCounts, trimGuideFor, trimOf } from "./trims";

describe("trim guides", () => {
  it("keeps every trim on the map", () => {
    for (const g of TRIM_GUIDES)
      for (const t of g.trims) {
        expect(t.level, `${g.model} ${t.name}`).toBeGreaterThanOrEqual(1);
        expect(t.level, `${g.model} ${t.name}`).toBeLessThanOrEqual(5);
        expect(Math.abs(t.character), `${g.model} ${t.name}`).toBeLessThanOrEqual(2);
      }
  });

  it("puts variants in the most specific trim", () => {
    const taycan = trimGuideFor("Porsche", "Taycan")!;
    expect(trimOf(taycan, { variant: "Turbo S", trim: "Turbo S" })?.name).toBe("Turbo S");
    expect(trimOf(taycan, { variant: "4S", trim: "4S" })?.name).toBe("4S");
    const m3 = trimGuideFor("BMW", "M3")!;
    expect(trimOf(m3, { variant: "M3 Competition xDrive", trim: "Competition" })?.name).toBe(
      "Competition xDrive",
    );
    const g20 = trimGuideFor("BMW", "3 Series")!;
    expect(trimOf(g20, { variant: "M340i xDrive", trim: "M Sport" })?.name).toBe("M340i / M340d");
    expect(trimOf(g20, { variant: "320d", trim: "M Sport" })?.name).toBe("M Sport");
  });

  it("places every demo car in a trim of its model's guide", () => {
    const lost = generateListings()
      .map((l) => l.vehicle)
      .filter((v) => {
        const g = trimGuideFor(v.make, v.model);
        return !g || !trimOf(g, v);
      })
      .map((v) => `${v.model} ${v.variant} ${v.trim}`);
    expect(lost).toEqual([]);
  });

  it("counts cars per trim", () => {
    const a4 = trimGuideFor("Audi", "A4")!;
    expect(
      trimCounts(a4, [
        { variant: "40 TDI quattro", trim: "S line" },
        { variant: "35 TFSI", trim: "S line" },
        { variant: "35 TFSI", trim: "Sport" },
      ]),
    ).toEqual({ "S line": 2, Sport: 1 });
  });
});
