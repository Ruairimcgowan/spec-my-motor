import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Table, when } from "@/components/admin";
import { recentOutbox } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { config } from "@/lib/config";

export default function OutboxPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Outbox />
    </Suspense>
  );
}

async function Outbox() {
  await requireAdmin();
  const emails = await recentOutbox(getDb());
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Emails</h1>
      <p className="text-sm text-muted">
        Every email is recorded here.{" "}
        {config.email.provider === "outbox"
          ? "EMAIL_PROVIDER=outbox: nothing is actually sent — open one to see what it would look like."
          : `Sent with ${config.email.provider}.`}
      </p>
      <Table head={["When", "To", "Subject", "Status"]}>
        {emails.map((e) => (
          <tr key={e.id}>
            <td className="px-3 py-2">{when(e.createdAt)}</td>
            <td className="px-3 py-2">{e.to}</td>
            <td className="px-3 py-2">
              <Link href={`/admin/outbox/${e.id}`} className="text-brand underline">
                {e.subject}
              </Link>
            </td>
            <td className="px-3 py-2">
              {e.error ? (
                <span className="text-red-700">{e.error}</span>
              ) : e.sentAt ? (
                `${e.provider === "outbox" ? "Recorded" : "Sent"} ✓`
              ) : (
                "Pending"
              )}
            </td>
          </tr>
        ))}
        {emails.length === 0 && (
          <tr>
            <td colSpan={4} className="px-3 py-4 text-muted">
              No emails yet.
            </td>
          </tr>
        )}
      </Table>
    </div>
  );
}
