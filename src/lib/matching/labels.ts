/**
 * How option evidence is described to users. Rule: anything not from a build sheet is labelled
 * so nobody mistakes it for fact.
 */
import type { OptionSource, PresentOption } from "./types";

export const SOURCE_LABELS: Record<OptionSource, string> = {
  build_sheet: "Build sheet",
  trim_standard: "Standard on this trim",
  listing_text: "Mentioned by seller",
  photo_ai: "Likely (from photos)",
};

/** Short badge text, or null when the option is a build-sheet fact. */
export function evidenceBadge(
  p: Pick<PresentOption, "source" | "confidence" | "viaPack">,
): string | null {
  if (p.source === "build_sheet") return null;
  if (p.source === "photo_ai") return `Likely · ${Math.round(p.confidence * 100)}%`;
  return SOURCE_LABELS[p.source];
}
