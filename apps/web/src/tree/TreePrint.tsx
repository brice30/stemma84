/**
 * Écran d'impression de l'arbre : les réglages, l'aperçu de chaque feuille, puis
 * l'impression par le navigateur (ou « Enregistrer en PDF », au bon format).
 * Le dessin est calculé dans treePrint.ts, en millimètres.
 *
 * Quand l'écriture devient trop petite, l'écran propose la découpe par branche :
 * une feuille par branche, sans limite de générations.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconChevronLeft, IconChevronRight, IconPrinter, IconScissors, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, localeTag, t, yearText } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { knownDepth, OVERLAP, PAPERS, planPrint, READABLE_PT, tilesOf, type Drawing, type Paper, type PersonText, type PrintData, type PrintOptions, type PrintTexts, type Sheet, type Tile } from "./treePrint.ts";

const KEY = "stemma84.tree.print";
const SPANS = [180, 240, 360];
const MAX_DOWN = 10;
type Dates = "none" | "years" | "full";
/** Réglages retenus sur cet appareil ; le reste dépend de l'arbre ouvert. */
interface Kept {
  paper: Paper;
  landscape: boolean;
  colours: boolean;
  sosa: boolean;
  legend: boolean;
  dates: Dates;
  places: boolean;
  mask: boolean;
  tiled: boolean;
}
const DEFAULTS: Kept = { paper: "A3", landscape: true, colours: true, sosa: false, legend: true, dates: "years", places: false, mask: true, tiled: false };
function readKept(): Kept {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Kept>;
    // Masquer les vivants repart toujours coché : une feuille imprimée circule.
    return { ...DEFAULTS, ...saved, paper: saved.paper && saved.paper in PAPERS ? saved.paper : DEFAULTS.paper, mask: true };
  } catch {
    return DEFAULTS;
  }
}

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
let pen: CanvasRenderingContext2D | null = null;
function measure(text: string, bold: boolean): number {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return text.length * 0.6;
  pen.font = `${bold ? 600 : 400} 100px ${FONT}`;
  return pen.measureText(text).width / 100;
}

/** Une feuille, ou la partie qu'en montre une feuille A4 (`part`). `name` : unique dans la page. */
function SheetDrawing({ sheet, name, part, cuts }: { sheet: Sheet; name: string; part?: { x: number; y: number; w: number; h: number }; cuts?: ReturnType<typeof tilesOf> | null }) {
  const box = part ?? { x: 0, y: 0, w: sheet.width, h: sheet.height };
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} style={{ width: `${box.w}mm`, height: `${box.h}mm` }} fontFamily={FONT} role="img" aria-label={t("treePrint.preview")}>
      {!part && <rect width={sheet.width} height={sheet.height} fill="#ffffff" />}
      {sheet.shapes.map((s, i) => {
        if (s.kind === "path") return <path key={i} d={s.d} fill={s.fill} stroke={s.stroke} strokeWidth={s.width} />;
        const look = { fontSize: s.size, fontWeight: s.bold ? 600 : 400, fill: s.muted ? "#4b5563" : "#111827" };
        if (s.kind === "arc")
          return (
            <g key={i}>
              <path id={`${name}-${i}`} d={s.d} fill="none" />
              <text {...look}>
                <textPath href={`#${name}-${i}`} startOffset="50%" textAnchor="middle">
                  {s.text}
                </textPath>
              </text>
            </g>
          );
        return (
          <text key={i} {...look} textAnchor={s.anchor} transform={`translate(${s.x} ${s.y})${s.rotate ? ` rotate(${s.rotate})` : ""}`}>
            {s.text}
          </text>
        );
      })}
      {cuts &&
        [
          ...Array.from({ length: cuts.cols - 1 }, (_, i) => `M${(i + 1) * (cuts.w - OVERLAP) + OVERLAP / 2} 0V${sheet.height}`),
          ...Array.from({ length: cuts.rows - 1 }, (_, i) => `M0 ${(i + 1) * (cuts.h - OVERLAP) + OVERLAP / 2}H${sheet.width}`),
        ].map((d) => <path key={d} d={d} stroke="#d85a30" strokeWidth={sheet.width / 400} strokeDasharray={sheet.width / 90} />)}
    </svg>
  );
}

/** Toutes les pages, invisibles à l'écran, seules visibles à l'impression. */
function PrintPages({ sheets, tiled }: { sheets: Sheet[]; tiled: boolean }) {
  const cut = tiled ? tilesOf(sheets[0]!.width, sheets[0]!.height) : null;
  const [w, h] = cut ? (cut.landscape ? [297, 210] : [210, 297]) : [sheets[0]!.width, sheets[0]!.height];
  return createPortal(
    <div className="tree-print-pages">
      <style>{`@media print { @page { size: ${w}mm ${h}mm; margin: 0; } }`}</style>
      {sheets.flatMap((sheet) =>
        cut
          ? cut.tiles.map((tile: Tile, i) => {
              const [col, row] = [i % cut.cols, Math.floor(i / cut.cols)];
              return (
                <div key={`${sheet.number}-${i}`} className="tree-print-page" style={{ width: `${w}mm`, height: `${h}mm` }}>
                  <div className="tree-print-tile" style={{ width: `${cut.w}mm`, height: `${cut.h}mm` }}>
                    <SheetDrawing sheet={sheet} name={`print-${sheet.number}-${i}`} part={{ ...tile, w: cut.w, h: cut.h }} />
                    {/* La bande à recouvrir par la feuille suivante. */}
                    {col < cut.cols - 1 && <span className="tree-print-fold right" style={{ right: `${OVERLAP}mm` }} />}
                    {row < cut.rows - 1 && <span className="tree-print-fold bottom" style={{ bottom: `${OVERLAP}mm` }} />}
                  </div>
                  <small>
                    {t("treePrint.tile", { row: row + 1, col: col + 1 })}
                    {sheets.length > 1 && ` · ${t("treePrint.sheetShort", { n: sheet.number })}`}
                  </small>
                </div>
              );
            })
          : [
              <div key={sheet.number} className="tree-print-page" style={{ width: `${w}mm`, height: `${h}mm` }}>
                <SheetDrawing sheet={sheet} name={`print-${sheet.number}`} />
              </div>,
            ],
      )}
    </div>,
    document.body,
  );
}

export function TreePrint({ rootId, drawing: initial, up, down: initialDown, span: initialSpan, onClose }: { rootId: string; drawing: Drawing; up: number; down: number; span: number; onClose: () => void }) {
  const [kept, setKept] = useState(readKept);
  const keep = (change: Partial<Kept>) => {
    const next = { ...kept, ...change };
    setKept(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const [drawing, setDrawing] = useState(initial);
  const [total, setTotal] = useState(up);
  const [down, setDown] = useState(initialDown);
  const [span, setSpan] = useState(initialSpan);
  const [split, setSplit] = useState(false);
  const [perSheet, setPerSheet] = useState(0);
  const [title, setTitle] = useState<string | null>(null);
  const [data, setData] = useState<PrintData | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [printed, setPrinted] = useState<{ sheets: Sheet[]; tiled: boolean } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<PrintData>("GET", `/api/tree/print?${new URLSearchParams({ id: rootId, down: String(MAX_DOWN) })}`).then(setData, (e: unknown) => setError(errorText(e)));
  }, [rootId]);
  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // Échap ferme d'abord l'aide, si elle est ouverte par-dessus.
      if (e.key === "Escape" && !document.querySelector(".help-dialog[open]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const known = useMemo(() => (data ? Math.max(1, knownDepth(data, rootId)) : 1), [data, rootId]);
  const generations = Math.min(total, known);
  const { paper, landscape, colours, sosa, legend, dates, places, mask, tiled } = kept;

  const person = useMemo(() => {
    const texts = new Map<string, PersonText>();
    return (id: string): PersonText => {
      const done = texts.get(id);
      if (done) return done;
      const p = data!.people[id]!;
      const hidden = mask ? data!.masked[id] : undefined;
      let text: PersonText;
      if (hidden) text = { surname: t(`treePrint.masked.${hidden}`), given: "", life: [] };
      else {
        const d = data!.details[id];
        const event = (sign: string, e?: { date: string | null; place: string | null }) => {
          const said = [dates === "full" && e?.date ? dateText(e.date, false) : "", places ? e?.place : ""].filter(Boolean).join(", ");
          return said && `${sign} ${said}`;
        };
        const years = yearText(p.birthYear) || yearText(p.deathYear) ? `${yearText(p.birthYear) ?? ""}–${yearText(p.deathYear) ?? ""}` : "";
        const life = [...(dates === "years" ? [years] : []), ...(dates === "full" || places ? [event("°", d?.birth), event("†", d?.death)] : [])];
        text = { surname: p.surname.toUpperCase() || (p.given ? "" : t("people.unknownName")), given: p.given, life: life.filter((x): x is string => Boolean(x)) };
      }
      texts.set(id, text);
      return text;
    };
  }, [data, mask, dates, places]);

  // Sans titre choisi : jamais le nom d'une personne masquée.
  const heading = title ?? (data ? (mask && data.masked[rootId] ? t("treePrint.titleAnonymous") : t("treePrint.titleOf", { name: `${person(rootId).given} ${person(rootId).surname}`.trim() })) : "");
  const options: PrintOptions = { drawing, paper, landscape, total: generations, down, split, perSheet, span, colours, sosa, legend, title: heading };
  // Un grand arbre prend un instant à répartir : la saisie du titre n'attend pas l'aperçu.
  const wanted = useDeferredValue(JSON.stringify(options));
  const plan = useMemo(() => {
    if (!data) return null;
    const texts: PrintTexts = {
      person,
      measure,
      branch: (name, n) => t("treePrint.branch", { name, sosa: n }),
      from: (n) => t("treePrint.from", { n }),
      sheet: (n, count) => t("treePrint.sheet", { n, count }),
      lineages: [t("treePrint.lineage.0"), t("treePrint.lineage.1"), t("treePrint.lineage.2"), t("treePrint.lineage.3")],
      arrow: t("treePrint.arrow"),
      footer: `Stemma84, ${new Date().toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" })}`,
    };
    return planPrint(data, JSON.parse(wanted) as PrintOptions, texts);
  }, [data, person, wanted]);
  useEffect(() => {
    setPage(0);
    setPrinted(null);
  }, [plan, tiled]);

  const small = !plan || plan.minPt < READABLE_PT;
  const sheets = plan?.sheets ?? [];
  const sheet = sheets[Math.min(page, sheets.length - 1)];
  const cuts = tiled && paper !== "A4" && sheet ? tilesOf(sheet.width, sheet.height) : null;
  const paperCount = sheets.length * (cuts?.tiles.length ?? 1);

  useEffect(() => {
    if (!printed) return;
    // Le nom proposé pour le PDF est le titre de la page.
    const before = document.title;
    document.title = heading || before;
    const wait = setTimeout(() => {
      window.print();
      document.title = before;
    }, 60);
    return () => {
      clearTimeout(wait);
      document.title = before;
    };
  }, [printed]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = (key: "colours" | "sosa" | "legend" | "places" | "mask" | "tiled", disabled = false) => (
    <label>
      <input type="checkbox" checked={kept[key]} disabled={disabled} onChange={(e) => keep({ [key]: e.target.checked })} /> {t(`treePrint.${key}`)}
    </label>
  );
  const numbers = (from: number, to: number) =>
    Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => (
      <option key={i} value={from + i}>
        {from + i}
      </option>
    ));

  return createPortal(
    <div className="modal-backdrop">
      <div className="modal card tree-print" role="dialog" aria-modal="true" aria-labelledby="tree-print-title" tabIndex={-1} ref={dialog}>
        <div className="tree-print-head">
          <h2 id="tree-print-title">
            {t("treePrint.title")} <HelpButton topic="treePrint" />
          </h2>
          <button type="button" className="icon-button" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>
            <IconX size={20} />
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        {!data && !error && <p className="hint">{t("common.loading")}</p>}
        {data && (
          <div className="tree-print-body">
            <div className="tree-print-options">
              <label>
                {t("treePrint.drawing")}
                <select value={drawing} onChange={(e) => setDrawing(e.target.value as Drawing)}>
                  {(["fan", "cards", "hourglass"] as const).map((d) => (
                    <option key={d} value={d}>
                      {t(`tree.mode.${d}`)}
                    </option>
                  ))}
                </select>
              </label>
              {drawing === "fan" && (
                <label>
                  {t("tree.span")}
                  <select value={span} onChange={(e) => setSpan(Number(e.target.value))}>
                    {SPANS.map((d) => (
                      <option key={d} value={d}>
                        {d}°
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {t("treePrint.generations")}
                <select value={generations} onChange={(e) => setTotal(Number(e.target.value))}>
                  {Array.from({ length: known }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === known ? t("treePrint.allKnown", { n }) : n}
                    </option>
                  ))}
                </select>
              </label>
              {drawing === "hourglass" && (
                <label>
                  {t("tree.generationsDown")}
                  <select value={down} onChange={(e) => setDown(Number(e.target.value))}>
                    {numbers(1, MAX_DOWN)}
                  </select>
                </label>
              )}
              <label>
                {t("treePrint.paper")}
                <select value={paper} onChange={(e) => keep({ paper: e.target.value as Paper })}>
                  {Object.keys(PAPERS).map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                {t("treePrint.direction")}
                <select value={landscape ? "l" : "p"} onChange={(e) => keep({ landscape: e.target.value === "l" })}>
                  <option value="l">{t("treePrint.landscape")}</option>
                  <option value="p">{t("treePrint.portrait")}</option>
                </select>
              </label>
              <label>
                {t("treePrint.split")}
                <select value={split ? "1" : "0"} onChange={(e) => setSplit(e.target.value === "1")}>
                  <option value="0">{t("treePrint.oneSheet")}</option>
                  <option value="1">{t("treePrint.byBranch")}</option>
                </select>
              </label>
              {split && (
                <label>
                  {t("treePrint.perSheet")}
                  <select value={perSheet} onChange={(e) => setPerSheet(Number(e.target.value))}>
                    <option value={0}>{t("treePrint.auto")}</option>
                    {numbers(2, Math.min(12, Math.max(2, generations)))}
                  </select>
                </label>
              )}
              <label>
                {t("treePrint.dates")}
                <select value={dates} onChange={(e) => keep({ dates: e.target.value as Dates })}>
                  {(["none", "years", "full"] as const).map((d) => (
                    <option key={d} value={d}>
                      {t(`treePrint.dates.${d}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("treePrint.heading")}
                <input value={heading} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <div className="tree-print-checks">
                {check("places")}
                {check("sosa")}
                {check("colours")}
                {check("legend")}
                {check("mask")}
                {check("tiled", paper === "A4")}
              </div>
            </div>
            <div className="tree-print-view">
              <p className={small ? "tree-print-small" : "hint"} aria-live="polite">
                {plan
                  ? `${t(paperCount > 1 ? "treePrint.papers" : "treePrint.paperOne", { count: paperCount, paper: cuts ? "A4" : paper })} ${t("treePrint.smallest", { pt: plan.minPt.toLocaleString(localeTag(), { maximumFractionDigits: 1 }) })}`
                  : t("treePrint.tooMany")}{" "}
                {small && t(split ? "treePrint.tooSmallSplit" : "treePrint.tooSmall")}
              </p>
              {small && !split && generations > 2 && (
                <button type="button" className="primary" onClick={() => setSplit(true)}>
                  <IconScissors size={16} aria-hidden="true" /> {t("treePrint.splitNow")}
                </button>
              )}
              {sheets.length > 1 && (
                <div className="tree-print-pager">
                  <button type="button" className="icon-button" disabled={page === 0} onClick={() => setPage(page - 1)} title={t("treePrint.previous")} aria-label={t("treePrint.previous")}>
                    <IconChevronLeft size={18} />
                  </button>
                  <select value={page} onChange={(e) => setPage(Number(e.target.value))} aria-label={t("treePrint.preview")}>
                    {sheets.map((s, i) => {
                      const p = person(s.roots[0]!.id);
                      return (
                        <option key={s.number} value={i}>
                          {`${s.number} / ${sheets.length} · ${p.surname} ${p.given} (Sosa ${s.roots[0]!.sosa})${s.roots.length > 1 ? ` + ${s.roots.length - 1}` : ""}`}
                        </option>
                      );
                    })}
                  </select>
                  <button type="button" className="icon-button" disabled={page >= sheets.length - 1} onClick={() => setPage(page + 1)} title={t("treePrint.next")} aria-label={t("treePrint.next")}>
                    <IconChevronRight size={18} />
                  </button>
                </div>
              )}
              {sheet && (
                <div className="tree-print-sheet">
                  <SheetDrawing sheet={sheet} name="preview" cuts={cuts} />
                </div>
              )}
            </div>
          </div>
        )}
        <div className="tree-print-foot">
          <span className="hint">{t("treePrint.pdfHint", { paper: cuts ? "A4" : paper })}</span>
          <button type="button" className="secondary" onClick={onClose}>
            {t("common.close")}
          </button>
          <button type="button" className="primary" disabled={!sheets.length} onClick={() => setPrinted({ sheets, tiled: cuts !== null })}>
            <IconPrinter size={16} aria-hidden="true" /> {t("treePrint.print")}
          </button>
        </div>
      </div>
      {printed && <PrintPages {...printed} />}
    </div>,
    document.body,
  );
}
