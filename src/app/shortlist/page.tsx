import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FoundMatch } from "@/components/found-match";
import { PasteAdvertForm } from "@/components/paste-advert-form";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { formatMiles, formatPrice } from "@/lib/format";
import {
  evaluateFound,
  FOUND_STATUSES,
  hasBuildSheet,
  listFoundCars,
  rankFound,
} from "@/lib/found";
import { listSavedSearches } from "@/lib/saved-searches";
import { loadCatalog } from "@/lib/search";
import { parseSpec } from "@/lib/spec";

export const metadata: Metadata = { title: "Shortlist" };

export default function ShortlistPage(props: PageProps<"/shortlist">) {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-bold">Shortlist</h1>
        <p className="text-sm text-muted">
          Found a car on another site? Paste its advert and see how it measures up against your
          spec. Paste it again later to record a new price.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Shortlist searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Shortlist({
  searchParams,
}: {
  searchParams: PageProps<"/shortlist">["searchParams"];
}) {
  const user = await requireUser("/shortlist");
  const sp = await searchParams;
  const db = getDb();
  const [cars, searches, catalog] = await Promise.all([
    listFoundCars(db, user.id),
    listSavedSearches(db, user.id),
    loadCatalog(db),
  ]);
  const chosen = searches.find((s) => String(s.id) === sp.search) ?? searches[0];
  const spec = chosen ? parseSpec(chosen.spec) : null;
  const rows = rankFound(
    cars.map((c) => ({ ...c, result: spec ? evaluateFound(c.car, spec, catalog) : null })),
  );

  return (
    <>
      <PasteAdvertForm />
      {cars.length > 0 && searches.length === 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <Link href="/search" className="font-semibold underline">
            Build and save a search
          </Link>{" "}
          and these cars will be ranked against it.
        </p>
      )}
      {searches.length > 0 && cars.length > 0 && (
        <nav aria-label="Rank against" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Ranked against:</span>
          {searches.map((s) => (
            <Link
              key={s.id}
              href={`/shortlist?search=${s.id}`}
              aria-current={s.id === chosen?.id ? "true" : undefined}
              className={`chip ${s.id === chosen?.id ? "border-brand bg-emerald-50 font-semibold text-brand" : "border-line hover:border-brand"}`}
            >
              {s.name}
            </Link>
          ))}
        </nav>
      )}
      <ul className="space-y-3">
        {rows.map(({ car, priceChange, result }) => {
          const out = car.status === "rejected" || car.status === "gone";
          return (
            <li key={car.id} className={`card space-y-2 p-4 ${out ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-x-4">
                <Link
                  href={`/shortlist/${car.id}`}
                  className="font-semibold text-brand hover:underline"
                >
                  {car.title}
                </Link>
                <div className="text-right">
                  <span className="text-lg font-bold text-brand">{formatPrice(car.price)}</span>
                  {priceChange !== 0 && (
                    <span
                      className={`ml-2 text-sm ${priceChange < 0 ? "text-emerald-800" : "text-red-800"}`}
                    >
                      {priceChange < 0 ? "down" : "up"} {formatPrice(Math.abs(priceChange))}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-sm text-muted">
                {[
                  car.modelYear,
                  formatMiles(car.mileage),
                  car.vrm,
                  hasBuildSheet(car) ? "build sheet added" : "options from the advert only",
                  FOUND_STATUSES[car.status],
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {result && <FoundMatch result={result} />}
              {car.notes && <p className="text-sm whitespace-pre-line">{car.notes}</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
