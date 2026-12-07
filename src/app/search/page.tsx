import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { ResultCard } from "@/components/result-card";
import { SaveSearchButton } from "@/components/save-search-button";
import { SpecForm } from "@/components/spec-form";
import { DeepLinks } from "@/components/deep-links";
import { loadCatalogForUi, swatchFor } from "@/lib/catalog-ui";
import { trackEvent } from "@/lib/analytics";
import { loadModelFacets, runSearch, type SearchHit } from "@/lib/search";
import { specFromSearchParams, specToSearchParams } from "@/lib/spec-url";
import { describeSpec } from "@/lib/spec-describe";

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
  const params = await searchParams;
  const spec = specFromSearchParams(params);
  const query = specToSearchParams(spec).toString();
  const db = getDb();
  const [catalog, models, { matches, nearMisses, catalog: index }] = await Promise.all([
    loadCatalogForUi(db),
    loadModelFacets(db),
    runSearch(db, spec),
  ]);
  if (query)
    await trackEvent(db, "search", {
      props: { query, matches: matches.length, nearMisses: nearMisses.length },
    });
  const summary = describeSpec(spec, index);

  const list = (hits: SearchHit[]) =>
    hits.map((h) => (
      <ResultCard
        key={h.card.listingId}
        card={h.card}
        result={h.result}
        query={query}
        swatch={swatchFor(catalog, h.card.make, h.card.paintCode, h.card.paintName)}
      />
    ));

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <aside>
        <SpecForm key={query} catalog={catalog} models={models} initial={spec} compact />
      </aside>
      <section className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">
              {matches.length} {matches.length === 1 ? "car matches" : "cars match"}
            </h1>
            <p className="text-sm text-muted">
              {summary || "All cars for sale. Add your spec on the left."}
            </p>
          </div>
          {query && <SaveSearchButton query={query} />}
        </div>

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
