/**
 * Fiche complète d'une personne, en deux colonnes (style Geneanet) : à gauche
 * les événements, les sources de la personne, les notes et les recherches ;
 * à droite les parents, frères et sœurs, puis les unions avec leurs enfants.
 * Les proches sont des liens : un clic ouvre leur fiche.
 *
 * La fiche s'ouvre en lecture. Les propriétaires et éditeurs passent en mode
 * « Modifier » par le bouton de l'en-tête : les crayons, les boutons « Ajouter »,
 * la déliaison et les citations réapparaissent (formulaires dans editing.tsx).
 * Le mode reste actif en passant d'une fiche à l'autre, jusqu'à « Terminer ».
 * En mode Modifier, la date et le lieu d'un événement, le prénom et le nom se
 * modifient d'un clic sur place (InlineField.tsx) ; des boutons rapides
 * proposent les événements qui manquent ; un formulaire fermé rend le curseur à
 * la commande qui l'avait ouvert.
 */
import { HistoryList } from "../research/HistoryScreen.tsx";
import { HouseholdView } from "../acts/HouseholdView.tsx";
import { looksFinished } from "./finished.ts";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  IconAlertTriangle,
  IconBook2,
  IconCalendarEvent,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconExternalLink,
  IconHome,
  IconLinkOff,
  IconLock,
  IconMapPin,
  IconPencil,
  IconPhoto,
  IconSitemap,
  IconTimeline,
  IconTrash,
  IconPlus,
  IconZoomQuestion,
  IconGitMerge,
} from "@tabler/icons-react";
import { api, canContribute, isLimitedToBranch } from "../api.ts";
import { KnowSomething } from "../contributions/KnowSomething.tsx";
import { MergeDialog } from "./MergeDialog.tsx";
import { ageText, computedAge, dateForInput, dateText, errorText, hasText, t, yearText } from "../i18n.ts";
import { Gauge, type GaugeState } from "./Gauge.tsx";
import { PendingBadge, type Pending } from "./PendingBadge.tsx";
import { FamilyMini } from "./FamilyMini.tsx";
import { UnionMark } from "./FamilyShape.tsx";
import { detachWarning, parentWarning, shownParents } from "./parents.ts";
import { Portrait } from "./Portrait.tsx";
import {
  EventForm,
  IdentityForm,
  NoteForm,
  RelativeForm,
  type Relation,
  LabelsEditor,
  KIND_OF_EVENT,
  actSourceTitle,
  forgetPlaces,
  missingEventTypes,
  nextEventType,
  placeBody,
  usePlaces,
} from "./editing.tsx";
import { InlineField } from "./InlineField.tsx";
import { ActMedia } from "./ActMedia.tsx";
import { CitedImages, PersonDocuments } from "./Documents.tsx";
import { SwipeRow, type SwipeActions } from "./SwipeRow.tsx";
import { useUndoDelete } from "./UndoDelete.tsx";
import { forgetHoverCards } from "./HoverCard.tsx";
import { CitationForm, type CitationTarget } from "../sources/forms.tsx";
import { parseDateInput, suggestSourceTitle, type ComputedAge } from "@stemma84/core";
import { HelpButton } from "../help/HelpButton.tsx";
import { NoteText } from "../notes/NoteText.tsx";
import { UnionKinship } from "../related/UnionKinship.tsx";
import { PersonBirth } from "../related/PersonBirth.tsx";
import { useMarks } from "../related/marks.ts";
import { MilitaryForm, militaryNotes } from "./MilitaryForm.tsx";
import { Mentions, roleName, type Mention, type MentionedPerson } from "../sources/Mentions.tsx";
import { fullName as nameOf } from "../research/PersonPicker.tsx";
import { Conclusions, type Conclusion } from "./Conclusions.tsx";
import { PersonDeeds, type PersonDeed } from "../sources/Deed.tsx";
import { PersonEntourage } from "../research/EntourageScreen.tsx";

interface PersonRef {
  id: string;
  surname: string;
  given: string;
  sex: string;
  years: string;
}
interface Citation {
  id: string;
  sourceId: string;
  quality: number;
  title: string;
  callNumber: string | null;
  repository: string | null;
  url: string | null;
  evidence: string;
  note: string | null;
  transcription: string | null;
  /** Images de l'acte cité. */
  images: { id: string; fileName: string; mimeType: string }[];
}
interface RecordEvent {
  id: string;
  type: string;
  label: string | null;
  date: string | null;
  dateText: string | null;
  time: string | null;
  place: { short: string; full: string } | null;
  placeDetail: string | null;
  map?: { latitude: number; longitude: number; exact: boolean } | null;
  placeDetailGps?: string | null;
  tags?: string[];
  details: string | null;
  /** Âges déclarés dans l'acte (forme enregistrée : « 35y », « ~40y »…). */
  age?: string | null;
  husbandAge?: string | null;
  wifeAge?: string | null;
  /** Âge de la personne, ou des époux : déclaré et calculé d'après la naissance. */
  ages?: EventAge[];
  notes: string | null;
  /** Témoins, parrain, marraine… qui ont leur fiche dans l'arbre. */
  participants?: Mention[];
  researchState: string;
  isPrivate: boolean;
  state: GaugeState;
  /** Ce qui manque pour que l'événement soit complet. */
  gaps?: string[];
  citations: Citation[];
}
interface EventAge {
  role: "person" | "husband" | "wife";
  personId: string | null;
  stated: string | null;
  computed: ComputedAge | null;
  disagrees: boolean;
}

/** Actes trouvés, avec image et permalien, dont la recherche est restée ouverte : à terminer d'un clic. */
function FinishEvents({ events, onDone }: { events: RecordEvent[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  if (events.length === 0) return null;
  const finish = async (list: RecordEvent[]) => {
    setBusy(true);
    try {
      for (const e of list) await api("PATCH", `/api/events/${e.id}`, { researchState: "done" });
    } catch (e) {
      alert(errorText(e));
    }
    setBusy(false);
    onDone();
  };
  return (
    <div className="estimated-birth finish-events">
      <span>{t("record.finish.intro")}</span>
      {events.map((e) => {
        const name = [eventName(e.type, e.label), e.date && dateText(e.date, false)].filter(Boolean).join(" · ");
        return (
          <button key={e.id} type="button" className="secondary small" disabled={busy} onClick={() => void finish([e])} title={t("record.finish.hint")}>
            <IconCheck size={14} aria-hidden="true" /> {name}
          </button>
        );
      })}
      {events.length > 1 && (
        <button type="button" className="link" disabled={busy} onClick={() => void finish(events)}>
          {t("record.finish.all")}
        </button>
      )}
    </div>
  );
}

/** Âges d'un événement dans son détail : écrit dans l'acte, calculé, et l'écart s'il y en a un. */
function EventAges({ ages }: { ages: EventAge[] }) {
  if (ages.length === 0) return null;
  return (
    <ul className="event-ages">
      {ages.map((a) => (
        <li key={a.role}>
          {a.role !== "person" && <strong>{t(`age.${a.role}`)} : </strong>}
          {a.stated && (
            <span>
              {t("age.stated")} : {ageText(a.stated)}
            </span>
          )}
          {a.stated && a.computed && " · "}
          {a.computed && (
            <span className="hint" title={t("age.computedHint")}>
              {t("age.computed")} : {computedAge(a.computed)}
            </span>
          )}
          {a.disagrees && (
            <span className="age-warning" role="note">
              <IconAlertTriangle size={14} aria-hidden="true" /> {t("age.disagrees", { computed: computedAge(a.computed) })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** « Naissance estimée vers 1837, d'après l'âge au décès (52 ans) », et en mode Modifier de quoi l'enregistrer. */
function EstimatedBirth({ estimate, canSave, onSave }: { estimate: NonNullable<PersonRecordData["estimatedBirth"]>; canSave: boolean; onSave: () => void }) {
  return (
    <p className="estimated-birth">
      <span>
        <strong>{t("age.estimatedBirth")} :</strong> {dateText(estimate.date.replace(/^CAL /, "ABT "), false)}
        <span className="hint">
          {" "}
          {t("age.estimatedFrom", { event: eventName(estimate.eventType, null).toLowerCase(), date: dateText(estimate.eventDate, false) ?? "", age: ageText(estimate.age) })}
        </span>
      </span>
      {canSave && (
        <button type="button" className="add-button small" onClick={onSave}>
          <IconPlus size={14} /> {t("age.saveBirth")}
        </button>
      )}
    </p>
  );
}

interface Note {
  id: string;
  title: string | null;
  text: string;
}
export interface PersonRecordData {
  id: string;
  sex: string;
  /** Naissance déduite de l'âge écrit dans un acte (aucune naissance ni baptême daté). */
  estimatedBirth?: { date: string; eventId: string; eventType: string; eventDate: string; age: string } | null;
  occupations: string[];
  title: string | null;
  sosa: number | null;
  isPrivate: boolean;
  isComplete: boolean;
  tags?: string[];
  labels: Record<"diedForFrance" | "fatherUnfindable" | "motherUnfindable" | "noDescendants" | "noUnion" | "isSecondary" | "isMarked", boolean>;
  names: { given: string; surname: string; nickname: string | null; kind: string }[];
  years: string;
  gauge: GaugeState[];
  events: RecordEvent[];
  citations: Citation[];
  /** Actes d'autres personnes où celle-ci est nommée (témoin, parrain, déclarant…). */
  mentions?: {
    id: string;
    role: string;
    note: string | null;
    eventType: string;
    eventLabel: string | null;
    dateText: string | null;
    people: MentionedPerson[];
    sources: { id: string; title: string }[];
  }[];
  parents: { familyId: string; relation: string; father: PersonRef | null; mother: PersonRef | null; siblings: PersonRef[]; rank?: number }[];
  unions: { familyId: string; kind: string; partner: PersonRef | null; events: RecordEvent[]; children: PersonRef[]; notes: Note[]; citations: Citation[]; /** Rien dedans : elle peut être supprimée. */ empty: boolean }[];
  notes: Note[];
  pending: Pending;
  /** Média de la photo, ou null. */
  portraitId: string | null;
  research: { id: string; eventType: string | null; expectedDate: string | null; whereToSearch: string | null; url: string | null; status: string; notes: string | null }[];
  conclusions?: Conclusion[];
  deeds?: PersonDeed[];
  /** Actes avec image liés à la personne (bouton « Documents »). */
  documentCount?: number;
}

/** « Naissance », ou le libellé d'un événement « autre » (« Recensement de 1851 »). */
export function eventName(type: string, label: string | null): string {
  if (label && (type === "EVEN" || type === "FACT")) return label;
  // Profession : le métier lui-même, précédé du mot « Profession ».
  if (label && type === "OCCU") return `${t("event.OCCU")} : ${label}`;
  const key = `event.${type}`;
  const name = hasText(key) ? t(key) : type;
  return label ? `${name} (${label})` : name;
}

/** Ce qui est en cours de modification : l'identité, un événement, une note… (« new » pour un ajout). */
type Editing =
  | { kind: "identity" }
  | { kind: "event"; id: string; owner: Owner; type?: string; chooseType?: boolean }
  | { kind: "note"; id: string; owner: Owner }
  | { kind: "military" }
  | { kind: "relative"; relation: Relation; familyId?: string }
  | { kind: "citation"; id: string; target: string }
  | null;

/** Type de source habituel derrière un événement : registres paroissiaux pour les baptêmes et sépultures… */
type Owner = { personId: string } | { familyId: string };

interface Props {
  id: string;
  onOpen: (id: string) => void;
  /** Propriétaires et éditeurs ; les lecteurs ne font que consulter la fiche. */
  canEdit: boolean;
  /** Après un changement : la liste relit les noms, les années et les jauges. */
  onChanged: () => void;
  onDeleted: () => void;
  /** Ouvre une source dans l'écran Sources. */
  onOpenSource?: (id: string) => void;
  /** Ouvre l'arbre complet centré sur la personne (bouton « Arbre complet » ou touche A). */
  onOpenTree?: (id: string) => void;
  /** Ouvre la chronologie filtrée sur cette personne. */
  onOpenChronology?: (id: string) => void;
  /** Ouvrir directement en mode Modifier. */
  startEditing?: boolean;
}

/** Le mode Modifier suit l'éditeur d'une fiche à l'autre, le temps de la session du navigateur. */
const EDIT_MODE_KEY = "stemma84.editMode";
const rememberedEditMode = () => {
  try {
    return sessionStorage.getItem(EDIT_MODE_KEY) === "1";
  } catch {
    return false;
  }
};
const rememberEditMode = (on: boolean) => {
  try {
    sessionStorage.setItem(EDIT_MODE_KEY, on ? "1" : "0");
  } catch {
    // Stockage refusé : le mode vaut pour cette fiche seulement.
  }
};

export function PersonRecord({ id, onOpen, canEdit, onChanged, onDeleted, onOpenSource, onOpenTree, onOpenChronology, startEditing }: Props) {
  const [record, setRecord] = useState<PersonRecordData | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [merging, setMerging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [version, setVersion] = useState(0);
  /** Mode « Modifier » : les commandes de saisie ne sont montrées qu'à ce moment-là ; il reste actif en passant à un proche. */
  const [editMode, setEditModeState] = useState(() => Boolean(startEditing) || rememberedEditMode());
  const setEditMode = (on: boolean) => {
    setEditModeState(on);
    rememberEditMode(on);
  };
  /** Événements dépliés (identifiants). */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  /** Après « Enregistrer et ajouter » : un nouveau formulaire vierge (nouvelle clé). */
  const [round, setRound] = useState(0);
  /** Commande à qui rendre le curseur quand le formulaire se ferme (data-focus). */
  const returnFocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const placeListId = useId();
  const places = usePlaces();
  const marks = useMarks(version);

  useEffect(() => {
    setError("");
    api<PersonRecordData>("GET", `/api/persons/${id}`)
      .then(setRecord)
      .catch((e) => setError(errorText(e)));
  }, [id, version]);
  // Autre personne : sans formulaire ouvert ni événement déplié ; le mode Modifier, lui, est gardé.
  useEffect(() => {
    setRecord(null);
    setEditing(null);
    setExpanded(new Set());
    if (startEditing) setEditMode(true);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Formulaire fermé : le curseur revient sur la commande qui l'avait ouvert (ou la ligne de l'événement).
  useEffect(() => {
    if (editing !== null || !returnFocus.current || !record) return;
    const target = root.current?.querySelector<HTMLElement>(`[data-focus="${CSS.escape(returnFocus.current)}"]`);
    if (target) {
      target.focus();
      returnFocus.current = null;
    }
  }, [editing, record]);

  // Touche A : l'arbre de la personne, sauf pendant la frappe dans un champ.
  useEffect(() => {
    if (!onOpenTree) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "a" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      onOpenTree(id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, onOpenTree]);

  /** Commandes de saisie visibles : droit de modifier et mode « Modifier » actif. */
  const changing = canEdit && editMode;
  /** Fiche relue après une modification, sans toucher au formulaire ouvert. */
  const refresh = () => {
    forgetHoverCards();
    setVersion((v) => v + 1);
    onChanged();
  };
  const saved = () => {
    setEditing(null);
    refresh();
  };
  const cancel = () => setEditing(null);
  /** Suppressions par glissement : masquées tout de suite, annulables quelques secondes. */
  const undoable = useUndoDelete(refresh);
  const hidden = undoable.hiddenId;
  // Autre fiche : la suppression en attente part sans attendre.
  useEffect(() => undoable.commit, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Glissement sur tablette et téléphone : « Modifier » et « Supprimer », sans passer par le mode Modifier. */
  const swipe = (onEdit: () => void, url: string, itemId: string, message: string): SwipeActions | null =>
    canEdit && !editing ? { onEdit, onDelete: () => undoable.remove({ id: itemId, url, message }) } : null;
  /** Ouvre un formulaire en retenant la commande à qui rendre le curseur. */
  const open = (next: Exclude<Editing, null>, focusKey: string) => {
    returnFocus.current = focusKey;
    setEditing(next);
  };
  const toggle = (eventId: string) =>
    setExpanded((old) => {
      const next = new Set(old);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  const isEditing = (kind: "event" | "note", itemId: string) => editing?.kind === kind && editing.id === itemId;
  const editButton = (onClick: () => void, label = t("edit.edit"), focusKey?: string) =>
    changing && !editing ? (
      <button className="icon-button" onClick={onClick} title={label} aria-label={label} data-focus={focusKey}>
        <IconPencil size={16} />
      </button>
    ) : null;
  const addButton = (label: string, onClick: () => void, focusKey?: string) =>
    changing && !editing ? (
      <button className="add-button" onClick={onClick} data-focus={focusKey}>
        <IconPlus size={16} /> {label}
      </button>
    ) : null;
  /** Citations d'un événement, d'une personne ou d'un couple, avec leurs formulaires et le bouton « Citer une source ». */
  const citationsOf = (list: Citation[], target: CitationTarget, people: { surname: string; given?: string }[], eventType: string | null, addLabel: string) => {
    const key = JSON.stringify(target);
    const docKey = `doc.${eventType}`;
    const eventKey = `event.${eventType}`;
    const label = eventType && hasText(docKey) ? t(docKey) : eventType && hasText(eventKey) ? t(eventKey) : "";
    const suggestedTitle = label ? suggestSourceTitle(label, people) : "";
    const surnames = people.map((p) => p.surname);
    return (
      <>
        {list.some((c) => c.id !== hidden) && (
          <Citations
            citations={list.filter((c) => c.id !== hidden)}
            swipe={(c) => swipe(() => open({ kind: "citation", id: c.id, target: key }, `cite-${c.id}`), `/api/citations/${c.id}`, c.id, t("undo.citation"))}
            onOpenSource={onOpenSource}
            // Un événement montre déjà les images de ses actes (ActMedia).
            images={"eventId" in target ? undefined : (c) => <CitedImages citation={c} canEdit={canEdit} onChanged={refresh} />}
            renderEdit={(c) =>
              editing?.kind === "citation" && editing.id === c.id ? (
                <CitationForm target={target} citation={c} suggestedTitle="" suggestedKind="" onOpenSource={onOpenSource} onSaved={saved} onCancel={cancel} />
              ) : null
            }
            editButton={(c) => editButton(() => open({ kind: "citation", id: c.id, target: key }, `cite-${c.id}`), t("cite.edit"), `cite-${c.id}`)}
          />
        )}
        {editing?.kind === "citation" && editing.id === "new" && editing.target === key ? (
          <CitationForm
            target={target}
            citation={null}
            suggestedTitle={suggestedTitle}
            suggestedKind={(eventType && KIND_OF_EVENT[eventType]) ?? "civil"}
            people={surnames}
            onSaved={saved}
            onCancel={cancel}
          />
        ) : (
          changing &&
          !editing && (
            <button className="add-button small" data-focus={`cite-new-${key}`} onClick={() => open({ kind: "citation", id: "new", target: key }, `cite-new-${key}`)}>
              <IconPlus size={14} /> {addLabel}
            </button>
          )
        )}
      </>
    );
  };
  /** « + Source » sur la ligne d'un événement sans source : déplie et ouvre la citation. */
  const citeOn = (eventId: string) => {
    setExpanded((old) => new Set(old).add(eventId));
    open({ kind: "citation", id: "new", target: JSON.stringify({ eventId }) }, `event-${eventId}`);
  };
  /** Modification sur place de la date ou du lieu d'un événement (sans ouvrir le formulaire). */
  const inlineOf = (e: RecordEvent): InlineHandlers => ({
    listId: placeListId,
    saveDate: (date) => api("PATCH", `/api/events/${e.id}`, { date }).then(refresh),
    savePlace: (place) =>
      api("PATCH", `/api/events/${e.id}`, placeBody(places, place)).then(() => {
        forgetPlaces();
        refresh();
      }),
    cite: editing ? null : () => citeOn(e.id),
  });

  /**
   * Événements en lignes compactes, dépliables ; le formulaire remplace la ligne pendant la saisie.
   * En mode Modifier, des boutons rapides en tête proposent ce qui manque (« + Décès »…).
   */
  const eventsOf = (list: RecordEvent[], owner: Owner, people: { surname: string; given?: string }[] = []) => {
    const ownerKey = JSON.stringify(owner);
    const isFamily = "familyId" in owner;
    const present = list.map((e) => e.type);
    const newHere = editing?.kind === "event" && editing.id === "new" && JSON.stringify(editing.owner) === ownerKey;
    const quick = (type: string | undefined, label: string, focusKey: string, chooseType = false) =>
      changing &&
      !editing && (
        <button key={focusKey} className="add-button quick" data-focus={focusKey} onClick={() => open({ kind: "event", id: "new", owner, type, chooseType }, focusKey)}>
          <IconPlus size={14} /> {label}
        </button>
      );
    return (
      <>
        {changing && !editing && (
          <div className="quick-adds">
            {missingEventTypes(present, isFamily).map((type) => quick(type, eventName(type, null), `add-${type}-${ownerKey}`))}
            {!isFamily && quick("OCCU", t("edit.quickOccupation"), `add-OCCU-${ownerKey}`)}
            {quick(nextEventType(present, isFamily), t("edit.addOther"), `add-other-${ownerKey}`, true)}
          </div>
        )}
        {newHere && (
          <EventForm
            key={round}
            owner={owner}
            event={null}
            initialType={editing.type}
            chooseType={editing.chooseType}
            people={people}
            onSaved={saved}
            onSavedAndNext={() => {
              refresh();
              setRound((r) => r + 1);
              setEditing({ kind: "event", id: "new", owner, type: nextEventType(present, isFamily), chooseType: true });
            }}
            onCancel={cancel}
          />
        )}
        {list.some((e) => e.id !== hidden) && (
          <ol className="event-rows">
            {list
              .filter((e) => e.id !== hidden)
              .map((e) => ({ ...e, citations: e.citations.filter((c) => c.id !== hidden) }))
              .map((e) =>
              isEditing("event", e.id) ? (
                <li key={e.id} className="event-row editing">
                  <EventForm owner={owner} event={e} people={people} onSaved={saved} onCancel={cancel} />
                </li>
              ) : (
                <EventRow
                  key={e.id}
                  event={e}
                  onOpenPerson={onOpen}
                  open={expanded.has(e.id)}
                  onToggle={() => toggle(e.id)}
                  mentions={
                    <Mentions
                      mentions={e.participants ?? []}
                      targets={[{ eventId: e.id, label: eventName(e.type, e.label) }]}
                      sourceId={e.citations.find((c) => c.transcription)?.sourceId}
                      canEdit={changing && !editing}
                      onOpenPerson={onOpen}
                      onChanged={refresh}
                    />
                  }
                  canDeleteHousehold={changing && !editing && !isLimitedToBranch()}
                  inline={changing ? inlineOf(e) : null}
                  swipe={swipe(() => open({ kind: "event", id: e.id, owner }, `event-${e.id}`), `/api/events/${e.id}`, e.id, t("undo.event"))}
                  media={
                    <ActMedia
                      eventId={e.id}
                      sources={e.citations}
                      canAdd={changing && !editing}
                      canEdit={canEdit}
                      newSourceTitle={actSourceTitle(e.type, people) || eventName(e.type, e.label)}
                      newSourceKind={KIND_OF_EVENT[e.type] ?? "civil"}
                      documentDate={dateForInput(e.date)}
                      onChanged={refresh}
                    />
                  }
                  editButton={editButton(() => open({ kind: "event", id: e.id, owner }, `event-${e.id}`), t("record.editEvent"))}
                  citations={
                    e.citations.length === 0 && !changing ? (
                      <p className="hint">{t("record.noSource")}</p>
                    ) : (
                      citationsOf(e.citations, { eventId: e.id }, people, e.type, t("cite.add"))
                    )
                  }
                />
              ),
            )}
          </ol>
        )}
      </>
    );
  };
  const notesOf = (list: Note[], owner: Owner) => (
    <>
      {list.filter((n) => n.id !== hidden).map((n) =>
        isEditing("note", n.id) ? (
          <NoteForm key={n.id} owner={owner} note={n} onSaved={saved} onCancel={cancel} />
        ) : (
          <NoteBlock
            key={n.id}
            note={n}
            swipe={swipe(() => open({ kind: "note", id: n.id, owner }, `note-${n.id}`), `/api/notes/${n.id}`, n.id, t("undo.note"))}
            editButton={editButton(() => open({ kind: "note", id: n.id, owner }, `note-${n.id}`), t("edit.edit"), `note-${n.id}`)} />
        ),
      )}
      {editing?.kind === "note" && editing.id === "new" && JSON.stringify(editing.owner) === JSON.stringify(owner) && (
        <NoteForm owner={owner} note={null} onSaved={saved} onCancel={cancel} />
      )}
    </>
  );

  if (error) return <p className="error">{error}</p>;
  if (!record) return <p className="hint">{t("record.loading")}</p>;
  const self: Owner = { personId: record.id };
  /** Notes « Service militaire » et « Description physique » (registre matricule), montrées à part. */
  const military = militaryNotes(record.notes);

  const main = record.names[0] ?? { given: "", surname: "" };
  const fullName = `${main.given} ${main.surname}`.trim();
  const childName = fullName || t("people.unknownName");
  const parentCouples = shownParents(record.parents, changing);
  /** Bouton qui ouvre le formulaire pour relier un proche, et le formulaire lui-même là où il a été ouvert. */
  const linkHere = (relation: Relation, label: string, familyId?: string, child?: { surname: string; parents: string }) => {
    const focusKey = `link-${relation}-${familyId ?? ""}`;
    return editing?.kind === "relative" && editing.relation === relation && editing.familyId === familyId ? (
      <RelativeForm
        key={round}
        baseId={record.id}
        baseName={child?.parents ?? fullName}
        baseSurname={child?.surname ?? main.surname}
        baseSex={record.sex}
        relation={relation}
        familyId={familyId}
        onSaved={saved}
        onSavedAndNext={() => {
          refresh();
          setRound((r) => r + 1);
        }}
        onCancel={cancel}
      />
    ) : (
      addButton(label, () => open({ kind: "relative", relation, familyId }, focusKey), focusKey)
    );
  };
  /** Nouvel enfant d'une union : le nom du père est proposé, et le titre nomme les deux parents. */
  const childOf = (partner: PersonRef | null) => {
    const father = record.sex !== "M" && partner?.sex === "M" ? partner : null;
    return {
      surname: father ? father.surname : main.surname,
      parents: partner ? `${fullName} et ${`${partner.given} ${partner.surname}`.trim()}` : fullName,
    };
  };
  const unlinkFrom = (familyId: string, personId: string, warning: string) => {
    if (!confirm(warning)) return;
    api("POST", `/api/families/${familyId}/unlink`, { personId })
      .then(saved)
      .catch((e) => alert(errorText(e)));
  };
  const unlinkButton = (familyId: string, person: PersonRef, warning?: string) =>
    changing && !editing ? (
      <button
        className="icon-button unlink"
        title={t("link.unlink")}
        aria-label={`${t("link.unlink")} : ${person.given} ${person.surname}`}
        onClick={() => unlinkFrom(familyId, person.id, warning ?? t("link.confirmUnlink", { name: `${person.given} ${person.surname}`.trim() }))}
      >
        <IconLinkOff size={15} />
      </button>
    ) : null;
  const changeKind = (familyId: string, kind: string) =>
    api("PATCH", `/api/families/${familyId}`, { kind })
      .then(saved)
      .catch((e) => alert(errorText(e)));
  /** Supprime une union vide, après confirmation ; le serveur revérifie qu'elle l'est. */
  const removeUnion = (familyId: string) => {
    if (!confirm(t("link.confirmDeleteUnion"))) return;
    api("DELETE", `/api/families/${familyId}`)
      .then(saved)
      .catch((e) => alert(errorText(e)));
  };
  const otherNames = record.names.slice(1);
  const initials = `${main.given.charAt(0)}${main.surname.charAt(0)}`.toUpperCase() || "?";
  const chips: string[] = [
    ...(record.sosa ? [t("record.sosa", { value: record.sosa })] : []),
    ...(Object.keys(record.labels) as (keyof typeof record.labels)[]).filter((k) => record.labels[k]).map((k) => t(`record.label.${k}`)),
    ...(record.isComplete ? [t("record.label.isComplete")] : []),
    ...(marks.fromRelated.has(record.id) ? [t("related.fromRelated")] : []),
    ...((marks.repeats[record.id] ?? 0) > 1 ? [t("related.repeated", { n: marks.repeats[record.id]! })] : []),
    ...(record.tags ?? []),
  ];
  /** Un proche : lien vers sa fiche et, en mode Modifier, le bouton pour le retirer de la famille. */
  const relative = (person: PersonRef, familyId: string, surnameOf?: string, warning?: string) => (
    <span className="relative">
      <PersonLink person={person} onOpen={onOpen} hideSurname={surnameOf} />
      {unlinkButton(familyId, person, warning)}
    </span>
  );
  /** Liste indentée « → Prénom (années) » des enfants ou des frères et sœurs. */
  const kinList = (people: PersonRef[], familyId: string) =>
    people.length > 0 && (
      <ul className="kin-list">
        {people.map((p) => (
          <li key={p.id}>
            <span className="kin-arrow" aria-hidden="true">
              →
            </span>
            {relative(p, familyId, main.surname)}
          </li>
        ))}
      </ul>
    );
  /** Prénom et nom modifiables d'un clic ; il faut garder l'un des deux. */
  const saveName = (field: "given" | "surname") => (value: string) => api("PATCH", `/api/persons/${record.id}`, { [field]: value }).then(refresh);
  const nameRequired = (other: string) => (text: string) => (text.trim() || other.trim() ? null : t("edit.nameRequired"));
  /** Supprime la fiche affichée, après confirmation ; l'historique permet d'annuler. */
  const removePerson = () => {
    if (!confirm(t("edit.confirmDeletePerson", { name: fullName || t("people.unknownName") }))) return;
    setDeleting(true);
    api("DELETE", `/api/persons/${record.id}`)
      .then(() => {
        forgetHoverCards();
        onDeleted();
      })
      .catch((e) => alert(errorText(e)))
      .finally(() => setDeleting(false));
  };
  // Terminer ferme le mode Modifier ; tant qu'un formulaire est ouvert, il faut d'abord l'enregistrer ou l'annuler.
  const modeButton = canEdit ? (
    editMode ? (
      <button
        className="primary mode-button"
        onClick={() => setEditMode(false)}
        disabled={editing !== null}
        title={editing !== null ? t("record.closeFormFirst") : t("record.doneHint")}
      >
        <IconCheck size={16} /> {t("record.done")}
      </button>
    ) : (
      <button className="secondary mode-button" onClick={() => setEditMode(true)} title={t("record.editHint")}>
        <IconPencil size={16} /> {t("record.edit")}
      </button>
    )
  ) : null;

  return (
    <div ref={root} className={`record person-record${changing ? " editing-mode" : ""}`}>
      {changing && (
        <datalist id={placeListId}>
          {places.map((p) => (
            <option key={p.id} value={p.short}>
              {p.full}
            </option>
          ))}
        </datalist>
      )}
      <div className="record-head">
        <Portrait name={fullName} personId={record.id} portraitId={record.portraitId} initials={initials} sex={record.sex} changing={changing} onChanged={saved} />
        <div className="record-identity">
          <h1>
            {changing && editing?.kind !== "identity" ? (
              <>
                <InlineField
                  value={main.given}
                  display={main.given}
                  label={t("edit.given")}
                  placeholder={t("inline.given")}
                  onSave={saveName("given")}
                  validate={nameRequired(main.surname)}
                />{" "}
                <InlineField
                  className="surname"
                  value={main.surname}
                  display={main.surname}
                  label={t("edit.surname")}
                  placeholder={t("inline.surname")}
                  onSave={saveName("surname")}
                  validate={nameRequired(main.given)}
                />
              </>
            ) : (
              <>
                {main.given} <span className="surname">{main.surname || t("people.unknownName")}</span>
              </>
            )}{" "}
            <PendingBadge pending={record.pending} large />
            {editing?.kind !== "identity" && editButton(() => open({ kind: "identity" }, "identity"), t("record.editIdentity"), "identity")}
            <HelpButton topic="person" />
          </h1>
          <div className="hint">
            {[yearText(record.years), record.title, record.occupations.join(", ")].filter(Boolean).join(" · ")}
            {record.isPrivate && (
              <span className="inline-flag">
                <IconLock size={14} /> {t("people.private")}
              </span>
            )}
          </div>
          {otherNames.length > 0 && (
            <div className="hint">
              {t("record.otherNames")} : {otherNames.map((n) => `${n.given} ${n.surname}`.trim()).join(", ")}
            </div>
          )}
          {changing ? (
            <LabelsEditor personId={record.id} labels={record.labels} isComplete={record.isComplete} isPrivate={record.isPrivate} tags={record.tags ?? []} onSaved={refresh} />
          ) : chips.length > 0 && (
            <div className="chips">
              {chips.map((c) => (
                <span key={c} className="chip">
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="record-tools">
          <Gauge states={record.gauge} />
          {onOpenTree && (
            <button className="secondary mode-button" onClick={() => onOpenTree(record.id)} title={t("record.treeHint")} aria-keyshortcuts="A">
              <IconSitemap size={16} /> {t("record.tree")}
            </button>
          )}
          {(record.documentCount ?? 0) > 0 && <PersonDocuments key={record.id} personId={record.id} count={record.documentCount!} canEdit={canEdit} onChanged={refresh} />}
          {onOpenChronology && (
            <button className="secondary mode-button" onClick={() => onOpenChronology(record.id)} title={t("chrono.show")}>
              <IconTimeline size={16} /> {t("nav.chronology")}
            </button>
          )}
          {canContribute() && <KnowSomething key={record.id} person={{ id: record.id, name: fullName }} />}
          {canEdit && editMode && !isLimitedToBranch() && (
            <button className="secondary mode-button" onClick={() => setMerging(true)} disabled={editing !== null} title={t("merge.openHint")}>
              <IconGitMerge size={16} /> {t("merge.open")}
            </button>
          )}
          {changing && (
            <button className="secondary danger mode-button" onClick={removePerson} disabled={editing !== null || deleting} title={editing !== null ? t("record.closeFormFirst") : t("edit.deletePerson")}>
              <IconTrash size={16} /> {t("edit.delete")}
            </button>
          )}
          {modeButton}
        </div>
      </div>
      {merging && (
        <MergeDialog
          personId={record.id}
          onClose={() => setMerging(false)}
          onMerged={(kept) => {
            setMerging(false);
            onChanged();
            if (kept === record.id) refresh();
            else onOpen(kept);
          }}
        />
      )}
      {editing?.kind === "identity" && (
        <IdentityForm
          person={{ ...record, given: main.given, surname: main.surname, nickname: record.names[0]?.nickname ?? null }}
          onSaved={saved}
          onCancel={cancel}
        />
      )}
      {record.research.length > 0 && (
        <section className="record-research" aria-labelledby="record-research-title">
          <h2 id="record-research-title">
            <IconZoomQuestion size={16} aria-hidden="true" /> {t("record.research")}
          </h2>
          <ul className="plain-list">
            {record.research.map((r) => (
              <li key={r.id}>
                <span className={`chip task-${r.status}`}>{t(`record.task.${r.status}` as "record.task.todo")}</span>{" "}
                {[r.eventType && eventName(r.eventType, null), r.expectedDate && dateText(r.expectedDate, false), r.whereToSearch].filter(Boolean).join(" · ")}
                {r.notes && <NoteText text={r.notes} />}
                {r.url && <ExternalLink url={r.url} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Conclusions key={record.id} personId={record.id} list={record.conclusions ?? []} canEdit={changing} onChanged={refresh} onOpenSource={onOpenSource} />
      <PersonEntourage personId={record.id} onOpenPerson={onOpen} />

      <div className="record-body">
        <div className="record-col">
          <Section title={t("record.events")}>
            {record.estimatedBirth && (
              <EstimatedBirth
                estimate={record.estimatedBirth}
                canSave={changing && !editing}
                onSave={() => void api("POST", "/api/events", { personId: record.id, type: "BIRT", date: record.estimatedBirth!.date }).then(refresh, (e) => alert(errorText(e)))}
              />
            )}
            {canEdit && <FinishEvents events={[...record.events, ...record.unions.flatMap((u) => u.events)].filter(looksFinished)} onDone={refresh} />}
            {record.events.length === 0 && !record.estimatedBirth && <p className="hint">{t("record.noEvents")}</p>}
            {eventsOf(record.events, self, [main])}
          </Section>

          {(record.citations.length > 0 || changing) && (
            <Section title={t("record.sources")}>
              {citationsOf(record.citations, { personId: record.id }, [main], null, t("cite.addPerson"))}
            </Section>
          )}

          {(record.deeds?.length ?? 0) > 0 && (
            <Section title={t("deed.ofPerson")}>
              <PersonDeeds list={record.deeds!} onOpenSource={onOpenSource} />
            </Section>
          )}

          {(military.service || military.physical || changing) && (
            <Section title={t("military.section")}>
              {editing?.kind === "military" ? (
                <MilitaryForm personId={record.id} notes={record.notes} hasServiceEvent={record.events.some((e) => e.type === "MILI")} onSaved={saved} onCancel={cancel} />
              ) : (
                <>
                  {[military.service, military.physical].map(
                    (n) =>
                      n &&
                      n.id !== hidden && (
                        <NoteBlock
                          key={n.id}
                          note={n}
                          swipe={swipe(() => open({ kind: "military" }, "military"), `/api/notes/${n.id}`, n.id, t("undo.note"))}
                          editButton={editButton(() => open({ kind: "military" }, "military"), t("edit.edit"), "military")}
                        />
                      ),
                  )}
                  {addButton(military.service || military.physical ? t("military.edit") : t("military.add"), () => open({ kind: "military" }, "military"), "military")}
                </>
              )}
            </Section>
          )}

          {(military.others.length > 0 || changing) && (
            <Section title={t("record.notes")}>
              {notesOf(military.others, self)}
              {addButton(t("edit.addNote"), () => open({ kind: "note", id: "new", owner: self }, "note-new-self"), "note-new-self")}
            </Section>
          )}

        </div>

        <div className="record-col record-family">
          {(record.mentions ?? []).length > 0 && (
            <Section title={t("mention.elsewhere")}>
              <ul className="plain-list mentions">
                {record.mentions!.map((m) => (
                  <li key={m.id}>
                    <strong>{roleName(m.role)}</strong>
                    {m.note && <span className="hint"> ({m.note})</span>} — {eventName(m.eventType, m.eventLabel)}
                    {m.dateText && <span className="hint"> · {m.dateText}</span>}
                    {" — "}
                    {m.people.map((p, i) => (
                      <span key={p.id}>
                        {i > 0 && ` ${t("common.and")} `}
                        <button type="button" className="link" onClick={() => onOpen(p.id)}>
                          {nameOf(p)}
                        </button>
                      </span>
                    ))}
                    {m.sources.map((s) => (
                      <div key={s.id} className="hint">
                        <IconBook2 size={14} aria-hidden="true" />{" "}
                        {onOpenSource ? (
                          <button type="button" className="link" onClick={() => onOpenSource(s.id)}>
                            {s.title}
                          </button>
                        ) : (
                          s.title
                        )}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title={t("record.parents")}>
            {parentCouples.length === 0 ? (
              <>
                <p className="hint">{t("record.noParents")}</p>
                {changing && (
                  <div className="link-buttons">
                    {linkHere("father", t("link.father"))}
                    {linkHere("mother", t("link.mother"))}
                    {linkHere("sibling", t("link.sibling"))}
                  </div>
                )}
              </>
            ) : (
              parentCouples.map((f) => (
                <div key={f.familyId} className="kin-family">
                  {f.relation !== "biological" && f.relation !== "unknown" && hasText(`record.relation.${f.relation}`) && (
                    <span className="chip">{t(`record.relation.${f.relation}` as "record.relation.adopted")}</span>
                  )}
                  <dl className="kin-parents">
                    <dt>{t("record.father")}</dt>
                    <dd>{f.father ? relative(f.father, f.familyId, undefined, parentWarning(f.father, childName, f.siblings.length)) : changing ? linkHere("father", t("link.father"), f.familyId) : <span className="hint">—</span>}</dd>
                    <dt>{t("record.mother")}</dt>
                    <dd>{f.mother ? relative(f.mother, f.familyId, undefined, parentWarning(f.mother, childName, f.siblings.length)) : changing ? linkHere("mother", t("link.mother"), f.familyId) : <span className="hint">—</span>}</dd>
                  </dl>
                  {changing && !editing && (
                    <button type="button" className="add-button small detach-parents" title={t("link.detachHint")} onClick={() => unlinkFrom(f.familyId, record.id, detachWarning(f, childName))}>
                      <IconLinkOff size={14} aria-hidden="true" /> {t("link.detach")}
                    </button>
                  )}
                  <UnionKinship familyId={f.familyId} marks={marks} onOpen={onOpen} />
                  {f.siblings.length > 0 && <PersonBirth personId={record.id} siblings={f.siblings} version={version} changing={changing && !editing} onOpen={onOpen} onChanged={refresh} />}
                  {(f.siblings.length > 0 || changing) && (
                    <>
                      <h3 className="kin-title">{t("record.siblings")}</h3>
                      {kinList(f.siblings, f.familyId)}
                      {linkHere("sibling", t("link.sibling"), f.familyId)}
                    </>
                  )}
                </div>
              ))
            )}
          </Section>

          {(record.unions.length > 0 || changing) && (
            <Section title={t("record.unions")}>
              {record.unions.map((u) => (
                <div key={u.familyId} className="kin-family">
                  <div className="union-line">
                    <UnionMark />
                    {u.partner ? (
                      relative(u.partner, u.familyId)
                    ) : changing ? (
                      linkHere("partner", t("link.partnerHere"), u.familyId)
                    ) : (
                      <span className="hint">{t("record.unknownPartner")}</span>
                    )}
                    {changing && !editing ? (
                      <select className="kind-select" value={u.kind} onChange={(e) => void changeKind(u.familyId, e.target.value)} aria-label={t("link.unionKind")}>
                        {(["married", "unmarried", "unknown"] as const).map((k) => (
                          <option key={k} value={k}>
                            {t(`record.union.${k}`)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="union-kind">{t(`record.union.${u.kind}` as "record.union.married")}</span>
                    )}
                    <UnionKinship familyId={u.familyId} marks={marks} onOpen={onOpen} />
                  </div>
                  <div className="union-body">
                    {eventsOf(u.events, { familyId: u.familyId }, u.partner ? [main, u.partner] : [main])}
                    {/* Un seul événement (le mariage, le PACS…) : c'est lui que la source prouve ; sinon, le couple. */}
                    {changing && !editing && u.events.length === 1 && (
                      <button className="add-button small" data-focus={`union-source-${u.familyId}`} onClick={() => citeOn(u.events[0]!.id)}>
                        <IconPlus size={14} /> {t("cite.addUnion")}
                      </button>
                    )}
                    {(u.citations.length > 0 || (changing && u.events.length !== 1)) &&
                      citationsOf(u.citations, { familyId: u.familyId }, u.partner ? [main, u.partner] : [main], "MARR", t(u.events.length === 1 ? "cite.addCouple" : "cite.addUnion"))}
                    {(u.children.length > 0 || changing) && (
                      <>
                        <h3 className="kin-title">{t("record.children")}</h3>
                        {kinList(u.children, u.familyId)}
                        {linkHere("child", t("link.child"), u.familyId, childOf(u.partner))}
                      </>
                    )}
                    {notesOf(u.notes, { familyId: u.familyId })}
                    {addButton(t("edit.addNote"), () => open({ kind: "note", id: "new", owner: { familyId: u.familyId } }, `note-new-${u.familyId}`), `note-new-${u.familyId}`)}
                    {changing && !editing && u.empty && (
                      <div>
                        <button type="button" className="add-button small delete-union" title={t("link.deleteUnionHint")} onClick={() => removeUnion(u.familyId)}>
                          <IconTrash size={14} /> {t("link.deleteUnion")}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {changing && (
                <div className="link-buttons">
                  {linkHere("partner", t("link.partner"))}
                  {linkHere("child", t("link.childAlone"))}
                </div>
              )}
            </Section>
          )}
        </div>
      </div>
      {canEdit && !isLimitedToBranch() && <PersonHistory personId={record.id} onOpen={onOpen} onUndone={refresh} />}
      {undoable.bar}
      {/* En dernier, pour rester collé au bas de l'écran. Un formulaire ouvert : changer de fiche perdrait la saisie. */}
      {editing === null && <FamilyMini record={record} onOpen={onOpen} />}
    </div>
  );
}

/** Historique des modifications de la personne, chargé quand on l'ouvre. */
function PersonHistory({ personId, onOpen, onUndone }: { personId: string; onOpen: (id: string) => void; onUndone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="record-history" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{t("history.personTitle")}</summary>
      {open && <HistoryList canEdit personId={personId} onOpenPerson={onOpen} onUndone={onUndone} />}
    </details>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="record-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** Lien vers la fiche d'un proche ; le nom de famille est omis s'il est celui de la personne (enfants, frères et sœurs). */
function PersonLink({ person, onOpen, hideSurname }: { person: PersonRef; onOpen: (id: string) => void; hideSurname?: string }) {
  const showSurname = !person.given || !hideSurname || person.surname !== hideSurname;
  return (
    <>
      <button className={`name-link sex-${person.sex}`} data-person-id={person.id} onClick={() => onOpen(person.id)} title={`${person.given} ${person.surname}`.trim()}>
        {person.given}
        {showSurname && (
          <>
            {person.given && " "}
            <span className="surname">{person.surname || t("people.unknownName")}</span>
          </>
        )}
      </button>
      {yearText(person.years) && <span className="years">{"\u00a0"}({yearText(person.years)})</span>}
    </>
  );
}

/** Événements sans notion de complétude : une profession n'est jamais « à compléter ». */
const NO_STATE = ["OCCU"];

const STATE_TEXT: Record<GaugeState, "record.state.complete" | "record.state.entered" | "record.state.missing"> = {
  complete: "record.state.complete",
  entered: "record.state.entered",
  missing: "record.state.missing",
};

/** Commandes de la ligne d'un événement en mode Modifier. */
interface InlineHandlers {
  /** Liste des lieux de l'arbre (datalist de la fiche). */
  listId: string;
  saveDate: (date: string) => Promise<unknown>;
  savePlace: (place: string) => Promise<unknown>;
  /** « + Source » sur un événement sans source ; null pendant qu'un formulaire est ouvert. */
  cite: (() => void) | null;
}

/**
 * Un événement sur une ligne : point d'état, type, date courte, lieu court, nombre
 * de citations. Un clic (ou Entrée) déplie le détail : date et lieu complets,
 * détails, notes, citations.
 *
 * En mode Modifier (`inline`), la date et le lieu se modifient d'un clic sur place,
 * le crayon (formulaire complet) est sur la ligne, et un événement sans source
 * montre « + Source » ; le dépliage passe par le type ou le chevron.
 */
function EventRow({
  event: e,
  onOpenPerson,
  open,
  onToggle,
  inline,
  swipe,
  media,
  editButton,
  citations,
  mentions,
  canDeleteHousehold,
}: {
  event: RecordEvent;
  /** Supprimer le foyer recensé, montré sous l'événement : éditeurs de tout l'arbre, en mode Modifier. */
  canDeleteHousehold: boolean;
  onOpenPerson: (id: string) => void;
  open: boolean;
  onToggle: () => void;
  /** Personnes nommées dans l'acte (témoin, parrain…). */
  mentions: ReactNode;
  inline: InlineHandlers | null;
  /** Glissement vers la gauche (tactile) : Modifier, Supprimer. */
  swipe: SwipeActions | null;
  /** Images de l'acte (vignettes, et leur ajout en mode Modifier). */
  media: ReactNode;
  editButton: ReactNode;
  citations: ReactNode;
}) {
  const detailId = useId();
  const [household, setHousehold] = useState(false);
  const name = eventName(e.type, e.label);
  const shortDate = e.date ? dateText(e.date, false) : e.dateText;
  // Sur la ligne : l'âge de la personne (celui de l'acte, sinon le calculé, en plus discret).
  const ownAge = e.ages?.find((a) => a.role === "person");
  const lineAge = ownAge && (
    <span className={`event-age${ownAge.stated ? "" : " computed"}`} title={ownAge.stated ? t("age.stated") : t("age.computedHint")}>
      {ownAge.stated ? ageText(ownAge.stated) : computedAge(ownAge.computed)}
      {ownAge.disagrees && <IconAlertTriangle size={13} className="age-warning-icon" aria-label={t("age.disagrees", { computed: computedAge(ownAge.computed) })} />}
    </span>
  );
  const fullDate = e.date ? dateText(e.date) : e.dateText;
  const gapKeys = (e.gaps ?? []).map((g) => `record.gap.${g}`).filter(hasText);
  const stateText =
    e.state === "entered" && gapKeys.length > 0
      ? `${t("record.state.entered")} : ${gapKeys.map((k) => t(k)).join(", ")}`
      : t(STATE_TEXT[e.state] ?? "record.state.missing");
  const researching = e.researchState === "to_do" || e.researchState === "in_progress";
  const count = e.citations.length;
  const countText = count === 0 ? t("record.noSource") : count === 1 ? t("record.citationOne") : t("record.citationCount", { count });
  const fullPlace = e.place ? `${e.place.full}${e.placeDetail ? `, ${e.placeDetail}` : ""}` : null;
  const dot = NO_STATE.includes(e.type) ? <span className="state-dot none" aria-hidden="true" /> : <span className={`state-dot ${e.state}`} title={stateText} aria-hidden="true" />;
  const flags = (
    <>
      {researching && (
        <span className="event-flag" title={t(`record.research.${e.researchState as "to_do"}`)}>
          <IconZoomQuestion size={14} aria-hidden="true" />
          <span className="visually-hidden">{t(`record.research.${e.researchState as "to_do"}`)}</span>
        </span>
      )}
      {e.isPrivate && (
        <span className="event-flag" title={t("people.private")}>
          <IconLock size={14} aria-hidden="true" />
          <span className="visually-hidden">{t("people.private")}</span>
        </span>
      )}
    </>
  );
  const imageCount = e.citations.reduce((n, c) => n + c.images.length, 0);
  const imageFlag = imageCount > 0 && (
    <span className="event-flag" title={t("act.imageCount", { count: imageCount })}>
      <IconPhoto size={14} aria-hidden="true" />
      <span className="visually-hidden">{t("act.imageCount", { count: imageCount })}</span>
    </span>
  );
  const countBadge = (
    <span className={`event-count${count === 0 ? " none" : ""}`} title={countText}>
      {count > 0 ? (
        <>
          <IconBook2 size={14} aria-hidden="true" /> <span aria-hidden="true">{count}</span>
        </>
      ) : (
        <span aria-hidden="true">–</span>
      )}
      <span className="visually-hidden">{countText}</span>
    </span>
  );
  const chevron = open ? <IconChevronDown size={14} className="chevron" aria-hidden="true" /> : <IconChevronRight size={14} className="chevron" aria-hidden="true" />;
  return (
    <li className={`event-row${open ? " open" : ""}`}>
      <SwipeRow actions={swipe}>
      {inline ? (
        <div className="event-line event-line-edit">
          <button type="button" className="event-toggle" aria-expanded={open} aria-controls={detailId} onClick={onToggle} data-focus={`event-${e.id}`}>
            {dot}
            <span className="visually-hidden">{stateText}, </span>
            <strong className="event-type">{name}</strong>
          </button>
          <InlineField
            className="event-date"
            value={dateForInput(e.date) || (e.dateText ?? "")}
            display={shortDate ?? ""}
            title={fullDate ?? undefined}
            label={t("inline.date")}
            placeholder={t("inline.addDate")}
            validate={(text) => (parseDateInput(text) === null ? t("edit.dateUnreadable") : null)}
            preview={(text) => {
              const gedcom = parseDateInput(text);
              return gedcom ? dateText(gedcom, false) : null;
            }}
            onSave={inline.saveDate}
          />
          <InlineField
            className="event-place"
            value={e.place?.short ?? ""}
            display={e.place?.short ?? ""}
            title={fullPlace ?? undefined}
            label={t("inline.place")}
            placeholder={t("inline.addPlace")}
            listId={inline.listId}
            onSave={inline.savePlace}
          />
          {lineAge}
          <span className="event-end">
            {flags}
            {imageFlag}
            {count === 0 && inline.cite ? (
              <button type="button" className="cite-quick" onClick={inline.cite} title={t("cite.add")}>
                <IconPlus size={13} aria-hidden="true" /> {t("record.addSource")}
              </button>
            ) : (
              countBadge
            )}
            {editButton}
            <button type="button" className="icon-button chevron-button" onClick={onToggle} aria-expanded={open} aria-controls={detailId} aria-label={t(open ? "record.fold" : "record.unfold")}>
              {chevron}
            </button>
          </span>
        </div>
      ) : (
        <button type="button" className="event-line" aria-expanded={open} aria-controls={detailId} onClick={onToggle} data-focus={`event-${e.id}`}>
          {dot}
          <span className="visually-hidden">{stateText}, </span>
          <strong className="event-type">{name}</strong>
          {shortDate && (
            <span className="event-date" title={fullDate ?? undefined}>
              {shortDate}
            </span>
          )}
          {e.place && (
            <span className="event-place" title={fullPlace ?? undefined}>
              {e.place.short}
            </span>
          )}
          {lineAge}
          <span className="event-end">
            {flags}
            {imageFlag}
            {countBadge}
            {chevron}
          </span>
        </button>
      )}
      </SwipeRow>
      {open && (
        <div className="event-detail" id={detailId}>
          <div className="event-detail-head">
            <div className="event-facts">
              {fullDate && (
                <span>
                  <IconCalendarEvent size={14} aria-hidden="true" /> {fullDate}
                  {e.time ? ` · ${e.time}` : ""}
                </span>
              )}
              {fullPlace && (
                <span>
                  <IconMapPin size={14} aria-hidden="true" /> {fullPlace}
                </span>
              )}
              {e.map && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${e.map.latitude}&mlon=${e.map.longitude}#map=${e.map.exact ? 17 : 13}/${e.map.latitude}/${e.map.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  title={`${e.map.latitude}, ${e.map.longitude}`}
                >
                  {t(e.map.exact ? "record.mapExact" : "record.map")}
                </a>
              )}
              {(e.tags ?? []).map((tag) => (
                <span key={tag} className="chip">
                  {tag}
                </span>
              ))}
            </div>
          </div>
          <EventAges ages={e.ages ?? []} />
          {mentions}
          {e.details && <p className="pre">{e.details}</p>}
          {e.notes && <NoteText text={e.notes} className="hint" />}
          {e.type === "CENS" && e.date && (
            <>
              <button type="button" className="link" aria-expanded={household} onClick={() => setHousehold((v) => !v)}>
                <IconHome size={15} aria-hidden="true" /> {t(household ? "census.hideHousehold" : "census.showHousehold")}
              </button>
              {household && <HouseholdView eventId={e.id} onOpenPerson={onOpenPerson} canDelete={canDeleteHousehold} />}
            </>
          )}
          {media}
          {citations}
        </div>
      )}
    </li>
  );
}

function Citations({
  citations,
  renderEdit,
  editButton,
  swipe,
  onOpenSource,
  images,
}: {
  citations: Citation[];
  /** Vignettes des images de la source, sous sa ligne. */
  images?: (c: Citation) => ReactNode;
  /** Glissement vers la gauche (tactile) : Modifier, Supprimer. */
  swipe?: (c: Citation) => SwipeActions | null;
  renderEdit?: (c: Citation) => ReactNode;
  editButton?: (c: Citation) => ReactNode;
  onOpenSource?: (id: string) => void;
}) {
  return (
    <ul className="citations">
      {citations.map((c) => {
        const form = renderEdit?.(c);
        if (form)
          return (
            <li key={c.id} className="editing">
              {form}
            </li>
          );
        return (
          <li key={c.id} className="citation-row">
            <SwipeRow actions={swipe?.(c) ?? null} contentClassName="citation-line">
            <IconBook2 size={15} className="icon" />
            <span>
              {onOpenSource ? (
                <button className="link source-link" onClick={() => onOpenSource(c.sourceId)} title={t("media.openSource")}>
                  {c.title}
                </button>
              ) : (
                c.title
              )}
              {(c.callNumber || c.repository) && (
                <span className="hint">
                  {" "}
                  — {[c.repository, c.callNumber && t("record.callNumber", { value: c.callNumber })].filter(Boolean).join(", ")}
                </span>
              )}
              {c.evidence !== "unknown" && <span className="chip">{t(`record.evidence.${c.evidence}` as "record.evidence.direct")}</span>}
              {c.note && <span className="hint"> · {c.note}</span>}
              {c.url && <ExternalLink url={c.url} />}
              {editButton?.(c)}
            </span>
            </SwipeRow>
            {images?.(c)}
          </li>
        );
      })}
    </ul>
  );
}

function ExternalLink({ url }: { url: string }) {
  // Seules les adresses web deviennent des liens (un fichier GEDCOM peut contenir n'importe quoi).
  if (!/^https?:\/\//i.test(url)) return <span className="hint"> {url}</span>;
  return (
    <a className="external" href={url} target="_blank" rel="noopener noreferrer">
      {t("record.open")} <IconExternalLink size={13} />
    </a>
  );
}

function NoteBlock({ note, editButton, swipe }: { note: Note; editButton?: ReactNode; swipe: SwipeActions | null }) {
  return (
    <SwipeRow actions={swipe} className="note-swipe" contentClassName="note">
      {(note.title || editButton) && (
        <div className="note-head">
          {note.title && <h3>{note.title}</h3>}
          {editButton}
        </div>
      )}
      <NoteText text={note.text} />
    </SwipeRow>
  );
}
