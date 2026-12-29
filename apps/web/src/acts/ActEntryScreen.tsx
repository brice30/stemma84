/**
 * Saisir un acte : son image d'un côté, une seule page à remplir de l'autre.
 *
 * On arrive avec un acte de l'arbre (`sourceId`), un autre acte de la même page
 * de registre (`other`), ou sans rien : on choisit alors un fichier. Trois temps :
 * remplir, vérifier la liste de ce qui sera créé ou modifié, enregistrer. Tout part
 * en une seule modification, qui s'annule d'un clic.
 *
 * Ce qui est tapé est gardé sur l'appareil jusqu'à l'enregistrement.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { IconArrowBackUp, IconArrowRight, IconCheck, IconListCheck, IconPhotoPlus, IconPlus, IconX } from "@tabler/icons-react";
import { api, ApiError } from "../api.ts";
import { ageText, dateForInput, errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { DateField, Field, forgetPlaces, placeBody, PlaceField, usePlaces } from "../people/editing.tsx";
import { ACCEPTED_TYPES, fileUrl, MAX_BYTES, readAsDataUrl } from "../sources/SourceImages.tsx";
import { useFileDrop } from "../sources/fileDrop.ts";
import { REPOSITORY_KINDS, useRepositories } from "../sources/forms.tsx";
import { CheckPage, type Preview } from "./CheckPage.tsx";
import { ACT_TYPES, emptyForm, emptyPerson, isFilled, isStarted, keepDraft, nextKey, OTHERS, PRINCIPALS, readDraft, toEntry, withType, type ActForm, type ActType, type PersonForm, type SourceRef } from "./form.ts";
import { ImagePane, type PaneImage } from "./ImagePane.tsx";
import { PersonCard, type Candidate } from "./PersonCard.tsx";

interface Start {
  source: { id: string; title: string; repositoryId: string | null; repository: string | null; callNumber: string | null; view: string | null; recordNumber: string | null; documentDate: string | null; transcription: string | null; citations: number };
  images: { id: string; fileName: string; mimeType: string; view: string | null }[];
  known: {
    type: ActType | null;
    event: { date: string | null; time: string | null; place: string | null; placeDetail: string | null; age: string | null; husbandAge: string | null; wifeAge: string | null } | null;
    people: { key: string; personId: string; surname: string; given: string; sex: string }[];
  };
}

/** La page telle que l'arbre peut déjà la remplir. */
function knownForm({ source, known }: Start): ActForm {
  const form = emptyForm(known.type ?? "BIRT");
  const ages: Record<string, string | null | undefined> = { deceased: known.event?.age, husband: known.event?.husbandAge, wife: known.event?.wifeAge };
  return {
    ...form,
    date: dateForInput(known.event?.date ?? source.documentDate),
    time: known.event?.time ?? "",
    place: known.event?.place ?? "",
    placeDetail: known.event?.placeDetail ?? "",
    people: form.people.map((p) => {
      const k = known.people.find((x) => x.key === p.key);
      if (!k) return p;
      return { ...p, personId: k.personId, personName: `${k.surname.toUpperCase()} ${k.given}`.trim(), given: k.given, surname: k.surname, sex: p.sex === "U" ? k.sex : p.sex, age: ages[p.key] ? ageText(ages[p.key]) : "" };
    }),
  };
}
/** Un autre acte de la même page : même registre, même vue. */
const sameRegister = ({ source }: Start): ActForm => ({
  ...emptyForm(),
  source: { repositoryId: source.repositoryId ?? "", newRepository: null, callNumber: source.callNumber ?? "", view: source.view ?? "", recordNumber: "", url: "" },
});

type Step = "form" | "check" | "saved";

export function ActEntryScreen({
  sourceId,
  other = false,
  onOpenAct,
  onOpenPerson,
  onOpenSource,
  onOpenHistory,
  onClose,
  onChanged,
}: {
  sourceId?: string;
  /** Un autre acte de la page de cette source, et non le sien. */
  other?: boolean;
  onOpenAct: (sourceId?: string, other?: boolean) => void;
  onOpenPerson: (id: string) => void;
  onOpenSource: (id: string) => void;
  onOpenHistory: () => void;
  onClose: () => void;
  /** L'arbre a changé (saisie enregistrée ou annulée). */
  onChanged: () => void;
}) {
  const draftId = sourceId && other ? `${sourceId}.other` : sourceId;
  const [start, setStart] = useState<Start | null>(null);
  const [form, setForm] = useState<ActForm>(emptyForm);
  const [ready, setReady] = useState(false);
  const [resumed, setResumed] = useState<string | null>(null);
  const [kept, setKept] = useState(true);
  const [file, setFile] = useState<{ file: File; url: string; mimeType: string } | null>(null);
  const [duplicates, setDuplicates] = useState<{ id: string; title: string }[]>([]);
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>("form");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [changed, setChanged] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [births, setBirths] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<{ personId: string; sourceId: string; revisionId: string | null } | null>(null);
  const [undone, setUndone] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<string, Candidate[]>>({});
  const places = usePlaces();
  const top = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // -------------------------------------------------- Ouverture et brouillon
  useEffect(() => {
    let current = true;
    const open = (s: Start | null) => {
      if (!current) return;
      const draft = readDraft(draftId);
      const fresh = s ? (other ? sameRegister(s) : knownForm(s)) : emptyForm();
      setStart(s);
      setForm(draft?.form ?? fresh);
      setResumed(draft?.savedAt ?? null);
      setReady(true);
    };
    if (!sourceId) open(null);
    else api<Start>("GET", `/api/act-entry/start?sourceId=${encodeURIComponent(sourceId)}`).then(open, (e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [sourceId, other]); // eslint-disable-line react-hooks/exhaustive-deps

  // La page s'ouvre calée en haut de l'écran : l'image y tient en entier.
  useEffect(() => {
    if (ready) top.current?.scrollIntoView({ block: "start" });
  }, [ready]);

  /** La page a été touchée : tant que non, il n'y a pas de brouillon à garder. */
  const touched = useRef(false);
  const update = useCallback((next: (f: ActForm) => ActForm) => {
    touched.current = true;
    setForm(next);
  }, []);
  useEffect(() => {
    if (!ready || !touched.current || step === "saved") return;
    const timer = setTimeout(() => setKept(keepDraft(draftId, isStarted(form) ? { form, other, savedAt: new Date().toISOString() } : null)), 400);
    return () => clearTimeout(timer);
  }, [form, ready, step, draftId, other]);
  const restart = () => {
    if (!confirm(t("actEntry.confirmRestart"))) return;
    keepDraft(draftId, null);
    touched.current = false;
    setForm(start ? (other ? sameRegister(start) : knownForm(start)) : emptyForm());
    setResumed(null);
    setChoices({});
    setBirths({});
  };

  // ------------------------------------------------------------------ L'image
  useEffect(() => () => void (file && URL.revokeObjectURL(file.url)), [file]);
  const choose = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (f.size > MAX_BYTES) return setError(t("error.too_large"));
    setError("");
    try {
      const found = await api<{ mimeType: string; known: { id: string; title: string }[] }>("POST", "/api/act-entry/file", { data: await readAsDataUrl(f) });
      setDuplicates(found.known);
      setFile({ file: f, url: URL.createObjectURL(f.type ? f : new Blob([f], { type: found.mimeType })), mimeType: found.mimeType });
    } catch (e) {
      setError(errorText(e));
    }
  };
  const drop = useFileDrop(!sourceId && step === "form", (files) => void choose(files));
  const images = useMemo<PaneImage[]>(
    () =>
      start
        ? start.images.map((m) => ({ id: m.id, url: fileUrl(m.id), fileName: m.fileName, mimeType: m.mimeType }))
        : file
          ? [{ id: file.url, url: file.url, fileName: file.file.name, mimeType: file.mimeType }]
          : [],
    [start, file],
  );

  // ------------------------------------------------------------ Les personnes
  const setPerson = (key: string, patch: Partial<PersonForm>) => update((f) => ({ ...f, people: f.people.map((p) => (p.key === key ? { ...p, ...patch } : p)) }));
  const add = (role: string) => update((f) => ({ ...f, people: [...f.people, emptyPerson(role, nextKey(f))] }));
  const remove = (key: string) => update((f) => ({ ...f, people: f.people.filter((p) => p.key !== key) }));

  // Fiches ressemblantes, relues un peu après la dernière frappe.
  const asked = JSON.stringify({
    type: form.type,
    date: form.date,
    people: form.people.filter((p) => !p.sameAs && (p.personId || p.given.trim() || p.surname.trim())).map(({ key, role, personId, surname, given, sex, age, birthDate }) => ({ key, role, personId, surname, given, sex, age, birthDate })),
  });
  useEffect(() => {
    if (!ready || step !== "form") return;
    let current = true;
    const timer = setTimeout(() => {
      api<{ suggestions: Record<string, Candidate[]> }>("POST", "/api/act-entry/suggest", JSON.parse(asked)).then(
        (r) => current && setSuggestions(r.suggestions),
        () => undefined,
      );
    }, 450);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, ready, step]);

  const isPrincipal = (p: PersonForm) => PRINCIPALS[form.type].includes(p.key);
  const label = (key: string) => t(`actEntry.role.${key}` as TextKey);
  const named = form.people.filter((p) => isPrincipal(p) && (p.personId || p.given.trim() || p.surname.trim())).map((p) => ({ key: p.key, label: [label(p.key).toLowerCase(), [p.given, p.surname].filter(Boolean).join(" ")].filter(Boolean).join(", ") }));

  // -------------------------------------------- Vérifier, enregistrer, annuler
  const entry = (f = form, c = choices, b = births) => toEntry(f, { sourceId: sourceId && !other ? sourceId : null, mediaId: other ? (images[index]?.id ?? null) : null, choices: c, births: b }, (typed) => placeBody(places, typed));
  const show = (next: Step) => {
    setStep(next);
    requestAnimationFrame(() => {
      top.current?.scrollIntoView({ block: "start" });
      document.getElementById(next === "check" ? "act-check-title" : "act-title")?.focus({ preventScroll: true });
    });
  };
  const check = async (f = form, c = choices, b = births) => {
    setBusy(true);
    setError("");
    setChanged(false);
    try {
      setPreview(await api<Preview>("POST", "/api/act-entry/preview", entry(f, c, b)));
      if (step !== "check") show("check");
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void check();
  };
  const save = async () => {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const upload = file && !sourceId ? { file: { data: await readAsDataUrl(file.file), fileName: file.file.name } } : {};
      const result = await api<{ personId: string; sourceId: string; revisionId: string | null }>("POST", "/api/act-entry", { ...entry(), ...upload, fingerprint: preview.fingerprint });
      keepDraft(draftId, null);
      forgetPlaces();
      setSaved(result);
      setUndone(false);
      onChanged();
      show("saved");
    } catch (e) {
      if (e instanceof ApiError && e.code === "act_changed" && e.details.preview) {
        setPreview(e.details.preview as Preview);
        setChanged(true);
        show("check");
      } else setError(errorText(e));
    }
    setBusy(false);
  };
  const undo = async () => {
    if (!saved?.revisionId) return;
    setBusy(true);
    setError("");
    try {
      await api("POST", `/api/revisions/${saved.revisionId}/undo`, {});
      forgetPlaces();
      setSaved(null);
      setPreview(null);
      setUndone(true);
      // La page garde ce qui a été tapé, pour corriger et recommencer.
      touched.current = true;
      onChanged();
      show("form");
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };
  const setSource = (patch: Partial<SourceRef>) => update((f) => ({ ...f, source: { ...f.source, ...patch } }));

  if (!ready) return <div ref={top}>{error ? <p className="error">{error}</p> : <p className="hint">{t("common.loading")}</p>}</div>;

  const person = (p: PersonForm) => (
    <PersonCard
      key={`${form.type}-${p.key}`}
      person={p}
      type={form.type}
      title={isPrincipal(p) ? label(p.key) : t(`participant.${p.role}` as TextKey)}
      candidates={suggestions[p.key] ?? []}
      principals={isPrincipal(p) ? null : named}
      onChange={(patch) => setPerson(p.key, patch)}
      onRemove={isPrincipal(p) ? undefined : () => remove(p.key)}
    />
  );
  const existing = sourceId && !other;

  return (
    <div className="act-screen" ref={top}>
      <div className="act-head">
        <h1 id="act-title" tabIndex={-1}>
          {t("actEntry.title")} <HelpButton topic="actEntry" />
        </h1>
        {start && <span className="hint act-source">{t(other ? "actEntry.otherOf" : "actEntry.actOf", { title: start.source.title })}</span>}
        <button type="button" className="secondary act-close" onClick={onClose}>
          <IconX size={16} /> {t("common.close")}
        </button>
      </div>
      <div className="act-body">
        <ImagePane images={images} index={Math.min(index, Math.max(0, images.length - 1))} onIndex={setIndex}>
          {sourceId ? (
            <p>{t("actEntry.noImage")}</p>
          ) : (
            <div className={`act-drop${drop.over ? " over" : ""}`} {...drop.props}>
              <IconPhotoPlus size={36} aria-hidden="true" />
              <p>{t("actEntry.drop")}</p>
              <button type="button" className="primary" onClick={() => input.current?.click()}>
                {t("actEntry.chooseFile")}
              </button>
              <p className="hint">{t("actEntry.dropHint")}</p>
            </div>
          )}
        </ImagePane>
        <input ref={input} type="file" accept={ACCEPTED_TYPES} hidden onChange={(e) => (void choose([...(e.target.files ?? [])]), (e.target.value = ""))} />

        <div className="act-page">
          {step === "saved" && saved && (
            <div className="act-saved card" role="status">
              <h2>
                <IconCheck size={20} aria-hidden="true" /> {t("actEntry.saved")}
              </h2>
              <p>{t("actEntry.savedHint")}</p>
              <div className="act-actions plain">
                <button type="button" className="primary" onClick={() => onOpenPerson(saved.personId)}>
                  {t("actEntry.openRecord")}
                </button>
                <button type="button" className="secondary" onClick={() => onOpenAct(saved.sourceId, true)}>
                  {t("actEntry.nextOnPage")} <IconArrowRight size={16} />
                </button>
                <button type="button" className="secondary" onClick={() => onOpenAct()}>
                  <IconPhotoPlus size={16} /> {t("actEntry.nextFile")}
                </button>
                <button type="button" className="secondary" onClick={() => onOpenSource(saved.sourceId)}>
                  {t("actEntry.openSource")}
                </button>
                {saved.revisionId && (
                  <button type="button" className="secondary danger" onClick={() => void undo()} disabled={busy}>
                    <IconArrowBackUp size={16} /> {t("actEntry.undo")}
                  </button>
                )}
              </div>
              {error && (
                <p className="error" role="alert">
                  {error}{" "}
                  <button type="button" className="link" onClick={onOpenHistory}>
                    {t("actEntry.openHistory")}
                  </button>
                </p>
              )}
            </div>
          )}

          {step === "check" && preview && (
            <CheckPage
              preview={preview}
              busy={busy}
              error={error}
              changed={changed}
              imageName={existing ? null : (images[index]?.fileName ?? null)}
              onChoose={(id, value) => {
                const next = { ...choices, [id]: value };
                setChoices(next);
                void check(form, next);
              }}
              onBirth={(key, accepted) => {
                const next = { ...births, [key]: accepted };
                setBirths(next);
                void check(form, choices, next);
              }}
              onPick={(key, c) => {
                const next = { ...form, people: form.people.map((p) => (p.key === key ? { ...p, personId: c.id, personName: `${c.surname.toUpperCase()} ${c.given}`.trim() } : p)) };
                update(() => next);
                void check(next);
              }}
              onBack={() => {
                setError("");
                show("form");
              }}
              onSave={() => void save()}
            />
          )}

          {step === "form" && (
            <form
              onSubmit={submit}
              onKeyDown={(e) => {
                // Entrée ne vérifie pas une page à moitié remplie ; Ctrl+Entrée, si.
                if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
                e.preventDefault();
                if (e.ctrlKey || e.metaKey) void check();
              }}
            >
              {undone && <p className="notice">{t("actEntry.undone")}</p>}
              {resumed && (
                <p className="notice">
                  {t(sourceId ? "actEntry.resumed" : "actEntry.resumedFile", { date: formatDateTime(resumed) })}{" "}
                  <button type="button" className="link" onClick={restart}>
                    {t("actEntry.restart")}
                  </button>
                </p>
              )}
              {duplicates.length > 0 && !sourceId && (
                <div className="notice warn">
                  {t("actEntry.fileKnown")}
                  <ul>
                    {duplicates.map((d) => (
                      <li key={d.id}>
                        <button type="button" className="link" onClick={() => onOpenAct(d.id)}>
                          {d.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {existing && start && start.source.citations > 0 && (
                <p className="notice">
                  {t("actEntry.alreadyCited")}{" "}
                  <button type="button" className="link" onClick={() => onOpenAct(sourceId, true)}>
                    {t("actEntry.enterOther")}
                  </button>
                </p>
              )}

              <div className="segmented act-types" role="group" aria-label={t("actEntry.type")}>
                {ACT_TYPES.map((type) => (
                  <button key={type} type="button" aria-pressed={form.type === type} onClick={() => update((f) => withType(f, type))}>
                    {t(`actEntry.type.${type}` as TextKey)}
                  </button>
                ))}
              </div>
              <div className="act-fields">
                <DateField label={t(`actEntry.date.${form.type}` as TextKey)} value={form.date} onChange={(date) => update((f) => ({ ...f, date }))} compact />
                <Field label={t("edit.time")}>
                  <input value={form.time} placeholder={t("edit.timeHint")} onChange={(e) => update((f) => ({ ...f, time: e.target.value }))} />
                </Field>
                <PlaceField label={t("edit.place")} value={form.place} onChange={(place) => update((f) => ({ ...f, place }))} />
                <Field label={t("edit.placeDetail")} hint={t("edit.placeDetailHint")} wide>
                  <input value={form.placeDetail} onChange={(e) => update((f) => ({ ...f, placeDetail: e.target.value }))} />
                </Field>
              </div>
              {start?.source.transcription && (
                <details className="act-transcription">
                  <summary>{t("source.transcription")}</summary>
                  <p className="pre">{start.source.transcription}</p>
                </details>
              )}

              {form.people.filter(isPrincipal).map(person)}
              {form.people.filter((p) => !isPrincipal(p)).map(person)}
              <div className="act-add">
                {OTHERS[form.type].map((role) => (
                  <button key={role} type="button" className="add-button small" onClick={() => add(role)}>
                    <IconPlus size={14} /> {t(`participant.${role}` as TextKey)}
                  </button>
                ))}
              </div>

              {!existing && <SourceSection value={form.source} onChange={setSource} />}
              <Field label={t("actEntry.notes")} wide className="act-notes">
                <textarea rows={2} value={form.notes} onChange={(e) => update((f) => ({ ...f, notes: e.target.value }))} />
              </Field>

              <div className="act-actions">
                <button type="submit" className="primary" disabled={busy || !form.people.some(isFilled)} aria-keyshortcuts="Control+Enter">
                  <IconListCheck size={16} /> {busy ? t("actEntry.checking") : t("actEntry.check")}
                </button>
                {isStarted(form) && <span className="hint">{t(kept ? "actEntry.draftKept" : "actEntry.draftLost")}</span>}
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/** Où se trouve l'acte : le dépôt n'est créé qu'à l'enregistrement, comme le reste. */
function SourceSection({ value, onChange }: { value: SourceRef; onChange: (patch: Partial<SourceRef>) => void }) {
  const repositories = useRepositories();
  const fresh = value.newRepository;
  return (
    <section className="act-person">
      <header>
        <h3>{t("actEntry.source")}</h3>
      </header>
      <div className="act-fields">
        <Field label={t("source.repository")} wide>
          <select
            value={fresh ? "__new" : value.repositoryId}
            onChange={(e) => onChange(e.target.value === "__new" ? { repositoryId: "", newRepository: { name: "", kind: "AD", departmentCode: "" } } : { repositoryId: e.target.value, newRepository: null })}
          >
            <option value="">{t("source.noRepository")}</option>
            {repositories.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
            <option value="__new">{t("source.newRepository")}</option>
          </select>
        </Field>
        {fresh && (
          <>
            <Field label={t("source.repositoryName")}>
              <input value={fresh.name} onChange={(e) => onChange({ newRepository: { ...fresh, name: e.target.value } })} />
            </Field>
            <Field label={t("source.repositoryKind")}>
              <select value={fresh.kind} onChange={(e) => onChange({ newRepository: { ...fresh, kind: e.target.value } })}>
                {REPOSITORY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`repo.${k}`)}
                  </option>
                ))}
              </select>
            </Field>
            {(fresh.kind === "AD" || fresh.kind === "AM") && (
              <Field label={t("source.repositoryDepartment")}>
                <input value={fresh.departmentCode} maxLength={3} onChange={(e) => onChange({ newRepository: { ...fresh, departmentCode: e.target.value } })} />
              </Field>
            )}
          </>
        )}
        <Field label={t("source.callNumber")}>
          <input value={value.callNumber} onChange={(e) => onChange({ callNumber: e.target.value })} />
        </Field>
        <Field label={t("source.view")}>
          <input value={value.view} onChange={(e) => onChange({ view: e.target.value })} />
        </Field>
        <Field label={t("source.recordNumber")}>
          <input value={value.recordNumber} onChange={(e) => onChange({ recordNumber: e.target.value })} />
        </Field>
        <Field label={t("source.url")} wide>
          <input type="url" value={value.url} placeholder="https://" onChange={(e) => onChange({ url: e.target.value })} />
        </Field>
      </div>
    </section>
  );
}
