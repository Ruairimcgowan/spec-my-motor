/**
 * 20 plain-English searches and what they should turn into. Used to test the rule-based parser
 * (and, when AI_ENABLED, to sanity-check the AI parser by hand: see scripts/try-nl.ts).
 * `spec` is matched as a subset: fields not listed may be anything.
 */
import type { SearchSpecInput } from "@/lib/spec";

export type NlFixture = {
  text: string;
  spec: Partial<SearchSpecInput> & { town?: string };
  /** Fields that must NOT be set. */
  absent?: (keyof SearchSpecInput)[];
  unmatched?: string[];
};

export const NL_FIXTURES: NlFixture[] = [
  {
    text: "Black Sapphire M3 with carbon buckets, HUD and Harman Kardon under £70k",
    spec: {
      make: "BMW",
      models: ["M3"],
      paintCodes: ["475"],
      mustHave: ["48C", "610", "688"],
      priceMax: 70000,
    },
  },
  {
    text: "Isle of Man Green M3 Competition xDrive, must have carbon bucket seats",
    spec: {
      make: "BMW",
      models: ["M3"],
      paintCodes: ["C4G"],
      drivetrains: ["AWD"],
      mustHave: ["48C"],
    },
  },
  {
    text: "Portimao Blue 330e M Sport with the Technology Pack, heated seats and a sunroof",
    spec: {
      make: "BMW",
      models: ["3 Series"],
      fuels: ["Plug-in hybrid"],
      paintCodes: ["C31"],
      mustHave: ["337", "610", "688", "6U8", "494", "403"], // the Technology Pack means its contents
    },
  },
  {
    text: "Navarra Blue S4 Avant with head-up display and Bang & Olufsen",
    spec: {
      make: "Audi",
      models: ["S4"],
      bodies: ["Avant"],
      paintCodes: ["LX5H"],
      mustHave: ["KS1", "9VS"],
    },
  },
  {
    text: "Audi A4 diesel automatic under 25k, 2020 or newer, near Lisburn",
    spec: {
      make: "Audi",
      models: ["A4"],
      fuels: ["Diesel"],
      transmissions: ["Automatic"],
      priceMax: 25000,
      yearMin: 2020,
      town: "Lisburn",
    },
    absent: ["yearMax"],
  },
  {
    text: "BMW 3 Series touring with all the options",
    spec: { make: "BMW", models: ["3 Series"], bodies: ["Touring"], allOptions: true },
  },
  {
    text: "fully loaded M3 in green",
    spec: { make: "BMW", models: ["M3"], allOptions: true, paintCodes: ["C4G"] },
  },
  {
    text: "a car with heated seats and adaptive cruise",
    spec: { mustHave: ["feature:heated_front_seats", "feature:adaptive_cruise"] },
    absent: ["make"],
  },
  {
    text: "M340i xDrive between £30,000 and £40,000 with Laserlight, ideally a Harman Kardon",
    spec: {
      make: "BMW",
      models: ["3 Series"],
      drivetrains: ["AWD"],
      priceMin: 30000,
      priceMax: 40000,
      mustHave: ["5AZ"],
      niceToHave: ["688"],
    },
  },
  {
    text: "Audi A4 Avant quattro, white, under 40,000 miles",
    spec: {
      make: "Audi",
      models: ["A4"],
      bodies: ["Avant"],
      drivetrains: ["AWD"],
      paintCodes: ["LY9C", "LS9R"],
      mileageMax: 40000,
    },
    absent: ["priceMax"],
  },
  {
    text: "Grey BMW M3 2021-2023 with carbon ceramic brakes",
    spec: { make: "BMW", models: ["M3"], yearMin: 2021, yearMax: 2023, mustHave: ["2NK"] },
  },
  {
    text: "320d M Sport estate with reversing camera and a towbar",
    spec: {
      make: "BMW",
      models: ["3 Series"],
      fuels: ["Diesel"],
      bodies: ["Touring"], // a BMW estate is a Touring
      mustHave: ["337", "3AG"],
    },
    unmatched: ["a towbar"],
  },
  {
    text: "S4 with matrix LED headlights and virtual cockpit, 21 plate or newer",
    spec: { make: "Audi", models: ["S4"], yearMin: 2021, mustHave: ["8IY", "9S8"] },
  },
  {
    text: "Any BMW within 20 miles of Newry under £20k",
    spec: { make: "BMW", priceMax: 20000, town: "Newry", radiusMiles: 20 },
  },
  {
    text: "M3 with adaptive M suspension and M Driver's Package, nice to have shadow line",
    spec: { make: "BMW", models: ["M3"], mustHave: ["2VF", "7ME"], niceToHave: ["760"] },
  },
  {
    text: "Low mileage A4 with panoramic sunroof and heated seats in Daytona Grey",
    spec: {
      make: "Audi",
      models: ["A4"],
      mileageMax: 30000,
      paintCodes: ["LZ7S"],
      mustHave: ["3FU", "4A3"],
    },
  },
  {
    text: "Manual 3 Series petrol",
    spec: { make: "BMW", models: ["3 Series"], transmissions: ["Manual"], fuels: ["Petrol"] },
  },
  {
    text: "Mineral White G20 with Comfort Access, wireless charging and massage seats",
    spec: { make: "BMW", generations: ["G20"], paintCodes: ["A96"], mustHave: ["322", "6NW"] },
    unmatched: ["massage seats"],
  },
  {
    text: "Mythos Black S4 from 2019 with B&O, preferably with the Comfort and Sound Pack",
    spec: {
      make: "Audi",
      models: ["S4"],
      paintCodes: ["LY9T"],
      yearMin: 2019,
      mustHave: ["9VS"],
      niceToHave: ["4I3"], // the pack's other item, B&O, is already a must-have
    },
  },
  {
    text: "Toronto Red M3 near Belfast",
    spec: { make: "BMW", models: ["M3"], paintCodes: ["C3G"], town: "Belfast", mustHave: [] },
    absent: ["priceMax", "yearMin"],
  },
];
