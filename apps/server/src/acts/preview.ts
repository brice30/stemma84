/**
 * Essai à blanc d'une saisie d'acte : la liste exacte de ce qui serait créé ou
 * modifié, sans toucher à l'arbre.
 *
 * La saisie est jouée sur une copie de la base en mémoire, avec ce qui suit de
 * soi-même un enregistrement (titres, recherches closes) ; le journal de la copie
 * donne la liste. Son empreinte revient avec l'enregistrement : si l'arbre a changé
 * entre-temps au point de donner une autre liste, celle-ci est montrée à nouveau.
 */
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Preferences } from "@stemma84/core";
import { memoryCopy } from "../privacy/reader-view.ts";
import { settle } from "../routes/edit.ts";
import { describeChanges, type RowChange } from "../routes/proposal-preview.ts";
import { lastChangeSeq } from "../sources/titles.ts";
import { applyHousehold, type HouseholdBirth, type HouseholdEntry, type HouseholdWarning, type KinLink } from "./household.ts";
import { compareHouseholds, householdOf, readHouseholds, type Comparison } from "../census/households.ts";
import { applyAct, type BirthEstimate, type Choice, type Warning } from "./apply.ts";
import { PRINCIPALS, type ActEntry } from "./entry.ts";
import { LIKELY, suggestPeople, type Candidate } from "./matching.ts";

export interface ActPreview {
  changes: RowChange[];
  choices: Choice[];
  births: BirthEstimate[];
  warnings: Warning[];
  /** Fiches à créer alors que l'arbre a quelqu'un de très ressemblant. */
  lookalikes: { key: string; name: string; candidates: Candidate[] }[];
  /** Choix encore à faire : l'enregistrement les attend. */
  undecided: number;
  fingerprint: string;
}

/** Les identifiants des fiches à créer changent à chaque essai : remplacés par leur rang. */
function fingerprintOf(preview: { changes: RowChange[] }, ...shown: unknown[]): string {
  let json = JSON.stringify([preview.changes, ...shown]);
  preview.changes.forEach((c, i) => {
    if (c.kind === "create") json = json.replaceAll(c.id, `#${i}`);
  });
  return createHash("sha256").update(json).digest("hex");
}

export function previewAct(db: DatabaseSync, entry: ActEntry, prefs: Preferences): ActPreview {
  const copy = memoryCopy(db);
  try {
    const since = lastChangeSeq(copy);
    const applied = applyAct(copy, entry, prefs);
    settle(copy, since);
    const changes = describeChanges(db, copy, since);
    // Une fiche déjà désignée par un choix « même personne ? » n'est pas à signaler deux fois.
    const asked = new Set(applied.choices.filter((c) => c.topic === "same_person" || c.topic === "parent").map((c) => c.person?.key));
    const fresh = entry.people.filter((p) => PRINCIPALS[entry.type].includes(p.role) && !p.personId && !asked.has(p.key));
    const found = suggestPeople(db, entry.type, entry.date, entry.people, fresh);
    const lookalikes = fresh
      .map((p) => ({ key: p.key, name: [p.given, p.surname].filter(Boolean).join(" "), candidates: found[p.key]!.filter((c) => c.score >= LIKELY) }))
      .filter((l) => l.candidates.length > 0);
    const preview = { changes, choices: applied.choices, births: applied.births, warnings: applied.warnings, lookalikes, undecided: applied.choices.filter((c) => c.chosen === null).length };
    return { ...preview, fingerprint: fingerprintOf(preview, preview.choices, preview.births, preview.warnings) };
  } finally {
    copy.close();
  }
}

export interface HouseholdPreview {
  changes: RowChange[];
  births: HouseholdBirth[];
  warnings: HouseholdWarning[];
  links: KinLink[];
  lookalikes: ActPreview["lookalikes"];
  /** Arrivées et départs depuis le recensement précédent choisi. */
  comparison: Comparison | null;
  fingerprint: string;
}

/** Le même essai à blanc pour un recensement saisi par foyer. */
export function previewHousehold(db: DatabaseSync, entry: HouseholdEntry, prefs: Preferences): HouseholdPreview {
  const copy = memoryCopy(db);
  try {
    const since = lastChangeSeq(copy);
    const { householdId, births, warnings, links } = applyHousehold(copy, entry, prefs);
    settle(copy, since);
    const changes = describeChanges(db, copy, since);
    const list = readHouseholds(copy);
    const now = householdOf(list, `h:${householdId}`);
    const before = householdOf(list, entry.previous);
    const comparison = now && before ? compareHouseholds(copy, list, before, now) : null;
    // Les fiches créées dans la copie n'existent pas encore : l'écran n'a que faire de leur identifiant.
    const created = new Set(changes.filter((c) => c.kind === "create").map((c) => c.id));
    for (const m of comparison ? [...comparison.present, ...comparison.arrivals, ...comparison.departures] : []) if (m.personId && created.has(m.personId)) m.personId = null;
    const named = entry.members.map((m) => ({ key: m.key, role: m.kind, personId: m.personId, surname: m.surname, given: m.given, sex: m.sex, age: m.age, birthDate: m.birthYear ? String(m.birthYear) : null }));
    const fresh = named.filter((_, i) => !entry.members[i]!.personId && entry.members[i]!.record);
    const found = suggestPeople(db, "CENS", entry.date, named, fresh);
    const lookalikes = fresh
      .map((p) => ({ key: p.key, name: [p.given, p.surname].filter(Boolean).join(" "), candidates: found[p.key]!.filter((c) => c.score >= LIKELY) }))
      .filter((l) => l.candidates.length > 0);
    const preview = { changes, births, warnings, links, lookalikes, comparison };
    return { ...preview, fingerprint: fingerprintOf(preview, births, warnings, links, comparison) };
  } finally {
    copy.close();
  }
}
