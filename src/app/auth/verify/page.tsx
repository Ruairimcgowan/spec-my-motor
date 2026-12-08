import { io } from "next/cache";
import type { Metadata } from "next";
import { Suspense } from "react";
import { verifyLoginAction } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Sign in" };

/**
 * The emailed link lands here and the user presses a button to finish signing in.
 * (We don't sign in on page load, because email scanners open links automatically and would
 * use up the one-time token.)
 */
export default function VerifyPage(props: PageProps<"/auth/verify">) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-6 text-center">
        <h1 className="mb-4 text-2xl font-bold">Finish signing in</h1>
        <Suspense>
          <VerifyForm searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function VerifyForm({
  searchParams,
}: {
  searchParams: PageProps<"/auth/verify">["searchParams"];
}) {
  await io(); // reads live data (and the time): render per request
  const token = (await searchParams).token;
  if (typeof token !== "string") return <p className="text-muted">This link is incomplete.</p>;
  return (
    <form action={verifyLoginAction}>
      <input type="hidden" name="token" value={token} />
      <button className="btn-primary w-full">Sign in to SpecMyMotor</button>
    </form>
  );
}
