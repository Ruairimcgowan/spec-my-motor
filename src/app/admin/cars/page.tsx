import Link from "next/link";
import { Suspense } from "react";
import { asc, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { addListingAction, decodeListingAction, setListingStatusAction } from "@/app/actions/admin";
import { Flash, Table, when } from "@/components/admin";
import { recentListings } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { formatPrice } from "@/lib/format";

export default function CarsPage(props: PageProps<"/admin/cars">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Cars searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Cars({ searchParams }: { searchParams: PageProps<"/admin/cars">["searchParams"] }) {
  await requireAdmin();
  const db = getDb();
  const [params, listings, dealers] = await Promise.all([
    searchParams,
    recentListings(db),
    db
      .select({ id: t.dealers.id, name: t.dealers.name })
      .from(t.dealers)
      .where(isNotNull(t.dealers.consentGivenAt))
      .orderBy(asc(t.dealers.name)),
  ]);
  const newId = typeof params.id === "string" ? params.id : null;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Cars</h1>
      <Flash params={params} />
      {newId && (
        <p className="text-sm">
          <Link href={`/cars/${newId}`} className="text-brand underline">
            View the car page →
          </Link>
        </p>
      )}

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Add a car by registration</h2>
          <p className="text-sm text-muted">
            We look up the factory build from the registration (or VIN), using the cache first. Paid
            lookups count towards the daily and monthly spend caps.
          </p>
        </div>
        <form action={addListingAction} className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="label">Dealer (with consent)</span>
            <select name="dealerId" className="input" required>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Registration</span>
            <input name="vrm" required className="input uppercase" placeholder="ABZ 1234" />
          </label>
          <label className="block">
            <span className="label">VIN (optional)</span>
            <input name="vin" className="input uppercase" maxLength={20} />
          </label>
          <label className="block">
            <span className="label">Make</span>
            <input name="make" required className="input" placeholder="BMW" />
          </label>
          <label className="block">
            <span className="label">Model</span>
            <input name="model" required className="input" placeholder="M3" />
          </label>
          <label className="block">
            <span className="label">Price (£)</span>
            <input name="price" required inputMode="numeric" className="input" />
          </label>
          <label className="block">
            <span className="label">Mileage</span>
            <input name="mileage" inputMode="numeric" className="input" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Title (optional — filled in from the decode)</span>
            <input name="title" className="input" />
          </label>
          <label className="block sm:col-span-3">
            <span className="label">Dealer&apos;s description</span>
            <textarea name="description" rows={3} className="input" />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Link to the dealer&apos;s advert (optional)</span>
            <input name="url" className="input" placeholder="https://" />
          </label>
          <label className="flex items-center gap-2 self-end pb-2">
            <input type="checkbox" name="decodeNow" defaultChecked />
            <span className="text-sm">Decode now</span>
          </label>
          <div className="sm:col-span-3">
            <button className="btn-primary">Add car</button>
          </div>
        </form>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Latest cars</h2>
        <Table head={["Car", "Dealer", "Price", "Source", "Build sheet", "Status", ""]}>
          {listings.map(({ listing: l, dealerName, decodedAt, decodeProvider }) => (
            <tr key={l.id}>
              <td className="px-3 py-2">
                <Link href={`/cars/${l.id}`} className="text-brand underline">
                  {l.title}
                </Link>
                <div className="font-mono text-xs text-muted">{l.vrm ?? l.sourceRef}</div>
              </td>
              <td className="px-3 py-2">{dealerName}</td>
              <td className="px-3 py-2">{formatPrice(l.price)}</td>
              <td className="px-3 py-2">{l.source.replace("_", " ")}</td>
              <td className="px-3 py-2">
                {decodedAt ? (
                  <span className="text-emerald-800">
                    ✓ {decodeProvider} {when(decodedAt)}
                  </span>
                ) : l.vehicleId ? (
                  <form action={decodeListingAction}>
                    <input type="hidden" name="listingId" value={l.id} />
                    <button className="btn-secondary px-2 py-1 text-xs">Decode now</button>
                  </form>
                ) : (
                  <span className="text-muted">no VIN/reg</span>
                )}
              </td>
              <td className="px-3 py-2">{l.status}</td>
              <td className="px-3 py-2">
                <form action={setListingStatusAction} className="flex gap-1">
                  <input type="hidden" name="listingId" value={l.id} />
                  {l.status === "live" ? (
                    <button name="status" value="sold" className="btn-secondary px-2 py-1 text-xs">
                      Mark sold
                    </button>
                  ) : (
                    <button name="status" value="live" className="btn-secondary px-2 py-1 text-xs">
                      Relist
                    </button>
                  )}
                </form>
              </td>
            </tr>
          ))}
        </Table>
      </section>
    </div>
  );
}
