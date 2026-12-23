"use client";

import { useActionState } from "react";
import { addFoundCarAction, type FoundFormState } from "@/app/actions/found";

export function PasteAdvertForm() {
  const [state, action, pending] = useActionState<FoundFormState, FormData>(addFoundCarAction, {});
  return (
    // The key puts the pasted text back after an error (React clears forms once an action runs).
    <form key={JSON.stringify(state)} action={action} className="card space-y-3 p-4">
      <div>
        <label className="label" htmlFor="advert">
          Paste an advert
        </label>
        <textarea
          id="advert"
          name="text"
          rows={7}
          required
          defaultValue={state.text}
          className="input"
          placeholder={
            "On the advert's page, select all (Ctrl+A), copy (Ctrl+C) and paste here.\n\nOr just type it: BMW M3 Competition 2022, £58,995, 21,000 miles, carbon buckets, HUD"
          }
        />
        <p className="mt-1 text-xs text-muted">
          Phone numbers, email addresses and full postcodes are removed before it&apos;s saved.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="advert-url">
            Link to it (optional)
          </label>
          <input
            id="advert-url"
            name="url"
            type="url"
            defaultValue={state.url}
            className="input"
            placeholder="https://"
          />
        </div>
        <div>
          <label className="label" htmlFor="advert-price">
            Price (if not in the text)
          </label>
          <input
            id="advert-price"
            name="price"
            inputMode="numeric"
            defaultValue={state.price}
            className="input"
            placeholder="£"
          />
        </div>
        <button className="btn-primary" disabled={pending}>
          {pending ? "Reading…" : "Check it"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
    </form>
  );
}
