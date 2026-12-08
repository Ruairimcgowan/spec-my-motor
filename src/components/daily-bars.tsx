/**
 * A tiny single-series daily bar chart (pure SVG, no library). One colour, bars anchored to the
 * baseline, a native hover tooltip on every bar, and the peak value labelled.
 */
export function DailyBars({
  title,
  data,
}: {
  title: string;
  data: { day: string; value: number }[];
}) {
  const W = 300;
  const H = 72;
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = W / Math.max(1, data.length);
  const bar = Math.max(2, slot - 2); // 2px gap between bars
  const peak = data.reduce((p, d, i) => (d.value > data[p].value ? i : p), 0);
  const total = data.reduce((n, d) => n + d.value, 0);
  const label = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <figure className="card p-4">
      <figcaption className="flex items-baseline justify-between text-sm">
        <span className="font-semibold">{title}</span>
        <span className="text-muted">{total.toLocaleString("en-GB")} total</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H + 14}`}
        className="mt-2 w-full"
        role="img"
        aria-label={`${title}: ${total} over ${data.length} days, peak ${data[peak]?.value ?? 0} on ${data[peak] ? label(data[peak].day) : "—"}`}
      >
        <line
          x1={0}
          x2={W}
          y1={H}
          y2={H}
          stroke="currentColor"
          className="text-line"
          strokeWidth={1}
        />
        {data.map((d, i) => {
          const h = d.value ? Math.max(3, (d.value / max) * (H - 14)) : 0;
          const x = i * slot + (slot - bar) / 2;
          return (
            <g key={d.day}>
              {/* Full-height hit target, bigger than the bar, for the tooltip. */}
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent">
                <title>{`${label(d.day)}: ${d.value}`}</title>
              </rect>
              {h > 0 && (
                <path
                  d={`M${x},${H} V${H - h + Math.min(2, h / 2)} q0,-2 2,-2 h${bar - 4} q2,0 2,2 V${H} Z`}
                  className="pointer-events-none fill-brand"
                />
              )}
            </g>
          );
        })}
        {data[peak]?.value > 0 && (
          <text
            x={Math.min(W - 12, Math.max(12, peak * slot + slot / 2))}
            y={H - Math.max(3, (data[peak].value / max) * (H - 14)) - 4}
            textAnchor="middle"
            className="fill-foreground text-[9px]"
          >
            {data[peak].value}
          </text>
        )}
        {data.length > 0 && (
          <>
            <text x={0} y={H + 12} className="fill-muted text-[9px]">
              {label(data[0].day)}
            </text>
            <text x={W} y={H + 12} textAnchor="end" className="fill-muted text-[9px]">
              {label(data[data.length - 1].day)}
            </text>
          </>
        )}
      </svg>
    </figure>
  );
}
