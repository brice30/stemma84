/**
 * Preferences of a family tree, modelled on the preferences of Heredis.
 *
 * They are stored with the tree (table `preferences` on the server), so the
 * PC, the laptop and the iPad behave the same way. Every value has a default,
 * listed in DEFAULT_PREFERENCES; a stored preference only overrides what it
 * contains, so new preferences added in later versions get their default.
 *
 * What Heredis has and Stemma84 does not need:
 * - "Enregistrement automatique toutes les N minutes": every change is saved
 *   at once on the server, and backups are daily (see docs/sauvegarde-et-securite.md).
 * - "Afficher les événements LDS": not offered for now.
 */

/** State of the research on an event, as in Heredis. */
export const RESEARCH_STATES = ["none", "to_do", "in_progress", "done"] as const;
export type ResearchState = (typeof RESEARCH_STATES)[number];

/**
 * What the citation proves. Negative: the source shows the fact did not
 * happen there (no record in the register). Unknown: "?" in Heredis.
 */
export const EVIDENCE_KINDS = ["direct", "indirect", "negative", "unknown"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export type TextCase = "upper" | "capitalised" | "as_typed";

export interface Preferences {
  general: {
    /** Name search in lists: names starting with the text, or containing it. */
    nameSearch: "starts_with" | "contains";
    /** Suggestions from the dictionaries and catalogues while typing. */
    autoComplete: boolean;
    /** Person shown when the tree is opened. */
    openOn: "root_person" | "last_person";
    /** Id of the root person (de cujus), Sosa number 1. */
    rootPersonId: string | null;
  };
  countries: {
    units: "metric" | "us";
    /**
     * Countries whose places are offered while typing (catalogue codes of the
     * INSEE country list, "99100" = France). Places of other countries can
     * still be typed by hand.
     */
    placeCountries: string[];
  };
  entry: {
    /** Order of day and month when a date is typed with numbers only. */
    dateOrder: "day_month_year" | "month_day_year";
    /** Event created by default for a birth, a death and a union. */
    defaultBirthEvent: "BIRT" | "BAPM";
    defaultDeathEvent: "DEAT" | "BURI";
    defaultUnionEvent: "MARR" | "MARB" | "MARC" | "EVEN";
    notesFont: { family: string; sizePt: number };
    /** Defaults of a new citation. */
    citation: { evidence: EvidenceKind };
    /** Defaults of a new person and a new event. */
    defaultSignature: "yes" | "no" | "unknown";
    defaultResearchState: ResearchState;
  };
  display: {
    surnameCase: TextCase;
    nameOrder: "surname_given" | "given_surname";
    places: {
      commune: TextCase;
      /** Postal or INSEE code shown after the commune. */
      code: TextCase;
      department: TextCase;
      region: TextCase;
      country: TextCase;
    };
    numbering: "sosa" | "aboville" | "none";
  };
  /**
   * When an event counts as complete: full bar of the person list gauge and
   * green icon. With none of the criteria ticked, an event is complete as
   * soon as it is entered.
   */
  completeness: {
    /** The date is neither missing, nor approximate ("vers", "avant"...), nor partial (year only). */
    exactDate: boolean;
    placeGiven: boolean;
    sourceAttached: boolean;
    /** Only a source whose citation is direct evidence counts. */
    directEvidenceOnly: boolean;
    /** The research state is neither "to do" nor "in progress". */
    researchFinished: boolean;
  };
  /** Thresholds of the consistency checks (see consistency.ts). */
  consistency: ConsistencyThresholds;
  /** Règles de confidentialité : qui est tenu pour vivant, et ce qu'un nouvel accès montre au départ. */
  privacy: PrivacyRules;
  /** Words kept as listed by the automatic capitalisation (see entry-format.ts). */
  exceptions: {
    givenNames: { enabled: boolean; words: string[] };
    surnames: { enabled: boolean; words: string[] };
    places: { enabled: boolean; words: string[] };
  };
}

export interface PrivacyRules {
  /** Années après la naissance à partir desquelles une personne est tenue pour décédée. */
  livingYears: number;
  /** Années après un mariage ou la naissance d'un enfant à partir desquelles les parents sont tenus pour décédés. */
  parentYears: number;
  /** Une personne sans aucune date (ni la sienne, ni celle d'une union ou d'un enfant) est tenue pour vivante. */
  undatedIsLiving: boolean;
  /** Cases cochées d'avance quand on crée un compte lecteur ou un lien. */
  shows: { living: boolean; privatePeople: boolean; privateActs: boolean };
}

/** Valeurs permises : en dessous, on montrerait trop facilement des personnes encore en vie. */
export const PRIVACY_YEARS = { livingYears: { min: 75, max: 130 }, parentYears: { min: 50, max: 130 } } as const;

export interface ConsistencyThresholds {
  /** Age of a parent at the birth of a child. */
  minParentAge: { male: number; female: number };
  maxParentAge: { male: number; female: number };
  maxAgeAtDeath: { male: number; female: number };
  /** Days needed between two births of the same mother (twins: almost none). */
  minDaysBetweenBirths: { single: number; twins: number };
  minMarriageAge: { male: number; female: number };
  maxMarriageAge: { male: number; female: number };
  /** Largest age difference between spouses, in years. */
  maxSpouseAgeGap: number;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII"];
const ORDINALS = ["1er", "1ère", ...Array.from({ length: 19 }, (_, i) => `${i + 2}ème`)];

export const DEFAULT_PREFERENCES: Preferences = {
  general: { nameSearch: "starts_with", autoComplete: true, openOn: "last_person", rootPersonId: null },
  countries: {
    units: "metric",
    // France, Belgium, Spain, Italy, Monaco, Switzerland: the usual neighbours of French family trees.
    placeCountries: ["99100", "99131", "99134", "99127", "99138", "99140"],
  },
  entry: {
    dateOrder: "day_month_year",
    defaultBirthEvent: "BIRT",
    defaultDeathEvent: "DEAT",
    defaultUnionEvent: "MARR",
    notesFont: { family: "system-ui", sizePt: 11 },
    citation: { evidence: "direct" },
    defaultSignature: "unknown",
    defaultResearchState: "in_progress",
  },
  display: {
    surnameCase: "upper",
    nameOrder: "surname_given",
    places: { commune: "capitalised", code: "upper", department: "capitalised", region: "capitalised", country: "upper" },
    numbering: "sosa",
  },
  completeness: {
    exactDate: true,
    placeGiven: true,
    sourceAttached: true,
    directEvidenceOnly: false,
    researchFinished: true,
  },
  consistency: {
    minParentAge: { male: 15, female: 13 },
    maxParentAge: { male: 70, female: 50 },
    maxAgeAtDeath: { male: 100, female: 100 },
    minDaysBetweenBirths: { single: 240, twins: 1 },
    minMarriageAge: { male: 15, female: 12 },
    maxMarriageAge: { male: 70, female: 60 },
    maxSpouseAgeGap: 30,
  },
  privacy: {
    livingYears: 100,
    parentYears: 80,
    undatedIsLiving: true,
    shows: { living: false, privatePeople: false, privateActs: false },
  },
  exceptions: {
    givenNames: {
      enabled: true,
      words: ["1er", "au", "aux", "de", "des", "dit", "dite", "du", "et", "l", "la", "le", "ou", ...ROMAN],
    },
    surnames: { enabled: true, words: ["d'", "de", "of", "van", "von", "y"] },
    places: {
      enabled: true,
      words: [...ORDINALS, "à", "ab", "am", "an", "au", "aux", "d'", "de", "del", "der", "des", "di", "du", "en", "et", "l'", "la", "le", "les", "lès", "lez", "sous", "sur"],
    },
  },
};

/** Plain object, not an array or null. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Stored preferences completed with the defaults. Unknown keys are dropped and
 * a value of the wrong type falls back to the default, so a damaged or older
 * record never breaks the application.
 */
export function withDefaults(stored: unknown, defaults: Preferences = DEFAULT_PREFERENCES): Preferences {
  const merge = (base: unknown, value: unknown): unknown => {
    if (isObject(base)) {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(base)) out[key] = merge(base[key], isObject(value) ? value[key] : undefined);
      return out;
    }
    if (Array.isArray(base)) return Array.isArray(value) && value.every((v) => typeof v === "string") ? value : base;
    if (base === null) return typeof value === "string" || value === null ? value : base;
    return typeof value === typeof base ? value : base;
  };
  const out = merge(defaults, stored) as Preferences;
  for (const key of ["livingYears", "parentYears"] as const) {
    const { min, max } = PRIVACY_YEARS[key];
    out.privacy[key] = Math.min(max, Math.max(min, Math.round(out.privacy[key])));
  }
  return out;
}
