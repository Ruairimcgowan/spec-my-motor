/** Catalogue data shaped for the UI (includes swatches and verification flags). */
import type { DB } from "@/db/client";
import * as t from "@/db/schema";

export type UiOption = {
  make: string;
  code: string;
  name: string;
  category: string;
  isPack: boolean;
  packContents: string[];
  appliesTo: string[];
  exclusiveGroup: string | null;
  feature: string | null;
  swatchHex: string | null;
  description: string | null;
  verified: boolean;
};

export async function loadCatalogForUi(db: DB): Promise<UiOption[]> {
  const rows = await db
    .select()
    .from(t.optionCatalog)
    .orderBy(t.optionCatalog.make, t.optionCatalog.category, t.optionCatalog.name);
  return rows.map((r) => ({
    make: r.make,
    code: r.code,
    name: r.name,
    category: r.category,
    isPack: r.isPack,
    packContents: r.packContents,
    appliesTo: r.appliesTo,
    exclusiveGroup: r.exclusiveGroup,
    feature: r.feature,
    swatchHex: r.swatchHex,
    description: r.description,
    verified: r.verified,
  }));
}

/** Paint swatch colour for a car (by paint code, or by name when there's no build sheet). */
export function swatchFor(
  catalog: UiOption[],
  make: string,
  paintCode: string | null,
  paintName: string | null,
): string | null {
  const p = catalog.find(
    (o) =>
      o.make === make &&
      o.exclusiveGroup === "paint" &&
      (o.code === paintCode || (paintName !== null && o.name === paintName)),
  );
  return p?.swatchHex ?? null;
}
