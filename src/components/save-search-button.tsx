import { saveSearchAction } from "@/app/actions/searches";

/** "Save & alert me" — works without JavaScript. Sends you to sign in first if needed. */
export function SaveSearchButton({ query, nl }: { query: string; nl?: string }) {
  return (
    <form action={saveSearchAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="query" value={query} />
      {nl && <input type="hidden" name="nl" value={nl} />}
      <select
        name="frequency"
        className="input w-auto py-1.5"
        aria-label="Alert frequency"
        defaultValue="instant"
      >
        <option value="instant">Email me instantly</option>
        <option value="daily">Daily digest</option>
      </select>
      <button type="submit" className="btn-primary">
        🔔 Save &amp; alert me
      </button>
    </form>
  );
}
