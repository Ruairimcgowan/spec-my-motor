import { describe, expect, it } from "vitest";
import { generateListings } from "@/seed/listings";
import { layoutTrimFlow, TRIM_GUIDES, trimCounts, trimGuideFor, trimLadder, trimOf } from "./trims";

describe("trim guides", () => {
  it.each(TRIM_GUIDES.map((g) => [`${g.make} ${g.model}`, g] as const))(
    "%s is one tree: a single entry trim, every 'after' exists, no loops",
    (_name, g) => {
      const names = new Set(g.trims.map((t) => t.name));
      expect(names.size).toBe(g.trims.length);
      expect(g.trims.filter((t) => !t.after)).toHaveLength(1);
      for (const t of g.trims) {
        if (t.after) expect(names.has(t.after), `${t.name} after ${t.after}`).toBe(true);
        // Walking back from any trim reaches the entry trim.
        const seen = new Set<string>();
        for (let c: string | undefined = t.name; c; c = g.trims.find((x) => x.name === c)!.after) {
          expect(seen.has(c), `loop at ${c}`).toBe(false);
          seen.add(c);
        }
      }
    },
  );

  it("lays a branching range out as a flow", () => {
    const { nodes, cols, rows } = layoutTrimFlow(trimGuideFor("Porsche", "Taycan")!);
    const at = (n: string) => nodes.find((x) => x.name === n)!;
    // Taycan → 4 → 4S, which branches into GTS and Turbo → Turbo S → Turbo GT.
    expect([at("Taycan").col, at("4").col, at("4S").col]).toEqual([0, 1, 2]);
    expect(at("GTS")).toMatchObject({ col: 3, row: 0 });
    expect(at("Turbo")).toMatchObject({ col: 3, row: 1 });
    expect(at("Turbo GT")).toMatchObject({ col: 5, row: 1 });
    expect(at("4S").row).toBe(0); // the main line stays straight
    expect({ cols, rows }).toEqual({ cols: 6, rows: 2 });
  });

  it("summarises the main line", () => {
    expect(trimLadder(trimGuideFor("BMW", "3 Series")!)).toEqual([
      "SE",
      "Sport",
      "M Sport",
      "M Sport Pro",
    ]);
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
