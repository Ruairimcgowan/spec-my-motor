/**
 * Import a dealer stock feed from a file or URL.
 *
 *   npm run feed:import -- --dealer <slug> --file samples/feeds/demo-stock.csv
 *   npm run feed:import -- --dealer <slug> --url https://dealer.example/stock.xml [--type xml]
 *
 * The dealer must have consent recorded. Afterwards run `npm run worker -- --once` to process
 * the queued decodes and alert matching.
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { config } from "dotenv";
config({ quiet: true });

async function main() {
  const { values } = parseArgs({
    options: {
      dealer: { type: "string" },
      file: { type: "string" },
      url: { type: "string" },
      type: { type: "string" },
    },
  });
  if (!values.dealer || (!values.file && !values.url)) {
    console.error(
      "Usage: npm run feed:import -- --dealer <slug> (--file <path> | --url <https url>)",
    );
    process.exit(2);
  }
  const { eq } = await import("drizzle-orm");
  const { getDb, closeDb } = await import("@/db/client");
  const t = await import("@/db/schema");
  const { importFeed, fetchDealerFeed, sniffFeedType } = await import("@/lib/ingest");
  const db = getDb();
  const [dealer] = await db.select().from(t.dealers).where(eq(t.dealers.slug, values.dealer));
  if (!dealer) throw new Error(`No dealer with slug "${values.dealer}"`);
  const content = values.file
    ? await readFile(values.file, "utf8")
    : await fetchDealerFeed(values.url!);
  const type =
    (values.type as "csv" | "xml" | "json" | undefined) ??
    sniffFeedType(content, values.file ?? values.url);
  const { stats, errors } = await importFeed(db, dealer.id, content, { type });
  console.log(`Imported ${type.toUpperCase()} feed for ${dealer.name}:`);
  console.table(stats);
  if (errors.length) console.log("Problems:\n- " + errors.join("\n- "));
  await closeDb();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
