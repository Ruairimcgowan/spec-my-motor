import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { when } from "@/components/admin";
import { requireAdmin } from "@/lib/auth/session";

export default function EmailPage(props: PageProps<"/admin/outbox/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <Email params={props.params} />
    </Suspense>
  );
}

async function Email({ params }: { params: PageProps<"/admin/outbox/[id]">["params"] }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [e] = await getDb().select().from(t.emailOutbox).where(eq(t.emailOutbox.id, id));
  if (!e) notFound();
  return (
    <div className="space-y-4">
      <Link href="/admin/outbox" className="text-sm text-muted underline">
        ← Emails
      </Link>
      <div>
        <h1 className="text-xl font-bold">{e.subject}</h1>
        <p className="text-sm text-muted">
          To {e.to} · {when(e.createdAt)} · {e.provider}
        </p>
      </div>
      {/* Rendered in a sandboxed frame: no scripts, no access to this page. */}
      <iframe
        title="Email preview"
        sandbox=""
        srcDoc={e.html}
        className="h-[600px] w-full rounded-lg border border-line bg-white"
      />
      <details>
        <summary className="cursor-pointer text-sm">Plain-text version</summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-white p-4 text-sm">{e.text}</pre>
      </details>
    </div>
  );
}
