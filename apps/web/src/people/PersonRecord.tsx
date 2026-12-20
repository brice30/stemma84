/**
 * Fiche complète d'une personne, en deux colonnes (style Geneanet) : à gauche
 * les événements, les sources de la personne, les notes et les recherches ;
 * à droite les parents, frères et sœurs, puis les unions avec leurs enfants.
 * Les proches sont des liens : un clic ouvre leur fiche.
 *
 * La fiche s'ouvre en lecture. Les propriétaires et éditeurs passent en mode
 * « Modifier » par le bouton de l'en-tête : les crayons, les boutons « Ajouter »,
 * la déliaison et les citations réapparaissent (formulaires dans editing.tsx).
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import {
  IconBook2,
  IconCalendarEvent,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconExternalLink,
  IconLinkOff,
  IconLock,
  IconMapPin,
  IconPencil,
  IconSitemap,
  IconPlus,
  IconZoomQuestion,
} from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, hasText, t, yearText } from "../i18n.ts";
import { Gauge, type GaugeState } from "./Gauge.tsx";
import { PendingBadge, type Pending } from "./PendingBadge.tsx";
import { Portrait } from "./Portrait.tsx";
import { EventForm, IdentityForm, NoteForm, RelativeForm, type Relation, LabelsEditor, KIND_OF_EVENT } from "./editing.tsx";
import { CitationForm, type CitationTarget } from "../sources/forms.tsx";
import { suggestSourceTitle } from "@stemma84/core";
import { HelpButton } from "../help/HelpButton.tsx";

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
  notes: string | null;
  researchState: string;
  isPrivate: boolean;
  state: GaugeState;
  /** Ce qui manque pour que l'événement soit complet. */
  gaps?: string[];
  citations: Citation[];
}
interface Note {
  id: string;
  title: string | null;
  text: string;
}
export interface PersonRecordData {
  id: string;
  sex: string;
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
  parents: { familyId: string; relation: string; father: PersonRef | null; mother: PersonRef | null; siblings: PersonRef[] }[];
  unions: { familyId: string; kind: string; partner: PersonRef | null; events: RecordEvent[]; children: PersonRef[]; notes: Note[] }[];
  notes: Note[];
  pending: Pending;
  /** Média de la photo, ou null. */
  portraitId: string | null;
  research: { id: string; eventType: string | null; expectedDate: string | null; whereToSearch: string | null; url: string | null; status: string; notes: string | null }[];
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
  | { kind: "event"; id: string; owner: Owner; type?: string }
  | { kind: "note"; id: string; owner: Owner }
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
  /** Ouvre l'arbre centré sur la personne (bouton « Arbre » ou touche A). */
  onOpenTree?: (id: string) => void;
  /** Ouvrir directement en mode Modifier. */
  startEditing?: boolean;
}

export function PersonRecord({ id, onOpen, canEdit, onChanged, onDeleted, onOpenSource, onOpenTree, startEditing }: Props) {
  const [record, setRecord] = useState<PersonRecordData | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [version, setVersion] = useState(0);
  /** Mode « Modifier » : les commandes de saisie ne sont montrées qu'à ce moment-là. */
  const [editMode, setEditMode] = useState(Boolean(startEditing));
  /** Événements dépliés (identifiants). */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    setError("");
    api<PersonRecordData>("GET", `/api/persons/${id}`)
      .then(setRecord)
      .catch((e) => setError(errorText(e)));
  }, [id, version]);
  // Autre personne : la fiche repart en lecture (ou en Modifier si demandé), sans formulaire ouvert ni événement déplié.
  useEffect(() => {
    setRecord(null);
    setEditing(null);
    setEditMode(Boolean(startEditing));
    setExpanded(new Set());
  }, [id]);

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
  const saved = () => {
    setEditing(null);
    setVersion((v) => v + 1);
    onChanged();
  };
  const cancel = () => setEditing(null);
  const toggle = (eventId: string) =>
    setExpanded((old) => {
      const next = new Set(old);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  const isEditing = (kind: "event" | "note", itemId: string) => editing?.kind === kind && editing.id === itemId;
  const editButton = (onClick: () => void, label = t("edit.edit")) =>
    changing && !editing ? (
      <button className="icon-button" onClick={onClick} title={label} aria-label={label}>
        <IconPencil size={16} />
      </button>
    ) : null;
  const addButton = (label: string, onClick: () => void) =>
    changing && !editing ? (
      <button className="add-button" onClick={onClick}>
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
    return (
      <>
        {list.length > 0 && (
          <Citations
            citations={list}
            onOpenSource={onOpenSource}
            renderEdit={(c) =>
              editing?.kind === "citation" && editing.id === c.id ? (
                <CitationForm target={target} citation={c} suggestedTitle="" suggestedKind="" onSaved={saved} onCancel={cancel} />
              ) : null
            }
            editButton={(c) => editButton(() => setEditing({ kind: "citation", id: c.id, target: key }))}
          />
        )}
        {editing?.kind === "citation" && editing.id === "new" && editing.target === key ? (
          <CitationForm
            target={target}
            citation={null}
            suggestedTitle={suggestedTitle}
            suggestedKind={(eventType && KIND_OF_EVENT[eventType]) ?? "civil"}
            onSaved={saved}
            onCancel={cancel}
          />
        ) : (
          changing &&
          !editing && (
            <button className="add-button small" onClick={() => setEditing({ kind: "citation", id: "new", target: key })}>
              <IconPlus size={14} /> {addLabel}
            </button>
          )
        )}
      </>
    );
  };

  /** Événements en lignes compactes, dépliables ; le formulaire remplace la ligne pendant la saisie. */
  const eventsOf = (list: RecordEvent[], owner: Owner, people: { surname: string; given?: string }[] = []) => (
    <>
      {list.length > 0 && (
        <ol className="event-rows">
          {list.map((e) =>
            isEditing("event", e.id) ? (
              <li key={e.id} className="event-row editing">
                <EventForm owner={owner} event={e} people={people} onSaved={saved} onCancel={cancel} />
              </li>
            ) : (
              <EventRow
                key={e.id}
                event={e}
                open={expanded.has(e.id)}
                onToggle={() => toggle(e.id)}
                editButton={editButton(() => setEditing({ kind: "event", id: e.id, owner }), t("record.editEvent"))}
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
      {editing?.kind === "event" && editing.id === "new" && JSON.stringify(editing.owner) === JSON.stringify(owner) && (
        <EventForm owner={owner} event={null} initialType={editing.type} people={people} onSaved={saved} onCancel={cancel} />
      )}
      {addButton(t("edit.addEvent"), () => setEditing({ kind: "event", id: "new", owner }))}
      {"personId" in owner && addButton(t("edit.addOccupation"), () => setEditing({ kind: "event", id: "new", owner, type: "OCCU" }))}
    </>
  );
  const notesOf = (list: Note[], owner: Owner) => (
    <>
      {list.map((n) =>
        isEditing("note", n.id) ? (
          <NoteForm key={n.id} owner={owner} note={n} onSaved={saved} onCancel={cancel} />
        ) : (
          <NoteBlock key={n.id} note={n} editButton={editButton(() => setEditing({ kind: "note", id: n.id, owner }))} />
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

  const main = record.names[0] ?? { given: "", surname: "" };
  const fullName = `${main.given} ${main.surname}`.trim();
  /** Bouton qui ouvre le formulaire pour relier un proche, et le formulaire lui-même là où il a été ouvert. */
  const linkHere = (relation: Relation, label: string, familyId?: string, child?: { surname: string; parents: string }) =>
    editing?.kind === "relative" && editing.relation === relation && editing.familyId === familyId ? (
      <RelativeForm
        baseId={record.id}
        baseName={child?.parents ?? fullName}
        baseSurname={child?.surname ?? main.surname}
        relation={relation}
        familyId={familyId}
        onSaved={saved}
        onCancel={cancel}
      />
    ) : (
      addButton(label, () => setEditing({ kind: "relative", relation, familyId }))
    );
  /** Nouvel enfant d'une union : le nom du père est proposé, et le titre nomme les deux parents. */
  const childOf = (partner: PersonRef | null) => {
    const father = record.sex !== "M" && partner?.sex === "M" ? partner : null;
    return {
      surname: father ? father.surname : main.surname,
      parents: partner ? `${fullName} et ${`${partner.given} ${partner.surname}`.trim()}` : fullName,
    };
  };
  const unlinkButton = (familyId: string, person: PersonRef) =>
    changing && !editing ? (
      <button
        className="icon-button unlink"
        title={t("link.unlink")}
        aria-label={`${t("link.unlink")} : ${person.given} ${person.surname}`}
        onClick={() => {
          const name = `${person.given} ${person.surname}`.trim();
          if (!confirm(t("link.confirmUnlink", { name }))) return;
          api("POST", `/api/families/${familyId}/unlink`, { personId: person.id })
            .then(saved)
            .catch((e) => alert(errorText(e)));
        }}
      >
        <IconLinkOff size={15} />
      </button>
    ) : null;
  const changeKind = (familyId: string, kind: string) =>
    api("PATCH", `/api/families/${familyId}`, { kind })
      .then(saved)
      .catch((e) => alert(errorText(e)));
  const otherNames = record.names.slice(1);
  const initials = `${main.given.charAt(0)}${main.surname.charAt(0)}`.toUpperCase() || "?";
  const chips: string[] = [
    ...(record.sosa ? [t("record.sosa", { value: record.sosa })] : []),
    ...(Object.keys(record.labels) as (keyof typeof record.labels)[]).filter((k) => record.labels[k]).map((k) => t(`record.label.${k}`)),
    ...(record.isComplete ? [t("record.label.isComplete")] : []),
    ...(record.tags ?? []),
  ];
  /** Un proche : lien vers sa fiche et, en mode Modifier, le bouton pour le retirer de la famille. */
  const relative = (person: PersonRef, familyId: string, surnameOf?: string) => (
    <span className="relative">
      <PersonLink person={person} onOpen={onOpen} hideSurname={surnameOf} />
      {unlinkButton(familyId, person)}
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
  // Terminer ferme le mode Modifier ; tant qu'un formulaire est ouvert, il faut d'abord l'enregistrer ou l'annuler.
  const modeButton = canEdit ? (
    editMode ? (
      <button
        className="primary mode-button"
        onClick={() => setEditMode(false)}
        disabled={editing !== null}
        title={editing !== null ? t("record.closeFormFirst") : undefined}
      >
        <IconCheck size={16} /> {t("record.done")}
      </button>
    ) : (
      <button className="secondary mode-button" onClick={() => setEditMode(true)}>
        <IconPencil size={16} /> {t("record.edit")}
      </button>
    )
  ) : null;

  return (
    <div className={`record person-record${changing ? " editing-mode" : ""}`}>
      <div className="record-head">
        <Portrait name={fullName} personId={record.id} portraitId={record.portraitId} initials={initials} sex={record.sex} changing={changing} onChanged={saved} />
        <div className="record-identity">
          <h1>
            {main.given} <span className="surname">{main.surname || t("people.unknownName")}</span> <PendingBadge pending={record.pending} large />
            {editing?.kind !== "identity" && editButton(() => setEditing({ kind: "identity" }), t("record.editIdentity"))}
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
            <LabelsEditor personId={record.id} labels={record.labels} isComplete={record.isComplete} isPrivate={record.isPrivate} tags={record.tags ?? []} onSaved={saved} />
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
              <IconSitemap size={16} /> {t("nav.tree")}
            </button>
          )}
          {modeButton}
        </div>
      </div>
      {editing?.kind === "identity" && (
        <IdentityForm
          person={{ ...record, given: main.given, surname: main.surname, nickname: record.names[0]?.nickname ?? null }}
          onSaved={saved}
          onCancel={cancel}
          onDeleted={onDeleted}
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
                {r.notes && <p className="pre">{r.notes}</p>}
                {r.url && <ExternalLink url={r.url} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="record-body">
        <div className="record-col">
          <Section title={t("record.events")}>
            {record.events.length === 0 && <p className="hint">{t("record.noEvents")}</p>}
            {eventsOf(record.events, self, [main])}
          </Section>

          {(record.citations.length > 0 || changing) && (
            <Section title={t("record.sources")}>
              {citationsOf(record.citations, { personId: record.id }, [main], null, t("cite.addPerson"))}
            </Section>
          )}

          {(record.notes.length > 0 || changing) && (
            <Section title={t("record.notes")}>
              {notesOf(record.notes, self)}
              {addButton(t("edit.addNote"), () => setEditing({ kind: "note", id: "new", owner: self }))}
            </Section>
          )}

        </div>

        <div className="record-col record-family">
          <Section title={t("record.parents")}>
            {record.parents.length === 0 ? (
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
              record.parents.map((f) => (
                <div key={f.familyId} className="kin-family">
                  {f.relation !== "biological" && f.relation !== "unknown" && hasText(`record.relation.${f.relation}`) && (
                    <span className="chip">{t(`record.relation.${f.relation}` as "record.relation.adopted")}</span>
                  )}
                  <dl className="kin-parents">
                    <dt>{t("record.father")}</dt>
                    <dd>{f.father ? relative(f.father, f.familyId) : changing ? linkHere("father", t("link.father"), f.familyId) : <span className="hint">—</span>}</dd>
                    <dt>{t("record.mother")}</dt>
                    <dd>{f.mother ? relative(f.mother, f.familyId) : changing ? linkHere("mother", t("link.mother"), f.familyId) : <span className="hint">—</span>}</dd>
                  </dl>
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
                    <span className="union-mark" aria-hidden="true">
                      ×
                    </span>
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
                  </div>
                  <div className="union-body">
                    {eventsOf(u.events, { familyId: u.familyId }, u.partner ? [main, u.partner] : [main])}
                    {(u.children.length > 0 || changing) && (
                      <>
                        <h3 className="kin-title">{t("record.children")}</h3>
                        {kinList(u.children, u.familyId)}
                        {linkHere("child", t("link.child"), u.familyId, childOf(u.partner))}
                      </>
                    )}
                    {notesOf(u.notes, { familyId: u.familyId })}
                    {addButton(t("edit.addNote"), () => setEditing({ kind: "note", id: "new", owner: { familyId: u.familyId } }))}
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
    </div>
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
      <button className={`name-link sex-${person.sex}`} onClick={() => onOpen(person.id)} title={`${person.given} ${person.surname}`.trim()}>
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

/**
 * Un événement sur une ligne : point d'état, type, date courte, lieu court, nombre
 * de citations. Un clic (ou Entrée) déplie le détail : date et lieu complets,
 * détails, notes, citations, et en mode Modifier le crayon et « Citer une source ».
 */
function EventRow({
  event: e,
  open,
  onToggle,
  editButton,
  citations,
}: {
  event: RecordEvent;
  open: boolean;
  onToggle: () => void;
  editButton: ReactNode;
  citations: ReactNode;
}) {
  const detailId = useId();
  const name = eventName(e.type, e.label);
  const shortDate = e.date ? dateText(e.date, false) : e.dateText;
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
  return (
    <li className={`event-row${open ? " open" : ""}`}>
      <button type="button" className="event-line" aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
        {NO_STATE.includes(e.type) ? <span className="state-dot none" aria-hidden="true" /> : <span className={`state-dot ${e.state}`} title={stateText} aria-hidden="true" />}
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
        <span className="event-end">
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
          {open ? <IconChevronDown size={14} className="chevron" aria-hidden="true" /> : <IconChevronRight size={14} className="chevron" aria-hidden="true" />}
        </span>
      </button>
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
            {editButton}
          </div>
          {e.details && <p className="pre">{e.details}</p>}
          {e.notes && <p className="pre hint">{e.notes}</p>}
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
  onOpenSource,
}: {
  citations: Citation[];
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
          <li key={c.id}>
            <IconBook2 size={15} className="icon" />
            <span>
              {onOpenSource ? (
                <button className="link source-link" onClick={() => onOpenSource(c.sourceId)}>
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

function NoteBlock({ note, editButton }: { note: Note; editButton?: ReactNode }) {
  return (
    <div className="note">
      {(note.title || editButton) && (
        <div className="note-head">
          {note.title && <h3>{note.title}</h3>}
          {editButton}
        </div>
      )}
      <p className="pre">{note.text}</p>
    </div>
  );
}
