/**
 * Contexte historique, partagé par la chronologie et la frise : le réglage
 * (masqué, l'essentiel, tout), retenu par l'appareil ; l'affichage d'un fait
 * avec sa référence ; le formulaire d'un fait d'histoire locale.
 *
 * Les faits viennent du serveur (persons/history.ts), déjà réduits aux lieux
 * de l'arbre ou de la personne.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IconPencil, IconTrash, IconX } from "@tabler/icons-react";
import { factYears, type HistoryCategory, type HistoryFact } from "@stemma84/core";
import { api } from "../api.ts";
import { dateForInput, dateText, errorText, getLocale, t, type TextKey } from "../i18n.ts";
import { Buttons, DateField, EditForm, Field, usePlaces, useSave } from "../people/editing.tsx";

/** Un fait reçu ; ceux de l'utilisateur ont en plus leur commune et leur confidentialité. */
export type Fact = HistoryFact & { commune?: string | null; isPrivate?: boolean };

export const HISTORY_MODES = ["off", "main", "all"] as const;
export type HistoryMode = (typeof HISTORY_MODES)[number];

const KEY = "stemma84.history";
const listeners = new Set<() => void>();
function readMode(): HistoryMode {
  try {
    const kept = localStorage.getItem(KEY);
    return HISTORY_MODES.find((m) => m === kept) ?? "main";
  } catch {
    return "main";
  }
}
let mode: HistoryMode | null = null;
const current = () => (mode ??= readMode());

/** Le même réglage pour tous les écrans. */
export function useHistoryMode(): [HistoryMode, (next: HistoryMode) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    current,
    current,
  );
  const set = (next: HistoryMode) => {
    mode = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Navigation privée : le choix vaut jusqu'à la fermeture.
    }
    for (const l of listeners) l();
  };
  return [value, set];
}

/** Les faits à montrer : ceux de l'utilisateur le sont toujours, sauf si tout est masqué. */
export const shownFacts = <F extends HistoryFact>(facts: readonly F[], which: HistoryMode): F[] => (which === "off" ? [] : facts.filter((f) => which === "all" || f.major || f.category === "local"));

export const FACT_COLORS: Record<HistoryCategory, string> = {
  regime: "#64748b",
  war: "#c2410c",
  crisis: "#a16207",
  law: "#2563eb",
  society: "#0f766e",
  invention: "#be185d",
  local: "#7c3aed",
};

export const factText = (f: HistoryFact) => f[getLocale() === "en" ? "en" : "fr"];
export const yearsOf = (f: HistoryFact) => factYears(f, getLocale() === "en" ? "en" : "fr");
const datesOf = (f: HistoryFact) => [dateText(f.date, false), f.end ? dateText(f.end, false) : null].filter(Boolean).join(" – ");

export function HistorySelect() {
  const [value, set] = useHistoryMode();
  return (
    <label className="history-select">
      {t("context.label")}
      <select value={value} onChange={(e) => set(e.target.value as HistoryMode)}>
        {HISTORY_MODES.map((m) => (
          <option key={m} value={m}>
            {t(`context.mode.${m}` as TextKey)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Le détail d'un fait, avec sa référence ; un fait de l'utilisateur se modifie ici. */
export function FactDetail({ fact, onClose, onEdit, onDeleted }: { fact: Fact; onClose: () => void; onEdit?: () => void; onDeleted: () => void }) {
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // La frise remplit l'écran : sans cela, le détail s'ouvrirait hors de la vue.
  useEffect(() => void box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), []);
  const text = factText(fact);
  const remove = () => {
    if (!confirm(t("context.confirmDelete"))) return;
    api("DELETE", `/api/local-facts/${fact.id}`, {}).then(onDeleted, (e: unknown) => setError(errorText(e)));
  };
  return (
    <div ref={box} className="chrono-details card">
      <button type="button" className="icon-button chrono-close" onClick={onClose} title={t("chrono.close")} aria-label={t("chrono.close")}>
        <IconX size={16} />
      </button>
      <p>
        <span className="chrono-swatch history-swatch" style={{ background: FACT_COLORS[fact.category] }} aria-hidden="true" />
        <strong>{text.title}</strong> · {datesOf(fact)} <span className="hint">· {[t(`context.category.${fact.category}` as TextKey), fact.place].filter(Boolean).join(" · ")}</span>
      </p>
      {text.text && <p>{text.text}</p>}
      {(fact.source || fact.url) && (
        <p className="hint">
          {t("context.source")} {fact.source}{" "}
          {fact.url && (
            <a href={fact.url} target="_blank" rel="noreferrer">
              {t("context.openLink")}
            </a>
          )}
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {fact.category === "local" && onEdit && (
        <div className="actions">
          <button type="button" className="secondary small" onClick={onEdit}>
            <IconPencil size={15} /> {t("context.edit")}
          </button>
          <button type="button" className="secondary small" onClick={remove}>
            <IconTrash size={15} /> {t("context.delete")}
          </button>
        </div>
      )}
    </div>
  );
}

/** Ajouter ou modifier un fait d'histoire locale. */
export function LocalFactForm({ fact, onDone, onCancel }: { fact: Fact | null; onDone: () => void; onCancel: () => void }) {
  const places = usePlaces();
  const first = {
    title: fact?.fr.title ?? "",
    date: dateForInput(fact?.date),
    end: dateForInput(fact?.end),
    commune: fact?.commune ?? "",
    departmentCode: fact?.departments[0] ?? "",
    description: fact?.fr.text ?? "",
    source: fact?.source ?? "",
    url: fact?.url ?? "",
    isPrivate: fact?.isPrivate ?? false,
  };
  const [d, setD] = useState(first);
  const set = (patch: Partial<typeof d>) => setD((c) => ({ ...c, ...patch }));
  const { busy, error, run } = useSave(onDone);
  /** Une commune de l'arbre, « Vienne (38) », remplit aussi le département. */
  const commune = (typed: string) => {
    const known = /^(.+) \((\d{2,3}|2[AB])\)$/.exec(typed);
    set(known && places.some((p) => p.short === typed) ? { commune: known[1]!, departmentCode: known[2]! } : { commune: typed });
  };
  return (
    <EditForm
      className="edit-form history-form"
      dirty={JSON.stringify(d) !== JSON.stringify(first)}
      onCancel={onCancel}
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => (fact ? api("PATCH", `/api/local-facts/${fact.id}`, d) : api("POST", "/api/local-facts", d)));
      }}
    >
      <h2>{t(fact ? "context.edit" : "context.add")}</h2>
      <p className="hint">{t("context.formHint")}</p>
      <div className="form-grid">
        <Field label={t("context.title")} wide>
          <input value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder={t("context.titleHint")} required maxLength={200} autoFocus />
        </Field>
        <DateField label={t("context.date")} value={d.date} onChange={(date) => set({ date })} compact />
        <DateField label={t("context.end")} value={d.end} onChange={(end) => set({ end })} compact />
        <Field label={t("context.commune")} hint={t("context.communeHint")}>
          <input value={d.commune} onChange={(e) => commune(e.target.value)} list="history-communes" maxLength={200} />
        </Field>
        <Field label={t("research.department")}>
          <input value={d.departmentCode} onChange={(e) => set({ departmentCode: e.target.value })} maxLength={3} />
        </Field>
        <Field label={t("context.description")} wide>
          <textarea rows={3} value={d.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} />
        </Field>
        <Field label={t("context.sourceField")} wide>
          <input value={d.source} onChange={(e) => set({ source: e.target.value })} placeholder={t("context.sourceHint")} maxLength={500} />
        </Field>
        <Field label={t("research.url")} wide>
          <input type="url" value={d.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" />
        </Field>
        <label className="checkbox wide">
          <input type="checkbox" checked={d.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} /> {t("context.private")}
        </label>
      </div>
      <datalist id="history-communes">
        {places.map((p) => (
          <option key={p.id} value={p.short} />
        ))}
      </datalist>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} keys="ctrlEnter" />
    </EditForm>
  );
}

/** Un fait placé sur la chronologie : son trait, son texte, sa rangée. */
export interface PlacedFact {
  index: number;
  row: number;
  /** Début du texte, dans le trait s'il y tient, sinon à côté. */
  textX: number;
}

/**
 * Range les faits sur quelques rangées, sans chevauchement. Les premiers de la
 * liste ont la priorité ; ce qui ne tient pas est laissé de côté (on zoome).
 */
export function packFacts(items: { from: number; to: number; text: number }[], rows: number, width: number): PlacedFact[] {
  const GAP = 8;
  const PAD = 5;
  const taken: [number, number][][] = Array.from({ length: rows }, () => []);
  const out: PlacedFact[] = [];
  items.forEach(({ from, to, text }, index) => {
    const left = Math.max(0, from);
    const right = Math.min(width, to);
    let [start, end, textX] = [left, right, left + PAD];
    if (right - left < text + 2 * PAD) {
      // À droite du trait, ou à gauche si le bord de l'écran est trop près.
      if (right + PAD + text <= width || left - PAD - text < 0) [end, textX] = [right + PAD + text, right + PAD];
      else [start, textX] = [left - PAD - text, left - PAD - text];
    }
    const row = taken.findIndex((r) => r.every(([a, b]) => end + GAP <= a || start >= b + GAP));
    if (row < 0) return;
    taken[row]!.push([start, end]);
    out.push({ index, row, textX });
  });
  return out;
}
