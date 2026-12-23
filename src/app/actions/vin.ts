"use server";
/**
 * Full VIN decode (factory options). Admins only, because each lookup can cost money: it goes
 * through decode(), so the cache, brand filter and spend caps all apply. The page then shows the
 * cached result, so reloading it never pays again.
 */
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/lib/auth/session";
import { decode } from "@/lib/decode";
import { decodeVinBasic } from "@/lib/vin";

export async function decodeVinAction(formData: FormData) {
  const vin = String(formData.get("vin") ?? "");
  const basic = decodeVinBasic(vin);
  await requireAdmin();
  if (!basic.valid) redirect(`/vin?${new URLSearchParams({ vin })}`);
  // "Mercedes-Benz (SUV)" → "Mercedes-Benz", "BMW M" → "BMW": the brand filter uses the make.
  const make = basic.make?.replace(/\s*\(.*\)$/, "").replace(/^(BMW|Audi) .*/, "$1");
  const outcome = await decode(getDb(), { vin: basic.vin, makeHint: make });
  redirect(`/vin?${new URLSearchParams({ vin: basic.vin, full: outcome.status })}`);
}
