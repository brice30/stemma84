/**
 * Suivi → Messages de la famille (propriétaire) : ce que les visiteurs ont envoyé par
 * « Je sais quelque chose ». Chaque message se garde en note, devient une recherche,
 * se marque comme traité ou se refuse. Le texte reçu s'affiche tel quel : ni mise en
 * forme, ni lien cliquable, puisqu'il vient de quiconque a le lien.
 */
import { useCallback, useEffect, useState } from "react";
import { IconCheck, IconNote, IconX, IconZoomQuestion } from "@tabler/icons-react";
import { api } from "../api.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import type { TOPICS } from "./KnowSomething.tsx";

interface Contribution {
  id: string;
  via: string;
  topic: (typeof TOPICS)[number];
  message: string;
  sender: string;
  contact: string | null;
  status: "pending" | "accepted" | "refused";
  result: "note" | "research" | "none" | null;
  /** Ce qui en a déjà été tiré et existe encore. */
  kept: "note" | "research" | null;
  createdAt: string;
  person: { id: string; name: string } | null;
  personLabel: string | null;
}

export function ContributionsScreen({ onOpenPerson, onOpenAccounts, onDecided }: { onOpenPerson: (id: string) => void; onOpenAccounts: () => void; onDecided: () => void }) {
  const [list, setList] = useState<Contribution[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<Contribution[]>("GET", "/api/contributions").then(setList, (e) => setError(errorText(e))), []);
  useEffect(() => void load(), [load]);

  const act = async (run: () => Promise<unknown>): Promise<boolean> => {
    setError(null);
    let ok = true;
    try {
      await run();
    } catch (e) {
      ok = false;
      setError(errorText(e));
    }
    await load();
    onDecided();
    return ok;
  };

  if (!list) return <p>{error ?? t("common.loading")}</p>;
  const pending = list.filter((c) => c.status === "pending");
  const decided = list.filter((c) => c.status !== "pending");
  return (
    <div className="stack contributions">
      <h1>
        {t("nav.contributions")} <HelpButton topic="contributions" />
      </h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {list.length === 0 && (
        <div className="card">
          <p>{t("contributions.empty")}</p>
          <button className="secondary" onClick={onOpenAccounts}>
            {t("contributions.openAccounts")}
          </button>
        </div>
      )}
      {list.length > 0 && pending.length === 0 && <p>{t("contributions.nonePending")}</p>}
      {pending.map((c) => (
        <Pending key={c.id} contribution={c} act={act} onOpenPerson={onOpenPerson} />
      ))}
      {decided.length > 0 && (
        <details className="card">
          <summary>{t("contributions.decided", { count: decided.length })}</summary>
          <ul className="plain-list contribution-list">
            {decided.map((c) => (
              <li key={c.id}>
                <Message contribution={c} onOpenPerson={onOpenPerson} />
                <div className="form-buttons">
                  <span className="chip">{t(c.status === "refused" ? "contributions.refused" : (`contributions.as.${c.result ?? "none"}` as TextKey))}</span>
                  <button className="link" onClick={() => void act(() => api("POST", `/api/contributions/${c.id}/reopen`, {}))}>
                    {t("contributions.reopen")}
                  </button>
                  <button className="link danger" onClick={() => confirm(t("contributions.deleteConfirm", { name: c.sender })) && void act(() => api("DELETE", `/api/contributions/${c.id}`))}>
                    {t("contributions.delete")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Message({ contribution: c, onOpenPerson }: { contribution: Contribution; onOpenPerson: (id: string) => void }) {
  return (
    <>
      <p className="contribution-head">
        <span className="chip">{t(`contributions.topic.${c.topic}`)}</span>{" "}
        {c.person ? (
          <button className="link" onClick={() => onOpenPerson(c.person!.id)}>
            {c.person.name}
          </button>
        ) : (
          <strong>{c.personLabel ? t("contributions.goneFrom", { name: c.personLabel }) : t("contributions.general")}</strong>
        )}
      </p>
      <p className="contribution-text">{c.message}</p>
      <p className="hint contribution-from">
        {t("contributions.from", { name: c.sender, date: formatDateTime(c.createdAt), via: c.via })}
        {c.contact && (
          <>
            <br />
            {t("contributions.contact", { contact: c.contact })}
          </>
        )}
      </p>
    </>
  );
}

function Pending({ contribution: c, act, onOpenPerson }: { contribution: Contribution; act: (run: () => Promise<unknown>) => Promise<boolean>; onOpenPerson: (id: string) => void }) {
  const [as, setAs] = useState<"note" | "research" | null>(null);
  const [text, setText] = useState(c.message);
  const [isPrivate, setIsPrivate] = useState(true);
  const [person, setPerson] = useState<PersonListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    await act(action);
    setBusy(false);
  };
  const accept = (kind: "note" | "research" | "none") =>
    run(() =>
      api("POST", `/api/contributions/${c.id}/accept`, {
        as: kind,
        personId: person?.id ?? c.person?.id,
        text,
        isPrivate,
        title: // Une note que les visiteurs liront ne nomme pas l'expéditeur.
          t(kind === "note" && !isPrivate ? "contributions.noteTitleOpen" : "contributions.noteTitle", { name: c.sender, date: formatDateTime(c.createdAt) }),
      }),
    );
  return (
    <article className="card">
      <Message contribution={c} onOpenPerson={onOpenPerson} />
      {c.kept && <p className="notice">{t(`contributions.kept.${c.kept}`)}</p>}
      {as ? (
        <form
          className="edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            void accept(as);
          }}
        >
          {!c.person && (
            <div>
              <p>{t("contributions.choosePerson")}</p>
              <PersonPicker value={person} onChange={setPerson} initial={c.personLabel ?? ""} />
            </div>
          )}
          <label>
            {t(as === "note" ? "contributions.noteText" : "contributions.researchText")}
            <textarea value={text} onChange={(e) => setText(e.target.value)} required maxLength={20000} rows={5} />
          </label>
          {as === "note" && (
            <label className="checkbox">
              <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
              {t("contributions.private")}
            </label>
          )}
          {as === "research" && <p className="hint">{t("contributions.researchPrivate")}</p>}
          <div className="form-buttons">
            <button className="primary" disabled={busy || (!c.person && !person)}>
              {t(as === "note" ? "contributions.saveNote" : "contributions.saveResearch")}
            </button>
            <button type="button" className="secondary" onClick={() => setAs(null)}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      ) : (
        <div className="form-buttons">
          {!c.kept && (
            <>
              <button className="primary" disabled={busy} onClick={() => setAs("note")}>
                <IconNote size={16} /> {t("contributions.keepNote")}
              </button>
              <button className="secondary" disabled={busy} onClick={() => setAs("research")}>
                <IconZoomQuestion size={16} /> {t("contributions.toResearch")}
              </button>
            </>
          )}
          <button className="secondary" disabled={busy} onClick={() => void accept("none")} title={t("contributions.doneHint")}>
            <IconCheck size={16} /> {t("contributions.done")}
          </button>
          <button className="secondary danger" disabled={busy} onClick={() => void run(() => api("POST", `/api/contributions/${c.id}/refuse`, {}))}>
            <IconX size={16} /> {t("contributions.refuse")}
          </button>
        </div>
      )}
    </article>
  );
}
