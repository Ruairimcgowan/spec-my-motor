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
