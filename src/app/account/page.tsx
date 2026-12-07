import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { deleteSearchAction, updateSearchAction } from "@/app/actions/searches";
import { signOutAction } from "@/app/actions/auth";
import { matchCounts } from "@/lib/alerts";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { listSavedSearches } from "@/lib/saved-searches";
import { loadCatalog } from "@/lib/search";
import { describeSpec } from "@/lib/spec-describe";
import { parseSpec } from "@/lib/spec";
import { searchHref } from "@/lib/spec-url";

export const metadata: Metadata = { title: "My searches" };

export default function AccountPage(props: PageProps<"/account">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Account searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Account({ searchParams }: { searchParams: PageProps<"/account">["searchParams"] }) {
  const user = await requireUser("/account");
  const savedId = Number((await searchParams).saved) || null;
  const db = getDb();
  const [searches, catalog] = await Promise.all([listSavedSearches(db, user.id), loadCatalog(db)]);
  const counts = await matchCounts(
    db,
    searches.map((s) => s.id),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">My searches</h1>
          <p className="text-sm text-muted">Signed in as {user.email}</p>
        </div>
        <form action={signOutAction}>
          <button className="btn-secondary">Sign out</button>
        </form>
      </div>
      {savedId && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          Search saved. We&apos;ll email you when a new car matches.
        </p>
      )}
      {searches.length === 0 && (
        <div className="card p-6 text-sm">
          No saved searches yet.{" "}
          <Link href="/search" className="text-brand underline">
            Build a search
          </Link>{" "}
          and press “Save &amp; alert me”.
        </div>
      )}
      <ul className="space-y-3">
        {searches.map((s) => {
          const spec = parseSpec(s.spec);
          return (
            <li key={s.id} className={`card p-4 ${s.active ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={searchHref(spec)}
                    className="font-semibold text-brand hover:underline"
                  >
                    {s.name}
                  </Link>
                  {s.naturalLanguageText && (
                    <p className="text-sm italic">“{s.naturalLanguageText}”</p>
                  )}
                  <p className="text-sm text-muted">{describeSpec(spec, catalog)}</p>
                  <p className="mt-1 text-xs text-muted">
                    {counts.get(s.id) ?? 0} live matches · alerts{" "}
                    {s.active ? (s.alertFrequency === "daily" ? "daily" : "instantly") : "paused"}
                    {s.includeNearMisses ? " · incl. near misses" : ""} · saved{" "}
                    {formatDate(s.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <form action={updateSearchAction}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value={String(!s.active)} />
                    <button className="btn-secondary py-1">{s.active ? "Pause" : "Resume"}</button>
                  </form>
                  <form action={updateSearchAction}>
                    <input type="hidden" name="id" value={s.id} />
                    <input
                      type="hidden"
                      name="frequency"
                      value={s.alertFrequency === "daily" ? "instant" : "daily"}
                    />
                    <button className="btn-secondary py-1">
                      {s.alertFrequency === "daily" ? "Switch to instant" : "Switch to daily"}
                    </button>
                  </form>
                  <form action={deleteSearchAction}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="btn-secondary py-1 text-red-700">Delete</button>
                  </form>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
