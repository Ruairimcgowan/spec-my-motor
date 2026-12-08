import { nlSearchAction } from "@/app/actions/nl";

/** "Describe the car you want" — turned into filters you can then edit. Works without JS. */
export function NlSearchBox({ defaultValue, large }: { defaultValue?: string; large?: boolean }) {
  return (
    <form action={nlSearchAction} className="flex flex-col gap-2 sm:flex-row" role="search">
      <label htmlFor="nl-q" className="sr-only">
        Describe the car you want
      </label>
      <input
        id="nl-q"
        name="q"
        defaultValue={defaultValue}
        maxLength={500}
        required
        placeholder="e.g. Black Sapphire M3 with carbon buckets and HUD under £70k near Belfast"
        className={`input grow ${large ? "py-3 text-base" : ""}`}
      />
      <button className={`btn-primary whitespace-nowrap ${large ? "px-6 py-3 text-base" : ""}`}>
        Find it
      </button>
    </form>
  );
}
