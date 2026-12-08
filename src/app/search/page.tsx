import { io } from "next/cache";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { ResultCard } from "@/components/result-card";
import { SaveSearchButton } from "@/components/save-search-button";
import { SpecForm } from "@/components/spec-form";
import { DeepLinks } from "@/components/deep-links";
import { NlSearchBox } from "@/components/nl-search-box";
import { SpecChips } from "@/components/spec-chips";
import { loadCatalogForUi, swatchFor } from "@/lib/catalog-ui";
import { TrackView } from "@/components/track-view";
import { TrimMap } from "@/components/trim-map";
import { loadModelFacets, runSearch, type SearchHit } from "@/lib/search";
import { specFromSearchParams, specToSearchParams } from "@/lib/spec-url";
import { describeSpec } from "@/lib/spec-describe";
import { trimCounts, trimGuideFor } from "@/lib/trims";

export const metadata: Metadata = { title: "Search by spec" };

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Suspense fallback={<p className="text-muted">Loading search…</p>}>
        <SearchBody searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchBody({
  searchParams,
}: {
  searchParams: PageProps<"/search">["searchParams"];
}) {
  await io(); // reads live data (and the time): render per request
  const params = await searchParams;
  const spec = specFromSearchParams(params);
  const query = specToSearchParams(spec).toString();
  const db = getDb();
  const [catalog, models, { matches, nearMisses, catalog: index }] = await Promise.all([
    loadCatalogForUi(db),
    loadModelFacets(db),
    runSearch(db, spec),
  ]);
  const summary = describeSpec(spec, index);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const nlText = one(params.q)?.slice(0, 500);
  const via = one(params.via);
  const notUnderstood = [params.nu ?? []].flat().slice(0, 10);
  // A make nobody lists here yet (e.g. "Porsche" typed in plain English): say so plainly.
  const listedMakes = [...new Set(models.map((m) => m.make))];
  const unlistedMake =
    spec.make && !listedMakes.some((m) => m.toLowerCase() === spec.make!.toLowerCase())
      ? spec.make
      : null;

  const list = (hits: SearchHit[]) =>
    hits.map((h) => (
      <div key={h.card.listingId} className="relative">
        <ResultCard
          card={h.card}
          result={h.result}
          query={query}
          swatch={swatchFor(catalog, h.card.make, h.card.paintCode, h.card.paintName)}
        />
        {/* Sits over the card's corner; belongs to the compare form via the form attribute. */}
        <label className="absolute right-3 bottom-3 flex cursor-pointer items-center gap-1.5 rounded-md bg-white/90 px-2 py-1 text-xs text-muted hover:text-foreground">
          <input type="checkbox" name="id" value={h.card.listingId} form="compare" />
          Compare
        </label>
      </div>
    ));
  const compareCount = matches.length + nearMisses.length;

  // Trim maps for the models being searched: the chosen ones, or the one model every result is.
  const resultModels = [...new Set(matches.map((h) => `${h.card.make}|${h.card.model}`))];
  const mapModels = (
    spec.make && spec.models?.length
      ? spec.models.map((m) => `${spec.make}|${m}`)
      : resultModels.length === 1
        ? resultModels
        : []
  ).slice(0, 2);
  const trimMaps = mapModels.flatMap((key) => {
    const [make, model] = key.split("|");
    const guide = trimGuideFor(make, model);
    if (!guide) return [];
    const cars = matches.filter((h) => h.card.make === make && h.card.model === model);
    return [
      {
        guide,
        counts: trimCounts(
          guide,
          cars.map((h) => h.card),
        ),
      },
    ];
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      {query && (
        <TrackView
          event={{
            event: "search",
            query,
            matches: matches.length,
            nearMisses: nearMisses.length,
          }}
        />
      )}
      <aside>
        <SpecForm key={query} catalog={catalog} models={models} initial={spec} compact />
      </aside>
      <section className="min-w-0 space-y-6">
        <div className="space-y-3">
          <NlSearchBox defaultValue={nlText} />
          {nlText && (
            <div className="card space-y-2 p-4 text-sm">
              <p>
                <span className="text-muted">You asked for:</span> &ldquo;{nlText}&rdquo;
              </p>
              <p className="text-muted">
                {via === "ai"
                  ? "Here's how we read it. Remove anything we got wrong, or fine-tune it on the left."
                  : "Here's how we read it (using our keyword reader). Remove anything we got wrong, or fine-tune it on the left."}
              </p>
              {notUnderstood.length > 0 && (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-900">
                  We didn&apos;t understand: {notUnderstood.join("; ")}. Try picking it on the left.
                </p>
              )}
            </div>
          )}
          {unlistedMake && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-semibold">We don&apos;t have any {unlistedMake} cars yet.</p>
              <p className="mt-1">
                We&apos;re starting with {listedMakes.join(" and ")}. Save this search and
                we&apos;ll email you if a matching {unlistedMake} is listed — or use the Auto Trader
                and UsedCarsNI links at the bottom of this page to look there now.
              </p>
            </div>
          )}
          {query && <SpecChips spec={spec} catalog={index} />}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">
              {matches.length} {matches.length === 1 ? "car matches" : "cars match"}
            </h1>
            <p className="text-sm text-muted">
              {summary || "All cars for sale. Add your spec on the left."}
            </p>
          </div>
          {query && <SaveSearchButton query={query} nl={nlText} />}
        </div>

        {trimMaps.map((m) => (
          <TrimMap key={m.guide.model} guide={m.guide} counts={m.counts} />
        ))}

        {compareCount > 1 && (
          <form id="compare" action="/compare" className="flex items-center gap-3 text-sm">
            <button className="btn-secondary py-1">Compare ticked cars</button>
            <span className="text-muted">Tick 2 to 4 cars below.</span>
          </form>
        )}

        {matches.length > 0 ? (
          <div className="space-y-3">{list(matches)}</div>
        ) : (
          <div className="card p-6 text-sm text-muted">
            Nothing matches exactly right now. Save this search and we&apos;ll email you the moment
            one is listed.
          </div>
        )}

        {nearMisses.length > 0 && (
          <div className="space-y-3">
            <div>
              <h2 className="text-lg font-bold">Near misses ({nearMisses.length})</h2>
              <p className="text-sm text-muted">
                Close, but missing something you asked for — shown in red.
              </p>
            </div>
            {list(nearMisses)}
          </div>
        )}

        {query && <DeepLinks spec={spec} />}
      </section>
    </div>
  );
}
