"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { trackEvent } from "@/lib/analytics";
import { getCurrentUser } from "@/lib/auth/session";

const viewSchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("listing_view"),
    listingId: z.number().int().positive(),
    from: z.enum(["alert"]).optional(),
  }),
  z.object({
    event: z.literal("search"),
    query: z.string().max(2000),
    matches: z.number().int().min(0),
    nearMisses: z.number().int().min(0),
  }),
]);
export type ViewEvent = z.infer<typeof viewSchema>;

/**
 * Page views are recorded from the browser once the page is shown, not while the server renders
 * it: a server render can run more than once per request, which would double-count.
 */
export async function trackViewAction(input: ViewEvent) {
  const parsed = viewSchema.safeParse(input);
  if (!parsed.success) return;
  const v = parsed.data;
  const db = getDb();
  const user = await getCurrentUser();
  if (v.event === "listing_view") {
    // Look the dealer up ourselves rather than trusting the browser.
    const [row] = await db
      .select({ dealerId: t.listings.dealerId })
      .from(t.listings)
      .where(eq(t.listings.id, v.listingId));
    if (!row) return;
    await trackEvent(db, "listing_view", {
      userId: user?.id,
      props: {
        listingId: v.listingId,
        dealerId: row.dealerId,
        ...(v.from ? { from: v.from } : {}),
      },
    });
  } else {
    await trackEvent(db, "search", {
      userId: user?.id,
      props: { query: v.query, matches: v.matches, nearMisses: v.nearMisses },
    });
  }
}
