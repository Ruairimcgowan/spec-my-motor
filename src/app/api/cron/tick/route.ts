/**
 * Scheduler entry point: runs one worker tick (jobs, instant alerts, daily digests).
 * Call every minute or few with header `Authorization: Bearer $CRON_SECRET`
 * (Vercel Cron sends this automatically when CRON_SECRET is set).
 */
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { config } from "@/lib/config";
import { runWorkerTick } from "@/lib/worker";

function authorised(req: NextRequest) {
  const secret = config.cronSecret;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function GET(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const result = await runWorkerTick(getDb());
  return NextResponse.json(result);
}
