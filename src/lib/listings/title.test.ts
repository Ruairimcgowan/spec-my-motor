import { describe, expect, it } from "vitest";
import { composeTitle } from "./index";

describe("composeTitle", () => {
  it("doesn't repeat the model or trim", () => {
    expect(
      composeTitle({
        year: 2022,
        make: "BMW",
        model: "M3",
        variant: "M3 Competition xDrive",
        trim: "Competition",
        body: "Saloon",
      }),
    ).toBe("2022 BMW M3 Competition xDrive");
    expect(
      composeTitle({
        year: 2021,
        make: "BMW",
        model: "3 Series",
        variant: "330e",
        trim: "M Sport",
      }),
    ).toBe("2021 BMW 3 Series 330e M Sport");
    expect(
      composeTitle({
        year: 2021,
        make: "Audi",
        model: "A4",
        variant: "40 TDI quattro",
        trim: "S line",
        body: "Avant",
      }),
    ).toBe("2021 Audi A4 40 TDI quattro S line Avant");
    expect(composeTitle({ make: "BMW", model: "M3" })).toBe("BMW M3");
  });
});
