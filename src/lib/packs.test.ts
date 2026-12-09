import { describe, expect, it } from "vitest";
import { expandPackRefs, packWant, setPackWant, type PackLike } from "./packs";

const tech: PackLike = { code: "Z0J", isPack: true, packContents: ["610", "688", "6U8"] };
const unknown: PackLike = { code: "WB4", isPack: true, packContents: [] };
const packs = new Map([tech, unknown].map((p) => [p.code, p]));

describe("packs in a search", () => {
  it("setting a pack sets its contents", () => {
    expect(setPackWant(tech, "must", { "494": "nice" })).toEqual({
      "494": "nice",
      "610": "must",
      "688": "must",
      "6U8": "must",
    });
    expect(setPackWant(tech, "any", { "610": "must", "688": "must", "6U8": "must" })).toEqual({
      "610": "any",
      "688": "any",
      "6U8": "any",
    });
  });

  it("a pack's setting follows its contents", () => {
    expect(packWant(tech, { "610": "must", "688": "must", "6U8": "must" })).toEqual({
      want: "must",
      partial: false,
    });
    expect(packWant(tech, { "610": "must", "688": "nice", "6U8": "must" }).want).toBe("nice");
    expect(packWant(tech, { "610": "must" })).toEqual({ want: "any", partial: true });
    expect(packWant(tech, {})).toEqual({ want: "any", partial: false });
  });

  it("keeps packs with unconfirmed contents as the pack", () => {
    expect(setPackWant(unknown, "must", {})).toEqual({ WB4: "must" });
    expect(packWant(unknown, { WB4: "nice" }).want).toBe("nice");
  });

  it("expands pack codes in a saved or typed search", () => {
    expect(
      expandPackRefs({ mustHave: ["Z0J", "494"], niceToHave: ["610", "WB4"] }, (c) => packs.get(c)),
    ).toEqual({ mustHave: ["610", "688", "6U8", "494"], niceToHave: ["WB4"] });
  });
});
