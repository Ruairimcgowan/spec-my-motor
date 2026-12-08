import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { NlSearchBox } from "@/components/nl-search-box";
import { SOURCE_LABELS } from "@/lib/matching/labels";
import { siteStats } from "@/lib/site/stats";
import { parseSpec } from "@/lib/spec";
import { searchHref } from "@/lib/spec-url";

const EXAMPLES = [
  {
    label: "M3 Competition, Isle of Man Green, carbon buckets",
    spec: { make: "BMW", models: ["M3"], paintCodes: ["C4P"], mustHave: ["48C"] },
  },
  {
    label: "330e Touring with a heated wheel, under £35k",
    spec: {
      make: "BMW",
      models: ["3 Series"],
      bodies: ["Touring"],
      fuels: ["Plug-in hybrid"],
      priceMax: 35000,
      mustHave: ["feature:heated_steering_wheel"],
    },
  },
  {
    label: "Audi S4 Avant with Bang & Olufsen",
    spec: { make: "Audi", models: ["S4"], bodies: ["Avant"], mustHave: ["9VS"] },
  },
  {
    label: "Every option ticked, any G80 M3",
    spec: { make: "BMW", models: ["M3"], allOptions: true },
  },
];

export default function Home(props: PageProps<"/">) {
  return (
    <div>
      <Suspense>
        <DeletedNotice searchParams={props.searchParams} />
      </Suspense>
      <section className="border-b border-line bg-white">
        <div className="mx-auto max-w-4xl px-4 py-14 text-center sm:py-20">
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
            Spec it like new. <span className="text-brand">Find it used.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">
            Search used cars in Northern Ireland by exact factory spec — colour, wheels, packs and
            individual options — and get an email the moment one is listed.
          </p>
          <div className="mx-auto mt-8 max-w-2xl text-left">
            <NlSearchBox large />
          </div>
          <p className="mt-3 text-sm text-muted">
            or{" "}
            <Link href="/search" className="text-brand underline">
              build your spec option by option
            </Link>
          </p>
          <ul className="mt-6 flex flex-wrap justify-center gap-2 text-sm">
            {EXAMPLES.map((e) => (
              <li key={e.label}>
                <Link href={searchHref(parseSpec(e.spec))} className="chip hover:border-brand">
                  {e.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Suspense fallback={<div className="h-24" />}>
        <Stats />
      </Suspense>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-bold">How it works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            [
              "Say exactly what you want",
              "Pick the model, colour, wheels and options — or just type it in plain English. Mark each option as a must-have or a nice-to-have.",
            ],
            [
              "We check the factory build",
              "We decode each car's original options from its registration or VIN, so you see what it really left the factory with — not just what the advert says.",
            ],
            [
              "Get told the moment it's listed",
              "Save your search and we'll email you when a match appears — including near misses, like “9 of your 10 options, no heated seats”.",
            ],
          ].map(([title, body], i) => (
            <li key={title} className="card p-5">
              <span className="text-sm font-bold text-brand">Step {i + 1}</span>
              <h3 className="mt-1 font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-5xl gap-8 px-4 py-12 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold">We tell you how we know</h2>
            <p className="mt-3 text-muted">
              Every option on every car says where it came from. Only the factory build sheet is
              treated as fact; everything else is clearly labelled.
            </p>
            <Link href="/how-it-works" className="mt-4 inline-block text-brand underline">
              More about how it works
            </Link>
          </div>
          <ul className="space-y-2 text-sm">
            {(
              [
                ["build_sheet", "From the manufacturer's record for that exact car."],
                ["trim_standard", "Fitted to every car of that model and trim."],
                ["listing_text", "The dealer's advert says so. Worth checking."],
                ["photo_ai", "Looks fitted in the photos. Always check."],
              ] as const
            ).map(([source, body]) => (
              <li key={source} className="flex gap-3 rounded-lg border border-line p-3">
                <span
                  className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                    source === "build_sheet"
                      ? "bg-emerald-100 text-emerald-900"
                      : source === "trim_standard"
                        ? "bg-sky-100 text-sky-900"
                        : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {SOURCE_LABELS[source]}
                </span>
                <span className="text-muted">{body}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-xl font-bold">Sell premium cars in Northern Ireland?</h2>
            <p className="mt-1 text-sm text-muted">
              Get your stock in front of buyers who know exactly what they want. Free during our
              pilot.
            </p>
          </div>
          <Link href="/dealers" className="btn-primary">
            For dealers
          </Link>
        </div>
      </section>
    </div>
  );
}

async function DeletedNotice({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.deleted !== "1") return null;
  return (
    <p className="bg-emerald-50 px-4 py-3 text-center text-sm text-emerald-900">
      Your account and saved searches have been deleted.
    </p>
  );
}

async function Stats() {
  await io(); // reads live data (and the time): render per request
  const s = await siteStats(getDb());
  if (!s.live) return null;
  const items = [
    [s.live.toLocaleString("en-GB"), s.live === 1 ? "car for sale" : "cars for sale"],
    [String(s.dealers), s.dealers === 1 ? "dealer" : "dealers"],
    [`${Math.round((s.decoded / s.live) * 100)}%`, "with a decoded build sheet"],
    [s.catalogOptions.toLocaleString("en-GB"), "factory options you can search by"],
  ];
  return (
    <section className="mx-auto max-w-5xl px-4 pt-10">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map(([value, label]) => (
          <div key={label} className="card flex flex-col-reverse p-4 text-center">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
