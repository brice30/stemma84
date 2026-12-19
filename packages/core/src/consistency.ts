/**
 * Consistency checks ("contrôle de cohérence"), as in Heredis, and the state
 * of an event for the person list gauge.
 *
 * The checks work on date ranges (see dates.ts): a warning is raised only when
 * the facts are impossible or unlikely whatever the exact dates are inside
 * their uncertainty. "Vers 1790" never triggers a warning that a precise date
 * inside the range would not trigger.
 *
 * Thresholds come from the tree's preferences (Preferences.consistency).
 */
import { isExactDate, parseGedcomDate, type ParsedDate } from "./dates.ts";
import type { ConsistencyThresholds, EvidenceKind, Preferences, ResearchState } from "./preferences.ts";

const DAYS_PER_YEAR = 365.25;

// ---------------------------------------------------------------------------
// Event state for the gauge
// ---------------------------------------------------------------------------

export interface EventFacts {
  /** GEDCOM date text, or null. */
  date: string | null;
  placeId: string | null;
  /** Evidence kind of each citation attached to the event. */
  citations: EvidenceKind[];
  researchState: ResearchState;
}

/**
 * State of one event of the gauge: "missing" (no event: almost empty bar),
 * "entered" (half bar), "complete" (full bar). What "complete" requires is set
 * in the preferences, like the "icônes des événements" options of Heredis.
 */
/** Ce qui manque à un événement saisi pour être complet, selon les critères des préférences. */
export type EventGap = "exactDate" | "place" | "source" | "directSource" | "research";

export function eventGaps(event: EventFacts, criteria: Preferences["completeness"]): EventGap[] {
  const gaps: EventGap[] = [];
  if (criteria.exactDate && !isExactDate(parseGedcomDate(event.date))) gaps.push("exactDate");
  if (criteria.placeGiven && !event.placeId) gaps.push("place");
  if (criteria.sourceAttached) {
    const counted = criteria.directEvidenceOnly ? event.citations.filter((c) => c === "direct") : event.citations.filter((c) => c !== "negative");
    if (counted.length === 0) gaps.push(criteria.directEvidenceOnly && event.citations.some((c) => c !== "negative") ? "directSource" : "source");
  }
  if (criteria.researchFinished && (event.researchState === "to_do" || event.researchState === "in_progress")) gaps.push("research");
  return gaps;
}

export function eventState(event: EventFacts | null, criteria: Preferences["completeness"]): "missing" | "entered" | "complete" {
  if (!event) return "missing";
  return eventGaps(event, criteria).length > 0 ? "entered" : "complete";
}

// ---------------------------------------------------------------------------
// Consistency checks
// ---------------------------------------------------------------------------

export interface CheckedPerson {
  id: string;
  sex: "M" | "F" | "U";
  /** Birth, or baptism when the birth is unknown. */
  birth: string | null;
  /** Death, or burial when the death is unknown. */
  death: string | null;
}

export interface CheckedFamily {
  father: CheckedPerson | null;
  mother: CheckedPerson | null;
  /** Date of the union (marriage), GEDCOM text. */
  union: string | null;
  children: CheckedPerson[];
}

export type WarningCode =
  | "death_before_birth"
  | "too_old_at_death"
  | "parent_too_young"
  | "parent_too_old"
  | "born_after_mother_death"
  | "born_long_after_father_death"
  | "births_too_close"
  | "married_too_young"
  | "married_too_old"
  | "married_before_birth"
  | "married_after_death"
  | "spouse_age_gap";

export interface ConsistencyWarning {
  code: WarningCode;
  /** People concerned, the first one being the one to correct most likely. */
  personIds: string[];
  /** Figures for the message: ages in years, days... */
  values: Record<string, number>;
}

interface Range {
  min: number | null;
  max: number | null;
}

function dateRange(text: string | null): Range | null {
  const d: ParsedDate | null = parseGedcomDate(text);
  if (!d || (d.earliest === null && d.latest === null)) return null;
  return { min: d.earliest, max: d.latest };
}

/** Smallest and largest possible number of days from a to b. */
function gap(a: Range, b: Range): Range {
  return {
    min: b.min !== null && a.max !== null ? b.min - a.max : null,
    max: b.max !== null && a.min !== null ? b.max - a.min : null,
  };
}

const years = (days: number) => Math.floor(days / DAYS_PER_YEAR);
const bySex = (t: { male: number; female: number }, sex: CheckedPerson["sex"]) =>
  sex === "M" ? t.male : sex === "F" ? t.female : Math.max(t.male, t.female);
const bySexMin = (t: { male: number; female: number }, sex: CheckedPerson["sex"]) =>
  sex === "M" ? t.male : sex === "F" ? t.female : Math.min(t.male, t.female);

/** Checks of one person alone. */
export function checkPerson(p: CheckedPerson, t: ConsistencyThresholds): ConsistencyWarning[] {
  const warnings: ConsistencyWarning[] = [];
  const birth = dateRange(p.birth);
  const death = dateRange(p.death);
  if (birth && death) {
    const life = gap(birth, death);
    if (life.max !== null && life.max < 0) warnings.push({ code: "death_before_birth", personIds: [p.id], values: {} });
    const limit = bySex(t.maxAgeAtDeath, p.sex);
    if (life.min !== null && years(life.min) > limit) {
      warnings.push({ code: "too_old_at_death", personIds: [p.id], values: { age: years(life.min), limit } });
    }
  }
  return warnings;
}

/** Checks of a couple and its children. */
export function checkFamily(f: CheckedFamily, t: ConsistencyThresholds): ConsistencyWarning[] {
  const warnings: ConsistencyWarning[] = [];
  const parents = [f.father, f.mother].filter((p): p is CheckedPerson => p !== null);

  // Parents' age at each birth, and births after a parent's death.
  for (const child of f.children) {
    const born = dateRange(child.birth);
    if (!born) continue;
    for (const parent of parents) {
      const parentBirth = dateRange(parent.birth);
      if (parentBirth) {
        const age = gap(parentBirth, born);
        const min = bySexMin(t.minParentAge, parent.sex);
        const max = bySex(t.maxParentAge, parent.sex);
        if (age.max !== null && years(age.max) < min) {
          warnings.push({ code: "parent_too_young", personIds: [parent.id, child.id], values: { age: years(age.max), limit: min } });
        }
        if (age.min !== null && years(age.min) > max) {
          warnings.push({ code: "parent_too_old", personIds: [parent.id, child.id], values: { age: years(age.min), limit: max } });
        }
      }
      const parentDeath = dateRange(parent.death);
      if (parentDeath) {
        const after = gap(parentDeath, born);
        if (parent === f.mother && after.min !== null && after.min > 0) {
          warnings.push({ code: "born_after_mother_death", personIds: [child.id, parent.id], values: { days: after.min } });
        }
        // A child can be born up to about ten months after the father's death.
        if (parent === f.father && after.min !== null && after.min > 300) {
          warnings.push({ code: "born_long_after_father_death", personIds: [child.id, parent.id], values: { days: after.min } });
        }
      }
    }
  }

  // Births too close to each other (exact dates only: uncertain ones would cry wolf).
  const exactBirths = f.children
    .map((c) => ({ child: c, date: parseGedcomDate(c.birth) }))
    .filter((x) => isExactDate(x.date))
    .sort((a, b) => a.date!.earliest! - b.date!.earliest!);
  for (let i = 1; i < exactBirths.length; i++) {
    const days = exactBirths[i]!.date!.earliest! - exactBirths[i - 1]!.date!.earliest!;
    if (days > t.minDaysBetweenBirths.twins && days < t.minDaysBetweenBirths.single) {
      warnings.push({ code: "births_too_close", personIds: [exactBirths[i]!.child.id, exactBirths[i - 1]!.child.id], values: { days } });
    }
  }

  // Age at the union, union before birth or after death.
  const union = dateRange(f.union);
  if (union) {
    for (const spouse of parents) {
      const birth = dateRange(spouse.birth);
      if (birth) {
        const age = gap(birth, union);
        if (age.max !== null && age.max < 0) warnings.push({ code: "married_before_birth", personIds: [spouse.id], values: {} });
        else {
          const min = bySexMin(t.minMarriageAge, spouse.sex);
          const max = bySex(t.maxMarriageAge, spouse.sex);
          if (age.max !== null && years(age.max) < min) {
            warnings.push({ code: "married_too_young", personIds: [spouse.id], values: { age: years(age.max), limit: min } });
          }
          if (age.min !== null && years(age.min) > max) {
            warnings.push({ code: "married_too_old", personIds: [spouse.id], values: { age: years(age.min), limit: max } });
          }
        }
      }
      const death = dateRange(spouse.death);
      if (death) {
        const after = gap(death, union);
        if (after.min !== null && after.min > 0) warnings.push({ code: "married_after_death", personIds: [spouse.id], values: {} });
      }
    }
  }

  // Age difference between the spouses.
  if (f.father && f.mother) {
    const a = dateRange(f.father.birth);
    const b = dateRange(f.mother.birth);
    if (a && b) {
      const d = gap(a, b);
      const smallest = d.min !== null && d.max !== null ? (d.min > 0 ? d.min : d.max < 0 ? -d.max : 0) : 0;
      if (years(smallest) > t.maxSpouseAgeGap) {
        warnings.push({ code: "spouse_age_gap", personIds: [f.father.id, f.mother.id], values: { years: years(smallest), limit: t.maxSpouseAgeGap } });
      }
    }
  }
  return warnings;
}
