import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { catalogSeed } from "@/seed/catalog";
import { generateListings } from "@/seed/listings";
import {
  colourFamily,
  pickStockPhoto,
  STOCK_PHOTOS,
  stockPhotoColour,
  type StockPhotoCar,
} from "./index";

const car = (over: Partial<StockPhotoCar>): StockPhotoCar => ({
  id: 1,
  make: "BMW",
  model: "3 Series",
  generation: "G20",
  body: "Saloon",
  modelYear: 2021,
  paintName: "Portimao Blue metallic",
  ...over,
});

describe("colourFamily", () => {
  it.each([
    ["Mineral White metallic", "white"],
    ["Mineral Grey metallic", "dark grey"],
    ["Tanzanite Blue II metallic", "dark blue"],
    ["Portimao Blue metallic", "blue"],
    ["Brooklyn Grey metallic", "light grey"],
    ["Daytona Grey pearl effect", "dark grey"],
    ["Florett Silver metallic", "silver"],
    ["Carbon Black metallic", "black"],
    ["São Paulo Yellow (non-metallic)", "yellow"],
    ["Isle of Man Green metallic", "green"],
  ])("%s → %s", (name, family) => expect(colourFamily(name)).toBe(family));

  it("knows every paint in the catalogue", () => {
    const paints = catalogSeed.filter((o) => o.exclusiveGroup === "paint").map((o) => o.name);
    expect(paints.filter((p) => colourFamily(p) === null)).toEqual([]);
  });

  it("returns null when there's no paint", () => expect(colourFamily(null)).toBeNull());
});

describe("pickStockPhoto", () => {
  it("never shows a different colour family", () => {
    const photo = pickStockPhoto(car({ paintName: "Tanzanite Blue II metallic" }));
    expect(photo?.colour).toBe("dark blue");
  });

  it("prefers the right facelift", () => {
    expect(pickStockPhoto(car({ modelYear: 2020 }))?.years).toEqual([2019, 2022]);
    expect(pickStockPhoto(car({ modelYear: 2024 }))?.years).toEqual([2023, 2099]);
  });

  it("prefers a photo known to be the exact paint", () => {
    const photo = pickStockPhoto(
      car({ model: "M3", generation: "G80", paintName: "Brooklyn Grey metallic" }),
    );
    expect(photo?.paint).toBe("Brooklyn Grey");
    expect(stockPhotoColour(photo!, "Brooklyn Grey metallic")).toBe("in Brooklyn Grey");
  });

  it("prefers the same body over the same model", () => {
    // No silver A4 Avant in the library: a silver A4 saloon beats nothing, but an S4 Avant in
    // the right colour would beat the saloon.
    const photo = pickStockPhoto(
      car({
        make: "Audi",
        model: "S4",
        generation: "B9",
        body: "Avant",
        modelYear: 2022,
        paintName: "Navarra Blue metallic",
      }),
    );
    expect(photo).toMatchObject({ body: "Avant", colour: "dark blue" });
  });

  it("is the same for the same car and spreads equal photos across cars", () => {
    const black = (id: number) =>
      pickStockPhoto(car({ id, model: "M3", generation: "G80", paintName: "Black Sapphire" }));
    expect(black(5)).toBe(black(5));
    expect(new Set([1, 2, 3].map((id) => black(id)?.src)).size).toBe(3);
  });

  it("returns null for an unknown colour or model", () => {
    expect(pickStockPhoto(car({ paintName: "Sunset Orange" }))).toBeNull();
    expect(pickStockPhoto(car({ make: "Mercedes-Benz", generation: "W206" }))).toBeNull();
  });

  it("finds a white pre-facelift C-Class for a Polar White W205", () => {
    const photo = pickStockPhoto(
      car({
        make: "Mercedes-Benz",
        model: "C-Class",
        generation: "W205",
        modelYear: 2018,
        paintName: "Polar White",
      }),
    );
    expect(photo).toMatchObject({ generation: "W205", colour: "white", years: [2014, 2018] });
    expect(stockPhotoColour(photo!, "Polar White")).toBe("in a similar white");
  });

  it("has a matching photo for every demo listing", () => {
    const missing = generateListings()
      .map((l, i) =>
        pickStockPhoto({ id: i + 1, ...l.vehicle, paintName: l.vehicle.paintName }) === null
          ? `${l.vehicle.model} ${l.vehicle.body} ${l.vehicle.paintName}`
          : null,
      )
      .filter(Boolean);
    expect(missing).toEqual([]);
  });
});

describe("the library", () => {
  it("has every file, with a credit and a licence", () => {
    for (const p of STOCK_PHOTOS) {
      expect(existsSync(path.join(process.cwd(), "public", p.src)), p.src).toBe(true);
      expect(p.author && p.licence && p.sourceUrl, p.src).toBeTruthy();
    }
  });
});
