"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import {
  addFoundCar,
  addPastedBuildSheet,
  decodeFoundCar,
  deleteFoundCar,
  FOUND_STATUSES,
  FoundCarError,
  updateFoundCar,
  type FoundStatus,
} from "@/lib/found";
import { parseMileage, parseMoney } from "@/lib/ingest/mapping";

export type FoundFormState = { error?: string; text?: string; url?: string; price?: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const orNull = (s: string) => s || null;
const go = (id: number, params: Record<string, string>): never =>
  redirect(`/shortlist/${id}?${new URLSearchParams(params)}`);
/** Expected problems become a message; anything else is a real error. */
const problem = (err: unknown) => {
  if (err instanceof FoundCarError) return err.message;
  throw err;
};

/** Returns the form's values with the error, so a long paste is never lost. */
export async function addFoundCarAction(
  _prev: FoundFormState,
  f: FormData,
): Promise<FoundFormState> {
  const user = await requireUser("/shortlist");
  const values = { text: str(f, "text"), url: str(f, "url"), price: str(f, "price") };
  const price = parseMoney(values.price);
  if (values.price && !price)
    return { ...values, error: "The price should be a number, e.g. 24995." };
  let added: { id: number; isNew: boolean };
  try {
    added = await addFoundCar(getDb(), user.id, { ...values, price });
  } catch (err) {
    return { ...values, error: problem(err) };
  }
  revalidatePath("/shortlist");
  return go(added.id, { ok: added.isNew ? "added" : "refreshed" });
}

export async function updateFoundCarAction(f: FormData) {
  const user = await requireUser("/shortlist");
  const id = Number(f.get("id"));
  const price = parseMoney(str(f, "price"));
  const year = Number(str(f, "modelYear")) || null;
  if (!price) go(id, { error: "Enter a price." });
  if (!str(f, "make") || !str(f, "model")) go(id, { error: "Make and model are required." });
  if (year && (year < 1950 || year > 2100)) go(id, { error: "Enter a four-digit year." });
  try {
    await updateFoundCar(getDb(), user.id, id, {
      make: str(f, "make"),
      model: str(f, "model"),
      variant: orNull(str(f, "variant")),
      body: orNull(str(f, "body")),
      fuel: orNull(str(f, "fuel")),
      transmission: orNull(str(f, "transmission")),
      modelYear: year,
      mileage: parseMileage(str(f, "mileage")),
      vrm: orNull(str(f, "vrm")),
      vin: orNull(str(f, "vin")),
      price: price!,
    });
  } catch (err) {
    go(id, { error: problem(err) });
  }
  revalidatePath("/shortlist");
  go(id, { ok: "saved" });
}

export async function updateFoundNotesAction(f: FormData) {
  const user = await requireUser("/shortlist");
  const id = Number(f.get("id"));
  const status = str(f, "status");
  try {
    await updateFoundCar(getDb(), user.id, id, {
      notes: str(f, "notes").slice(0, 5000),
      ...(status in FOUND_STATUSES ? { status: status as FoundStatus } : {}),
    });
  } catch (err) {
    go(id, { error: problem(err) });
  }
  revalidatePath("/shortlist");
  go(id, { ok: "saved" });
}

export async function pasteBuildSheetAction(f: FormData) {
  const user = await requireUser("/shortlist");
  const id = Number(f.get("id"));
  let params: Record<string, string>;
  try {
    const r = await addPastedBuildSheet(getDb(), user.id, id, str(f, "codes"));
    params = { ok: "sheet", n: String(r.codes.length) };
    if (r.unknown.length) params.unknown = r.unknown.slice(0, 40).join(",");
  } catch (err) {
    params = { error: problem(err) };
  }
  revalidatePath("/shortlist");
  go(id, params);
}

/** Costs money, so admins only (the owner), like every other paid lookup. */
export async function decodeFoundCarAction(f: FormData) {
  const user = await requireAdmin();
  const id = Number(f.get("id"));
  const r = await decodeFoundCar(getDb(), user.id, id);
  const messages: Record<string, string> = {
    not_found: "The decoder had no data for this car.",
    skipped_brand: "Not looked up: add this make to DECODE_BRANDS in .env first.",
    cap_reached: "Not looked up: the decoding budget is used up for now.",
    no_identifier: "Add the registration or VIN first.",
    error: "The decoder failed. Check API usage in the admin area.",
    mismatch: `Not used: that registration's build sheet is for a ${r.status === "mismatch" ? r.found : ""}, a different car. Try the VIN.`,
  };
  revalidatePath("/shortlist");
  go(id, r.status === "decoded" ? { ok: "decoded" } : { error: messages[r.status] });
}

export async function deleteFoundCarAction(f: FormData) {
  const user = await requireUser("/shortlist");
  await deleteFoundCar(getDb(), user.id, Number(f.get("id")));
  revalidatePath("/shortlist");
  redirect("/shortlist");
}
