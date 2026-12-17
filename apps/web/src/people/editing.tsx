/**
 * Forms of the person record: identity, events, notes, new person.
 * Dates are typed in French and checked while typing (the result is shown
 * under the field); the server reads them the same way (parseDateInput).
 */
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { IconCheck, IconTrash, IconX } from "@tabler/icons-react";
import { dateForInput, longDate, parseDateInput } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, hasText, t } from "../i18n.ts";

export interface Place {
  id: string;
  short: string;
  full: string;
}

/** Places of the tree, read once and shared by every place field. */
let placesCache: Promise<Place[]> | null = null;
export function usePlaces(): Place[] {
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    placesCache ??= api<Place[]>("GET", "/api/places").catch(() => []);
    void placesCache.then(setPlaces);
  }, []);
  return places;
}
/** After saving an event, a new place may exist: read the list again next time. */
export function forgetPlaces() {
  placesCache = null;
}

/** Saving state shared by the forms: runs the request, shows the error. */
export function useSave(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function Buttons({ busy, onCancel, onDelete, deleteLabel }: { busy: boolean; onCancel: () => void; onDelete?: () => void; deleteLabel?: string }) {
  return (
    <div className="form-buttons">
      <button type="submit" className="primary" disabled={busy}>
        <IconCheck size={16} /> {busy ? t("edit.saving") : t("edit.save")}
      </button>
      <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
        <IconX size={16} /> {t("edit.cancel")}
      </button>
      {onDelete && (
        <button type="button" className="secondary danger push-right" onClick={onDelete} disabled={busy}>
          <IconTrash size={16} /> {deleteLabel ?? t("edit.delete")}
        </button>
      )}
    </div>
  );
}

export function Field({ label, hint, children, wide }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? "wide" : undefined}>
      {label}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

// ---------------------------------------------------------------------------

export interface Identity {
  id: string;
  sex: string;
  given: string;
  surname: string;
  nickname: string | null;
  title: string | null;
  isPrivate: boolean;
  isComplete: boolean;
  labels: Record<string, boolean>;
}

const LABEL_KEYS = ["fatherUnfindable", "motherUnfindable", "noDescendants", "noUnion", "isSecondary", "isMarked"] as const;

export function IdentityForm({ person, onSaved, onCancel, onDeleted }: { person: Identity; onSaved: () => void; onCancel: () => void; onDeleted: () => void }) {
  const [v, setV] = useState({ ...person, nickname: person.nickname ?? "", title: person.title ?? "" });
  const { busy, error, run } = useSave(onSaved);
  const set = (patch: Partial<typeof v>) => setV((old) => ({ ...old, ...patch }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!v.given.trim() && !v.surname.trim()) return;
    void run(() =>
      api("PATCH", `/api/persons/${person.id}`, {
        given: v.given,
        surname: v.surname,
        nickname: v.nickname,
        sex: v.sex,
        title: v.title,
        isPrivate: v.isPrivate,
        isComplete: v.isComplete,
        labels: v.labels,
      }),
    );
  };
  const remove = () => {
    const name = `${person.given} ${person.surname}`.trim();
    if (!confirm(t("edit.confirmDeletePerson", { name }))) return;
    void run(async () => {
      await api("DELETE", `/api/persons/${person.id}`);
      onDeleted();
    });
  };

  return (
    <form className="edit-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label={t("edit.given")}>
          <input value={v.given} onChange={(e) => set({ given: e.target.value })} autoFocus />
        </Field>
        <Field label={t("edit.surname")}>
          <input value={v.surname} onChange={(e) => set({ surname: e.target.value })} />
        </Field>
        <Field label={t("edit.sex")}>
          <SexSelect value={v.sex} onChange={(sex) => set({ sex })} />
        </Field>
        <Field label={t("edit.nickname")}>
          <input value={v.nickname} onChange={(e) => set({ nickname: e.target.value })} />
        </Field>
        <Field label={t("edit.title")} hint={t("edit.titleHint")}>
          <input value={v.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
      </div>
      {!v.given.trim() && !v.surname.trim() && <p className="error">{t("edit.nameRequired")}</p>}
      <fieldset className="checks">
        <legend>{t("edit.labels")}</legend>
        {LABEL_KEYS.map((key) => (
          <label key={key} className="checkbox">
            <input type="checkbox" checked={!!v.labels[key]} onChange={(e) => set({ labels: { ...v.labels, [key]: e.target.checked } })} />
            {t(`record.label.${key}`)}
          </label>
        ))}
        <label className="checkbox">
          <input type="checkbox" checked={v.isComplete} onChange={(e) => set({ isComplete: e.target.checked })} />
          {t("edit.complete")}
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={v.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} />
          {t("edit.private")}
        </label>
      </fieldset>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={remove} deleteLabel={t("edit.deletePerson")} />
    </form>
  );
}

function SexSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {(["M", "F", "U"] as const).map((s) => (
        <option key={s} value={s}>
          {t(`edit.sex.${s}`)}
        </option>
      ))}
    </select>
  );
}

// ---------------------------------------------------------------------------

export interface EditableEvent {
  id: string;
  type: string;
  label: string | null;
  date: string | null;
  time: string | null;
  place: { short: string; full: string } | null;
  placeDetail: string | null;
  details: string | null;
  notes: string | null;
  researchState: string;
  isPrivate: boolean;
}

const PERSON_TYPES = ["BIRT", "BAPM", "OCCU", "RESI", "CENS", "MILI", "EDUC", "CONF", "FCOM", "EMIG", "IMMI", "NATU", "WILL", "PROB", "DEAT", "BURI", "EVEN"];
const FAMILY_TYPES = ["MARR", "MARB", "MARC", "ENGA", "DIV", "EVEN"];
const RESEARCH = ["none", "to_do", "in_progress", "done"] as const;

const typeName = (type: string) => {
  const key = `event.${type}`;
  return hasText(key) ? t(key) : type;
};

/** Event of a person (ownerKey "personId") or of a couple ("familyId"); `event` null for a new one. */
export function EventForm({
  owner,
  event,
  initialType,
  onSaved,
  onCancel,
}: {
  owner: { personId: string } | { familyId: string };
  event: EditableEvent | null;
  /** Type proposé pour un nouvel événement (« OCCU » pour « Ajouter une profession »). */
  initialType?: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const isFamily = "familyId" in owner;
  const types = isFamily ? FAMILY_TYPES : PERSON_TYPES;
  const [v, setV] = useState({
    type: event?.type ?? initialType ?? types[0]!,
    label: event?.label ?? "",
    date: dateForInput(event?.date),
    time: event?.time ?? "",
    place: event?.place?.short ?? "",
    placeDetail: event?.placeDetail ?? "",
    details: event?.details ?? "",
    notes: event?.notes ?? "",
    // Une profession n'est pas une recherche : aucun état par défaut.
    researchState: event?.researchState ?? (initialType === "OCCU" ? "none" : ""),
    isPrivate: event?.isPrivate ?? false,
  });
  const set = (patch: Partial<typeof v>) => setV((old) => ({ ...old, ...patch }));
  // Nouvel événement : l'état de recherche proposé est celui des préférences, pour que le formulaire montre ce qui sera enregistré.
  useEffect(() => {
    if (event) return;
    void api<{ entry: { defaultResearchState: string } }>("GET", "/api/preferences").then((prefs) =>
      setV((old) => (old.researchState ? old : { ...old, researchState: prefs.entry.defaultResearchState })),
    );
  }, [event]);
  const places = usePlaces();
  const listId = useId();
  const { busy, error, run } = useSave(() => {
    forgetPlaces();
    onSaved();
  });

  const gedcom = parseDateInput(v.date);
  const preview = v.date.trim() === "" ? null : gedcom === null ? null : longDate(gedcom);
  const chosen = places.find((p) => p.short === v.place.trim());
  const typeList = types.includes(v.type) ? types : [v.type, ...types];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (gedcom === null) return;
    const body = {
      type: v.type,
      label: v.label,
      date: v.date,
      time: v.time,
      ...(chosen ? { placeId: chosen.id } : { placeName: v.place }),
      placeDetail: v.placeDetail,
      details: v.details,
      notes: v.notes,
      isPrivate: v.isPrivate,
      ...(v.researchState ? { researchState: v.researchState } : {}),
    };
    void run(() => (event ? api("PATCH", `/api/events/${event.id}`, body) : api("POST", "/api/events", { ...owner, ...body })));
  };
  const remove = event
    ? () => {
        if (confirm(t("edit.confirmDeleteEvent"))) void run(() => api("DELETE", `/api/events/${event.id}`));
      }
    : undefined;

  return (
    <form className="edit-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label={t("edit.type")}>
          <select value={v.type} onChange={(e) => set({ type: e.target.value })} autoFocus>
            {typeList.map((type) => (
              <option key={type} value={type}>
                {typeName(type)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t(v.type === "OCCU" ? "edit.occupationName" : "edit.label")} hint={v.type === "EVEN" ? t("edit.labelHint") : undefined}>
          <input value={v.label} onChange={(e) => set({ label: e.target.value })} autoFocus={initialType === "OCCU"} required={v.type === "OCCU"} />
        </Field>
        <Field
          label={t("edit.date")}
          wide
          hint={
            v.date.trim() === "" ? t("edit.dateHint") : preview ? <span className="date-preview">→ {preview}</span> : <span className="error">{t("edit.dateUnreadable")}</span>
          }
        >
          <input value={v.date} onChange={(e) => set({ date: e.target.value })} aria-invalid={gedcom === null} />
        </Field>
        <Field label={t("edit.place")} wide hint={v.place.trim() && !chosen ? t("edit.placeNew") : t("edit.placeHint")}>
          <input value={v.place} onChange={(e) => set({ place: e.target.value })} list={listId} autoComplete="off" />
          <datalist id={listId}>
            {places.map((p) => (
              <option key={p.id} value={p.short}>
                {p.full}
              </option>
            ))}
          </datalist>
        </Field>
        <Field label={t("edit.placeDetail")} hint={t("edit.placeDetailHint")}>
          <input value={v.placeDetail} onChange={(e) => set({ placeDetail: e.target.value })} />
        </Field>
        <Field label={t("edit.time")}>
          <input value={v.time} onChange={(e) => set({ time: e.target.value })} placeholder={t("edit.timeHint")} />
        </Field>
        <Field label={t("edit.researchState")}>
          <select value={v.researchState} onChange={(e) => set({ researchState: e.target.value })}>
            {!event && <option value="">—</option>}
            {RESEARCH.map((r) => (
              <option key={r} value={r}>
                {t(`edit.research.${r}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("edit.details")} wide>
          <textarea rows={2} value={v.details} onChange={(e) => set({ details: e.target.value })} />
        </Field>
        <Field label={t("edit.eventNotes")} wide>
          <textarea rows={2} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={v.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} />
        {t("edit.eventPrivate")}
      </label>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={remove} />
    </form>
  );
}

// ---------------------------------------------------------------------------

export function NoteForm({
  owner,
  note,
  onSaved,
  onCancel,
}: {
  owner: { personId: string } | { familyId: string };
  note: { id: string; title: string | null; text: string } | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [text, setText] = useState(note?.text ?? "");
  const { busy, error, run } = useSave(onSaved);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void run(() => (note ? api("PATCH", `/api/notes/${note.id}`, { title, text }) : api("POST", "/api/notes", { ...owner, title, text })));
  };
  const remove = note
    ? () => {
        if (confirm(t("edit.confirmDeleteNote"))) void run(() => api("DELETE", `/api/notes/${note.id}`));
      }
    : undefined;
  return (
    <form className="edit-form" onSubmit={submit}>
      <Field label={t("edit.noteTitle")}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label={t("edit.noteText")}>
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Field>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={remove} />
    </form>
  );
}

// ---------------------------------------------------------------------------

export function NewPersonForm({ onCreated, onCancel }: { onCreated: (id: string) => void; onCancel: () => void }) {
  const [given, setGiven] = useState("");
  const [surname, setSurname] = useState("");
  const [sex, setSex] = useState("U");
  const { busy, error, run } = useSave(() => undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!given.trim() && !surname.trim()) return;
    void run(async () => {
      const { id } = await api<{ id: string }>("POST", "/api/persons", { given, surname, sex });
      onCreated(id);
    });
  };
  return (
    <form className="edit-form new-person" onSubmit={submit}>
      <h2>{t("edit.newPerson")}</h2>
      <Field label={t("edit.given")}>
        <input value={given} onChange={(e) => setGiven(e.target.value)} autoFocus />
      </Field>
      <Field label={t("edit.surname")}>
        <input value={surname} onChange={(e) => setSurname(e.target.value)} />
      </Field>
      <Field label={t("edit.sex")}>
        <SexSelect value={sex} onChange={setSex} />
      </Field>
      {error && <p className="error">{error}</p>}
      <div className="form-buttons">
        <button type="submit" className="primary" disabled={busy || (!given.trim() && !surname.trim())}>
          <IconCheck size={16} /> {t("edit.create")}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          <IconX size={16} /> {t("edit.cancel")}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Family links
// ---------------------------------------------------------------------------

export type Relation = "father" | "mother" | "sibling" | "partner" | "child";

interface ListedPerson {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birthYear: string | null;
  deathYear: string | null;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** « de Pierre », « d'Anne » : élision devant une voyelle. */
const ofName = (name: string) => (/^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`);

/** Links a father, mother, sibling, partner or child: someone of the tree, or a new person. */
export function RelativeForm({
  baseId,
  baseName,
  baseSurname,
  relation,
  familyId,
  onSaved,
  onCancel,
}: {
  baseId: string;
  baseName: string;
  baseSurname: string;
  relation: Relation;
  /** Couple to complete; none to let the server choose or create it. */
  familyId?: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<"existing" | "new">("new");
  const [people, setPeople] = useState<ListedPerson[]>([]);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<ListedPerson | null>(null);
  const fixedSex = relation === "father" ? "M" : relation === "mother" ? "F" : null;
  const [given, setGiven] = useState("");
  const [surname, setSurname] = useState(relation === "mother" || relation === "partner" ? "" : baseSurname);
  const [sex, setSex] = useState(fixedSex ?? "U");
  const [kind, setKind] = useState("married");
  const [childRelation, setChildRelation] = useState("biological");
  const { busy, error, run } = useSave(onSaved);

  useEffect(() => {
    if (mode === "existing" && people.length === 0) void api<ListedPerson[]>("GET", "/api/persons").then(setPeople);
  }, [mode, people.length]);

  const matches = (() => {
    const q = fold(query.trim());
    if (!q) return [];
    return people
      .filter((p) => p.id !== baseId && (!fixedSex || p.sex === fixedSex || p.sex === "U"))
      .filter((p) => fold(`${p.surname} ${p.given}`).includes(q) || fold(`${p.given} ${p.surname}`).includes(q))
      .slice(0, 8);
  })();
  const label = (p: ListedPerson) => `${p.given} ${p.surname}`.trim() + (p.birthYear || p.deathYear ? ` (${p.birthYear ?? "?"} – ${p.deathYear ?? ""})` : "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "existing" && !chosen) return;
    if (mode === "new" && !given.trim() && !surname.trim()) return;
    void run(async () => {
      await api("POST", `/api/persons/${baseId}/relatives`, {
        relation,
        ...(familyId ? { familyId } : {}),
        ...(mode === "existing" ? { personId: chosen!.id } : { newPerson: { given, surname, sex } }),
        ...(relation === "partner" ? { kind } : {}),
        ...(relation === "child" || relation === "sibling" ? { childRelation } : {}),
      });
    });
  };

  return (
    <form className="edit-form" onSubmit={submit}>
      <h3>{t(`link.title.${relation}`, { name: ofName(baseName) })}</h3>
      <div className="segmented" role="radiogroup">
        {(["new", "existing"] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
            {t(m === "new" ? "link.new" : "link.existing")}
          </button>
        ))}
      </div>
      {mode === "existing" ? (
        <div className="stack">
          <Field label={t("link.search")}>
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setChosen(null);
              }}
              autoFocus
            />
          </Field>
          {chosen ? (
            <p className="notice">{t("link.chosen", { name: label(chosen) })}</p>
          ) : (
            query.trim() !== "" &&
            (matches.length === 0 ? (
              <p className="hint">{t("link.noMatch")}</p>
            ) : (
              <div className="people-links">
                {matches.map((p) => (
                  <button key={p.id} type="button" className={`person-link sex-${p.sex}`} onClick={() => setChosen(p)}>
                    {p.given} <strong>{p.surname}</strong>
                    {(p.birthYear || p.deathYear) && <span className="years"> {p.birthYear ?? "?"} – {p.deathYear ?? ""}</span>}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="form-grid">
          <Field label={t("edit.given")}>
            <input value={given} onChange={(e) => setGiven(e.target.value)} autoFocus />
          </Field>
          <Field label={t("edit.surname")}>
            <input value={surname} onChange={(e) => setSurname(e.target.value)} />
          </Field>
          {!fixedSex && (
            <Field label={t("edit.sex")}>
              <SexSelect value={sex} onChange={setSex} />
            </Field>
          )}
        </div>
      )}
      <div className="form-grid">
        {relation === "partner" && !familyId && (
          <Field label={t("link.unionKind")}>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {(["married", "unmarried", "unknown"] as const).map((k) => (
                <option key={k} value={k}>
                  {t(`record.union.${k}`)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {(relation === "child" || relation === "sibling") && (
          <Field label={t("link.childRelation")}>
            <select value={childRelation} onChange={(e) => setChildRelation(e.target.value)}>
              {(["biological", "adopted", "foster", "legitimated", "unknown"] as const).map((k) => (
                <option key={k} value={k}>
                  {t(`link.childRelation.${k}`)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="form-buttons">
        <button type="submit" className="primary" disabled={busy || (mode === "existing" ? !chosen : !given.trim() && !surname.trim())}>
          <IconCheck size={16} /> {busy ? t("edit.saving") : t("link.link")}
        </button>
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
          <IconX size={16} /> {t("edit.cancel")}
        </button>
      </div>
    </form>
  );
}
