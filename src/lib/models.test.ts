import { describe, expect, it } from "vitest";
import { couldBeSameCar, identify, modelsIn } from "./models";

const id = (model: string, rest: object = {}, make = "BMW", text = "") => {
  const {
    model: m,
    variant,
    body,
    generation,
  } = identify<Parameters<typeof identify>[0]>({ make, model, ...rest }, text);
  return { model: m, variant, body, generation };
};

describe("identify", () => {
  it("gives the same car the same model name however it's written", () => {
    expect(id("M3 Competition")).toMatchObject({ model: "M3", variant: "M3 Competition" });
    expect(id("3 Series", { variant: "M3 Competition" }).model).toBe("M3");
    expect(id("3 SERIES").model).toBe("3 Series");
    expect(id("320d")).toMatchObject({ model: "3 Series", variant: "320d" });
    expect(id("M340i xDrive").model).toBe("3 Series");
    expect(id("X3 M40i").model).toBe("X3");
    expect(id("A4 Avant", {}, "Audi")).toMatchObject({ model: "A4", body: "Avant" });
    expect(id("A4", { variant: "S4 TDI" }, "Audi").model).toBe("S4");
    expect(id("A4 Allroad", {}, "Audi").model).toBe("A4 Allroad");
    expect(id("C 220 d AMG Line", {}, "Mercedes-Benz").model).toBe("C-Class");
    expect(id("GLC 220 d", {}, "Mercedes-Benz").model).toBe("GLC 220 d");
    expect(id("Focus ST", {}, "Ford").model).toBe("Focus ST");
  });

  it("works out the generation only when it's certain", () => {
    expect(id("M3", { modelYear: 2022 }).generation).toBe("G80");
    expect(id("M3", { modelYear: 2017 }).generation).toBe("F80");
    expect(id("3 Series", { modelYear: 2021 }).generation).toBe("G20");
    expect(id("3 Series", { modelYear: 2019 }).generation).toBeNull(); // F30 or G20
    expect(id("3 Series", { modelYear: 2019 }, "BMW", "G20 320d M Sport").generation).toBe("G20");
    expect(id("A4", { firstRegistered: "2020-03-01" }, "Audi").generation).toBe("B9");
    expect(id("C-Class", { modelYear: 2018 }, "Mercedes-Benz").generation).toBe("W205");
    expect(id("C-Class", { modelYear: 2021 }, "Mercedes-Benz").generation).toBeNull();
    expect(id("Taycan", { modelYear: 2021 }, "Porsche").generation).toBe("J1");
    expect(id("M3", { modelYear: 2022, generation: "G80" }).generation).toBe("G80");
  });
});

describe("modelsIn", () => {
  it("finds models without counting the same words twice", () => {
    const names = (s: string, make?: string) => modelsIn(s, make).map((m) => m.model);
    expect(names("bmw m4 or x5")).toEqual(["M4", "X5"]);
    expect(names("audi sq5", "Audi")).toEqual(["SQ5"]);
    expect(names("rs4 avant")).toEqual(["RS4"]);
    expect(names("m sport with heated seats")).toEqual([]);
  });
});

describe("couldBeSameCar", () => {
  it("only objects to clear contradictions", () => {
    const bmw = (model: string, modelYear: number | null = null) => ({
      make: "BMW",
      model,
      modelYear,
    });
    expect(couldBeSameCar(bmw("3 Series", 2020), bmw("3 Series", 2021))).toBe(true);
    expect(couldBeSameCar(bmw("3 Series"), bmw("M3 Competition"))).toBe(true);
    expect(couldBeSameCar(bmw("3 Series", 2020), bmw("X5", 2020))).toBe(false);
    expect(couldBeSameCar(bmw("M3", 2015), bmw("M3", 2023))).toBe(false);
    expect(couldBeSameCar(bmw("M3"), { make: "Audi", model: "S4" })).toBe(false);
  });
});
