import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { dealerConsentAction, dealerFeedAction } from "@/app/actions/admin";
import { Flash, Table, when } from "@/components/admin";
import { requireAdmin } from "@/lib/auth/session";
import { FEED_FIELDS } from "@/lib/ingest";

export default function DealerPage(props: PageProps<"/admin/dealers/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Dealer params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dealer({
  params,
  searchParams,
}: {
  params: PageProps<"/admin/dealers/[id]">["params"];
  searchParams: PageProps<"/admin/dealers/[id]">["searchParams"];
}) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = getDb();
  const [[dealer], runs, query] = await Promise.all([
    db.select().from(t.dealers).where(eq(t.dealers.id, id)),
    db
      .select()
      .from(t.feedRuns)
      .where(eq(t.feedRuns.dealerId, id))
      .orderBy(desc(t.feedRuns.id))
      .limit(20),
    searchParams,
  ]);
  if (!dealer) notFound();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/dealers" className="text-sm text-muted underline">
          ← Dealers
        </Link>
        <h1 className="text-2xl font-bold">{dealer.name}</h1>
        <p className="text-sm text-muted">
          {[dealer.address, dealer.town, dealer.postcode].filter(Boolean).join(", ")} ·{" "}
          {[dealer.phone, dealer.email, dealer.website].filter(Boolean).join(" · ") ||
            "no contact details"}
        </p>
      </div>
      <Flash params={query} />

      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-semibold">Consent</h2>
        {dealer.consentGivenAt ? (
          <>
            <p className="text-sm">
              <span className="font-semibold text-emerald-800">
                Recorded {when(dealer.consentGivenAt)}.
              </span>{" "}
              {dealer.consentNotes}
            </p>
            <form action={dealerConsentAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={dealer.id} />
              <input type="hidden" name="given" value="0" />
              <label className="block grow">
                <span className="label">Reason (optional)</span>
                <input name="notes" className="input" />
              </label>
              <button className="btn-secondary text-red-800">
                Withdraw consent and hide their cars
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="text-sm text-red-800">
              No consent on record — this dealer&apos;s feed will not be imported.
              {dealer.consentNotes && ` (${dealer.consentNotes})`}
            </p>
            <form action={dealerConsentAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={dealer.id} />
              <input type="hidden" name="given" value="1" />
              <label className="block grow">
                <span className="label">How, when and where the agreement is filed</span>
                <input name="notes" required minLength={5} className="input" />
              </label>
              <button className="btn-primary">Record consent</button>
            </form>
          </>
        )}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-semibold">Stock feed</h2>
        <form action={dealerFeedAction} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={dealer.id} />
          <label className="block">
            <span className="label">Format</span>
            <select name="feedType" defaultValue={dealer.feedType} className="input">
              <option value="manual">None (add cars by hand)</option>
              <option value="csv">CSV</option>
              <option value="xml">XML</option>
              <option value="json">JSON</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Feed URL (https)</span>
            <input name="feedUrl" defaultValue={dealer.feedUrl ?? ""} className="input" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Field mapping (JSON, optional)</span>
            <textarea
              name="mapping"
              rows={6}
              className="input font-mono text-xs"
              defaultValue={dealer.feedMapping ? JSON.stringify(dealer.feedMapping, null, 2) : ""}
              placeholder={`{\n  "listPath": "stock.vehicle",\n  "fields": { "price": "RetailPrice", "vrm": "RegNo" },\n  "defaultMake": "BMW"\n}`}
            />
            <span className="mt-1 block text-xs text-muted">
              Only needed when column names aren&apos;t the usual ones. Fields:{" "}
              {FEED_FIELDS.join(", ")}.
            </span>
          </label>
          <div className="sm:col-span-2">
            <button className="btn-primary">Save feed settings</button>
            <Link href="/admin/feeds" className="ml-3 text-sm underline">
              Upload a feed file
            </Link>
          </div>
        </form>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Feed runs</h2>
        <Table
          head={["Started", "Cars", "New", "Updated", "Sold", "Missing", "Removed", "Problems"]}
        >
          {runs.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-2">{when(r.startedAt)}</td>
              <td className="px-3 py-2">{r.stats?.valid ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.created ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.updated ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.sold ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.missing ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.removed ?? 0}</td>
              <td className="whitespace-pre-line px-3 py-2 text-xs text-red-800">{r.error}</td>
            </tr>
          ))}
          {runs.length === 0 && (
            <tr>
              <td colSpan={8} className="px-3 py-4 text-muted">
                No feed runs yet.
              </td>
            </tr>
          )}
        </Table>
      </section>
    </div>
  );
}
