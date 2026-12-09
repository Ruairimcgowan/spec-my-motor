/**
 * Packs as shortcuts in a search. Asking for a pack means asking for what's in it, so a car with
 * those options fitted individually matches too (the matcher already counts a fitted pack as
 * having its contents). Packs whose contents we haven't confirmed stay as a pack requirement.
 */

export type Want = "any" | "nice" | "must";

export type PackLike = { code: string; isPack: boolean; packContents: string[] };

/** A pack's setting, derived from its contents: all must → must; all wanted → nice; else any. */
export function packWant(
  pack: PackLike,
  wants: Record<string, Want>,
): { want: Want; partial: boolean } {
  if (!pack.packContents.length) return { want: wants[pack.code] ?? "any", partial: false };
  const ws = pack.packContents.map((c) => wants[c] ?? "any");
  const want: Want = ws.every((w) => w === "must")
    ? "must"
    : ws.every((w) => w !== "any")
      ? "nice"
      : "any";
  return { want, partial: want === "any" && ws.some((w) => w !== "any") };
}

/** Setting a pack sets everything in it (or, for a pack with unknown contents, the pack). */
export function setPackWant(
  pack: PackLike,
  want: Want,
  wants: Record<string, Want>,
): Record<string, Want> {
  if (!pack.packContents.length) return { ...wants, [pack.code]: want };
  const next = { ...wants };
  delete next[pack.code];
  for (const c of pack.packContents) next[c] = want;
  return next;
}

const RANK: Record<Want, number> = { any: 0, nice: 1, must: 2 };

/** Why an option can't be set lower: what includes it, and the setting that brings. */
export type Floor = { want: Exclude<Want, "any">; by: string[] };

/**
 * Options that come with something else the search asks for. Choosing Active Parking Assist
 * brings the parking sensors that come with it, so the sensors can't be set lower than that.
 * `includes` maps a ref to the refs it includes; it's followed through (A includes B includes C).
 * Packs aren't listed here: choosing a pack sets its contents (`setPackWant`) instead.
 */
export function includedFloors(
  includes: Map<string, string[]>,
  wants: Record<string, Want>,
): Map<string, Floor> {
  const floors = new Map<string, Floor>();
  // Settings only go up, so this settles within as many rounds as the chains are long.
  for (let changed = true, round = 0; changed && round < 10; round++) {
    changed = false;
    for (const [ref, inner] of includes) {
      const w = effectiveWant(ref, wants, floors);
      if (w === "any") continue;
      for (const c of inner) {
        const cur = floors.get(c);
        if (!cur || RANK[w] > RANK[cur.want]) {
          floors.set(c, { want: w, by: [ref] });
          changed = true;
        } else if (w === cur.want && !cur.by.includes(ref)) {
          cur.by.push(ref);
        }
      }
    }
  }
  return floors;
}

/** A ref's setting once what includes it is counted. */
export function effectiveWant(
  ref: string,
  wants: Record<string, Want>,
  floors: Map<string, Floor>,
): Want {
  const own = wants[ref] ?? "any";
  const f = floors.get(ref)?.want;
  return f && RANK[f] > RANK[own] ? f : own;
}

/** Can `w` be chosen for an option with this floor? Only settings at or above it. */
export const allowedWant = (w: Want, floor: Floor | undefined) =>
  !floor || RANK[w] >= RANK[floor.want];

/**
 * Drop settings that something including the option already covers (sensors set to Must when
 * Active Parking Assist is a Must), so the search doesn't ask twice and unticking the bigger
 * option lets the smaller one go too.
 */
export function dropCovered(
  includes: Map<string, string[]>,
  wants: Record<string, Want>,
): Record<string, Want> {
  const floors = includedFloors(includes, wants);
  const next = { ...wants };
  for (const [ref, f] of floors) {
    if (next[ref] && RANK[next[ref]] <= RANK[f.want]) delete next[ref];
  }
  return next;
}

/** Includes between ordinary options (not packs) of the given catalogue. */
export function optionIncludes(options: PackLike[]): Map<string, string[]> {
  return new Map(
    options.filter((o) => !o.isPack && o.packContents.length).map((o) => [o.code, o.packContents]),
  );
}

/**
 * Includes between cross-brand features: F includes G when every option with feature F comes
 * with an option with feature G (every self-parking system we list includes front and rear
 * sensors). Refs are `feature:<name>`, as in the search form.
 */
export function featureIncludes(
  catalog: (PackLike & { make: string; feature: string | null })[],
): Map<string, string[]> {
  const byKey = new Map(catalog.map((o) => [`${o.make}|${o.code}`, o]));
  const reach = (o: PackLike & { make: string }) => {
    const out = new Set<string>();
    const walk = (codes: string[]) => {
      for (const c of codes) {
        const inner = byKey.get(`${o.make}|${c}`);
        if (!inner || out.has(c)) continue;
        out.add(c);
        walk(inner.packContents);
      }
    };
    walk(o.packContents);
    return [...out].map((c) => byKey.get(`${o.make}|${c}`)!.feature).filter(Boolean) as string[];
  };
  const withFeature = new Map<string, Set<string>[]>();
  for (const o of catalog) {
    if (!o.feature) continue;
    const list = withFeature.get(o.feature) ?? [];
    list.push(new Set(reach(o)));
    withFeature.set(o.feature, list);
  }
  const out = new Map<string, string[]>();
  for (const [f, reached] of withFeature) {
    const common = [...reached[0]].filter((g) => g !== f && reached.every((r) => r.has(g)));
    if (common.length)
      out.set(
        `feature:${f}`,
        common.map((g) => `feature:${g}`),
      );
  }
  return out;
}

/**
 * Replace pack codes in a search's must-haves / nice-to-haves with their contents. A content
 * code that's already a must-have isn't repeated as a nice-to-have.
 */
export function expandPackRefs(
  lists: { mustHave: string[]; niceToHave: string[] },
  packOf: (code: string) => PackLike | undefined,
): { mustHave: string[]; niceToHave: string[] } {
  const expand = (refs: string[]) =>
    refs.flatMap((r) => {
      const p = packOf(r);
      return p?.isPack && p.packContents.length ? p.packContents : [r];
    });
  const mustHave = [...new Set(expand(lists.mustHave))];
  const niceToHave = [...new Set(expand(lists.niceToHave))].filter((r) => !mustHave.includes(r));
  return { mustHave, niceToHave };
}
