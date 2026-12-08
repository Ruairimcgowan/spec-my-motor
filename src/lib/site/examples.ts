/**
 * Example searches on the home page. The labels are hand-written, so a test checks that every
 * paint and option code below is one whose catalogue name the label actually mentions.
 */
import type { SearchSpecInput } from "@/lib/spec";

export const HOME_EXAMPLES: { label: string; spec: SearchSpecInput }[] = [
  {
    label: "M3 Competition, Brooklyn Grey, carbon buckets",
    spec: { make: "BMW", models: ["M3"], paintCodes: ["C4P"], mustHave: ["48C"] },
  },
  {
    label: "330e Touring with a heated wheel, under £35k",
    spec: {
      make: "BMW",
      models: ["3 Series"],
      bodies: ["Touring"],
      fuels: ["Plug-in hybrid"],
      priceMax: 35000,
      mustHave: ["feature:heated_steering_wheel"],
    },
  },
  {
    label: "Audi S4 Avant with Bang & Olufsen",
    spec: { make: "Audi", models: ["S4"], bodies: ["Avant"], mustHave: ["9VS"] },
  },
  {
    label: "Every option ticked, any G80 M3",
    spec: { make: "BMW", models: ["M3"], allOptions: true },
  },
];
