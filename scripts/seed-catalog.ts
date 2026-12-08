/** Updates the option catalogue from src/seed/catalog.ts without touching dealers or cars. */
import { config } from "dotenv";
config({ quiet: true });

async function main() {
  const { getDb, closeDb } = await import("@/db/client");
  const { seedCatalog } = await import("@/seed");
  const db = getDb();
  const r = await seedCatalog(db);
  console.log(`Catalogue updated: ${r.catalog} options. Dealers and cars were not changed.`);
  console.log("The website picks up the change within a minute.");
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
