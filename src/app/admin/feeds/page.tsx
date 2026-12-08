import Link from "next/link";
import { Suspense } from "react";
import { asc, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { uploadFeedAction } from "@/app/actions/admin";
import { Flash, Table, when } from "@/components/admin";
import { recentFeedRuns } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";

export default function FeedsPage(props: PageProps<"/admin/feeds">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Feeds searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Feeds({
  searchParams,
}: {
  searchParams: PageProps<"/admin/feeds">["searchParams"];
}) {
  await requireAdmin();
  const db = getDb();
  const [params, runs, dealers] = await Promise.all([
    searchParams,
    recentFeedRuns(db),
    db
      .select({ id: t.dealers.id, name: t.dealers.name })
      .from(t.dealers)
      .where(isNotNull(t.dealers.consentGivenAt))
      .orderBy(asc(t.dealers.name)),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dealer feeds</h1>
      <Flash params={params} />
      <section className="card space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Upload a stock file</h2>
          <p className="text-sm text-muted">
            CSV, XML or JSON from a dealer who has agreed to take part. Cars missing from two
            uploads in a row are marked removed. Try the files in <code>samples/feeds/</code>.
          </p>
        </div>
        <form action={uploadFeedAction} className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="label">Dealer</span>
            <select name="dealerId" className="input" required>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">File</span>
            <input
              type="file"
              name="file"
              required
              accept=".csv,.xml,.json,text/csv,application/xml,application/json"
              className="input"
            />
          </label>
          <label className="block">
            <span className="label">Format</span>
            <select name="type" className="input" defaultValue="auto">
              <option value="auto">Detect</option>
              <option value="csv">CSV</option>
              <option value="xml">XML</option>
              <option value="json">JSON</option>
            </select>
          </label>
          <div className="sm:col-span-3">
            <button className="btn-primary">Import</button>
          </div>
        </form>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Recent runs</h2>
        <Table
          head={["Dealer", "Started", "Rows", "Valid", "New", "Updated", "Removed", "Problems"]}
        >
          {runs.map(({ run: r, dealerName }) => (
            <tr key={r.id}>
              <td className="px-3 py-2">
                <Link href={`/admin/dealers/${r.dealerId}`} className="underline">
                  {dealerName}
                </Link>
              </td>
              <td className="px-3 py-2">{when(r.startedAt)}</td>
              <td className="px-3 py-2">{r.stats?.rows ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.valid ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.created ?? 0}</td>
              <td className="px-3 py-2">{r.stats?.updated ?? 0}</td>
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
