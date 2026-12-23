/**
 * A tiny job queue in Postgres (the `jobs` table) — no extra infrastructure needed.
 * Jobs are claimed with FOR UPDATE SKIP LOCKED, so two workers never run the same job.
 * Failed jobs are retried with back-off, up to MAX_ATTEMPTS.
 */
import { sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";

export const MAX_ATTEMPTS = 5;
/** A job still "running" after this long was cut off (crash, restart, time limit): try it again. */
export const STUCK_AFTER_MINUTES = 60;

export type JobType =
  "match_listing" | "decode_vehicle" | "extract_listing_text" | "infer_from_photos";
export type Job = typeof t.jobs.$inferSelect;
export type JobHandler = (db: DB, payload: Record<string, unknown>) => Promise<void>;

export async function enqueue(
  db: DB,
  type: JobType,
  payload: Record<string, unknown>,
  runAfter = new Date(),
) {
  const [job] = await db
    .insert(t.jobs)
    .values({ type, payload, runAfter })
    .returning({ id: t.jobs.id });
  return job.id;
}

async function releaseStuck(db: DB) {
  await db.execute(sql`
    update jobs set
      status = (case when attempts >= ${MAX_ATTEMPTS} then 'failed' else 'pending' end)::job_status,
      last_error = 'Stopped part-way (the worker was interrupted)',
      updated_at = now()
    where status = 'running'
      and updated_at < now() - (${STUCK_AFTER_MINUTES} * interval '1 minute')`);
}

async function claim(db: DB, limit: number, now: Date): Promise<Job[]> {
  const rows = await db.execute(sql`
    update jobs set status = 'running', attempts = attempts + 1, updated_at = now()
    where id in (
      select id from jobs
      where status = 'pending' and run_after <= ${now.toISOString()}::timestamptz
      order by id
      limit ${limit}
      for update skip locked
    )
    returning id, type, payload, attempts`);
  return rows as unknown as Job[];
}

/** Run up to `limit` due jobs. Returns counts. */
export async function runJobs(
  db: DB,
  handlers: Partial<Record<JobType, JobHandler>>,
  limit = 50,
  now = new Date(),
) {
  await releaseStuck(db);
  const jobs = await claim(db, limit, now);
  let done = 0;
  let failed = 0;
  for (const job of jobs) {
    const handler = handlers[job.type as JobType];
    try {
      if (!handler) throw new Error(`No handler for job type ${job.type}`);
      await handler(db, job.payload as Record<string, unknown>);
      await db.execute(
        sql`update jobs set status = 'done', updated_at = now() where id = ${job.id}`,
      );
      done++;
    } catch (err) {
      failed++;
      const attempts = job.attempts;
      const giveUp = attempts >= MAX_ATTEMPTS;
      const backoffMinutes = 2 ** attempts;
      await db.execute(sql`update jobs set
          status = ${giveUp ? "failed" : "pending"}::job_status,
          last_error = ${String(err).slice(0, 2000)},
          run_after = now() + (${backoffMinutes} * interval '1 minute'),
          updated_at = now()
        where id = ${job.id}`);
    }
  }
  return { claimed: jobs.length, done, failed };
}
