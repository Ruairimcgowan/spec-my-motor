"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { trackEvent } from "@/lib/analytics";
import { getCurrentUser } from "@/lib/auth/session";
import { parseQuery } from "@/lib/nl";
import { specToSearchParams } from "@/lib/spec-url";

/** Turn a plain-English request into a search URL (the filters stay editable there). */
export async function nlSearchAction(formData: FormData) {
  const q = String(formData.get("q") ?? "")
    .trim()
    .slice(0, 500);
  if (!q) redirect("/search");
  const db = getDb();
  const parsed = await parseQuery(db, q);
  const user = await getCurrentUser();
  await trackEvent(db, "nl_search", {
    userId: user?.id,
    props: { q, via: parsed.source, unmatched: parsed.unmatched },
  });
  const params = specToSearchParams(parsed.spec);
  params.set("q", q);
  params.set("via", parsed.source);
  for (const u of parsed.unmatched) params.append("nu", u);
  redirect(`/search?${params}`);
}
