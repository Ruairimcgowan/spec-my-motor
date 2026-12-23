import { describe, expect, it } from "vitest";
import {
  allowedWant,
  dropCovered,
  effectiveWant,
  expandPackRefs,
  featureIncludes,
  includedFloors,
  optionIncludes,
  packWant,
  setPackWant,
  type PackLike,
} from "./packs";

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

describe("options included with other options", () => {
  // Active Parking Assist includes the sensors; a made-up "Parking Assist Pro" includes it.
  const includes = new Map([
    ["235", ["220"]],
    ["PRO", ["235"]],
  ]);

  it("greys out what a must-have includes, through chains", () => {
    const floors = includedFloors(includes, { PRO: "must" });
    expect(floors.get("235")).toEqual({ want: "must", by: ["PRO"] });
    expect(floors.get("220")).toEqual({ want: "must", by: ["235"] });
    expect(effectiveWant("220", {}, floors)).toBe("must");
    expect(allowedWant("nice", floors.get("220"))).toBe(false);
  });

  it("lets an option included with a nice-to-have still be made a must", () => {
    const floors = includedFloors(includes, { "235": "nice" });
    expect(floors.get("220")?.want).toBe("nice");
    expect(allowedWant("any", floors.get("220"))).toBe(false);
    expect(allowedWant("must", floors.get("220"))).toBe(true);
    expect(effectiveWant("220", { "220": "must" }, floors)).toBe("must");
  });

  it("puts nothing on options when what includes them isn't chosen", () => {
    expect(includedFloors(includes, { "220": "must" }).size).toBe(0);
  });

  it("drops settings that are already covered, and keeps ones that ask for more", () => {
    expect(dropCovered(includes, { "235": "must", "220": "must" })).toEqual({ "235": "must" });
    expect(dropCovered(includes, { "235": "nice", "220": "must" })).toEqual({
      "235": "nice",
      "220": "must",
    });
  });

  it("reads includes from ordinary options, not packs", () => {
    expect(
      optionIncludes([
        { code: "235", isPack: false, packContents: ["220"] },
        { code: "220", isPack: false, packContents: [] },
        tech,
      ]),
    ).toEqual(new Map([["235", ["220"]]]));
  });

  it("links features only when every option with one includes the other", () => {
    const o = (
      make: string,
      code: string,
      feature: string | null,
      packContents: string[] = [],
    ) => ({
      make,
      code,
      feature,
      packContents,
      isPack: false,
    });
    const catalog = [
      o("Mercedes-Benz", "235", "parking_assistant", ["220"]),
      o("Mercedes-Benz", "220", "parking_sensors_front_rear"),
      o("BMW", "5DN", "parking_assistant", ["508", "3AG"]),
      o("BMW", "508", "parking_sensors_front_rear"),
      o("BMW", "3AG", "reversing_camera"),
    ];
    expect(featureIncludes(catalog)).toEqual(
      new Map([["feature:parking_assistant", ["feature:parking_sensors_front_rear"]]]),
    );
    // One self-parking option without sensors breaks the link.
    expect(featureIncludes([...catalog, o("Audi", "7X5", "parking_assistant")]).size).toBe(0);
  });
});
