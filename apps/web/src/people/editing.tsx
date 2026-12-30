/**
 * Forms of the person record: identity, events, notes, new person.
 * Dates are typed in French and checked while typing (the result is shown
 * under the field); the server reads them the same way (parseDateInput).
 */
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type HTMLAttributes, type ReactNode, type Ref } from "react";
import { useFileDrop } from "../sources/fileDrop.ts";
import { IconFolderOpen, IconLibraryPhoto, IconCheck, IconChevronDown, IconChevronRight, IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import { MediaPicker } from "../media/MediaPicker.tsx";
import { ImportPicker } from "../media/ImportPicker.tsx";
import { useImportFiles, useImportSuggestions } from "../media/importFiles.ts";
import { parseDateInput, suggestSourceTitle, type ComputedAge } from "@stemma84/core";
import { emptySource, sourceBody } from "../sources/forms.tsx";
import { ACCEPTED_TYPES, MAX_BYTES, readAsDataUrl } from "../sources/SourceImages.tsx";
import { api, isLimitedToBranch } from "../api.ts";
import { ageText, computedAge, dateForInput, dateText, errorText, hasText, t, yearText } from "../i18n.ts";
import { NoteField } from "../notes/NoteText.tsx";
import { noteSource } from "../notes/format.ts";
import { GeoSearch } from "../places/GeoSearch.tsx";

export interface Place {
  id: string;
  name: string;
  short: string;
  full: string;
}

/**
 * Lieux nouveaux choisis pendant la frappe, par leur libellé : une commune du
 * catalogue (« Vienne (38) ») ou un lieu d'un autre pays (« Vienne (Autriche) »).
 * placeBody les envoie au serveur, qui crée le lieu au bon endroit.
 */
interface NewPlace {
  name: string;
  department?: string;
  country?: string;
  /** Lieu trouvé sur OpenStreetMap ou à l'IGN : tous ses champs. */
  found?: { postalCode: string | null; departmentName: string | null; regionName: string | null; latitude: number; longitude: number };
}
const chosenNewPlaces = new Map<string, NewPlace>();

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

/**
 * Boutons d'un formulaire. `keys` affiche le rappel des touches (formulaires de
 * la fiche, qui passent par EditForm). « Supprimer » est mis à part, sur sa
 * propre ligne, loin d'« Enregistrer ».
 */
export function Buttons({
  busy,
  onCancel,
  onDelete,
  deleteLabel,
  keys,
  extra,
}: {
  busy: boolean;
  onCancel: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  /** "enter" : Entrée enregistre ; "ctrlEnter" : Ctrl+Entrée (formulaire à zone de texte). */
  keys?: "enter" | "ctrlEnter";
  /** Bouton en plus, après « Enregistrer » (« Enregistrer et ajouter »). */
  extra?: ReactNode;
}) {
  return (
    <>
      <div className="form-buttons">
        <button type="submit" className="primary" disabled={busy} aria-keyshortcuts={keys === "ctrlEnter" ? "Control+Enter" : keys ? "Enter" : undefined}>
          <IconCheck size={16} /> {busy ? t("edit.saving") : t("edit.save")}
        </button>
        {extra}
        <button type="button" className="secondary" onClick={onCancel} disabled={busy} aria-keyshortcuts={keys ? "Escape" : undefined}>
          <IconX size={16} /> {t("edit.cancel")}
        </button>
        {keys && <span className="hint keys-hint">{t(keys === "ctrlEnter" ? "edit.keysCtrl" : "edit.keys")}</span>}
      </div>
      {onDelete && (
        <div className="form-danger">
          <button type="button" className="secondary danger" onClick={onDelete} disabled={busy}>
            <IconTrash size={16} /> {deleteLabel ?? t("edit.delete")}
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Formulaire de la fiche, avec le clavier : Échap annule (après confirmation si
 * quelque chose a été tapé), Ctrl+Entrée enregistre même depuis une zone de
 * texte. Entrée dans un champ d'une ligne enregistre déjà (formulaire HTML).
 */
export function EditForm({
  onSubmit,
  onCancel,
  dirty,
  className,
  onKeyDown,
  children,
}: {
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  /** Quelque chose a changé : Échap demande confirmation. */
  dirty: boolean;
  className?: string;
  onKeyDown?: (e: KeyboardEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  const keyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!dirty || confirm(t("edit.confirmDiscard"))) onCancel();
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.currentTarget.requestSubmit();
    }
  };
  return (
    <form className={`edit-form${className ? ` ${className}` : ""}`} onSubmit={onSubmit} onKeyDown={keyDown}>
      {children}
    </form>
  );
}

/** Le bouton qui a envoyé le formulaire (« Enregistrer et ajouter » porte data-next). */
export const submittedWithNext = (e: FormEvent<HTMLFormElement>) =>
  ((e.nativeEvent as SubmitEvent).submitter as HTMLElement | null)?.dataset.next === "1";

/**
 * Date tapée en français, relue sous le champ (« → 12 mars 1825 ») ou signalée illisible.
 * Pendant la frappe, rien n'est jugé : une date à moitié tapée n'est pas une erreur. La
 * vérification se fait en quittant le champ, ou avec Entrée.
 */
export function DateField({
  label,
  value,
  onChange,
  inputRef,
  autoFocus,
  compact,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** Champ étroit, sans les exemples. */
  compact?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
}) {
  const [typing, setTyping] = useState(false);
  const gedcom = parseDateInput(value);
  const examples = compact ? undefined : t("edit.dateHint");
  const preview = value.trim() === "" || gedcom === null ? null : dateText(gedcom);
  return (
    <Field
      label={label}
      wide={!compact}
      hint={value.trim() === "" ? examples : typing ? <span className="date-typing">{examples ?? "\u00a0"}</span> : preview ? <span className="date-preview">→ {preview}</span> : <span className="error">{t("edit.dateUnreadable")}</span>}
    >
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => {
          setTyping(true);
          onChange(e.target.value);
        }}
        onBlur={() => setTyping(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") setTyping(false);
        }}
        aria-invalid={!typing && gedcom === null}
        autoFocus={autoFocus}
      />
    </Field>
  );
}

interface CatalogueMatch {
  name: string;
  departmentCode: string | null;
  departmentName: string | null;
  regionName: string | null;
  country: string;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  currentName: string | null;
}

/**
 * Lieu tapé ou choisi parmi ceux de l'arbre ; un nom inconnu crée le lieu à l'enregistrement.
 * Tant que le lieu tapé n'est pas reconnu, les lieux possibles de ce nom sont proposés
 * sous le champ : ceux de l'arbre, les communes du catalogue (Vienne en Isère,
 * Vienne-en-Val…) et « dans un autre pays » (Vienne en Autriche).
 */
export function PlaceField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const places = usePlaces();
  const listId = useId();
  const typed = value.trim();
  const chosen = places.find((p) => p.short === typed);
  const pending = chosenNewPlaces.get(typed);
  const known = Boolean(chosen || pending);
  const [communes, setCommunes] = useState<CatalogueMatch[]>([]);
  const [abroad, setAbroad] = useState(false);
  const [country, setCountry] = useState("");

  useEffect(() => {
    setAbroad(false);
    setGeo(false);
    if (known || typed.length < 2) {
      setCommunes([]);
      return;
    }
    const timer = window.setTimeout(() => {
      api<CatalogueMatch[]>("GET", `/api/places/catalogue?q=${encodeURIComponent(typed)}`)
        .then((list) => setCommunes(list.slice(0, 8)))
        .catch(() => setCommunes([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [typed, known]);

  const folded = fold(typed);
  // Lieux de l'arbre de ce nom, et communes du catalogue qui n'y sont pas encore.
  const inTree = known || typed.length < 2 ? [] : places.filter((p) => fold(p.name) === folded || fold(p.name).startsWith(folded)).slice(0, 8);
  const newCommunes = communes.filter((c) => !places.some((p) => p.short === communeLabel(c)));
  const [geo, setGeo] = useState(false);
  const pickNew = (labelText: string, place: NewPlace) => {
    chosenNewPlaces.set(labelText, place);
    onChange(labelText);
  };
  const nameOnly = typed.replace(/\s*\([^)]*\)\s*$/, "");

  return (
    <Field label={label} wide hint={typed && !known ? t("edit.placeNew") : pending ? t("edit.placeChosenNew") : t("edit.placeHint")}>
      <input value={value} onChange={(e) => onChange(e.target.value)} list={listId} autoComplete="off" />
      <datalist id={listId}>
        {places.map((p) => (
          <option key={p.id} value={p.short}>
            {p.full}
          </option>
        ))}
      </datalist>
      {!known && typed.length >= 2 && (
        <div className="place-choices">
          <span className="hint">{t("edit.placeChoices")}</span>
          <ul className="catalogue-results">
            {inTree.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onChange(p.short)}>
                  <strong>{p.short}</strong> <span className="hint">{p.full} · {t("edit.placeInTree")}</span>
                </button>
              </li>
            ))}
            {newCommunes.map((c, i) => (
              <li key={`${c.name}-${c.departmentCode}-${i}`}>
                <button type="button" onClick={() =>
                    pickNew(communeLabel(c), {
                      name: c.name,
                      department: c.departmentCode ?? undefined,
                      country: c.country,
                      // Lieu d'un pays téléchargé : sa région et sa position viennent avec lui.
                      found:
                        !c.departmentCode && c.latitude !== null && c.longitude !== null
                          ? { postalCode: c.postalCode, departmentName: c.departmentName, regionName: c.regionName, latitude: c.latitude, longitude: c.longitude }
                          : undefined,
                    })
                  }
                >
                  <strong>{communeLabel(c)}</strong> <span className="hint">{c.departmentName ?? c.country}</span>
                  {c.currentName && <span className="hint"> · {t("places.formerCommune", { name: c.currentName })}</span>}
                </button>
              </li>
            ))}
            <li>
              {geo ? (
                <GeoSearch
                  initial={nameOnly}
                  onChoose={(r) => {
                    const french = !r.country || fold(r.country) === "france";
                    const name = r.name;
                    const labelText = french && r.departmentCode ? `${name} (${r.departmentCode})` : `${name} (${r.country ?? ""})`;
                    pickNew(labelText, {
                      name,
                      department: french ? r.departmentCode ?? undefined : undefined,
                      country: r.country ?? undefined,
                      found: { postalCode: r.postalCode, departmentName: r.departmentName, regionName: r.regionName, latitude: r.latitude, longitude: r.longitude },
                    });
                    setGeo(false);
                  }}
                />
              ) : (
                <button type="button" onClick={() => setGeo(true)}>
                  {t("geo.search")}…
                </button>
              )}
            </li>
            <li>
              {abroad ? (
                <span className="place-abroad">
                  <input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder={t("edit.placeCountry")}
                    aria-label={t("edit.placeCountry")}
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (country.trim()) pickNew(`${nameOnly} (${country.trim()})`, { name: nameOnly, country: country.trim() });
                      }
                    }}
                  />
                  <button type="button" className="secondary" disabled={!country.trim()} onClick={() => pickNew(`${nameOnly} (${country.trim()})`, { name: nameOnly, country: country.trim() })}>
                    {t("edit.placeAbroadOk")}
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setAbroad(true)}>
                  {t("edit.placeAbroad", { name: nameOnly })}
                </button>
              )}
            </li>
          </ul>
        </div>
      )}
    </Field>
  );
}

/** Libellé court d'une commune du catalogue, comme celui d'un lieu de l'arbre : « Vienne (38) ». */
const communeLabel = (c: CatalogueMatch) =>
  c.departmentCode && fold(c.country) === "france" ? `${c.name} (${c.departmentCode})` : `${c.name} (${c.country})`;

/**
 * Subdivision du lieu (Heredis) : une adresse précise, un hameau, un lieu-dit.
 * Celles déjà employées pour ce lieu sont proposées ; en choisir une reprend ses coordonnées.
 */
function SubdivisionField({ placeId, value, onChange }: { placeId: string | null; value: string; onChange: (v: string, gps: string | null) => void }) {
  const listId = useId();
  const [subs, setSubs] = useState<{ name: string; events: number; latitude: number | null; longitude: number | null }[]>([]);
  useEffect(() => {
    if (!placeId) {
      setSubs([]);
      return;
    }
    api<typeof subs>("GET", `/api/places/${placeId}/subdivisions`)
      .then(setSubs)
      .catch(() => setSubs([]));
  }, [placeId]);
  return (
    <Field label={t("edit.placeDetail")} hint={subs.length ? t("edit.placeDetailKnown", { count: subs.length }) : t("edit.placeDetailHint")}>
      <input
        value={value}
        list={listId}
        autoComplete="off"
        onChange={(e) => {
          const s = subs.find((x) => x.name === e.target.value);
          onChange(e.target.value, s && s.latitude !== null ? `${s.latitude}, ${s.longitude}` : null);
        }}
      />
      <datalist id={listId}>
        {subs.map((s) => (
          <option key={s.name} value={s.name}>
            {s.latitude !== null ? t("edit.placeDetailPlaced") : ""}
          </option>
        ))}
      </datalist>
    </Field>
  );
}

/** Le lieu tel que le serveur l'attend : celui de l'arbre s'il est reconnu, celui choisi pendant la frappe, sinon le nom tapé. */
export const placeBody = (places: Place[], typed: string) => {
  const chosen = places.find((p) => p.short === typed.trim());
  if (chosen) return { placeId: chosen.id };
  const pending = chosenNewPlaces.get(typed.trim());
  if (pending) return { placeName: pending.name, placeDepartment: pending.department, placeCountry: pending.country, placeFound: pending.found };
  return { placeName: typed };
};

export function Field({ label, hint, children, wide, className, dropProps }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean; className?: string; dropProps?: HTMLAttributes<HTMLLabelElement> }) {
  return (
    <label className={[wide && "wide", className].filter(Boolean).join(" ") || undefined} {...dropProps}>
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

export const LABEL_KEYS = ["diedForFrance", "fatherUnfindable", "motherUnfindable", "noDescendants", "noUnion", "isSecondary", "isMarked"] as const;

/**
 * Étiquettes de la fiche, cochables dès le mode Modifier (sans ouvrir le
 * formulaire du nom). Chaque clic enregistre aussitôt.
 */
export function LabelsEditor({
  personId,
  labels,
  isComplete,
  isPrivate,
  tags,
  onSaved,
}: {
  personId: string;
  labels: Record<string, boolean>;
  isComplete: boolean;
  isPrivate: boolean;
  /** Étiquettes libres (comme celles de Heredis), enregistrées en quittant le champ. */
  tags: string[];
  onSaved: () => void;
}) {
  const { busy, error, run } = useSave(onSaved);
  const [tagText, setTagText] = useState(tags.join(", "));
  const saveTags = () => {
    if (tagText.split(",").map((x) => x.trim()).filter(Boolean).join(", ") !== tags.join(", ")) toggle({ tags: tagText });
  };
  const toggle = (body: Record<string, unknown>) => void run(() => api("PATCH", `/api/persons/${personId}`, body));
  const chip = (key: string, label: string, checked: boolean, body: Record<string, unknown>) => (
    <label key={key} className={`chip toggle-chip${checked ? " on" : ""}`}>
      <input type="checkbox" checked={checked} disabled={busy} onChange={() => toggle(body)} />
      {checked && <IconCheck size={13} aria-hidden="true" />}
      {label}
    </label>
  );
  return (
    <fieldset className="labels-editor">
      <legend>{t("edit.labels")}</legend>
      {LABEL_KEYS.map((key) => chip(key, t(`record.label.${key}`), !!labels[key], { labels: { [key]: !labels[key] } }))}
      {chip("isComplete", t("edit.complete"), isComplete, { isComplete: !isComplete })}
      {chip("isPrivate", t("edit.private"), isPrivate, { isPrivate: !isPrivate })}
      <label className="labels-free">
        {t("edit.tags")}
        <input
          value={tagText}
          disabled={busy}
          placeholder={t("edit.tagsHint")}
          onChange={(e) => setTagText(e.target.value)}
          onBlur={saveTags}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), saveTags())}
        />
      </label>
      {error && <p className="error">{error}</p>}
    </fieldset>
  );
}

export function IdentityForm({ person, onSaved, onCancel }: { person: Identity; onSaved: () => void; onCancel: () => void }) {
  const [initial] = useState(() => ({ ...person, nickname: person.nickname ?? "", title: person.title ?? "" }));
  const [v, setV] = useState(initial);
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
      }),
    );
  };

  return (
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={JSON.stringify(v) !== JSON.stringify(initial)}>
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
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} keys="enter" />
    </EditForm>
  );
}

/** Sexe en trois boutons (un seul clic, plus commode au doigt qu'une liste). */
export function SexButtons({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={t("edit.sex")}>
      {(["M", "F", "U"] as const).map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} className={value === s ? "on" : ""} onClick={() => onChange(s)}>
          {t(`edit.sex.${s}`)}
        </button>
      ))}
    </div>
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
  placeDetailGps?: string | null;
  tags?: string[];
  details: string | null;
  /** Âges déclarés dans l'acte, forme enregistrée (« 35y »…). */
  age?: string | null;
  husbandAge?: string | null;
  wifeAge?: string | null;
  /** Âges calculés d'après la naissance, proposés en exemple dans les champs d'âge. */
  ages?: { role: "person" | "husband" | "wife"; computed: ComputedAge | null }[];
  notes: string | null;
  researchState: string;
  isPrivate: boolean;
}

/** Actes où l'âge est souvent écrit : le champ est dans la première partie du formulaire. */
const AGE_UP_FRONT = ["DEAT", "BURI", "MARR", "MARB", "MARC", "CENS"];
/** Pas d'âge pour une naissance ni pour une profession. */
const NO_AGE = ["BIRT", "OCCU"];

const PERSON_TYPES = ["BIRT", "BAPM", "OCCU", "RESI", "CENS", "MILI", "EDUC", "CONF", "FCOM", "EMIG", "IMMI", "NATU", "WILL", "PROB", "DEAT", "BURI", "EVEN"];
const FAMILY_TYPES = ["MARR", "MARB", "MARC", "ENGA", "DIV", "EVEN"];
/**
 * Unions sans balise GEDCOM : proposées comme des types dans la liste, elles
 * sont enregistrées en « autre événement » avec ce libellé, comme Heredis.
 */
const UNION_LABELS = [
  { choice: "PACS", label: "PACS" },
  { choice: "FREE", label: "Union libre" },
] as const;
const choiceOf = (type: string, label: string) =>
  (type === "EVEN" && UNION_LABELS.find((u) => u.label.toLowerCase() === label.trim().toLowerCase())?.choice) || type;
const RESEARCH = ["none", "to_do", "in_progress", "done"] as const;

const typeName = (type: string) => {
  const key = `event.${type}`;
  return hasText(key) ? t(key) : type;
};

/** Event of a person (ownerKey "personId") or of a couple ("familyId"); `event` null for a new one. */
/** Nature de la source proposée selon l'acte (état civil par défaut). */
export const KIND_OF_EVENT: Record<string, string> = { BAPM: "parish", CHR: "parish", BURI: "parish", MILI: "military", CENS: "census", MARC: "notarial", WILL: "notarial", PROB: "notarial" };

/** Titre standard de la source d'un acte : « Acte de naissance de DUPONT Jean »… */
export function actSourceTitle(type: string, people: { surname: string; given?: string }[]): string {
  const docKey = `doc.${type}`;
  const eventKey = `event.${type}`;
  const label = hasText(docKey) ? t(docKey) : hasText(eventKey) ? t(eventKey) : "";
  return label ? suggestSourceTitle(label, people) : "";
}

/** Types d'événement d'une personne qui manquent, proposés en boutons rapides (dans l'ordre de la vie). */
const LIFE_STEPS: { type: string; alike: string[] }[] = [
  { type: "BIRT", alike: ["BIRT"] },
  { type: "BAPM", alike: ["BAPM", "CHR"] },
  { type: "DEAT", alike: ["DEAT"] },
  { type: "BURI", alike: ["BURI", "CREM"] },
];

/**
 * Boutons rapides sous les événements : ceux qui manquent (naissance, baptême,
 * décès, inhumation ; mariage pour un couple). Un type déjà saisi n'est plus proposé.
 */
export function missingEventTypes(present: string[], isFamily: boolean): string[] {
  if (isFamily) return present.includes("MARR") ? [] : ["MARR"];
  return LIFE_STEPS.filter((s) => !s.alike.some((a) => present.includes(a))).map((s) => s.type);
}

/** Type proposé par « Autre événement… » : le premier de la liste qui n'est pas encore saisi. */
export function nextEventType(present: string[], isFamily: boolean): string {
  const types = isFamily ? FAMILY_TYPES : PERSON_TYPES;
  return types.find((type) => type !== "OCCU" && !present.includes(type)) ?? "EVEN";
}

/** Le volet « Plus de détails » reste ouvert d'une fois sur l'autre si on l'a laissé ouvert. */
const DETAILS_KEY = "stemma84.eventDetails";
const detailsPreferred = () => {
  try {
    return localStorage.getItem(DETAILS_KEY) === "1";
  } catch {
    return false;
  }
};

/** Types dont le libellé est le cœur de l'événement (« Recensement de 1851 », le métier). */
const LABELLED = ["EVEN", "FACT", "OCCU"];

export function EventForm({
  owner,
  event,
  initialType,
  chooseType = false,
  people = [],
  onSaved,
  onSavedAndNext,
  onCancel,
}: {
  owner: { personId: string } | { familyId: string };
  event: EditableEvent | null;
  /** Type proposé pour un nouvel événement (bouton rapide « + Décès », « + Profession »…). */
  initialType?: string;
  /** Le type est seulement proposé (« Autre événement… ») : le curseur va sur le type. */
  chooseType?: boolean;
  /** Personnes de l'acte, pour le titre de la source créée avec les images. */
  people?: { surname: string; given?: string }[];
  onSaved: () => void;
  /** « Enregistrer et ajouter » (Maj+Entrée) : un nouvel événement vierge s'ouvre aussitôt. */
  onSavedAndNext?: () => void;
  onCancel: () => void;
}) {
  const isFamily = "familyId" in owner;
  const types = isFamily ? FAMILY_TYPES : PERSON_TYPES;
  const [initial] = useState(() => ({
    type: event?.type ?? initialType ?? types[0]!,
    label: event?.label ?? "",
    date: dateForInput(event?.date),
    time: event?.time ?? "",
    place: event?.place?.short ?? "",
    placeDetail: event?.placeDetail ?? "",
    placeDetailGps: event?.placeDetailGps ?? "",
    tags: (event?.tags ?? []).join(", "),
    details: event?.details ?? "",
    age: ageText(event?.age),
    husbandAge: ageText(event?.husbandAge),
    wifeAge: ageText(event?.wifeAge),
    notes: noteSource(event?.notes),
    // Une profession n'est pas une recherche : aucun état par défaut.
    researchState: event?.researchState ?? (initialType === "OCCU" ? "none" : ""),
    isPrivate: event?.isPrivate ?? false,
  }));
  const [v, setV] = useState(initial);
  const set = (patch: Partial<typeof v>) => setV((old) => ({ ...old, ...patch }));
  /** Images ou PDF de l'acte, joints à une source créée pour lui à l'enregistrement. */
  const [files, setFiles] = useState<File[]>([]);
  // Images déjà dans l'arbre, choisies pour l'acte (rangées aussi dans sa source à l'enregistrement).
  const [picked, setPicked] = useState<string[]>([]);
  /** Fichiers choisis dans le dossier d'import, rangés à l'enregistrement. */
  const [imported, setImported] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const importFiles = useImportFiles(importing);
  const importSuggestions = useImportSuggestions(importFiles, { date: v.date, people: actSourceTitle(v.type, people) });
  const [picking, setPicking] = useState(false);
  const fileDrop = useFileDrop(!event, (dropped) => setFiles((old) => [...old, ...dropped]));
  // Nouvel événement : l'état de recherche proposé est celui des préférences, pour que le formulaire montre ce qui sera enregistré.
  useEffect(() => {
    if (event) return;
    void api<{ entry: { defaultResearchState: string } }>("GET", "/api/preferences").then((prefs) =>
      setV((old) => (old.researchState ? old : { ...old, researchState: prefs.entry.defaultResearchState })),
    );
  }, [event]);
  const places = usePlaces();
  /** Enregistré par « Enregistrer et ajouter » : le formulaire suivant s'ouvre au lieu de se fermer. */
  const next = useRef(false);
  const { busy, error, run } = useSave(() => {
    forgetPlaces();
    if (next.current && onSavedAndNext) onSavedAndNext();
    else onSaved();
  });

  /** Champs secondaires déjà remplis : le volet s'ouvre de lui-même et en donne le nombre. */
  const labelInDetails = !LABELLED.includes(v.type);
  const ageUpFront = AGE_UP_FRONT.includes(v.type);
  const filled = [
    labelInDetails && v.label.trim(),
    v.placeDetail.trim(),
    v.placeDetailGps.trim(),
    v.tags.trim(),
    v.time.trim(),
    v.details.trim(),
    !ageUpFront && (v.age.trim() || v.husbandAge.trim() || v.wifeAge.trim()),
    v.notes.trim(),
    v.isPrivate,
  ].filter(Boolean).length;
  const [showDetails, setShowDetails] = useState(() => detailsPreferred() || filled > 0);
  const toggleDetails = () => {
    const open = !showDetails;
    setShowDetails(open);
    try {
      localStorage.setItem(DETAILS_KEY, open ? "1" : "0");
    } catch {
      // Stockage refusé (navigation privée) : le volet se refermera la prochaine fois.
    }
  };

  // Le curseur va là où l'on veut écrire : la date d'un événement existant (texte sélectionné),
  // la date aussi quand le type est déjà choisi (bouton rapide), sinon le type.
  const dateRef = useRef<HTMLInputElement>(null);
  const focusDate = Boolean(event) || (initialType !== undefined && !chooseType && !LABELLED.includes(initialType));
  useEffect(() => {
    if (!focusDate) return;
    dateRef.current?.focus();
    dateRef.current?.select();
  }, [focusDate]);

  const gedcom = parseDateInput(v.date);
  const typeList = types.includes(v.type) ? types : [v.type, ...types];

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (gedcom === null) return;
    next.current = !event && submittedWithNext(e);
    const body = {
      type: v.type,
      label: v.label,
      date: v.date,
      time: v.time,
      ...placeBody(places, v.place),
      placeDetail: v.placeDetail,
      placeDetailGps: v.placeDetailGps,
      tags: v.tags,
      details: v.details,
      ...(NO_AGE.includes(v.type) ? {} : isFamily ? { husbandAge: v.husbandAge, wifeAge: v.wifeAge } : { age: v.age }),
      notes: v.notes,
      isPrivate: v.isPrivate,
      ...(v.researchState ? { researchState: v.researchState } : {}),
    };
    void run(async () => {
      let eventId = event?.id;
      if (event) await api("PATCH", `/api/events/${event.id}`, body);
      else eventId = (await api<{ id: string }>("POST", "/api/events", { ...owner, ...body })).id;
      if ((files.length === 0 && picked.length === 0 && imported.length === 0) || !eventId) return;
      // L'événement est enregistré : un fichier refusé ne doit pas le faire saisir une seconde fois.
      const title = actSourceTitle(v.type, people) || typeName(v.type);
      const draft = { ...emptySource(title, KIND_OF_EVENT[v.type] ?? "civil"), documentDate: v.date };
      const { sourceId } = await api<{ sourceId: string }>("POST", "/api/citations", { eventId, newSource: await sourceBody(draft) });
      const failed: string[] = [];
      for (const file of files) {
        try {
          if (file.size > MAX_BYTES) throw new Error("too_large");
          await api("POST", `/api/sources/${sourceId}/images`, { data: await readAsDataUrl(file), fileName: file.name });
        } catch (err) {
          failed.push(`${file.name} : ${err instanceof Error && err.message === "too_large" ? t("error.too_large") : errorText(err)}`);
        }
      }
      for (const mediaId of picked) {
        try {
          await api("POST", `/api/sources/${sourceId}/images/reuse`, { mediaId });
        } catch (err) {
          failed.push(errorText(err));
        }
      }
      for (const file of imported) {
        try {
          await api("POST", "/api/media/import/attach", { file, sourceId });
        } catch (err) {
          failed.push(`${file} : ${errorText(err)}`);
        }
      }
      if (failed.length > 0) alert(`${t("edit.actFilesFailed")}\n${failed.join("\n")}`);
    });
  };
  const remove = event
    ? () => {
        if (confirm(t("edit.confirmDeleteEvent"))) void run(() => api("DELETE", `/api/events/${event.id}`));
      }
    : undefined;
  // Maj+Entrée : « Enregistrer et ajouter », depuis n'importe quel champ d'une ligne.
  const saveNextButton = useRef<HTMLButtonElement>(null);
  const keyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || !e.shiftKey || !saveNextButton.current || (e.target as HTMLElement).tagName === "TEXTAREA") return;
    e.preventDefault();
    e.currentTarget.requestSubmit(saveNextButton.current);
  };
  const dirty = JSON.stringify(v) !== JSON.stringify(initial) || files.length > 0 || picked.length > 0 || imported.length > 0;

  // Âge écrit dans l'acte ; l'âge calculé d'après la naissance est donné en exemple.
  const computedFor = (role: "person" | "husband" | "wife") => {
    const c = event?.ages?.find((a) => a.role === role)?.computed;
    return c ? t("edit.ageComputed", { age: computedAge(c) }) : t("edit.ageHint");
  };
  const ageFields = NO_AGE.includes(v.type) ? null : isFamily ? (
    <>
      <Field label={t("edit.husbandAge")} hint={t("edit.ageHint")}>
        <input value={v.husbandAge} onChange={(e) => set({ husbandAge: e.target.value })} placeholder={computedFor("husband")} />
      </Field>
      <Field label={t("edit.wifeAge")} hint={t("edit.ageHint")}>
        <input value={v.wifeAge} onChange={(e) => set({ wifeAge: e.target.value })} placeholder={computedFor("wife")} />
      </Field>
    </>
  ) : (
    <Field label={t("edit.age")} hint={t("edit.ageHint")}>
      <input value={v.age} onChange={(e) => set({ age: e.target.value })} placeholder={computedFor("person")} />
    </Field>
  );

  const labelField = (
    <Field label={t(v.type === "OCCU" ? "edit.occupationName" : "edit.label")} hint={v.type === "EVEN" ? t("edit.labelHint") : v.type === "OCCU" ? t("edit.occupationHint") : undefined}>
      <input value={v.label} onChange={(e) => set({ label: e.target.value })} autoFocus={initialType !== undefined && !chooseType && LABELLED.includes(initialType)} required={v.type === "OCCU"} />
    </Field>
  );
  return (
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={dirty} onKeyDown={keyDown}>
      <div className="form-grid">
        <Field label={t("edit.type")}>
          <select
            value={isFamily ? choiceOf(v.type, v.label) : v.type}
            onChange={(e) => {
              const union = UNION_LABELS.find((u) => u.choice === e.target.value);
              // Quitter « PACS » pour un mariage ne doit pas laisser « PACS » en libellé.
              const label = choiceOf(v.type, v.label) !== v.type ? "" : v.label;
              set(union ? { type: "EVEN", label: union.label } : { type: e.target.value, label });
            }}
            autoFocus={!focusDate && (initialType === undefined || chooseType)}
          >
            {typeList.flatMap((type) => [
              <option key={type} value={type}>
                {typeName(type)}
              </option>,
              ...(isFamily && type === "MARR"
                ? UNION_LABELS.map((u) => (
                    <option key={u.choice} value={u.choice}>
                      {t(`edit.union.${u.choice}`)}
                    </option>
                  ))
                : []),
            ])}
          </select>
        </Field>
        {!labelInDetails && labelField}
        <DateField label={t("edit.date")} value={v.date} onChange={(date) => set({ date })} inputRef={dateRef} />
        <PlaceField label={t("edit.place")} value={v.place} onChange={(place) => set({ place })} />
        {ageUpFront && ageFields}
        {!event && v.type !== "OCCU" && (
          <Field label={t("edit.actFiles")} wide className={fileDrop.over ? "file-drop drop-over" : "file-drop"} dropProps={fileDrop.props} hint={files.length > 0 ? t("edit.actFilesChosen", { count: files.length }) : t("edit.actFilesHint")}>
            <input type="file" multiple accept={ACCEPTED_TYPES} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
            <button type="button" className="secondary small" onClick={() => setPicking((p) => !p)} title={t("picker.openHint")}>
              <IconLibraryPhoto size={14} /> {t("picker.open")}
            </button>{" "}
            {!isLimitedToBranch() && (
              <button type="button" className="secondary small" onClick={() => setImporting((p) => !p)} aria-expanded={importing}>
                <IconFolderOpen size={14} /> {t("importPicker.openPlain")}
              </button>
            )}
            {imported.length > 0 && (
              <span className="hint">
                {" "}
                {imported.join(", ")}{" "}
                <button type="button" className="link" onClick={() => setImported([])}>
                  {t("picker.clear")}
                </button>
              </span>
            )}
            {picked.length > 0 && (
              <span className="hint">
                {" "}
                {t("picker.picked", { count: picked.length })}{" "}
                <button type="button" className="link" onClick={() => setPicked([])}>
                  {t("picker.clear")}
                </button>
              </span>
            )}
          </Field>
        )}
        {!event && importing && (
          <ImportPicker
            files={importFiles}
            suggestions={importSuggestions}
            busy={false}
            hint={t("importPicker.hintLater")}
            onPick={(file) => {
              setImported((p) => (p.includes(file) ? p : [...p, file]));
              setImporting(false);
            }}
            onCancel={() => setImporting(false)}
          />
        )}
        {!event && picking && (
          <MediaPicker
            busy={false}
            onPick={(id) => {
              setPicked((p) => (p.includes(id) ? p : [...p, id]));
              setPicking(false);
            }}
            onCancel={() => setPicking(false)}
          />
        )}
      </div>
      <button type="button" className="link details-toggle" aria-expanded={showDetails} onClick={toggleDetails}>
        {showDetails ? <IconChevronDown size={14} aria-hidden="true" /> : <IconChevronRight size={14} aria-hidden="true" />}
        {filled > 0 ? t("edit.moreDetailsCount", { count: filled }) : t("edit.moreDetails")}
      </button>
      {showDetails && (
        <>
          <div className="form-grid">
            {labelInDetails && labelField}
            {!ageUpFront && ageFields}
            <SubdivisionField
              placeId={places.find((p) => p.short === v.place.trim())?.id ?? null}
              value={v.placeDetail}
              onChange={(placeDetail, gps) => set(gps && !v.placeDetailGps.trim() ? { placeDetail, placeDetailGps: gps } : { placeDetail })}
            />
            <Field label={t("edit.placeDetailGps")} hint={t("edit.placeDetailGpsHint")}>
              <input value={v.placeDetailGps} onChange={(e) => set({ placeDetailGps: e.target.value })} inputMode="decimal" />
            </Field>
            <Field label={t("edit.tags")} hint={t("edit.tagsHint")}>
              <input value={v.tags} onChange={(e) => set({ tags: e.target.value })} />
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
            <NoteField label={t("edit.eventNotes")} value={v.notes} onChange={(notes) => set({ notes })} rows={2} />
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={v.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} />
            {t("edit.eventPrivate")}
          </label>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <Buttons
        busy={busy}
        onCancel={onCancel}
        onDelete={remove}
        keys="enter"
        extra={
          !event &&
          onSavedAndNext && (
            <button type="submit" className="secondary" data-next="1" ref={saveNextButton} disabled={busy} aria-keyshortcuts="Shift+Enter" title={t("edit.saveNextHint")}>
              <IconPlus size={16} /> {t("edit.saveNext")}
            </button>
          )
        }
      />
    </EditForm>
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
  // Une note importée en HTML (Heredis) est convertie : on la modifie sous sa forme lisible.
  const [initialText] = useState(() => noteSource(note?.text));
  const [text, setText] = useState(initialText);
  const dirty = title !== (note?.title ?? "") || text !== initialText;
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
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={dirty}>
      <Field label={t("edit.noteTitle")}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <NoteField label={t("edit.noteText")} value={text} onChange={setText} rows={6} wide={false} autoFocus />
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={remove} keys="ctrlEnter" />
    </EditForm>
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

function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** « de Pierre », « d'Anne » : élision devant une voyelle. */
const ofName = (name: string) => (/^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`);

/** Sexe proposé pour un nouveau proche : l'inverse de la personne pour un conjoint, inconnu sinon. */
export function suggestedSex(relation: Relation, baseSex?: string): string {
  if (relation === "father") return "M";
  if (relation === "mother") return "F";
  if (relation === "partner") return baseSex === "M" ? "F" : baseSex === "F" ? "M" : "U";
  return "U";
}

/**
 * Relie un père, une mère, un frère ou une sœur, un conjoint ou un enfant :
 * quelqu'un de l'arbre ou une nouvelle personne. Pour un nouvel enfant (ou frère,
 * sœur), sa naissance se saisit dans le même formulaire ; pour un conjoint marié,
 * le mariage aussi. Ils sont enregistrés juste après le lien.
 */
export function RelativeForm({
  baseId,
  baseName,
  baseSurname,
  baseSex,
  relation,
  familyId,
  onSaved,
  onSavedAndNext,
  onCancel,
}: {
  baseId: string;
  baseName: string;
  baseSurname: string;
  /** Sexe de la personne de départ, pour proposer celui du conjoint. */
  baseSex?: string;
  relation: Relation;
  /** Couple to complete; none to let the server choose or create it. */
  familyId?: string;
  onSaved: () => void;
  /** « Ajouter et ajouter un autre » (enfants, frères et sœurs) : un formulaire vierge s'ouvre aussitôt. */
  onSavedAndNext?: () => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<"existing" | "new">("new");
  const [people, setPeople] = useState<ListedPerson[]>([]);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<ListedPerson | null>(null);
  const fixedSex = relation === "father" ? "M" : relation === "mother" ? "F" : null;
  const initialSurname = relation === "mother" || relation === "partner" ? "" : baseSurname;
  const [given, setGiven] = useState("");
  const [surname, setSurname] = useState(initialSurname);
  const [sex, setSex] = useState(() => suggestedSex(relation, baseSex));
  const [kind, setKind] = useState("married");
  const [childRelation, setChildRelation] = useState("biological");
  /** Naissance et décès d'une nouvelle personne ; mariage d'un nouveau couple marié. */
  const [birthDate, setBirthDate] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [deathDate, setDeathDate] = useState("");
  const [deathPlace, setDeathPlace] = useState("");
  const [marriageDate, setMarriageDate] = useState("");
  const [marriagePlace, setMarriagePlace] = useState("");
  const places = usePlaces();
  const next = useRef(false);
  const { busy, error, run } = useSave(() => {
    if (next.current && onSavedAndNext) onSavedAndNext();
    else onSaved();
  });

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
  const label = (p: ListedPerson) => `${p.given} ${p.surname}`.trim() + (yearText(p.birthYear) || yearText(p.deathYear) ? ` (${yearText(p.birthYear) ?? "?"} – ${yearText(p.deathYear) ?? ""})` : "");

  /**
   * Les événements saisis avec le lien (comme dans Gramps Web) : naissance et décès
   * d'une nouvelle personne, quel que soit son lien ; mariage d'un nouveau couple marié.
   */
  const isNew = mode === "new";
  const marriage = relation === "partner" && !familyId && kind === "married";
  const events = [
    ...(isNew ? [{ type: "BIRT", date: birthDate, place: birthPlace }, { type: "DEAT", date: deathDate, place: deathPlace }] : []),
    ...(marriage ? [{ type: "MARR", date: marriageDate, place: marriagePlace }] : []),
  ];
  const dateOk = events.every((e) => parseDateInput(e.date) !== null);
  const ready = dateOk && (mode === "existing" ? chosen !== null : given.trim() !== "" || surname.trim() !== "");
  const dirty =
    given.trim() !== "" || surname !== initialSurname || query.trim() !== "" || [birthDate, birthPlace, deathDate, deathPlace, marriageDate, marriagePlace].some((v) => v.trim() !== "");
  const canChain = (relation === "child" || relation === "sibling") && Boolean(onSavedAndNext);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready) return;
    next.current = canChain && submittedWithNext(e);
    void run(async () => {
      const linked = await api<{ personId: string; familyId: string }>("POST", `/api/persons/${baseId}/relatives`, {
        relation,
        ...(familyId ? { familyId } : {}),
        ...(mode === "existing" ? { personId: chosen!.id } : { newPerson: { given, surname, sex } }),
        ...(relation === "partner" ? { kind } : {}),
        ...(relation === "child" || relation === "sibling" ? { childRelation } : {}),
      });
      // Le lien est fait : si un événement échoue, on le dit, sans défaire l'ajout.
      for (const ev of events) {
        if (!ev.date.trim() && !ev.place.trim()) continue;
        try {
          await api("POST", "/api/events", {
            ...(ev.type === "MARR" ? { familyId: linked.familyId } : { personId: linked.personId }),
            type: ev.type,
            date: ev.date,
            ...placeBody(places, ev.place),
          });
          forgetPlaces();
        } catch (err) {
          alert(t(ev.type === "MARR" ? "link.marriageFailed" : ev.type === "DEAT" ? "link.deathFailed" : "link.birthFailed", { error: errorText(err) }));
        }
      }
    });
  };
  const saveNextButton = useRef<HTMLButtonElement>(null);
  const keyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || !e.shiftKey || !saveNextButton.current) return;
    e.preventDefault();
    e.currentTarget.requestSubmit(saveNextButton.current);
  };

  return (
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={dirty} onKeyDown={keyDown}>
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
                    {(yearText(p.birthYear) || yearText(p.deathYear)) && <span className="years"> {yearText(p.birthYear) ?? "?"} – {yearText(p.deathYear) ?? ""}</span>}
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
            <div className="field-group">
              <span className="field-label">{t("edit.sex")}</span>
              <SexButtons value={sex} onChange={setSex} />
            </div>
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
      {isNew && (
        <>
          <div className="form-grid">
            <DateField label={t("link.birthDate")} value={birthDate} onChange={setBirthDate} />
            <PlaceField label={t("link.birthPlace")} value={birthPlace} onChange={setBirthPlace} />
          </div>
          <div className="form-grid">
            <DateField label={t("link.deathDate")} value={deathDate} onChange={setDeathDate} />
            <PlaceField label={t("link.deathPlace")} value={deathPlace} onChange={setDeathPlace} />
          </div>
        </>
      )}
      {marriage && (
        <div className="form-grid">
          <DateField label={t("link.marriageDate")} value={marriageDate} onChange={setMarriageDate} />
          <PlaceField label={t("link.marriagePlace")} value={marriagePlace} onChange={setMarriagePlace} />
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <div className="form-buttons">
        <button type="submit" className="primary" disabled={busy || !ready} aria-keyshortcuts="Enter">
          <IconCheck size={16} /> {busy ? t("edit.saving") : t(mode === "new" ? "link.add" : "link.link")}
        </button>
        {canChain && (
          <button type="submit" className="secondary" data-next="1" ref={saveNextButton} disabled={busy || !ready} aria-keyshortcuts="Shift+Enter" title={t("edit.saveNextHint")}>
            <IconPlus size={16} /> {t(relation === "child" ? "link.addAnotherChild" : "link.addAnother")}
          </button>
        )}
        <button type="button" className="secondary" onClick={onCancel} disabled={busy} aria-keyshortcuts="Escape">
          <IconX size={16} /> {t("edit.cancel")}
        </button>
        <span className="hint keys-hint">{t("edit.keys")}</span>
      </div>
    </EditForm>
  );
}
