/**
 * Saisir un acte : son image d'un côté, une seule page à remplir de l'autre.
 *
 * On arrive avec un acte de l'arbre (`sourceId`), un autre acte de la même page
 * de registre (`other`), ou sans rien : on choisit alors un fichier. Trois temps :
 * remplir, vérifier la liste de ce qui sera créé ou modifié, enregistrer. Tout part
 * en une seule modification, qui s'annule d'un clic.
 *
 * Un recensement se saisit par foyer, dans la même page : une ligne par membre
 * (HouseholdTable), le foyer du recensement précédent, et des liens de parenté à
 * cocher. Une proposition de l'IA (`proposalId`) arrive ici préremplie : elle n'est
 * acceptée que par l'enregistrement.
 *
 * Ce qui est tapé est gardé sur l'appareil jusqu'à l'enregistrement.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { IconAlertTriangle, IconArrowBackUp, IconArrowRight, IconCheck, IconClipboard, IconDownload, IconExternalLink, IconFolderOpen, IconListCheck, IconPhotoPlus, IconPlus, IconRobot, IconX } from "@tabler/icons-react";
import { api, ApiError } from "../api.ts";
import { ageText, dateForInput, errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { DateField, Field, forgetPlaces, placeBody, PlaceField, usePlaces } from "../people/editing.tsx";
import { ACCEPTED_TYPES, fileUrl, MAX_BYTES, readAsDataUrl } from "../sources/SourceImages.tsx";
import { useFileDrop } from "../sources/fileDrop.ts";
import { UNSURE_REASONS } from "@stemma84/core";
import { REPOSITORY_KINDS, useRepositories } from "../sources/forms.tsx";
import { CheckPage, type Preview } from "./CheckPage.tsx";
import { ACT_TYPES, emptyForm, emptyPerson, isFilled, isStarted, keepDraft, nextKey, OTHERS, PRINCIPALS, readDraft, toEntry, toHousehold, toHouseholdQuestion, withType, type ActForm, type ActType, type PersonForm, type SourceRef } from "./form.ts";
import { ImagePane, type PaneImage } from "./ImagePane.tsx";
import { emptyMember, isMemberFilled, nextMemberKey, proposedMembers, type MemberForm } from "./household.ts";
import { HouseholdTable } from "./HouseholdTable.tsx";
import { PreviousHousehold, type PreviousOption } from "./PreviousHousehold.tsx";
import { PersonCard, type Candidate } from "./PersonCard.tsx";
import { ImportPicker } from "../media/ImportPicker.tsx";
import { readImportFile, useImportFiles, useImportSuggestions } from "../media/importFiles.ts";
import { isDirectImage } from "./directImage.ts";
import { webLink } from "../research/ProposalAct.tsx";

interface Start {
  source: { id: string; title: string; repositoryId: string | null; repository: string | null; callNumber: string | null; view: string | null; recordNumber: string | null; documentDate: string | null; transcription: string | null; url: string | null; citations: number };
  images: { id: string; fileName: string; mimeType: string; view: string | null }[];
  known: {
    type: ActType | "CENS" | null;
    /** Un foyer a déjà été saisi d'après cette source. */
    household?: boolean;
    event: { date: string | null; time: string | null; place: string | null; placeDetail: string | null; age: string | null; husbandAge: string | null; wifeAge: string | null } | null;
    people: { key: string; personId: string; surname: string; given: string; sex: string }[];
  };
}

/** La page telle que l'arbre peut déjà la remplir. */
function knownForm({ source, known }: Start): ActForm {
  const form = { ...emptyForm(known.type === "CENS" ? "BIRT" : (known.type ?? "BIRT")), census: known.type === "CENS" };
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
const sameRegister = ({ source, known }: Start): ActForm => ({
  ...emptyForm(),
  // Un autre foyer de la même liste : même année, même commune.
  ...(known.type === "CENS" ? { census: true, date: dateForInput(known.event?.date ?? source.documentDate), place: known.event?.place ?? "" } : {}),
  source: { repositoryId: source.repositoryId ?? "", newRepository: null, callNumber: source.callNumber ?? "", view: source.view ?? "", recordNumber: "", url: "" },
});

interface Proposal {
  id: string;
  body: Record<string, unknown>;
  placeLabel: string | null;
  summary: string;
  reason: string;
  doubt: string | null;
  /** L'image de la liste, quand un autre foyer de la même page l'a déjà apportée dans l'arbre. */
  pages: { id: string; fileName: string; mimeType: string; title: string }[];
}
/** Le foyer lu par l'IA, dans les champs de la page. */
function proposedForm(base: ActForm, { body, placeLabel }: Proposal): ActForm {
  const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
  const source = (body.newSource ?? {}) as Record<string, unknown>;
  const repository = source.newRepository as Record<string, unknown> | undefined;
  return {
    ...base,
    census: true,
    date: text(body.date),
    place: placeLabel ?? "",
    placeDetail: text(body.placeDetail),
    notes: text(body.notes),
    source: body.newSource
      ? {
          repositoryId: text(source.repositoryId),
          newRepository: repository ? { name: text(repository.name), kind: text(repository.kind) || "AD", departmentCode: text(repository.departmentCode) } : null,
          callNumber: text(source.callNumber),
          view: text(source.view),
          recordNumber: text(source.recordNumber),
          url: text(source.url),
        }
      : base.source,
    household: proposedMembers(body.members),
  };
}

type Step = "form" | "check" | "saved";

export function ActEntryScreen({
  sourceId,
  other = false,
  proposalId,
  census = false,
  onDecided,
  onOpenProposals,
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
  /** Foyer de recensement proposé par l'IA, à relire. */
  proposalId?: string;
  /** Sans acte : la page vide est celle d'un recensement. */
  census?: boolean;
  onDecided: () => void;
  onOpenProposals: () => void;
  onOpenAct: (sourceId?: string, other?: boolean) => void;
  onOpenPerson: (id: string) => void;
  onOpenSource: (id: string) => void;
  onOpenHistory: () => void;
  onClose: () => void;
  /** L'arbre a changé (saisie enregistrée ou annulée). */
  onChanged: () => void;
}) {
  const draftId = proposalId ? `proposal.${proposalId}` : sourceId && other ? `${sourceId}.other` : sourceId;
  const [start, setStart] = useState<Start | null>(null);
  const [form, setForm] = useState<ActForm>(emptyForm);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  /** La proposition a été acceptée par un enregistrement : la page corrigée ensuite n'en dépend plus. */
  const [proposalDone, setProposalDone] = useState(false);
  const [links, setLinks] = useState<Record<string, boolean>>({});
  const [previous, setPrevious] = useState<PreviousOption[]>([]);
  const [ready, setReady] = useState(false);
  const [resumed, setResumed] = useState<string | null>(null);
  const [kept, setKept] = useState(true);
  const [file, setFile] = useState<{ file: File; url: string; mimeType: string; importPath?: string } | null>(null);
  const [importing, setImporting] = useState(false);
  /** La page trouvée dans l'arbre n'est pas la bonne : on dépose la sienne. */
  const [noPage, setNoPage] = useState(false);
  const [duplicates, setDuplicates] = useState<{ id: string; title: string }[]>([]);
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>("form");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [changed, setChanged] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [births, setBirths] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<{ personId: string | null; sourceId: string; revisionId: string | null; importFileKept?: boolean } | null>(null);
  const [undone, setUndone] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<string, Candidate[]>>({});
  const places = usePlaces();
  const top = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  /** La page avant toute frappe : vide, déjà connue de l'arbre, ou proposée par l'IA. */
  const blank = (s: Start | null, p: Proposal | null): ActForm => {
    const base = s ? (other ? sameRegister(s) : knownForm(s)) : { ...emptyForm(), census };
    return p ? proposedForm(base, p) : base;
  };

  // -------------------------------------------------- Ouverture et brouillon
  useEffect(() => {
    let current = true;
    const open = ([s, p]: [Start | null, Proposal | null]) => {
      if (!current) return;
      const draft = readDraft(draftId);
      const fresh = blank(s, p);
      setStart(s);
      setProposal(p);
      setForm(draft?.form ?? fresh);
      setResumed(draft?.savedAt ?? null);
      setReady(true);
    };
    if (!sourceId && !proposalId) open([null, null]);
    else
      Promise.all([
        sourceId ? api<Start>("GET", `/api/act-entry/start?sourceId=${encodeURIComponent(sourceId)}`) : null,
        proposalId ? api<Proposal>("GET", `/api/census/proposal/${encodeURIComponent(proposalId)}`) : null,
      ]).then(open, (e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [sourceId, other, proposalId]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const timer = setTimeout(() => setKept(keepDraft(draftId, isStarted(form, blank(start, proposal)) ? { form, other, savedAt: new Date().toISOString() } : null)), 400);
    return () => clearTimeout(timer);
  }, [form, ready, step, draftId, other]);
  const restart = () => {
    if (!confirm(t("actEntry.confirmRestart"))) return;
    keepDraft(draftId, null);
    touched.current = false;
    setForm(blank(start, proposal));
    setResumed(null);
    setChoices({});
    setBirths({});
    setLinks({});
  };

  // ------------------------------------------------------------------ L'image
  useEffect(() => () => void (file && URL.revokeObjectURL(file.url)), [file?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  /** `importPath` : le fichier vient du dossier d'import, le serveur l'y prendra lui-même. */
  const choose = async (files: File[], importPath?: string) => {
    const f = files[0];
    if (!f) return;
    if (f.size > MAX_BYTES) return setError(t("error.too_large"));
    setError("");
    try {
      const found = await api<{ mimeType: string; known: { id: string; title: string }[] }>("POST", "/api/act-entry/file", importPath ? { importPath } : { data: await readAsDataUrl(f) });
      setDuplicates(found.known);
      setFile({ file: f, url: URL.createObjectURL(f.type ? f : new Blob([f], { type: found.mimeType })), mimeType: found.mimeType, importPath });
      setImporting(false);
    } catch (e) {
      setError(errorText(e));
    }
  };
  /** « C'est ce fichier » : l'image du dossier d'import s'affiche ; elle n'est rangée qu'à l'enregistrement. */
  const chooseImport = async (path: string) => {
    setError("");
    setFetching(true);
    try {
      await choose([await readImportFile(path)], path);
    } catch (e) {
      setError(errorText(e));
    }
    setFetching(false);
  };
  const [fetching, setFetching] = useState(false);
  /** Télécharge l'image à son adresse directe, par le serveur : le navigateur n'a pas le droit de lire un autre site. */
  const download = async (url: string) => {
    setError("");
    setFetching(true);
    try {
      const got = await api<{ fileName: string; mimeType: string; data: string }>("POST", "/api/act-entry/fetch", { url });
      await choose([new File([Uint8Array.from(atob(got.data), (c) => c.charCodeAt(0))], got.fileName, { type: got.mimeType })]);
    } catch (e) {
      setError(errorText(e));
    }
    setFetching(false);
  };
  /** Bouton « Coller » : l'image du presse-papiers, ou l'adresse d'une image. */
  const pasteNow = async () => {
    setError("");
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((x) => x.startsWith("image/"));
        if (type) return void (await choose([new File([await item.getType(type)], `image.${type.split("/")[1]}`, { type })]));
        if (item.types.includes("text/plain")) {
          const url = webLink(await (await item.getType("text/plain")).text());
          if (url) return void (await download(url));
        }
      }
      setError(t("actEntry.pasteNothing"));
    } catch {
      setError(t("actEntry.pasteRefused"));
    }
  };
  /** Pas d'image dans l'arbre pour cet acte : on peut en donner une, jusqu'à l'enregistrement. */
  const addable = ready && !start?.images.length && step !== "saved";
  const pages = file || noPage || start?.images.length ? [] : (proposal?.pages ?? []);
  const importFiles = useImportFiles(addable && !file && !pages.length);
  const existing = sourceId && !other;
  const repositories = useRepositories();
  const repositoryId = existing ? start?.source.repositoryId : form.source.repositoryId;
  const importSuggestions = useImportSuggestions(importFiles, {
    url: existing ? start?.source.url : form.source.url,
    callNumber: existing ? start?.source.callNumber : form.source.callNumber,
    view: existing ? start?.source.view : form.source.view,
    date: form.date,
    department: (!existing && form.source.newRepository?.departmentCode) || repositories.find((r) => r.id === repositoryId)?.departmentCode,
    census: form.census,
    people: form.census
      ? form.household.map((m) => `${m.given} ${m.surname}`).join(" ")
      : form.people.filter((p) => PRINCIPALS[form.type].includes(p.key)).map((p) => `${p.given} ${p.surname}`).join(" "),
  });
  // Même registre seulement : le fichier est à regarder, aucun n'est mis en avant.
  const unsureImport = importSuggestions.some((s) => UNSURE_REASONS.includes(s.reason));
  const drop = useFileDrop(addable, (files) => void choose(files));
  // Une image copiée du site des archives, ou une capture d'écran, se colle n'importe où dans la page.
  useEffect(() => {
    if (!addable) return;
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      // Hors d'un champ, l'adresse d'une image se colle aussi.
      const address = files.length || typing ? null : webLink(e.clipboardData?.getData("text/plain") ?? null);
      if (address) {
        e.preventDefault();
        void download(address);
        return;
      }
      // Un tableur copie du texte et son image : dans un champ, c'est le texte qu'on veut.
      if (!files.length || (typing && e.clipboardData!.types.includes("text/plain"))) return;
      e.preventDefault();
      void choose(files);
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [addable]);
  const images = useMemo<PaneImage[]>(
    () =>
      start?.images.length
        ? start.images.map((m) => ({ id: m.id, url: fileUrl(m.id), fileName: m.fileName, mimeType: m.mimeType }))
        : file
          ? [{ id: file.url, url: file.url, fileName: file.file.name, mimeType: file.mimeType }]
          : pages.map((m) => ({ id: m.id, url: fileUrl(m.id), fileName: m.fileName, mimeType: m.mimeType })),
    [start, file, proposal, noPage],
  );

  // ------------------------------------------------------------ Les personnes
  const setPerson = (key: string, patch: Partial<PersonForm>) => update((f) => ({ ...f, people: f.people.map((p) => (p.key === key ? { ...p, ...patch } : p)) }));
  const add = (role: string) => update((f) => ({ ...f, people: [...f.people, emptyPerson(role, nextKey(f))] }));
  const remove = (key: string) => update((f) => ({ ...f, people: f.people.filter((p) => p.key !== key) }));

  const setMember = (key: string, patch: Partial<MemberForm>) => update((f) => ({ ...f, household: f.household.map((m) => (m.key === key ? { ...m, ...patch } : m)) }));
  const read = (typed: string) => placeBody(places, typed);
  const route = form.census ? "/api/census" : "/api/act-entry";

  // Fiches ressemblantes (et foyers précédents), relues un peu après la dernière frappe.
  const asked = JSON.stringify(form.census ? toHouseholdQuestion(form, read) : {
    type: form.type,
    date: form.date,
    people: form.people.filter((p) => !p.sameAs && (p.personId || p.given.trim() || p.surname.trim())).map(({ key, role, personId, surname, given, sex, age, birthDate }) => ({ key, role, personId, surname, given, sex, age, birthDate })),
  });
  useEffect(() => {
    if (!ready || step !== "form") return;
    let current = true;
    const timer = setTimeout(() => {
      api<{ suggestions: Record<string, Candidate[]>; previous?: PreviousOption[] }>("POST", `${route}/suggest`, JSON.parse(asked)).then(
        (r) => {
          if (!current) return;
          setSuggestions(r.suggestions);
          setPrevious(r.previous ?? []);
        },
        () => undefined,
      );
    }, 450);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, ready, step, route]);

  const isPrincipal = (p: PersonForm) => PRINCIPALS[form.type].includes(p.key);
  const label = (key: string) => t(`actEntry.role.${key}` as TextKey);
  const named = form.people.filter((p) => isPrincipal(p) && (p.personId || p.given.trim() || p.surname.trim())).map((p) => ({ key: p.key, label: [label(p.key).toLowerCase(), [p.given, p.surname].filter(Boolean).join(" ")].filter(Boolean).join(", ") }));

  // -------------------------------------------- Vérifier, enregistrer, annuler
  const entry = (f = form, c = choices, b = births, l = links) =>
    (f.census ? toHousehold : toEntry)(f, { sourceId: sourceId && !other ? sourceId : null, mediaId: (other && start?.images.length) || pages.length ? (images[index]?.id ?? null) : null, choices: c, births: b, links: l }, read);
  /** L'aperçu d'un foyer n'a pas de désaccords à trancher : l'arbre y garde toujours ce qu'il sait. */
  const asPreview = (p: Preview): Preview => ({ ...p, choices: p.choices ?? [], undecided: p.undecided ?? 0 });
  const show = (next: Step) => {
    setStep(next);
    requestAnimationFrame(() => {
      top.current?.scrollIntoView({ block: "start" });
      document.getElementById(next === "check" ? "act-check-title" : "act-title")?.focus({ preventScroll: true });
    });
  };
  const check = async (f = form, c = choices, b = births, l = links) => {
    setBusy(true);
    setError("");
    setChanged(false);
    try {
      setPreview(asPreview(await api<Preview>("POST", `${route}/preview`, entry(f, c, b, l))));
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
      const upload = file ? { file: file.importPath ? { importPath: file.importPath } : { data: await readAsDataUrl(file.file), fileName: file.file.name } } : {};
      const answered = proposal && !proposalDone ? { proposalId: proposal.id } : {};
      const result = await api<{ personId: string | null; sourceId: string; revisionId: string | null; importFileKept?: boolean }>("POST", route, { ...entry(), ...upload, ...answered, fingerprint: preview.fingerprint });
      if (proposal) {
        setProposalDone(true);
        onDecided();
      }
      keepDraft(draftId, null);
      forgetPlaces();
      setSaved(result);
      setUndone(false);
      onChanged();
      show("saved");
    } catch (e) {
      if (e instanceof ApiError && e.code === "act_changed" && e.details.preview) {
        setPreview(asPreview(e.details.preview as Preview));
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
      // Le fichier a quitté le dossier d'import : la page garde sa copie, pour recommencer.
      setFile((f) => f && { ...f, importPath: undefined });
      // La page garde ce qui a été tapé, pour corriger et recommencer.
      touched.current = true;
      onChanged();
      show("form");
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };
  /** Refuser le foyer proposé : rien ne change dans l'arbre. */
  const reject = async () => {
    if (!proposal) return;
    setBusy(true);
    setError("");
    try {
      await api("POST", `/api/proposals/${proposal.id}/reject`, {});
      keepDraft(draftId, null);
      onDecided();
      onOpenProposals();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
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
  const online = webLink(existing ? (start?.source.url ?? null) : form.source.url || (start?.source.url ?? null));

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
        <ImagePane images={images} index={Math.min(index, Math.max(0, images.length - 1))} onIndex={setIndex}
          caption={pages.length ? t("actEntry.pageFrom", { title: pages[Math.min(index, pages.length - 1)]!.title }) : undefined}
          onRemove={
            addable && (file || pages.length)
              ? () => {
                  setIndex(0);
                  setDuplicates([]);
                  setNoPage(true);
                  setFile(null);
                }
              : undefined
          }
        >
            <div className={`act-drop${drop.over ? " over" : ""}`} {...drop.props}>
              <IconPhotoPlus size={36} aria-hidden="true" />
              {sourceId && <p>{t("actEntry.noImage")}</p>}
              {importSuggestions.length > 0 && (
                <div className="act-import">
                  <p>{t(unsureImport ? "actEntry.importMaybe" : "actEntry.importFound")}</p>
                  <ul>
                    {importSuggestions.map((s, i) => (
                      <li key={s.path}>
                        <span>
                          <strong>{s.path}</strong> <span className="hint">{t(`importPicker.reason.${s.reason}`)}</span>
                        </span>
                        <button type="button" className={i === 0 && !unsureImport ? "primary" : "secondary"} disabled={fetching} onClick={() => void chooseImport(s.path)}>
                          <IconCheck size={16} /> {t(unsureImport ? "actEntry.importLook" : "actEntry.importThis")}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {online && (
                <>
                  {isDirectImage(online) && (
                    <button type="button" className={importSuggestions.length ? "secondary" : "primary"} disabled={fetching} onClick={() => void download(online)}>
                      <IconDownload size={16} /> {t("actEntry.download")}
                    </button>
                  )}
                  <a className={isDirectImage(online) || importSuggestions.length ? "" : "primary button"} href={online} target="_blank" rel="noopener noreferrer">
                    <IconExternalLink size={16} /> {t("actEntry.openOnline")}
                  </a>
                  <p>{t(isDirectImage(online) ? "actEntry.downloadHint" : "actEntry.openOnlineHint")}</p>
                </>
              )}
              <p>{t("actEntry.drop")}</p>
              <div className="act-drop-buttons">
                {Boolean(navigator.clipboard?.read) && (
                  <button type="button" className="secondary" disabled={fetching} onClick={() => void pasteNow()}>
                    <IconClipboard size={16} /> {t("actEntry.paste")}
                  </button>
                )}
                {importFiles.length > 0 && (
                  <button type="button" className="secondary" disabled={fetching} aria-expanded={importing} onClick={() => setImporting((v) => !v)}>
                    <IconFolderOpen size={16} /> {t("importPicker.open", { count: importFiles.length })}
                  </button>
                )}
                <button type="button" className={online || importSuggestions.length ? "secondary" : "primary"} disabled={fetching} onClick={() => input.current?.click()}>
                  {t("actEntry.chooseFile")}
                </button>
              </div>
              {importing && (
                <ImportPicker files={importFiles} suggestions={importSuggestions} busy={fetching} hint={t("actEntry.importHint")} onPick={(path) => void chooseImport(path)} onCancel={() => setImporting(false)} />
              )}
              <p className="hint">{t(sourceId || proposal ? "actEntry.dropHintShort" : "actEntry.dropHint")}</p>
              {fetching && <p role="status">{t("actEntry.loadingImage")}</p>}
              {error && step === "form" && <p className="error">{error}</p>}
            </div>
        </ImagePane>
        <input ref={input} type="file" accept={ACCEPTED_TYPES} hidden onChange={(e) => (void choose([...(e.target.files ?? [])]), (e.target.value = ""))} />

        <div className="act-page">
          {step === "saved" && saved && (
            <div className="act-saved card" role="status">
              <h2>
                <IconCheck size={20} aria-hidden="true" /> {t(form.census ? "census.saved" : "actEntry.saved")}
              </h2>
              <p>{t("actEntry.savedHint")}</p>
              {saved.importFileKept && <p className="hint">{t("importPicker.kept")}</p>}
              <div className="act-actions plain">
                {saved.personId && (
                  <button type="button" className="primary" onClick={() => onOpenPerson(saved.personId!)}>
                    {t("actEntry.openRecord")}
                  </button>
                )}
                <button type="button" className="secondary" onClick={() => onOpenAct(saved.sourceId, true)}>
                  {t(form.census ? "census.nextOnPage" : "actEntry.nextOnPage")} <IconArrowRight size={16} />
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
              imageName={existing && !file ? null : (images[index]?.fileName ?? null)}
              census={form.census}
              onLink={(id, accepted) => {
                const next = { ...links, [id]: accepted };
                setLinks(next);
                void check(form, choices, births, next);
              }}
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
                const picked = { personId: c.id, personName: `${c.surname.toUpperCase()} ${c.given}`.trim() };
                const next = form.census
                  ? { ...form, household: form.household.map((m) => (m.key === key ? { ...m, ...picked } : m)) }
                  : { ...form, people: form.people.map((p) => (p.key === key ? { ...p, ...picked } : p)) };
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
              {proposal && !proposalDone && (
                <div className="notice household-proposal">
                  <p>
                    <IconRobot size={16} aria-hidden="true" /> <strong>{proposal.summary}</strong>
                  </p>
                  <p className="pre">{proposal.reason}</p>
                  {proposal.doubt && (
                    <p className="household-doubt">
                      <IconAlertTriangle size={15} aria-hidden="true" /> {t("census.doubt", { text: proposal.doubt })}
                    </p>
                  )}
                  <p>
                    {t("census.proposalHint")}{" "}
                    {online && (
                      <>
                        <a href={online} target="_blank" rel="noopener noreferrer">
                          {t("actEntry.openOnline")}
                        </a>
                        {" · "}
                      </>
                    )}
                    <button type="button" className="link" disabled={busy} onClick={() => void reject()}>
                      {t("census.reject")}
                    </button>
                  </p>
                </div>
              )}
              {undone && <p className="notice">{t("actEntry.undone")}</p>}
              {resumed && (
                <p className="notice">
                  {t(sourceId || proposal?.pages.length ? "actEntry.resumed" : "actEntry.resumedFile", { date: formatDateTime(resumed) })}{" "}
                  <button type="button" className="link" onClick={restart}>
                    {t("actEntry.restart")}
                  </button>
                </p>
              )}
              {duplicates.length > 0 && !sourceId && !proposal && (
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
              {existing && start && (start.source.citations > 0 || start.known.household) && (
                <p className={`notice${start.known.household ? " warn" : ""}`}>
                  {t(start.known.household ? "census.alreadyEntered" : "actEntry.alreadyCited")}{" "}
                  <button type="button" className="link" onClick={() => onOpenAct(sourceId, true)}>
                    {t(start.known.type === "CENS" ? "census.enterOther" : "actEntry.enterOther")}
                  </button>
                </p>
              )}

              <div className="segmented act-types" role="group" aria-label={t("actEntry.type")}>
                {ACT_TYPES.map((type) => (
                  <button key={type} type="button" aria-pressed={!form.census && form.type === type} disabled={Boolean(proposal)} onClick={() => update((f) => ({ ...withType(f, type), census: false }))}>
                    {t(`actEntry.type.${type}` as TextKey)}
                  </button>
                ))}
                <button type="button" aria-pressed={form.census} onClick={() => update((f) => ({ ...f, census: true }))}>
                  {t("actEntry.type.CENS")}
                </button>
              </div>
              <div className="act-fields">
                <DateField label={t(form.census ? "census.date" : (`actEntry.date.${form.type}` as TextKey))} value={form.date} onChange={(date) => update((f) => ({ ...f, date }))} compact />
                {!form.census && (
                  <Field label={t("edit.time")}>
                    <input value={form.time} placeholder={t("edit.timeHint")} onChange={(e) => update((f) => ({ ...f, time: e.target.value }))} />
                  </Field>
                )}
                <PlaceField label={t(form.census ? "census.commune" : "edit.place")} value={form.place} onChange={(place) => update((f) => ({ ...f, place }))} />
                <Field label={t(form.census ? "census.address" : "edit.placeDetail")} hint={t(form.census ? "census.addressHint" : "edit.placeDetailHint")} wide>
                  <input value={form.placeDetail} onChange={(e) => update((f) => ({ ...f, placeDetail: e.target.value }))} />
                </Field>
              </div>
              {start?.source.transcription && (
                <details className="act-transcription">
                  <summary>{t("source.transcription")}</summary>
                  <p className="pre">{start.source.transcription}</p>
                </details>
              )}

              {form.census ? (
                <>
                  <HouseholdTable
                    members={form.household}
                    suggestions={suggestions}
                    onChange={setMember}
                    onAdd={() => update((f) => ({ ...f, household: [...f.household, emptyMember(nextMemberKey(f.household))] }))}
                    onRemove={(key) => update((f) => ({ ...f, household: f.household.filter((m) => m.key !== key) }))}
                  />
                  {form.household.some(isMemberFilled) && (
                    <PreviousHousehold options={previous} value={form.previous} year={Number(/\d{4}/.exec(form.date)?.[0]) || null} onChange={(key) => update((f) => ({ ...f, previous: key }))} />
                  )}
                </>
              ) : (
                <>
                  {form.people.filter(isPrincipal).map(person)}
                  {form.people.filter((p) => !isPrincipal(p)).map(person)}
                  <div className="act-add">
                    {OTHERS[form.type].map((role) => (
                      <button key={role} type="button" className="add-button small" onClick={() => add(role)}>
                        <IconPlus size={14} /> {t(`participant.${role}` as TextKey)}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {!existing && <SourceSection value={form.source} onChange={setSource} />}
              <Field label={t(form.census ? "census.notes" : "actEntry.notes")} wide className="act-notes">
                <textarea rows={2} value={form.notes} onChange={(e) => update((f) => ({ ...f, notes: e.target.value }))} />
              </Field>

              <div className="act-actions">
                <button type="submit" className="primary" disabled={busy || !(form.census ? form.household.some(isMemberFilled) : form.people.some(isFilled))} aria-keyshortcuts="Control+Enter">
                  <IconListCheck size={16} /> {busy ? t("actEntry.checking") : t("actEntry.check")}
                </button>
                {isStarted(form, blank(start, proposal)) && <span className="hint">{t(kept ? "actEntry.draftKept" : "actEntry.draftLost")}</span>}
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
          {webLink(value.url) && (
            <a className="act-url-open" href={webLink(value.url)!} target="_blank" rel="noopener noreferrer">
              <IconExternalLink size={16} /> {t("research.openUrl")}
            </a>
          )}
        </Field>
      </div>
    </section>
  );
}
