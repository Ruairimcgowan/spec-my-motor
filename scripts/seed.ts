/** Seeds the dev database with the demo catalogue, dealers and listings, then prints a summary. */
import { config } from "dotenv";
config({ quiet: true });

async function main() {
  const { getDb, closeDb } = await import("@/db/client");
  const { seedDatabase } = await import("@/seed");
  const { printSummary } = await import("./summary");
  const db = getDb();
  const counts = await seedDatabase(db);
  console.log(
    `Seeded ${counts.catalog} catalogue options, ${counts.dealers} dealers, ${counts.listings} listings.\n`,
  );
  await printSummary(db);
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
