/**
 * GEDCOM import: choose a file, see what it contains (nothing stored), then
 * import. The server takes a backup just before importing.
 */
import { useState, type DragEvent } from "react";
import { IconFileUpload, IconCircleCheck, IconAlertTriangle } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t, type TextKey } from "../i18n.ts";

interface Report {
  sourceSoftware: string | null;
  counts: Record<string, number>;
  warnings: string[];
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
        <h1>{t("gedcom.title")}</h1>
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
          <input type="file" accept=".ged,.gedcom,text/plain" onChange={(e) => void choose(e.target.files?.[0])} />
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
                <strong>{(report.counts[key] ?? 0).toLocaleString("fr-FR")}</strong>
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
                {report.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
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
            <IconCircleCheck size={18} style={{ verticalAlign: -4 }} /> {t("gedcom.done", { count: (report.counts.persons ?? 0).toLocaleString("fr-FR") })}
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="primary" onClick={onDone}>{t("gedcom.see")}</button>
            <button className="secondary" onClick={() => { setDone(false); setReport(null); setFile(null); }}>{t("gedcom.other")}</button>
          </div>
        </div>
      )}
      <p className="hint">{t("gedcom.export.soon")}</p>
    </div>
  );
}
