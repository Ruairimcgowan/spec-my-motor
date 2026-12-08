/** Shared helpers for integration tests that use the test database. */
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { seedDatabase } from "@/seed";
import { invalidateCatalogCache } from "@/lib/search";

/** Wipe all data and load the demo seed into the test database. */
export async function resetAndSeed() {
  const db = getDb();
  await db.execute(
    sql`TRUNCATE users, login_tokens, sessions, saved_searches, alert_matches, email_outbox, events, jobs, api_usage, decode_cache, ai_cache RESTART IDENTITY CASCADE`,
  );
  await seedDatabase(db, new Date(), { force: true });
  invalidateCatalogCache();
  return db;
}
