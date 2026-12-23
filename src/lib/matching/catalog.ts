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
  passenger_display: "Passenger display",
  rear_axle_steering: "Rear-axle steering",
  night_vision: "Night vision",
};

/** What each cross-brand feature means, shown on hover in the search form. */
export const FEATURE_DESCRIPTIONS: Record<string, string> = {
  heated_front_seats: "Heating in both front seats.",
  heated_steering_wheel: "A heated steering wheel rim for cold mornings.",
  ventilated_front_seats: "Fans in the front seats that cool you on hot days.",
  electric_memory_seats: "Electrically adjusted seats that remember your position.",
  sports_seats: "Front seats with more side support, for holding you in place in corners.",
  bucket_seats:
    "Lightweight carbon-fibre racing seats. Very supportive, but firmer and harder to get in and out of.",
  keyless_entry: "Unlock, start and lock the car with the key in your pocket.",
  sunroof: "A glass roof panel, opening or fixed depending on the car.",
  auto_dimming_mirrors: "Mirrors that darken automatically when lights behind would dazzle you.",
  ambient_lighting: "Adjustable coloured lighting around the cabin at night.",
  alarm: "A factory-fitted alarm.",
  digital_cockpit_navigation:
    "Digital instruments in place of dials, with built-in navigation on a large screen.",
  head_up_display: "Projects speed and directions onto the windscreen in your line of sight.",
  wireless_charging: "A pad that charges compatible phones without a cable.",
  wifi_hotspot: "Lets passengers connect their devices to the internet through the car.",
  gesture_control: "Control some functions with hand movements in front of the screen.",
  premium_audio:
    "An upgraded branded sound system (e.g. Harman Kardon, Bang & Olufsen, Burmester) with more speakers and power.",
  reversing_camera: "A camera showing what's behind the car when reversing.",
  parking_assistant: "The car can steer itself into a parking space.",
  parking_sensors_front_rear: "Parking sensors at both the front and the rear.",
  lane_and_collision_warning:
    "Warns you if you drift out of your lane or might hit something ahead.",
  adaptive_cruise: "Cruise control that keeps a set distance from the car in front.",
  cruise_control: "Holds a set speed on the motorway.",
  auto_high_beam: "Switches between high and low beam for you.",
  adaptive_headlights:
    "Advanced headlights that shape the beam to the road and avoid dazzling other drivers.",
  adaptive_suspension: "Electronically adjustable dampers: choose a softer or a sportier ride.",
  sport_brakes: "Bigger, stronger brakes, usually with coloured callipers.",
  carbon_ceramic_brakes: "Very strong, fade-resistant lightweight brakes. Expensive to replace.",
  limited_slip_differential: "Helps put power down evenly out of corners.",
  shadow_line: "Gloss black window surrounds and trim instead of chrome.",
  carbon_exterior: "Carbon-fibre exterior parts such as mirror caps, splitter and spoiler.",
  passenger_display: "A separate screen in front of the front passenger.",
  rear_axle_steering:
    "The rear wheels steer slightly: tighter turning in car parks and more stability at speed.",
  night_vision: "A thermal camera that spots people and animals in the dark.",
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
   * contents are listed individually) and the choices you pick one of (paint, wheels…).
   * Alternatives count once, as "the best of them", so a fully loaded car can score 100%.
   */
  allOptionRequirements(make: string, generation: string | null): Requirement[] {
    const out: Requirement[] = [];
    const groups = new Map<string, CatalogOption[]>();
    for (const o of this.forGeneration(make, generation)) {
      if (o.isPack || o.exclusiveGroup) continue;
      if (!o.alternativeGroup) {
        out.push({ ref: o.code, label: o.name, codes: [o.code] });
        continue;
      }
      const members = groups.get(o.alternativeGroup) ?? [];
      members.push(o);
      groups.set(o.alternativeGroup, members);
    }
    for (const [group, members] of groups) {
      const top = Math.max(...members.map((m) => m.alternativeRank ?? 0));
      const best = members.filter((m) => (m.alternativeRank ?? 0) === top);
      out.push({
        ref: `best:${group}`,
        label: best.map((b) => b.name).join(" or "),
        codes: best.map((b) => b.code),
      });
    }
    return out;
  }
}

function norm(s: string) {
  return s.trim().toLowerCase();
}
function key(make: string, code: string) {
  return `${norm(make)}|${code.trim().toUpperCase()}`;
}
