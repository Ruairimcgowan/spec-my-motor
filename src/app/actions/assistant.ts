"use server";

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { trackEvent } from "@/lib/analytics";
import { getCurrentUser } from "@/lib/auth/session";
import { askAssistant, type ChatTurn } from "@/lib/ai/assistant";

/** Messages a signed-in user can send the assistant per day (on top of the global spend cap). */
const ASSISTANT_DAILY_MESSAGES = 40;

export type CarLink = {
  id: number;
  title: string;
  price: number;
  mileage: number | null;
  town: string | null;
  status: string;
};

export type AssistantActionResult = {
  text: string;
  status: "ok" | "off" | "over_budget" | "refused" | "error" | "signed_out" | "limit";
  cars: CarLink[];
  searchHref: string | null;
  compareHref: string | null;
};

export async function assistantAction(history: ChatTurn[]): Promise<AssistantActionResult> {
  const empty = { cars: [], searchHref: null, compareHref: null };
  const user = await getCurrentUser();
  if (!user)
    return { ...empty, status: "signed_out", text: "Please sign in to use the assistant." };
  const db = getDb();

  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(t.events)
    .where(
      and(
        eq(t.events.name, "assistant_message"),
        eq(t.events.userId, user.id),
        gte(t.events.createdAt, since),
      ),
    );
  if (n >= ASSISTANT_DAILY_MESSAGES)
    return {
      ...empty,
      status: "limit",
      text: "You've reached today's limit for the assistant. The search page works just as well — describe the car in the search box there.",
    };

  // Only plain text turns are accepted from the browser.
  const clean: ChatTurn[] = (Array.isArray(history) ? history : [])
    .filter(
      (h): h is ChatTurn =>
        !!h && (h.role === "user" || h.role === "assistant") && typeof h.text === "string",
    )
    .map((h) => ({ role: h.role, text: h.text.slice(0, 1000) }))
    .slice(-12);
  if (clean.at(-1)?.role !== "user" || !clean.at(-1)!.text.trim())
    return { ...empty, status: "error", text: "Please type a question." };

  await trackEvent(db, "assistant_message", { userId: user.id });
  const reply = await askAssistant(db, clean);

  let cars: CarLink[] = [];
  if (reply.listingIds.length) {
    const rows = await db
      .select({
        id: t.listings.id,
        title: t.listings.title,
        price: t.listings.price,
        mileage: t.listings.mileage,
        town: t.dealers.town,
        status: t.listings.status,
      })
      .from(t.listings)
      .innerJoin(t.dealers, eq(t.dealers.id, t.listings.dealerId))
      .where(inArray(t.listings.id, reply.listingIds));
    cars = reply.listingIds
      .map((id) => rows.find((r) => r.id === id))
      .filter((r) => r !== undefined);
  }
  return {
    text: reply.text,
    status: reply.status,
    cars,
    searchHref: reply.searchHref,
    compareHref: reply.compareHref,
  };
}
