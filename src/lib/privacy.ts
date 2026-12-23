/**
 * Personal data housekeeping (UK GDPR): what we hold about a user, deleting it on request, and
 * deleting old data on a schedule. Buyers are the only individuals whose data we hold: an email
 * address, saved searches, their shortlist, sign-in sessions, emails we sent them, and usage events.
 */
import { eq, lt } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { listFoundCars } from "@/lib/found";

/** How long we keep things. The privacy page quotes these numbers. */
export const RETENTION = {
  eventsMonths: 13,
  sentEmailsDays: 90,
} as const;

/** Everything we hold about one user, for "download my data". */
export async function exportAccount(db: DB, userId: string) {
  const [user] = await db.select().from(t.users).where(eq(t.users.id, userId));
  if (!user) return null;
  const [searches, shortlist, emails, events] = await Promise.all([
    db.select().from(t.savedSearches).where(eq(t.savedSearches.userId, userId)),
    listFoundCars(db, userId),
    db
      .select({
        subject: t.emailOutbox.subject,
        sentAt: t.emailOutbox.sentAt,
        createdAt: t.emailOutbox.createdAt,
      })
      .from(t.emailOutbox)
      .where(eq(t.emailOutbox.to, user.email)),
    db
      .select({ name: t.events.name, props: t.events.props, createdAt: t.events.createdAt })
      .from(t.events)
      .where(eq(t.events.userId, userId)),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    account: { email: user.email, createdAt: user.createdAt, lastLoginAt: user.lastLoginAt },
    savedSearches: searches.map((s) => ({
      name: s.name,
      description: s.naturalLanguageText,
      spec: s.spec,
      alertFrequency: s.alertFrequency,
      includeNearMisses: s.includeNearMisses,
      active: s.active,
      createdAt: s.createdAt,
    })),
    shortlist: shortlist.map(({ car: { id: _id, userId: _userId, ...car }, prices }) => ({
      ...car,
      prices: prices.map((p) => ({ price: p.price, seenAt: p.seenAt })),
    })),
    emailsSentToYou: emails,
    activity: events,
  };
}

/**
 * Delete an account and everything tied to it. Saved searches, shortlist, alerts and sessions go
 * with the user row (database cascades); emails and sign-in links to the address are deleted;
 * usage events are kept for counting but no longer linked to anyone.
 */
export async function deleteAccount(db: DB, userId: string) {
  return db.transaction(async (tx) => {
    const [user] = await tx.select().from(t.users).where(eq(t.users.id, userId));
    if (!user) return false;
    await tx.update(t.events).set({ userId: null }).where(eq(t.events.userId, userId));
    await tx.delete(t.emailOutbox).where(eq(t.emailOutbox.to, user.email));
    await tx.delete(t.loginTokens).where(eq(t.loginTokens.email, user.email));
    await tx.delete(t.users).where(eq(t.users.id, userId));
    return true;
  });
}

/** Run by the worker: delete data older than the retention periods. */
export async function purgeOldData(db: DB, now = new Date()) {
  const eventsBefore = new Date(now);
  eventsBefore.setUTCMonth(eventsBefore.getUTCMonth() - RETENTION.eventsMonths);
  const emailsBefore = new Date(now.getTime() - RETENTION.sentEmailsDays * 86400_000);
  const events = await db
    .delete(t.events)
    .where(lt(t.events.createdAt, eventsBefore))
    .returning({ id: t.events.id });
  const emails = await db
    .delete(t.emailOutbox)
    .where(lt(t.emailOutbox.createdAt, emailsBefore))
    .returning({ id: t.emailOutbox.id });
  return { events: events.length, emails: emails.length };
}
