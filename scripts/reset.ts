/** Drops everything in the database named by DATABASE_URL. Development only. */
import { config } from "dotenv";
import postgres from "postgres";

import { isMain } from "./is-main";

config({ quiet: true });

export async function resetDatabase(url: string) {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  await sql`DROP SCHEMA IF EXISTS public CASCADE`;
  await sql`DROP SCHEMA IF EXISTS drizzle CASCADE`;
  await sql`CREATE SCHEMA public`;
  await sql.end();
}

if (isMain(import.meta.url)) {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to reset in production");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  resetDatabase(url)
    .then(() => console.log("Database reset."))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
