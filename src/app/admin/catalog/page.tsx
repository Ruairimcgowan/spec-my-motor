import { Suspense } from "react";
import { getDb } from "@/db/client";
import { Table } from "@/components/admin";
import { requireAdmin } from "@/lib/auth/session";
import { CATEGORY_LABELS } from "@/lib/format";
import { asc } from "drizzle-orm";
import * as t from "@/db/schema";

export default function CatalogPage(props: PageProps<"/admin/catalog">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Catalog searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Catalog({
  searchParams,
}: {
  searchParams: PageProps<"/admin/catalog">["searchParams"];
}) {
  await requireAdmin();
  const [params, rows] = await Promise.all([
    searchParams,
    getDb()
      .select()
      .from(t.optionCatalog)
      .orderBy(asc(t.optionCatalog.make), asc(t.optionCatalog.category), asc(t.optionCatalog.code)),
  ]);
  const onlyUnverified = params.unverified === "1";
  const shown = onlyUnverified ? rows.filter((r) => !r.verified) : rows;
  const unverified = rows.filter((r) => !r.verified).length;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Option catalogue</h1>
      <p className="text-sm text-muted">
        {rows.length} options, {unverified} not yet verified against a primary source. Unverified
        codes still work in search, but check them (e.g. against a real build sheet) before relying
        on them. Edit <code>src/seed/catalog.ts</code> to change the catalogue.
      </p>
      <p className="text-sm">
        <a href={onlyUnverified ? "?" : "?unverified=1"} className="text-brand underline">
          {onlyUnverified ? "Show all" : `Show only the ${unverified} unverified`}
        </a>
      </p>
      <Table head={["Make", "Code", "Name", "Category", "Applies to", "Verified", "Source"]}>
        {shown.map((r) => (
          <tr key={`${r.make}-${r.code}`} className={r.verified ? "" : "bg-amber-50"}>
            <td className="px-3 py-2">{r.make}</td>
            <td className="px-3 py-2 font-mono">{r.code}</td>
            <td className="px-3 py-2">
              {r.name}
              {r.isPack && r.packContents.length > 0 && (
                <div className="text-xs text-muted">includes {r.packContents.join(", ")}</div>
              )}
            </td>
            <td className="px-3 py-2">{CATEGORY_LABELS[r.category] ?? r.category}</td>
            <td className="px-3 py-2">{r.appliesTo.join(", ") || "all"}</td>
            <td className="px-3 py-2">{r.verified ? "✓" : "Unverified"}</td>
            <td className="max-w-sm px-3 py-2 text-xs text-muted">{r.sourceNote}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
