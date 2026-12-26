/**
 * Dessin de l'affichage complet (voir fullTree.ts), dans la zone que TreeScreen
 * déplace et zoome. Un arbre peut compter des milliers de personnes : seul ce
 * qui est à l'écran est dessiné, et de loin chaque personne n'est plus qu'un
 * rectangle de couleur (cliquable quand même).
 */
import { useMemo, type MouseEvent } from "react";
import { t, yearText } from "../i18n.ts";
import { lifeText } from "./compact.ts";
import { FULL_H, FULL_W, type FullBox, type FullData, type FullLayout } from "./fullTree.ts";

/** En dessous de cette échelle, le texte serait illisible : rectangles seulement. */
const READABLE = 0.38;

export function FullTree({
  data,
  layout,
  view,
  size,
  selectedId,
  symbol,
  onClick,
  onDoubleClick,
}: {
  data: FullData;
  layout: FullLayout;
  view: { x: number; y: number; s: number };
  /** Taille de la zone à l'écran. */
  size: { w: number; h: number };
  selectedId: string | null;
  /** Symbole d'union choisi dans les préférences. */
  symbol: string;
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
  const allLines = useMemo(() => layout.lines.map((l) => l.d).join(""), [layout]);
  const lines = readable ? layout.lines.filter((l) => l.x2 >= x1 && l.x1 <= x2 && l.y2 >= y1 && l.y1 <= y2).map((l) => l.d).join("") : allLines;

  const at = (e: MouseEvent): FullBox | undefined => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left - view.x) / view.s;
    const y = (e.clientY - box.top - view.y) / view.s;
    return layout.boxes.find((b) => x >= b.x && x <= b.x + FULL_W && y >= b.y && y <= b.y + FULL_H);
  };
  const marked = [data.refId, selectedId].filter((id): id is string => id !== null);

  return (
    <>
      <svg
        className="full-tree"
        width="100%"
        height="100%"
        aria-hidden="true"
        onClick={(e) => !readable && at(e) && onClick(at(e)!.id)}
        onDoubleClick={(e) => !readable && at(e) && onDoubleClick(at(e)!.id)}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.s})`}>
          <path className="full-line" d={lines} />
          {!readable && (
            <>
              <path className="full-far sex-U" d={far.U} />
              <path className="full-far sex-M" d={far.M} />
              <path className="full-far sex-F" d={far.F} />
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
        <div className="tree-canvas" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          {layout.labels.map((l) => {
            const text = [yearText(l.family.marriageYear), l.family.marriagePlace].filter(Boolean).join(" · ");
            if (!text || l.x < x1 || l.x > x2 || l.y < y1 || l.y > y2) return null;
            return (
              <span key={l.key} className="compact-marriage" style={{ left: l.x, top: l.y }} title={`${t("tree.union")} : ${text}`}>
                <span className="tree-symbol" aria-hidden="true">{symbol}</span> {text}
              </span>
            );
          })}
          {layout.boxes.map((b) => {
            const p = data.people[b.id];
            if (!p || b.x > x2 || b.x + FULL_W < x1 || b.y > y2 || b.y + FULL_H < y1) return null;
            const name = [p.surname.toUpperCase(), p.given].filter(Boolean).join(" ") || t("people.unknownName");
            const place = p.birthPlace ?? p.deathPlace;
            return (
              <button
                key={b.id}
                type="button"
                className={`compact-box sex-${p.sex}${b.id === data.refId ? " reference" : ""}${b.id === selectedId ? " selected" : ""}`}
                style={{ left: b.x, top: b.y, width: FULL_W, height: FULL_H }}
                onClick={() => onClick(b.id)}
                onDoubleClick={() => onDoubleClick(b.id)}
                title={`${name}\n${t("tree.fullCardHint")}`}
              >
                <span className="compact-name">
                  <strong>{p.surname.toUpperCase() || t("people.unknownName")}</strong> {p.given}
                </span>
                <span className="compact-life">{lifeText(p, (n) => t("tree.compactAge", { n }))}</span>
                {place && <span className="compact-place">{place}</span>}
              </button>
            );
          })}
        </div>
      )}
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
