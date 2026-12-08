/** "Download my data": everything we hold about the signed-in user, as a JSON file. */
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import { exportAccount } from "@/lib/privacy";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/account", req.url));
  const data = await exportAccount(getDb(), user.id);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="specmymotor-my-data.json"',
      "cache-control": "no-store",
    },
  });
}
