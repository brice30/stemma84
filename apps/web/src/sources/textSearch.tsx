/**
 * Recherche dans le texte des actes (GET /api/sources/search), à côté de celle
 * sur les titres : extraits sous chaque source trouvée, mots surlignés jusque
 * dans la transcription. Les deux cases sont retenues sur cet appareil.
 */
import { useEffect, useState, type ReactNode } from "react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

export interface TextHit {
  id: string;
  snippets: string[];
  words: string[];
}
const NONE: ReadonlyMap<string, TextHit> = new Map();
const TEXTS_KEY = "stemma84.searchTexts";
const NEAR_KEY = "stemma84.searchNear";

/** Le texte, ses mots cherchés surlignés. `words` : sans accents ni majuscules. */
export function Highlight({ text, words }: { text: string; words?: string[] }) {
  if (!words?.length) return <>{text}</>;
  const wanted = new Set(words);
  const out: ReactNode[] = [];
  let from = 0;
  for (const m of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    if (!wanted.has(fold(m[0]))) continue;
    out.push(text.slice(from, m.index), <mark key={m.index}>{m[0]}</mark>);
    from = m.index + m[0].length;
  }
  return (
    <>
      {out}
      {text.slice(from)}
    </>
  );
}

export function useTextSearch(query: string): { hits: ReadonlyMap<string, TextHit>; options: ReactNode } {
  const [on, setOn] = useState(() => localStorage.getItem(TEXTS_KEY) !== "0");
  const [near, setNear] = useState(() => localStorage.getItem(NEAR_KEY) === "1");
  const [hits, setHits] = useState(NONE);
  const [error, setError] = useState("");
  const q = query.trim();
  const active = on && q.length >= 2;
  useEffect(() => {
    setError("");
    if (!active) return setHits(NONE);
    let current = true;
    // On attend une petite pause dans la frappe.
    const wait = setTimeout(() => {
      api<TextHit[]>("GET", `/api/sources/search?q=${encodeURIComponent(q)}${near ? "&near=1" : ""}`).then(
        (list) => current && setHits(new Map(list.map((h) => [h.id, h]))),
        (e: unknown) => current && setError(errorText(e)),
      );
    }, 250);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [q, near, active]);
  const box = (value: boolean, set: (v: boolean) => void, key: string, label: string, hint: string) => (
    <label title={hint}>
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => {
          set(e.target.checked);
          localStorage.setItem(key, e.target.checked ? "1" : "0");
        }}
      />{" "}
      {label}
    </label>
  );
  return {
    hits,
    options: (
      <div className="text-search-options">
        {box(on, setOn, TEXTS_KEY, t("sources.inTexts"), t("sources.inTextsHint"))}
        {on && box(near, setNear, NEAR_KEY, t("sources.near"), t("sources.nearHint"))}
        {active && hits.size > 0 && <span className="hint">{t("sources.textHits", { count: hits.size })}</span>}
        {error && <span className="error">{error}</span>}
      </div>
    ),
  };
}
