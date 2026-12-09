/**
 * The trim guide: a model's trims as a flow, each trim building on the one it comes after, with
 * branches where the range splits (sporty, luxury, performance). Collapsed to one line by default
 * so the cars stay at the top of the results. Trims with cars in the current results are outlined
 * and show the count. Left-to-right on wider screens, top-to-bottom on phones. Server-rendered.
 */
import {
  layoutTrimFlow,
  TRIM_KIND_LABELS,
  trimLadder,
  type TrimGuide,
  type TrimNode,
} from "@/lib/trims";

const NODE_W = 132;
const NODE_H = 50;

export function TrimMap({ guide, counts }: { guide: TrimGuide; counts: Record<string, number> }) {
  const flow = layoutTrimFlow(guide);
  const ladder = trimLadder(guide);
  const others = guide.trims.filter((t) => !ladder.includes(t.name)).map((t) => t.name);

  return (
    <details className="card group/trims text-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="font-semibold">
          {guide.model} ({guide.generation}) trims
        </span>
        <span className="text-muted">
          {ladder.join(" → ")}
          {others.length > 0 && <> · also {others.join(", ")}</>}
        </span>
        <span className="ml-auto text-xs text-brand underline">
          <span className="group-open/trims:hidden">Show trim guide</span>
          <span className="hidden group-open/trims:inline">Hide</span>
        </span>
      </summary>

      <div className="border-t border-line px-4 pt-3 pb-4">
        <p className="text-xs text-muted">
          Each trim builds on the one before it; the range splits where it branches. Our guide, not
          an official ranking. Outlined trims have cars in these results.
        </p>
        <div className="mt-3 hidden overflow-x-auto pb-1 sm:block">
          <Flow flow={flow} counts={counts} across />
        </div>
        <div className="mt-3 sm:hidden">
          <Flow flow={flow} counts={counts} across={false} />
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
          {guide.trims.map((t) => (
            <div key={t.name}>
              <dt className="inline font-semibold">{t.name}: </dt>
              <dd className="inline text-muted">{t.summary}</dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}

/** The boxes and connectors, laid out left-to-right (`across`) or top-to-bottom. */
function Flow({
  flow,
  counts,
  across,
}: {
  flow: ReturnType<typeof layoutTrimFlow>;
  counts: Record<string, number>;
  across: boolean;
}) {
  // "Along" is the build-on direction; "side" is between parallel branches.
  const gapAlong = across ? 28 : 18;
  const gapSide = 12;
  const box = (n: TrimNode) => {
    const along = n.col * ((across ? NODE_W : NODE_H) + gapAlong);
    const side = n.row * ((across ? NODE_H : NODE_W) + gapSide);
    return across ? { x: along, y: side } : { x: side, y: along };
  };
  const width = across
    ? flow.cols * (NODE_W + gapAlong) - gapAlong
    : flow.rows * (NODE_W + gapSide) - gapSide;
  const height = across
    ? flow.rows * (NODE_H + gapSide) - gapSide
    : flow.cols * (NODE_H + gapAlong) - gapAlong;
  const byName = new Map(flow.nodes.map((n) => [n.name, n]));

  return (
    <div className="relative" style={{ width, height }}>
      <svg width={width} height={height} className="absolute inset-0" aria-hidden="true">
        {flow.nodes
          .filter((n) => n.after)
          .map((n) => {
            const a = box(byName.get(n.after!)!);
            const b = box(n);
            // From the parent's trailing edge to the child's leading edge, as a smooth S-curve.
            const [x1, y1, x2, y2] = across
              ? [a.x + NODE_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2]
              : [a.x + NODE_W / 2, a.y + NODE_H, b.x + NODE_W / 2, b.y];
            const d = across
              ? `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`
              : `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;
            return <path key={n.name} d={d} fill="none" stroke="#b9bcb5" strokeWidth={1.5} />;
          })}
      </svg>
      {flow.nodes.map((n) => {
        const { x, y } = box(n);
        const count = counts[n.name] ?? 0;
        const kind = !n.after && n.kind === "core" ? "Entry" : TRIM_KIND_LABELS[n.kind];
        return (
          <div
            key={n.name}
            title={n.summary}
            className={`absolute flex flex-col justify-center rounded-lg border bg-white px-2 ${
              count ? "border-brand ring-1 ring-brand" : "border-line"
            }`}
            style={{ left: x, top: y, width: NODE_W, height: NODE_H }}
          >
            <div className="flex items-baseline justify-between gap-1">
              <span className="truncate font-semibold">{n.name}</span>
              {count > 0 && (
                <span
                  className="shrink-0 rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white"
                  aria-label={`${count} in these results`}
                >
                  {count}
                </span>
              )}
            </div>
            <span className="truncate text-[11px] text-muted">
              {kind}
              {n.years && ` · ${n.years}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}
