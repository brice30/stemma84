/**
 * Personnes nommées dans un acte sans en être le sujet : témoins, parrain,
 * marraine, déclarant, officiant, ou simplement citées. Le lien se fait depuis
 * l'acte (écran Sources) ou depuis l'événement, sur la fiche, en mode Modifier.
 *
 * Il est enregistré sur l'événement que l'acte prouve (/api/participants). Quand
 * l'acte est transcrit, les personnes de l'arbre qu'il semble nommer sont
 * proposées ; c'est à l'utilisateur de reconnaître la bonne.
 */
import { useEffect, useState, type FormEvent } from "react";
import { IconPencil, IconTrash, IconUserPlus } from "@tabler/icons-react";
import { api } from "../api.ts";
import { t, type TextKey } from "../i18n.ts";
import { Buttons, EditForm, Field, useSave } from "../people/editing.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { useUndoDelete } from "../people/UndoDelete.tsx";
import { fullName, PersonPicker } from "../research/PersonPicker.tsx";

const ROLES = ["witness", "godfather", "godmother", "declarant", "officiant", "other"] as const;
export const roleName = (role: string) => t(`participant.${role}` as TextKey);

export interface MentionedPerson {
  id: string;
  surname: string;
  given: string;
  years: string;
}
/** Personne proposée d'après la transcription, avec les prénoms de ses parents. */
interface NamedPerson extends MentionedPerson {
  parents?: string[];
}
export interface Mention {
  id: string;
  eventId?: string;
  role: string;
  note: string | null;
  person: MentionedPerson;
}
/** Événement que l'acte prouve, auquel une personne peut être reliée. */
export interface MentionTarget {
  eventId: string;
  label: string;
}

function MentionForm({ targets, mention, person: initial, onSaved, onCancel }: { targets: MentionTarget[]; mention?: Mention; person?: MentionedPerson; onSaved: () => void; onCancel: () => void }) {
  const [picked, setPicked] = useState<PersonListItem | null>(null);
  const [eventId, setEventId] = useState(targets[0]!.eventId);
  const [role, setRole] = useState(mention?.role ?? "witness");
  const [note, setNote] = useState(mention?.note ?? "");
  const { busy, error, run } = useSave(onSaved);
  const fixed = mention?.person ?? initial;
  const personId = fixed?.id ?? picked?.id;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!personId) return;
    void run(() => (mention ? api("PATCH", `/api/participants/${mention.id}`, { role, note }) : api("POST", "/api/participants", { eventId, personId, role, note })));
  };
  return (
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={picked !== null || note !== (mention?.note ?? "")} className="press-person">
      <div className="form-grid">
        <div className="wide">
          {fixed ? (
            <p className="picked">
              <strong>{fullName(fixed)}</strong> {fixed.years && `(${fixed.years})`}
            </p>
          ) : (
            <PersonPicker value={picked} onChange={setPicked} />
          )}
        </div>
        {!mention && targets.length > 1 && (
          <Field label={t("mention.event")} wide>
            <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              {targets.map((a) => (
                <option key={a.eventId} value={a.eventId}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={t("mention.role")}>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {roleName(r)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("mention.note")} hint={t("mention.noteHint")} wide>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} keys="enter" />
    </EditForm>
  );
}

export function Mentions({ mentions, targets, sourceId, canEdit, onOpenPerson, onChanged }: { mentions: Mention[]; targets: MentionTarget[]; /** Acte transcrit : on y cherche des personnes de l'arbre. */ sourceId?: string; canEdit: boolean; onOpenPerson: (id: string) => void; onChanged: () => void }) {
  /** Lien modifié, personne proposée à relier, ou « new ». */
  const [editing, setEditing] = useState<Mention | MentionedPerson | "new" | null>(null);
  const [named, setNamed] = useState<NamedPerson[]>([]);
  const undoable = useUndoDelete(onChanged);
  const wanted = canEdit && targets.length > 0 ? sourceId : undefined;
  useEffect(() => {
    setNamed([]);
    if (!wanted) return;
    let live = true;
    api<NamedPerson[]>("GET", `/api/sources/${wanted}/named`).then((l) => live && setNamed(l), () => undefined);
    return () => {
      live = false;
    };
  }, [wanted, mentions]);
  const close = () => setEditing(null);
  const saved = () => {
    close();
    onChanged();
  };
  const shown = mentions.filter((m) => m.id !== undoable.hiddenId);
  const isMention = (e: typeof editing): e is Mention => e !== null && e !== "new" && "role" in e;
  return (
    <>
      {shown.length > 0 && (
        <ul className="plain-list mentions">
          {shown.map((m) =>
            isMention(editing) && editing.id === m.id ? (
              <li key={m.id}>
                <MentionForm targets={targets} mention={m} onSaved={saved} onCancel={close} />
              </li>
            ) : (
              <li key={m.id}>
                <strong>{roleName(m.role)} : </strong>
                <button type="button" className="link" onClick={() => onOpenPerson(m.person.id)}>
                  {fullName(m.person)}
                </button>
                {m.person.years && <span className="hint"> ({m.person.years})</span>}
                {m.note && <span className="hint"> · {m.note}</span>}
                {canEdit && (
                  <>
                    <button type="button" className="icon-button small" onClick={() => setEditing(m)} title={t("mention.edit")} aria-label={`${t("mention.edit")} : ${fullName(m.person)}`}>
                      <IconPencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-button small"
                      onClick={() => undoable.remove({ id: m.id, url: `/api/participants/${m.id}`, message: t("mention.removed") })}
                      title={t("mention.remove")}
                      aria-label={`${t("mention.remove")} : ${fullName(m.person)}`}
                    >
                      <IconTrash size={14} />
                    </button>
                  </>
                )}
              </li>
            ),
          )}
        </ul>
      )}
      {canEdit && editing !== null && !isMention(editing) && <MentionForm key={editing === "new" ? "new" : editing.id} targets={targets} person={editing === "new" ? undefined : editing} onSaved={saved} onCancel={close} />}
      {canEdit && editing === null && targets.length > 0 && (
        <>
          {named.length > 0 && (
            <div className="mention-named">
              <p className="hint">{t("mention.named")}</p>
              <div className="chips">
                {named.map((p) => (
                  <button key={p.id} type="button" className="chip" onClick={() => setEditing(p)}>
                    <IconUserPlus size={13} aria-hidden="true" /> {fullName(p)} {p.years && `(${p.years})`}
                    {p.parents && p.parents.length > 0 && <span className="hint">{t("mention.parents", { names: p.parents.join(` ${t("common.and")} `) })}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="button" className="add-button" onClick={() => setEditing("new")}>
            <IconUserPlus size={16} /> {t("mention.add")}
          </button>
        </>
      )}
      {undoable.bar}
    </>
  );
}
