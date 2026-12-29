/**
 * Choix de la partie de l'arbre ouverte à un compte ou à un lien : tout, ou une
 * branche (une personne de départ et ce qu'on prend autour d'elle). Le calcul est
 * fait par le serveur (privacy/branch.ts), qui n'envoie rien du reste.
 */
import { useId, useState } from "react";
import { t, type TextKey } from "../i18n.ts";
import { PersonPicker, fullName } from "../research/PersonPicker.tsx";

export const BRANCH_KINDS = ["family", "ancestors", "descendants"] as const;
export type BranchKind = (typeof BRANCH_KINDS)[number];
export interface Branch {
  personId: string;
  kind: BranchKind;
  /** null : la personne n'est plus dans l'arbre. */
  personName: string | null;
}
/** Choix en cours : « branch » sans personne n'est pas encore complet. */
export type BranchDraft = Branch | "incomplete" | null;

export const branchBody = (b: Branch | null) => b && { personId: b.personId, kind: b.kind };

/** « Côté de DUPONT Marie », ou rien quand tout l'arbre est ouvert. */
export function branchSummary(branch: Branch | null): string | null {
  if (!branch) return null;
  return branch.personName === null ? t("branch.lost") : t(`branch.${branch.kind}.short` as TextKey, { name: branch.personName });
}

export function BranchChoice({ initial, onChange }: { initial: Branch | null; onChange: (draft: BranchDraft) => void }) {
  const group = useId();
  const [limited, setLimited] = useState(initial !== null);
  const [kind, setKind] = useState<BranchKind>(initial?.kind ?? "family");
  const [person, setPerson] = useState(initial && initial.personName !== null ? { id: initial.personId, name: initial.personName } : null);
  const tell = (on: boolean, k: BranchKind, p: typeof person) => onChange(!on ? null : p ? { personId: p.id, kind: k, personName: p.name } : "incomplete");
  return (
    <fieldset className="role-choice branch-choice">
      <legend>{t("branch.legend")}</legend>
      {[false, true].map((on) => (
        <label key={String(on)} className="radio">
          <input
            type="radio"
            name={`${group}-scope`}
            checked={limited === on}
            onChange={() => {
              setLimited(on);
              tell(on, kind, person);
            }}
          />
          <span>{t(on ? "branch.one" : "branch.all")}</span>
        </label>
      ))}
      {limited && (
        <div className="branch-details">
          <p>{t("branch.from")}</p>
          {person ? (
            <p className="picked">
              <strong>{person.name}</strong>{" "}
              <button
                type="button"
                className="link"
                onClick={() => {
                  setPerson(null);
                  tell(true, kind, null);
                }}
              >
                {t("picker.change")}
              </button>
            </p>
          ) : (
            <PersonPicker
              value={null}
              onChange={(p) => {
                const next = p && { id: p.id, name: fullName(p) };
                setPerson(next);
                tell(true, kind, next);
              }}
            />
          )}
          {BRANCH_KINDS.map((k) => (
            <label key={k} className="radio">
              <input
                type="radio"
                name={`${group}-kind`}
                checked={kind === k}
                onChange={() => {
                  setKind(k);
                  tell(true, k, person);
                }}
              />
              <span>
                <strong>{t(`branch.${k}` as TextKey)}</strong> — {t(`branch.${k}.hint` as TextKey)}
              </span>
            </label>
          ))}
          <p className="hint">{t("branch.hint")}</p>
        </div>
      )}
    </fieldset>
  );
}
