import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { DailyBars } from "@/components/daily-bars";
import { Stat, Table, when } from "@/components/admin";
import { pilotMetrics } from "@/lib/admin/analytics";
import { requireAdmin } from "@/lib/auth/session";

export default function AnalyticsPage(props: PageProps<"/admin/analytics">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Analytics searchParams={props.searchParams} />
    </Suspense>
  );
}

const RANGES = [7, 30, 90] as const;

function change(current: number, previous: number) {
  if (!previous) return current ? "new this period" : "no change";
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% vs previous period`;
}

async function Analytics({
  searchParams,
}: {
  searchParams: PageProps<"/admin/analytics">["searchParams"];
}) {
  await requireAdmin();
  const sp = await searchParams;
  const days = RANGES.find((r) => String(r) === sp.days) ?? 30;
  const m = await pilotMetrics(getDb(), days);
  const series = (name: string) => m.daily.map((d) => ({ day: d.day, value: d.counts[name] ?? 0 }));
  const tot = m.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pilot analytics</h1>
          <p className="text-sm text-muted">
            From our own event log — no third-party trackers. Last {days} days.
          </p>
        </div>
        <div className="flex gap-1 text-sm" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin/analytics?days=${r}`}
              aria-current={r === days ? "page" : undefined}
              className={`rounded-md border px-3 py-1.5 ${r === days ? "border-brand bg-brand text-white" : "border-line bg-white"}`}
            >
              {r} days
            </Link>
          ))}
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">The three pilot measures</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat
            label="Saved searches created"
            value={tot.saved_search_created.current}
            sub={`${change(tot.saved_search_created.current, tot.saved_search_created.previous)} · ${m.savedSearches.active} active, ${m.savedSearches.users} people`}
          />
          <Stat
            label="Alerts sent"
            value={tot.alert_sent.current}
            sub={change(tot.alert_sent.current, tot.alert_sent.previous)}
          />
          <Stat
            label="Click-throughs to dealers"
            value={tot.dealer_click.current}
            sub={`${change(tot.dealer_click.current, tot.dealer_click.previous)} · plus ${tot.deep_link_click.current} to other sites`}
          />
          <Stat
            label="Alert → car views"
            value={m.alertClickThroughs}
            sub={
              m.alertClickRate === null
                ? "no alerts sent yet"
                : `${Math.round(m.alertClickRate * 100)}% of alerts opened a car`
            }
          />
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <DailyBars title="Saved searches created" data={series("saved_search_created")} />
        <DailyBars title="Alerts sent" data={series("alert_sent")} />
        <DailyBars title="Clicks to dealers" data={series("dealer_click")} />
        <DailyBars title="Searches" data={series("search")} />
        <DailyBars title="Car pages viewed" data={series("listing_view")} />
        <DailyBars title="Sign-ins" data={series("login")} />
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">By dealer</h2>
        <p className="text-sm text-muted">
          What each pilot dealer gets from us — useful for the &ldquo;is this worth it?&rdquo;
          conversation.
        </p>
        <Table head={["Dealer", "Live cars", "Car views", "Clicks to dealer", "From alerts"]}>
          {m.perDealer.map((d) => (
            <tr key={d.id}>
              <td className="px-3 py-2">
                <Link href={`/admin/dealers/${d.id}`} className="underline">
                  {d.name}
                </Link>
                <span className="text-muted">
                  {d.town ? `, ${d.town}` : ""}
                  {d.consent ? "" : " · no consent"}
                </span>
              </td>
              <td className="px-3 py-2">{d.liveCars}</td>
              <td className="px-3 py-2">{d.views}</td>
              <td className="px-3 py-2">{d.clicks}</td>
              <td className="px-3 py-2">{d.fromAlerts}</td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <h2 className="font-semibold">Plain-English searches</h2>
          <p className="text-sm text-muted">
            {m.nl.count} in this period
            {m.nl.count
              ? ` · ${m.nl.viaAi} read by AI, ${m.nl.count - m.nl.viaAi} by the keyword reader`
              : ""}
            . Assistant messages: {tot.assistant_message.current}.
          </p>
          <Table head={["Request", "When"]}>
            {m.nl.recent.map((r, i) => (
              <tr key={i}>
                <td className="px-3 py-2">{r.q}</td>
                <td className="px-3 py-2 whitespace-nowrap text-muted">{when(r.at)}</td>
              </tr>
            ))}
          </Table>
        </div>
        <div className="space-y-2">
          <h2 className="font-semibold">Asked for, but not understood</h2>
          <p className="text-sm text-muted">
            Things buyers ask for that aren&apos;t in our catalogue or vocabulary yet — candidates
            to add.
          </p>
          <Table head={["Phrase", "Times"]}>
            {m.nl.topUnmatched.map(([phrase, n]) => (
              <tr key={phrase}>
                <td className="px-3 py-2">{phrase}</td>
                <td className="px-3 py-2">{n}</td>
              </tr>
            ))}
          </Table>
        </div>
      </section>

      <details className="card p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Daily numbers as a table</summary>
        <div className="mt-3 overflow-x-auto">
          <Table head={["Day", "Searches", "Saved", "Alerts", "Car views", "Dealer clicks"]}>
            {[...m.daily].reverse().map((d) => (
              <tr key={d.day}>
                <td className="px-3 py-1">{d.day}</td>
                <td className="px-3 py-1">{d.counts.search ?? 0}</td>
                <td className="px-3 py-1">{d.counts.saved_search_created ?? 0}</td>
                <td className="px-3 py-1">{d.counts.alert_sent ?? 0}</td>
                <td className="px-3 py-1">{d.counts.listing_view ?? 0}</td>
                <td className="px-3 py-1">{d.counts.dealer_click ?? 0}</td>
              </tr>
            ))}
          </Table>
        </div>
      </details>
    </div>
  );
}
