/**
 * Personnes nommées dans un article de presse.
 *
 * Un avis de décès nomme souvent toute la famille (la veuve, les enfants, les
 * gendres, les petits-enfants). Chaque personne nommée est reliée à l'article
 * par une citation de la source sur sa fiche, avec son rôle dans l'article en
 * note de citation (« le défunt », « sa veuve », « petit-fils »). Ainsi l'article
 * apparaît dans les sources de chacune, et l'export GEDCOM le garde.
 *
 * On choisit une personne déjà dans l'arbre, ou on la crée (nom et prénom) :
 * elle reste à rattacher à sa famille depuis sa fiche.
 */
import { useState, type FormEvent } from "react";
import { IconUserPlus } from "@tabler/icons-react";
import { api } from "../api.ts";
import { t } from "../i18n.ts";
import { Buttons, EditForm, Field, SexButtons, useSave } from "../people/editing.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";

export function NamePerson({ sourceId, onAdded }: { sourceId: string; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [person, setPerson] = useState<PersonListItem | null>(null);
  const [given, setGiven] = useState("");
  const [surname, setSurname] = useState("");
  const [sex, setSex] = useState("U");
  const [role, setRole] = useState("");
  const reset = () => {
    setPerson(null);
    setGiven("");
    setSurname("");
    setSex("U");
    setRole("");
  };
  const { busy, error, run } = useSave(() => {
    reset();
    onAdded();
  });
  const ready = mode === "existing" ? person !== null : given.trim() !== "" || surname.trim() !== "";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    void run(async () => {
      const personId = mode === "existing" ? person!.id : (await api<{ id: string }>("POST", "/api/persons", { given, surname, sex })).id;
      await api("POST", "/api/citations", { personId, sourceId, evidence: "direct", note: role.trim() || undefined });
    });
  };

  if (!open)
    return (
      <button type="button" className="add-button" onClick={() => setOpen(true)}>
        <IconUserPlus size={16} /> {t("press.addPerson")}
      </button>
    );
  return (
    <EditForm onSubmit={submit} onCancel={() => setOpen(false)} dirty={ready || role.trim() !== ""} className="press-person">
      <div className="segmented" role="radiogroup">
        {(["existing", "new"] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
            {t(m === "existing" ? "link.existing" : "link.new")}
          </button>
        ))}
      </div>
      <div className="form-grid">
        {mode === "existing" ? (
          <div className="wide">
            <PersonPicker value={person} onChange={setPerson} />
          </div>
        ) : (
          <>
            <Field label={t("edit.given")}>
              <input value={given} onChange={(e) => setGiven(e.target.value)} autoFocus />
            </Field>
            <Field label={t("edit.surname")}>
              <input value={surname} onChange={(e) => setSurname(e.target.value)} />
            </Field>
            <div className="field-group">
              <span className="field-label">{t("edit.sex")}</span>
              <SexButtons value={sex} onChange={setSex} />
            </div>
          </>
        )}
        <Field label={t("press.role")} hint={t("press.roleHint")} wide>
          <input value={role} onChange={(e) => setRole(e.target.value)} />
        </Field>
      </div>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={() => setOpen(false)} keys="enter" />
    </EditForm>
  );
}
