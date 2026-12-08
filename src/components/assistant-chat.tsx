"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { assistantAction, type AssistantActionResult } from "@/app/actions/assistant";
import { formatMiles, formatPrice } from "@/lib/format";

type Turn =
  | { role: "user"; text: string }
  | ({ role: "assistant" } & Pick<
      AssistantActionResult,
      "text" | "status" | "cars" | "searchHref" | "compareHref"
    >);

const EXAMPLES = [
  "Find me a G80 M3 Competition with carbon buckets under £75k",
  "Which Audi S4 Avants have the Bang & Olufsen sound system?",
  "Is there a 330e Touring with a heated steering wheel near Derry?",
];

/** Turn /cars/123 mentions in the reply into links; everything else stays plain text. */
function ReplyText({ text }: { text: string }) {
  const parts = text.split(/(\/cars\/\d+)/g);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((p, i) =>
        /^\/cars\/\d+$/.test(p) ? (
          <Link key={i} href={p} className="text-brand underline">
            {p}
          </Link>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </p>
  );
}

export function AssistantChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  function send(text: string) {
    const q = text.trim();
    if (!q || pending) return;
    const next: Turn[] = [...turns, { role: "user", text: q }];
    setTurns(next);
    setInput("");
    startTransition(async () => {
      let reply: AssistantActionResult;
      try {
        reply = await assistantAction(next.map((t) => ({ role: t.role, text: t.text })));
      } catch {
        reply = {
          text: "Sorry, something went wrong. Please try again.",
          status: "error",
          cars: [],
          searchHref: null,
          compareHref: null,
        };
      }
      setTurns((cur) => [...cur, { role: "assistant", ...reply }]);
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth" }));
    });
  }

  return (
    <div className="space-y-4">
      {turns.length === 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted">Try one of these:</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((e) => (
              <button key={e} type="button" className="chip text-left" onClick={() => send(e)}>
                {e}
              </button>
            ))}
          </div>
        </div>
      )}

      <ol className="space-y-3" aria-live="polite">
        {turns.map((t, i) =>
          t.role === "user" ? (
            <li key={i} className="ml-auto max-w-[85%] rounded-2xl bg-brand px-4 py-2 text-white">
              {t.text}
            </li>
          ) : (
            <li key={i} className="card max-w-[95%] space-y-3 p-4 text-sm">
              <ReplyText text={t.text} />
              {t.cars.length > 0 && (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {t.cars.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/cars/${c.id}`}
                        className="block rounded-lg border border-line p-3 hover:border-brand"
                      >
                        <span className="block font-semibold">{c.title}</span>
                        <span className="text-muted">
                          {formatPrice(c.price)} · {formatMiles(c.mileage)}
                          {c.town ? ` · ${c.town}` : ""}
                          {c.status !== "live" ? ` · ${c.status}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {t.searchHref && (
                <Link href={t.searchHref} className="inline-block text-brand underline">
                  Open this search (and save it for alerts)
                </Link>
              )}
              {t.compareHref && (
                <Link href={t.compareHref} className="ml-4 inline-block text-brand underline">
                  See the full comparison
                </Link>
              )}
              {t.status === "signed_out" && (
                <Link href="/login?next=/assistant" className="btn-primary inline-block">
                  Sign in
                </Link>
              )}
            </li>
          ),
        )}
        {pending && <li className="text-sm text-muted">Thinking…</li>}
      </ol>
      <div ref={endRef} />

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="assistant-q" className="sr-only">
          Ask about cars for sale
        </label>
        <input
          id="assistant-q"
          className="input grow"
          value={input}
          maxLength={1000}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about cars for sale…"
          disabled={pending}
        />
        <button className="btn-primary" disabled={pending || !input.trim()}>
          Send
        </button>
      </form>
      <p className="text-xs text-muted">
        The assistant uses the same search as the rest of the site. Options are labelled by evidence
        — only &ldquo;build sheet&rdquo; options are factory-confirmed. It can make mistakes, so
        check the car page before you travel.
      </p>
    </div>
  );
}
