import { io } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { CarPicture } from "@/components/car-picture";
import { CarSwatch } from "@/components/car-swatch";
import { RequirementChip } from "@/components/result-card";
import { Tabs } from "@/components/tabs";
import { loadCarDetail, type BuildSheetRow } from "@/lib/car-detail";
import { loadCatalogForUi, swatchFor } from "@/lib/catalog-ui";
import { TrackView } from "@/components/track-view";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  formatDate,
  formatMiles,
  formatPrice,
} from "@/lib/format";
import { evaluate, evidenceBadge, SOURCE_LABELS } from "@/lib/matching";
import { loadCandidates } from "@/lib/search";
import { specFromSearchParams, specToSearchParams } from "@/lib/spec-url";

export const metadata: Metadata = { title: "Car details" };

export default function CarPage(props: PageProps<"/cars/[id]">) {
  return (
    <div className="mx-auto max-w-[80rem] px-4 py-6">
      <Suspense fallback={<p className="text-muted">Loading car…</p>}>
        <CarBody params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function CarBody({
  params,
  searchParams,
}: {
  params: PageProps<"/cars/[id]">["params"];
  searchParams: PageProps<"/cars/[id]">["searchParams"];
}) {
  await io(); // reads live data (and the time): render per request
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = getDb();
  const detail = await loadCarDetail(db, id);
  if (!detail) notFound();
  const { listing, vehicle, dealer, rows, sources, catalog } = detail;
  const sp = await searchParams;
  const from = sp.from === "alert" ? "alert" : undefined;

  // If the user came from a search, show how this car measures up against it.
  const spec = specFromSearchParams(sp);
  const query = specToSearchParams(spec).toString();
  let match = null;
  if (query && vehicle) {
    const { candidates } = await loadCandidates(db, spec, {
      listingIds: [id],
      includeInactive: true,
    });
    if (candidates[0]) match = evaluate({ ...candidates[0] }, { ...spec }, catalog);
  }
  const uiCatalog = await loadCatalogForUi(db);
  const swatch = vehicle
    ? swatchFor(uiCatalog, vehicle.make, vehicle.paintCode, vehicle.paintName)
    : null;
  const hasBuildSheet = !!vehicle?.decodedAt;

  const facts: [string, string | number | null | undefined][] = vehicle
    ? [
        [
          "Make / model",
          `${vehicle.make} ${vehicle.model}${vehicle.generation ? ` (${vehicle.generation})` : ""}`,
        ],
        ["Variant", vehicle.variant],
        ["Trim", vehicle.trim],
        ["Body", vehicle.body],
        ["Engine", vehicle.engine],
        ["Power", vehicle.powerPs ? `${vehicle.powerPs} PS` : null],
        ["Fuel", vehicle.fuel],
        ["Gearbox", vehicle.transmission],
        ["Drive", vehicle.drivetrain],
        ["First registered", vehicle.firstRegistered ? formatDate(vehicle.firstRegistered) : null],
        [
          "Colour",
          vehicle.paintName
            ? `${vehicle.paintName}${vehicle.paintCode ? ` (${vehicle.paintCode})` : ""}`
            : null,
        ],
        ["Interior", vehicle.interiorName],
        ["Wheels", vehicle.wheelName],
        ["Registration", listing.vrm],
      ]
    : [];

  return (
    <article className="space-y-6">
      <TrackView event={{ event: "listing_view", listingId: id, ...(from ? { from } : {}) }} />
      {query && (
        <Link href={`/search?${query}`} className="text-sm text-brand underline">
          ← Back to results
        </Link>
      )}
      <header className="grid gap-4 md:grid-cols-[320px_1fr]">
        {vehicle ? (
          <CarPicture
            car={{ ...vehicle, id: listing.id }}
            swatch={swatch}
            sizes="(min-width: 768px) 320px, 100vw"
            className="aspect-[3/2] w-full rounded-xl"
            caption
            preload
          />
        ) : (
          <CarSwatch hex={swatch} className="w-full rounded-xl" />
        )}
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h1 className="text-2xl font-bold">{listing.title}</h1>
            <div className="text-2xl font-bold text-brand">{formatPrice(listing.price)}</div>
          </div>
          <p className="text-muted">
            {[
              formatMiles(listing.mileage),
              vehicle?.paintName,
              vehicle?.fuel,
              vehicle?.transmission,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {listing.status !== "live" && (
            <p className="mt-2 inline-block rounded bg-red-50 px-2 py-1 text-sm font-semibold text-red-800">
              This car is {listing.status === "sold" ? "sold" : "no longer listed"}.
            </p>
          )}
          <div className="card mt-4 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{dealer.name}</span>
              {dealer.isDemo && <span className="chip border-line text-muted">Demo dealer</span>}
            </div>
            <div className="text-sm text-muted">
              {[dealer.town, dealer.postcode].filter(Boolean).join(", ")}
              {dealer.phone && <> · {dealer.phone}</>}
            </div>
            {(listing.url || dealer.website) && (
              <a
                href={`/go?listing=${listing.id}${from ? "&from=alert" : ""}`}
                target="_blank"
                rel="nofollow noopener"
                className="btn-primary mt-3"
              >
                View on dealer&apos;s website ↗
              </a>
            )}
            <p className="mt-2 text-xs text-muted">Listed {formatDate(listing.firstSeenAt)}</p>
          </div>
        </div>
      </header>

      {match && (
        <section className="card p-4">
          <h2 className="font-semibold">
            {match.isFullMatch
              ? "✓ Matches your search"
              : `Near miss — missing ${match.missing.length}`}
          </h2>
          <div className="mt-2 flex flex-wrap gap-1">
            {match.mustHave.map((r) => (
              <RequirementChip key={r.requirement.ref} r={r} />
            ))}
          </div>
          {match.niceToHave.length > 0 && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-muted">
                Nice-to-haves: {match.niceToHave.filter((n) => n.match).length} of{" "}
                {match.niceToHave.length}
                {/* The score weights "likely" options lower, so it can differ from the count. */}
                {match.score !== 100 && ` (score ${match.score}%)`}
              </summary>
              <div className="mt-2 flex flex-wrap gap-1">
                {match.niceToHave.map((r) => (
                  <RequirementChip key={r.requirement.ref} r={r} />
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      <Tabs
        tabs={[
          {
            id: "build-sheet",
            label: "Build sheet",
            content: (
              <BuildSheet
                rows={rows}
                hasBuildSheet={hasBuildSheet}
                provider={vehicle?.decodeProvider ?? null}
                sources={sources}
              />
            ),
          },
          {
            id: "details",
            label: "Car details",
            content: (
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {facts
                  .filter(([, v]) => v !== null && v !== undefined && v !== "")
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 border-b border-line py-1">
                      <dt className="text-muted">{k}</dt>
                      <dd className="text-right font-medium">{v}</dd>
                    </div>
                  ))}
              </dl>
            ),
          },
          {
            id: "description",
            label: "Dealer's description",
            content: (
              <p className="text-sm whitespace-pre-line">
                {listing.description || "No description."}
              </p>
            ),
          },
        ]}
      />
    </article>
  );
}

function BuildSheet({
  rows,
  hasBuildSheet,
  provider,
  sources,
}: {
  rows: BuildSheetRow[];
  hasBuildSheet: boolean;
  provider: string | null;
  sources: Set<string>;
}) {
  const grouped = CATEGORY_ORDER.map(
    (cat) => [cat, rows.filter((r) => r.category === cat)] as const,
  ).filter(([, list]) => list.length > 0);
  return (
    <div className="space-y-4">
      {hasBuildSheet ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          ✓ Factory build sheet decoded
          {provider === "seed" || provider === "mock"
            ? " (demo data)"
            : provider
              ? ` via ${provider}`
              : ""}
          . Options without a label below are confirmed by the manufacturer&apos;s build data.
        </p>
      ) : (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          We haven&apos;t decoded this car&apos;s build sheet yet. The options below come from the
          seller&apos;s description and the trim&apos;s standard equipment — treat them as{" "}
          <strong>likely</strong>, not confirmed.
        </p>
      )}
      {sources.size > 1 && (
        <p className="text-xs text-muted">
          Labels:{" "}
          {[...sources].map((s) => SOURCE_LABELS[s as keyof typeof SOURCE_LABELS]).join(" · ")}
        </p>
      )}
      {rows.length === 0 && (
        <p className="text-sm text-muted">No options recorded for this car yet.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {grouped.map(([cat, list]) => (
          <section key={cat} className="card p-4">
            <h3 className="mb-2 text-sm font-bold tracking-wide text-muted uppercase">
              {CATEGORY_LABELS[cat] ?? cat}
            </h3>
            <ul className="space-y-1.5 text-sm">
              {list.map((r) => {
                const badge = evidenceBadge(r.evidence);
                return (
                  <li key={r.code}>
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        {r.name} <span className="font-mono text-xs text-muted">{r.code}</span>
                      </span>
                      {badge && (
                        <span
                          className="chip shrink-0 border-amber-200 bg-amber-50 text-amber-900"
                          title={r.evidenceText ?? undefined}
                        >
                          {badge}
                        </span>
                      )}
                    </div>
                    {r.via && (
                      <div className="text-xs text-muted">
                        {r.via.isPack ? "Included in pack" : "Included with"} {r.via.name}{" "}
                        <span className="font-mono">{r.via.code}</span>
                      </div>
                    )}
                    {r.packContents.length > 0 && (
                      <div className="text-xs text-muted">
                        Includes: {r.packContents.map((c) => c.name).join(", ")}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
