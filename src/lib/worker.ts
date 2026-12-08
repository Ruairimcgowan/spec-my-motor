/**
 * One "tick" of background work. Run it every minute or so — via `npm run worker` (a loop), or
 * from a scheduler hitting /api/cron/tick (e.g. Vercel Cron).
 */
import type { DB } from "@/db/client";
import { sendDailyDigests, sendInstantAlerts } from "@/lib/alerts";
import { purgeExpired } from "@/lib/auth/tokens";
import { purgeOldData } from "@/lib/privacy";
import { runDueFeeds } from "@/lib/ingest";
import { runJobs } from "@/lib/jobs";
import { handlers } from "@/lib/jobs/handlers";

/** Hour of day (UK time) when daily digests go out. */
export const DIGEST_HOUR = 8;

function ukHour(now: Date) {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Europe/London",
    }).format(now),
  );
}

export async function runWorkerTick(
  db: DB,
  now = new Date(),
  opts: { forceDigest?: boolean; skipFeeds?: boolean } = {},
) {
  // Fetch dealers' feed URLs that are due (each at most every FEED_INTERVAL_HOURS).
  const feeds = opts.skipFeeds ? 0 : await runDueFeeds(db, now);
  let jobs = { claimed: 0, done: 0, failed: 0 };
  // Drain the queue (bounded so one tick can't run forever).
  for (let i = 0; i < 20; i++) {
    const r = await runJobs(db, handlers, 50, now);
    jobs = {
      claimed: jobs.claimed + r.claimed,
      done: jobs.done + r.done,
      failed: jobs.failed + r.failed,
    };
    if (r.claimed === 0) break;
  }
  const instant = await sendInstantAlerts(db, now);
  const digests =
    opts.forceDigest || ukHour(now) >= DIGEST_HOUR ? await sendDailyDigests(db, now) : 0;
  await purgeExpired(db, now);
  await purgeOldData(db, now);
  return { feeds, jobs, instantEmails: instant, digestEmails: digests };
}
