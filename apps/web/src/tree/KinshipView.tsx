/**
 * Vue « Parenté » de l'arbre : le lien entre la personne au centre et une
 * autre, choisie dans la liste (par défaut l'individu principal). L'ancêtre
 * commun est en haut, chaque lignée descend de son côté jusqu'à la personne ;
 * sans ancêtre commun, le chemin par les unions (lien par alliance).
 */
import { useEffect, useState } from "react";
import { IconArrowDown, IconArrowRight } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t, yearText } from "../i18n.ts";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import type { TreePerson } from "./layout.ts";
import { article, kinshipName } from "./kinshipName.ts";

interface Kinship {
  kind: "same" | "blood" | "spouse" | "alliance" | "none";
  up: number;
  down: number;
  half: boolean;
  ancestors: string[];
  pathA: string[];
  pathB: string[];
  chain: { id: string; link: "parent" | "child" | "spouse" | null }[];
  people: Record<string, TreePerson>;
}

const nameOf = (p: TreePerson | undefined) => (p ? [p.surname.toUpperCase(), p.given].filter(Boolean).join(" ") || t("people.unknownName") : "");

function KinCard({ person, onOpen, highlight }: { person: TreePerson | undefined; onOpen: (id: string) => void; highlight?: boolean }) {
  if (!person) return null;
  return (
    <button type="button" className={`kin-card sex-${person.sex}${highlight ? " highlight" : ""}`} onClick={() => onOpen(person.id)} title={t("tree.kinOpen")}>
      <strong>{nameOf(person)}</strong>
      {(yearText(person.birthYear) || yearText(person.deathYear)) && (
        <span className="hint">
          {yearText(person.birthYear) ?? ""}–{yearText(person.deathYear) ?? ""}
        </span>
      )}
    </button>
  );
}

export function KinshipView({ rootId, mainId, onOpen }: { rootId: string; mainId: string | null; onOpen: (id: string) => void }) {
  const [other, setOther] = useState<{ id: string; label: string } | null>(mainId && mainId !== rootId ? { id: mainId, label: "" } : null);
  const [choosing, setChoosing] = useState(other === null);
  const [result, setResult] = useState<Kinship | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setResult(null);
    if (!other) return;
    api<Kinship>("GET", `/api/tree/kinship?a=${encodeURIComponent(rootId)}&b=${encodeURIComponent(other.id)}`)
      .then((k) => {
        setResult(k);
        setError("");
      })
      .catch((e) => setError(errorText(e)));
  }, [rootId, other]);

  const a = result?.people[rootId];
  const b = other ? result?.people[other.id] : undefined;
  let sentence = "";
  if (result && a && b) {
    if (result.kind === "same") sentence = t("tree.kinSame");
    else if (result.kind === "spouse") sentence = t("tree.kinSpouse", { a: nameOf(a), b: nameOf(b) });
    else if (result.kind === "alliance") sentence = t("tree.kinAlliance", { a: nameOf(a), b: nameOf(b) });
    else if (result.kind === "none") sentence = t("tree.kinNone", { a: nameOf(a), b: nameOf(b) });
    else {
      const name = kinshipName(result.up, result.down, result.half, a.sex);
      sentence = t("tree.kinIs", { a: nameOf(a), rel: `${article(name, a.sex)}${name}`, b: nameOf(b) });
    }
  }
  const linkText = (link: "parent" | "child" | "spouse" | null) => (link ? t(`tree.kinLink.${link}`) : "");

  return (
    <div className="kinship-view">
      <div className="kinship-choose">
        <span>{t("tree.kinWith")}</span>
        {choosing || !other ? (
          <PersonPicker
            value={null}
            onChange={(p: PersonListItem | null) => {
              if (!p) return;
              setOther({ id: p.id, label: `${p.surname} ${p.given}` });
              setChoosing(false);
            }}
          />
        ) : (
          <>
            <strong>{nameOf(b) || other.label}</strong>
            <button type="button" className="link" onClick={() => setChoosing(true)}>
              {t("tree.kinChange")}
            </button>
          </>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {!other && <p className="hint">{t("tree.kinHint")}</p>}
      {result && (
        <>
          <p className="kinship-sentence">{sentence}</p>
          {result.kind === "blood" && (
            <p className="hint">
              {t("tree.kinDegree", { n: result.up + result.down })}
              {result.half ? ` · ${t("tree.kinHalf")}` : ""}
            </p>
          )}
          {result.kind === "blood" && (
            <div className="kinship-diagram">
              <div className="kin-top">
                {result.ancestors.map((id) => (
                  <KinCard key={id} person={result.people[id]} onOpen={onOpen} highlight={id === rootId || id === other?.id} />
                ))}
                <span className="hint kin-caption">{result.up === 0 || result.down === 0 ? "" : t("tree.kinCommon")}</span>
              </div>
              <div className="kin-columns">
                {[result.pathA, result.pathB].map((path, side) =>
                  path.length === 0 ? null : (
                    <div key={side} className="kin-column">
                      {path.map((id) => (
                        <div key={id} className="kin-step">
                          <IconArrowDown size={16} className="kin-arrow" aria-hidden="true" />
                          <KinCard person={result.people[id]} onOpen={onOpen} highlight={id === rootId || id === other?.id} />
                        </div>
                      ))}
                    </div>
                  ),
                )}
              </div>
            </div>
          )}
          {(result.kind === "alliance" || result.kind === "spouse") && (
            <div className="kin-chain">
              {result.chain.map((step, i) => (
                <span key={step.id} className="kin-step-inline">
                  {i > 0 && (
                    <span className="kin-link">
                      <IconArrowRight size={14} aria-hidden="true" /> {linkText(step.link)}
                    </span>
                  )}
                  <KinCard person={result.people[step.id]} onOpen={onOpen} highlight={i === 0 || i === result.chain.length - 1} />
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
