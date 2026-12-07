/**
 * Magic-link login. Plain functions over the database so they can be tested without Next.js.
 *
 * - A login link carries a random token; only its SHA-256 hash is stored, so a database leak
 *   can't be used to log in. Links expire after 20 minutes and work once.
 * - A session is another random token in an HttpOnly cookie, again stored only as a hash.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { config } from "@/lib/config";

export const LOGIN_TOKEN_TTL_MS = 20 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const hashToken = (token: string) =>
  createHash("sha256").update(`${config.sessionSecret}:${token}`).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

export function normaliseEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

/** Only allow redirects to paths on this site. */
export function safeRedirect(path: string | null | undefined): string {
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.includes("\\"))
    return "/account";
  return path;
}

export async function createLoginToken(
  db: DB,
  email: string,
  redirectTo?: string,
  now = new Date(),
) {
  const token = newToken();
  await db.insert(t.loginTokens).values({
    tokenHash: hashToken(token),
    email: normaliseEmail(email),
    redirectTo: safeRedirect(redirectTo),
    expiresAt: new Date(now.getTime() + LOGIN_TOKEN_TTL_MS),
  });
  return { token, url: `${config.appUrl}/auth/verify?token=${encodeURIComponent(token)}` };
}

/** Use a login token. Returns the user (created on first login) or null if invalid/expired/used. */
export async function consumeLoginToken(db: DB, token: string, now = new Date()) {
  const [row] = await db
    .update(t.loginTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(t.loginTokens.tokenHash, hashToken(token)),
        isNull(t.loginTokens.usedAt),
        gt(t.loginTokens.expiresAt, now),
      ),
    )
    .returning();
  if (!row) return null;
  const [user] = await db
    .insert(t.users)
    .values({ email: row.email, lastLoginAt: now })
    .onConflictDoUpdate({ target: t.users.email, set: { lastLoginAt: now } })
    .returning();
  return { user, redirectTo: safeRedirect(row.redirectTo) };
}

export async function createSession(db: DB, userId: string, now = new Date()) {
  const token = newToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.insert(t.sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export type SessionUser = { id: string; email: string; isAdmin: boolean };

export async function userForSessionToken(
  db: DB,
  token: string,
  now = new Date(),
): Promise<SessionUser | null> {
  const [row] = await db
    .select({ id: t.users.id, email: t.users.email })
    .from(t.sessions)
    .innerJoin(t.users, eq(t.users.id, t.sessions.userId))
    .where(and(eq(t.sessions.tokenHash, hashToken(token)), gt(t.sessions.expiresAt, now)))
    .limit(1);
  if (!row) return null;
  return { ...row, isAdmin: config.adminEmails.includes(row.email.toLowerCase()) };
}

export async function deleteSession(db: DB, token: string) {
  await db.delete(t.sessions).where(eq(t.sessions.tokenHash, hashToken(token)));
}

/** Housekeeping: drop expired tokens and sessions. */
export async function purgeExpired(db: DB, now = new Date()) {
  await db.delete(t.loginTokens).where(lt(t.loginTokens.expiresAt, now));
  await db.delete(t.sessions).where(lt(t.sessions.expiresAt, now));
}
