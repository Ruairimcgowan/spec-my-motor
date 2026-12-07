/**
 * Demo dealers. Names are fictional (no real dealer has consented yet), placed in real NI towns
 * with postcode districts and approximate town-centre coordinates so distance search works.
 * Phone numbers are from Ofcom's range reserved for TV/film drama (028 9649 6xxx), so they
 * can never reach a real person. They are flagged `isDemo` and shown with a "Demo" badge in the UI.
 */
export type DealerSeed = {
  slug: string;
  name: string;
  town: string;
  postcode: string;
  lat: number;
  lng: number;
  phone: string;
};

export const dealerSeed: DealerSeed[] = [
  {
    slug: "kestrel-prestige-belfast",
    name: "Kestrel Prestige Cars",
    town: "Belfast",
    postcode: "BT3",
    lat: 54.6105,
    lng: -5.9125,
    phone: "028 9649 6001",
  },
  {
    slug: "larchfield-autos-lisburn",
    name: "Larchfield Autos",
    town: "Lisburn",
    postcode: "BT28",
    lat: 54.5162,
    lng: -6.058,
    phone: "028 9649 6002",
  },
  {
    slug: "ravensdale-car-co-newry",
    name: "Ravensdale Car Co.",
    town: "Newry",
    postcode: "BT35",
    lat: 54.1751,
    lng: -6.3402,
    phone: "028 9649 6003",
  },
  {
    slug: "silverbirch-motor-house-ballymena",
    name: "Silverbirch Motor House",
    town: "Ballymena",
    postcode: "BT43",
    lat: 54.8636,
    lng: -6.2763,
    phone: "028 9649 6004",
  },
  {
    slug: "whinstone-performance-coleraine",
    name: "Whinstone Performance",
    town: "Coleraine",
    postcode: "BT52",
    lat: 55.1325,
    lng: -6.6646,
    phone: "028 9649 6005",
  },
  {
    slug: "bramblewood-motors-derry",
    name: "Bramblewood Motors",
    town: "Derry~Londonderry",
    postcode: "BT48",
    lat: 54.9966,
    lng: -7.3086,
    phone: "028 9649 6006",
  },
  {
    slug: "loughshore-premium-craigavon",
    name: "Loughshore Premium",
    town: "Craigavon",
    postcode: "BT63",
    lat: 54.4471,
    lng: -6.387,
    phone: "028 9649 6007",
  },
  {
    slug: "fernhill-cars-enniskillen",
    name: "Fernhill Cars",
    town: "Enniskillen",
    postcode: "BT74",
    lat: 54.3438,
    lng: -7.6315,
    phone: "028 9649 6008",
  },
  {
    slug: "harbourview-autos-bangor",
    name: "Harbourview Autos",
    town: "Bangor",
    postcode: "BT20",
    lat: 54.6536,
    lng: -5.6681,
    phone: "028 9649 6009",
  },
];
