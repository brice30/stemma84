/**
 * Acte notarié ou succession, détaillé sur sa source : notaire, personnes avec
 * leur rôle et leur part, biens avec leur valeur. Tout s'écrit comme dans l'acte ;
 * relier un nom à une fiche montre l'acte sur cette fiche, sans créer de parenté.
 */
import { useRef, useState, type FormEvent } from "react";
import { IconGavel, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { ASSET_KINDS, DEED_OF_EVENT, DEED_ROLES, DEED_TYPES, deedTotals, type AssetKind, type DeedRole, type DeedTotals, type DeedType } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { NoteText } from "../notes/NoteText.tsx";
import { Buttons, EditForm, Field, useSave } from "../people/editing.tsx";
import { fullName, PersonPicker } from "../research/PersonPicker.tsx";

interface Named {
  id: string;
  surname: string;
  given: string;
}
export interface Deed {
  type: DeedType;
  notary: string | null;
  notaryPlace: string | null;
  registered: string | null;
  notes: string | null;
  people: { id: string; name: string | null; role: DeedRole; relation: string | null; share: string | null; person: Named | null }[];
  assets: { id: string; kind: AssetKind; description: string | null; location: string | null; amount: string | null; party: string | null }[];
  totals: DeedTotals;
  childrenNotNamed: Named[];
}
/** Une personne que la source concerne déjà, pour préremplir un nouvel acte. */
export interface DeedSubject {
  eventType: string | null;
  people: { id: string; name: string }[];
}

export const deedType = (v: string) => t(`deed.type.${v}` as "deed.type.will");
export const deedRole = (v: string) => t(`deed.role.${v}` as "deed.role.heir");
const assetKind = (v: string) => t(`deed.asset.${v}` as "deed.asset.land");
const naturalName = (p: Named) => [p.given, p.surname.toUpperCase()].filter(Boolean).join(" ") || "?";

/** Ce qu'on attend d'ordinaire dans chaque acte, proposé d'abord dans la liste des rôles. */
const USUAL: Record<DeedType, readonly DeedRole[]> = {
  marriage_contract: ["spouse", "donor", "witness"],
  will: ["testator", "legatee", "heir", "witness"],
  donation: ["donor", "donee", "witness"],
  inventory: ["deceased", "spouse", "heir", "guardian", "witness"],
  division: ["heir", "deceased", "spouse", "witness"],
  succession: ["deceased", "heir", "spouse", "legatee"],
  sale: ["seller", "buyer", "witness"],
  lease: ["lessor", "lessee", "witness"],
  loan: ["debtor", "creditor", "witness"],
  receipt: ["creditor", "debtor", "witness"],
  guardianship: ["ward", "guardian", "deceased", "witness"],
  other: ["other", "witness"],
};

function Totals({ totals }: { totals: DeedTotals }) {
  if (!totals.sums.length && !totals.unread) return null;
  return (
    <p className="deed-totals">
      {totals.sums.map((s) => (
        <span key={s.unit}>
          {s.debts ? t("deed.totalNet", { assets: s.assets, debts: s.debts, net: s.net }) : t("deed.total", { assets: s.assets })}
          {s.about && ` ${t("deed.about")}`}
        </span>
      ))}
      {totals.unread > 0 && <span className="hint">{t("deed.unread", { count: totals.unread })}</span>}
    </p>
  );
}

export function DeedBlock({ sourceId, deed, notarial, subjects, canEdit, onOpenPerson, onChanged }: { sourceId: string; deed: Deed | null; /** Source de type « acte notarié ». */ notarial: boolean; subjects: DeedSubject[]; canEdit: boolean; onOpenPerson: (id: string) => void; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  if (!deed && !(notarial && canEdit)) return null;
  const remove = async () => {
    if (!confirm(t("deed.confirmDelete"))) return;
    try {
      await api("DELETE", `/api/deeds/${sourceId}`);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <section className="record-section deed" aria-labelledby="deed-title">
      <h2 id="deed-title">
        <IconGavel size={16} aria-hidden="true" /> {deed ? deedType(deed.type) : t("deed.title")} <HelpButton topic="deed" />
        {deed && canEdit && !editing && (
          <span className="row-tools">
            <button type="button" className="icon-button" onClick={() => setEditing(true)} title={t("deed.edit")} aria-label={t("deed.edit")}>
              <IconPencil size={15} />
            </button>
            <button type="button" className="icon-button" onClick={() => void remove()} title={t("deed.delete")} aria-label={t("deed.delete")}>
              <IconTrash size={15} />
            </button>
          </span>
        )}
      </h2>
      {error && <p className="error">{error}</p>}
      {editing ? (
        <DeedForm
          sourceId={sourceId}
          deed={deed}
          subjects={subjects}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
        />
      ) : deed ? (
        <DeedView deed={deed} canEdit={canEdit} onOpenPerson={onOpenPerson} />
      ) : (
        <>
          <p className="hint">{t("deed.intro")}</p>
          <button type="button" className="add-button" onClick={() => setEditing(true)}>
            <IconPlus size={16} /> {t("deed.start")}
          </button>
        </>
      )}
    </section>
  );
}

function DeedView({ deed, canEdit, onOpenPerson }: { deed: Deed; canEdit: boolean; onOpenPerson: (id: string) => void }) {
  const link = (p: Named, label: string) => (
    <button type="button" className="link" onClick={() => onOpenPerson(p.id)}>
      {label}
    </button>
  );
  return (
    <>
      {(deed.notary || deed.notaryPlace || deed.registered) && (
        <p>
          {[deed.notary && t("deed.by", { name: deed.notary }), deed.notaryPlace].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase())}
          {deed.registered && <span className="hint">{` ${t("deed.registeredLine", { text: deed.registered })}`}</span>}
        </p>
      )}
      {deed.people.length > 0 && (
        <ul className="deed-people">
          {deed.people.map((p) => (
            <li key={p.id}>
              <span className="deed-role">{p.name === null && !p.person ? "" : deedRole(p.role)}</span>
              <span>
                {p.person ? link(p.person, p.name ?? naturalName(p.person)) : p.name ? <strong>{p.name}</strong> : <em>{t("deed.hidden")}</em>}
                {[p.relation, p.share].filter(Boolean).map((x) => (
                  <span key={x} className="deed-detail">
                    {x}
                  </span>
                ))}
                {canEdit && !p.person && p.name && !["witness", "other"].includes(p.role) && <span className="chip">{t("deed.noRecord")}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canEdit && deed.childrenNotNamed.length > 0 && (
        <p className="notice">
          {t("deed.childrenNotNamed")}{" "}
          {deed.childrenNotNamed.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ", "}
              {link(p, naturalName(p))}
            </span>
          ))}
          . {t("deed.childrenHint")}
        </p>
      )}
      {deed.assets.length > 0 && (
        <>
          <h3>{t("deed.assets")}</h3>
          <ul className="deed-assets">
            {deed.assets.map((a) => (
              <li key={a.id}>
                <span>
                  <strong>{assetKind(a.kind)}</strong> {[a.description, a.location].filter(Boolean).join(" — ")}
                  {a.party && <span className="deed-detail">{a.party}</span>}
                </span>
                {a.amount && <span className="deed-amount">{a.kind === "debt" ? `− ${a.amount}` : a.amount}</span>}
              </li>
            ))}
          </ul>
          <Totals totals={deed.totals} />
        </>
      )}
      {deed.notes && <NoteText text={deed.notes} />}
    </>
  );
}

interface PersonLine {
  key: number;
  id?: string;
  name: string;
  role: DeedRole;
  relation: string;
  share: string;
  person: { id: string; label: string } | null;
}
interface AssetLine {
  key: number;
  id?: string;
  kind: AssetKind;
  description: string;
  location: string;
  amount: string;
  party: string;
}

function DeedForm({ sourceId, deed, subjects, onSaved, onCancel }: { sourceId: string; deed: Deed | null; subjects: DeedSubject[]; onSaved: () => void; onCancel: () => void }) {
  const next = useRef(0);
  const key = () => next.current++;
  const [d, setD] = useState(() => {
    const type = deed?.type ?? subjects.map((s) => DEED_OF_EVENT[s.eventType ?? ""]).find(Boolean) ?? "other";
    // Un nouvel acte part de ceux que la source concerne déjà.
    const first = new Map(subjects.flatMap((s) => s.people).map((p) => [p.id, p]));
    const people: PersonLine[] = deed
      ? deed.people.map((p) => ({ key: key(), id: p.id, name: p.name ?? "", role: p.role, relation: p.relation ?? "", share: p.share ?? "", person: p.person && { id: p.person.id, label: fullName(p.person) } }))
      : [...first.values()].map((p) => ({ key: key(), name: p.name, role: USUAL[type][0]!, relation: "", share: "", person: { id: p.id, label: p.name } }));
    const assets: AssetLine[] = (deed?.assets ?? []).map((a) => ({ key: key(), id: a.id, kind: a.kind, description: a.description ?? "", location: a.location ?? "", amount: a.amount ?? "", party: a.party ?? "" }));
    return { type, notary: deed?.notary ?? "", notaryPlace: deed?.notaryPlace ?? "", registered: deed?.registered ?? "", notes: deed?.notes ?? "", people, assets };
  });
  const [dirty, setDirty] = useState(false);
  const [linking, setLinking] = useState<number | null>(null);
  const { busy, error, run } = useSave(onSaved);
  const set = (more: Partial<typeof d>) => {
    setDirty(true);
    setD({ ...d, ...more });
  };
  const person = (k: number, more: Partial<PersonLine>) => set({ people: d.people.map((p) => (p.key === k ? { ...p, ...more } : p)) });
  const asset = (k: number, more: Partial<AssetLine>) => set({ assets: d.assets.map((a) => (a.key === k ? { ...a, ...more } : a)) });
  const changeType = (type: DeedType) =>
    // Le rôle proposé d'office suit le genre d'acte ; un rôle choisi reste.
    set({ type, people: d.people.map((p) => (!p.id && p.role === USUAL[d.type][0] ? { ...p, role: USUAL[type][0]! } : p)) });
  const addPerson = () => {
    const usual = USUAL[d.type];
    // Après le premier rôle (défunt, testateur, vendeur), le suivant : les héritiers viennent en nombre.
    const role = d.people.some((p) => p.role === usual[0]) && !["marriage_contract", "other", "division"].includes(d.type) ? usual[1]! : usual[0]!;
    set({ people: [...d.people, { key: key(), name: "", role, relation: "", share: "", person: null }] });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() =>
      api("POST", `/api/deeds/${sourceId}`, {
        ...d,
        replace: deed !== null,
        people: d.people.map(({ id, name, role, relation, share, person: p }) => ({ id, name, role, relation, share, personId: p?.id })),
        assets: d.assets.map(({ key: _key, ...a }) => a),
      }),
    );
  };
  const roles = [...USUAL[d.type], ...DEED_ROLES.filter((r) => !USUAL[d.type].includes(r))];
  return (
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={dirty} className="deed-form">
      <div className="form-grid">
        <Field label={t("deed.typeLabel")}>
          <select value={d.type} onChange={(e) => changeType(e.target.value as DeedType)}>
            {DEED_TYPES.map((v) => (
              <option key={v} value={v}>
                {deedType(v)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("deed.notary")}>
          <input value={d.notary} maxLength={300} onChange={(e) => set({ notary: e.target.value })} placeholder={t("deed.notaryHint")} />
        </Field>
        <Field label={t("deed.notaryPlace")}>
          <input value={d.notaryPlace} maxLength={300} onChange={(e) => set({ notaryPlace: e.target.value })} />
        </Field>
        <Field label={t("deed.registered")}>
          <input value={d.registered} maxLength={500} onChange={(e) => set({ registered: e.target.value })} placeholder={t("deed.registeredHint")} />
        </Field>
      </div>

      <fieldset className="deed-lines">
        <legend>{t("deed.people")}</legend>
        <p className="hint">{t("deed.peopleHint")}</p>
        {d.people.map((p) => (
          <div key={p.key} className="deed-line">
            <select value={p.role} onChange={(e) => person(p.key, { role: e.target.value as DeedRole })} aria-label={t("deed.roleLabel")}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {deedRole(r)}
                </option>
              ))}
            </select>
            <input className="big" value={p.name} maxLength={300} onChange={(e) => person(p.key, { name: e.target.value })} placeholder={t("deed.name")} aria-label={t("deed.name")} />
            <input value={p.relation} maxLength={300} onChange={(e) => person(p.key, { relation: e.target.value })} placeholder={t("deed.relation")} aria-label={t("deed.relation")} />
            <input value={p.share} maxLength={300} onChange={(e) => person(p.key, { share: e.target.value })} placeholder={t("deed.share")} aria-label={t("deed.share")} />
            <div className="deed-link">
              {p.person ? (
                <>
                  {t("deed.linkedTo", { name: p.person.label })}{" "}
                  <button type="button" className="link" onClick={() => person(p.key, { person: null })}>
                    {t("deed.unlink")}
                  </button>
                </>
              ) : linking === p.key ? (
                <PersonPicker
                  value={null}
                  initial={p.name}
                  onChange={(x) => {
                    if (x) person(p.key, { person: { id: x.id, label: fullName(x) }, name: p.name || naturalName(x) });
                    setLinking(null);
                  }}
                />
              ) : (
                <button type="button" className="link" onClick={() => setLinking(p.key)}>
                  {t("deed.link")}
                </button>
              )}
              <button type="button" className="icon-button" onClick={() => set({ people: d.people.filter((x) => x.key !== p.key) })} title={t("deed.removeLine")} aria-label={`${t("deed.removeLine")} : ${p.name}`}>
                <IconTrash size={15} />
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="add-button" onClick={addPerson}>
          <IconPlus size={16} /> {t("deed.addPerson")}
        </button>
      </fieldset>

      <fieldset className="deed-lines">
        <legend>{t("deed.assets")}</legend>
        <p className="hint">{t("deed.assetsHint")}</p>
        {d.assets.map((a) => (
          <div key={a.key} className="deed-line">
            <select value={a.kind} onChange={(e) => asset(a.key, { kind: e.target.value as AssetKind })} aria-label={t("deed.kind")}>
              {ASSET_KINDS.map((k) => (
                <option key={k} value={k}>
                  {assetKind(k)}
                </option>
              ))}
            </select>
            <input className="big" value={a.description} maxLength={4000} onChange={(e) => asset(a.key, { description: e.target.value })} placeholder={t("deed.description")} aria-label={t("deed.description")} />
            <input value={a.location} maxLength={300} onChange={(e) => asset(a.key, { location: e.target.value })} placeholder={t("deed.location")} aria-label={t("deed.location")} />
            <input value={a.amount} maxLength={200} onChange={(e) => asset(a.key, { amount: e.target.value })} placeholder={t("deed.amount")} aria-label={t("deed.amount")} />
            <input value={a.party} maxLength={300} onChange={(e) => asset(a.key, { party: e.target.value })} placeholder={t("deed.party")} aria-label={t("deed.party")} />
            <button type="button" className="icon-button" onClick={() => set({ assets: d.assets.filter((x) => x.key !== a.key) })} title={t("deed.removeLine")} aria-label={`${t("deed.removeLine")} : ${a.description}`}>
              <IconTrash size={15} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="add-button"
          onClick={() => set({ assets: [...d.assets, { key: key(), kind: d.type === "marriage_contract" ? "money" : "land", description: "", location: "", amount: "", party: "" }] })}
        >
          <IconPlus size={16} /> {t("deed.addAsset")}
        </button>
        <Totals totals={deedTotals(d.assets)} />
      </fieldset>

      <label>
        {t("deed.notes")}
        <textarea rows={3} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
      </label>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} keys="ctrlEnter" />
    </EditForm>
  );
}

/** Sur la fiche d'une personne : les actes notariés où elle est nommée. */
export interface PersonDeed {
  sourceId: string;
  title: string;
  type: string;
  date: string | null;
  notary: string | null;
  role: string;
  relation: string | null;
  share: string | null;
}
export function PersonDeeds({ list, onOpenSource }: { list: PersonDeed[]; onOpenSource?: (id: string) => void }) {
  return (
    <ul className="plain-list">
      {list.map((d, i) => (
        <li key={i}>
          {onOpenSource ? (
            <button type="button" className="link" onClick={() => onOpenSource(d.sourceId)} title={d.title}>
              {deedType(d.type)}
            </button>
          ) : (
            <strong>{deedType(d.type)}</strong>
          )}
          {d.date && ` · ${d.date}`} — {deedRole(d.role)}
          {[d.relation, d.share].filter(Boolean).map((x) => (
            <span key={x} className="deed-detail">
              {x}
            </span>
          ))}
          {d.notary && <span className="hint"> · {t("deed.by", { name: d.notary })}</span>}
        </li>
      ))}
    </ul>
  );
}
