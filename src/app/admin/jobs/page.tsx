import { Suspense } from "react";
import { getDb } from "@/db/client";
import { retryJobAction, runTickAction } from "@/app/actions/admin";
import { Flash, Table, when } from "@/components/admin";
import { jobSummary } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";

export default function JobsPage(props: PageProps<"/admin/jobs">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Jobs searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Jobs({ searchParams }: { searchParams: PageProps<"/admin/jobs">["searchParams"] }) {
  await requireAdmin();
  const [params, s] = await Promise.all([searchParams, jobSummary(getDb())]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Background jobs</h1>
        <form action={runTickAction}>
          <button className="btn-secondary">Run the worker once now</button>
        </form>
      </div>
      <Flash params={params} />
      <p className="text-sm text-muted">
        The worker (<code>npm run worker</code>, or the <code>/api/cron/tick</code> endpoint) runs
        these: alert matching, decoding, and AI extraction when enabled. Failed jobs are retried
        with growing gaps, up to 5 times.
      </p>
      <Table head={["Type", "Status", "Count"]}>
        {s.byStatus.map((r) => (
          <tr key={`${r.type}-${r.status}`}>
            <td className="px-3 py-2">{r.type}</td>
            <td className="px-3 py-2">{r.status}</td>
            <td className="px-3 py-2">{r.n}</td>
          </tr>
        ))}
      </Table>
      {[
        ["Failed (gave up)", s.failed, true],
        ["Retrying", s.retrying, false],
      ].map(([title, rows, canRetry]) => (
        <section key={String(title)} className="space-y-2">
          <h2 className="font-semibold">{String(title)}</h2>
          <Table head={["#", "Type", "Payload", "Attempts", "Updated", "Error", ""]}>
            {(rows as typeof s.failed).map((j) => (
              <tr key={j.id}>
                <td className="px-3 py-2">{j.id}</td>
                <td className="px-3 py-2">{j.type}</td>
                <td className="px-3 py-2 font-mono text-xs">{JSON.stringify(j.payload)}</td>
                <td className="px-3 py-2">{j.attempts}</td>
                <td className="px-3 py-2">{when(j.updatedAt)}</td>
                <td className="max-w-md px-3 py-2 text-xs text-red-800">{j.lastError}</td>
                <td className="px-3 py-2">
                  {canRetry && (
                    <form action={retryJobAction}>
                      <input type="hidden" name="id" value={j.id} />
                      <button className="btn-secondary px-2 py-1 text-xs">Retry</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {(rows as unknown[]).length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-muted">
                  None.
                </td>
              </tr>
            )}
          </Table>
        </section>
      ))}
    </div>
  );
}
