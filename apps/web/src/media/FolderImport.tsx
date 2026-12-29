/**
 * « Rattacher un dossier » : on choisit sur son ordinateur un dossier d'images
 * d'actes déjà classées (comme celui d'un ancien logiciel), Stemma84 lit le nom
 * de chaque fichier et propose la source où le ranger. Rien n'est envoyé avant
 * validation : d'abord les noms seulement, puis les fichiers cochés, un par un.
 *
 * - Source trouvée : l'image y est ajoutée (rangée et renommée comme les autres).
 * - Événement trouvé sans source : une source est créée, citée sur l'événement,
 *   et l'image y est ajoutée.
 * - Événement trouvé sans source, mais l'acte est peut-être déjà dans l'arbre
 *   (« à confirmer ») : la ligne n'est pas cochée tant qu'on n'a pas choisi entre
 *   cet acte, qui sera cité sur l'événement, et une nouvelle source.
 * - Plusieurs sources possibles : on choisit dans la liste.
 * - Déjà présente ou rien trouvé : la ligne n'est pas cochée.
 *
 * Les fichiers partent dans l'ordre de leurs noms (vue 9 avant vue 10), et le
 * serveur range chaque image à sa place parmi celles de l'acte ; à la fin, l'ordre
 * des images des actes reçus est contrôlé (GET /api/media/order-check).
 */
import { useMemo, useState } from "react";
import { IconFolderOpen, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { eventLabel } from "../research/ResearchScreen.tsx";
import { formatNotices, readAsDataUrl } from "../sources/SourceImages.tsx";
import { existingSourceText, type ExistingSource } from "../sources/existing.ts";

/** Choix « créer une nouvelle source » d'une ligne à confirmer. */
const NEW = "new";

interface Match {
  status: "known" | "source" | "event" | "confirm" | "ambiguous" | "none";
  sourceId: string | null;
  sourceTitle: string | null;
  eventId: string | null;
  eventType: string | null;
  person: string | null;
  view: string | null;
  newSourceTitle: string | null;
  newSourceKind: string | null;
  candidates: ExistingSource[];
}
interface Row {
  file: File;
  path: string;
  match: Match;
  /** Source choisie pour une ligne « à choisir » ou « à confirmer » (NEW : en créer une). */
  chosen: string;
  checked: boolean;
  result?: "done" | "error";
}

/** Images et PDF seulement ; les fichiers cachés (« .DS_Store », « Thumbs.db ») sont écartés. */
const ACCEPTED = /\.(jpe?g|png|webp|tiff?|bmp|pdf)$/i;
/** Taille maximale d'une image d'acte acceptée par le serveur (30 Mo). */
const MAX_BYTES = 30 * 1024 * 1024;
const STATUS_ORDER: Match["status"][] = ["confirm", "source", "event", "ambiguous", "none", "known"];

export function FolderImport({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [skipped, setSkipped] = useState(0);

  const choose = async (list: FileList | null) => {
    if (!list) return;
    setError("");
    const files = [...list].filter((f) => ACCEPTED.test(f.name) && !f.name.startsWith("."));
    setSkipped(list.length - files.length);
    if (files.length === 0) return setRows([]);
    setBusy(true);
    try {
      const paths = files.map((f) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
      const { results } = await api<{ results: Match[] }>("POST", "/api/media/match", { files: files.map((f, i) => ({ path: paths[i], size: f.size })) });
      const next = files.map((file, i) => {
        const match = results[i]!;
        return { file, path: paths[i]!, match, chosen: "", checked: (match.status === "source" || match.status === "event") && file.size <= MAX_BYTES };
      });
      next.sort((a, b) => STATUS_ORDER.indexOf(a.match.status) - STATUS_ORDER.indexOf(b.match.status) || a.path.localeCompare(b.path, "fr", { numeric: true }));
      setRows(next);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(() => {
    const c: Record<Match["status"], number> = { source: 0, event: 0, confirm: 0, ambiguous: 0, none: 0, known: 0 };
    for (const r of rows ?? []) c[r.match.status]++;
    return c;
  }, [rows]);
  /** Ligne qui attend un choix : rien n'est envoyé sans lui. */
  const undecided = (r: Row) => (r.match.status === "ambiguous" || r.match.status === "confirm") && !r.chosen;
  const toSend = (rows ?? []).filter((r) => r.checked && !r.result && !undecided(r));
  const update = (index: number, patch: Partial<Row>) => setRows((list) => list!.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  /** Les images d'un même acte (recto, verso) vont ensemble : un seul choix pour toutes. */
  const confirmAct = (row: Row, chosen: string) =>
    setRows((list) =>
      list!.map((r) => (r === row || (r.match.status === "confirm" && r.match.eventId === row.match.eventId && !r.result) ? { ...r, chosen, checked: Boolean(chosen) && r.file.size <= MAX_BYTES } : r)),
    );

  const send = async () => {
    if (!rows) return;
    setBusy(true);
    setError("");
    setNotice("");
    const sent: { name: string; notice?: string }[] = [];
    const received = new Set<string>();
    // Source créée pour un événement : les autres images du même acte (verso, vue suivante) y vont aussi.
    const createdFor = new Map<string, string>();
    /** Sources existantes déjà citées sur leur événement pendant cet envoi. */
    const citedOn = new Set<string>();
    setProgress({ done: 0, total: toSend.length });
    let done = 0;
    const next = [...rows];
    for (let i = 0; i < next.length; i++) {
      const r = next[i]!;
      if (!toSend.includes(r)) continue;
      try {
        const create = r.match.status === "event" || (r.match.status === "confirm" && r.chosen === NEW);
        let sourceId = r.match.status === "ambiguous" || r.match.status === "confirm" ? r.chosen : r.match.sourceId;
        if (r.match.status === "confirm" && !create && !citedOn.has(`${sourceId}|${r.match.eventId}`)) {
          // L'acte était déjà là : l'événement le cite, comme il aurait cité une source neuve.
          await api("POST", "/api/citations", { eventId: r.match.eventId, sourceId });
          citedOn.add(`${sourceId}|${r.match.eventId}`);
        }
        if (create && createdFor.has(r.match.eventId!)) sourceId = createdFor.get(r.match.eventId!)!;
        else if (create) {
          // Une source neuve, citée sur l'événement ; son titre se met ensuite à la norme tout seul.
          const cited = await api<{ sourceId: string }>("POST", "/api/citations", {
            eventId: r.match.eventId,
            newSource: { title: r.match.newSourceTitle, kind: r.match.newSourceKind ?? "civil", view: r.match.view ?? "" },
          });
          sourceId = cited.sourceId;
          createdFor.set(r.match.eventId!, sourceId);
        }
        const answer = await api<{ notice?: string }>("POST", `/api/sources/${sourceId}/images`, { data: await readAsDataUrl(r.file), fileName: r.file.name, view: r.match.view });
        sent.push({ name: r.file.name, notice: answer?.notice });
        received.add(sourceId!);
        next[i] = { ...r, result: "done", checked: false };
      } catch (e) {
        next[i] = { ...r, result: "error" };
        setError(errorText(e));
      }
      done++;
      setProgress({ done, total: toSend.length });
      setRows([...next]);
    }
    // Vérifie l'ordre des images des actes qui en ont reçu (le serveur range chaque image à sa place d'après son nom).
    let order = "";
    if (received.size) {
      try {
        const issues = await api<unknown[]>("GET", `/api/media/order-check?sources=${[...received].join(",")}`);
        order = issues.length ? t("folder.orderIssues", { count: issues.length }) : t("folder.orderChecked");
      } catch {
        // Le contrôle est un plus : l'import est fait.
      }
    }
    setBusy(false);
    setNotice([formatNotices(sent), order].filter(Boolean).join("\n"));
    onDone();
  };

  const proposal = (r: Row, index: number) => {
    const m = r.match;
    if (r.result === "done") return <span className="chip task-found">{t("folder.sent")}</span>;
    switch (m.status) {
      case "source":
        return (
          <>
            {m.sourceTitle}
            {m.view && <span className="hint"> · {t("media.view", { view: m.view })}</span>}
          </>
        );
      case "event":
        return (
          <>
            <span className="chip task-in_progress">{t("folder.newSource")}</span> {m.newSourceTitle}
          </>
        );
      case "confirm":
        return (
          <div className="folder-confirm">
            <span className="chip task-in_progress">{t("folder.maybeExists")}</span>
            <select value={r.chosen} disabled={busy} onChange={(e) => confirmAct(r, e.target.value)} aria-label={t("folder.confirmChoose")}>
              <option value="">{t("folder.confirmChoose")}</option>
              {m.candidates.map((c) => (
                <option key={c.sourceId} value={c.sourceId}>
                  {t("existing.use", { source: existingSourceText(c) })}
                </option>
              ))}
              <option value={NEW}>{t("existing.create", { title: m.newSourceTitle ?? "" })}</option>
            </select>
          </div>
        );
      case "ambiguous":
        return (
          <select value={r.chosen} onChange={(e) => update(index, { chosen: e.target.value, checked: Boolean(e.target.value) })} aria-label={t("folder.choose")}>
            <option value="">{t("folder.choose")}</option>
            {m.candidates.map((c) => (
              <option key={c.sourceId} value={c.sourceId}>
                {c.title}
              </option>
            ))}
          </select>
        );
      case "known":
        return <span className="hint">{t("folder.known")}</span>;
      default:
        return <span className="hint">{m.person ? t("folder.noneFor", { name: m.person }) : t("folder.none")}</span>;
    }
  };

  return (
    <section className="folder-import" aria-label={t("folder.title")}>
      <div className="place-detail-head">
        <h2>
          <IconFolderOpen size={20} /> {t("folder.title")}
        </h2>
        <button type="button" className="icon-button" onClick={onClose} disabled={busy} title={t("common.close")} aria-label={t("common.close")}>
          <IconX size={18} />
        </button>
      </div>
      <p className="hint">{t("folder.intro")}</p>
      <label className="secondary folder-pick">
        <IconFolderOpen size={16} /> {t("folder.pick")}
        {/* webkitdirectory : le navigateur fait choisir un dossier entier, sous-dossiers compris. */}
        <input type="file" multiple disabled={busy} {...{ webkitdirectory: "", directory: "" }} onChange={(e) => void choose(e.target.files)} />
      </label>
      {busy && !progress && <p className="hint">{t("folder.reading")}</p>}
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice pre">{notice}</p>}
      {rows && rows.length === 0 && <p className="hint">{t("folder.empty")}</p>}
      {rows && rows.length > 0 && (
        <>
          <p className="folder-summary">
            {t("folder.summary", { total: rows.length, source: counts.source, event: counts.event, confirm: counts.confirm, ambiguous: counts.ambiguous, none: counts.none, known: counts.known })}
            {skipped > 0 && <span className="hint"> {t("folder.skipped", { count: skipped })}</span>}
          </p>
          {counts.confirm > 0 && <p className="notice">{t("folder.confirmHint")}</p>}
          <div className="table-scroll folder-table">
            <table className="table data-table">
              <thead>
                <tr>
                  <th className="narrow center select-cell" scope="col">
                    <span className="visually-hidden">{t("table.selectRow")}</span>
                  </th>
                  <th scope="col">{t("folder.file")}</th>
                  <th scope="col">{t("folder.read")}</th>
                  <th scope="col">{t("folder.proposal")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.path} className={r.result === "error" ? "row-error" : undefined}>
                    <td className="narrow center select-cell">
                      <input
                        type="checkbox"
                        aria-label={t("table.selectRow")}
                        checked={r.checked}
                        disabled={busy || r.result === "done" || r.match.status === "none" || r.match.status === "known" || r.file.size > MAX_BYTES || undecided(r)}
                        onChange={(e) => update(i, { checked: e.target.checked })}
                      />
                    </td>
                    <td className="folder-path" title={r.path}>
                      {r.path}
                      {r.file.size > MAX_BYTES && <span className="error"> · {t("folder.tooBig")}</span>}
                    </td>
                    <td className="hint">{[r.match.eventType && eventLabel(r.match.eventType), r.match.person].filter(Boolean).join(" · ")}</td>
                    <td>{proposal(r, i)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row-actions">
            <button type="button" className="primary" disabled={busy || toSend.length === 0} onClick={() => void send()}>
              {progress && busy ? t("folder.sending", { done: progress.done, total: progress.total }) : t("folder.send", { count: toSend.length })}
            </button>
            {progress && !busy && <span className="notice">{t("folder.finished", { count: progress.done })}</span>}
          </div>
        </>
      )}
    </section>
  );
}
