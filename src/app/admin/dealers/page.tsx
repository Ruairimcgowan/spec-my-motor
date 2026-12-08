import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { createDealerAction } from "@/app/actions/admin";
import { Flash, Table, when } from "@/components/admin";
import { listDealers } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { NI_TOWNS } from "@/lib/matching/geo";

export default function DealersPage(props: PageProps<"/admin/dealers">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Dealers searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dealers({
  searchParams,
}: {
  searchParams: PageProps<"/admin/dealers">["searchParams"];
}) {
  await requireAdmin();
  const [params, dealers] = await Promise.all([searchParams, listDealers(getDb())]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dealers</h1>
      <Flash params={params} />
      <Table head={["Dealer", "Town", "Consent", "Feed", "Live cars", "Last feed run"]}>
        {dealers.map(({ dealer: d, live, lastRunAt }) => (
          <tr key={d.id}>
            <td className="px-3 py-2">
              <Link href={`/admin/dealers/${d.id}`} className="font-medium text-brand underline">
                {d.name}
              </Link>
              {d.isDemo && <span className="chip ml-2">Demo</span>}
            </td>
            <td className="px-3 py-2">{d.town}</td>
            <td className="px-3 py-2">
              {d.consentGivenAt ? (
                <span className="text-emerald-800">✓ {when(d.consentGivenAt)}</span>
              ) : (
                <span className="text-red-700">None — not imported</span>
              )}
            </td>
            <td className="px-3 py-2">
              {d.feedType === "manual" ? "Manual" : d.feedType.toUpperCase()}
            </td>
            <td className="px-3 py-2">{live}</td>
            <td className="px-3 py-2">{when(lastRunAt)}</td>
          </tr>
        ))}
      </Table>

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Add a dealer</h2>
          <p className="text-sm text-muted">
            Business contact details only. We only import cars from dealers who have agreed in
            writing — tick the box once you have that agreement and say where it is.
          </p>
        </div>
        <form action={createDealerAction} className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Business name</span>
            <input name="name" required className="input" />
          </label>
          <label className="block">
            <span className="label">Town</span>
            <select name="town" className="input" required>
              {NI_TOWNS.map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Address</span>
            <input name="address" className="input" />
          </label>
          <label className="block">
            <span className="label">Postcode</span>
            <input name="postcode" className="input" placeholder="BT1 1AA" />
          </label>
          <label className="block">
            <span className="label">Business phone</span>
            <input name="phone" className="input" />
          </label>
          <label className="block">
            <span className="label">Business email</span>
            <input name="email" type="email" className="input" placeholder="sales@…" />
          </label>
          <label className="block">
            <span className="label">Website</span>
            <input name="website" className="input" placeholder="https://" />
          </label>
          <label className="block">
            <span className="label">Stock feed</span>
            <select name="feedType" className="input" defaultValue="manual">
              <option value="manual">None (add cars by hand)</option>
              <option value="csv">CSV</option>
              <option value="xml">XML</option>
              <option value="json">JSON</option>
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Feed URL (optional, https only — fetched every 6 hours)</span>
            <input
              name="feedUrl"
              className="input"
              placeholder="https://dealer.example/stock.csv"
            />
          </label>
          <label className="flex items-start gap-2 sm:col-span-2">
            <input type="checkbox" name="consent" className="mt-1" />
            <span className="text-sm">
              The dealer has agreed in writing to SpecMyMotor listing their stock.
            </span>
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Consent record (how, when, where it&apos;s filed)</span>
            <input
              name="consentNotes"
              className="input"
              placeholder="Signed pilot agreement, 3 Dec 2026 — Drive/Dealers/Harbour View.pdf"
            />
          </label>
          <div className="sm:col-span-2">
            <button className="btn-primary">Add dealer</button>
          </div>
        </form>
      </section>
    </div>
  );
}
