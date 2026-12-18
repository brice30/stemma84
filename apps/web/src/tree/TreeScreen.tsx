/**
 * Écran « Arbre » : les cartes autour d'une personne (voir layout.ts), ou
 * l'éventail de ses ancêtres (voir fan.ts), au choix.
 *
 * - Un clic sur une carte centre l'arbre sur cette personne ; un double-clic
 *   ouvre sa fiche (le bouton « Ouvrir la fiche » fait de même au clavier).
 * - On déplace l'arbre en le faisant glisser (souris ou doigt), on zoome à la
 *   molette, en pinçant, ou avec les boutons − et +.
 * - Les cases « + » en pointillés ajoutent un père ou une mère ; sous la barre,
 *   le choix du conjoint et l'ajout d'un enfant ou d'un conjoint.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { IconArrowsMaximize, IconChevronUp, IconHome, IconHomeStar, IconMinus, IconPlus, IconUser, IconUserPlus } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { RelativeForm, type Relation } from "../people/editing.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { portraitUrl } from "../people/Portrait.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import { layoutTree, type Card, type TreeData, type TreePerson } from "./layout.ts";
import { fanLayout, type FanSector } from "./fan.ts";
import { FanChart } from "./FanChart.tsx";

const UP_KEY = "stemma84.tree.up";
const MODE_KEY = "stemma84.tree.mode";
const SPAN_KEY = "stemma84.tree.span";
const SPANS = [180, 240, 360];
type Mode = "cards" | "fan";
const MIN_SCALE = 0.02;
const MAX_UP = 15;
const MAX_SCALE = 2;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const nameOf = (p: TreePerson) => [p.surname, p.given].filter(Boolean).join(" ") || t("people.unknownName");
const initialsOf = (p: TreePerson) => `${p.given.charAt(0)}${p.surname.charAt(0)}`.toUpperCase() || "?";


interface Adding {
  relation: Relation;
  base: TreePerson;
  familyId?: string;
}

export function TreeScreen({
  initialId,
  canEdit,
  isOwner,
  onOpenPerson,
}: {
  /** Personne à centrer ; sans elle, l'individu principal. */
  initialId?: string;
  canEdit: boolean;
  /** Seul le propriétaire choisit l'individu principal. */
  isOwner: boolean;
  onOpenPerson: (id: string) => void;
}) {
  const [rootId, setRootId] = useState<string | undefined>(initialId);
  const [up, setUp] = useState(() => clamp(Number(localStorage.getItem(UP_KEY)) || 4, 1, MAX_UP));
  const [tree, setTree] = useState<TreeData | null>(null);
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === "fan" ? "fan" : "cards"));
  const [span, setSpan] = useState(() => (SPANS.includes(Number(localStorage.getItem(SPAN_KEY))) ? Number(localStorage.getItem(SPAN_KEY)) : 240));
  const [error, setError] = useState("");
  const [unionIndex, setUnionIndex] = useState(0);
  const [adding, setAdding] = useState<Adding | null>(null);
  const [version, setVersion] = useState(0);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    const query = new URLSearchParams({ up: String(up) });
    if (rootId) query.set("id", rootId);
    api<TreeData>("GET", `/api/tree?${query}`)
      .then((data) => {
        setTree(data);
        setError("");
      })
      .catch((e) => setError(errorText(e)));
  }, [rootId, up, version]);

  const cardLayout = useMemo(() => (tree && mode === "cards" ? layoutTree(tree, up, unionIndex, canEdit) : null), [tree, mode, up, unionIndex, canEdit]);
  const fan = useMemo(() => (tree && mode === "fan" ? fanLayout(tree, up, span, canEdit) : null), [tree, mode, up, span, canEdit]);
  /** Ce que la vue déplace et zoome : taille du dessin et point à centrer. */
  const layout = cardLayout ?? fan;

  // --- Déplacement et zoom ---------------------------------------------------
  const viewport = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, s: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;

  /**
   * fitAll : tout l'arbre à l'écran, aussi petit qu'il le faut (10 générations et plus).
   * Sinon : la personne centrale au milieu, à une échelle lisible (0,5 au moins).
   */
  const centre = useCallback(
    (fitAll: boolean) => {
      const box = viewport.current?.getBoundingClientRect();
      if (!box || !layout) return;
      const fit = Math.min((box.width - 24) / layout.width, (box.height - 24) / layout.height);
      if (fitAll) {
        const s = clamp(fit, MIN_SCALE, 1);
        setView({ s, x: (box.width - layout.width * s) / 2, y: (box.height - layout.height * s) / 2 });
      } else {
        const s = clamp(fit, 0.5, 1);
        setView({ s, x: box.width / 2 - layout.focus.x * s, y: box.height / 2 - layout.focus.y * s });
      }
    },
    [layout],
  );
  useLayoutEffect(() => centre(true), [centre]);
  // Fenêtre redimensionnée ou téléphone tourné : on recentre sur la personne.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    let last = `${el.clientWidth}x${el.clientHeight}`;
    const observer = new ResizeObserver(() => {
      const size = `${el.clientWidth}x${el.clientHeight}`;
      if (size !== last) {
        last = size;
        centre(true);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [centre]);

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const box = viewport.current?.getBoundingClientRect();
    if (!box) return;
    const px = cx ?? box.width / 2;
    const py = cy ?? box.height / 2;
    setView((v) => {
      const s = clamp(v.s * factor, MIN_SCALE, MAX_SCALE);
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };

  // La molette zoome autour du pointeur ; l'écouteur doit pouvoir empêcher le défilement de la page.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - box.left, e.clientY - box.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [tree]);

  // Glisser pour déplacer, pincer à deux doigts pour zoomer.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ moved: boolean; startX: number; startY: number; pinch: number | null }>({ moved: false, startX: 0, startY: 0, pinch: null });
  const onPointerDown = (e: ReactPointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) drag.current = { moved: false, startX: e.clientX, startY: e.clientY, pinch: null };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const box = viewport.current!.getBoundingClientRect();
    if (pointers.current.size === 2) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (drag.current.pinch) zoomAt(distance / drag.current.pinch, (a!.x + b!.x) / 2 - box.left, (a!.y + b!.y) / 2 - box.top);
      drag.current.pinch = distance;
      drag.current.moved = true;
      return;
    }
    if (!drag.current.moved && Math.hypot(e.clientX - drag.current.startX, e.clientY - drag.current.startY) < 5) return;
    if (!drag.current.moved) {
      drag.current.moved = true;
      viewport.current?.setPointerCapture(e.pointerId);
    }
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) drag.current.pinch = null;
  };

  // Un clic centre, un double-clic ouvre la fiche : le clic attend un instant de savoir s'il est double.
  const clickTimer = useRef<number | undefined>(undefined);
  const onCardClick = (id: string) => {
    if (drag.current.moved) return;
    window.clearTimeout(clickTimer.current);
    clickTimer.current = window.setTimeout(() => {
      if (id !== tree?.rootId) {
        setUnionIndex(0);
        setRootId(id);
      }
    }, 250);
  };
  const onCardDoubleClick = (id: string) => {
    window.clearTimeout(clickTimer.current);
    onOpenPerson(id);
  };
  useEffect(() => () => window.clearTimeout(clickTimer.current), []);

  const changeMode = (value: Mode) => {
    setMode(value);
    localStorage.setItem(MODE_KEY, value);
  };
  const changeSpan = (value: number) => {
    setSpan(value);
    localStorage.setItem(SPAN_KEY, String(value));
  };
  const changeUp = (value: number) => {
    setUp(value);
    localStorage.setItem(UP_KEY, String(value));
  };

  if (error) return <p className="error">{error}</p>;
  if (!tree) return <p className="hint">{t("common.loading")}</p>;
  if (!tree.rootId || !layout) {
    return (
      <div className="card empty">
        <h2>{t("nav.tree")}</h2>
        <p className="hint">{t("tree.empty")}</p>
      </div>
    );
  }
  const root = tree.people[tree.rootId]!;
  const union = tree.unions[Math.min(unionIndex, tree.unions.length - 1)];
  const partnerName = (u: (typeof tree.unions)[number]) => (u.partnerId ? nameOf(tree.people[u.partnerId]!) : t("tree.unknownPartner"));

  const makeMain = async (id: string) => {
    try {
      const prefs = await api<{ general: Record<string, unknown> }>("GET", "/api/preferences");
      await api("PUT", "/api/preferences", { ...prefs, general: { ...prefs.general, rootPersonId: id } });
      setVersion((v) => v + 1);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const addFromCard = (card: Extract<Card, { kind: "add" }> | NonNullable<FanSector["add"]>) =>
    setAdding({ relation: card.relation, base: tree.people[card.childId]!, familyId: card.familyId ?? undefined });

  return (
    <div className="card tree-screen">
      <div className="tree-toolbar">
        <div className="tree-who">
          <h1>
            {nameOf(root)}
            {tree.mainId === root.id && <span className="chip tree-main-chip">{t("tree.isMain")}</span>}
          </h1>
          {choosing ? (
            <PersonPicker
              value={null}
              onChange={(p: PersonListItem | null) => {
                setChoosing(false);
                if (p) {
                  setUnionIndex(0);
                  setRootId(p.id);
                }
              }}
            />
          ) : (
            <button type="button" className="link" onClick={() => setChoosing(true)}>
              {t("tree.choose")}
            </button>
          )}
        </div>
        <span className="tree-actions">
          {tree.mainId && tree.mainId !== root.id && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setUnionIndex(0);
                setRootId(tree.mainId!);
              }}
              title={t("tree.backToMainHint")}
            >
              <IconHome size={16} /> {t("tree.backToMain")}
            </button>
          )}
          {isOwner && tree.mainId !== root.id && (
            <button type="button" className="secondary" onClick={() => void makeMain(root.id)} title={t("tree.makeMainHint")}>
              <IconHomeStar size={16} /> {t("tree.makeMain")}
            </button>
          )}
          <button type="button" className="secondary" onClick={() => onOpenPerson(root.id)}>
            <IconUser size={16} /> {t("tree.openRecord")}
          </button>
          <span className="segmented" role="group" aria-label={t("tree.display")}>
            {(["cards", "fan"] as const).map((m) => (
              <button key={m} type="button" className={mode === m ? "active" : ""} aria-pressed={mode === m} onClick={() => changeMode(m)}>
                {t(m === "cards" ? "tree.cards" : "tree.fan")}
              </button>
            ))}
          </span>
          {mode === "fan" && (
            <label className="tree-generations">
              {t("tree.span")}
              <select value={span} onChange={(e) => changeSpan(Number(e.target.value))}>
                {SPANS.map((d) => (
                  <option key={d} value={d}>
                    {d}°
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="tree-generations">
            {t("tree.generations")}
            <select value={up} onChange={(e) => changeUp(Number(e.target.value))}>
              {Array.from({ length: MAX_UP }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span className="zoom-buttons" role="group" aria-label={t("tree.zoom")}>
            <button type="button" className="icon-button" onClick={() => zoomAt(1 / 1.25)} title={t("tree.zoomOut")} aria-label={t("tree.zoomOut")}>
              <IconMinus size={16} />
            </button>
            <button type="button" className="icon-button" onClick={() => zoomAt(1.25)} title={t("tree.zoomIn")} aria-label={t("tree.zoomIn")}>
              <IconPlus size={16} />
            </button>
            <button type="button" className="icon-button" onClick={() => centre(true)} title={t("tree.fit")} aria-label={t("tree.fit")}>
              <IconArrowsMaximize size={16} />
            </button>
          </span>
        </span>
      </div>

      <div className="tree-union-bar">
        {tree.unions.length > 1 && (
          <label>
            {t("tree.union")}
            <select value={Math.min(unionIndex, tree.unions.length - 1)} onChange={(e) => setUnionIndex(Number(e.target.value))}>
              {tree.unions.map((u, i) => (
                <option key={u.familyId} value={i}>
                  {t("tree.unionWith", { n: i + 1, total: tree.unions.length, name: partnerName(u) })}
                </option>
              ))}
            </select>
          </label>
        )}
        {canEdit && (
          <>
            <button type="button" className="secondary" onClick={() => setAdding({ relation: "child", base: root, familyId: union?.familyId })}>
              <IconUserPlus size={16} /> {t("tree.addChild")}
            </button>
            <button type="button" className="secondary" onClick={() => setAdding({ relation: "partner", base: root })}>
              <IconUserPlus size={16} /> {t("tree.addPartner")}
            </button>
          </>
        )}
        <span className="hint tree-help">{t("tree.help")}</span>
      </div>

      {adding && (
        <div className="tree-form">
          <RelativeForm
            key={`${adding.relation}-${adding.base.id}`}
            baseId={adding.base.id}
            baseName={nameOf(adding.base)}
            baseSurname={adding.base.surname}
            relation={adding.relation}
            familyId={adding.familyId}
            onSaved={() => {
              setAdding(null);
              setVersion((v) => v + 1);
            }}
            onCancel={() => setAdding(null)}
          />
        </div>
      )}

      <div
        ref={viewport}
        className="tree-viewport"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="tree-canvas" style={{ width: layout.width, height: layout.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          {fan && (
            <FanChart
              layout={fan}
              people={tree.people}
              rootId={tree.rootId}
              onClick={(id) => onCardClick(id)}
              onDoubleClick={(id) => onCardDoubleClick(id)}
              onAdd={(sector) => !drag.current.moved && sector.add && addFromCard(sector.add)}
            />
          )}
          {cardLayout && (
            <>
          <svg className="tree-lines" width={layout.width} height={layout.height} aria-hidden="true">
            {cardLayout.lines.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
          {cardLayout.labels.map((l) => (
            <span key={l.key} className="tree-marriage" style={{ left: l.x, top: l.y }}>
              {l.text}
            </span>
          ))}
          {cardLayout.cards.map((card) =>
            card.kind === "add" ? (
              <button
                key={card.key}
                type="button"
                className="tree-card tree-add"
                style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
                onClick={() => !drag.current.moved && addFromCard(card)}
              >
                <IconPlus size={18} />
                {t(card.relation === "father" ? "tree.addFather" : "tree.addMother")}
              </button>
            ) : (
              <PersonCard
                key={card.key}
                person={tree.people[card.personId]!}
                card={card}
                onClick={() => onCardClick(card.personId)}
                onDoubleClick={() => onCardDoubleClick(card.personId)}
              />
            ),
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PersonCard({
  person,
  card,
  onClick,
  onDoubleClick,
}: {
  person: TreePerson;
  card: Extract<Card, { kind: "person" }>;
  onClick: () => void;
  onDoubleClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`tree-card sex-${person.sex} size-${card.size}${card.central ? " central" : ""}`}
      style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={`${nameOf(person)}${person.birthYear || person.deathYear ? ` (${person.birthYear ?? ""}–${person.deathYear ?? ""})` : ""}\n${card.central ? t("tree.cardCentral") : t("tree.cardHint")}`}
      aria-current={card.central ? "true" : undefined}
    >
      {card.size === "full" &&
        (person.portraitId ? (
          <img className="avatar photo" src={portraitUrl(person.portraitId)} alt="" />
        ) : (
          <span className={`avatar sex-${person.sex}`} aria-hidden="true">
            {initialsOf(person)}
          </span>
        ))}
      <span className="tree-card-text">
        <strong className="surname">{person.surname.toUpperCase() || t("people.unknownName")}</strong>
        <span className="given">{person.given}</span>
        {card.size === "compact" && (person.birthYear || person.deathYear) && (
          <span className="date">
            {person.birthYear ?? ""}–{person.deathYear ?? ""}
          </span>
        )}
        {card.size === "full" && person.birth && (
          <span className="date">
            <abbr title={t("tree.born")}>N</abbr> {person.birth}
          </span>
        )}
        {card.size === "full" && person.death && (
          <span className="date">
            <abbr title={t("tree.died")}>D</abbr> {person.death}
          </span>
        )}
      </span>
      {card.moreAbove && (
        <span className="tree-more" title={t("tree.moreAbove")}>
          <IconChevronUp size={14} />
          <span className="visually-hidden">{t("tree.moreAbove")}</span>
        </span>
      )}
    </button>
  );
}
