export const formatPrice = (pounds: number) =>
  `£${pounds.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;

export const formatMiles = (miles: number | null) =>
  miles === null ? "Mileage not stated" : `${miles.toLocaleString("en-GB")} miles`;

export const formatDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const CATEGORY_LABELS: Record<string, string> = {
  pack: "Packs",
  paint: "Paint",
  wheels: "Wheels",
  upholstery: "Upholstery",
  trim: "Interior trim",
  seats: "Seats",
  comfort: "Comfort",
  tech: "Technology",
  audio: "Audio",
  safety: "Safety",
  driver_assistance: "Driver assistance",
  lighting: "Lighting",
  exterior: "Exterior",
  performance: "Performance",
  other: "Other",
};

/** Display order of option categories. */
export const CATEGORY_ORDER = [
  "pack",
  "seats",
  "comfort",
  "tech",
  "audio",
  "driver_assistance",
  "lighting",
  "safety",
  "performance",
  "exterior",
  "trim",
  "other",
  "paint",
  "wheels",
  "upholstery",
];
