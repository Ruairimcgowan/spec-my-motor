"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { trackEvent } from "@/lib/analytics";
import { matchNewSavedSearch } from "@/lib/alerts";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { createSavedSearch, deleteSavedSearch, updateSavedSearch } from "@/lib/saved-searches";
import { loadCatalog } from "@/lib/search";
import { nameForSpec } from "@/lib/spec-describe";
import { specFromSearchParams } from "@/lib/spec-url";

function queryToParams(query: string) {
  const p: Record<string, string[]> = {};
  new URLSearchParams(query).forEach((v, k) => (p[k] ??= []).push(v));
  return p;
}

export async function saveSearchAction(formData: FormData) {
  const query = String(formData.get("query") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/search?${query}`)}`);
  const db = getDb();
  const spec = specFromSearchParams(queryToParams(query));
  const name =
    String(formData.get("name") ?? "").trim() || nameForSpec(spec, await loadCatalog(db));
  const frequency = formData.get("frequency") === "daily" ? "daily" : "instant";
  const nl = String(formData.get("nl") ?? "").trim() || null;
  const saved = await createSavedSearch(db, {
    userId: user.id,
    name,
    spec: { ...spec, maxMissing: spec.maxMissing ?? 1 },
    alertFrequency: frequency,
    naturalLanguageText: nl,
  });
  // Record current matches as already seen, so the first email is only about NEW cars.
  await matchNewSavedSearch(db, saved.id);
  await trackEvent(db, "saved_search_created", { userId: user.id, props: { id: saved.id } });
  revalidatePath("/account");
  redirect(`/account?saved=${saved.id}`);
}

export async function deleteSearchAction(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("id"));
  if (await deleteSavedSearch(getDb(), user.id, id)) {
    await trackEvent(getDb(), "saved_search_deleted", { userId: user.id, props: { id } });
  }
  revalidatePath("/account");
}

export async function updateSearchAction(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("id"));
  const patch: Parameters<typeof updateSavedSearch>[3] = {};
  if (formData.has("active")) patch.active = formData.get("active") === "true";
  if (formData.has("frequency"))
    patch.alertFrequency = formData.get("frequency") === "daily" ? "daily" : "instant";
  if (formData.has("nearMisses")) patch.includeNearMisses = formData.get("nearMisses") === "true";
  await updateSavedSearch(getDb(), user.id, id, patch);
  revalidatePath("/account");
}
