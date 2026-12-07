/**
 * Email goes through a provider interface:
 * - "outbox" (default in development): stored in the email_outbox table, viewable at /admin/outbox.
 * - "resend": sent via the Resend HTTP API (needs RESEND_API_KEY). Also recorded in the outbox.
 */
import { eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as t from "@/db/schema";
import { config } from "@/lib/config";

export type Email = { to: string; subject: string; html: string; text: string };

export interface EmailProvider {
  name: string;
  send(email: Email): Promise<{ id: string | null }>;
}

const outboxProvider: EmailProvider = {
  name: "outbox",
  async send() {
    return { id: null };
  },
};

const resendProvider: EmailProvider = {
  name: "resend",
  async send(email) {
    if (!config.email.resendApiKey) throw new Error("RESEND_API_KEY is not set");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.email.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.email.from,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
    });
    if (!res.ok) throw new Error(`Resend error ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as { id?: string };
    return { id: body.id ?? null };
  },
};

export function getEmailProvider(): EmailProvider {
  return config.email.provider === "resend" ? resendProvider : outboxProvider;
}

/** Send an email and record it in the outbox table. Never throws: failures are recorded. */
export async function sendEmail(db: DB, email: Email, provider = getEmailProvider()) {
  const [row] = await db
    .insert(t.emailOutbox)
    .values({ ...email, provider: provider.name })
    .returning({ id: t.emailOutbox.id });
  try {
    const { id } = await provider.send(email);
    await db
      .update(t.emailOutbox)
      .set({ sentAt: new Date(), providerMessageId: id })
      .where(eq(t.emailOutbox.id, row.id));
    return { ok: true as const, outboxId: row.id };
  } catch (err) {
    await db
      .update(t.emailOutbox)
      .set({ error: String(err) })
      .where(eq(t.emailOutbox.id, row.id));
    return { ok: false as const, outboxId: row.id, error: String(err) };
  }
}

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Simple, readable HTML wrapper shared by all emails. */
export function layoutEmail(title: string, bodyHtml: string, footerHtml = "") {
  return `<!doctype html><html><body style="margin:0;background:#f7f7f5;font-family:Arial,Helvetica,sans-serif;color:#14171c">
<div style="max-width:600px;margin:0 auto;padding:24px">
<div style="font-size:20px;font-weight:800;color:#0b4d3b;margin-bottom:4px">SpecMyMotor</div>
<div style="font-size:12px;color:#5f6670;margin-bottom:20px">Spec it like new. Find it used.</div>
<div style="background:#fff;border:1px solid #e2e3df;border-radius:12px;padding:20px">
<h1 style="font-size:18px;margin:0 0 12px">${escapeHtml(title)}</h1>
${bodyHtml}
</div>
<div style="font-size:12px;color:#5f6670;margin-top:16px">${footerHtml}</div>
</div></body></html>`;
}
