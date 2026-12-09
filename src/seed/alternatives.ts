/**
 * Options that are alternatives to each other: a car has one of them, never all. Keyed
 * "Make:CODE" → [group, rank]. "All the options" counts each group once, as its best member
 * (highest rank); members with equal rank are equally good, so either counts.
 *
 * Without this, a fully loaded car couldn't reach 100%: it can't have both cruise control and
 * adaptive cruise, or both LED and Laserlight headlights. A test checks every key exists.
 */
export const OPTION_ALTERNATIVES: Record<string, [group: string, rank: number]> = {
  // BMW: headlights, driver assistance, suspension
  "BMW:5A2": ["headlights", 1], // LED
  "BMW:552": ["headlights", 2], // Adaptive LED
  "BMW:5AZ": ["headlights", 3], // Laserlight
  "BMW:5AS": ["driving_assistant", 1],
  "BMW:5AU": ["driving_assistant", 2], // Professional includes the standard one
  "BMW:704": ["suspension", 1], // M Sport suspension
  "BMW:2VF": ["suspension", 2], // Adaptive M suspension
  // G80 M3: carbon bucket seats have no electric memory or ventilation; comfort seats do.
  "BMW:48C": ["front_seats", 1],
  "BMW:459": ["front_seats", 1],
  "BMW:453": ["front_seats", 1],
  // Audi: cruise and headlights (pre-facelift Matrix and facelift Matrix are equally the best)
  "Audi:8T6": ["cruise", 1],
  "Audi:8T5": ["cruise", 2],
  "Audi:8IT": ["headlights", 1],
  "Audi:8G4": ["headlights", 2],
  "Audi:8IY": ["headlights", 2],
};
