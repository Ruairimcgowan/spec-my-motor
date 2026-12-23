"use client";

/**
 * The search form. Holds the spec being built and navigates to /search?… as soon as a choice
 * changes (typed boxes apply on Enter or when you leave them), so the page and its URL always
 * reflect the search. Options are grouped by category; each can be
 * set to "Must have", "Nice to have" or left as "Any". Packs can be expanded to see what's in them.
 */
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import type { UiOption } from "@/lib/catalog-ui";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/lib/format";
import { FEATURE_DESCRIPTIONS, FEATURE_LABELS } from "@/lib/matching/catalog";
import { NI_TOWNS } from "@/lib/matching/geo";
import {
  allowedWant,
  dropCovered,
  effectiveWant,
  expandPackRefs,
  featureIncludes,
  includedFloors,
  optionIncludes,
  packWant,
  setPackWant,
  type Floor,
  type Want,
} from "@/lib/packs";
import type { ModelFacet } from "@/lib/search";
import type { SearchSpec } from "@/lib/spec";
import { searchHref } from "@/lib/spec-url";
import { InfoTip } from "./info-tip";

export function SpecForm({
  catalog,
  models,
  initial,
  compact = false,
}: {
  catalog: UiOption[];
  models: ModelFacet[];
  initial: SearchSpec;
  compact?: boolean;
}) {
  const router = useRouter();
  const [make, setMake] = useState(initial.make ?? "");
  const [selModels, setSelModels] = useState<string[]>(initial.models ?? []);
  const [priceMax, setPriceMax] = useState(initial.priceMax?.toString() ?? "");
  const [yearMin, setYearMin] = useState(initial.yearMin?.toString() ?? "");
  const [milesMax, setMilesMax] = useState(initial.mileageMax?.toString() ?? "");
  const [town, setTown] = useState(initial.location?.label ?? "");
  const [radius, setRadius] = useState(initial.radiusMiles?.toString() ?? "50");
  const [paints, setPaints] = useState<string[]>(initial.paintCodes ?? []);
  const [wheels, setWheels] = useState<string[]>(initial.wheelCodes ?? []);
  const [wants, setWants] = useState<Record<string, Want>>(() => {
    // A search that names a pack (an older saved search, say) opens with its contents selected.
    const lists = expandPackRefs(initial, (code) =>
      catalog.find((o) => o.make === initial.make && o.code === code),
    );
    const w: Record<string, Want> = {};
    lists.niceToHave.forEach((c) => (w[c] = "nice"));
    lists.mustHave.forEach((c) => (w[c] = "must"));
    return w;
  });
  const [allOptions, setAllOptions] = useState(!!initial.allOptions);
  const [near, setNear] = useState(String(initial.maxMissing ?? 2));
  const [openPacks, setOpenPacks] = useState<Record<string, boolean>>({});
  // Bumped by every user change; an effect then applies the search with the updated state.
  const [changes, setChanges] = useState(0);
  const changed = () => setChanges((n) => n + 1);
  const [pending, startTransition] = useTransition();

  // Keep a make we don't list (e.g. from a plain-English search) selectable, so it isn't lost.
  const makes = useMemo(() => {
    const listed = [...new Set(models.map((m) => m.make))];
    return initial.make && !listed.includes(initial.make) ? [...listed, initial.make] : listed;
  }, [models, initial.make]);
  const modelChoices = useMemo(() => {
    const seen = new Map<string, ModelFacet & { gens: Set<string> }>();
    for (const m of models.filter((m) => !make || m.make === make)) {
      const k = `${m.make}|${m.model}`;
      const e = seen.get(k) ?? { ...m, count: 0, gens: new Set<string>() };
      e.count += m.count;
      if (m.generation) e.gens.add(m.generation);
      seen.set(k, e);
    }
    // Likewise a model we have none of ("M4"), so re-running the search doesn't widen it.
    for (const model of initial.models ?? [])
      if (initial.make && initial.make === make && !seen.has(`${make}|${model}`))
        seen.set(`${make}|${model}`, { make, model, generation: null, count: 0, gens: new Set() });
    return [...seen.values()];
  }, [models, make, initial.make, initial.models]);

  // Generations in play, used to show only options that exist on those cars.
  const generations = useMemo(() => {
    const chosen = modelChoices.filter((m) => selModels.includes(m.model));
    const pool = chosen.length ? chosen : modelChoices;
    return new Set(pool.flatMap((m) => [...m.gens]));
  }, [modelChoices, selModels]);

  const options = useMemo(
    () =>
      catalog.filter(
        (o) =>
          make &&
          o.make === make &&
          (o.appliesTo.length === 0 || o.appliesTo.some((g) => generations.has(g))),
      ),
    [catalog, make, generations],
  );
  const byCode = useMemo(() => new Map(options.map((o) => [o.code, o])), [options]);
  const paintOptions = options.filter((o) => o.exclusiveGroup === "paint");
  const wheelOptions = options.filter((o) => o.exclusiveGroup === "wheels");
  const grouped = useMemo(() => {
    const g = new Map<string, UiOption[]>();
    for (const o of options.filter((o) => !o.exclusiveGroup)) {
      const list = g.get(o.category) ?? [];
      list.push(o);
      g.set(o.category, list);
    }
    return CATEGORY_ORDER.filter((c) => g.has(c)).map((c) => [c, g.get(c)!] as const);
  }, [options]);

  // Without a make (or for a make we have no catalogue for), offer cross-brand features
  // instead of manufacturer codes.
  const useFeatures = !make || options.length === 0;
  const features = useMemo(() => {
    const present = new Set(catalog.map((o) => o.feature).filter(Boolean) as string[]);
    return Object.entries(FEATURE_LABELS).filter(([k]) => present.has(k));
  }, [catalog]);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => {
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
    changed();
  };
  // What each option (or feature) includes: choosing Active Parking Assist brings the parking
  // sensors, so they're greyed out at that setting.
  const includes = useMemo(
    () => (useFeatures ? featureIncludes(catalog) : optionIncludes(options)),
    [useFeatures, catalog, options],
  );
  const floors = useMemo(() => includedFloors(includes, wants), [includes, wants]);
  const refName = (ref: string) =>
    ref.startsWith("feature:")
      ? (FEATURE_LABELS[ref.slice(8)] ?? ref.slice(8))
      : (byCode.get(ref)?.name ?? ref);

  const setWant = (ref: string, w: Want) => {
    const pack = byCode.get(ref);
    // A pack is a shortcut for its contents: setting it sets everything in it. Settings the new
    // choice already covers are dropped, so they come back unset when it's unticked.
    setWants((prev) =>
      dropCovered(includes, pack?.isPack ? setPackWant(pack, w, prev) : { ...prev, [ref]: w }),
    );
    changed();
  };

  function changeMake(m: string) {
    setMake(m);
    setSelModels([]);
    setPaints([]);
    setWheels([]);
    // Codes are per make, but features carry over.
    setWants((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([k]) => k.startsWith("feature:"))),
    );
    changed();
  }

  function buildSpec(): SearchSpec {
    const t = NI_TOWNS.find((x) => x.name === town);
    const num = (s: string) =>
      s.trim() ? Number.parseInt(s.replace(/[£,\s]/g, ""), 10) : undefined;
    const valid = (ref: string) => ref.startsWith("feature:") || byCode.has(ref);
    return {
      make: make || undefined,
      models: selModels.length ? selModels : undefined,
      priceMax: num(priceMax),
      yearMin: num(yearMin),
      mileageMax: num(milesMax),
      location: t ? { lat: t.lat, lng: t.lng, label: t.name } : undefined,
      radiusMiles: t ? num(radius) : undefined,
      paintCodes: paints.length ? paints : undefined,
      wheelCodes: wheels.length ? wheels : undefined,
      mustHave: Object.entries(wants)
        .filter(([k, w]) => w === "must" && valid(k))
        .map(([k]) => k),
      niceToHave: Object.entries(wants)
        .filter(([k, w]) => w === "nice" && valid(k))
        .map(([k]) => k),
      allOptions: allOptions || undefined,
      maxMissing: Number(near) || undefined,
    };
  }

  function apply() {
    const href = searchHref(buildSpec());
    // Keep the scroll position: the results update beside the form.
    startTransition(() => router.push(href, { scroll: false }));
  }

  useEffect(() => {
    if (changes > 0) apply();
    // apply() reads the latest state; it should run only when the user changes something.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changes]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    apply();
  }

  /** Typed boxes apply when you leave them (or press Enter), not on every keystroke. */
  const applyIfEdited = (before: number | undefined, value: string) => {
    if (value !== (before?.toString() ?? "")) changed();
  };

  /** The hover text for an option: what it is, what a pack contains, and how sure we are. */
  const optionTip = (o: UiOption) =>
    o.description || o.isPack || o.packContents.length || !o.verified ? (
      <>
        {o.description && <p>{o.description}</p>}
        {!o.isPack && o.packContents.length > 0 && (
          <p className="mt-2">
            Includes {o.packContents.map((c) => byCode.get(c)?.name ?? c).join(", ")}.
          </p>
        )}
        {o.isPack && (
          <>
            <p className="mt-2 font-semibold">In this pack:</p>
            {o.packContents.length > 0 && (
              <p>Choosing the pack chooses these, so cars with them fitted separately match too.</p>
            )}
            {o.packContents.length ? (
              <ul className="ml-4 list-disc">
                {o.packContents.map((c) => (
                  <li key={c}>{byCode.get(c)?.name ?? c}</li>
                ))}
              </ul>
            ) : (
              <p>Not yet confirmed.</p>
            )}
          </>
        )}
        {!o.verified && (
          <p className="mt-2 text-amber-800">
            We haven&apos;t yet confirmed this code against a manufacturer guide.
          </p>
        )}
      </>
    ) : null;

  const wantRow = (ref: string, label: React.ReactNode, extra?: React.ReactNode) => {
    const pack = byCode.get(ref);
    const floor = pack?.isPack ? undefined : floors.get(ref);
    const { want, partial } = pack?.isPack
      ? packWant(pack, wants)
      : { want: effectiveWant(ref, wants, floors), partial: false };
    // Included with a must-have: nothing to choose, so the whole row is greyed out.
    const locked = floor?.want === "must";
    return (
      <div key={ref} className={`py-1.5 ${locked ? "opacity-50" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 text-sm">
            {label}
            {partial && <span className="block text-xs text-muted">Partly selected</span>}
            {floor && <IncludedNote floor={floor} name={refName} />}
          </div>
          <WantToggle
            value={want}
            onChange={(w) => setWant(ref, w)}
            name={ref}
            allowed={(w) => !locked && allowedWant(w, floor)}
          />
        </div>
        {extra}
      </div>
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5" aria-label="Search by spec">
      <section className="space-y-3">
        <div>
          <label className="label" htmlFor="make">
            Make
          </label>
          <select
            id="make"
            className="input"
            value={make}
            onChange={(e) => changeMake(e.target.value)}
          >
            <option value="">Any make</option>
            {makes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        {make && modelChoices.length > 0 && (
          <div>
            <span className="label">Model</span>
            <div className="flex flex-wrap gap-2">
              {modelChoices.map((m) => (
                <button
                  type="button"
                  key={m.model}
                  onClick={() => toggle(selModels, setSelModels, m.model)}
                  className={`chip px-3 py-1 text-sm ${selModels.includes(m.model) ? "border-brand bg-brand text-white" : "border-line bg-white"}`}
                  aria-pressed={selModels.includes(m.model)}
                >
                  {m.model}{" "}
                  {m.gens.size > 0 && <span className="opacity-70">({[...m.gens].join("/")})</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="label" htmlFor="price">
              Max price
            </label>
            <input
              id="price"
              className="input"
              inputMode="numeric"
              placeholder="£ any"
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
              onBlur={() => applyIfEdited(initial.priceMax, priceMax)}
            />
          </div>
          <div>
            <label className="label" htmlFor="year">
              Year from
            </label>
            <input
              id="year"
              className="input"
              inputMode="numeric"
              placeholder="any"
              value={yearMin}
              onChange={(e) => setYearMin(e.target.value)}
              onBlur={() => applyIfEdited(initial.yearMin, yearMin)}
            />
          </div>
          <div>
            <label className="label" htmlFor="miles">
              Max miles
            </label>
            <input
              id="miles"
              className="input"
              inputMode="numeric"
              placeholder="any"
              value={milesMax}
              onChange={(e) => setMilesMax(e.target.value)}
              onBlur={() => applyIfEdited(initial.mileageMax, milesMax)}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="label" htmlFor="town">
              Near
            </label>
            <select
              id="town"
              className="input"
              value={town}
              onChange={(e) => {
                setTown(e.target.value);
                changed();
              }}
            >
              <option value="">Anywhere in NI</option>
              {NI_TOWNS.map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="radius">
              Within
            </label>
            <select
              id="radius"
              className="input"
              value={radius}
              onChange={(e) => {
                setRadius(e.target.value);
                changed();
              }}
              disabled={!town}
            >
              {/* Keep an unusual radius (e.g. "within 30 miles" typed in plain English) selectable. */}
              {[...new Set([10, 25, 50, 100, Number(radius) || 50])]
                .sort((a, b) => a - b)
                .map((r) => (
                  <option key={r} value={r}>
                    {r} miles
                  </option>
                ))}
            </select>
          </div>
        </div>
      </section>

      {make && paintOptions.length > 0 && (
        <section>
          <span className="label">Colour (any of)</span>
          <div className="flex flex-wrap gap-2">
            {paintOptions.map((p) => (
              <button
                type="button"
                key={p.code}
                onClick={() => toggle(paints, setPaints, p.code)}
                aria-pressed={paints.includes(p.code)}
                title={`${p.name} (${p.code})`}
                className={`chip py-1 pr-2.5 pl-1 ${paints.includes(p.code) ? "border-brand ring-2 ring-brand/30" : "border-line bg-white"}`}
              >
                <span
                  className="h-4 w-4 rounded-full border border-black/10"
                  style={{ background: p.swatchHex ?? "#ccc" }}
                />
                {p.name.replace(/ \((non-)?metallic\)| metallic| pearl effect/g, "")}
              </button>
            ))}
          </div>
        </section>
      )}

      {make && wheelOptions.length > 0 && (
        <section>
          <span className="label">Wheels (any of)</span>
          <div className="space-y-1">
            {wheelOptions.map((w) => (
              <label key={w.code} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={wheels.includes(w.code)}
                  onChange={() => toggle(wheels, setWheels, w.code)}
                />
                <InfoTip label={w.name}>{optionTip(w)}</InfoTip>
                <span className="font-mono text-xs text-muted">{w.code}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-1 flex items-end justify-between">
          <span className="label mb-0">
            {useFeatures ? (make ? "Features" : "Features (any make)") : "Options"}
          </span>
          <span className="text-[11px] text-muted">Any · Nice · Must</span>
        </div>
        {useFeatures && (
          <div className="card divide-y divide-line px-3">
            {features.map(([k, label]) =>
              wantRow(`feature:${k}`, <InfoTip label={label}>{FEATURE_DESCRIPTIONS[k]}</InfoTip>),
            )}
          </div>
        )}
        {!useFeatures && (
          <div className="space-y-3">
            {grouped.map(([cat, opts]) => (
              <details
                key={cat}
                className="card px-3 py-1"
                open={!compact || opts.some((o) => wants[o.code] && wants[o.code] !== "any")}
              >
                <summary className="cursor-pointer py-1.5 text-sm font-semibold">
                  {CATEGORY_LABELS[cat] ?? cat}{" "}
                  <span className="font-normal text-muted">({opts.length})</span>
                </summary>
                <div className="divide-y divide-line">
                  {opts.map((o) =>
                    wantRow(
                      o.code,
                      <span>
                        <InfoTip label={o.name}>{optionTip(o)}</InfoTip>{" "}
                        <span className="font-mono text-xs text-muted">{o.code}</span>
                        {o.isPack && (
                          <button
                            type="button"
                            className="ml-2 text-xs text-brand underline"
                            onClick={() => setOpenPacks((p) => ({ ...p, [o.code]: !p[o.code] }))}
                          >
                            {openPacks[o.code] ? "hide contents" : "what's in it?"}
                          </button>
                        )}
                      </span>,
                      o.isPack && openPacks[o.code] ? (
                        <ul className="mt-1 ml-3 list-disc pl-3 text-xs text-muted">
                          {o.packContents.length === 0 && <li>Contents not yet confirmed</li>}
                          {o.packContents.map((c) => (
                            <li key={c}>
                              {byCode.get(c)?.name ?? c} <span className="font-mono">{c}</span>
                            </li>
                          ))}
                        </ul>
                      ) : undefined,
                    ),
                  )}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2 text-sm">
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={allOptions}
            onChange={(e) => {
              setAllOptions(e.target.checked);
              changed();
            }}
          />
          <span>
            <strong>Best-equipped first</strong>
            <span className="block text-xs text-muted">
              Ranks cars by how many of the factory options we track they have. Where you can only
              have one of something (LED or Laserlight headlights, say), the best one counts. It
              doesn&apos;t remove any cars.
            </span>
          </span>
        </label>
        <label className="flex items-center gap-2">
          Show near misses missing up to
          <select
            className="input w-auto py-1"
            value={near}
            onChange={(e) => {
              setNear(e.target.value);
              changed();
            }}
          >
            {[0, 1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          must-haves
        </label>
      </section>

      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={pending}>
          {pending ? "Updating…" : "Find my car"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => router.push("/search")}>
          Reset
        </button>
      </div>
    </form>
  );
}

/** "Included with Active Parking Assist": why an option is greyed out or can't go lower. */
function IncludedNote({ floor, name }: { floor: Floor; name: (ref: string) => string }) {
  const by = floor.by.map(name).join(" and ");
  return (
    <span className="block text-xs text-muted">
      {floor.want === "must"
        ? `Included with ${by}`
        : `Comes with ${by} (nice-to-have), so at least Nice`}
    </span>
  );
}

function WantToggle({
  value,
  onChange,
  name,
  allowed = () => true,
}: {
  value: Want;
  onChange: (w: Want) => void;
  name: string;
  /** Settings that can be chosen; the rest are disabled (an option included with another). */
  allowed?: (w: Want) => boolean;
}) {
  const opts: [Want, string][] = [
    ["any", "Any"],
    ["nice", "Nice"],
    ["must", "Must"],
  ];
  return (
    <div
      role="radiogroup"
      aria-label={`Want ${name}`}
      className="flex shrink-0 overflow-hidden rounded-md border border-line text-xs"
    >
      {opts.map(([w, label]) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === w}
          key={w}
          disabled={!allowed(w)}
          onClick={() => onChange(w)}
          className={`px-2 py-0.5 disabled:cursor-not-allowed ${
            value === w
              ? w === "must"
                ? "bg-brand text-white"
                : w === "nice"
                  ? "bg-accent text-black"
                  : "bg-background"
              : "bg-white text-muted disabled:text-line"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
