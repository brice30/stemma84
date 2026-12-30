/**
 * GEDCOM import: choose a file, see what it contains (nothing stored), then
 * import. The server takes a backup just before importing. A .ged file is sent
 * as text; an archive (.gdz, or .zip exported by Stemma84) goes to the server's
 * disk first, and its images are stored after the tree, with their progress.
 * Below, the export: GEDCOM 5.5.1 or 7.0, alone or with the images, with a choice of what goes in.
 */
import { apiUrl } from "../treeBase.ts";
import { useEffect, useState, type DragEvent } from "react";
import { IconFileUpload, IconCircleCheck, IconAlertTriangle, IconDownload } from "@tabler/icons-react";
import { api, uploadFile } from "../api.ts";
import { errorText, hasText, localeTag, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";

interface Report {
  gedcomVersion?: string | null;
  sourceSoftware: string | null;
  counts: Record<string, number>;
  warnings: string[];
  /** Les mêmes remarques en codes, pour les écrire dans la langue choisie. */
  notices?: { code: string; values: Record<string, string | number> }[];
  keptAsFound: Record<string, number>;
  unreadableDates: number;
  /** Images citées sans que leur fichier soit dans l'archive. */
  missingMedia?: number;
}

interface MediaProgress {
  done: number;
  total: number;
  stored: number;
  skipped: string[];
  finished: boolean;
}

/** Une archive ZIP commence par « PK », quel que soit son nom (.gdz, .zip). */
async function isArchive(file: File): Promise<boolean> {
  const start = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  return start[0] === 0x50 && start[1] === 0x4b;
}

const COUNTS = ["persons", "families", "events", "places", "sources", "citations", "repositories", "notes", "research_tasks", "media"];
const MAX_BYTES = 50 * 1024 * 1024;

export function GedcomScreen({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<{ name: string; content?: string; uploadId?: string } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [currentPersons, setCurrentPersons] = useState(0);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState<"" | "sending" | "reading" | "importing" | "media">("");
  /** Avancement de l'envoi d'une archive (0 à 1), puis du rangement de ses images. */
  const [sent, setSent] = useState(0);
  const [media, setMedia] = useState<MediaProgress | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  // Fermer la page pendant l'envoi ou l'import demande confirmation.
  const working = busy !== "" && busy !== "reading";
  useEffect(() => {
    if (!working) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [working]);

  async function choose(chosen: File | undefined) {
    if (!chosen) return;
    setError("");
    setReport(null);
    setDone(false);
    setReplace(false);
    setMedia(null);
    // L'archive choisie avant, si elle n'a pas servi, n'a plus à occuper le serveur.
    if (file?.uploadId && !done) void api("DELETE", `/api/gedcom/upload/${file.uploadId}`).catch(() => {});
    try {
      let body: { content: string } | { uploadId: string };
      if (await isArchive(chosen)) {
        setSent(0);
        setBusy("sending");
        body = await uploadFile<{ uploadId: string }>("/api/gedcom/upload", chosen, setSent);
      } else {
        if (chosen.size > MAX_BYTES) return setError(t("error.file_too_big"));
        body = { content: await chosen.text() };
      }
      setBusy("reading");
      setFile({ name: chosen.name, ...body });
      const answer = await api<{ report: Report; currentPersons: number }>("POST", "/api/gedcom/analyse", body);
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
      const { name, ...body } = file;
      const answer = await api<{ media: number }>("POST", "/api/gedcom/import", { ...body, fileName: name, replace: currentPersons > 0 && replace });
      if (file.uploadId && answer.media > 0) {
        setMedia({ done: 0, total: answer.media, stored: 0, skipped: [], finished: false });
        setBusy("media");
        for (let step: MediaProgress | null = null; !step?.finished; ) {
          try {
            step = await api<MediaProgress>("POST", `/api/gedcom/upload/${file.uploadId}/media`);
            setMedia(step);
          } catch (e) {
            // Le serveur convertit déjà d'autres images : on repasse un peu plus tard.
            if ((e as { code?: string }).code !== "server_busy") throw e;
            await new Promise((resolve) => setTimeout(resolve, 3000));
          }
        }
      }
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

  // Les identifiants techniques (UID) sont gardés aussi, mais ce ne sont pas des données de l'utilisateur.
  const kept = report ? Object.entries(report.keptAsFound).reduce((n, [tag, count]) => (/_?UID$/.test(tag) ? n : n + count), 0) : 0;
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
            <strong>
              {busy === "sending" ? t("gedcom.sending", { percent: Math.round(sent * 100) }) : busy === "reading" && file ? t("gedcom.reading", { name: file.name }) : t("gedcom.drop")}
            </strong>
            {busy === "" && <div className="hint">{t("gedcom.dropHint")}</div>}
          </div>
          {/* Pas de filtre « accept » : sur iPad et iPhone, iOS ne connaît pas l'extension .ged et grise alors
              tous les fichiers GEDCOM. Le serveur vérifie le contenu et refuse ce qui n'est pas un GEDCOM. */}
          <input
            type="file"
            disabled={busy !== ""}
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      )}

      {error && <p className="error">{error}</p>}

      {report && file && !done && (
        <div className="card stack" style={{ width: "100%" }}>
          <div>
            <h2>{t("gedcom.report", { name: file.name })}</h2>
            {(report.sourceSoftware || report.gedcomVersion) && (
              <p className="hint">
                {[report.sourceSoftware && t("gedcom.software", { name: report.sourceSoftware }), report.gedcomVersion && `GEDCOM ${report.gedcomVersion}`].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <div className="stats">
            {COUNTS.filter((key) => key !== "media" || (report.counts.media ?? 0) > 0).map((key) => (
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
          {(report.missingMedia ?? 0) > 0 && <p className="hint">{t("gedcom.missingMedia", { count: report.missingMedia! })}</p>}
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
            {busy === "importing" || busy === "media" ? t("gedcom.importing") : t("gedcom.import")}
          </button>
          {busy === "media" && media && (
            <div className="sync-progress" role="status">
              <progress value={media.done} max={media.total} />
              <span>{t("gedcom.storingMedia", { done: media.done, total: media.total })}</span>
            </div>
          )}
        </div>
      )}

      {done && report && (
        <div className="card stack" style={{ width: "100%" }}>
          <p className="success">
            <IconCircleCheck size={18} style={{ verticalAlign: -4 }} /> {t("gedcom.done", { count: (report.counts.persons ?? 0).toLocaleString(localeTag()) })}
          </p>
          {media && media.stored > 0 && <p>{t("gedcom.mediaDone", { count: media.stored })}</p>}
          {media && media.skipped.length > 0 && <p className="notice warn">{t("gedcom.mediaSkipped", { names: media.skipped.join(", ") })}</p>}
          <div style={{ display: "flex", gap: 8 }}>
            <button className="primary" onClick={onDone}>{t("gedcom.see")}</button>
            <button className="secondary" onClick={() => { setDone(false); setReport(null); setFile(null); setMedia(null); }}>{t("gedcom.other")}</button>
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
  /** 5.5.1 : lue par tous les logiciels ; 7 : la version récente. */
  const [version, setVersion] = useState<"5" | "7">("5");
  const [mediaAs, setMediaAs] = useState<"names" | "zip">("names");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams();
      for (const part of ["private", "living", "notes", "sources", "research"] as const) if (!parts[part]) query.set(part, "without");
      if (version === "7") query.set("version", "7");
      query.set("media", parts.media ? mediaAs : "none");
      const response = await fetch(apiUrl(`/api/gedcom/export?${query}`), { credentials: "same-origin" });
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
        <legend>{t("gedcom.export.version")}</legend>
        {(["5", "7"] as const).map((v) => (
          <label key={v} className="checkbox">
            <input type="radio" name="export-version" checked={version === v} onChange={() => setVersion(v)} />
            <span>
              {t(`gedcom.export.version.${v}`)} <span className="hint">{t(`gedcom.export.version.${v}.hint`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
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
                {t(as === "zip" && version === "7" ? "gedcom.export.media.gdz" : `gedcom.export.media.${as}`)}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <div>
        <button type="button" className="primary" disabled={busy} onClick={() => void download()}>
          <IconDownload size={18} stroke={1.75} />
          {busy ? t("gedcom.export.busy") : t(parts.media && mediaAs === "zip" ? (version === "7" ? "gedcom.export.downloadGdz" : "gedcom.export.downloadZip") : "gedcom.export.download")}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
