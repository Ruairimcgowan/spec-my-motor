/**
 * Side-by-side comparison of 2–4 cars: every option any of them has, grouped by category, with
 * each car's evidence for it. Used by /compare and the assistant's compare_cars tool.
 */
import type { DB } from "@/db/client";
import { loadCarDetail, type BuildSheetRow } from "@/lib/car-detail";
import { CATEGORY_ORDER } from "@/lib/format";

export const MAX_COMPARE = 4;

export type CompareCar = NonNullable<Awaited<ReturnType<typeof loadCarDetail>>>;
export type CompareRow = {
  code: string;
  name: string;
  category: string;
  /** One entry per car, in the same order as `cars`: the option if that car has it. */
  cells: (BuildSheetRow | null)[];
  /** True when not every car has it — the interesting rows. */
  differs: boolean;
};

/** Parse ?id=1&id=2 or ?ids=1,2 into up to MAX_COMPARE distinct listing ids. */
export function parseCompareIds(raw: string | string[] | undefined): number[] {
  const parts = [raw ?? []].flat().flatMap((v) => v.split(","));
  const ids = parts.map((p) => Number(p.trim())).filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)].slice(0, MAX_COMPARE);
}

export async function compareCars(db: DB, listingIds: number[]) {
  const loaded = await Promise.all(
    listingIds.slice(0, MAX_COMPARE).map((id) => loadCarDetail(db, id)),
  );
  const cars = loaded.filter((c): c is CompareCar => c !== null);

  // Options are keyed by make + code (a BMW code and an Audi code can collide).
  const key = (car: CompareCar, code: string) => `${car.vehicle?.make ?? ""}:${code.toUpperCase()}`;
  const rows = new Map<string, CompareRow>();
  cars.forEach((car, i) => {
    for (const r of car.rows) {
      const k = key(car, r.code);
      let row = rows.get(k);
      if (!row) {
        row = {
          code: r.code,
          name: r.name,
          category: r.category,
          cells: cars.map(() => null),
          differs: false,
        };
        rows.set(k, row);
      }
      row.cells[i] = r;
    }
  });
  const order = (c: string) => {
    const i = (CATEGORY_ORDER as readonly string[]).indexOf(c);
    return i === -1 ? 999 : i;
  };
  const list = [...rows.values()]
    .map((r) => ({ ...r, differs: r.cells.some((c) => !c) }))
    .sort((a, b) => order(a.category) - order(b.category) || a.name.localeCompare(b.name));
  return { cars, rows: list };
}
