import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  decodeFoundCarAction,
  deleteFoundCarAction,
  pasteBuildSheetAction,
  updateFoundCarAction,
  updateFoundNotesAction,
} from "@/app/actions/found";
import { FoundMatch } from "@/components/found-match";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { getDecodeProvider } from "@/lib/decode";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  formatDate,
  formatMiles,
  formatPrice,
} from "@/lib/format";
import {
  evaluateFound,
  FOUND_STATUSES,
  foundOptions,
  getFoundCar,
  hasBuildSheet,
} from "@/lib/found";
import { evidenceBadge } from "@/lib/matching";
import { listSavedSearches } from "@/lib/saved-searches";
import { loadCatalog } from "@/lib/search";
import { parseSpec } from "@/lib/spec";

export const metadata: Metadata = { title: "Shortlisted car" };

export default function FoundCarPage(props: PageProps<"/shortlist/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <FoundCarBody params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

const OK_MESSAGES: Record<string, string> = {
  added: "Added to your shortlist. Check the details below: anything wrong can be corrected.",
  refreshed: "You already had this car, so I updated it.",
  saved: "Saved.",
  decoded: "Build sheet added. Its options are now confirmed.",
};

async function FoundCarBody({
  params,
  searchParams,
}: {
  params: PageProps<"/shortlist/[id]">["params"];
  searchParams: PageProps<"/shortlist/[id]">["searchParams"];
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const user = await requireUser(`/shortlist/${id}`);
  const db = getDb();
  const found = await getFoundCar(db, user.id, id);
  if (!found) notFound();
  const { car, prices } = found;
  const [searches, catalog] = await Promise.all([listSavedSearches(db, user.id), loadCatalog(db)]);
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const ok =
    one(sp.ok) === "sheet"
      ? `Build sheet read: ${Number(one(sp.n)) || 0} options confirmed.`
      : OK_MESSAGES[one(sp.ok)];
  const unknown = one(sp.unknown).slice(0, 300);
  const options = foundOptions(car, catalog);
  const sheet = hasBuildSheet(car);
  const provider = getDecodeProvider();

  const fields: [name: string, label: string, value: string | number | null, required?: boolean][] =
    [
      ["make", "Make", car.make, true],
      ["model", "Model", car.model, true],
      ["variant", "Variant", car.variant],
      ["modelYear", "Year", car.modelYear],
      ["price", "Price (£)", car.price, true],
      ["mileage", "Mileage", car.mileage],
      ["body", "Body", car.body],
      ["fuel", "Fuel", car.fuel],
      ["transmission", "Gearbox", car.transmission],
      ["vrm", "Registration", car.vrm],
      ["vin", "VIN", car.vin],
    ];

  return (
    <article className="space-y-6">
      <Link href="/shortlist" className="text-sm text-brand underline">
        ← Shortlist
      </Link>
      {ok && (
        <div className="space-y-1 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <p>{ok}</p>
          {unknown && (
            <p>
              Not in my {car.make} list, so not used: {unknown.split(",").join(", ")}
            </p>
          )}
        </div>
      )}
      {one(sp.error) && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {one(sp.error).slice(0, 300)}
        </p>
      )}

      <header>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="text-2xl font-bold">{car.title}</h1>
          <div className="text-2xl font-bold text-brand">{formatPrice(car.price)}</div>
        </div>
        <p className="text-muted">
          {[
            `${car.make} ${car.model}${car.generation ? ` (${car.generation})` : ""}`,
            car.modelYear,
            formatMiles(car.mileage),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {car.url && (
          <a
            href={car.url}
            target="_blank"
            rel="nofollow noopener noreferrer"
            className="btn-secondary mt-3 inline-block"
          >
            Open the advert ↗
          </a>
        )}
      </header>

      <section className="card space-y-4 p-4">
        <h2 className="font-semibold">Against your searches</h2>
        {searches.length === 0 ? (
          <p className="text-sm text-muted">
            No saved searches yet.{" "}
            <Link href="/search" className="text-brand underline">
              Build one
            </Link>{" "}
            to score this car.
          </p>
        ) : (
          searches.map((s) => (
            <div key={s.id} className="border-t border-line pt-3 first-of-type:border-0">
              <h3 className="text-sm text-muted">{s.name}</h3>
              <FoundMatch result={evaluateFound(car, parseSpec(s.spec), catalog)} />
            </div>
          ))
        )}
        <p className="text-xs text-muted">
          &ldquo;Missing&rdquo; means nobody has mentioned it, not that the car hasn&apos;t got it.
          Only a build sheet settles that. Distance and driven wheels aren&apos;t checked here.
        </p>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-semibold">Options ({options.length})</h2>
        <p
          className={`rounded-lg p-3 text-sm ${sheet ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}
        >
          {sheet
            ? "✓ Options without a label are on the build sheet."
            : "These come from the seller's words only. Check them before you travel."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {CATEGORY_ORDER.map((cat) => {
            const list = options.filter((o) => o.category === cat);
            if (!list.length) return null;
            return (
              <div key={cat}>
                <h3 className="text-xs font-bold tracking-wide text-muted uppercase">
                  {CATEGORY_LABELS[cat] ?? cat}
                </h3>
                <ul className="mt-1 space-y-1 text-sm">
                  {list.map((o) => {
                    const badge = evidenceBadge(o.evidence);
                    return (
                      <li key={o.code} className="flex items-start justify-between gap-2">
                        <span>
                          {o.name} <span className="font-mono text-xs text-muted">{o.code}</span>
                        </span>
                        {badge && (
                          <span className="chip shrink-0 border-amber-200 bg-amber-50 text-amber-900">
                            {badge}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-brand">Add the build sheet</summary>
          <div className="mt-3 space-y-3">
            <form action={pasteBuildSheetAction} className="space-y-2">
              <input type="hidden" name="id" value={car.id} />
              <label className="label" htmlFor="codes">
                Paste its option codes (free)
              </label>
              <textarea
                id="codes"
                name="codes"
                rows={3}
                required
                className="input font-mono"
                placeholder="S0610 S0688 S048C …"
              />
              <p className="text-xs text-muted">
                From the dealer&apos;s print-out, the car&apos;s datacard or option sticker, or a
                VIN decoder. Any layout works.
              </p>
              <button className="btn-secondary">Read build sheet</button>
            </form>
            {user.isAdmin && provider.name !== "mock" && (
              <form action={decodeFoundCarAction}>
                <input type="hidden" name="id" value={car.id} />
                <button className="btn-secondary">
                  Or look it up (about {formatPrice(provider.costPence / 100)}, once)
                </button>
              </form>
            )}
          </div>
        </details>
      </section>

      <section className="card p-4">
        <h2 className="font-semibold">Your notes</h2>
        <form action={updateFoundNotesAction} className="mt-2 space-y-3">
          <input type="hidden" name="id" value={car.id} />
          <label className="sr-only" htmlFor="notes">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            defaultValue={car.notes}
            className="input"
            placeholder="Questions to ask, service history, what you thought of it…"
          />
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="label" htmlFor="status">
                Status
              </label>
              <select id="status" name="status" defaultValue={car.status} className="input">
                {Object.entries(FOUND_STATUSES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn-primary">Save</button>
          </div>
        </form>
      </section>

      <section className="card p-4">
        <h2 className="font-semibold">Price history</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {prices.map((p, i) => {
            const diff = i ? p.price - prices[i - 1].price : 0;
            return (
              <li key={p.id}>
                {formatDate(p.seenAt)}: <strong>{formatPrice(p.price)}</strong>
                {diff !== 0 && (
                  <span className={diff < 0 ? "text-emerald-800" : "text-red-800"}>
                    {" "}
                    ({diff < 0 ? "down" : "up"} {formatPrice(Math.abs(diff))})
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card p-4">
        <h2 className="font-semibold">Car details</h2>
        <p className="text-sm text-muted">
          Read from the advert. Correct anything that&apos;s wrong, or change the price here.
        </p>
        <form action={updateFoundCarAction} className="mt-3 space-y-3">
          <input type="hidden" name="id" value={car.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            {fields.map(([name, label, value, required]) => (
              <div key={name}>
                <label className="label" htmlFor={`f-${name}`}>
                  {label}
                </label>
                <input
                  id={`f-${name}`}
                  name={name}
                  defaultValue={value ?? ""}
                  required={required}
                  className="input"
                />
              </div>
            ))}
          </div>
          <button className="btn-secondary">Save details</button>
        </form>
      </section>

      <details className="card p-4 text-sm">
        <summary className="cursor-pointer font-semibold">The advert as you pasted it</summary>
        <p className="mt-2 whitespace-pre-line">{car.advertText}</p>
      </details>

      <form action={deleteFoundCarAction}>
        <input type="hidden" name="id" value={car.id} />
        <button className="btn-secondary text-red-700">Remove from shortlist</button>
      </form>
    </article>
  );
}
