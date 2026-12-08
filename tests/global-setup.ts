/** Runs once before all tests: bring the test database's schema up to date. */
import { config } from "dotenv";

export default async function setup() {
  config({ quiet: true });
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set (see .env.example)");
  const { runMigrations } = await import("../scripts/migrate");
  await runMigrations(url);
}
