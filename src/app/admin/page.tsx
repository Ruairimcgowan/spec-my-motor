import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Stat, Table, pounds, when } from "@/components/admin";
import { dashboardStats, recentApiUsage, recentFeedRuns } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";

export default function AdminDashboard() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await requireAdmin();
  const db = getDb();
  const [s, runs, usage] = await Promise.all([
    dashboardStats(db),
    recentFeedRuns(db, 8),
    recentApiUsage(db, 10),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Live cars"
          value={s.listings.live}
          sub={`${s.listings.sold} sold · ${s.listings.removed} removed`}
        />
        <Stat
          label="Dealers"
          value={s.dealers.consented}
          sub={`with consent, of ${s.dealers.total}`}
        />
        <Stat
          label="Decoded"
          value={`${s.vehicles.decoded}/${s.vehicles.total}`}
          sub="vehicles with a build sheet"
        />
        <Stat label="Users" value={s.users} sub={`${s.activeSearches} active saved searches`} />
        <Stat
          label="Alerts this week"
          value={s.alertsSentThisWeek}
          sub={`${s.emailsThisWeek} emails sent`}
        />
        <Stat
          label="Jobs"
          value={s.jobs.pending}
          sub={
            <>
              pending ·{" "}
              <Link href="/admin/jobs" className={s.jobs.failed ? "text-red-700 underline" : ""}>
                {s.jobs.failed} failed
              </Link>
            </>
          }
        />
        <Stat
          label={`Decode spend (${s.decode.provider})`}
          value={pounds(s.decode.todayPence)}
          sub={`today, cap ${pounds(s.decode.dailyCapPence)} · month ${pounds(s.decode.monthPence)} of ${pounds(s.decode.monthlyCapPence)}${s.decode.provider === "mock" ? " (simulated)" : ""}`}
        />
        <Stat
          label="AI spend"
          value={s.ai.enabled ? pounds(s.ai.todayPence) : "Off"}
          sub={
            s.ai.enabled
              ? `today, ${s.ai.callsToday} calls, cap ${pounds(s.ai.dailyCapPence)}`
              : "AI_ENABLED=false — rule-based fallbacks in use"
          }
        />
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold">Recent feed runs</h2>
        <Table head={["Dealer", "Started", "Result"]}>
          {runs.map(({ run, dealerName }) => (
            <tr key={run.id}>
              <td className="px-3 py-2">{dealerName}</td>
              <td className="px-3 py-2">{when(run.startedAt)}</td>
              <td className="px-3 py-2">
                {run.stats &&
                  `${run.stats.valid ?? 0} cars (${run.stats.created ?? 0} new, ${run.stats.removed ?? 0} removed). `}
                {run.error && <span className="text-red-700">{run.error.split("\n")[0]}</span>}
              </td>
            </tr>
          ))}
          {runs.length === 0 && (
            <tr>
              <td colSpan={3} className="px-3 py-4 text-muted">
                No feed runs yet.{" "}
                <Link href="/admin/feeds" className="underline">
                  Import a feed
                </Link>
                .
              </td>
            </tr>
          )}
        </Table>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Recent paid API calls</h2>
        <Table head={["When", "Provider", "Kind", "Ref", "Cost", "Result"]}>
          {usage.map((u) => (
            <tr key={u.id}>
              <td className="px-3 py-2">{when(u.createdAt)}</td>
              <td className="px-3 py-2">{u.provider}</td>
              <td className="px-3 py-2">{u.kind}</td>
              <td className="px-3 py-2 font-mono text-xs">{u.ref}</td>
              <td className="px-3 py-2">{pounds(u.costPence)}</td>
              <td className="px-3 py-2">
                {u.success ? "OK" : <span className="text-red-700">{u.error}</span>}
              </td>
            </tr>
          ))}
          {usage.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-4 text-muted">
                No calls yet.
              </td>
            </tr>
          )}
        </Table>
      </section>
    </div>
  );
}
