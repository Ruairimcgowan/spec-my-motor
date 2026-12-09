/** Plain-English one-line summary of a spec, e.g. for page headings, saved-search names, emails. */
import type { CatalogIndex } from "@/lib/matching/catalog";
import { featureLabel } from "@/lib/matching/catalog";
import { formatPrice } from "@/lib/format";
import type { SearchSpec } from "@/lib/spec";

export function refLabel(ref: string, make: string | undefined, catalog: CatalogIndex) {
  if (ref.startsWith("feature:")) return featureLabel(ref.slice(8));
  if (make) return catalog.name(make, ref);
  // No make: find any make that has this code.
  for (const m of ["BMW", "Audi"]) {
    const e = catalog.get(m, ref);
    if (e) return e.name;
  }
  return ref;
}

export function describeSpec(spec: SearchSpec, catalog: CatalogIndex): string {
  const parts: string[] = [];
  const car = [spec.make, spec.models?.join("/")].filter(Boolean).join(" ");
  if (car) parts.push(car);
  if (spec.paintCodes?.length)
    parts.push(spec.paintCodes.map((c) => refLabel(c, spec.make, catalog)).join(" or "));
  if (spec.wheelCodes?.length)
    parts.push(spec.wheelCodes.map((c) => refLabel(c, spec.make, catalog)).join(" or "));
  if (spec.mustHave.length)
    parts.push(`must have ${spec.mustHave.map((c) => refLabel(c, spec.make, catalog)).join(", ")}`);
  if (spec.niceToHave.length)
    parts.push(
      `nice to have ${spec.niceToHave.map((c) => refLabel(c, spec.make, catalog)).join(", ")}`,
    );
  if (spec.allOptions) parts.push("best-equipped first");
  if (spec.yearMin) parts.push(`${spec.yearMin} or newer`);
  if (spec.priceMax) parts.push(`under ${formatPrice(spec.priceMax)}`);
  if (spec.mileageMax) parts.push(`under ${spec.mileageMax.toLocaleString("en-GB")} miles`);
  if (spec.location?.label)
    parts.push(`within ${spec.radiusMiles ?? 50} miles of ${spec.location.label}`);
  return parts.join(" · ");
}

/** Short name for a saved search. */
export function nameForSpec(spec: SearchSpec, catalog: CatalogIndex): string {
  const car = [spec.make, spec.models?.join("/")].filter(Boolean).join(" ") || "Any car";
  const paint = spec.paintCodes?.length
    ? ` in ${refLabel(spec.paintCodes[0], spec.make, catalog)}`
    : "";
  const n = spec.mustHave.length;
  return `${car}${paint}${n ? ` with ${n} must-have${n === 1 ? "" : "s"}` : ""}`.slice(0, 120);
}

export type SpecChip = {
  id: string;
  label: string;
  kind: "filter" | "must" | "nice" | "choice";
  /** The spec without this criterion (for the chip's × link). */
  without: SearchSpec;
  /** For options: the spec with this option moved between must-have and nice-to-have. */
  toggled?: SearchSpec;
};

/** Every criterion in a spec as a removable chip, so plain-English searches can be corrected. */
export function specChips(spec: SearchSpec, catalog: CatalogIndex): SpecChip[] {
  const chips: SpecChip[] = [];
  const s = spec;
  const minus = <K extends keyof SearchSpec>(key: K, value?: unknown): SearchSpec => {
    const v = s[key];
    if (Array.isArray(v) && value !== undefined) {
      const rest = v.filter((x) => x !== value);
      return {
        ...s,
        [key]: rest.length || key === "mustHave" || key === "niceToHave" ? rest : undefined,
      };
    }
    return { ...s, [key]: undefined };
  };
  if (s.make)
    chips.push({
      id: "make",
      label: s.make,
      kind: "filter",
      without: { ...s, make: undefined, models: undefined, generations: undefined },
    });
  for (const m of s.models ?? [])
    chips.push({ id: `model-${m}`, label: m, kind: "filter", without: minus("models", m) });
  for (const g of s.generations ?? [])
    chips.push({ id: `gen-${g}`, label: g, kind: "filter", without: minus("generations", g) });
  for (const [key, list] of [
    ["bodies", s.bodies],
    ["fuels", s.fuels],
    ["transmissions", s.transmissions],
    ["drivetrains", s.drivetrains],
  ] as const)
    for (const v of list ?? [])
      chips.push({ id: `${key}-${v}`, label: v, kind: "filter", without: minus(key, v) });
  if (s.yearMin || s.yearMax)
    chips.push({
      id: "year",
      label:
        s.yearMin && s.yearMax
          ? s.yearMin === s.yearMax
            ? `${s.yearMin}`
            : `${s.yearMin}–${s.yearMax}`
          : s.yearMin
            ? `${s.yearMin} or newer`
            : `${s.yearMax} or older`,
      kind: "filter",
      without: { ...s, yearMin: undefined, yearMax: undefined },
    });
  if (s.priceMin || s.priceMax)
    chips.push({
      id: "price",
      label:
        s.priceMin && s.priceMax
          ? `${formatPrice(s.priceMin)}–${formatPrice(s.priceMax)}`
          : s.priceMax
            ? `Under ${formatPrice(s.priceMax)}`
            : `Over ${formatPrice(s.priceMin!)}`,
      kind: "filter",
      without: { ...s, priceMin: undefined, priceMax: undefined },
    });
  if (s.mileageMax)
    chips.push({
      id: "miles",
      label: `Under ${s.mileageMax.toLocaleString("en-GB")} miles`,
      kind: "filter",
      without: minus("mileageMax"),
    });
  if (s.location?.label)
    chips.push({
      id: "where",
      label: `Within ${s.radiusMiles ?? 50} miles of ${s.location.label}`,
      kind: "filter",
      without: { ...s, location: undefined, radiusMiles: undefined },
    });
  for (const [key, list] of [
    ["paintCodes", s.paintCodes],
    ["wheelCodes", s.wheelCodes],
    ["upholsteryCodes", s.upholsteryCodes],
  ] as const)
    for (const c of list ?? [])
      chips.push({
        id: `${key}-${c}`,
        label: refLabel(c, s.make, catalog),
        kind: "choice",
        without: minus(key, c),
      });
  for (const r of s.mustHave)
    chips.push({
      id: `must-${r}`,
      label: refLabel(r, s.make, catalog),
      kind: "must",
      without: minus("mustHave", r),
      toggled: {
        ...s,
        mustHave: s.mustHave.filter((x) => x !== r),
        niceToHave: [...s.niceToHave, r],
      },
    });
  for (const r of s.niceToHave)
    chips.push({
      id: `nice-${r}`,
      label: refLabel(r, s.make, catalog),
      kind: "nice",
      without: minus("niceToHave", r),
      toggled: {
        ...s,
        niceToHave: s.niceToHave.filter((x) => x !== r),
        mustHave: [...s.mustHave, r],
      },
    });
  if (s.allOptions)
    chips.push({
      id: "all",
      label: "Best-equipped first",
      kind: "filter",
      without: { ...s, allOptions: undefined },
    });
  return chips;
}
