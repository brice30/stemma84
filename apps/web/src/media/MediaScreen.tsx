/**
 * Médiathèque : toutes les images de l'arbre au même endroit, en vignettes.
 * Images d'actes (rangées dans leur source), portraits et images de lieux, avec les personnes
 * concernées ; filtre par genre et par type d'acte, tri, recherche par nom,
 * visionneuse plein écran, suppression. Les vignettes sont de petites copies ;
 * la visionneuse montre l'image d'origine.
 * On ajoute un média depuis l'acte, la source, la fiche de la personne ou celle du lieu, ou
 * d'un coup en rattachant un dossier d'images déjà classées (FolderImport).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { actOpener } from "../acts/opener.ts";
import { IconForms, IconFolderOpen, IconExternalLink, IconFile, IconFileTypePdf, IconPhoto, IconSearch, IconTrash, IconX } from "@tabler/icons-react";
import { api, isLimitedToBranch } from "../api.ts";
import { errorText, localeTag, t } from "../i18n.ts";
import { countTypes, NO_ACT, typeLabel, typeRank } from "../sources/actTypes.ts";
import { FolderImport } from "./FolderImport.tsx";
import { PageArrows, slideClass, usePageSwipe } from "./pages.tsx";
import { fileUrl, opensAsFile, thumbUrl } from "../sources/SourceImages.tsx";
import { DeleteMedia } from "./DeleteMedia.tsx";
import { useRowsOnScroll } from "./useRowsOnScroll.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { OrderWarning } from "../sources/ImageOrder.tsx";
import { Refile } from "./Refile.tsx";

/** Un acte dont les images ne suivent pas les noms de leurs fichiers (GET /api/media/order-check). */
interface OrderCheck {
  sourceId: string;
  title: string;
  expected: string[];
  expectedNames: string[];
}

/** Les actes dont l'ordre des images est à vérifier, avec de quoi le rétablir. */
function OrderChecks({ checks, canEdit, onOpenSource, onChanged }: { checks: OrderCheck[]; canEdit: boolean; onOpenSource: (id: string) => void; onChanged: () => void }) {
  return (
    <details className="media-order" open={checks.length <= 5}>
      <summary>
        <strong>{t("media.orderTitle")}</strong> <span className="hint">{t("media.orderCount", { count: checks.length })}</span>
      </summary>
      <p className="hint">{t("media.orderIntro")}</p>
      <ul>
        {checks.map((c) => (
          <li key={c.sourceId}>
            <button type="button" className="link" onClick={() => onOpenSource(c.sourceId)} title={t("media.orderOpen")}>
              {c.title}
            </button>
            <OrderWarning sourceId={c.sourceId} expected={c.expected} names={c.expectedNames} canEdit={canEdit} onChanged={onChanged} />
          </li>
        ))}
      </ul>
    </details>
  );
}

interface MediaItem {
  id: string;
  kind: "act" | "portrait" | "place";
  /** Types des actes que l'image montre (BIRT, MARR…, PRESS). */
  types: string[];
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
  source: { id: string; title: string; kind: string; view: string | null } | null;
  people: { id: string; surname: string; given: string }[];
  /** Les autres actes de la même page (le même fichier rangé dans d'autres sources). */
  otherActs?: { sourceId: string; title: string }[];
  /** Lieux que l'image montre (fiche du lieu, écran Lieux). */
  places: { id: string; name: string; kind: string | null; title: string | null }[];
}

type Filter = "all" | "act" | "portrait" | "place" | "unused";
/** Rattaché à rien : ni acte, ni personne, ni lieu. */
const isUnused = (m: MediaItem) => !m.source && m.people.length === 0 && m.places.length === 0;
const inFilter = (m: MediaItem, f: Filter) => f === "all" || (f === "unused" ? isUnused(m) : f === "place" ? m.places.length > 0 : m.kind === f);
/** Types des actes, et genres de l'image pour ses lieux. */
const typesOf = (m: MediaItem) => {
  const all = [...m.types, ...new Set(m.places.flatMap((p) => (p.kind ? [`place:${p.kind}`] : [])))];
  return all.length ? all : [NO_ACT];
};
const placeCaption = (p: MediaItem["places"][number]) => [p.name, p.title].filter(Boolean).join(", ");
/** Ce que l'image montre, en un titre : son acte, sinon sa personne, sinon son lieu. */
const titleOf = (m: MediaItem) => m.source?.title ?? (m.people.map(nameOf).join(", ") || m.places.map(placeCaption).join(", ") || m.fileName);
type Sort = "added" | "type" | "name";
const isPdf = (m: MediaItem) => m.mimeType === "application/pdf";
/** PDF ou TIFF : ouvert dans un nouvel onglet, sans aperçu (la plupart des navigateurs n'affichent pas le TIFF). */
const asFile = (m: MediaItem) => opensAsFile(m.mimeType);
const FileIcon = ({ m, size }: { m: MediaItem; size: number }) => (isPdf(m) ? <IconFileTypePdf size={size} aria-hidden="true" /> : <IconFile size={size} aria-hidden="true" />);
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const nameOf = (p: MediaItem["people"][number]) => [p.surname.toUpperCase(), p.given].filter(Boolean).join(" ") || t("people.unknownName");

export function MediaScreen({ initialUnused, canEdit, isOwner, onOpenPerson, onOpenSource, onOpenPlace }: { initialUnused?: boolean; canEdit: boolean; isOwner: boolean; onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void; onOpenPlace: (id: string) => void }) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>(initialUnused ? "unused" : "all");
  const [type, setType] = useState("");
  const [sort, setSort] = useState<Sort>("added");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [viewing, setViewing] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);
  const openAct = actOpener();
  const [version, setVersion] = useState(0);
  const [checks, setChecks] = useState<OrderCheck[]>([]);

  useEffect(() => {
    api<MediaItem[]>("GET", "/api/media")
      .then(setItems)
      .catch((e) => setError(errorText(e)));
    api<OrderCheck[]>("GET", "/api/media/order-check").then(setChecks, () => setChecks([]));
  }, [version]);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    const list = (items ?? []).filter(
      (m) => inFilter(m, filter) && (!type || typesOf(m).includes(type)) && (!q || fold(`${m.source?.title ?? ""} ${m.fileName} ${m.people.map(nameOf).join(" ")} ${m.places.map((p) => `${placeCaption(p)} ${p.kind ? typeLabel(`place:${p.kind}`) : ""}`).join(" ")}`).includes(q)),
    );
    if (sort === "added") return list;
    const rank = (m: MediaItem) => Math.min(...typesOf(m).map(typeRank));
    return [...list].sort((a, b) => (sort === "type" ? rank(a) - rank(b) || typesOf(a)[0]!.localeCompare(typesOf(b)[0]!) : 0) || titleOf(a).localeCompare(titleOf(b), localeTag(), { numeric: true }));
  }, [items, filter, query, type, sort]);
  /** Types présents et leur nombre d'images ; une page de plusieurs actes compte dans chacun. */
  const types = useMemo(() => {
    return countTypes((items ?? []).flatMap(typesOf));
  }, [items]);
  const list = useRowsOnScroll(shown.length);
  const counts = useMemo(() => ({ all: items?.length ?? 0, act: items?.filter((m) => m.kind === "act").length ?? 0, portrait: items?.filter((m) => m.kind === "portrait").length ?? 0, place: items?.filter((m) => inFilter(m, "place")).length ?? 0, unused: items?.filter(isUnused).length ?? 0 }), [items]);

  const viewer = useRef<HTMLDivElement>(null);
  const [previous, next] = [viewing !== null && viewing > 0, viewing !== null && viewing < shown.length - 1];
  const swipe = usePageSwipe(viewer, { enabled: true, previous, next, onStep: (step) => setViewing((i) => (i === null ? i : i + step)) });
  const turn = useRef(swipe.turn);
  turn.current = swipe.turn;

  // Visionneuse : flèches du clavier et Échap.
  useEffect(() => {
    if (viewing === null || deleting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewing(null);
      if (e.key === "ArrowRight") turn.current(1);
      if (e.key === "ArrowLeft") turn.current(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewing, deleting]);

  if (error) return <p className="error">{error}</p>;
  if (!items) return <p className="hint">{t("common.loading")}</p>;
  const current = viewing === null ? null : shown[viewing];

  return (
    <div className="card media-screen">
      <div className="tracking-head">
        <h1>
          {t("nav.media")} <HelpButton topic="media" />
        </h1>
        <span className="hint">{t("media.count", { shown: shown.length, total: items.length })}</span>
        {canEdit && !isLimitedToBranch() && !importing && (
          <span className="tracking-actions">
            <button type="button" className="secondary" onClick={() => setImporting(true)} title={t("folder.hint")}>
              <IconFolderOpen size={16} /> {t("folder.title")}
            </button>
          </span>
        )}
      </div>
      {importing && <FolderImport onClose={() => setImporting(false)} onDone={() => setVersion((v) => v + 1)} />}
      <p className="hint">{t("media.intro")}</p>
      {isOwner && <Refile onDone={() => setVersion((v) => v + 1)} />}
      {checks.length > 0 && <OrderChecks checks={checks} canEdit={canEdit} onOpenSource={onOpenSource} onChanged={() => setVersion((v) => v + 1)} />}
      <div className="media-toolbar">
        <div className="segmented" role="group" aria-label={t("media.filter")}>
          {(["all", "act", "portrait", "place", "unused"] as const).filter((f) => (f !== "unused" && f !== "place") || counts[f] > 0 || filter === f).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => (setFilter(f), list.reset())}>
              {t(`media.filter.${f}`)} <span className="count">{counts[f]}</span>
            </button>
          ))}
        </div>
        <label className="media-choice">
          {t("media.type")}
          <select value={type} onChange={(e) => (setType(e.target.value), list.reset())}>
            <option value="">{t("media.type.all")}</option>
            {types.map(([x, n]) => (
              <option key={x} value={x}>
                {typeLabel(x)} ({n})
              </option>
            ))}
          </select>
        </label>
        <label className="media-choice">
          {t("media.sort")}
          <select value={sort} onChange={(e) => (setSort(e.target.value as Sort), list.reset())}>
            {(["added", "type", "name"] as const).map((s) => (
              <option key={s} value={s}>
                {t(`media.sort.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="search-field">
          <IconSearch size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => (setQuery(e.target.value), list.reset())} placeholder={t("media.search")} aria-label={t("media.search")} />
        </label>
      </div>

      {items.length === 0 ? (
        <div className="empty media-empty">
          <IconPhoto size={40} aria-hidden="true" />
          <p>{t("media.empty")}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="hint">{t("media.none")}</p>
      ) : (
        <ul className="media-grid" ref={list.grid}>
          {shown.slice(0, list.limit).map((m, i) => (
            <li key={m.id} className="media-tile">
              <button type="button" className="media-thumb" onClick={() => (asFile(m) ? window.open(fileUrl(m.id), "_blank", "noopener") : setViewing(i))} title={t(isPdf(m) ? "media.openPdf" : asFile(m) ? "sourceImages.openFile" : "media.enlarge")}>
                {asFile(m) ? <FileIcon m={m} size={44} /> : <img src={thumbUrl(m.id)} alt="" loading="lazy" />}
                <span className={`media-kind kind-${m.kind}`}>{typesOf(m)[0] === NO_ACT || (m.kind === "portrait" && !m.types.length) ? t(`media.kind.${m.kind}`) : typesOf(m).map(typeLabel).join(", ")}</span>
                {m.otherActs && m.otherActs.length > 0 && (
                  <span className="media-acts" title={t("media.severalActsHint")}>{t("media.severalActs", { count: m.otherActs.length + 1 })}</span>
                )}
              </button>
              {canEdit && !isLimitedToBranch() && (
                <button type="button" className="icon-button media-delete" onClick={() => setDeleting(m.id)} title={t("media.delete")} aria-label={t("media.delete")}>
                  <IconTrash size={15} />
                </button>
              )}
              <div className="media-caption">
                {m.source ? (
                  <button type="button" className="link" onClick={() => onOpenSource(m.source!.id)} title={t("media.openSource")}>
                    {m.source.title}
                    {m.source.view && <span className="hint"> · {t("media.view", { view: m.source.view })}</span>}
                  </button>
                ) : (
                  m.places.length === 0 && <span className="hint">{m.fileName}</span>
                )}
                {m.otherActs && m.otherActs.length > 0 && (
                  <span className="page-acts">
                    {t("sourceImages.samePage")}{" "}
                    {m.otherActs.map((a, i) => (
                      <span key={a.sourceId}>
                        {i > 0 && ", "}
                        <button type="button" className="link" onClick={() => onOpenSource(a.sourceId)}>
                          {a.title}
                        </button>
                      </span>
                    ))}
                  </span>
                )}
                {m.places.map((p) => (
                  <button key={p.id} type="button" className="link" onClick={() => onOpenPlace(p.id)} title={t("media.openPlace")}>
                    {placeCaption(p)}
                  </button>
                ))}
                {m.people.length > 0 && (
                  <span className="media-people">
                    {m.people.slice(0, 4).map((p) => (
                      <button key={p.id} type="button" className="chip" onClick={() => onOpenPerson(p.id)}>
                        {nameOf(p)}
                      </button>
                    ))}
                    {m.people.length > 4 && <span className="hint">+{m.people.length - 4}</span>}
                  </span>
                )}
              </div>
            </li>
          ))}
          {shown.length > list.limit && (
            <li ref={list.end} className="list-end">
              <button type="button" className="secondary more-button" onClick={list.more}>
                {t("media.more", { count: list.step })}
              </button>
            </li>
          )}
        </ul>
      )}

      {deleting && (
        <DeleteMedia
          ids={[deleting]}
          onCancel={() => setDeleting(null)}
          onDone={() => {
            setDeleting(null);
            setViewing(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
      {current && viewing !== null && (
        <div
          ref={viewer}
          className="media-viewer"
          role="dialog"
          aria-modal="true"
          aria-label={titleOf(current)}
          onClickCapture={swipe.clickCapture}
          onClick={() => setViewing(null)}
          onPointerDown={swipe.down}
          onPointerMove={swipe.move}
          onPointerUp={swipe.up}
          onPointerCancel={swipe.cancel}
        >
          <div className="media-viewer-bar" onClick={(e) => e.stopPropagation()}>
            <span className="media-viewer-title">
              {titleOf(current)} · {viewing + 1}/{shown.length}
            </span>
            {canEdit && openAct && current.source && current.source.kind !== "press" && (
              <button type="button" className="secondary" onClick={() => openAct(current.source!.id)} title={t("actEntry.openHint")}>
                <IconForms size={16} /> {t("actEntry.open")}
              </button>
            )}
            <a className="icon-button" href={fileUrl(current.id)} target="_blank" rel="noopener" title={t("media.original")} aria-label={t("media.original")}>
              <IconExternalLink size={18} />
            </a>
            <button type="button" className="icon-button" onClick={() => setViewing(null)} title={t("common.close")} aria-label={t("common.close")}>
              <IconX size={20} />
            </button>
          </div>
          {asFile(current) && <FileIcon m={current} size={80} />}
          {[-1, 0, 1].map((side) => {
            const page = shown[viewing + side];
            if (!page || asFile(page)) return null;
            const here = side === 0;
            return <img key={page.id} className={slideClass(side)} src={fileUrl(page.id)} alt={here ? page.fileName : ""} aria-hidden={!here} draggable={false} onClick={(e) => e.stopPropagation()} />;
          })}
          <PageArrows previous={previous} next={next} onTurn={swipe.turn} />
        </div>
      )}
    </div>
  );
}
