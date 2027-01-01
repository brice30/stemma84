# Data model

*[Version française](../modele-de-donnees.md)*

The types are defined in `packages/core/src/model.ts` and the tables in `apps/server/src/db/migrations/`. This document explains how they are organised, and why.

## Principle: everything starts from the sources

A fact (a birth, a marriage) is only solid if it is proven. The model therefore separates:

- **the event**: what is claimed ("Jean DUPONT was born on 12 March 1825 in Villeneuve-Exemple");
- **the source**: the document (record no. 18 of register 5 E 1234, view 71);
- **the citation**: the link between the two, with its degree of reliability.

A single marriage record can thus prove the marriage, the spouses' ages and their parents' names.

## The tables

| Table | Content |
|---|---|
| `persons`, `person_names` | people and their names (birth, usage, "dit" nickname); labels, portrait, record finished, private record. Occupations are `OCCU` events |
| `dictionary_entries` | table meant for the dictionaries, not used yet: those of Settings → Dictionaries are computed from the records, and surname variants are in `surname_links` |
| `notes` | the notes of a person or a couple, several per record: general or research |
| `families`, `family_children` | couples and their children, with the nature of the link (natural, adopted, legitimised…) |
| `multiple_births` | multiple births confirmed, dismissed or indicated by hand; those the dates show are computed, not saved |
| `events` | births, baptisms, marriages, deaths, censuses, military service… attached to a person or a couple; with the age written in the record (`age`, or `husband_age` and `wife_age` for a couple), in the form of the GEDCOM AGE tag (`35y 3m`, `<1y`, `~40y` for "about") or as written if not understood |
| `event_participants` | witnesses, godparents, informant, officiant of an event, with their signature (GEDCOM ASSO tag) |
| `places` | towns and parishes: postcode, department, region, INSEE code, coordinates, current commune for a vanished one; `keep_case` (keep as typed), `notes` and `notes_private` (migration 021), `merged_into_id` (variant of another place: former name, other spelling). Subdivisions (address, hamlet) are not a table: they are the `place_detail` of the place's events, with `place_detail_latitude` and `place_detail_longitude` |
| `repositories` | repositories: departmental, municipal and national archives, defence archives, press… |
| `sources` | the documents: type, repository, call number, view, record number, permalink, transcription, certainty from 0 to 3, nature (original, copy, abstract…), author, classification, private; page, column and kind of a newspaper article (migration 018); title kept up to date (`title_auto`) and original title (`title_original`) |
| `citations` | what each source proves, with a reliability from 0 to 3 (like the GEDCOM QUAY tag) and the type of evidence (direct, indirect, negative or unknown) |
| `media`, `media_links` | the files, their fingerprint, the annotations drawn on a record's image (JSON, the file staying intact), and the people, events or places they show; for the image of a place: hamlet, kind (free text), title, date, origin, private (migration 040) |
| `conclusions` | conclusions on hard cases: question, evidence for and against (JSON, with their sources), conclusion, degree (migration 027) |
| `census_households` | census households: source, date, address, note, and the same household in the previous census when the user has chosen it (migration 028) |
| `census_lines` | the lines of a household as written: name, age or year of birth, occupation, relation to the head; `person_id` empty for a name without a record, `event_id` = the `CENS` event of the person. The relation is text, never parentage (migration 028) |
| `deeds` | the details of a notarial deed or an estate, on its source: kind, notary, registration, clauses (migration 036) |
| `deed_people` | the people in the deed: name as written, role, relationship as written, share; `person_id` empty for a name without a record |
| `deed_assets` | the assets in the deed: kind, description, place, value as written, who brings or receives it |
| `search_log` | the archive log: town (plain text), record types, years, result; tied to no person (migration 026) |
| `local_facts` | the user's local history events: title, dates, town (plain text), département, source; the main events are in `packages/core/src/history.ts` (migration 033) |
| `surname_links` | surname variants: two surnames, and whether they are the same (`is_same` = 1) or different (0); linked step by step, they form a group (migration 034) |
| `ai_searches` | the log of the AI's searches: person, what was sought, where, result; written by the AI, no foreign key, never synchronised (migration 039) |
| `contributions` | family messages ("I know something"): access they came from, record, text, name, contact, decision; no foreign key, never synchronised (migration 037, with `users.can_contribute`); `created_id`: the note or research task made from it (migration 038) |
| `stories` | saved family stories: title, starting person (`person_id`, no foreign key), settings, text and fingerprints of the records when the story was written (compressed JSON) (migration 035) |
| `research_tasks` | research to do; `repository_id`: the repository to search in (migration 026); `is_private`: hidden from readers (migration 038) |
| `corrections` | anomalies and errors to correct, their status and the note explaining it (migration 041) |
| `change_log` | the log of changes, for synchronisation and the history |
| `revisions` | the change history: one row per save, with its origin and its author (migration 017); see [history.md](history.md) |
| `gedcom_extras` | the GEDCOM tags of other programs, kept for the export |

Other tables serve the server itself and are never synchronised: accounts and sessions, the AI's tokens and connections, activity log, preferences, AI proposals, ignored points of the data check, state of the synchronisation. Preferences travel separately, from the server to the laptop.

## Finished record

In the list of people, a gauge of three bars (birth or baptism, marriage, death) shows how far each record has got: almost nothing if nothing is entered, half height if the event is entered, full if it is complete (see [preferences.md](preferences.md#when-is-an-event-complete)). A full bar therefore needs more than a source.

Some records are finished without the three bars being full: a child who died a few days after birth has no marriage to look for. The user can then tick **Record finished** (`persons.is_complete`); the gauge is replaced by a tick.

## Dates

A genealogical date is not a computer date: it can be approximate ("about 1790"), bounded ("between 1802 and 1805") or republican ("13 Frimaire Year II"). Each date is stored **as written** (GEDCOM format) and accompanied by an approximate **sort key** (`1790-00-00`), used only for sorting and spotting inconsistencies.

## Research to do

The columns: priority, person, event, expected date, town, department, where to look, register, estimated view, reliability of the register, landmark, link, what to compare on the record, origin of the information, status (to do, in progress, found, not found), call number found, notes.

Generation and Sosa number are not stored: they are computed from the person.

When research succeeds, the source created is linked to it (`result_source_id`). Research can target an event (`event_id`, since version 0.25.0): it becomes "found" when that event receives a cited source, and returns to "to do" if the source is removed (`apps/server/src/research/auto.ts`).

## Corrections

A correction describes a problem ("death date differs between two records"), the proposed correction, the reference that supports it, how it was checked (on the record, in the GEDCOM, in the press) and its status: to fix (`todo`), in progress (`in_progress`), fixed (`found`) or dropped (`not_found`).

`note` says what was checked, or why it was dropped. When the AI closes a correction, `checked_on` takes the day's date. When the AI gave the status, `status_by` keeps the name of its token and `status_at` the time; a status change by hand empties them (since version 0.59.0).

## Columns common to all tables

All the tables of the tree, those that are synchronised, have: `id` (UUID), `created_at`, `updated_at`, `version` (logical clock) and `deleted_at` (deletion by marking). Logs and the server's own tables do not have them all. See [architecture.md](architecture.md#synchronisation-offline-work).
