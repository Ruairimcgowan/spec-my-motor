import { describe, expect, it } from "vitest";
import {
  codesFromBuildSheet,
  mileageIn,
  parseAdvert,
  priceIn,
  registrationIn,
  removeContactDetails,
} from "./parse";

describe("reading a pasted advert", () => {
  it("reads a dealer-style page with menu text around it", () => {
    const p = parseAdvert(`Back to results
Save
BMW M3 3.0 BiTurbo Competition Touring xDrive
£68,995
Was £70,495
£1,102 per month
2023 (73 reg)
Estate
14,250 miles
Automatic
Petrol
Reg: KX73 ABC
Finished in Isle of Man Green with carbon bucket seats, electric seats and head-up display.`);
    expect(p).toMatchObject({
      make: "BMW",
      model: "M3",
      generation: "G80",
      body: "Touring",
      modelYear: 2023,
      price: 68995,
      mileage: 14250,
      transmission: "Automatic",
      fuel: "Petrol",
      vrm: "KX73ABC",
    });
    expect(p.title).toBe("BMW M3 3.0 BiTurbo Competition Touring xDrive");
  });

  it("reads a short private-sale post", () => {
    const p = parseAdvert(
      "2019 Audi A4 avant 2.0 tdi s line black edition. 62k miles, full history. £15k ono. NKZ 4410",
    );
    expect(p).toMatchObject({
      make: "Audi",
      model: "A4",
      generation: "B9",
      body: "Avant",
      modelYear: 2019,
      price: 15000,
      mileage: 62000,
      vrm: "NKZ4410",
    });
  });

  it("reads a badge-only Mercedes and an electric Porsche", () => {
    expect(parseAdvert("Mercedes C 220 d AMG Line 2018 £17,950 48,000 miles diesel")).toMatchObject(
      {
        make: "Mercedes-Benz",
        model: "C-Class",
        generation: "W205",
        fuel: "Diesel",
        price: 17950,
      },
    );
    expect(parseAdvert("Porsche Taycan 4S 2021\n£52,000\nElectric\n30,000 miles")).toMatchObject({
      make: "Porsche",
      model: "Taycan",
      generation: "J1",
      fuel: "Electric",
    });
  });

  it("doesn't take electric seats to mean an electric car", () => {
    expect(parseAdvert("BMW M3 2022, electric seats, £50,000").fuel).toBeNull();
  });

  it("finds the asking price, not payments, deposits or old prices", () => {
    expect(priceIn("£399 per month, £2,000 deposit. Was £31,000 now £29,500")).toBe(29500);
    expect(priceIn("Deposit £1,500. £24995")).toBe(24995);
    expect(priceIn("over £9,000 of extras, asking £41.5k")).toBe(41500);
    expect(priceIn("PM for price")).toBeNull();
  });

  it("finds the mileage, not ranges or distances", () => {
    expect(mileageIn("30 miles away. 250 mile range. 41,200 miles")).toBe(41200);
    expect(mileageIn("only 9k miles from new")).toBe(9000);
    expect(mileageIn("Mileage: 55000")).toBe(55000);
  });

  it("only takes real-looking registrations", () => {
    expect(registrationIn("BMW M3 with ACC 2022")).toBeNull();
    expect(registrationIn("plate AB12 CDE")).toBe("AB12CDE");
  });

  it("removes contact details", () => {
    const t = removeContactDetails(
      "Call Sam 07700 900123 or +44 7700 900123 / 028 9012 3456, sam@example.com, BT1 5GS. £24,995, 41,200 miles, KX73 ABC",
    );
    expect(t).not.toMatch(/7700|9012|example|BT1 5GS/);
    expect(t).toContain("£24,995, 41,200 miles, KX73 ABC");
  });
});

describe("reading a pasted build sheet", () => {
  const known = (c: string) => (["610", "688", "48C", "WB3"].includes(c) ? c : undefined);
  it("reads the ways BMW and Audi codes get written, and reports the rest", () => {
    expect(
      codesFromBuildSheet("S0610 Head-up display\nS688A HK\n48C\nWB3 2022 S0ABC 9ZZ", known),
    ).toEqual({
      codes: ["610", "688", "48C", "WB3"],
      unknown: ["S0ABC", "9ZZ"],
    });
  });
});
