import type { MatchResult } from "@/lib/matching";
import { RequirementChip } from "./result-card";

const FILTER_WORDS: Record<string, string> = {
  make: "different make",
  model: "different model",
  generation: "different or unknown generation",
  body: "different or unknown body",
  fuel: "different or unknown fuel",
  transmission: "different or unknown gearbox",
  yearMin: "too old, or no year",
  yearMax: "too new, or no year",
  priceMin: "under your price range",
  priceMax: "over budget",
  mileageMax: "too many miles",
};

export function matchVerdict(m: MatchResult): { text: string; good: boolean } {
  if (m.failedFilters.length)
    return {
      text: `Outside this search: ${m.failedFilters.map((f) => FILTER_WORDS[f] ?? f).join(", ")}`,
      good: false,
    };
  if (m.missing.length)
    return { text: `No sign of ${m.missing.length} of your must-haves`, good: false };
  return { text: "Has everything you asked for", good: true };
}

/** How a shortlisted car measures up against one search. */
export function FoundMatch({ result }: { result: MatchResult }) {
  const v = matchVerdict(result);
  // Option codes belong to one make, so they say nothing about another make's car.
  const comparable = !result.failedFilters.includes("make");
  return (
    <div className="space-y-2 text-sm">
      <p className={v.good ? "font-semibold text-emerald-800" : "font-semibold text-amber-900"}>
        {v.good ? "✓ " : ""}
        {v.text}
        {comparable && result.niceToHave.length > 0 && (
          <span className="ml-2 font-normal text-muted">Nice-to-haves {result.score}%</span>
        )}
      </p>
      {comparable && result.mustHave.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {result.mustHave.map((r) => (
            <RequirementChip key={r.requirement.ref} r={r} />
          ))}
        </div>
      )}
    </div>
  );
}
