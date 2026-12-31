/**
 * Écran « Arbre » : les cartes autour d'une personne (voir layout.ts),
 * l'éventail de ses ancêtres (voir fan.ts), l'arbre compact de toute une
 * descendance (voir compact.ts) ou tous les individus de l'arbre à la fois
 * (voir fullTree.ts), au choix.
 *
 * - Un clic sur une carte ouvre la fiche à côté, sans bouger l'arbre ; avec « Centrage
 *   auto », il centre aussi l'arbre sur cette personne. Un double-clic ouvre la fiche
 *   en grand (le bouton « Ouvrir la fiche » fait de même au clavier).
 * - On déplace l'arbre en le faisant glisser (souris ou doigt), on zoome à la
 *   molette, en pinçant, ou avec les boutons − et +.
 * - « Personne précédente » revient à celle qui était au centre avant (voir trail.ts).
 * - Les cases « + » en pointillés ajoutent un père ou une mère ; sous la barre,
 *   le choix du conjoint et l'ajout d'un enfant ou d'un conjoint.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { IconSitemap, IconTopologyStar3, IconStarFilled, IconAffiliate, IconArrowBackUp, IconArrowForwardUp, IconArrowsMaximize, IconBinaryTree, IconChartDonut, IconChevronUp, IconFocusCentered, IconHierarchy, IconHome, IconHomeStar, IconHourglass, IconMinus, IconPlus, IconPrinter, IconRoute, IconTimeline, IconUser, IconUserPlus, IconX, IconPencil } from "@tabler/icons-react";
import { api, ApiError } from "../api.ts";
import { errorText, t, yearText } from "../i18n.ts";
import { RelativeForm, type Relation } from "../people/editing.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { portraitUrl } from "../people/Portrait.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import { centreOn, keepView, READABLE, type Spot } from "./keepView.ts";
import { layoutTree, type Card, type TreeData, type TreePerson } from "./layout.ts";
import { fanLayout, type FanSector } from "./fan.ts";
import { FanChart } from "./FanChart.tsx";
import { readSymbols, type TreeSymbols } from "./symbols.ts";
import { KinshipView } from "./KinshipView.tsx";
import { BOX_H, BOX_W, compactRelations, layoutCompact, lifeText, type CompactData } from "./compact.ts";
import { fold } from "@stemma84/core";
import { FullTree, fullMatches } from "./FullTree.tsx";
import { FULL_H, FULL_W, layoutFull, type FullData } from "./fullTree.ts";
import { kinshipUrl, type Kinship } from "./kinship.ts";
import { relationPath } from "./relationPath.ts";
import { pick, RelateBar, type Relating } from "./RelateBar.tsx";
import { PanelResizer, usePanelWidth } from "./PanelResizer.tsx";
import { TimelineView } from "./TimelineView.tsx";
import { TreePrint } from "./TreePrint.tsx";
import { CardDetails } from "./CardDetails.tsx";
import { DETAIL_FROM, type PersonDetails } from "./cardDetails.ts";
import { TreeLegend, type LegendContent } from "./TreeLegend.tsx";
import { PersonRecord } from "../people/PersonRecord.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { PersonMarks } from "../related/Badges.tsx";
import { useMarks, type Marks } from "../related/marks.ts";
import type { TreeLine } from "./lines.ts";
import { canMove, currentStop, forget, move, NO_TRAIL, readTrail, visit, type Trail } from "./trail.ts";

const UP_KEY = "stemma84.tree.up";
const MODE_KEY = "stemma84.tree.mode";
const EDIT_KEY = "stemma84.tree.edit";
const CENTRE_KEY = "stemma84.tree.autoCentre";
const SPAN_KEY = "stemma84.tree.span";
const SPANS = [180, 240, 360];
/** Vues de l'arbre : ancêtres en cartes, sablier, descendants, éventail, parenté, frise. */
const MODES = ["cards", "hourglass", "descendants", "compact", "full", "fan", "kinship", "timeline"] as const;
type Mode = (typeof MODES)[number];
const MODE_ICONS = { cards: IconHierarchy, hourglass: IconHourglass, descendants: IconBinaryTree, compact: IconSitemap, full: IconTopologyStar3, fan: IconChartDonut, kinship: IconAffiliate, timeline: IconTimeline };
const DOWN_KEY = "stemma84.tree.down";
const MAX_DOWN = 10;
/** Vues dessinées dans la zone que l'on déplace et zoome. */
const DRAWN: Mode[] = ["cards", "hourglass", "descendants", "compact", "full", "fan"];
const MIN_SCALE = 0.02;
/** L'arbre complet peut faire des centaines de milliers de pixels de large. */
const MIN_SCALE_FULL = 0.002;
const MAX_UP = 15;
const MAX_SCALE = 4;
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
  initialMode,
  canEdit,
  isOwner,
  onOpenPerson,
}: {
  /** Personne à centrer ; sans elle, l'individu principal. */
  initialId?: string;
  /** Affichage à l'ouverture ; sans lui, le dernier choisi sur cet appareil. */
  initialMode?: Mode;
  canEdit: boolean;
  /** Seul le propriétaire choisit l'individu principal. */
  isOwner: boolean;
  /** Ouvre la fiche en plein écran ; edit : directement en mode Modifier. */
  onOpenPerson: (id: string, edit?: boolean) => void;
}) {
  // Fiche ouverte à côté de l'arbre (clic sur une carte).
  const [panelId, setPanelId] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = usePanelWidth();
  const resizing = useRef(false);
  const symbols = useMemo(readSymbols, []);
  // Personnes mises au centre l'une après l'autre. Gardées avec l'écran dans l'historique du navigateur.
  const [trail, setTrail] = useState<Trail>(() => readTrail(history.state));
  useEffect(() => {
    if (trail !== NO_TRAIL) history.replaceState({ ...history.state, treeTrail: trail }, "");
  }, [trail]);
  const [startId, setStartId] = useState<string | undefined>(initialId);
  const rootId = currentStop(trail)?.id ?? startId;
  const [up, setUp] = useState(() => clamp(Number(localStorage.getItem(UP_KEY)) || 4, 1, MAX_UP));
  const [tree, setTree] = useState<TreeData | null>(null);
  /** Ce que l'arbre reçu montre (personne centrale, générations) : inchangé après une simple modification. */
  const [treeScene, setTreeScene] = useState("");
  const [mode, setMode] = useState<Mode>(() => {
    // Un affichage choisi ici puis quitté (fiche ouverte en plein écran) se retrouve avec Précédent.
    const wanted = [history.state?.treeMode, initialMode, localStorage.getItem(MODE_KEY)];
    return (wanted.find((m) => (MODES as readonly unknown[]).includes(m)) as Mode | undefined) ?? "cards";
  });
  const [down, setDown] = useState(() => clamp(Number(localStorage.getItem(DOWN_KEY)) || 3, 1, MAX_DOWN));
  const wantsDown = mode === "hourglass" || mode === "descendants";
  const [span, setSpan] = useState(() => (SPANS.includes(Number(localStorage.getItem(SPAN_KEY))) ? Number(localStorage.getItem(SPAN_KEY)) : 240));
  /**
   * Mode édition (comme dans Gramps Web) : les « + » des cartes, pour ajouter un
   * parent, un conjoint ou un enfant depuis le graphique, ne sont montrés qu'alors.
   * Bouton crayon ou touche E ; le choix est gardé d'une visite à l'autre.
   */
  const [editMode, setEditModeState] = useState(() => localStorage.getItem(EDIT_KEY) === "1");
  const setEditMode = (on: boolean) => {
    setEditModeState(on);
    localStorage.setItem(EDIT_KEY, on ? "1" : "0");
    if (!on) setAddMenu(null);
  };
  const editing = canEdit && editMode;
  /**
   * Centrage automatique : un clic amène la personne au milieu. Éteint au départ :
   * l'arbre ne bouge alors que si on le demande. Le choix est retenu sur l'appareil.
   */
  const [autoCentre, setAutoCentreState] = useState(() => localStorage.getItem(CENTRE_KEY) === "1");
  const autoCentreRef = useRef(autoCentre);
  autoCentreRef.current = autoCentre;
  const setAutoCentre = (on: boolean) => {
    setAutoCentreState(on);
    localStorage.setItem(CENTRE_KEY, on ? "1" : "0");
  };
  useEffect(() => {
    if (!canEdit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "e" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (target?.closest(".tree-panel, .tree-form")) return;
      setEditMode(!editMode);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, editMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const [error, setError] = useState("");
  const [unionIndex, setUnionIndex] = useState(currentStop(trail)?.union ?? 0);
  const [adding, setAdding] = useState<Adding | null>(null);
  /** Menu « + » d'une carte : la personne et la position du menu à l'écran. */
  const [addMenu, setAddMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!addMenu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.target instanceof Element && e.target.closest(".tree-add-menu, .tree-card-add")) return;
      setAddMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [addMenu]);
  useEffect(() => {
    if (adding) formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [adding]);
  const [version, setVersion] = useState(0);
  const [choosing, setChoosing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const marks = useMarks(version);
  /** Personne survolée quand elle figure plusieurs fois : toutes ses places ressortent. */
  const [hoverId, setHoverId] = useState<string | null>(null);

  useEffect(() => {
    const query = new URLSearchParams({ up: String(up) });
    if (rootId) query.set("id", rootId);
    if (wantsDown) query.set("down", String(down));
    api<TreeData>("GET", `/api/tree?${query}`)
      .then((data) => {
        setTree(data);
        setTreeScene([data.rootId, up, wantsDown ? down : 0].join("|"));
        setError("");
      })
      .catch((e) => {
        // Personne du parcours supprimée entre-temps : on passe à l'étape voisine.
        if (e instanceof ApiError && e.status === 404 && rootId && currentStop(trail)) {
          setUnionIndex(0);
          setTrail(forget(trail, rootId));
        } else setError(errorText(e));
      });
  }, [rootId, up, version, wantsDown, down]);

  const cardLayout = useMemo(() => {
    if (!tree) return null;
    if (mode === "cards") return layoutTree(tree, up, unionIndex, editing, 1, true, marks.twins);
    if (mode === "hourglass") return layoutTree(tree, up, unionIndex, editing, down, true, marks.twins);
    if (mode === "descendants") return layoutTree(tree, 0, unionIndex, false, down, false, marks.twins);
    return null;
  }, [tree, mode, up, down, unionIndex, editing, marks.twins]);
  const fan = useMemo(() => (tree && mode === "fan" ? fanLayout(tree, up, span, editing) : null), [tree, mode, up, span, editing]);

  // Arbre compact : toute la descendance d'un ancêtre de départ, la personne centrale servant de référence.
  const [topId, setTopId] = useState<string | null>(null);
  const [compact, setCompact] = useState<CompactData | null>(null);
  const [compactScene, setCompactScene] = useState("");
  useEffect(() => {
    if (mode !== "compact" || !tree?.rootId) return;
    const query = new URLSearchParams({ ref: tree.rootId });
    if (topId) query.set("top", topId);
    api<CompactData>("GET", `/api/tree/compact?${query}`)
      .then((data) => {
        setCompact(data);
        setCompactScene(query.toString());
      })
      .catch((e) => setError(errorText(e)));
  }, [mode, tree?.rootId, topId, version]);
  const compactLayout = useMemo(
    () =>
      mode === "compact" && compact
        ? layoutCompact(compact, (u) => [yearText(u.marriageYear), u.marriagePlace].filter(Boolean).join(" · "), marks.twins)
        : null,
    [mode, compact, marks.twins],
  );
  const relations = useMemo(() => (compact ? compactRelations(compact) : {}), [compact]);
  // Affichage complet : tous les individus, lus une fois et relus après chaque changement.
  const [full, setFull] = useState<FullData | null>(null);
  useEffect(() => {
    if (mode !== "full") return;
    api<FullData>("GET", "/api/tree/full")
      .then(setFull)
      .catch((e) => setError(errorText(e)));
  }, [mode, version]);
  const fullDrawing = useMemo(() => (mode === "full" && full ? layoutFull(full, marks.twins) : null), [mode, full, marks.twins]);
  const [findQuery, setFindQuery] = useState("");
  /** « Relier deux personnes » : les deux choisies dans l'affichage complet, et leur lien. */
  const [relating, setRelating] = useState<Relating | null>(null);
  const [kin, setKin] = useState<{ pair: string; kinship: Kinship | null; error: string } | null>(null);
  const pair = relating?.a && relating.b ? `${relating.a}|${relating.b}` : null;
  useEffect(() => {
    if (!pair) return;
    let current = true;
    const [a, b] = pair.split("|") as [string, string];
    api<Kinship>("GET", kinshipUrl(a, b)).then(
      (kinship) => current && setKin({ pair, kinship, error: "" }),
      (e) => current && setKin({ pair, kinship: null, error: errorText(e) }),
    );
    return () => {
      current = false;
    };
  }, [pair, version]);
  const found = kin && kin.pair === pair ? kin : null;
  const path = useMemo(() => (full && fullDrawing && found?.kinship ? relationPath(full, fullDrawing, found.kinship) : null), [full, fullDrawing, found]);
  useEffect(() => {
    if (!relating) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target instanceof Element && e.target.closest("input, textarea, select, .tree-panel, .tree-form"))) return;
      setRelating(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [relating !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const panelRef = useRef(panelId);
  const panelElement = useRef<HTMLElement>(null);
  panelRef.current = panelId;
  const fullLayout = useMemo(() => {
    if (!fullDrawing) return null;
    // On part de la personne dont la fiche est ouverte, sinon de celle qui est au centre des autres vues.
    const box = [panelRef.current, rootId, tree?.rootId, full?.refId].map((id) => fullDrawing.boxes.find((b) => b.id === id)).find(Boolean) ?? fullDrawing.boxes[0];
    return { width: fullDrawing.width, height: fullDrawing.height, focus: { x: (box?.x ?? 0) + FULL_W / 2, y: (box?.y ?? 0) + FULL_H / 2 } };
  }, [fullDrawing]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Nombre de places de chaque personne dans la vue affichée. */
  const times = useMemo(() => {
    const ids = cardLayout?.cards.flatMap((c) => (c.kind === "person" ? [c.personId] : [])) ?? fan?.sectors.flatMap((s) => (s.personId ? [s.personId] : [])) ?? compactLayout?.boxes.map((b) => b.id) ?? [];
    const out = new Map<string, number>();
    for (const id of ids) out.set(id, (out.get(id) ?? 0) + 1);
    return out;
  }, [cardLayout, fan, compactLayout]);
  const hover = (id: string) => ((times.get(id) ?? 0) > 1 ? { onMouseEnter: () => setHoverId(id), onMouseLeave: () => setHoverId(null), onFocus: () => setHoverId(id), onBlur: () => setHoverId(null) } : {});
  const samePerson = (id: string) => (hoverId === id && (times.get(id) ?? 0) > 1 ? " same-person" : "");
  /** Ce que la légende explique : seulement ce que la vue contient. */
  const legend = useMemo((): Omit<LegendContent, "symbol"> => {
    const unions = mode === "full" ? (full?.families.map((f) => f.id) ?? []) : ((cardLayout ?? compactLayout)?.lines.flatMap((l) => (l.union ? [l.union] : [])) ?? []);
    const shown = mode === "full" ? Object.keys(full?.people ?? {}) : [...times.keys()];
    return {
      view: mode === "full" || mode === "compact" || mode === "fan" ? mode : "cards",
      related: unions.some((id) => id in marks.couples),
      crossing: unions.some((id) => marks.crossings.has(id)),
      twins: mode !== "fan" && shown.some((id) => marks.twins.has(id)),
      repeated: mode === "full" ? shown.some((id) => (marks.repeats[id] ?? 0) > 1) : mode !== "fan" && [...times.values()].some((n) => n > 1),
      otherUnion: cardLayout?.cards.some((c) => c.kind === "person" && c.otherUnion) ?? false,
      toAdd: (cardLayout?.cards.some((c) => c.kind === "add") || fan?.sectors.some((s) => s.add)) ?? false,
    };
  }, [mode, full, cardLayout, compactLayout, fan, times, marks]);
  /** Ce que la vue déplace et zoome : taille du dessin et point à centrer. */
  const layout = cardLayout ?? fan ?? compactLayout ?? fullLayout;
  /** Milieu de chaque case dessinée, pour garder la vue quand le dessin change. */
  const spots = useMemo((): Spot[] => {
    if (cardLayout) return cardLayout.cards.flatMap((c) => (c.kind === "person" ? [{ id: c.personId, x: c.x + c.w / 2, y: c.y + c.h / 2 }] : []));
    if (fan) return [{ id: "", ...fan.focus }];
    return (compactLayout ?? fullDrawing)?.boxes.map((b) => ({ id: b.id, x: b.x, y: b.y })) ?? [];
  }, [cardLayout, fan, compactLayout, fullDrawing]);
  /** Ce que l'utilisateur a choisi de regarder : tant qu'il n'en change pas, un nouveau dessin garde le zoom. */
  const scene = mode === "full" ? mode : mode === "compact" ? `${mode}|${compactScene}` : [mode, treeScene, up, down, span, unionIndex].join("|");
  const minScale = mode === "full" ? MIN_SCALE_FULL : MIN_SCALE;
  const minScaleRef = useRef(minScale);
  minScaleRef.current = minScale;

  // --- Déplacement et zoom ---------------------------------------------------
  const viewport = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, s: 1 });
  const [viewSize, setViewSize] = useState({ w: 0, h: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  /** Vue déplacée ou zoomée à la main depuis le dernier centrage. */
  const adjusted = useRef(false);
  /** Dernier centrage : tout l'arbre à l'écran, ou la personne au milieu. */
  const whole = useRef(false);
  /** Affichage complet : personne amenée au milieu, tant que la vue n'est pas réglée à la main. */
  const target = useRef<string | null>(null);
  const shown = useRef<{ scene: string; spots: Spot[] } | null>(null);

  // L'arbre compact ou complet peut être immense : on y part de la personne de référence, à une taille lisible.
  const wide = mode === "compact" || mode === "full";

  /**
   * fitAll : tout l'arbre à l'écran, aussi petit qu'il le faut (10 générations et plus).
   * Sinon : la personne centrale au milieu (voir centreOn).
   */
  const centre = useCallback(
    (fitAll: boolean) => {
      const box = viewport.current?.getBoundingClientRect();
      if (!box || !layout) return;
      adjusted.current = false;
      whole.current = fitAll;
      target.current = null;
      if (fitAll) {
        const place = (top: number) => {
          const s = clamp(Math.min((box.width - 24) / layout.width, (box.height - 24 - top) / layout.height), minScaleRef.current, 1);
          return { s, x: (box.width - layout.width * s) / 2, y: top + (box.height - top - layout.height * s) / 2 };
        };
        // Le bouton de la légende, en haut à gauche, ne doit cacher aucune case : le dessin commence dessous s'il le touche.
        const button = viewport.current?.querySelector(".tree-legend > button")?.getBoundingClientRect();
        const all = place(0);
        const covered = button && all.x < button.right - box.left && all.y < button.bottom - box.top;
        setView(covered ? place(button.bottom - box.top) : all);
      } else setView(centreOn(layout, { w: box.width, h: box.height }, wide ? READABLE : minScaleRef.current));
    },
    [layout, wide],
  );
  // La zone n'existe qu'une fois tout reçu (l'arbre complet peut arriver avant l'arbre lui-même).
  const ready = tree !== null && (mode !== "full" || full !== null);
  useLayoutEffect(() => {
    const el = viewport.current;
    const before = shown.current;
    shown.current = layout && ready ? { scene, spots } : null;
    // Même vue redessinée (une fiche vient d'être modifiée) : le zoom et l'endroit regardé sont gardés.
    if (el && layout && before?.scene === scene && (adjusted.current || wide || !autoCentreRef.current)) {
      setView((v) => keepView(v, before.spots, spots, { w: el.clientWidth, h: el.clientHeight }));
    } else {
      // L'éventail se dessine déjà autour de la personne : on le montre en entier.
      centre(before?.scene === scene ? whole.current : mode === "fan");
    }
  }, [centre, ready, scene]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fenêtre redimensionnée, téléphone tourné, fiche ou formulaire ouvert ou fermé : on recentre
  // sur la personne, sauf si la vue a été réglée à la main ; son milieu reste alors au milieu.
  // Sans centrage automatique, ouvrir ou fermer une fiche ne déplace rien.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    let last = { w: el.clientWidth, h: el.clientHeight };
    setViewSize(last);
    let page = { w: window.innerWidth, h: window.innerHeight };
    const observer = new ResizeObserver(() => {
      const size = { w: el.clientWidth, h: el.clientHeight };
      if (size.w !== last.w || size.h !== last.h) {
        const dx = (size.w - last.w) / 2;
        const dy = (size.h - last.h) / 2;
        last = size;
        setViewSize(size);
        // Ouvrir une fiche rétrécit la zone : l'arbre complet reste où il est.
        // Régler la largeur de la fiche ne déplace pas non plus l'arbre sous les yeux.
        if (resizing.current) return;
        const samePage = page.w === window.innerWidth && page.h === window.innerHeight;
        page = { w: window.innerWidth, h: window.innerHeight };
        if (samePage && !autoCentreRef.current) {
          // Personne cherchée par son nom : sa fiche s'ouvre, elle reste au milieu.
          if (mode === "full" && target.current && panelRef.current) moveTo(target.current, viewRef.current.s);
          return;
        }
        if (mode === "full") {
          // Sauf si l'on vient d'y chercher quelqu'un : la personne reste au milieu.
          if (target.current) moveTo(target.current, viewRef.current.s);
          return;
        }
        if (adjusted.current) setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        else centre(whole.current);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [centre, ready]);

  // Lien trouvé : la vue se cadre une fois sur tout le chemin, puis reste où on la met.
  const framed = useRef<string | null>(null);
  useEffect(() => {
    const el = viewport.current;
    if (!pair) framed.current = null;
    if (!el || !path || !pair || framed.current === pair) return;
    framed.current = pair;
    const [w, h] = [path.x2 - path.x1, path.y2 - path.y1];
    const s = clamp(Math.min((el.clientWidth - 80) / w, (el.clientHeight - 80) / h), minScaleRef.current, 1);
    adjusted.current = true;
    target.current = null;
    setView({ s, x: el.clientWidth / 2 - (path.x1 + w / 2) * s, y: el.clientHeight / 2 - (path.y1 + h / 2) * s });
  }, [pair, path]);

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const box = viewport.current?.getBoundingClientRect();
    if (!box) return;
    const px = cx ?? box.width / 2;
    const py = cy ?? box.height / 2;
    adjusted.current = true;
    target.current = null;
    setView((v) => {
      const s = clamp(v.s * factor, minScaleRef.current, MAX_SCALE);
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };

  // Détails des vignettes : lus au premier zoom qui les montre, puis relus après chaque changement.
  const [details, setDetails] = useState<Record<string, PersonDetails> | null>(null);
  const zoomed = view.s > DETAIL_FROM && mode !== "fan";
  useEffect(() => {
    if (!zoomed) return;
    let current = true;
    // Sans eux, les vignettes gardent leur contenu ordinaire.
    api<Record<string, PersonDetails>>("GET", "/api/tree/details").then((d) => current && setDetails(d), () => undefined);
    return () => {
      current = false;
    };
  }, [zoomed, version]);

  // La molette zoome autour du pointeur ; l'écouteur doit pouvoir empêcher le défilement de la page.
  // La zone apparaît avec le dessin, parfois bien après l'arbre (affichage complet), et disparaît
  // dans les vues sans dessin : l'écouteur est posé à chaque fois qu'elle revient.
  const drawn = tree !== null && layout !== null;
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
  }, [drawn]);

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
      // Les deux doigts sont suivis par la zone : les fiches qu'ils touchent peuvent disparaître en zoomant.
      if (!drag.current.pinch) {
        for (const id of pointers.current.keys()) {
          try {
            viewport.current!.setPointerCapture(id);
          } catch {
            // Doigt déjà levé : rien à suivre.
          }
        }
      }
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
    adjusted.current = true;
    target.current = null;
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) drag.current.pinch = null;
  };

  // Un clic montre la fiche à côté, un double-clic l'ouvre en grand : le clic attend un instant de savoir s'il est double.
  const clickTimer = useRef<number | undefined>(undefined);
  /**
   * Met une personne au centre et l'ajoute au parcours. L'arbre complet est déjà
   * dessiné : la vue s'y déplace, au zoom `scale` (à défaut, une taille lisible).
   */
  const goTo = (id: string, scale?: number) => {
    // Une fiche ouverte à côté suit la personne.
    if (panelId) setPanelId(id);
    if (mode === "full") moveTo(id, scale);
    // Déjà au centre, mais la vue a pu être déplacée : on l'y ramène.
    else if (id === tree?.rootId) centre(mode === "fan");
    if (id === tree?.rootId) return;
    setTrail(visit(trail, tree?.rootId ? { id: tree.rootId, union: unionIndex } : null, id));
    setUnionIndex(0);
  };
  const moveTo = (id: string, s = Math.max(viewRef.current.s, READABLE)) => {
    const b = fullDrawing?.boxes.find((x) => x.id === id);
    const box = viewport.current?.getBoundingClientRect();
    if (!b || !box) return;
    target.current = id;
    setView({ s, x: box.width / 2 - (b.x + FULL_W / 2) * s, y: box.height / 2 - (b.y + FULL_H / 2) * s });
  };
  /** Ouvre la fiche à côté de l'arbre, qui ne se déplace que si le centrage automatique est actif. */
  const showPerson = (id: string, scale?: number) => {
    if (autoCentre) goTo(id, scale);
    else target.current = null;
    setPanelId(id);
  };
  const picking = mode === "full" && Boolean(relating?.next);
  const choose = (id: string) => {
    if (relating) setRelating(pick(relating, id));
  };
  /** Referme la fiche pour laisser la place à l'arbre, sauf si une saisie y est en cours. */
  const closePanel = () => {
    if (!panelElement.current?.querySelector("form, .inline-edit")) setPanelId(null);
  };
  const relate = (a: string | null, b: string | null) => {
    window.clearTimeout(clickTimer.current);
    closePanel();
    if (mode !== "full") changeMode("full");
    setRelating({ a, b, next: !a ? "a" : !b ? "b" : null });
  };
  const onCardClick = (id: string) => {
    if (drag.current.moved) return;
    window.clearTimeout(clickTimer.current);
    if (picking) return choose(id);
    clickTimer.current = window.setTimeout(() => {
      showPerson(id, viewRef.current.s);
    }, 250);
  };
  /** Revient à la personne précédente du parcours, ou à la suivante ; une fiche ouverte la suit. */
  const step = (by: -1 | 1) => {
    window.clearTimeout(clickTimer.current);
    const next = move(trail, by, unionIndex);
    const stop = currentStop(next);
    if (!stop || next === trail) return;
    if (mode === "full") moveTo(stop.id);
    setTrail(next);
    setUnionIndex(stop.union);
    if (panelId) setPanelId(stop.id);
  };
  /** Toucher le fond de l'arbre referme la fiche, sauf après un glissement ou si une saisie y est en cours. */
  const onBackgroundClick = (e: ReactMouseEvent) => {
    if (!panelId || drag.current.moved) return;
    if ((e.target as Element).closest("button, a, input, select, [role=button]")) return;
    if (panelElement.current?.querySelector("form, .inline-edit")) return;
    setPanelId(null);
  };
  const onCardDoubleClick = (id: string) => {
    window.clearTimeout(clickTimer.current);
    if (picking) return;
    onOpenPerson(id, canEdit);
  };
  useEffect(() => () => window.clearTimeout(clickTimer.current), []);

  const changeMode = (value: Mode) => {
    setRelating(null);
    setMode(value);
    localStorage.setItem(MODE_KEY, value);
    history.replaceState({ ...history.state, treeMode: value }, "");
  };
  const changeSpan = (value: number) => {
    setSpan(value);
    localStorage.setItem(SPAN_KEY, String(value));
  };
  const changeDown = (value: number) => {
    setDown(value);
    localStorage.setItem(DOWN_KEY, String(value));
  };
  const changeUp = (value: number) => {
    setUp(value);
    localStorage.setItem(UP_KEY, String(value));
  };

  if (error) return <p className="error">{error}</p>;
  if (!tree) return <p className="hint">{t("common.loading")}</p>;
  if (tree.rootId && mode === "full" && !full) return <p className="hint">{t("common.loading")}</p>;
  if (!tree.rootId || (!layout && DRAWN.includes(mode))) {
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

  /** Ce que le « + » d'une carte propose : le père et la mère seulement s'ils manquent. */
  const addChoices = (id: string): Relation[] => {
    const couple = tree.parents[id];
    const out: Relation[] = [];
    // Hors des ancêtres, l'arbre ne dit que « a des parents » : on ne propose alors ni père ni mère.
    if (couple ? !couple.fatherId : !tree.people[id]?.hasParents) out.push("father");
    if (couple ? !couple.motherId : !tree.people[id]?.hasParents) out.push("mother");
    return [...out, "partner", "child", "sibling"];
  };
  const addRelative = (id: string, relation: Relation) => {
    setAddMenu(null);
    const familyId =
      relation === "father" || relation === "mother" ? tree.parents[id]?.familyId
      : relation === "child" && id === tree.rootId ? union?.familyId
      : relation === "child" && (tree.descendants?.[id]?.length ?? 0) === 1 ? tree.descendants![id]![0]!.familyId
      : undefined;
    setAdding({ relation, base: tree.people[id]!, familyId });
  };
  const openAddMenu = (id: string, button: HTMLElement) => {
    if (drag.current.moved) return;
    const r = button.getBoundingClientRect();
    // Le menu s'ouvre sous le « + », ou au-dessus s'il n'y a pas la place.
    const height = 44 + 40 * addChoices(id).length;
    const y = r.bottom + 4 + height > window.innerHeight ? Math.max(8, r.top - 4 - height) : r.bottom + 4;
    setAddMenu(addMenu?.id === id ? null : { id, x: Math.max(8, Math.min(r.left, window.innerWidth - 230)), y });
  };

  return (
    <div className="card tree-screen">
      <div className="tree-toolbar">
        <div className="tree-who">
          <h1>
            {nameOf(root)}
            {tree.mainId === root.id && <span className="chip tree-main-chip">{t("tree.isMain")}</span>}
            <HelpButton topic="tree" />
          </h1>
          {choosing ? (
            <PersonPicker
              value={null}
              onChange={(p: PersonListItem | null) => {
                setChoosing(false);
                if (p) goTo(p.id);
              }}
            />
          ) : (
            <button type="button" className="link" onClick={() => setChoosing(true)}>
              {t("tree.choose")}
            </button>
          )}
          {trail.stops.length > 1 && (
            <span className="tree-steps" role="group" aria-label={t("tree.steps")}>
              <button type="button" className="secondary" onClick={() => step(-1)} disabled={!canMove(trail, -1)} title={t("tree.previousHint")}>
                <IconArrowBackUp size={18} /> {t("tree.previous")}
              </button>
              <button type="button" className="secondary" onClick={() => step(1)} disabled={!canMove(trail, 1)} title={t("tree.nextHint")} aria-label={t("tree.nextHint")}>
                <IconArrowForwardUp size={18} />
              </button>
            </span>
          )}
        </div>
        <span className="tree-actions">
          {tree.mainId && tree.mainId !== root.id && (
            <button
              type="button"
              className="secondary"
              onClick={() => goTo(tree.mainId!)}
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
          <button type="button" className="secondary" onClick={() => setPrinting(true)} title={t("treePrint.openHint")}>
            <IconPrinter size={16} aria-hidden="true" /> {t("treePrint.open")}
          </button>
          {canEdit && (
            <button
              type="button"
              className={`secondary tree-edit-toggle${editMode ? " on" : ""}`}
              aria-pressed={editMode}
              aria-keyshortcuts="E"
              onClick={() => setEditMode(!editMode)}
              title={t(editMode ? "tree.editOnHint" : "tree.editOffHint")}
            >
              <IconPencil size={16} /> {t(editMode ? "tree.editOn" : "tree.editOff")}
            </button>
          )}
          <button type="button" className={`secondary tree-edit-toggle${autoCentre ? " on" : ""}`} aria-pressed={autoCentre} onClick={() => setAutoCentre(!autoCentre)} title={t(autoCentre ? "tree.autoCentreOnHint" : "tree.autoCentreOffHint")}>
            <IconFocusCentered size={16} aria-hidden="true" /> {t("tree.autoCentre")}
          </button>
          <span className="segmented tree-modes" role="group" aria-label={t("tree.display")}>
            {MODES.map((m) => {
              const Icon = MODE_ICONS[m];
              return (
                <button key={m} type="button" className={mode === m ? "active" : ""} aria-pressed={mode === m} onClick={() => changeMode(m)} title={t(`tree.mode.${m}.hint`)}>
                  <Icon size={16} aria-hidden="true" /> <span className="mode-label">{t(`tree.mode.${m}`)}</span>
                </button>
              );
            })}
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
          {mode === "compact" && compact && compact.tops.length > 0 && (
            <label className="tree-generations">
              {t("tree.compactTop")}
              <select value={compact.topId ?? ""} onChange={(e) => setTopId(e.target.value)} title={t("tree.compactTopHint")}>
                {/* L'ancêtre choisi n'est pas forcément un ancêtre de la personne centrale : il reste dans la liste. */}
                {compact.topId && !compact.tops.some((a) => a.id === compact.topId) && compact.people[compact.topId] && (
                  <option value={compact.topId}>{[compact.people[compact.topId]!.surname.toUpperCase(), compact.people[compact.topId]!.given].filter(Boolean).join(" ")}</option>
                )}
                {compact.tops.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name || t("people.unknownName")} · {t("tree.compactGeneration", { n: a.generation })}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(mode === "cards" || mode === "hourglass" || mode === "fan") && (
            <label className="tree-generations">
              {t(mode === "hourglass" ? "tree.generationsUp" : "tree.generations")}
              <select value={up} onChange={(e) => changeUp(Number(e.target.value))}>
                {Array.from({ length: MAX_UP }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {wantsDown && (
            <label className="tree-generations">
              {t(mode === "hourglass" ? "tree.generationsDown" : "tree.generations")}
              <select value={down} onChange={(e) => changeDown(Number(e.target.value))}>
                {Array.from({ length: MAX_DOWN }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {DRAWN.includes(mode) && (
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
          )}
        </span>
      </div>

      {printing && <TreePrint rootId={root.id} drawing={mode === "cards" ? "cards" : wantsDown ? "hourglass" : "fan"} up={up} down={down} span={span} onClose={() => setPrinting(false)} />}

      <div className="tree-union-bar">
        {mode !== "full" && tree.unions.length > 1 && (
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
        {editing && (
          <>
            <button type="button" className="secondary" onClick={() => setAdding({ relation: "child", base: root, familyId: union?.familyId })}>
              <IconUserPlus size={16} /> {t("tree.addChild")}
            </button>
            <button type="button" className="secondary" onClick={() => setAdding({ relation: "partner", base: root })}>
              <IconUserPlus size={16} /> {t("tree.addPartner")}
            </button>
          </>
        )}
        {DRAWN.includes(mode) && <span className="hint tree-help">{t(autoCentre ? "tree.help" : "tree.helpStill")}</span>}
        {mode === "full" && full && fullDrawing && (
          <>
            <span className="tree-find">
              <input type="search" value={findQuery} onChange={(e) => setFindQuery(e.target.value)} placeholder={t("tree.find")} aria-label={t("tree.find")} />
              {findQuery.trim() && (
                <ul className="tree-find-results">
                  {fullMatches(full, findQuery, fold).map((id) => {
                    const p = full.people[id]!;
                    return (
                      <li key={id}>
                        <button type="button" className="link" onClick={() => {
                          if (picking) {
                            choose(id);
                            moveTo(id);
                          } else {
                            goTo(id);
                            setPanelId(id);
                          }
                          setFindQuery("");
                        }}>
                          {[p.surname.toUpperCase(), p.given].filter(Boolean).join(" ") || t("people.unknownName")}{" "}
                          <span className="hint">{lifeText(p, (n) => t("tree.compactAge", { n }))}</span>
                        </button>
                      </li>
                    );
                  })}
                  {fullMatches(full, findQuery, fold).length === 0 && <li className="hint">{t("tree.findNone")}</li>}
                </ul>
              )}
            </span>
            {!relating && (
              <button type="button" className="secondary" onClick={() => relate(null, null)} title={t("tree.relateHint")}>
                <IconRoute size={16} aria-hidden="true" /> {t("tree.relate")}
              </button>
            )}
            <span className="hint">{t("tree.fullCount", { people: fullDrawing.boxes.length, branches: Math.max(0, fullDrawing.branches - 1), loners: fullDrawing.loners })}</span>
          </>
        )}
        {mode === "compact" && compact?.truncated && <span className="error">{t("tree.compactTruncated")}</span>}
      </div>

      {mode === "full" && full && relating && (
        <RelateBar relating={relating} people={full.people} kinship={found?.kinship ?? null} error={found?.error ?? ""} onChange={setRelating} onQuit={() => setRelating(null)} />
      )}

      {adding && (
        <div className="tree-form" ref={formRef}>
          <RelativeForm
            key={`${adding.relation}-${adding.base.id}`}
            baseId={adding.base.id}
            baseName={nameOf(adding.base)}
            baseSurname={adding.base.surname}
            baseSex={adding.base.sex}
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

      <div className={`tree-main${panelId ? " with-panel" : ""}`}>
      {mode === "kinship" && <div className="tree-viewport tree-flat"><KinshipView key={tree.rootId} rootId={tree.rootId} mainId={tree.mainId} onOpen={(id) => setPanelId(id)} onShowInTree={relate} /></div>}
      {mode === "timeline" && <div className="tree-viewport tree-flat"><TimelineView personId={tree.rootId} onOpen={(id) => setPanelId(id)} /></div>}
      {layout && (
      <div
        ref={viewport}
        className={`tree-viewport${picking ? " picking" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onBackgroundClick}
      >
        <TreeLegend {...legend} symbol={symbols.union} />
        {fullDrawing && full && (
          <FullTree data={full} layout={fullDrawing} view={view} size={viewSize} selectedId={panelId ?? ((initialMode === "full" || currentStop(trail)) && !relating ? (rootId ?? null) : null)} symbols={symbols} details={details} marks={marks} path={path} ends={[relating?.a ?? null, relating?.b ?? null]} picking={picking} autoCentre={autoCentre} onClick={onCardClick} onDoubleClick={onCardDoubleClick} />
        )}
        <div className="tree-canvas" hidden={mode === "full"} style={{ width: layout.width, height: layout.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          {fan && (
            <FanChart
              layout={fan}
              people={tree.people}
              rootId={tree.rootId}
              selectedId={panelId}
              autoCentre={autoCentre}
              times={times}
              hoverId={hoverId}
              onHover={setHoverId}
              onClick={(id) => onCardClick(id)}
              onDoubleClick={(id) => onCardDoubleClick(id)}
              onAdd={(sector) => !drag.current.moved && sector.add && addFromCard(sector.add)}
            />
          )}
          {compactLayout && compact && (
            <>
              <TreeLines lines={compactLayout.lines} marks={marks} width={layout.width} height={layout.height} />
              {compactLayout.labels.map((l) => (
                <span key={l.key} className="compact-marriage" style={{ left: l.x, top: l.y }} title={`${t("tree.union")} : ${l.text}`}>
                  <span className="tree-symbol" aria-hidden="true">{symbols.union}</span> {l.text}
                </span>
              ))}
              {compactLayout.boxes.map((b) => {
                const p = compact.people[b.id];
                if (!p) return null;
                const isRef = b.id === compact.refId;
                const place = p.birthPlace ?? p.deathPlace;
                const more = zoomed ? details?.[b.id] : undefined;
                return (
                  <button
                    key={`${b.id}-${b.x}`}
                    type="button"
                    className={`compact-box sex-${p.sex}${b.blood ? "" : " in-law"}${isRef ? " reference" : ""}${panelId === b.id ? " selected" : ""}${samePerson(b.id)}`}
                    {...hover(b.id)}
                    style={{ left: b.x, top: b.y, width: BOX_W, height: BOX_H }}
                    onClick={() => onCardClick(b.id)}
                    onDoubleClick={() => onCardDoubleClick(b.id)}
                    title={`${[p.surname.toUpperCase(), p.given].filter(Boolean).join(" ")}${relations[b.id] ? `\n${relations[b.id]}` : ""}\n${t(autoCentre ? "tree.cardHint" : "tree.cardHintStill")}`}
                  >
                    {more ? (
                      <CardDetails
                        person={p}
                        details={more}
                        symbols={symbols}
                        scale={view.s}
                        w={BOX_W}
                        h={BOX_H}
                        marks={marks}
                        times={times.get(b.id)}
                        lead={isRef && <IconStarFilled size={12} className="compact-star" aria-label={t("tree.compactReference")} />}
                        extra={isRef ? t("tree.compactReference") : relations[b.id]}
                      />
                    ) : (
                      <>
                    <span className="compact-name">
                      {isRef ? <IconStarFilled size={12} className="compact-star" aria-label={t("tree.compactReference")} /> : <span className={`compact-dot sex-${p.sex}`} aria-hidden="true" />}
                      <strong>{p.surname.toUpperCase() || t("people.unknownName")}</strong> {p.given}
                    </span>
                    <span className="compact-life">{lifeText(p, (n) => t("tree.compactAge", { n }))}</span>
                    {place && <span className="compact-place">{place}</span>}
                    <span className="compact-relation">{isRef ? t("tree.compactReference") : (relations[b.id] ?? "")}</span>
                    <PersonMarks id={b.id} marks={marks} times={times.get(b.id)} short />
                      </>
                    )}
                  </button>
                );
              })}
            </>
          )}
          {cardLayout && (
            <>
          <TreeLines lines={cardLayout.lines} marks={marks} width={layout.width} height={layout.height} />
          {cardLayout.labels.map((l) => (
            <span key={l.key} className={`tree-marriage${l.small ? " small" : ""}`} style={{ left: l.x, top: l.y }} title={l.text ? `${t("tree.union")} : ${l.text}` : t("tree.union")}>
              <span className="tree-symbol" aria-hidden="true">{symbols.union}</span>
              {!l.small && <> {l.text}</>}
              {l.small && <span className="visually-hidden">{l.text || t("tree.union")}</span>}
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
              <span key={card.key}>
                <PersonCard
                  person={tree.people[card.personId]!}
                  card={card}
                  symbols={symbols}
                  details={zoomed ? details?.[card.personId] : undefined}
                  scale={view.s}
                  autoCentre={autoCentre}
                  selected={panelId === card.personId}
                  marks={marks}
                  times={times.get(card.personId) ?? 1}
                  className={samePerson(card.personId)}
                  hover={hover(card.personId)}
                  onClick={() => onCardClick(card.personId)}
                  onDoubleClick={() => onCardDoubleClick(card.personId)}
                />
                {editing && (
                  <button
                    type="button"
                    className={`tree-card-add${panelId === card.personId || addMenu?.id === card.personId || card.central ? " shown" : ""}`}
                    style={{ left: card.x + card.w - 13, top: card.y - 11 }}
                    onClick={(e) => openAddMenu(card.personId, e.currentTarget)}
                    title={t("tree.addRelativeOf", { name: nameOf(tree.people[card.personId]!) })}
                    aria-label={t("tree.addRelativeOf", { name: nameOf(tree.people[card.personId]!) })}
                    aria-expanded={addMenu?.id === card.personId}
                  >
                    <IconPlus size={14} stroke={2.5} />
                  </button>
                )}
              </span>
            ),
          )}
            </>
          )}
        </div>
      </div>
      )}
      {panelId && <PanelResizer panel={panelElement} onChange={setPanelWidth} resizing={resizing} />}
      {panelId && (
        <aside ref={panelElement} className="tree-panel card" aria-label={t("tree.panel")} style={panelWidth ? ({ "--panel-width": `${panelWidth}px` } as CSSProperties) : undefined}>
          <div className="tree-panel-bar">
            <button type="button" className="secondary" onClick={() => onOpenPerson(panelId, false)} title={t("tree.fullScreenHint")}>
              <IconArrowsMaximize size={15} /> {t("tree.fullScreen")}
            </button>
            {!autoCentre && (
              <button type="button" className="secondary" onClick={() => goTo(panelId, viewRef.current.s)} title={t("tree.centreHereHint")}>
                <IconFocusCentered size={15} aria-hidden="true" /> {t("tree.centreHere")}
              </button>
            )}
            <button type="button" className="secondary" onClick={() => relate(panelId, null)} title={t("tree.relateToHint")}>
              <IconRoute size={15} /> {t("tree.relateTo")}
            </button>
            <button type="button" className="icon-button tree-panel-close" onClick={() => setPanelId(null)} title={t("common.close")} aria-label={t("common.close")}>
              <IconX size={24} />
            </button>
          </div>
          <PersonRecord
            key={panelId}
            id={panelId}
            canEdit={canEdit}
            onOpen={(id) => showPerson(id)}
            onChanged={() => setVersion((v) => v + 1)}
            onDeleted={() => {
              if (panelId === rootId) setUnionIndex(0);
              if (panelId === startId) setStartId(undefined);
              setTrail(forget(trail, panelId));
              if (relating && (relating.a === panelId || relating.b === panelId)) setRelating(null);
              setPanelId(null);
              setVersion((v) => v + 1);
            }}
          />
        </aside>
      )}
      </div>
      {addMenu && tree.people[addMenu.id] && (
        <div className="tree-add-menu" role="menu" style={{ left: addMenu.x, top: addMenu.y }}>
          <p className="hint">{t("tree.addRelativeOf", { name: nameOf(tree.people[addMenu.id]!) })}</p>
          {addChoices(addMenu.id).map((relation) => (
            <button key={relation} type="button" role="menuitem" onClick={() => addRelative(addMenu.id, relation)}>
              <IconUserPlus size={15} /> {t(`tree.add.${relation}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Traits de l'arbre ; ceux d'un couple apparenté sont doubles, ceux d'un croisement en pointillés. */
function TreeLines({ lines, marks, width, height }: { lines: TreeLine[]; marks: Marks; width: number; height: number }) {
  const related = lines.filter((l) => l.union && l.union in marks.couples).map((l) => l.d).join("");
  const crossing = lines.filter((l) => l.union && marks.crossings.has(l.union)).map((l) => l.d).join("");
  return (
    <svg className="tree-lines" width={width} height={height} aria-hidden="true">
      {lines.map((l, i) => (
        <path key={i} d={l.d} />
      ))}
      {related && <path className="related-line" d={related} />}
      {related && <path className="related-core" d={related} />}
      {crossing && <path className="crossing-line" d={crossing} />}
    </svg>
  );
}

function PersonCard({
  person,
  card,
  symbols,
  details,
  scale,
  autoCentre,
  selected,
  marks,
  times,
  className,
  hover,
  onClick,
  onDoubleClick,
}: {
  person: TreePerson;
  card: Extract<Card, { kind: "person" }>;
  symbols: TreeSymbols;
  /** Donnés quand on zoome : la carte montre alors tout ce qui tient. */
  details?: PersonDetails;
  scale: number;
  /** Un clic centre aussi l'arbre : l'infobulle le dit. */
  autoCentre: boolean;
  selected: boolean;
  marks: Marks;
  /** Places de cette personne dans la vue. */
  times: number;
  className: string;
  hover: { onMouseEnter?: () => void; onMouseLeave?: () => void; onFocus?: () => void; onBlur?: () => void };
  onClick: () => void;
  onDoubleClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`tree-card sex-${person.sex} size-${card.size}${card.central ? " central" : ""}${card.otherUnion ? " other-union" : ""}${selected ? " selected" : ""}${className}`}
      {...hover}
      style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      data-person-id={person.id}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={`${nameOf(person)}${yearText(person.birthYear) || yearText(person.deathYear) ? ` (${yearText(person.birthYear) ?? ""}–${yearText(person.deathYear) ?? ""})` : ""}\n${card.central ? t("tree.cardCentral") : t(autoCentre ? "tree.cardHint" : "tree.cardHintStill")}`}
      aria-current={card.central ? "true" : undefined}
    >
      {details && <CardDetails person={person} details={details} symbols={symbols} scale={scale} w={card.w} h={card.h} marks={marks} times={times} />}
      {!details && card.size === "full" &&
        (person.portraitId ? (
          <img className="avatar photo" src={portraitUrl(person.portraitId)} alt="" />
        ) : (
          <span className={`avatar sex-${person.sex}`} aria-hidden="true">
            {initialsOf(person)}
          </span>
        ))}
      {!details && <span className="tree-card-text">
        <strong className="surname">{person.surname.toUpperCase() || t("people.unknownName")}</strong>
        <span className="given">{person.given}</span>
        {card.size === "compact" && (yearText(person.birthYear) || yearText(person.deathYear)) && (
          <span className="date">
            {yearText(person.birthYear) ?? ""}–{yearText(person.deathYear) ?? ""}
          </span>
        )}
        {card.size === "full" && person.birth && (
          <span className="date">
            <abbr className="tree-symbol" title={t("tree.born")}>{symbols.birth}</abbr> {person.birth}
          </span>
        )}
        {card.size === "full" && person.death && (
          <span className="date">
            <abbr className="tree-symbol" title={t("tree.died")}>{symbols.death}</abbr> {person.death}
          </span>
        )}
      </span>}
      {!details && <PersonMarks id={person.id} marks={marks} times={times} short />}
      {card.moreAbove && (
        <span className="tree-more" title={t("tree.moreAbove")}>
          <IconChevronUp size={14} />
          <span className="visually-hidden">{t("tree.moreAbove")}</span>
        </span>
      )}
    </button>
  );
}
