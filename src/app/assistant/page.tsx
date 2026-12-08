import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AssistantChat } from "@/components/assistant-chat";
import { aiEnabled } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Ask the assistant" };

export default function AssistantPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Ask the assistant</h1>
        <p className="text-sm text-muted">
          Describe what you&apos;re after or ask about a car. The assistant searches the same
          listings as the rest of the site and tells you what&apos;s confirmed by a build sheet and
          what&apos;s only likely.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <AssistantBody />
      </Suspense>
    </div>
  );
}

async function AssistantBody() {
  const user = await getCurrentUser();
  if (!aiEnabled())
    return (
      <div className="card p-6 text-sm">
        <p>The assistant is switched off at the moment.</p>
        <p className="mt-2 text-muted">
          You can still{" "}
          <Link href="/search" className="text-brand underline">
            describe the car in the search box
          </Link>{" "}
          — we&apos;ll turn it into filters you can edit.
        </p>
      </div>
    );
  if (!user)
    return (
      <div className="card space-y-3 p-6 text-sm">
        <p>
          Sign in to use the assistant. It&apos;s free; we just need an email to keep usage fair.
        </p>
        <Link href="/login?next=/assistant" className="btn-primary inline-block">
          Sign in
        </Link>
      </div>
    );
  return <AssistantChat />;
}
