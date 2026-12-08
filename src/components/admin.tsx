import Link from "next/link";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth/session";

export const ADMIN_LINKS = [
  ["/admin", "Dashboard"],
  ["/admin/dealers", "Dealers"],
  ["/admin/cars", "Cars"],
  ["/admin/feeds", "Feeds"],
  ["/admin/jobs", "Jobs"],
  ["/admin/catalog", "Catalogue"],
  ["/admin/outbox", "Emails"],
  ["/admin/analytics", "Analytics"],
] as const;

/** Renders children only for admins (others are redirected). Use inside <Suspense>. */
export async function AdminOnly({ children }: { children: ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}

export function AdminNav() {
  return (
    <nav className="flex flex-wrap gap-1 border-b border-line pb-2 text-sm">
      {ADMIN_LINKS.map(([href, label]) => (
        <Link key={href} href={href} className="rounded-md px-3 py-1.5 font-medium hover:bg-white">
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Shows ?ok= / ?error= messages left by admin actions. */
export function Flash({ params }: { params: Record<string, string | string[] | undefined> }) {
  const ok = typeof params.ok === "string" ? params.ok : null;
  const error = typeof params.error === "string" ? params.error : null;
  if (!ok && !error) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={`rounded-lg p-3 text-sm ${error ? "bg-red-50 text-red-900" : "bg-emerald-50 text-emerald-900"}`}
    >
      {error ?? ok}
    </p>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-slate-50 text-xs uppercase tracking-wide text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;

export function when(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(new Date(d));
}
