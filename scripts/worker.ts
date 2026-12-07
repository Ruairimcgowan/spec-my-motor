/**
 * Background worker. `npm run worker` loops every 30 seconds; `npm run worker -- --once` runs
 * a single tick (handy with a system cron).
 */
import { config } from "dotenv";
config({ quiet: true });

async function main() {
  const { getDb, closeDb } = await import("@/db/client");
  const { runWorkerTick } = await import("@/lib/worker");
  const once = process.argv.includes("--once");
  const db = getDb();
  do {
    const r = await runWorkerTick(db);
    if (r.jobs.claimed || r.instantEmails || r.digestEmails)
      console.log(new Date().toISOString(), JSON.stringify(r));
    if (!once) await new Promise((res) => setTimeout(res, 30_000));
  } while (!once);
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
