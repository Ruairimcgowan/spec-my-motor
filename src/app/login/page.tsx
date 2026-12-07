import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { safeRedirect } from "@/lib/auth/tokens";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-6">
        <h1 className="mb-1 text-2xl font-bold">Sign in</h1>
        <p className="mb-4 text-sm text-muted">
          Save searches and get an email the moment your spec is listed.
        </p>
        <Suspense>
          <LoginBody searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function LoginBody({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const p = await searchParams;
  const next = safeRedirect(typeof p.next === "string" ? p.next : undefined);
  return (
    <>
      {p.error === "expired" && (
        <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          That sign-in link has expired or was already used. Request a new one below.
        </p>
      )}
      <LoginForm next={next} />
    </>
  );
}
