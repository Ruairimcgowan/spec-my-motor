/** Records an outbound click (deep link or dealer site) and redirects. Only known hosts allowed. */
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { trackEvent } from "@/lib/analytics";
import { isAllowedDeepLink } from "@/lib/deeplinks";
import * as t from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get("to") ?? "";
  const site = req.nextUrl.searchParams.get("site") ?? "";
  const listingId = Number(req.nextUrl.searchParams.get("listing")) || null;
  const db = getDb();

  // Dealer links: only to the URL stored on that listing/dealer, never an arbitrary URL.
  if (listingId) {
    const [row] = await db
      .select({ url: t.listings.url, website: t.dealers.website, dealerId: t.dealers.id })
      .from(t.listings)
      .innerJoin(t.dealers, eq(t.dealers.id, t.listings.dealerId))
      .where(eq(t.listings.id, listingId));
    const target = row?.url ?? row?.website;
    if (target && /^https?:\/\//.test(target)) {
      const from = req.nextUrl.searchParams.get("from") === "alert" ? "alert" : undefined;
      await trackEvent(db, "dealer_click", {
        props: { listingId, dealerId: row.dealerId, ...(from ? { from } : {}) },
      });
      return NextResponse.redirect(target);
    }
    return NextResponse.redirect(new URL(`/cars/${listingId}`, req.url));
  }

  if (!isAllowedDeepLink(to)) return NextResponse.redirect(new URL("/search", req.url));
  await trackEvent(db, "deep_link_click", { props: { site, to } });
  return NextResponse.redirect(to);
}
