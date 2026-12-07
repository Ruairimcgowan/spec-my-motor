"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { trackEvent } from "@/lib/analytics";
import { endSession, startSession } from "@/lib/auth/session";
import {
  consumeLoginToken,
  createLoginToken,
  isValidEmail,
  normaliseEmail,
  safeRedirect,
} from "@/lib/auth/tokens";
import { config } from "@/lib/config";
import { escapeHtml, layoutEmail, sendEmail } from "@/lib/email";

export type LoginState = { status: "idle" | "sent" | "error"; message?: string; devLink?: string };

export async function requestLoginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = normaliseEmail(String(formData.get("email") ?? ""));
  const next = safeRedirect(String(formData.get("next") ?? ""));
  if (!isValidEmail(email))
    return { status: "error", message: "Please enter a valid email address." };
  const db = getDb();
  const { url } = await createLoginToken(db, email, next);
  const res = await sendEmail(db, {
    to: email,
    subject: "Your SpecMyMotor sign-in link",
    html: layoutEmail(
      "Sign in to SpecMyMotor",
      `<p>Click the button to sign in. The link works once and expires in 20 minutes.</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#0b4d3b;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">Sign in</a></p>
<p style="font-size:12px;color:#5f6670">If you didn't ask for this, you can ignore this email.</p>`,
    ),
    text: `Sign in to SpecMyMotor (link works once, expires in 20 minutes):\n${url}\n\nIf you didn't ask for this, ignore this email.`,
  });
  if (!res.ok)
    return { status: "error", message: "We couldn't send the email. Please try again shortly." };
  // In development with the outbox provider there's no real email, so show the link directly.
  const devLink = !config.isProduction && config.email.provider === "outbox" ? url : undefined;
  return { status: "sent", message: `We've emailed a sign-in link to ${email}.`, devLink };
}

export async function verifyLoginAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const db = getDb();
  const result = await consumeLoginToken(db, token);
  if (!result) redirect("/login?error=expired");
  await startSession(result.user.id);
  await trackEvent(db, "login", { userId: result.user.id });
  redirect(result.redirectTo);
}

export async function signOutAction() {
  await endSession();
  redirect("/");
}
