/**
 * Réglages → Dictionnaires → Noms de famille : les façons d'écrire un même nom
 * (DUPONT, DUPOND). En haut, les noms qui se ressemblent, à juger d'un clic ;
 * dessous, chaque nom avec ses variantes. Aucune fiche n'est réécrite.
 * Voir apps/server/src/persons/surnames.ts.
 */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { IconPlus, IconX } from "@tabler/icons-react";
import { fold } from "@stemma84/core";
import { api, isLimitedToBranch } from "../api.ts";
import { errorText, t } from "../i18n.ts";

interface Surname {
  name: string;
  persons: number;
  variants: string[];
}
interface Suggestion {
  a: string;
  b: string;
  personsA: number;
  personsB: number;
  likeness: "sound" | "close";
}
const FIRST = 8;

export function Surnames({ query }: { query: string }) {
  const [data, setData] = useState<{ surnames: Surname[]; suggestions: Suggestion[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const canEdit = !isLimitedToBranch();
  const load = useCallback(() => api<{ surnames: Surname[]; suggestions: Suggestion[] }>("GET", "/api/dictionaries/surnames").then(setData, (e: unknown) => setError(errorText(e))), []);
  useEffect(() => void load(), [load]);
  const q = fold(query.trim());
  const shown = useMemo(() => (data?.surnames ?? []).filter((s) => !q || [s.name, ...s.variants].some((n) => fold(n).includes(q))), [data, q]);
  const run = async (path: string, body: unknown) => {
    setBusy(true);
    setError("");
    try {
      await api("POST", `/api/dictionaries/surnames/${path}`, body);
      setAdding(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const add = (e: FormEvent, name: string) => {
    e.preventDefault();
    if (value.trim()) void run("link", { a: name, b: value.trim(), same: true });
  };

  if (!data) return error ? <p className="error">{error}</p> : <p className="hint">{t("common.loading")}</p>;
  const suggestions = data.suggestions.filter((s) => !q || fold(`${s.a} ${s.b}`).includes(q));
  return (
    <>
      <p className="hint">{t("surnames.intro")}</p>
      {error && <p className="error">{error}</p>}
      {canEdit && suggestions.length > 0 && (
        <section className="surname-suggestions">
          <h3>{t("surnames.suggestions", { count: suggestions.length })}</h3>
          <ul className="plain-list">
            {(all ? suggestions : suggestions.slice(0, FIRST)).map((s) => (
              <li key={`${s.a}|${s.b}`}>
                <span>
                  <strong>{s.a}</strong> <span className="hint">({s.personsA})</span> · <strong>{s.b}</strong> <span className="hint">({s.personsB})</span>
                  <span className="hint"> · {t(s.likeness === "sound" ? "surnames.sound" : "surnames.close")}</span>
                </span>
                <span className="surname-choice">
                  <button type="button" className="secondary small" disabled={busy} onClick={() => void run("link", { a: s.a, b: s.b, same: true })}>
                    {t("surnames.same")}
                  </button>
                  <button type="button" className="secondary small" disabled={busy} onClick={() => void run("link", { a: s.a, b: s.b, same: false })}>
                    {t("surnames.different")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {!all && suggestions.length > FIRST && (
            <button type="button" className="link" onClick={() => setAll(true)}>
              {t("surnames.showAll", { count: suggestions.length })}
            </button>
          )}
        </section>
      )}
      <p className="hint">{t("surnames.count", { count: data.surnames.length })}</p>
      {shown.length === 0 ? (
        <p className="hint">{t("dict.none")}</p>
      ) : (
        <ul className="plain-list dict-list">
          {shown.map((s) => (
            <li key={s.name} className="dict-row">
              <strong>{s.name}</strong>
              <span className="hint"> · {t("surnames.persons", { count: s.persons })}</span>
              {s.variants.map((v) => (
                <span key={v} className="chip surname-variant">
                  {v}
                  {canEdit && (
                    <button type="button" className="icon-button" disabled={busy} onClick={() => void run("separate", { name: v })} title={t("surnames.separate", { name: v })} aria-label={t("surnames.separate", { name: v })}>
                      <IconX size={12} />
                    </button>
                  )}
                </span>
              ))}
              {canEdit && adding !== s.name && (
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => {
                    setAdding(s.name);
                    setValue("");
                  }}
                  title={t("surnames.add")}
                  aria-label={t("surnames.addTo", { name: s.name })}
                >
                  <IconPlus size={16} />
                </button>
              )}
              {adding === s.name && (
                <form className="dict-edit" onSubmit={(e) => add(e, s.name)}>
                  <input value={value} onChange={(e) => setValue(e.target.value)} autoFocus list="dict-surnames" placeholder={t("surnames.otherSpelling")} aria-label={t("surnames.otherSpelling")} />
                  <button className="primary small" disabled={busy || !value.trim()}>
                    {t("surnames.add")}
                  </button>
                  <button type="button" className="secondary small" onClick={() => setAdding(null)}>
                    {t("common.cancel")}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <datalist id="dict-surnames">
        {data.surnames.map((s) => (
          <option key={s.name} value={s.name} />
        ))}
      </datalist>
    </>
  );
}
