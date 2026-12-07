/**
 * Database connection. One shared connection pool per process.
 * In development Next.js reloads modules often, so the pool is kept on globalThis
 * to avoid opening a new pool on every hot reload.
 */
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  specmymotorSql?: ReturnType<typeof postgres>;
  specmymotorDb?: DB;
  specmymotorUrl?: string;
};

export function getDb(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
  if (!globalForDb.specmymotorDb || globalForDb.specmymotorUrl !== url) {
    globalForDb.specmymotorSql = postgres(url, { max: 10, onnotice: () => {} });
    globalForDb.specmymotorDb = drizzle(globalForDb.specmymotorSql, { schema });
    globalForDb.specmymotorUrl = url;
  }
  return globalForDb.specmymotorDb;
}

/** Close the pool (used by scripts and tests so the process can exit). */
export async function closeDb(): Promise<void> {
  await globalForDb.specmymotorSql?.end({ timeout: 5 });
  globalForDb.specmymotorSql = undefined;
  globalForDb.specmymotorDb = undefined;
  globalForDb.specmymotorUrl = undefined;
}

export { schema };
