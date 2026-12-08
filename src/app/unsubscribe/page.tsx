import { io } from "next/cache";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import { verifyUnsubscribeSig } from "@/lib/alerts";

export const metadata: Metadata = { title: "Stop alerts" };

async function unsubscribeAction(formData: FormData) {
  "use server";
  const id = Number(formData.get("s"));
  const sig = String(formData.get("sig") ?? "");
  if (!id || !verifyUnsubscribeSig(id, sig)) redirect("/unsubscribe?error=1");
  await getDb().update(t.savedSearches).set({ active: false }).where(eq(t.savedSearches.id, id));
  redirect("/unsubscribe?done=1");
}

/** Needs a button press, so email security scanners that open links can't unsubscribe people. */
export default function UnsubscribePage(props: PageProps<"/unsubscribe">) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-6">
        <Suspense>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/unsubscribe">["searchParams"] }) {
  await io(); // reads live data (and the time): render per request
  const p = await searchParams;
  if (p.done)
    return (
      <>
        <h1 className="mb-2 text-xl font-bold">Alerts stopped</h1>
        <p className="text-sm">
          We won&apos;t email you about that search any more. You can turn it back on from{" "}
          <a className="text-brand underline" href="/account">
            your account
          </a>
          .
        </p>
      </>
    );
  const id = Number(p.s);
  const sig = typeof p.sig === "string" ? p.sig : "";
  if (p.error || !id || !verifyUnsubscribeSig(id, sig))
    return <p>This unsubscribe link isn&apos;t valid. You can manage alerts from your account.</p>;
  const [row] = await getDb()
    .select({ name: t.savedSearches.name })
    .from(t.savedSearches)
    .where(eq(t.savedSearches.id, id));
  return (
    <form action={unsubscribeAction} className="space-y-3">
      <h1 className="text-xl font-bold">Stop alerts?</h1>
      <p className="text-sm">
        Stop emailing me about <strong>{row?.name ?? "this search"}</strong>.
      </p>
      <input type="hidden" name="s" value={id} />
      <input type="hidden" name="sig" value={sig} />
      <button className="btn-primary w-full">Stop these alerts</button>
    </form>
  );
}
