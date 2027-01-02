/**
 * Bloc « Conclusions » de la fiche : les cas difficiles (filiation incertaine,
 * actes qui se contredisent), avec la question, les preuves pour et contre,
 * la conclusion et son degré de certitude. Ne change aucun lien de l'arbre.
 */
import { useEffect, useState, type FormEvent } from "react";
import { IconPencil, IconPlus, IconScale, IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { NoteText } from "../notes/NoteText.tsx";
import { Buttons, Field, useSave } from "./editing.tsx";

const TOPICS = ["father", "mother", "other"] as const;
const CERTAINTIES = ["certain", "probable", "possible", "open"] as const;
const SIDES = ["for", "against"] as const;

export interface Conclusion {
  id: string;
  question: string;
  topic: (typeof TOPICS)[number];
  conclusion: string | null;
  certainty: (typeof CERTAINTIES)[number];
  isPrivate: boolean;
  evidence: { side: (typeof SIDES)[number]; text: string; sourceId: string | null; sourceTitle: string | null }[];
}

/** Les preuves pour, les preuves contre, puis la conclusion ; sert aussi aux Propositions de l'IA. */
export function ConclusionBody({ c, onOpenSource }: { c: Pick<Conclusion, "evidence" | "conclusion">; onOpenSource?: (id: string) => void }) {
  return (
    <>
      {SIDES.map((side) => {
        const items = c.evidence.filter((e) => e.side === side);
        return items.length === 0 ? null : (
          <div key={side}>
            <p className="hint">{t(`conclusion.side.${side}` as "conclusion.side.for")}</p>
            <ul>
              {items.map((e, i) => (
                <li key={i}>
                  {e.text}
                  {e.sourceId && (
                    <>
                      {e.text && " — "}
                      {onOpenSource ? (
                        <button type="button" className="link" onClick={() => onOpenSource(e.sourceId!)}>
                          {e.sourceTitle}
                        </button>
                      ) : (
                        e.sourceTitle
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {c.conclusion && <NoteText text={c.conclusion} />}
    </>
  );
}

export function Conclusions({ personId, list, canEdit, onChanged, onOpenSource }: { personId: string; list: Conclusion[]; canEdit: boolean; onChanged: () => void; onOpenSource?: (id: string) => void }) {
  const [editing, setEditing] = useState<Conclusion | "new" | null>(null);
  const [error, setError] = useState("");
  if (list.length === 0 && !canEdit) return null;
  const done = () => {
    setEditing(null);
    onChanged();
  };
  const remove = async (c: Conclusion) => {
    if (!confirm(t("conclusion.confirmDelete"))) return;
    try {
      await api("DELETE", `/api/conclusions/${c.id}`, {});
      done();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <section className="record-conclusions" aria-labelledby="record-conclusions-title">
      <h2 id="record-conclusions-title">
        <IconScale size={16} aria-hidden="true" /> {t("conclusion.title")}
      </h2>
      {error && <p className="error">{error}</p>}
      {list.map((c) => (
        <article key={c.id}>
          <p className="conclusion-head">
            <strong>{c.question}</strong> <span className={`chip certainty-${c.certainty}`}>{t(`conclusion.certainty.${c.certainty}` as "conclusion.certainty.open")}</span>
            {c.isPrivate && <span className="chip">{t("conclusion.private")}</span>}
            {canEdit && (
              <span className="row-tools">
                <button type="button" className="icon-button" onClick={() => setEditing(c)} title={t("edit.edit")} aria-label={t("edit.edit")}>
                  <IconPencil size={15} />
                </button>
                <button type="button" className="icon-button" onClick={() => void remove(c)} title={t("edit.delete")} aria-label={t("edit.delete")}>
                  <IconTrash size={15} />
                </button>
              </span>
            )}
          </p>
          <ConclusionBody c={c} onOpenSource={onOpenSource} />
        </article>
      ))}
      {editing ? (
        <ConclusionForm key={editing === "new" ? "new" : editing.id} personId={personId} item={editing === "new" ? null : editing} onDone={done} onCancel={() => setEditing(null)} />
      ) : (
        canEdit && (
          <button type="button" className="secondary small" onClick={() => setEditing("new")}>
            <IconPlus size={14} /> {t("conclusion.new")}
          </button>
        )
      )}
    </section>
  );
}

function ConclusionForm({ personId, item, onDone, onCancel }: { personId: string; item: Conclusion | null; onDone: () => void; onCancel: () => void }) {
  const [sources, setSources] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => void api<{ id: string; title: string }[]>("GET", "/api/sources").then(setSources, () => setSources([])), []);
  const blank = (side: (typeof SIDES)[number]) => ({ side, text: "", sourceId: "" });
  const [d, setD] = useState({
    question: item?.question ?? "",
    topic: item?.topic ?? "father",
    conclusion: item?.conclusion ?? "",
    certainty: item?.certainty ?? "open",
    isPrivate: item?.isPrivate ?? false,
    evidence: item ? item.evidence.map((e) => ({ side: e.side, text: e.text, sourceId: e.sourceId ?? "" })) : [blank("for"), blank("against")],
  });
  const set = (patch: Partial<typeof d>) => setD((current) => ({ ...current, ...patch }));
  const setRow = (i: number, patch: Partial<(typeof d.evidence)[number]>) => set({ evidence: d.evidence.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const { busy, error, run } = useSave(onDone);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => (item ? api("PATCH", `/api/conclusions/${item.id}`, d) : api("POST", "/api/conclusions", { ...d, personId })));
  };
  return (
    <form className="edit-form tracking-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label={t("conclusion.question")} wide>
          <input value={d.question} onChange={(e) => set({ question: e.target.value })} required maxLength={500} autoFocus placeholder={t("conclusion.questionHint")} />
        </Field>
        <Field label={t("conclusion.topic")}>
          <select value={d.topic} onChange={(e) => set({ topic: e.target.value as Conclusion["topic"] })}>
            {TOPICS.map((v) => (
              <option key={v} value={v}>
                {t(`conclusion.topic.${v}` as "conclusion.topic.father")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("conclusion.certaintyLabel")}>
          <select value={d.certainty} onChange={(e) => set({ certainty: e.target.value as Conclusion["certainty"] })}>
            {CERTAINTIES.map((v) => (
              <option key={v} value={v}>
                {t(`conclusion.certainty.${v}` as "conclusion.certainty.open")}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {d.topic !== "other" && <p className="hint">{t("conclusion.topicHint")}</p>}
      {SIDES.map((side) => (
        <fieldset key={side} className="conclusion-evidence">
          <legend>{t(`conclusion.side.${side}` as "conclusion.side.for")}</legend>
          {d.evidence.map((e, i) =>
            e.side !== side ? null : (
              <div key={i} className="conclusion-row">
                <input value={e.text} onChange={(v) => setRow(i, { text: v.target.value })} aria-label={t("conclusion.evidenceText")} placeholder={t("conclusion.evidenceText")} maxLength={2000} />
                <select value={e.sourceId} onChange={(v) => setRow(i, { sourceId: v.target.value })} aria-label={t("conclusion.act")}>
                  <option value="">{t("conclusion.noAct")}</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
            ),
          )}
          <button type="button" className="link" onClick={() => set({ evidence: [...d.evidence, blank(side)] })}>
            {t("conclusion.addEvidence")}
          </button>
        </fieldset>
      ))}
      <label>
        {t("conclusion.text")}
        <textarea rows={4} value={d.conclusion} onChange={(e) => set({ conclusion: e.target.value })} />
      </label>
      <label className="checkbox">
        <input type="checkbox" checked={d.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} />
        {t("conclusion.private")}
      </label>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} />
    </form>
  );
}
