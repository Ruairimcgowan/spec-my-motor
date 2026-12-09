/** Seeds the dev database with the demo catalogue, dealers and listings, then prints a summary. */
import { config } from "dotenv";
config({ quiet: true });

async function main() {
  const { getDb, closeDb } = await import("@/db/client");
  const { seedDatabase } = await import("@/seed");
  const { printSummary } = await import("./summary");
  const db = getDb();
  // --force: seed even if real dealers exist (deletes them and their cars).
  const counts = await seedDatabase(db, new Date(), { force: process.argv.includes("--force") });
  console.log(
    `Seeded ${counts.catalog} catalogue options, ${counts.dealers} dealers, ${counts.listings} listings.`,
  );
  // The owner's own car isn't demo data, so put it back after the demo cars are replaced.
  const { seedOwnerCar } = await import("./seed-owner-car");
  console.log(`Owner's car: /cars/${await seedOwnerCar(db)}\n`);
  await printSummary(db);
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
