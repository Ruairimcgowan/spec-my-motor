import { io } from "next/cache";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { compareCars, MAX_COMPARE, parseCompareIds } from "@/lib/compare";
import { CATEGORY_LABELS, formatMiles, formatPrice } from "@/lib/format";
import { evidenceBadge } from "@/lib/matching";

export const metadata: Metadata = { title: "Compare cars" };

export default function ComparePage(props: PageProps<"/compare">) {
  return (
    <div className="mx-auto max-w-[96rem] px-4 py-6">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Compare searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Compare({ searchParams }: { searchParams: PageProps<"/compare">["searchParams"] }) {
  await io(); // reads live data (and the time): render per request
  const sp = await searchParams;
  const ids = parseCompareIds(sp.id ?? sp.ids);
  const onlyDiff = sp.diff === "1";
  if (ids.length < 2)
    return (
      <div className="card p-6 text-sm">
        <h1 className="mb-2 text-2xl font-bold">Compare cars</h1>
        <p>
          Tick &ldquo;Compare&rdquo; on two to {MAX_COMPARE} cars in your{" "}
          <Link href="/search" className="text-brand underline">
            search results
          </Link>
          , then press &ldquo;Compare ticked cars&rdquo;.
        </p>
      </div>
    );
  const { cars, rows } = await compareCars(getDb(), ids);
  const shown = onlyDiff ? rows.filter((r) => r.differs) : rows;
  const base = new URLSearchParams(ids.map((id) => ["id", String(id)]));
  const toggle = new URLSearchParams(base);
  if (!onlyDiff) toggle.set("diff", "1");

  const facts: [string, (c: (typeof cars)[number]) => string][] = [
    ["Price", (c) => formatPrice(c.listing.price)],
    ["Mileage", (c) => formatMiles(c.listing.mileage)],
    ["Year", (c) => String(c.vehicle?.modelYear ?? "—")],
    ["Paint", (c) => c.vehicle?.paintName ?? "—"],
    ["Wheels", (c) => c.vehicle?.wheelName ?? "—"],
    ["Interior", (c) => c.vehicle?.interiorName ?? "—"],
    ["Dealer", (c) => [c.dealer.name, c.dealer.town].filter(Boolean).join(", ")],
    ["Build sheet", (c) => (c.vehicle?.decodedAt ? "Yes" : "Not yet")],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Compare {cars.length} cars</h1>
          <p className="text-sm text-muted">
            Every option any of these cars has. Labels show how we know; no label means it&apos;s on
            the factory build sheet.
          </p>
        </div>
        <Link href={`/compare?${toggle}`} className="btn-secondary">
          {onlyDiff ? "Show all options" : "Show only differences"}
        </Link>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-line align-top">
              <th scope="col" className="sticky left-0 w-48 bg-white px-3 py-3">
                <span className="sr-only">Option</span>
              </th>
              {cars.map((c) => (
                <th key={c.listing.id} scope="col" className="px-3 py-3 font-semibold">
                  <Link href={`/cars/${c.listing.id}`} className="text-brand hover:underline">
                    {c.listing.title}
                  </Link>
                  {c.listing.status !== "live" && (
                    <span className="ml-1 text-xs font-normal text-red-700">
                      ({c.listing.status})
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {facts.map(([label, get]) => (
              <tr key={label}>
                <th scope="row" className="sticky left-0 bg-white px-3 py-2 font-medium text-muted">
                  {label}
                </th>
                {cars.map((c) => (
                  <td key={c.listing.id} className="px-3 py-2">
                    {get(c)}
                  </td>
                ))}
              </tr>
            ))}
            {shown.map((r, i) => {
              const header =
                i === 0 || shown[i - 1].category !== r.category ? (
                  <tr key={`cat-${r.category}`} className="bg-slate-50">
                    <th
                      colSpan={cars.length + 1}
                      scope="colgroup"
                      className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted"
                    >
                      {CATEGORY_LABELS[r.category] ?? r.category}
                    </th>
                  </tr>
                ) : null;
              return [
                header,
                <tr key={`${r.category}-${r.code}`} className={r.differs ? "" : "text-muted"}>
                  <th scope="row" className="sticky left-0 bg-white px-3 py-2 font-normal">
                    {r.name}
                  </th>
                  {r.cells.map((cell, j) => {
                    const badge = cell ? evidenceBadge(cell.evidence) : null;
                    return (
                      <td key={cars[j].listing.id} className="px-3 py-2">
                        {cell ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <span className="text-emerald-700" aria-label="Has it">
                              ✓
                            </span>
                            {badge && (
                              <span className="chip border-amber-200 bg-amber-50 text-xs text-amber-900">
                                {badge}
                              </span>
                            )}
                            {cell.evidence.viaPack && (
                              <span className="text-xs text-muted">included</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-red-700" aria-label="Doesn't have it">
                            ✗
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      {onlyDiff && shown.length === 0 && (
        <p className="text-sm text-muted">These cars have exactly the same options.</p>
      )}
    </div>
  );
}
