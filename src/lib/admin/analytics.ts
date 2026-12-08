/**
 * Pilot metrics for /admin/analytics, all from our own `events` table (plus saved searches and
 * alerts). The plan's three pilot measures are: saved searches created, alerts sent, and
 * click-throughs to dealers.
 */
import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";

export const PILOT_EVENTS = [
  "search",
  "nl_search",
  "saved_search_created",
  "alert_sent",
  "listing_view",
  "dealer_click",
  "deep_link_click",
  "assistant_message",
  "login",
] as const;

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function pilotMetrics(db: DB, days = 30, now = new Date()) {
  const since = new Date(now.getTime() - days * 86400_000);
  const before = new Date(since.getTime() - days * 86400_000);

  const totals = await db
    .select({
      name: t.events.name,
      current: sql<number>`count(*) filter (where ${t.events.createdAt} >= ${since.toISOString()}::timestamptz)::int`,
      previous: sql<number>`count(*) filter (where ${t.events.createdAt} < ${since.toISOString()}::timestamptz)::int`,
    })
    .from(t.events)
    .where(gte(t.events.createdAt, before))
    .groupBy(t.events.name);
  const total = (name: string) => {
    const r = totals.find((x) => x.name === name);
    return { current: r?.current ?? 0, previous: r?.previous ?? 0 };
  };

  const dailyRows = await db
    .select({
      day: sql<string>`to_char(${t.events.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      name: t.events.name,
      n: sql<number>`count(*)::int`,
    })
    .from(t.events)
    .where(gte(t.events.createdAt, since))
    .groupBy(sql`1`, t.events.name);
  const daily: { day: string; counts: Record<string, number> }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(new Date(now.getTime() - i * 86400_000));
    daily.push({
      day,
      counts: Object.fromEntries(dailyRows.filter((r) => r.day === day).map((r) => [r.name, r.n])),
    });
  }

  // Per dealer: views of their cars, clicks through to them, and how many came from alerts.
  const dealerId = sql<number>`(${t.events.props}->>'dealerId')::int`;
  const perDealerRows = await db
    .select({
      dealerId,
      views: sql<number>`count(*) filter (where ${t.events.name} = 'listing_view')::int`,
      clicks: sql<number>`count(*) filter (where ${t.events.name} = 'dealer_click')::int`,
      fromAlerts: sql<number>`count(*) filter (where ${t.events.props}->>'from' = 'alert')::int`,
    })
    .from(t.events)
    .where(
      and(
        gte(t.events.createdAt, since),
        sql`${t.events.name} in ('listing_view', 'dealer_click')`,
        isNotNull(sql`${t.events.props}->>'dealerId'`),
      ),
    )
    .groupBy(sql`1`);
  const dealers = await db
    .select({
      id: t.dealers.id,
      name: t.dealers.name,
      town: t.dealers.town,
      consent: t.dealers.consentGivenAt,
    })
    .from(t.dealers);
  const live = await db
    .select({ dealerId: t.listings.dealerId, n: sql<number>`count(*)::int` })
    .from(t.listings)
    .where(eq(t.listings.status, "live"))
    .groupBy(t.listings.dealerId);
  const perDealer = dealers
    .map((d) => {
      const r = perDealerRows.find((x) => x.dealerId === d.id);
      return {
        ...d,
        liveCars: live.find((l) => l.dealerId === d.id)?.n ?? 0,
        views: r?.views ?? 0,
        clicks: r?.clicks ?? 0,
        fromAlerts: r?.fromAlerts ?? 0,
      };
    })
    .sort((a, b) => b.clicks - a.clicks || b.views - a.views || a.name.localeCompare(b.name));

  // What people ask for in plain English, and what we couldn't understand (catalogue gaps).
  const nl = await db
    .select({ props: t.events.props, at: t.events.createdAt })
    .from(t.events)
    .where(and(eq(t.events.name, "nl_search"), gte(t.events.createdAt, since)))
    .orderBy(desc(t.events.createdAt))
    .limit(500);
  const unmatched = new Map<string, number>();
  let viaAi = 0;
  for (const e of nl) {
    const p = (e.props ?? {}) as { via?: string; unmatched?: string[] };
    if (p.via === "ai") viaAi++;
    for (const u of p.unmatched ?? []) {
      const k = u.toLowerCase().trim();
      unmatched.set(k, (unmatched.get(k) ?? 0) + 1);
    }
  }

  const [searches] = await db
    .select({
      active: sql<number>`count(*) filter (where ${t.savedSearches.active})::int`,
      users: sql<number>`count(distinct ${t.savedSearches.userId}) filter (where ${t.savedSearches.active})::int`,
    })
    .from(t.savedSearches);

  const alertsSent = total("alert_sent").current;
  const alertViews = perDealer.reduce((n, d) => n + d.fromAlerts, 0);

  return {
    days,
    totals: Object.fromEntries(PILOT_EVENTS.map((n) => [n, total(n)])) as Record<
      (typeof PILOT_EVENTS)[number],
      { current: number; previous: number }
    >,
    daily,
    perDealer,
    savedSearches: searches,
    alertClickThroughs: alertViews,
    alertClickRate: alertsSent ? alertViews / alertsSent : null,
    nl: {
      count: nl.length,
      viaAi,
      recent: nl.slice(0, 15).map((e) => ({
        q: String((e.props as { q?: string } | null)?.q ?? ""),
        at: e.at,
      })),
      topUnmatched: [...unmatched.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15),
    },
  };
}
