import Link from "next/link";
import type { MatchResult, RequirementResult } from "@/lib/matching";
import type { ListingCard } from "@/lib/search";
import { formatMiles, formatPrice } from "@/lib/format";
import { CarPicture } from "./car-picture";

export function RequirementChip({ r }: { r: RequirementResult }) {
  if (r.status === "confirmed")
    return (
      <span
        className="chip border-emerald-200 bg-emerald-50 text-emerald-800"
        title="On the build sheet"
      >
        ✓ {r.requirement.label}
      </span>
    );
  if (r.status === "likely")
    return (
      <span
        className="chip border-amber-200 bg-amber-50 text-amber-900"
        title={
          r.match?.source === "listing_text"
            ? "Mentioned by seller — not on a build sheet"
            : "Likely — not confirmed by a build sheet"
        }
      >
        ~ {r.requirement.label} <em className="not-italic opacity-70">(likely)</em>
      </span>
    );
  return (
    <span className="chip border-red-200 bg-red-50 text-red-800" title="Missing">
      ✗ {r.requirement.label}
    </span>
  );
}

export function ResultCard({
  card,
  result,
  swatch,
  query,
  byOptions = false,
}: {
  card: ListingCard;
  result: MatchResult;
  swatch: string | null;
  query: string;
  /** "I want all the options": the score is the share of the model's options fitted. */
  byOptions?: boolean;
}) {
  const href = `/cars/${card.listingId}${query ? `?${query}` : ""}`;
  const showScore = result.niceToHave.length > 0;
  return (
    <Link href={href} className="card flex gap-4 p-3 transition-shadow hover:shadow-md">
      <CarPicture
        car={{ ...card, id: card.listingId }}
        swatch={swatch}
        sizes="160px"
        className="h-20 w-32 shrink-0 rounded-lg sm:h-24 sm:w-40"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4">
          <h3 className="font-semibold">{card.title}</h3>
          <div className="text-lg font-bold text-brand">{formatPrice(card.price)}</div>
        </div>
        <div className="text-sm text-muted">
          {[
            card.paintName,
            formatMiles(card.mileage),
            card.dealerTown && `${card.dealerName}, ${card.dealerTown}`,
          ]
            .filter(Boolean)
            .join(" · ")}
          {result.distanceMiles !== null && ` · ${Math.round(result.distanceMiles)} mi away`}
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {result.mustHave.map((r) => (
            <RequirementChip key={r.requirement.ref} r={r} />
          ))}
          {showScore && (
            <span
              className="chip border-line bg-background"
              title={
                byOptions
                  ? "Share of this model's factory options this car has (options only 'likely' count for less)"
                  : "Share of your nice-to-haves this car has (options only 'likely' count for less). Must-haves are shown separately."
              }
            >
              {byOptions ? "Options fitted" : "Nice-to-haves"} {result.score}%
            </span>
          )}
          {!card.hasBuildSheet && (
            <span
              className="chip border-amber-200 bg-white text-amber-900"
              title="Options from the seller's description, not a build sheet"
            >
              No build sheet yet
            </span>
          )}
          {card.dealerIsDemo && (
            <span className="chip border-line bg-white text-muted">Demo listing</span>
          )}
        </div>
      </div>
    </Link>
  );
}
