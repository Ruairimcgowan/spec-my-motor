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
  if (spec.allOptions) parts.push("all the options");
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
