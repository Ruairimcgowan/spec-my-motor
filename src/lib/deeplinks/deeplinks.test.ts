import { describe, expect, it } from "vitest";
import { parseSpec } from "@/lib/spec";
import { deepLinksFor, isAllowedDeepLink } from ".";

describe("deep links", () => {
  it("builds an Auto Trader NI search for make, model and budget", () => {
    const [at] = deepLinksFor(
      parseSpec({ make: "BMW", models: ["3 Series"], priceMax: 30000, yearMin: 2021 }),
    );
    expect(at.url).toBe(
      "https://www.autotrader.co.uk/cars/used/northern-ireland/bmw/3-series?price-to=30000&year-from=2021",
    );
  });

  it("falls back to make-only or all cars", () => {
    expect(deepLinksFor(parseSpec({ make: "Audi" }))[0].url).toBe(
      "https://www.autotrader.co.uk/cars/used/northern-ireland/audi",
    );
    expect(deepLinksFor(parseSpec({}))[0].url).toBe(
      "https://www.autotrader.co.uk/cars/used/northern-ireland",
    );
  });

  it("only allows redirects to known sites over https", () => {
    expect(isAllowedDeepLink("https://www.autotrader.co.uk/cars/used")).toBe(true);
    expect(isAllowedDeepLink("https://evil.example.com/")).toBe(false);
    expect(isAllowedDeepLink("http://www.autotrader.co.uk/")).toBe(false);
    expect(isAllowedDeepLink("javascript:alert(1)")).toBe(false);
  });
});
