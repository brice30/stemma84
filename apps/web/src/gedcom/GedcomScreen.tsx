/**
 * GEDCOM import: choose a file, see what it contains (nothing stored), then
 * import. The server takes a backup just before importing.
 * Below, the export: a .ged file (or a ZIP with the images), with a choice of what goes in.
 */
import { useState, type DragEvent } from "react";
import { IconFileUpload, IconCircleCheck, IconAlertTriangle, IconDownload } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, hasText, localeTag, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";

interface Report {
  sourceSoftware: string | null;
  counts: Record<string, number>;
  warnings: string[];
  /** Les mêmes remarques en codes, pour les écrire dans la langue choisie. */
  notices?: { code: string; values: Record<string, string | number> }[];
  keptAsFound: Record<string, number>;
  unreadableDates: number;
}

const COUNTS = ["persons", "families", "events", "places", "sources", "citations", "repositories", "notes", "research_tasks"];
const MAX_BYTES = 50 * 1024 * 1024;

export function GedcomScreen({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<{ name: string; content: string } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [currentPersons, setCurrentPersons] = useState(0);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState<"" | "reading" | "importing">("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);

  async function choose(chosen: File | undefined) {
    if (!chosen) return;
    setError("");
    setReport(null);
    setDone(false);
    setReplace(false);
    if (chosen.size > MAX_BYTES) return setError(t("error.file_too_big"));
    setBusy("reading");
    try {
      const content = await chosen.text();
      setFile({ name: chosen.name, content });
      const answer = await api<{ report: Report; currentPersons: number }>("POST", "/api/gedcom/analyse", { content });
      setReport(answer.report);
      setCurrentPersons(answer.currentPersons);
    } catch (e) {
      setError(errorText(e));
      setFile(null);
    } finally {
      setBusy("");
    }
  }

  async function runImport() {
    if (!file) return;
    setError("");
    setBusy("importing");
    try {
      await api("POST", "/api/gedcom/import", { content: file.content, fileName: file.name, replace: currentPersons > 0 && replace });
      setDone(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    void choose(e.dataTransfer.files[0]);
  }

  const kept = report ? Object.values(report.keptAsFound).reduce((a, b) => a + b, 0) : 0;
  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <div>
        <h1>
          {t("gedcom.title")} <HelpButton topic="gedcom" />
        </h1>
        <p className="hint">{t("gedcom.intro")}</p>
      </div>

      {!done && (
        <label
          className={`dropzone ${over ? "over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
        >
          <IconFileUpload size={34} stroke={1.5} />
          <div>
            <strong>{busy === "reading" && file ? t("gedcom.reading", { name: file.name }) : t("gedcom.drop")}</strong>
          </div>
          {/* Pas de filtre « accept » : sur iPad et iPhone, iOS ne connaît pas l'extension .ged et grise alors
              tous les fichiers GEDCOM. Le serveur vérifie le contenu et refuse ce qui n'est pas un GEDCOM. */}
          <input type="file" onChange={(e) => void choose(e.target.files?.[0])} />
        </label>
      )}

      {error && <p className="error">{error}</p>}

      {report && file && !done && (
        <div className="card stack" style={{ width: "100%" }}>
          <div>
            <h2>{t("gedcom.report", { name: file.name })}</h2>
            {report.sourceSoftware && <p className="hint">{t("gedcom.software", { name: report.sourceSoftware })}</p>}
          </div>
          <div className="stats">
            {COUNTS.map((key) => (
              <div className="stat" key={key}>
                <span>{t(`gedcom.count.${key}` as TextKey)}</span>
                <strong>{(report.counts[key] ?? 0).toLocaleString(localeTag())}</strong>
              </div>
            ))}
          </div>
          {report.warnings.length === 0 ? (
            <p className="success"><IconCircleCheck size={16} style={{ verticalAlign: -3 }} /> {t("gedcom.noWarnings")}</p>
          ) : (
            <details>
              <summary className="warning">
                <IconAlertTriangle size={16} style={{ verticalAlign: -3 }} /> {t("gedcom.warnings", { count: report.warnings.length })}
              </summary>
              <ul className="warnings">
                {report.warnings.map((w, i) => {
                  const notice = report.notices?.[i];
                  const key = notice ? `gedcom.notice.${notice.code}` : "";
                  return <li key={i}>{notice && hasText(key) ? t(key, notice.values) : w}</li>;
                })}
              </ul>
            </details>
          )}
          {kept > 0 && <p className="hint">{t("gedcom.kept", { count: kept })}</p>}
          {currentPersons > 0 && (
            <>
              <p className="notice warn">{t("gedcom.replaceWarning", { count: currentPersons })}</p>
              <label className="checkbox">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                {t("gedcom.replaceConfirm")}
              </label>
            </>
          )}
          <button className="primary" disabled={busy !== "" || (currentPersons > 0 && !replace)} onClick={() => void runImport()}>
            {busy === "importing" ? t("gedcom.importing") : t("gedcom.import")}
          </button>
        </div>
      )}

      {done && report && (
        <div className="card stack" style={{ width: "100%" }}>
          <p className="success">
            <IconCircleCheck size={18} style={{ verticalAlign: -4 }} /> {t("gedcom.done", { count: (report.counts.persons ?? 0).toLocaleString(localeTag()) })}
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="primary" onClick={onDone}>{t("gedcom.see")}</button>
            <button className="secondary" onClick={() => { setDone(false); setReport(null); setFile(null); }}>{t("gedcom.other")}</button>
          </div>
        </div>
      )}
      <ExportPanel />
    </div>
  );
}

/** Téléchargement de l'arbre entier en GEDCOM. */
function ExportPanel() {
  /** Ce qui est écrit dans le fichier : tout, au départ. */
  const [parts, setParts] = useState({ private: true, living: true, notes: true, sources: true, research: true, media: true });
  const [mediaAs, setMediaAs] = useState<"names" | "zip">("names");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams();
      for (const part of ["private", "living", "notes", "sources", "research"] as const) if (!parts[part]) query.set(part, "without");
      query.set("media", parts.media ? mediaAs : "none");
      const response = await fetch(`/api/gedcom/export?${query}`, { credentials: "same-origin" });
      if (!response.ok) throw new Error(String(response.status));
      const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "stemma84.ged";
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError(t("gedcom.export.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card stack">
      <h2>{t("gedcom.export.title")}</h2>
      <p className="hint">{t("gedcom.export.intro")}</p>
      <fieldset className="export-parts">
        <legend>{t("gedcom.export.parts")}</legend>
        {(["living", "private", "sources", "notes", "research", "media"] as const).map((part) => (
          <label key={part} className="checkbox">
            <input type="checkbox" checked={parts[part]} onChange={(e) => setParts({ ...parts, [part]: e.target.checked })} />
            <span>
              {t(`gedcom.export.part.${part}`)} <span className="hint">{t(`gedcom.export.part.${part}.hint`)}</span>
            </span>
          </label>
        ))}
        {parts.media && (
          <div className="export-media" role="radiogroup" aria-label={t("gedcom.export.part.media")}>
            {(["names", "zip"] as const).map((as) => (
              <label key={as} className="checkbox">
                <input type="radio" name="export-media" checked={mediaAs === as} onChange={() => setMediaAs(as)} />
                {t(`gedcom.export.media.${as}`)}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <div>
        <button type="button" className="primary" disabled={busy} onClick={() => void download()}>
          <IconDownload size={18} stroke={1.75} />
          {busy ? t("gedcom.export.busy") : t(parts.media && mediaAs === "zip" ? "gedcom.export.downloadZip" : "gedcom.export.download")}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
