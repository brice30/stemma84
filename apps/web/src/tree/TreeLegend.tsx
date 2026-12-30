/**
 * Légende posée dans un coin du dessin : ce que veulent dire les couleurs, les
 * traits et les repères de la vue affichée, et eux seuls. Elle se replie ; le
 * choix est retenu sur l'appareil. Repliée d'office sur un petit écran ou une tablette, où elle cacherait des cases.
 */
import { useState, type ReactNode } from "react";
import { IconChevronDown, IconListDetails } from "@tabler/icons-react";
import { t } from "../i18n.ts";

export type LegendView = "cards" | "compact" | "full" | "fan";
export interface LegendContent {
  view: LegendView;
  /** Symbole d'union choisi dans les préférences. */
  symbol: string;
  related: boolean;
  crossing: boolean;
  twins: boolean;
  repeated: boolean;
  /** Cartes en tirets : autre union d'un ancêtre. */
  otherUnion: boolean;
  /** Cases « + » d'un parent à ajouter. */
  toAdd: boolean;
}

const KEY = "stemma84.tree.legend";
const readOpen = () => {
  const saved = localStorage.getItem(KEY);
  return saved === null ? window.innerWidth >= 1200 : saved === "1";
};

const Line = ({ children }: { children: ReactNode }) => (
  <svg className="legend-sample" width="30" height="14" aria-hidden="true">
    {children}
  </svg>
);
const Box = ({ kind }: { kind: string }) => <span className={`legend-sample legend-box ${kind}`} aria-hidden="true" />;

function entries(c: LegendContent): [string, ReactNode, string][] {
  const out: [string, ReactNode, string][] = [];
  if (c.view === "fan") {
    for (const n of [0, 1, 2, 3] as const) out.push([`l${n}`, <Box kind={`lineage-${n}`} />, t(`tree.legend.lineage${n}`)]);
  } else {
    out.push(["m", <Box kind="man" />, t("tree.legend.man")], ["f", <Box kind="woman" />, t("tree.legend.woman")]);
    out.push(["u", <span className="legend-sample tree-symbol" aria-hidden="true">{c.symbol}</span>, t("tree.legend.union")]);
  }
  out.push(["centre", <Box kind="centre" />, t(c.view === "full" ? "tree.legend.main" : c.view === "compact" ? "tree.legend.reference" : "tree.legend.centre")]);
  if (c.view === "full") {
    out.push([
      "colour",
      <Line>
        <path className="full-line union-0" d="M0 2H30" />
        <path className="full-line union-1" d="M0 7H30" />
        <path className="full-line union-2" d="M0 12H30" />
      </Line>,
      t("tree.legend.colours"),
    ]);
  }
  if (c.view === "compact") out.push(["inlaw", <Box kind="dashed" />, t("tree.legend.inLaw")]);
  if (c.otherUnion) out.push(["other", <Box kind="dashed" />, t("tree.legend.otherUnion")]);
  if (c.toAdd) out.push(["add", <Box kind="dashed add" />, t("tree.legend.toAdd")]);
  if (c.related) {
    out.push([
      "related",
      <Line>
        <path className="related-line" d="M0 7H30" />
        <path className="related-core" d="M0 7H30" />
      </Line>,
      t("tree.legend.related"),
    ]);
  }
  if (c.crossing) {
    out.push([
      "crossing",
      <Line>
        <path className="crossing-line" d="M0 7H30" />
      </Line>,
      t("tree.legend.crossing"),
    ]);
  }
  if (c.twins) {
    out.push([
      "twins",
      <Line>
        <path className="legend-twins" d="M15 0V6M6 13V6H24V13" />
      </Line>,
      t("tree.legend.twins"),
    ]);
  }
  if (c.repeated) out.push(["repeat", <span className="legend-sample" aria-hidden="true"><span className="kin-badge repeat">×2</span></span>, t("tree.legend.repeated")]);
  return out;
}

export function TreeLegend(content: LegendContent) {
  const [open, setOpen] = useState(readOpen);
  const toggle = () => {
    localStorage.setItem(KEY, open ? "0" : "1");
    setOpen(!open);
  };
  return (
    // Toucher la légende ne déplace pas l'arbre et ne referme pas la fiche.
    <div className="tree-legend" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-expanded={open} onClick={toggle}>
        <IconListDetails size={16} aria-hidden="true" /> {t("tree.legend")}
        {open && <IconChevronDown size={14} aria-hidden="true" />}
      </button>
      {open && (
        <ul>
          {entries(content).map(([key, sample, text]) => (
            <li key={key}>
              {sample}
              <span>{text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
