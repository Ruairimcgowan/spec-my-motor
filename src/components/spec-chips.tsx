import Link from "next/link";
import type { CatalogIndex } from "@/lib/matching/catalog";
import { specChips } from "@/lib/spec-describe";
import type { SearchSpec } from "@/lib/spec";
import { searchHref } from "@/lib/spec-url";

const KIND_STYLE = {
  filter: "border-line bg-white",
  choice: "border-sky-200 bg-sky-50",
  must: "border-emerald-200 bg-emerald-50",
  nice: "border-amber-200 bg-amber-50",
} as const;

/** The search criteria as chips: × removes one, and options can switch must-have ↔ nice-to-have. */
export function SpecChips({ spec, catalog }: { spec: SearchSpec; catalog: CatalogIndex }) {
  const chips = specChips(spec, catalog);
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Search criteria">
      {chips.map((c) => (
        <li
          key={c.id}
          className={`flex items-center gap-1 rounded-full border py-1 pl-3 pr-1 text-sm ${KIND_STYLE[c.kind]}`}
        >
          {c.kind === "must" && (
            <span className="text-xs font-semibold text-emerald-800">Must</span>
          )}
          {c.kind === "nice" && <span className="text-xs font-semibold text-amber-800">Nice</span>}
          <span>{c.label}</span>
          {c.toggled && (
            <Link
              href={searchHref(c.toggled)}
              className="rounded-full px-1.5 text-xs text-muted underline hover:text-foreground"
              title={c.kind === "must" ? "Make this a nice-to-have" : "Make this a must-have"}
            >
              {c.kind === "must" ? "→ nice" : "→ must"}
            </Link>
          )}
          <Link
            href={searchHref(c.without)}
            aria-label={`Remove ${c.label}`}
            className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-black/5 hover:text-foreground"
          >
            ×
          </Link>
        </li>
      ))}
    </ul>
  );
}
