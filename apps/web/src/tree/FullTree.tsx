/**
 * Dessin de l'affichage complet (voir fullTree.ts), dans la zone que TreeScreen
 * déplace et zoome. Un arbre peut compter des milliers de personnes : seul ce
 * qui est à l'écran est dessiné, et de loin chaque personne n'est plus qu'un
 * rectangle de couleur (cliquable quand même).
 */
import { useMemo, type MouseEvent } from "react";
import { t, yearText } from "../i18n.ts";
import { lifeText } from "./compact.ts";
import { CardDetails } from "./CardDetails.tsx";
import { DETAIL_FROM, type PersonDetails } from "./cardDetails.ts";
import type { TreeSymbols } from "./symbols.ts";
import { PersonMarks } from "../related/Badges.tsx";
import type { Marks } from "../related/marks.ts";
import type { RelationPath } from "./relationPath.ts";
import { FULL_H, FULL_W, UNION_COLOURS, type FullBox, type FullData, type FullLayout, type FullLine } from "./fullTree.ts";

/** Un tracé par couleur d'union. */
const byColour = (lines: FullLine[]) => {
  const paths = Array.from({ length: UNION_COLOURS }, () => "");
  for (const l of lines) paths[l.colour] += l.d;
  return paths;
};

/** En dessous de cette échelle, le texte serait illisible : rectangles seulement. */
const READABLE = 0.38;

/** Doigt ou souris posés près d'une personne : de loin, sa case ne fait que quelques pixels. */
const PICK_REACH = 18;

export function FullTree({
  data,
  layout,
  view,
  size,
  selectedId,
  symbols,
  details,
  marks,
  path,
  ends,
  picking,
  autoCentre,
  onClick,
  onDoubleClick,
}: {
  data: FullData;
  layout: FullLayout;
  view: { x: number; y: number; s: number };
  /** Taille de la zone à l'écran. */
  size: { w: number; h: number };
  selectedId: string | null;
  /** Symboles choisis dans les préférences. */
  symbols: TreeSymbols;
  /** Lus quand on zoome assez pour les montrer. */
  details: Record<string, PersonDetails> | null;
  marks: Marks;
  /** Chemin entre deux personnes : il ressort, le reste s'efface. */
  path: RelationPath | null;
  /** Personnes 1 et 2 de « Relier deux personnes ». */
  ends: [string | null, string | null];
  /** Un clic choisit une personne : de loin, celle qui est la plus proche du doigt. */
  picking: boolean;
  autoCentre: boolean;
  onClick: (id: string) => void;
  onDoubleClick: (id: string) => void;
}) {
  // Partie visible, dans le repère de l'arbre, avec un peu de marge.
  const x1 = -view.x / view.s - FULL_W;
  const y1 = -view.y / view.s - FULL_H;
  const x2 = (size.w - view.x) / view.s + FULL_W;
  const y2 = (size.h - view.y) / view.s + FULL_H;
  const readable = view.s >= READABLE;

  const far = useMemo(() => {
    const paths: Record<string, string> = { M: "", F: "", U: "" };
    for (const b of layout.boxes) {
      const sex = data.people[b.id]?.sex ?? "U";
      paths[sex === "M" || sex === "F" ? sex : "U"] += `M${b.x} ${b.y}h${FULL_W}v${FULL_H}h${-FULL_W}z`;
    }
    return paths;
  }, [layout, data]);
  const allLines = useMemo(() => byColour(layout.lines), [layout]);
  const lines = readable ? byColour(layout.lines.filter((l) => l.x2 >= x1 && l.x1 <= x2 && l.y2 >= y1 && l.y1 <= y2)) : allLines;
  // Les unions de la personne choisie (la sienne, celle de ses parents) ressortent en trait épais, les autres s'effacent.
  const chosen = useMemo(() => {
    if (!selectedId || path) return null;
    const ids = new Set(data.families.filter((f) => f.partners.includes(selectedId) || f.children.includes(selectedId)).map((f) => f.id));
    return byColour(layout.lines.filter((l) => ids.has(l.family)));
  }, [layout, data, selectedId, path]);

  // Conjoints apparentés : trait double ; croisement entre deux branches : pointillés. On ne garde que le trait du couple.
  const [related, crossing] = useMemo(
    () => [layout.lines.filter((l) => l.couple && l.family in marks.couples).map((l) => l.d).join(""), layout.lines.filter((l) => l.couple && marks.crossings.has(l.family)).map((l) => l.d).join("")],
    [layout, marks],
  );

  const at = (e: MouseEvent): FullBox | undefined => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left - view.x) / view.s;
    const y = (e.clientY - box.top - view.y) / view.s;
    const under = layout.boxes.find((b) => x >= b.x && x <= b.x + FULL_W && y >= b.y && y <= b.y + FULL_H);
    if (under || !picking) return under;
    let near: FullBox | undefined;
    let least = PICK_REACH / view.s;
    for (const b of layout.boxes) {
      const away = Math.hypot(Math.max(b.x - x, 0, x - b.x - FULL_W), Math.max(b.y - y, 0, y - b.y - FULL_H));
      if (away < least) [near, least] = [b, away];
    }
    return near;
  };
  // Un chemin affiché a le même contour : la personne de référence ne doit pas sembler en faire partie.
  const marked = (path ? [selectedId] : [data.refId, selectedId]).filter((id): id is string => id !== null);

  return (
    <>
      <svg
        className={`full-tree${path ? " relating" : ""}`}
        width="100%"
        height="100%"
        aria-hidden="true"
        onClick={(e) => {
          const box = readable ? undefined : at(e);
          if (!box) return;
          e.stopPropagation(); // sinon l'arbre croirait qu'on a touché le fond
          onClick(box.id);
        }}
        onDoubleClick={(e) => !readable && at(e) && onDoubleClick(at(e)!.id)}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.s})`}>
          {lines.map((d, c) => d && <path key={c} className={`full-line union-${c}${chosen ? " faded" : ""}`} d={d} />)}
          {chosen?.map((d, c) => d && <path key={c} className={`full-line chosen union-${c}`} d={d} />)}
          {related && <path className="related-line" d={related} />}
          {related && <path className="related-core" d={related} />}
          {crossing && <path className="crossing-line" d={crossing} />}
          {path && <path className="path-line" d={path.d} />}
          {!readable && (
            <>
              <path className="full-far sex-U" d={far.U} />
              <path className="full-far sex-M" d={far.M} />
              <path className="full-far sex-F" d={far.F} />
              {path &&
                layout.boxes
                  .filter((b) => path.people.has(b.id))
                  .map((b) => <rect key={b.id} className={`path-far sex-${data.people[b.id]?.sex ?? "U"}`} x={b.x} y={b.y} width={FULL_W} height={FULL_H} />)}
              {layout.boxes
                .filter((b) => marked.includes(b.id))
                .map((b) => (
                  <rect key={b.id} className="full-mark" x={b.x} y={b.y} width={FULL_W} height={FULL_H} />
                ))}
            </>
          )}
        </g>
      </svg>
      {readable && (
        <div className={`tree-canvas${path ? " relating" : ""}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          {layout.labels.map((l) => {
            const text = [yearText(l.family.marriageYear), l.family.marriagePlace].filter(Boolean).join(" · ");
            if (!text || l.x < x1 || l.x > x2 || l.y < y1 || l.y > y2) return null;
            return (
              <span key={l.key} className={`compact-marriage union-${l.colour}${path?.families.has(l.family.id) ? " on-path" : ""}`} style={{ left: l.x, top: l.y }} title={`${t("tree.union")} : ${text}`}>
                <span className="tree-symbol" aria-hidden="true">{symbols.union}</span> {text}
              </span>
            );
          })}
          {layout.boxes.map((b) => {
            const p = data.people[b.id];
            if (!p || b.x > x2 || b.x + FULL_W < x1 || b.y > y2 || b.y + FULL_H < y1) return null;
            const name = [p.surname.toUpperCase(), p.given].filter(Boolean).join(" ") || t("people.unknownName");
            const place = p.birthPlace ?? p.deathPlace;
            const more = view.s > DETAIL_FROM ? details?.[b.id] : undefined;
            return (
              <button
                key={b.id}
                type="button"
                className={`compact-box sex-${p.sex}${b.id === data.refId ? " reference" : ""}${b.id === selectedId ? " selected" : ""}${path?.people.has(b.id) ? " on-path" : ""}`}
                style={{ left: b.x, top: b.y, width: FULL_W, height: FULL_H }}
                onClick={() => onClick(b.id)}
                onDoubleClick={() => onDoubleClick(b.id)}
                title={`${name}\n${t(autoCentre ? "tree.fullCardHint" : "tree.cardHintStill")}`}
              >
                {more ? (
                  <CardDetails person={p} details={more} symbols={symbols} scale={view.s} w={FULL_W} h={FULL_H} marks={marks} times={marks.repeats[b.id]} />
                ) : (
                  <>
                <span className="compact-name">
                  <strong>{p.surname.toUpperCase() || t("people.unknownName")}</strong> {p.given}
                </span>
                <span className="compact-life">{lifeText(p, (n) => t("tree.compactAge", { n }))}</span>
                {place && <span className="compact-place">{place}</span>}
                <PersonMarks id={b.id} marks={marks} times={marks.repeats[b.id]} short />
                  </>
                )}
              </button>
            );
          })}
        </div>
      )}
      {/* Pastilles 1 et 2, de la même taille à tous les zooms. */}
      {ends.map((id, i) => {
        const b = id && layout.boxes.find((x) => x.id === id);
        return b ? (
          <span key={i} className="relate-number relate-pin" style={{ left: view.x + b.x * view.s, top: view.y + b.y * view.s }} aria-hidden="true">
            {i + 1}
          </span>
        ) : null;
      })}
    </>
  );
}

/** Recherche d'une personne dans l'affichage complet : la vue va sur elle. */
export function fullMatches(data: FullData, query: string, fold: (s: string) => string): string[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return Object.values(data.people)
    .filter((p) => {
      const text = fold(`${p.surname} ${p.given} ${p.birthYear ?? ""} ${p.deathYear ?? ""}`);
      return words.every((w) => text.includes(w));
    })
    .slice(0, 12)
    .map((p) => p.id);
}
