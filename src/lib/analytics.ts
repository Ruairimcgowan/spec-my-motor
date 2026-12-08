/**
 * First-party analytics: a row per event in our own database. No cookies beyond the login
 * session, no third-party trackers, no IP addresses stored.
 */
import type { DB } from "@/db/client";
import * as t from "@/db/schema";

export type EventName =
  | "search"
  | "nl_search"
  | "assistant_message"
  | "saved_search_created"
  | "saved_search_deleted"
  | "alert_sent"
  | "listing_view"
  | "dealer_click"
  | "deep_link_click"
  | "login";

export async function trackEvent(
  db: DB,
  name: EventName,
  opts: { userId?: string | null; path?: string; props?: Record<string, unknown> } = {},
) {
  try {
    await db.insert(t.events).values({
      name,
      userId: opts.userId ?? null,
      path: opts.path ?? null,
      props: opts.props ?? null,
    });
  } catch (err) {
    console.error("trackEvent failed", err);
  }
}
