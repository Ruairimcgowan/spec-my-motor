"use client";

import { useActionState } from "react";
import { requestLoginAction, type LoginState } from "@/app/actions/auth";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLoginAction, {
    status: "idle",
  });
  if (state.status === "sent") {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          {state.message} Check your inbox (and spam folder).
        </p>
        {state.devLink && (
          <p className="text-sm">
            <span className="text-muted">Development mode — no real email was sent: </span>
            <a href={state.devLink} className="text-brand underline">
              open the sign-in link
            </a>
          </p>
        )}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <label className="label" htmlFor="email">
        Email address
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        className="input"
        placeholder="you@example.com"
      />
      {state.status === "error" && <p className="text-sm text-red-700">{state.message}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      <p className="text-xs text-muted">
        No password needed. We&apos;ll only email you about your saved searches.
      </p>
    </form>
  );
}
