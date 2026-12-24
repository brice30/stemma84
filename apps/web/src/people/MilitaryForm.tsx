/**
 * Registre matricule : saisie et affichage, sur la fiche d'une personne.
 *
 * Ce qu'on lit sur une fiche matricule est rangé dans deux notes à part (voir
 * packages/core/src/military.ts) :
 *   - « Service militaire » : classe, numéro, bureau, instruction, conseil de
 *     révision, services, campagnes, blessures, décorations, localités ;
 *   - « Description physique » : le signalement.
 * Le formulaire les remplit rubrique par rubrique ; une note déjà là est relue,
 * et ce qu'elle contient hors des rubriques est gardé tel quel. Si la personne
 * n'a pas encore d'événement « Service militaire », il peut le créer (date
 * d'incorporation, lieu, corps) ; sinon, l'événement se modifie dans la liste.
 */
import { useState, type FormEvent } from "react";
import {
  MILITARY_NOTE,
  PHYSICAL_FIELDS,
  PHYSICAL_NOTE,
  SERVICE_FIELDS,
  formatRubricNote,
  isNoteTitle,
  parseRubricNote,
  parseDateInput,
  type MilitaryField,
} from "@stemma84/core";
import { api } from "../api.ts";
import { getLocale, hasText, t } from "../i18n.ts";
import { noteSource } from "../notes/format.ts";
import { Buttons, DateField, EditForm, Field, PlaceField, forgetPlaces, placeBody, usePlaces, useSave } from "./editing.tsx";

export interface NoteLike {
  id: string;
  title: string | null;
  text: string;
}

/** Les deux notes du registre matricule parmi celles de la fiche, et les autres. */
export function militaryNotes(notes: NoteLike[]): { service: NoteLike | null; physical: NoteLike | null; others: NoteLike[] } {
  const service = notes.find((n) => isNoteTitle(n.title, MILITARY_NOTE)) ?? null;
  const physical = notes.find((n) => isNoteTitle(n.title, PHYSICAL_NOTE)) ?? null;
  return { service, physical, others: notes.filter((n) => n !== service && n !== physical) };
}

/** Nom d'une rubrique à l'écran. */
export const fieldLabel = (f: MilitaryField) => {
  const key = `military.field.${f.key}`;
  return hasText(key) ? t(key) : f[getLocale() === "en" ? "en" : "fr"];
};

export function MilitaryForm({
  personId,
  notes,
  hasServiceEvent,
  onSaved,
  onCancel,
}: {
  personId: string;
  notes: NoteLike[];
  /** La personne a déjà un événement « Service militaire » : on ne propose pas d'en créer un. */
  hasServiceEvent: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { service, physical } = militaryNotes(notes);
  const [initial] = useState(() => ({
    service: parseRubricNote(noteSource(service?.text), SERVICE_FIELDS),
    physical: parseRubricNote(noteSource(physical?.text), PHYSICAL_FIELDS),
  }));
  const [serviceValues, setServiceValues] = useState<Record<string, string>>(initial.service.values);
  const [physicalValues, setPhysicalValues] = useState<Record<string, string>>(initial.physical.values);
  const [date, setDate] = useState("");
  const [place, setPlace] = useState("");
  const [corps, setCorps] = useState("");
  const places = usePlaces();
  const { busy, error, run } = useSave(onSaved);
  const lang = getLocale() === "en" ? "en" : "fr";

  const same = (a: Record<string, string>, b: Record<string, string>) =>
    JSON.stringify(Object.entries(a).filter(([, v]) => v.trim()).sort()) === JSON.stringify(Object.entries(b).filter(([, v]) => v.trim()).sort());
  const dirty = !same(serviceValues, initial.service.values) || !same(physicalValues, initial.physical.values) || Boolean(date.trim() || place.trim() || corps.trim());
  const dateOk = parseDateInput(date) !== null;

  /** Écrit une note : modifiée si elle existe, créée si quelque chose a été saisi. */
  const saveNote = async (note: NoteLike | null, title: string, text: string) => {
    if (note) {
      if (text !== noteSource(note.text).trim()) {
        if (text) await api("PATCH", `/api/notes/${note.id}`, { text });
        else await api("DELETE", `/api/notes/${note.id}`);
      }
    } else if (text) await api("POST", "/api/notes", { personId, title, text });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!dateOk) return;
    void run(async () => {
      await saveNote(service, MILITARY_NOTE[lang], formatRubricNote({ values: serviceValues, other: initial.service.other }, SERVICE_FIELDS, lang));
      await saveNote(physical, PHYSICAL_NOTE[lang], formatRubricNote({ values: physicalValues, other: initial.physical.other }, PHYSICAL_FIELDS, lang));
      if (!hasServiceEvent && (date.trim() || place.trim() || corps.trim())) {
        await api("POST", "/api/events", { personId, type: "MILI", date, details: corps.trim() || undefined, ...placeBody(places, place) });
        forgetPlaces();
      }
    });
  };

  const fields = (list: readonly MilitaryField[], values: Record<string, string>, set: (v: Record<string, string>) => void) =>
    list.map((f) => (
      <Field key={f.key} label={fieldLabel(f)} wide={f.long}>
        {f.long ? (
          <textarea rows={f.key === "services" ? 5 : 2} value={values[f.key] ?? ""} onChange={(e) => set({ ...values, [f.key]: e.target.value })} />
        ) : (
          <input value={values[f.key] ?? ""} onChange={(e) => set({ ...values, [f.key]: e.target.value })} />
        )}
      </Field>
    ));

  return (
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={dirty} className="military-form">
      <h3>{t("military.formTitle")}</h3>
      <p className="hint">{t("military.formHint")}</p>
      {!hasServiceEvent && (
        <fieldset className="military-group">
          <legend>{t("military.event")}</legend>
          <div className="form-grid">
            <DateField label={t("military.eventDate")} value={date} onChange={setDate} />
            <PlaceField label={t("military.eventPlace")} value={place} onChange={setPlace} />
            <Field label={t("military.corps")}>
              <input value={corps} onChange={(e) => setCorps(e.target.value)} />
            </Field>
          </div>
        </fieldset>
      )}
      <fieldset className="military-group">
        <legend>{t("military.serviceNote")}</legend>
        <div className="form-grid">{fields(SERVICE_FIELDS, serviceValues, setServiceValues)}</div>
      </fieldset>
      <fieldset className="military-group">
        <legend>{t("military.physicalNote")}</legend>
        <div className="form-grid">{fields(PHYSICAL_FIELDS, physicalValues, setPhysicalValues)}</div>
      </fieldset>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} keys="ctrlEnter" />
    </EditForm>
  );
}
