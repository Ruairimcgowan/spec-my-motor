/** Prints a plain-English summary of what's in the database. */
import { sql } from "drizzle-orm";
import type { DB } from "@/db/client";

export async function printSummary(db: DB) {
  const q = async <T>(query: ReturnType<typeof sql>) => (await db.execute(query)) as unknown as T[];

  console.log("== Listings by model and status ==");
  console.table(
    await q(sql`select v.make, v.model, v.generation as gen,
      count(*) filter (where l.status='live')::int as live,
      count(*) filter (where l.status='sold')::int as sold,
      count(*) filter (where l.status='removed')::int as removed,
      min(l.price) as min_price, max(l.price) as max_price,
      min(v.model_year) as from_year, max(v.model_year) as to_year
      from listings l join vehicles v on v.id=l.vehicle_id group by 1,2,3 order by 1,2`),
  );

  console.log("== Build sheets ==");
  console.table(
    await q(
      sql`select case when decoded_at is null then 'no build sheet (seller text + trim standard)' else 'decoded build sheet' end as kind, count(*)::int as cars from vehicles group by 1`,
    ),
  );

  console.log("== Option evidence by source ==");
  console.table(
    await q(
      sql`select source, count(*)::int as options, round(avg(confidence)::numeric,2) as avg_confidence from vehicle_options group by 1 order by 2 desc`,
    ),
  );

  console.log("== Option catalogue ==");
  console.table(
    await q(
      sql`select make, category, count(*)::int as options, count(*) filter (where verified)::int as verified, count(*) filter (where not verified)::int as unverified from option_catalog group by 1,2 order by 1,2`,
    ),
  );

  console.log("== Dealers ==");
  console.table(
    await q(
      sql`select d.name, d.town, d.postcode, count(l.id)::int as listings from dealers d left join listings l on l.dealer_id=d.id group by d.id order by d.name`,
    ),
  );

  console.log("== Most common options on live cars ==");
  console.table(
    await q(sql`select v.make, vo.option_code as code, c.name, count(*)::int as cars
      from vehicle_options vo join vehicles v on v.id=vo.vehicle_id join listings l on l.vehicle_id=v.id
      left join option_catalog c on c.make=v.make and c.code=vo.option_code
      where l.status='live' and c.category not in ('paint','wheels','upholstery')
      group by 1,2,3 order by 4 desc limit 12`),
  );
}
