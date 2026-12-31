/**
 * Dessin de l'arbre en éventail (géométrie dans fan.ts).
 *
 * Chaque case est colorée selon la lignée (les quatre grands-parents), en
 * teintes claires pour que le texte reste lisible ; le numéro Sosa, le nom et
 * les années s'affichent au survol. Un clic montre la fiche à côté (et
 * centre l'arbre si on l'a choisi), un double-clic l'ouvre en grand, comme pour les cartes. Les cases en pointillés
 * sont les parents inconnus : un clic ouvre le formulaire d'ajout.
 */
import type { KeyboardEvent } from "react";
import { t, yearText } from "../i18n.ts";
import { arcPath, polar, RADIAL_FROM, type FanLayout, type FanSector } from "./fan.ts";
import type { TreePerson } from "./layout.ts";

const years = (p: TreePerson) => (yearText(p.birthYear) || yearText(p.deathYear) ? `${yearText(p.birthYear) ?? ""}–${yearText(p.deathYear) ?? ""}` : "");
/** Coupe un texte au nombre de caractères qui tiennent, avec des points de suspension. */
const fit = (text: string, max: number) => (max < 2 ? "" : text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`);
/** Largeur moyenne d'un caractère, en fraction de la taille de police. */
const CHAR = 0.58;

export function FanChart({
  layout,
  people,
  rootId,
  selectedId,
  autoCentre,
  onClick,
  onDoubleClick,
  onAdd,
  times,
  hoverId,
  onHover,
}: {
  layout: FanLayout;
  people: Record<string, TreePerson>;
  rootId: string;
  /** Personne dont la fiche est ouverte à côté. */
  selectedId: string | null;
  autoCentre: boolean;
  onClick: (id: string) => void;
  onDoubleClick: (id: string) => void;
  onAdd: (sector: FanSector) => void;
  /** Nombre de cases de chaque personne dans l'éventail (2 ou plus : implexe). */
  times: Map<string, number>;
  hoverId: string | null;
  onHover: (id: string | null) => void;
}) {
  const { cx, cy } = layout;
  const root = people[rootId]!;
  const activate = (s: FanSector) => (s.personId ? onClick(s.personId) : onAdd(s));
  const onKey = (e: KeyboardEvent, s: FanSector) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate(s);
    }
  };

  return (
    <svg className="fan" width={layout.width} height={layout.height} role="group" aria-label={t("tree.fan")}>
      {layout.sectors.map((s) => {
        const person = s.personId ? people[s.personId] : null;
        const name = person ? [person.surname.toUpperCase(), person.given].filter(Boolean).join(" ") : "";
        const n = s.personId ? (times.get(s.personId) ?? 1) : 1;
        const label = person ? `${n > 1 ? `×${n} · ` : ""}Sosa ${s.sosa} · ${name}${years(person) ? ` (${years(person)})` : ""}` : t(s.add?.relation === "father" ? "tree.addFather" : "tree.addMother");
        return (
          <g
            key={s.key}
            className={`fan-sector${n > 1 ? " repeated" : ""}${n > 1 && s.personId === hoverId ? " same-person" : ""}${s.personId && s.personId === selectedId ? " selected" : ""}${person ? ` lineage-${s.lineage} sex-${person.sex}` : " fan-add"}`}
            role="button"
            tabIndex={0}
            aria-label={label}
            onClick={() => activate(s)}
            onMouseEnter={() => onHover(n > 1 ? s.personId : null)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(n > 1 ? s.personId : null)}
            onBlur={() => onHover(null)}
            onDoubleClick={() => s.personId && onDoubleClick(s.personId)}
            onKeyDown={(e) => onKey(e, s)}
          >
            <title>{`${label}\n${person ? t(autoCentre ? "tree.cardHint" : "tree.cardHintStill") : ""}`}</title>
            <path d={s.path} />
            {person ? <SectorText sector={s} person={person} times={n} cx={cx} cy={cy} /> : s.generation < RADIAL_FROM && <AddMark sector={s} cx={cx} cy={cy} />}
          </g>
        );
      })}
      <g
        className="fan-sector fan-root"
        role="button"
        tabIndex={0}
        aria-label={`${root.surname.toUpperCase()} ${root.given}`}
        onDoubleClick={() => onDoubleClick(rootId)}
        onKeyDown={(e) => e.key === "Enter" && onDoubleClick(rootId)}
      >
        <title>{`${root.surname.toUpperCase()} ${root.given} ${years(root)}\n${t("tree.cardCentral")}`}</title>
        <circle cx={cx} cy={cy} r={layout.rootR} />
        <text x={cx} y={cy - 6} textAnchor="middle" className="fan-name">
          {fit(root.surname.toUpperCase(), 13)}
        </text>
        <text x={cx} y={cy + 9} textAnchor="middle">
          {fit(root.given, 15)}
        </text>
        <text x={cx} y={cy + 23} textAnchor="middle" className="fan-years">
          {years(root)}
        </text>
      </g>
    </svg>
  );
}

function SectorText({ sector: s, person, times, cx, cy }: { sector: FanSector; person: TreePerson; times: number; cx: number; cy: number }) {
  const mid = (s.a0 + s.a1) / 2;
  // « ×2 » devant le nom d'un ancêtre présent plusieurs fois.
  const surname = `${times > 1 ? `×${times} ` : ""}${person.surname.toUpperCase()}`;
  const given = person.given;

  if (s.generation < RADIAL_FROM) {
    // Texte le long de l'arc ; à l'envers sous le centre, pour rester lisible.
    const below = Math.sin((mid * Math.PI) / 180) > 0.05;
    const rMid = (s.r0 + s.r1) / 2;
    const fs = s.generation <= 2 ? 11 : 10;
    const lines = [
      { text: surname, r: rMid + (below ? -10 : 10), cls: "fan-name" },
      { text: given, r: rMid + (below ? 3 : -3), cls: "" },
      { text: years(person), r: rMid + (below ? 16 : -16), cls: "fan-years" },
    ].filter((l) => l.text && (l.cls !== "fan-years" || s.generation <= 4));
    return (
      <>
        {lines.map((l, i) => {
          const id = `fan-arc-${s.key}-${i}`;
          const length = ((Math.abs(s.a1 - s.a0) * Math.PI) / 180) * l.r - 6;
          return (
            <g key={id}>
              <path id={id} d={arcPath(cx, cy, l.r, s.a0, s.a1, below)} fill="none" stroke="none" />
              <text className={l.cls} style={{ fontSize: l.cls === "fan-years" ? fs - 2 : fs }} dy={fs / 3}>
                <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
                  {fit(l.text, Math.floor(length / (fs * CHAR)))}
                </textPath>
              </text>
            </g>
          );
        })}
      </>
    );
  }

  // Texte dans le sens du rayon, du bord intérieur vers l'extérieur ; retourné sur la moitié gauche.
  const slot = ((Math.abs(s.a1 - s.a0) * Math.PI) / 180) * ((s.r0 + s.r1) / 2);
  const fs = Math.max(4, Math.min(11, slot * 0.4));
  const length = s.r1 - s.r0 - 8;
  const max = Math.floor(length / (fs * CHAR));
  const twoLines = slot >= fs * 2.4;
  const left = Math.cos((mid * Math.PI) / 180) < 0;
  const anchor = polar(cx, cy, left ? s.r1 - 4 : s.r0 + 4, mid);
  const rotate = left ? mid + 180 : mid;
  const transform = `rotate(${rotate} ${anchor.x} ${anchor.y})`;
  if (!twoLines) {
    return (
      <text x={anchor.x} y={anchor.y} dy={fs / 3} style={{ fontSize: fs }} transform={transform}>
        {fit(`${surname} ${given}`.trim(), max)}
      </text>
    );
  }
  return (
    <text x={anchor.x} y={anchor.y} style={{ fontSize: fs }} transform={transform}>
      <tspan className="fan-name" x={anchor.x} dy={-fs * 0.2}>
        {fit(surname, max)}
      </tspan>
      <tspan x={anchor.x} dy={fs * 1.05}>
        {fit(given, max)}
      </tspan>
    </text>
  );
}

function AddMark({ sector: s, cx, cy }: { sector: FanSector; cx: number; cy: number }) {
  const mid = (s.a0 + s.a1) / 2;
  const p = polar(cx, cy, (s.r0 + s.r1) / 2, mid);
  return (
    <text x={p.x} y={p.y} dy={5} textAnchor="middle" className="fan-plus">
      +
    </text>
  );
}
