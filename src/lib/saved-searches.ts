/** Saved searches: create, list, update, delete. Plain functions over the database. */
import { and, desc, eq, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import type { SearchSpec } from "@/lib/spec";

export const MAX_SAVED_SEARCHES_PER_USER = 25;

export async function createSavedSearch(
  db: DB,
  input: {
    userId: string;
    name: string;
    spec: SearchSpec;
    naturalLanguageText?: string | null;
    alertFrequency?: "instant" | "daily";
    minScore?: number;
    includeNearMisses?: boolean;
  },
) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(t.savedSearches)
    .where(eq(t.savedSearches.userId, input.userId));
  if (n >= MAX_SAVED_SEARCHES_PER_USER)
    throw new Error(`You can save up to ${MAX_SAVED_SEARCHES_PER_USER} searches.`);
  const [row] = await db
    .insert(t.savedSearches)
    .values({
      userId: input.userId,
      name: input.name.trim().slice(0, 120) || "My search",
      spec: input.spec,
      naturalLanguageText: input.naturalLanguageText ?? null,
      alertFrequency: input.alertFrequency ?? "instant",
      minScore: input.minScore ?? 0,
      includeNearMisses: input.includeNearMisses ?? true,
    })
    .returning();
  return row;
}

export async function listSavedSearches(db: DB, userId: string) {
  return db
    .select()
    .from(t.savedSearches)
    .where(eq(t.savedSearches.userId, userId))
    .orderBy(desc(t.savedSearches.createdAt));
}

export async function getSavedSearch(db: DB, userId: string, id: number) {
  const [row] = await db
    .select()
    .from(t.savedSearches)
    .where(and(eq(t.savedSearches.id, id), eq(t.savedSearches.userId, userId)));
  return row ?? null;
}

export async function updateSavedSearch(
  db: DB,
  userId: string,
  id: number,
  patch: Partial<
    Pick<
      typeof t.savedSearches.$inferInsert,
      "name" | "active" | "alertFrequency" | "includeNearMisses" | "minScore"
    >
  >,
) {
  const [row] = await db
    .update(t.savedSearches)
    .set(patch)
    .where(and(eq(t.savedSearches.id, id), eq(t.savedSearches.userId, userId)))
    .returning();
  return row ?? null;
}

export async function deleteSavedSearch(db: DB, userId: string, id: number) {
  const rows = await db
    .delete(t.savedSearches)
    .where(and(eq(t.savedSearches.id, id), eq(t.savedSearches.userId, userId)))
    .returning({ id: t.savedSearches.id });
  return rows.length > 0;
}
