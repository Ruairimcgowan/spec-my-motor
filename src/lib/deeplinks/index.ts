/**
 * Deep links to other sites' own search pages. We never fetch, copy or store their results:
 * the user clicks through and searches there. (See CLAUDE.md: deep links only, no scraping.)
 *
 * URL formats:
 * - Auto Trader: the region path /cars/used/northern-ireland/{make}/{model} is a public URL
 *   pattern seen in search results (Dec 2026). The query parameter `price-to` was seen in
 *   public examples; `year-from` is assumed by symmetry with the seen `year-to`.
 * - UsedCarsNI: their search URL format could not be confirmed from this build environment,
 *   so we link to their home page and tell the user what to search for.
 *   TODO: run a search on usedcarsni.com, copy the URL format, and fill it in here.
 */
import type { SearchSpec } from "@/lib/spec";

export type DeepLink = { site: string; label: string; url: string; note?: string };

/** Hosts we allow /go to redirect to (prevents an open redirect). */
export const DEEP_LINK_HOSTS = ["www.autotrader.co.uk", "www.usedcarsni.com"];

const slug = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function deepLinksFor(spec: SearchSpec): DeepLink[] {
  const make = spec.make;
  const model = spec.models?.length === 1 ? spec.models[0] : undefined;
  const what = [make, model].filter(Boolean).join(" ") || "used cars";

  let atPath = "https://www.autotrader.co.uk/cars/used/northern-ireland";
  if (make) atPath += `/${slug(make)}`;
  if (make && model) atPath += `/${slug(model)}`;
  const q = new URLSearchParams();
  if (spec.priceMax) q.set("price-to", String(spec.priceMax));
  if (spec.yearMin) q.set("year-from", String(spec.yearMin));
  const autoTrader = q.toString() ? `${atPath}?${q}` : atPath;

  return [
    {
      site: "Auto Trader",
      label: `${what} on Auto Trader (Northern Ireland)`,
      url: autoTrader,
      note: "Filters by make, model and price only — check options on each advert.",
    },
    {
      site: "UsedCarsNI",
      label: `Search UsedCarsNI for ${what}`,
      url: "https://www.usedcarsni.com/",
      note: `Opens UsedCarsNI — search for “${what}”.`,
    },
  ];
}

export function isAllowedDeepLink(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && DEEP_LINK_HOSTS.includes(u.host);
  } catch {
    return false;
  }
}
