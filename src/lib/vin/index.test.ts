import { describe, expect, it } from "vitest";
import { decodeVinBasic, modelYearFrom } from "./index";

const now = new Date("2026-12-08T12:00:00Z");

describe("free VIN check", () => {
  it("reads a W205 Mercedes C 220 d, right-hand drive", () => {
    expect(decodeVinBasic("WDD2050042R343710", now)).toMatchObject({
      valid: true,
      make: "Mercedes-Benz",
      country: "Germany",
      model: "C-Class",
      generation: "W205",
      body: "Saloon",
      modelCode: "205.004",
      variant: expect.stringContaining("C 220 d"),
      steering: "Right-hand drive",
    });
    // Mercedes VINs carry no model year.
    expect(decodeVinBasic("WDD2050042R343710", now).modelYear).toBeUndefined();
  });

  it("reads Porsche and Audi model codes and model years", () => {
    expect(decodeVinBasic("WP0AA2Y17NSA16785", now)).toMatchObject({
      make: "Porsche",
      model: "Taycan",
      generation: "J1",
      modelYear: 2022,
    });
    expect(decodeVinBasic("WAUZZZ8W5LA012345", now)).toMatchObject({
      make: "Audi",
      model: "A4 / S4 / RS 4",
      generation: "B9",
      modelYear: 2020,
    });
  });

  it("doesn't guess a year or model for European BMWs", () => {
    const bmw = decodeVinBasic("WBA5V71070FH12345", now);
    expect(bmw).toMatchObject({ make: "BMW", modelCode: "5V71" });
    expect(bmw.modelYear).toBeUndefined();
    expect(bmw.model).toBeUndefined();
  });

  it("accepts spaces and lower case, and rejects impossible VINs", () => {
    expect(decodeVinBasic(" wdd 205004 2r343710 ").valid).toBe(true);
    expect(decodeVinBasic("WDD2050042R34371")).toMatchObject({ valid: false });
    expect(decodeVinBasic("WDD2050042R34371O").problem).toMatch(/I, O or Q/);
  });

  it("says when it doesn't know the manufacturer", () => {
    const r = decodeVinBasic("ABC12345678901234");
    expect(r.valid).toBe(true);
    expect(r.make).toBeUndefined();
    expect(r.notes[0]).toMatch(/ABC/);
  });

  it("picks the latest model year in the 30-year cycle", () => {
    expect(modelYearFrom("A", now)).toBe(2010);
    expect(modelYearFrom("T", now)).toBe(2026);
    expect(modelYearFrom("V", now)).toBe(2027);
    expect(modelYearFrom("W", now)).toBe(1998); // 2028 is too far ahead
  });
});
