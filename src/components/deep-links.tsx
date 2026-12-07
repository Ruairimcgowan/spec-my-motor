import { deepLinksFor } from "@/lib/deeplinks";
import type { SearchSpec } from "@/lib/spec";

export function DeepLinks({ spec }: { spec: SearchSpec }) {
  const links = deepLinksFor(spec);
  return (
    <div className="card p-4">
      <h2 className="font-semibold">Also check other sites</h2>
      <p className="mb-2 text-xs text-muted">
        These open the other site&apos;s own search. We don&apos;t copy their listings, so they
        won&apos;t show factory options.
      </p>
      <ul className="space-y-1 text-sm">
        {links.map((l) => (
          <li key={l.site}>
            <a
              className="font-medium text-brand underline"
              href={`/go?to=${encodeURIComponent(l.url)}&site=${encodeURIComponent(l.site)}`}
              rel="nofollow noopener"
              target="_blank"
            >
              {l.label} ↗
            </a>
            {l.note && <span className="block text-xs text-muted">{l.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
