/**
 * The trim map: a model's trims placed by how much comes as standard (up) and how comfort- or
 * sport-focused they are (across). Filled dots have cars in the current results. Hover or focus
 * a dot for what the trim is; the same information is in the list underneath. Server-rendered,
 * hover via CSS only.
 */
import type { TrimGuide } from "@/lib/trims";

// Inset from the axes so dots at the ends don't sit on the axis lines or the frame edge.
const x = (character: number) => 6 + ((character + 2) / 4) * 88;
const y = (level: number) => 8 + ((level - 1) / 4) * 84;

export function TrimMap({ guide, counts }: { guide: TrimGuide; counts: Record<string, number> }) {
  const title = `${guide.make} ${guide.model} (${guide.generation}) trims`;
  return (
    <figure className="card overflow-hidden p-4">
      <figcaption>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-xs text-muted">
          Our guide to how the trims compare, not an official ranking. Filled dots have cars in
          these results. Hover or tap a trim for details.
        </p>
      </figcaption>

      <div className="mt-4 flex gap-2">
        {/* Y axis */}
        <div className="flex w-14 shrink-0 flex-col justify-between pb-6 text-right text-[11px] text-muted">
          <span>Top spec</span>
          <span className="-rotate-90 whitespace-nowrap">More as standard</span>
          <span>Entry</span>
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="relative h-56 border-b border-l border-line"
            role="img"
            aria-label={`${title}: ${guide.trims
              .map(
                (t) =>
                  `${t.name}, level ${t.level} of 5, ${t.character < 0 ? guide.axis[0] : guide.axis[1]}-leaning`,
              )
              .join("; ")}`}
          >
            {/* Recessive guide: the comfort/sport midline. */}
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-line" />
            {guide.trims.map((t) => {
              const n = counts[t.name] ?? 0;
              // Labels hang towards the middle of the map unless the guide says otherwise.
              const right = t.labelSide ? t.labelSide === "left" : x(t.character) > 62;
              return (
                <div
                  key={t.name}
                  className="group absolute z-10 hover:z-20 focus-within:z-20"
                  style={{ left: `${x(t.character)}%`, bottom: `${y(t.level)}%` }}
                >
                  <button
                    type="button"
                    aria-label={`${t.name}: ${t.summary}${n ? ` ${n} in these results.` : ""}`}
                    className={`absolute top-0 left-0 flex items-center gap-1.5 whitespace-nowrap ${right ? "flex-row-reverse" : ""}`}
                    // Centre the 28px dot target on the point; the label hangs off to one side.
                    style={{
                      transform: `translate(${right ? "calc(-100% + 14px)" : "-14px"}, -50%)`,
                    }}
                  >
                    <span className="flex h-7 w-7 items-center justify-center">
                      <span
                        className={`h-3 w-3 rounded-full border-2 border-brand ring-2 ring-white transition-transform group-hover:scale-125 ${n ? "bg-brand" : "bg-white"}`}
                      />
                    </span>
                    <span className="rounded bg-white/85 px-1 text-xs text-foreground">
                      {t.name}
                      {n > 0 && <span className="ml-1 text-muted">({n})</span>}
                    </span>
                  </button>
                  <div
                    role="tooltip"
                    className={`invisible absolute w-64 max-w-[65vw] rounded-lg border border-line bg-white p-3 text-xs leading-relaxed opacity-0 shadow-lg transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${right ? "right-0" : "left-0"} ${t.level <= 2.5 ? "bottom-4" : "top-4"}`}
                  >
                    <p className="font-semibold">
                      {t.name}
                      {t.years && <span className="font-normal text-muted"> · {t.years}</span>}
                    </p>
                    <p className="mt-1">{t.summary}</p>
                    <p className="mt-1 text-muted">
                      {n
                        ? `${n} ${n === 1 ? "car" : "cars"} in these results.`
                        : "None in these results."}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          {/* X axis */}
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>← {guide.axis[0]}</span>
            <span>{guide.axis[1]} →</span>
          </div>
        </div>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-brand underline">Show as a list</summary>
        <ul className="mt-2 divide-y divide-line">
          {[...guide.trims]
            .sort((a, b) => a.level - b.level || a.character - b.character)
            .map((t) => (
              <li key={t.name} className="py-1.5">
                <span className="font-semibold">{t.name}</span>
                {t.years && <span className="text-muted"> · {t.years}</span>}
                {counts[t.name] ? (
                  <span className="text-muted"> · {counts[t.name]} in these results</span>
                ) : null}
                <p className="text-xs text-muted">{t.summary}</p>
              </li>
            ))}
        </ul>
      </details>
    </figure>
  );
}
