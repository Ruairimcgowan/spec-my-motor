import { afterAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db/client";

describe("database", () => {
  afterAll(closeDb);

  it("connects to the test database and has the schema applied", async () => {
    const db = getDb();
    const rows = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from information_schema.tables where table_name = 'listings'`,
    );
    expect(rows[0].n).toBe(1);
    expect(process.env.DATABASE_URL).toContain("specmymotor_test");
  });
});
