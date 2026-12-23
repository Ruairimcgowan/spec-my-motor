import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  feedMappingSchema,
  mapRecord,
  parseMileage,
  parseMoney,
  parseStatus,
  parseUkDate,
  splitList,
} from "./mapping";
import { parseCsv, parseJson, parseXml, sniffFeedType } from "./parse";

const sample = (f: string) => readFileSync(`samples/feeds/${f}`, "utf8");
const defaults = feedMappingSchema.parse({});

describe("feed parsing", () => {
  it("parses CSV with quotes, commas and newlines inside fields", () => {
    const rows = parseCsv('A,B,C\r\n1,"two, 2","line\nbreak"\n"say ""hi""",,x\n\n');
    expect(rows).toEqual([
      { A: "1", B: "two, 2", C: "line\nbreak" },
      { A: 'say "hi"', B: "", C: "x" },
    ]);
  });

  it("maps the sample CSV with common column names", () => {
    const [first] = parseCsv(sample("demo-stock.csv")).map((r) => mapRecord(r, defaults));
    expect(first).toMatchObject({
      sourceRef: "KP-1041",
      vrm: "NKZ 4410",
      vin: "WBA00000000FEED01",
      make: "BMW",
      model: "M3",
      variant: "Competition xDrive",
      price: "£68,995",
      mileage: "9,800",
      firstRegistered: "14/03/2023",
    });
    expect(splitList(first.photos)).toHaveLength(2);
  });

  it("parses the sample XML, including repeated image elements", () => {
    const rows = parseXml(sample("demo-stock.xml"));
    expect(rows).toHaveLength(2);
    const car = mapRecord(rows[0], defaults);
    expect(car).toMatchObject({ sourceRef: "KP-2001", vrm: "SKZ 9081", price: "72995" });
    expect(splitList(car.photos)).toEqual([
      "https://example.com/photos/kp-2001-1.jpg",
      "https://example.com/photos/kp-2001-2.jpg",
    ]);
  });

  it("parses the sample JSON", () => {
    const [car] = parseJson(sample("demo-stock.json")).map((r) => mapRecord(r, defaults));
    expect(car).toMatchObject({ sourceRef: "KP-3001", make: "BMW", year: "2023", price: "41995" });
  });

  it("uses an explicit field mapping and list path", () => {
    const xml = `<feed><cars><car><ref>Z1</ref><cost>9995</cost><mfr>Audi</mfr><range>A4</range></car></cars></feed>`;
    const mapping = feedMappingSchema.parse({
      listPath: "feed.cars.car",
      fields: { sourceRef: "ref", price: "cost", make: "mfr", model: "range" },
    });
    const rows = parseXml(xml, mapping.listPath);
    expect(mapRecord(rows[0], mapping)).toMatchObject({
      sourceRef: "Z1",
      price: "9995",
      make: "Audi",
      model: "A4",
    });
  });

  it("parses money and UK dates", () => {
    expect(parseMoney("£23,995")).toBe(23995);
    expect(parseMoney("23995.00")).toBe(23995);
    expect(parseMoney("POA")).toBeNull();
    expect(parseUkDate("01/03/2021")).toBe("2021-03-01");
    expect(parseUkDate("2021-3-1")).toBe("2021-03-01");
    expect(parseUkDate("March")).toBeNull();
  });

  it("parses mileage however it's written", () => {
    expect(parseMileage("45,000 miles")).toBe(45000);
    expect(parseMileage("45k")).toBe(45000);
    expect(parseMileage("45.5k miles")).toBe(45500);
    expect(parseMileage("30,000 km")).toBe(18641);
    expect(parseMileage("0")).toBe(0);
    expect(parseMileage("n/a")).toBeNull();
  });

  it("understands sold and reserved", () => {
    const status = (rec: Record<string, string>) => parseStatus(mapRecord(rec, defaults).status);
    expect(status({ Status: "Sold STC" })).toBe("sold");
    expect(status({ Sold: "Yes" })).toBe("sold");
    expect(status({ Sold: "No" })).toBe("live");
    expect(status({ Availability: "Yes" })).toBe("live");
    expect(status({ Status: "Reserved" })).toBe("removed");
    expect(status({ Status: "Under Offer" })).toBe("removed");
    expect(status({ Status: "Unsold" })).toBe("live");
    expect(status({ Status: "In stock" })).toBe("live");
  });

  it("sniffs the feed type", () => {
    expect(sniffFeedType("<x/>")).toBe("xml");
    expect(sniffFeedType("[{}]")).toBe("json");
    expect(sniffFeedType("a,b")).toBe("csv");
    expect(sniffFeedType("whatever", "stock.json")).toBe("json");
  });
});
