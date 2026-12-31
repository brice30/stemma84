/**
 * Les petits arbres de la vérification d'un recensement :
 *  - HouseholdTree, au-dessus des lignes, replié sauf demande : tout le ménage à sa place, un clic mène à la ligne ;
 *  - CandidateKin, sous une fiche proposée : sa famille proche, avec ceux que la liste nomme aussi.
 * Même code partout : en vert, ceux du foyer ; pâle, ceux que seul l'arbre connaît ; en orange plein, la fiche proposée.
 * Ils montrent seulement ; rien n'est choisi ni relié ici. L'état se lit aussi sans les couleurs (signe et légende).
 */
import { useState, type ReactNode } from "react";
import { t, type TextKey } from "../i18n.ts";
import { householdTree, lifeText, recordKin, type BoxState, type CloseKin, type TreeBox } from "./householdTree.ts";
import type { MemberForm } from "./household.ts";

const SIGN: Record<BoxState, string> = { found: "✓", confirm: "?", new: "+", absent: "" };
const STATES: BoxState[] = ["found", "confirm", "new", "absent"];
const OPEN_KEY = "stemma84.householdTree.open";
const rememberedOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
};

/** Identifiant de la ligne d'un membre, pour y aller depuis l'arbre. */
export const lineId = (key: string) => `household-line-${key}`;
function goToLine(key: string) {
  const line = document.getElementById(lineId(key));
  line?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  line?.focus({ preventScroll: true });
}

export function HouseholdTree({ members, used, kin, year }: { members: MemberForm[]; used: Map<string, { id: string; chosen: boolean }>; kin: CloseKin; year: number | null }) {
  const [open, setOpen] = useState(rememberedOpen);
  const tree = householdTree(members, used, kin, year);
  if (!tree) return null;
  const { head, spouses, headParents, spouseParents, children, others } = tree;
  const all = [head, ...spouses, ...headParents, ...spouseParents, ...children, ...others];
  const count = (state: BoxState) => all.filter((b) => b.state === state).length;

  const box = (b: TreeBox, kinship: "child" | "other" | null = null): ReactNode => {
    const name = `${b.given} ${b.surname}`.trim() || t("people.unknownName");
    const about = [name, b.detail, t(`census.tree.${b.state}` as TextKey), kinship === "child" && !b.solid ? t("census.tree.listOnly") : ""].filter(Boolean).join(" · ");
    const className = `mini-box hh-box ${b.state}`;
    const content = (
      <>
        <span className="mini-name">
          {SIGN[b.state] && (
            <span className="hh-sign" aria-hidden="true">
              {SIGN[b.state]}
            </span>
          )}
          {b.given || b.surname || t("people.unknownName")}
          {b.given && b.surname && b.surname.toLowerCase() !== head.surname.toLowerCase() && <span className="surname"> {b.surname}</span>}
        </span>
        <span className="mini-years">{[kinship === "other" ? b.relation : "", b.detail].filter(Boolean).join(" · ")}</span>
      </>
    );
    const shown = b.key ? (
      <button type="button" className={className} title={about} aria-label={about} onClick={() => goToLine(b.key!)}>
        {content}
      </button>
    ) : (
      <span className={className} title={about}>
        {content}
      </span>
    );
    return (
      <span key={b.key ?? b.id} className={kinship === "child" ? `hh-child${b.solid ? "" : " list-only"}` : "hh-slot"}>
        {shown}
      </span>
    );
  };
  const couple = (list: TreeBox[]) =>
    list.flatMap((b, i) => [
      i > 0 && (
        <span key={`x${i}`} className="union-mark" aria-hidden="true">
          ×
        </span>
      ),
      box(b),
    ]);

  return (
    <details
      className="household-tree"
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        if (now === open) return;
        setOpen(now);
        try {
          localStorage.setItem(OPEN_KEY, now ? "1" : "0");
        } catch {
          // Stockage refusé : le choix vaut pour cette page seulement.
        }
      }}
    >
      <summary>
        {t("census.tree.title")}
        <span className="hint">
          {(["found", "confirm", "new"] as const)
            .filter((s) => count(s) > 0)
            .map((s) => t(`census.tree.${s}Count`, { count: count(s) }))
            .join(" · ")}
        </span>
      </summary>
      <div className="mini-tree">
        {(headParents.length > 0 || spouseParents.length > 0) && (
          <div className="mini-level hh-parents">
            {[
              { list: headParents, of: head },
              { list: spouseParents, of: spouses[0] },
            ].map(
              ({ list, of }, i) =>
                list.length > 0 && (
                  <div key={i} className="mini-group" role="group" aria-label={t("census.tree.parentsOf", { name: of!.given || of!.surname })}>
                    <div className="mini-couple">{couple(list)}</div>
                    <span className="hh-of">{t("census.tree.parentsOf", { name: of!.given || of!.surname })}</span>
                  </div>
                ),
            )}
          </div>
        )}
        <div className="mini-group">
          <div className="mini-couple" role="group" aria-label={t("mini.union")}>
            {box(head)}
            {spouses.map((b) => (
              <span key={b.key ?? b.id} className="hh-spouse">
                <span className={`hh-bond${b.solid ? "" : " list-only"}`} title={b.solid ? undefined : t("census.tree.listOnly")} />
                {box(b)}
              </span>
            ))}
          </div>
          {children.length > 0 && (
            <div className="hh-children" role="group" aria-label={t("record.children")}>
              {children.map((b) => box(b, "child"))}
            </div>
          )}
        </div>
        {others.length > 0 && (
          <div className="mini-level mini-unions" role="group" aria-label={t("census.tree.others")}>
            <span className="hh-of">{t("census.tree.others")}</span>
            {others.map((b) => box(b, "other"))}
          </div>
        )}
      </div>
      <p className="hint hh-legend">
        {STATES.filter((s) => count(s) > 0).map((s) => (
          <span key={s}>
            <span className={`hh-key ${s}`} aria-hidden="true">
              {SIGN[s]}
            </span>{" "}
            {t(`census.tree.${s}`)}
          </span>
        ))}
        {[...spouses, ...children].some((b) => !b.solid) && (
          <span>
            <span className="hh-bond list-only" aria-hidden="true" /> {t("census.tree.listOnly")}
          </span>
        )}
      </p>
    </details>
  );
}

/** La famille proche d'une fiche proposée ou choisie, dépliable. */
export function CandidateKin({ id, kin, inList, open = false }: { id: string; kin: CloseKin; inList: ReadonlySet<string>; open?: boolean }) {
  const family = recordKin(id, kin, inList);
  if (!family) return null;
  const self = kin.people[id]!;
  const box = (person: string, unknown?: string) => {
    const p = kin.people[person];
    if (!p) return <span className="mini-box unknown">{unknown}</span>;
    const listed = person !== id && inList.has(person);
    return (
      <span key={person} className={`mini-box hh-box ${person === id ? "self" : listed ? "found" : "absent"}`} title={[`${p.given} ${p.surname}`.trim(), listed ? t("census.tree.inList") : ""].filter(Boolean).join(" · ")}>
        <span className="mini-name">
          {listed && (
            <span className="hh-sign" aria-hidden="true">
              ✓
            </span>
          )}
          {p.given || p.surname || t("people.unknownName")}
          {p.given && p.surname && p.surname !== self.surname && <span className="surname"> {p.surname}</span>}
        </span>
        <span className="mini-years">{lifeText(p)}</span>
      </span>
    );
  };
  const couple = (list: string[]) =>
    list.flatMap((p, i) => [
      i > 0 && (
        <span key={`x${i}`} className="union-mark" aria-hidden="true">
          ×
        </span>
      ),
      box(p),
    ]);
  return (
    <details className="candidate-kin" open={open}>
      <summary>
        {t("mini.title")}
        {family.listed.length > 0 && <span className="chip hh-listed">✓ {t("census.tree.listedCount", { count: family.listed.length })}</span>}
      </summary>
      <div className="mini-tree">
        <div className="mini-level">
          {family.parents.map((f) => (
            <div key={f.id} className="mini-group">
              <div className="mini-couple" role="group" aria-label={t("record.parents")}>
                {f.partners.length > 0 ? couple(f.partners) : box("", t("census.tree.unknownParents"))}
              </div>
              <div className="mini-children" role="group" aria-label={t("record.siblings")}>
                {f.children.map((p) => box(p))}
              </div>
            </div>
          ))}
          {family.parents.length === 0 && box(id)}
        </div>
        {family.unions.length > 0 && (
          <div className="mini-level mini-unions">
            {family.unions.map((u) => (
              <div key={u.id} className="mini-group">
                <div className="mini-couple" role="group" aria-label={t("mini.union")}>
                  <span className="mini-box hh-box self">{self.given || self.surname}</span>
                  <span className="union-mark" aria-hidden="true">
                    ×
                  </span>
                  {u.partners.length > 0 ? couple(u.partners) : box("", t("record.unknownPartner"))}
                </div>
                {u.children.length > 0 && (
                  <div className="mini-children" role="group" aria-label={t("record.children")}>
                    {u.children.map((p) => box(p))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="hint hh-legend">
        <span>
          <span className="hh-key self" aria-hidden="true" /> {t("census.tree.self")}
        </span>
        {family.listed.length > 0 && (
          <span>
            <span className="hh-key found" aria-hidden="true">
              ✓
            </span>{" "}
            {t("census.tree.inList")}
          </span>
        )}
        <span>
          <span className="hh-key absent" aria-hidden="true" /> {t("census.tree.treeOnly")}
        </span>
      </p>
    </details>
  );
}
