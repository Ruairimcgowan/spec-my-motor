import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db/client";
import {
  consumeLoginToken,
  createLoginToken,
  createSession,
  deleteSession,
  isValidEmail,
  safeRedirect,
  userForSessionToken,
} from "@/lib/auth/tokens";

const db = getDb();
beforeEach(async () => {
  await db.execute(sql`TRUNCATE users, login_tokens, sessions RESTART IDENTITY CASCADE`);
});
afterAll(closeDb);

describe("magic link login", () => {
  it("logs in once with a valid link, creating the user", async () => {
    const { token, url } = await createLoginToken(db, "  Buyer@Example.com ", "/search?make=BMW");
    expect(url).toContain("/auth/verify?token=");
    const first = await consumeLoginToken(db, token);
    expect(first?.user.email).toBe("buyer@example.com");
    expect(first?.redirectTo).toBe("/search?make=BMW");
    expect(await consumeLoginToken(db, token)).toBeNull(); // single use
  });

  it("rejects expired links", async () => {
    const past = new Date(Date.now() - 60 * 60 * 1000);
    const { token } = await createLoginToken(db, "a@b.co", undefined, past);
    expect(await consumeLoginToken(db, token)).toBeNull();
  });

  it("rejects made-up tokens", async () => {
    expect(await consumeLoginToken(db, "not-a-real-token")).toBeNull();
  });

  it("sessions resolve to the user until deleted", async () => {
    const { token } = await createLoginToken(db, "a@b.co");
    const { user } = (await consumeLoginToken(db, token))!;
    const s = await createSession(db, user.id);
    expect((await userForSessionToken(db, s.token))?.email).toBe("a@b.co");
    await deleteSession(db, s.token);
    expect(await userForSessionToken(db, s.token)).toBeNull();
  });

  it("marks admins from ADMIN_EMAILS", async () => {
    const admin = process.env.ADMIN_EMAILS!.split(",")[0];
    const { token } = await createLoginToken(db, admin);
    const { user } = (await consumeLoginToken(db, token))!;
    const s = await createSession(db, user.id);
    expect((await userForSessionToken(db, s.token))?.isAdmin).toBe(true);
  });

  it("only redirects within the site", () => {
    expect(safeRedirect("/account")).toBe("/account");
    expect(safeRedirect("https://evil.com")).toBe("/account");
    expect(safeRedirect("//evil.com")).toBe("/account");
    expect(safeRedirect("/\\evil.com")).toBe("/account");
  });

  it("validates emails", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("nope")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
  });
});
