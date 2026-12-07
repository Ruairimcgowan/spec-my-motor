/** Great-circle distance in miles (haversine). Accurate to well under 1% at NI distances. */
export function distanceMiles(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 3958.8; // Earth radius in miles
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Towns users can pick as a search centre (no geocoding API needed for the pilot). */
export const NI_TOWNS: { name: string; lat: number; lng: number }[] = [
  { name: "Belfast", lat: 54.5973, lng: -5.9301 },
  { name: "Lisburn", lat: 54.5162, lng: -6.058 },
  { name: "Newtownabbey", lat: 54.6592, lng: -5.9089 },
  { name: "Bangor", lat: 54.6536, lng: -5.6681 },
  { name: "Newry", lat: 54.1751, lng: -6.3402 },
  { name: "Craigavon", lat: 54.4471, lng: -6.387 },
  { name: "Armagh", lat: 54.3503, lng: -6.6528 },
  { name: "Ballymena", lat: 54.8636, lng: -6.2763 },
  { name: "Antrim", lat: 54.7167, lng: -6.2167 },
  { name: "Coleraine", lat: 55.1325, lng: -6.6646 },
  { name: "Derry~Londonderry", lat: 54.9966, lng: -7.3086 },
  { name: "Omagh", lat: 54.5977, lng: -7.3 },
  { name: "Enniskillen", lat: 54.3438, lng: -7.6315 },
  { name: "Dungannon", lat: 54.5032, lng: -6.7672 },
  { name: "Downpatrick", lat: 54.3283, lng: -5.7156 },
];

export function townByName(name: string) {
  return NI_TOWNS.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
}
