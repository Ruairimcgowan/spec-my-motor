/**
 * Catalogue index: fast lookups of options by make + code, and resolution of what a user asked
 * for ("494", "feature:heated_front_seats", a paint choice) into the option codes that satisfy it.
 */
import type { CatalogOption, Requirement } from "./types";

export const FEATURE_LABELS: Record<string, string> = {
  heated_front_seats: "Heated front seats",
  heated_steering_wheel: "Heated steering wheel",
  ventilated_front_seats: "Ventilated front seats",
  electric_memory_seats: "Electric seats with memory",
  sports_seats: "Sports seats",
  bucket_seats: "Carbon bucket seats",
  keyless_entry: "Keyless entry",
  sunroof: "Sunroof / panoramic roof",
  auto_dimming_mirrors: "Auto-dimming mirrors",
  ambient_lighting: "Ambient lighting",
  alarm: "Alarm",
  digital_cockpit_navigation: "Digital cockpit with navigation",
  head_up_display: "Head-up display",
  wireless_charging: "Wireless charging",
  wifi_hotspot: "WiFi hotspot",
  gesture_control: "Gesture control",
  premium_audio: "Premium sound system",
  reversing_camera: "Reversing camera",
  parking_assistant: "Parking assistant (self-parking)",
  parking_sensors_front_rear: "Front and rear parking sensors",
  lane_and_collision_warning: "Lane and collision warning",
  adaptive_cruise: "Adaptive cruise control",
  cruise_control: "Cruise control",
  auto_high_beam: "Automatic high beam",
  adaptive_headlights: "Adaptive / Matrix / Laser headlights",
  adaptive_suspension: "Adaptive suspension",
  sport_brakes: "Sport brakes",
  carbon_ceramic_brakes: "Carbon ceramic brakes",
  limited_slip_differential: "Limited-slip differential",
  shadow_line: "Gloss black exterior trim (Shadow Line)",
  carbon_exterior: "Carbon exterior pack",
};

export function featureLabel(feature: string): string {
  return FEATURE_LABELS[feature] ?? feature.replace(/_/g, " ");
}

export class CatalogIndex {
  private byKey = new Map<string, CatalogOption>();
  private byMake = new Map<string, CatalogOption[]>();

  constructor(entries: CatalogOption[]) {
    for (const e of entries) {
      this.byKey.set(key(e.make, e.code), e);
      const list = this.byMake.get(norm(e.make)) ?? [];
      list.push(e);
      this.byMake.set(norm(e.make), list);
    }
  }

  get(make: string, code: string): CatalogOption | undefined {
    return this.byKey.get(key(make, code));
  }

  forMake(make: string): CatalogOption[] {
    return this.byMake.get(norm(make)) ?? [];
  }

  /** Options for a make that apply to a generation (entries with empty appliesTo apply to all). */
  forGeneration(make: string, generation: string | null): CatalogOption[] {
    return this.forMake(make).filter(
      (o) => o.appliesTo.length === 0 || (generation !== null && o.appliesTo.includes(generation)),
    );
  }

  /** Human name for a code, falling back to the code itself. */
  name(make: string, code: string): string {
    return this.get(make, code)?.name ?? code;
  }

  /**
   * Turn one item from a spec ("494" or "feature:heated_front_seats") into a requirement for a
   * car of the given make. A feature resolves to every non-pack code of that make with the
   * feature. A code is taken as-is (if the make has no such code, nothing can satisfy it).
   */
  resolve(ref: string, make: string): Requirement {
    if (ref.startsWith("feature:")) {
      const feature = ref.slice("feature:".length);
      const codes = this.forMake(make)
        .filter((o) => o.feature === feature && !o.isPack)
        .map((o) => o.code);
      return { ref, label: featureLabel(feature), codes };
    }
    const entry = this.get(make, ref);
    return { ref, label: entry ? entry.name : ref, codes: entry ? [entry.code] : [] };
  }

  /** "Any one of these" choice, e.g. acceptable paints. */
  resolveChoice(group: string, refs: string[], make: string): Requirement {
    const codes = refs.filter((c) => this.get(make, c)).map((c) => this.get(make, c)!.code);
    const names = refs.map((c) => this.name(make, c));
    const groupLabel = group.charAt(0).toUpperCase() + group.slice(1);
    return { ref: group, label: `${groupLabel}: ${names.join(" or ")}`, codes };
  }

  /**
   * "All the options": every individual option for this make/generation except packs (their
   * contents are listed individually) and mutually exclusive choices (paint, wheels…).
   */
  allOptionCodes(make: string, generation: string | null): string[] {
    return this.forGeneration(make, generation)
      .filter((o) => !o.isPack && !o.exclusiveGroup)
      .map((o) => o.code);
  }
}

function norm(s: string) {
  return s.trim().toLowerCase();
}
function key(make: string, code: string) {
  return `${norm(make)}|${code.trim().toUpperCase()}`;
}
