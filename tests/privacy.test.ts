/** Personal data: export, account deletion and scheduled retention. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, type DB } from "@/db/client";
import * as t from "@/db/schema";
import { deleteAccount, exportAccount, purgeOldData } from "@/lib/privacy";
import { createSavedSearch } from "@/lib/saved-searches";
import { parseSpec } from "@/lib/spec";
import { resetAndSeed } from "./helpers";

let db: DB;
beforeEach(async () => {
  db = await resetAndSeed();
});
afterAll(closeDb);

async function makeUser(email = "buyer@example.com") {
  const [u] = await db.insert(t.users).values({ email }).returning();
  await createSavedSearch(db, {
    userId: u.id,
    name: "My M3",
    spec: parseSpec({ make: "BMW", models: ["M3"] }),
    naturalLanguageText: "an M3",
  });
  await db
    .insert(t.sessions)
    .values({ tokenHash: `h-${email}`, userId: u.id, expiresAt: new Date(Date.now() + 1e9) });
  await db
    .insert(t.emailOutbox)
    .values({ to: email, subject: "New match", html: "x", text: "x", provider: "outbox" });
  await db.insert(t.events).values({ name: "login", userId: u.id });
  return u;
}

describe("privacy", () => {
  it("exports what we hold about a user", async () => {
    const u = await makeUser();
    const data = await exportAccount(db, u.id);
    expect(data?.account.email).toBe("buyer@example.com");
    expect(data?.savedSearches).toHaveLength(1);
    expect(data?.savedSearches[0]).toMatchObject({ name: "My M3", description: "an M3" });
    expect(data?.emailsSentToYou).toHaveLength(1);
    expect(data?.activity.map((e) => e.name)).toEqual(["login"]);
  });

  it("deletes the account and personal data, keeping anonymous counts", async () => {
    const u = await makeUser();
    const other = await makeUser("someone-else@example.com");
    expect(await deleteAccount(db, u.id)).toBe(true);

    expect(await db.select().from(t.users).where(eq(t.users.id, u.id))).toHaveLength(0);
    expect(
      await db.select().from(t.savedSearches).where(eq(t.savedSearches.userId, u.id)),
    ).toHaveLength(0);
    expect(await db.select().from(t.sessions).where(eq(t.sessions.userId, u.id))).toHaveLength(0);
    expect(await db.select().from(t.emailOutbox).where(eq(t.emailOutbox.to, u.email))).toHaveLength(
      0,
    );
    const logins = await db.select().from(t.events).where(eq(t.events.name, "login"));
    expect(logins.filter((e) => e.userId === null)).toHaveLength(1);
    // Nobody else is touched.
    expect(await exportAccount(db, other.id)).not.toBeNull();
    expect(await deleteAccount(db, u.id)).toBe(false);
  });

  it("purges old events and sent emails", async () => {
    const now = new Date("2026-12-08T00:00:00Z");
    await db.insert(t.events).values([
      { name: "search", createdAt: new Date("2025-10-01T00:00:00Z") }, // > 13 months
      { name: "search", createdAt: new Date("2026-01-01T00:00:00Z") },
    ]);
    await db.insert(t.emailOutbox).values([
      {
        to: "a@example.com",
        subject: "old",
        html: "",
        text: "",
        provider: "outbox",
        createdAt: new Date("2026-08-01T00:00:00Z"),
      },
      {
        to: "a@example.com",
        subject: "new",
        html: "",
        text: "",
        provider: "outbox",
        createdAt: new Date("2026-12-01T00:00:00Z"),
      },
    ]);
    const r = await purgeOldData(db, now);
    expect(r.events).toBeGreaterThanOrEqual(1);
    expect(r.emails).toBeGreaterThanOrEqual(1);
    const subjects = (await db.select().from(t.emailOutbox)).map((e) => e.subject);
    expect(subjects).toContain("new");
    expect(subjects).not.toContain("old");
  });
});
