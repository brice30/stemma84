/**
 * En haut de l'écran Corrections : les décès et les naissances qui manquent
 * forcément dans l'arbre. On ajoute l'événement (sans date, à compléter), un
 * par un ou tous à la fois, ou on écarte la proposition. Rien ne s'affiche
 * quand rien ne manque.
 */
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { eventLabel, People } from "./ResearchScreen.tsx";

interface Missing {
  key: string;
  type: "DEAT" | "BIRT";
  person: { id: string; name: string };
  evidence: { from: "own" | "union" | "child" | "descendant"; type: string; date: string; name: string | null } | null;
}

export function MissingVitals({ onOpenPerson }: { onOpenPerson: (id: string) => void }) {
  const [data, setData] = useState<{ items: Missing[]; ignored: string[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api<{ items: Missing[]; ignored: string[] }>("GET", "/api/corrections/missing").then(setData);
  useEffect(() => {
    load().catch((e) => setError(errorText(e)));
  }, []);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const add = (type: Missing["type"], items: Missing[]) => {
    if (items.length > 1 && !confirm(t("missing.confirm", { count: items.length }))) return;
    void run(() => api("POST", "/api/corrections/missing", { type, personIds: items.map((i) => i.person.id) }));
  };

  if (!data) return error ? <p className="error">{error}</p> : null;
  return (
    <>
      {error && <p className="error">{error}</p>}
      {(["DEAT", "BIRT"] as const).map((type) => {
        const items = data.items.filter((i) => i.type === type);
        if (items.length === 0) return null;
        return (
          <details key={type} className="missing-vitals">
            <summary>{t(`missing.title.${type}`, { count: items.length })}</summary>
            <div className="missing-head">
              <p className="hint">{t(`missing.hint.${type}`)}</p>
              {items.length > 1 && (
                <button type="button" className="secondary" disabled={busy} onClick={() => add(type, items)}>
                  {t("missing.addAll")}
                </button>
              )}
            </div>
            <ul>
              {items.map((i) => (
                <li key={i.key}>
                  <People people={[i.person]} onOpenPerson={onOpenPerson} />
                  <span className="hint">
                    {i.evidence && t(`missing.from.${i.evidence.from}`, { event: eventLabel(i.evidence.type).toLowerCase(), date: i.evidence.date, name: i.evidence.name ?? "" })}
                  </span>
                  <button type="button" className="secondary" disabled={busy} onClick={() => add(type, [i])}>
                    {t("missing.add")}
                  </button>
                  <button type="button" className="link" disabled={busy} title={t("missing.ignoreHint")} onClick={() => void run(() => api("POST", "/api/checks/ignore", { key: i.key }))}>
                    {t("missing.ignore")}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      {data.ignored.length > 0 && (
        <p className="hint">
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                for (const key of data.ignored) await api("POST", "/api/checks/unignore", { key });
              })
            }
          >
            {t("missing.restore", { count: data.ignored.length })}
          </button>
        </p>
      )}
    </>
  );
}
