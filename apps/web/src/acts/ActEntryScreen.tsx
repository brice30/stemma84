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
 * acceptée que par l'enregistrement, qui ouvre le foyer suivant (HouseholdCheck,
 * censusQueue) : seules les lignes qui posent une question attendent une réponse.
 * Un foyer déjà enregistré se rouvre dans le même écran (`householdKey`), pour être corrigé.
 *
 * Ce qui est tapé est gardé sur l'appareil jusqu'à l'enregistrement.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { IconAlertTriangle, IconArrowBackUp, IconArrowLeft, IconArrowRight, IconCheck, IconClipboard, IconDownload, IconExternalLink, IconFolderOpen, IconListCheck, IconPhotoPlus, IconPlus, IconRobot, IconX } from "@tabler/icons-react";
import { api, ApiError } from "../api.ts";
import { ageText, dateForInput, errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { DateField, Field, forgetPlaces, placeBody, PlaceField, usePlaces } from "../people/editing.tsx";
import { ACCEPTED_TYPES, fileUrl, MAX_BYTES, readAsDataUrl } from "../sources/SourceImages.tsx";
import { useFileDrop } from "../sources/fileDrop.ts";
import { MAX_ACT_PAGES, UNSURE_REASONS, viewNumbers } from "@stemma84/core";
import { REPOSITORY_KINDS, useRepositories } from "../sources/forms.tsx";
import { CheckPage, type Preview } from "./CheckPage.tsx";
import { HouseholdCheck } from "./HouseholdCheck.tsx";
import { HouseholdFacts, warningsToSee } from "./HouseholdFacts.tsx";
import { isAnswered, isChosen, withoutLine, withSure } from "./householdCheck.ts";
import { keepLastSaved, lastSaved, later, nextCensus, readQueue, type QueuedCensus } from "./censusQueue.ts";
import { ACT_TYPES, emptyForm, emptyPerson, isFilled, isStarted, keepDraft, nextKey, OTHERS, PRINCIPALS, readDraft, toEntry, toHousehold, toHouseholdQuestion, withType, type ActForm, type ActType, type PersonForm, type SourceRef } from "./form.ts";
import { ImagePane, type PaneImage } from "./ImagePane.tsx";
import { canAddPage, emptyPage, pagesToSend, pageView, spanOf, viewOfPages, type ActPage } from "./pages.ts";
import { asHead, emptyMember, isMemberFilled, nextMemberKey, proposedMembers, savedMembers, type MemberForm, type SavedMember } from "./household.ts";
import { HouseholdTable } from "./HouseholdTable.tsx";
import { HouseholdTree } from "./HouseholdTree.tsx";
import { NO_KIN, usedRecords, type CloseKin } from "./householdTree.ts";
import { openHousehold } from "./opener.ts";
import { NO_PREVIOUS, PreviousHousehold, type PreviousOption } from "./PreviousHousehold.tsx";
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
    household?: string | null;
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
const sameRegister = ({ source, known, images }: Start): ActForm => ({
  ...emptyForm(),
  // Un autre foyer de la même liste : même année, même commune.
  ...(known.type === "CENS" ? { census: true, date: dateForInput(known.event?.date ?? source.documentDate), place: known.event?.place ?? "" } : {}),
  source: { repositoryId: source.repositoryId ?? "", newRepository: null, callNumber: source.callNumber ?? "", view: (images.length > 1 && images.at(-1)!.view) || (source.view ?? ""), recordNumber: "", url: "" },
});

/** Un foyer de l'arbre à modifier (serveur : acts/household-edit.ts). */
interface SavedHousehold {
  key: string;
  /** Absent : il a été saisi fiche par fiche, et deviendra un foyer. */
  householdId: string | null;
  date: string;
  place: string | null;
  placeDetail: string | null;
  notes: string | null;
  previous: string | null;
  members: SavedMember[];
}
const savedForm = (base: ActForm, h: SavedHousehold): ActForm => ({
  ...base,
  census: true,
  date: dateForInput(h.date),
  place: h.place ?? "",
  placeDetail: h.placeDetail ?? "",
  notes: h.notes ?? "",
  previous: h.previous ?? (h.householdId ? NO_PREVIOUS : ""),
  household: savedMembers(h.members, ageText),
});

interface Proposal {
  id: string;
  body: Record<string, unknown>;
  placeLabel: string | null;
  summary: string;
  reason: string;
  doubt: string | null;
  /** Ses pages, dans l'ordre, là où Stemma84 les a trouvées (serveur : census/pages.ts). */
  pages: { state: "own" | "tree" | "import" | "missing"; view: string | null; kept: boolean; id?: string; fileName?: string; mimeType?: string; title?: string | null; path?: string; url?: string | null }[];
}
/** Combien de pages l'IA annonce pour ce foyer. */
const declaredPages = (p: Proposal | null): { view?: string | number | null }[] => (Array.isArray(p?.body.pages) ? (p.body.pages as { view?: string | number | null }[]) : []);
/** Les pages montrées à l'ouverture ; au moins une, vide s'il n'y a pas d'image. */
function firstPages(s: Start | null, other: boolean, p: Proposal | null): ActPage[] {
  const declared = declaredPages(p).length > 0;
  const pages = p
    ? p.pages.map((x) =>
        x.state === "own" || x.state === "tree"
          ? emptyPage({ kind: x.state, id: x.id, title: x.title, view: x.view, kept: x.kept, fileName: x.fileName!, mimeType: x.mimeType!, url: fileUrl(x.id!), declared })
          : emptyPage({ view: x.view, importPath: x.path, online: x.url, declared }),
      )
    : (s?.images ?? []).map((m, i, all) =>
        // L'acte suivant commence le plus souvent sur la dernière page du précédent.
        emptyPage({ kind: other ? "tree" : "own", id: m.id, view: m.view, kept: !other || i === all.length - 1, fileName: m.fileName, mimeType: m.mimeType, url: fileUrl(m.id) }),
      );
  return pages.length ? pages : [emptyPage()];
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
          // Plusieurs pages : la source les couvre toutes (« 12-13 »).
          view: (viewNumbers(text(source.view)).size > 1 ? null : viewOfPages((Array.isArray(body.pages) ? (body.pages as Record<string, unknown>[]) : []).map((x) => text(x.view) || null))) ?? text(source.view),
          recordNumber: text(source.recordNumber),
          url: text(source.url),
        }
      : { ...base.source, view: viewOfPages((Array.isArray(body.pages) ? (body.pages as Record<string, unknown>[]) : []).map((x) => text(x.view) || null)) ?? base.source.view },
    household: proposedMembers(body.members),
  };
}

type Step = "form" | "check" | "saved";

export function ActEntryScreen({
  sourceId,
  other = false,
  proposalId,
  householdKey,
  census = false,
  onDecided,
  onOpenProposals,
  onOpenCensus,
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
  /** Foyer déjà dans l'arbre, à modifier : sa clé (« h:… » ou « e:… »). */
  householdKey?: string;
  /** Sans acte : la page vide est celle d'un recensement. */
  census?: boolean;
  onDecided: () => void;
  onOpenProposals: () => void;
  /** Un autre foyer proposé par l'IA, à la place de celui-ci. */
  onOpenCensus: (next: QueuedCensus) => void;
  onOpenAct: (sourceId?: string, other?: boolean) => void;
  onOpenPerson: (id: string) => void;
  onOpenSource: (id: string) => void;
  onOpenHistory: () => void;
  onClose: () => void;
  /** L'arbre a changé (saisie enregistrée ou annulée). */
  onChanged: () => void;
}) {
  const draftId = householdKey ? `household.${householdKey}` : proposalId ? `proposal.${proposalId}` : sourceId && other ? `${sourceId}.other` : sourceId;
  const [start, setStart] = useState<Start | null>(null);
  const [form, setForm] = useState<ActForm>(emptyForm);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [household, setHousehold] = useState<SavedHousehold | null>(null);
  /** La proposition a été acceptée par un enregistrement : la page corrigée ensuite n'en dépend plus. */
  const [proposalDone, setProposalDone] = useState(false);
  const [links, setLinks] = useState<Record<string, boolean>>({});
  const [previous, setPrevious] = useState<PreviousOption[]>([]);
  const [ready, setReady] = useState(false);
  const [resumed, setResumed] = useState<string | null>(null);
  const [kept, setKept] = useState(true);
  const [pages, setPages] = useState<ActPage[]>(() => [emptyPage()]);
  const [importing, setImporting] = useState(false);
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
  /** Recensement : la famille proche des fiches choisies et proposées. */
  const [kin, setKin] = useState<CloseKin>(NO_KIN);
  /** Un foyer lu par l'IA : lignes courtes, questions, et le suivant après l'enregistrement. */
  const quick = Boolean(proposalId || householdKey);
  const [queue, setQueue] = useState<QueuedCensus[]>([]);
  const [suggested, setSuggested] = useState(false);
  /** La saisie que décrit `preview`. */
  const [previewed, setPreviewed] = useState("");
  const [seen, setSeen] = useState("");
  const [doubtSeen, setDoubtSeen] = useState(false);
  /** Plus aucun foyer à vérifier, ou seulement ceux remis à plus tard. */
  const [ended, setEnded] = useState(false);
  const places = usePlaces();
  const top = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  /** La page avant toute frappe : vide, déjà connue de l'arbre, ou proposée par l'IA. */
  const blank = (s: Start | null, p: Proposal | null, h: SavedHousehold | null): ActForm => {
    const base = s ? (other ? sameRegister(s) : knownForm(s)) : { ...emptyForm(), census };
    return h ? savedForm(base, h) : p ? proposedForm(base, p) : base;
  };

  // -------------------------------------------------- Ouverture et brouillon
  useEffect(() => {
    let current = true;
    const open = ([s, p, h]: [Start | null, Proposal | null, SavedHousehold | null]) => {
      if (!current) return;
      const draft = readDraft(draftId);
      const fresh = blank(s, p, h);
      setHousehold(h);
      setStart(s);
      setProposal(p);
      setForm(draft?.form ?? fresh);
      let first = firstPages(s, other, p);
      // Une saisie qu'on vient d'annuler : ses réponses et son image, qui a quitté le dossier d'import.
      const back = lastSaved();
      if (p && back?.reopened && back.item.id === p.id) {
        keepLastSaved(null);
        setForm(back.form);
        setLinks(back.links);
        setBirths(back.births);
        setDoubtSeen(true);
        if (back.pages.some((x) => x.kind === "new"))
          first = back.pages.map((x) => {
            if (!x.file) return x;
            const url = URL.createObjectURL(x.file);
            urls.current.push(url);
            return { ...x, url, importPath: undefined };
          });
      } else if (draft) {
        setLinks(draft.links ?? {});
        setBirths(draft.births ?? {});
      }
      setPages(first);
      setIndex(Math.max(0, first.findIndex((x) => x.kept)));
      // Celles qui attendent dans le dossier d'import s'affichent d'elles-mêmes.
      for (const x of first) if (x.importPath) void readImportFile(x.importPath).then((f) => load(f, x.importPath)).then((got) => current && place(x.key, [got]), () => current && place(x.key, [{ importPath: undefined }]));
      setResumed(draft?.savedAt ?? null);
      setReady(true);
    };
    if (!sourceId && !proposalId && !householdKey) open([null, null, null]);
    else
      Promise.all([
        sourceId ? api<Start>("GET", `/api/act-entry/start?sourceId=${encodeURIComponent(sourceId)}`) : null,
        proposalId ? api<Proposal>("GET", `/api/census/proposal/${encodeURIComponent(proposalId)}`) : null,
        householdKey ? api<SavedHousehold>("GET", `/api/census/edit?key=${encodeURIComponent(householdKey)}`) : null,
      ]).then(open, (e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [sourceId, other, proposalId, householdKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const timer = setTimeout(() => setKept(keepDraft(draftId, isStarted(form, blank(start, proposal, household)) ? { form, other, savedAt: new Date().toISOString(), links, births } : null)), 400);
    return () => clearTimeout(timer);
  }, [form, links, births, ready, step, draftId, other]);
  const restart = () => {
    if (!confirm(t("actEntry.confirmRestart"))) return;
    keepDraft(draftId, null);
    touched.current = false;
    setForm(blank(start, proposal, household));
    setResumed(null);
    setChoices({});
    setBirths({});
    setLinks({});
  };

  // ------------------------------------------------------------------ L'image
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.splice(0).forEach((u) => URL.revokeObjectURL(u)), []);
  const page = pages[Math.min(index, pages.length - 1)]!;
  /** Lit un nouveau fichier : est-ce une image, et est-elle déjà dans l'arbre ? */
  const load = async (f: File, importPath?: string): Promise<Partial<ActPage>> => {
    if (f.size > MAX_BYTES) throw new ApiError(413, "too_large");
    const found = await api<{ mimeType: string; known: { id: string; title: string }[] }>("POST", "/api/act-entry/file", importPath ? { importPath } : { data: await readAsDataUrl(f) });
    if (found.known.length) setDuplicates((d) => [...d, ...found.known.filter((k) => !d.some((x) => x.id === k.id))]);
    const url = URL.createObjectURL(f.type ? f : new Blob([f], { type: found.mimeType }));
    urls.current.push(url);
    return { kind: "new", kept: true, file: f, fileName: f.name, mimeType: found.mimeType, url, importPath, id: undefined, title: null };
  };
  /** Met les images à la place d'une page, les suivantes derrière elle. */
  const place = (key: string, loaded: Partial<ActPage>[]) =>
    setPages((all) => {
      const i = all.findIndex((p) => p.key === key);
      if (i < 0) return all;
      const more = loaded.slice(1).map((l) => emptyPage(l));
      const next = [...all.slice(0, i), { ...all[i]!, ...loaded[0]! }, ...all.slice(i + 1)];
      // Les images en trop vont d'abord aux pages qui attendent la leur.
      for (const m of more) {
        const free = next.findIndex((p, j) => j > i && p.kind === "missing");
        if (free >= 0) next[free] = { ...next[free]!, ...m, key: next[free]!.key, view: next[free]!.view, online: next[free]!.online, declared: next[free]!.declared };
        else if (next.length < MAX_ACT_PAGES) next.splice(i + 1 + more.indexOf(m), 0, m);
      }
      return next;
    });
  /** Des fichiers pour la page montrée. `importPath` : il vient du dossier d'import, le serveur l'y prendra lui-même. */
  const choose = async (files: File[], importPath?: string) => {
    if (!files.length || page.kind === "own" || page.kind === "tree") return;
    setError("");
    try {
      const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, MAX_ACT_PAGES);
      const loaded: Partial<ActPage>[] = [];
      for (const f of sorted) loaded.push(await load(f, importPath));
      place(page.key, loaded);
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
  /** Toutes les pages dont l'IA a donné l'adresse, d'un clic. */
  const downloadAll = async (wanted: ActPage[]) => {
    setError("");
    setFetching(true);
    for (const p of wanted) {
      try {
        place(p.key, [await load(await fetchImage(p.online!))]);
      } catch (e) {
        setError(errorText(e));
        setIndex(pages.indexOf(p));
      }
    }
    setFetching(false);
  };
  const fetchImage = async (url: string) => {
    const got = await api<{ fileName: string; mimeType: string; data: string }>("POST", "/api/act-entry/fetch", { url });
    return new File([Uint8Array.from(atob(got.data), (c) => c.charCodeAt(0))], got.fileName, { type: got.mimeType });
  };
  /** Télécharge l'image à son adresse directe, par le serveur : le navigateur n'a pas le droit de lire un autre site. */
  const download = async (url: string) => {
    setError("");
    setFetching(true);
    try {
      await choose([await fetchImage(url)]);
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
  /** On peut donner ses images à l'acte jusqu'à l'enregistrement. */
  const addable = ready && step !== "saved";
  const missing = pages.filter((p) => p.kind === "missing");
  const downloadable = missing.filter((p) => p.online && isDirectImage(p.online));
  const importFiles = useImportFiles(addable && page.kind === "missing").filter((f) => !pages.some((p) => p.kind === "new" && p.importPath === f.path));
  const existing = sourceId && !other;
  const actView = existing ? start?.source.view : form.source.view;
  /** La page suivante de l'acte, à remplir ; la vue écrite suit (« 12 » devient « 12-13 »). */
  const setSpan = (from: number, to: number) => !existing && update((f) => ({ ...f, source: { ...f.source, view: spanOf(f.source.view, from, to) } }));
  const keptCount = pages.filter((p) => p.kept).length;
  const addPage = () => {
    setPages([...pages, emptyPage()]);
    setIndex(pages.length);
    setSpan(keptCount, keptCount + 1);
  };
  /** Ce n'est pas la bonne image, ou la page est de trop. */
  const removePage = () => {
    setDuplicates([]);
    if (page.kind !== "missing" && (page.declared || pages.length === 1)) return setPages(pages.map((p) => (p === page ? emptyPage({ view: page.kind === "new" ? page.view : null, online: page.online, declared: page.declared }) : p)));
    setPages(pages.filter((p) => p !== page));
    setIndex(Math.max(0, index - 1));
    if (page.kept) setSpan(keptCount, keptCount - 1);
  };
  /** L'acte est, ou n'est pas, sur cette page ; la vue écrite suit, sauf si elle a été changée. */
  const keepPage = (kept: boolean) => {
    const views = (all: ActPage[]) => viewOfPages(all.filter((p) => p.kept).map((p) => p.view));
    const next = pages.map((p) => (p === page ? { ...p, kept } : p));
    const [before, after] = [views(pages), views(next)];
    setPages(next);
    if (!existing && after) update((f) => (f.source.view === before || !before ? { ...f, source: { ...f.source, view: after } } : f));
  };
  const movePage = () => {
    setPages(pages.map((p, i) => (i === index - 1 ? page : i === index ? pages[index - 1]! : p)));
    setIndex(index - 1);
  };
  const repositories = useRepositories();
  const repositoryId = existing ? start?.source.repositoryId : form.source.repositoryId;
  const importSuggestions = useImportSuggestions(importFiles, {
    // Le lien de l'acte mène à sa première page.
    url: page.online ?? (index > 0 ? null : existing ? start?.source.url : form.source.url),
    callNumber: existing ? start?.source.callNumber : form.source.callNumber,
    view: pages.length > 1 ? pageView(pages, index, actView) : actView,
    date: form.date,
    department: (!existing && form.source.newRepository?.departmentCode) || repositories.find((r) => r.id === repositoryId)?.departmentCode,
    census: form.census,
    people: form.census
      ? form.household.map((m) => `${m.given} ${m.surname}`).join(" ")
      : form.people.filter((p) => PRINCIPALS[form.type].includes(p.key)).map((p) => `${p.given} ${p.surname}`).join(" "),
  });
  // Même registre seulement : le fichier est à regarder, aucun n'est mis en avant.
  const unsureImport = importSuggestions.some((s) => UNSURE_REASONS.includes(s.reason));
  // Un seul fichier du dossier d'import, de la même cote et de la même vue : il s'affiche de lui-même.
  const tried = useRef(new Set<string>());
  const onlyImport = quick && addable && !fetching && page.kind === "missing" && !page.importPath && !unsureImport && importSuggestions.length === 1 ? importSuggestions[0]!.path : null;
  useEffect(() => {
    if (!onlyImport || tried.current.has(onlyImport)) return;
    tried.current.add(onlyImport);
    void chooseImport(onlyImport);
  }, [onlyImport]); // eslint-disable-line react-hooks/exhaustive-deps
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
  }); // Sans dépendances : l'image va à la page montrée à cet instant.
  const images: PaneImage[] = pages.map((p) => ({ id: p.key, url: p.url, fileName: p.fileName, mimeType: p.mimeType, missing: p.kind === "missing" }));
  const toSend = pagesToSend(pages, existing ? (start?.images.map((m) => m.id) ?? []) : []);
  /** Plusieurs images déjà dans l'arbre : dire lesquelles montrent aussi cet acte. */
  const selectable = page.kind === "tree" && pages.length > 1;
  const lacking = missing.length > 0 && pages.length > 1 ? missing.map((p) => t("actEntry.pageNumber", { n: pages.indexOf(p) + 1 }) + (pageView(pages, pages.indexOf(p), actView) ? ` (${t("proposals.actView", { view: pageView(pages, pages.indexOf(p), actView)! })})` : "")).join(", ") : "";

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
      api<{ suggestions: Record<string, Candidate[]>; sure?: Record<string, string>; previous?: PreviousOption[]; kin?: CloseKin }>("POST", `${route}/suggest`, JSON.parse(asked)).then(
        (r) => {
          if (!current) return;
          setSuggestions(r.suggestions);
          setKin(r.kin ?? NO_KIN);
          setPrevious(r.previous ?? []);
          if (!quick) return;
          // Ce qui ne fait pas de doute est coché d'avance : les fiches sûres, et le foyer d'avant s'il partage deux fiches.
          const before = r.previous?.find((o) => (o.sharedRecords ?? 0) >= 2);
          setForm((f) => {
            const household = withSure(f.household, r.sure ?? {}, r.suggestions);
            return household === f.household && (f.previous || !before) ? f : { ...f, household, previous: f.previous || (before?.key ?? "") };
          });
          setSuggested(true);
        },
        () => undefined,
      );
    }, 450);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked, ready, step, route, quick]);

  const isPrincipal = (p: PersonForm) => PRINCIPALS[form.type].includes(p.key);
  const label = (key: string) => t(`actEntry.role.${key}` as TextKey);
  const named = form.people.filter((p) => isPrincipal(p) && (p.personId || p.given.trim() || p.surname.trim())).map((p) => ({ key: p.key, label: [label(p.key).toLowerCase(), [p.given, p.surname].filter(Boolean).join(" ")].filter(Boolean).join(", ") }));

  // -------------------------------------------- Vérifier, enregistrer, annuler
  const entry = (f = form, c = choices, b = births, l = links) =>
    (f.census ? toHousehold : toEntry)(f, { sourceId: sourceId && !other ? sourceId : null, mediaId: null, choices: c, births: quick ? Object.fromEntries(f.household.map((m) => [m.key, b[m.key] === true])) : b, links: l, householdId: household?.householdId }, read);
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
  // -------------------------------------------- Les foyers de l'IA, l'un après l'autre
  useEffect(() => {
    if (proposalId) readQueue().then(setQueue, () => undefined);
  }, [proposalId]);
  const answeredAll = form.household.every((m, i) => isAnswered(m, i, suggestions[m.key] ?? []));
  const typed = quick && ready ? JSON.stringify(entry()) : "";
  const warnings = quick && preview && previewed === typed ? warningsToSee(preview) : "";
  const upToDate = previewed === typed;
  /** Toutes les réponses sont là, et la liste de ce qui changera est à jour. */
  const canSave = quick && suggested && answeredAll && (doubtSeen || !proposal?.doubt) && upToDate && preview !== null && (!warnings || seen === warnings) && !fetching && !pages.some((p) => p.kind === "missing" && p.importPath);
  // La liste de ce qui changera se calcule d'elle-même dès que tout a sa réponse.
  useEffect(() => {
    if (!quick || !suggested || !answeredAll || step !== "form" || upToDate) return;
    let current = true;
    const timer = setTimeout(
      () =>
        api<Preview>("POST", `${route}/preview`, JSON.parse(typed)).then(
          (p) => {
            if (!current) return;
            setPreview(asPreview(p));
            setPreviewed(typed);
            setError("");
            setChanged(false);
          },
          (e) => current && setError(errorText(e)),
        ),
      250,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [quick, suggested, answeredAll, step, typed, upToDate, route]);
  const remaining = queue.filter((q) => q.id !== proposalId && !later.has(q.id)).length;
  const goNext = async () => {
    const open = await readQueue().catch(() => queue);
    const next = nextCensus(queue, open, proposalId!, later);
    if (next) return onOpenCensus(next);
    setEnded(true);
    setBusy(false);
  };
  const postpone = () => {
    later.add(proposalId!);
    void goNext();
  };
  const resumeLater = async () => {
    later.clear();
    const [first] = await readQueue().catch(() => queue);
    if (first) onOpenCensus(first);
  };
  /** Annule le foyer qu'on vient d'enregistrer, et le rouvre avec ses réponses. */
  const undoLast = async () => {
    const last = lastSaved();
    if (!last) return;
    setBusy(true);
    setError("");
    try {
      await api("POST", `/api/revisions/${last.revisionId}/undo`, {});
      forgetPlaces();
      keepLastSaved({ ...last, reopened: true });
      onDecided();
      onChanged();
      onOpenCensus(last.item);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  const save = async () => {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const sent: Record<string, unknown>[] = [];
      for (const p of toSend ?? []) {
        const view = toSend!.length > 1 ? pageView(pages, pages.indexOf(p), actView) : null;
        sent.push(p.id ? { mediaId: p.id, view } : p.importPath ? { importPath: p.importPath, view } : { data: await readAsDataUrl(p.file!), fileName: p.fileName, view });
      }
      if ((toSend ?? []).reduce((n, p) => n + (p.importPath ? 0 : (p.file?.size ?? 0)), 0) > 2 * MAX_BYTES) throw new ApiError(413, "too_large");
      const upload = sent.length ? { images: sent } : {};
      const answered = proposal && !proposalDone ? { proposalId: proposal.id } : {};
      const result = await api<{ personId: string | null; sourceId: string; revisionId: string | null; importFileKept?: boolean }>("POST", route, { ...entry(), ...upload, ...answered, fingerprint: preview.fingerprint });
      if (proposal) {
        setProposalDone(true);
        onDecided();
      }
      keepDraft(draftId, null);
      forgetPlaces();
      if (proposalId) {
        later.delete(proposalId!);
        keepLastSaved(
          result.revisionId
            ? { item: { id: proposalId!, sourceId: sourceId ?? null, other, year: null, place: null }, label: [form.household[0] && `${form.household[0].given} ${form.household[0].surname}`.trim(), /\d{4}/.exec(form.date)?.[0]].filter(Boolean).join(", "), revisionId: result.revisionId, form, links, births, pages, reopened: false }
            : null,
        );
        onChanged();
        return void (await goNext());
      }
      setSaved(result);
      setUndone(false);
      onChanged();
      show("saved");
    } catch (e) {
      if (e instanceof ApiError && e.code === "act_changed" && e.details.preview) {
        setPreview(asPreview(e.details.preview as Preview));
        setChanged(true);
        if (quick) setPreviewed(JSON.stringify(entry()));
        else show("check");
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
      setPreviewed("");
      setUndone(true);
      // Le fichier a quitté le dossier d'import : la page garde sa copie, pour recommencer.
      setPages((all) => all.map((p) => (p.kind === "new" ? { ...p, importPath: undefined } : p)));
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
    if (!proposal || (quick && !confirm(t("census.check.rejectConfirm")))) return;
    setBusy(true);
    setError("");
    try {
      await api("POST", `/api/proposals/${proposal.id}/reject`, {});
      keepDraft(draftId, null);
      onDecided();
      if (quick) await goNext();
      else onOpenProposals();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  // Ctrl+Entrée enregistre et passe au suivant ; une touche maintenue, non.
  useEffect(() => {
    if (!quick) return;
    const press = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.repeat) return;
      e.preventDefault();
      if (canSave && !busy && !ended && step === "form" && images.some((x) => !x.missing)) void save();
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }); // Sans dépendances : la saisie montrée à cet instant.
  const setSource = (patch: Partial<SourceRef>) => update((f) => ({ ...f, source: { ...f.source, ...patch } }));

  if (!ready) return (
    <div ref={top}>
      {error ? <p className="error">{error}</p> : <p className="hint">{t("common.loading")}</p>}
      {error && quick && (
        <button type="button" className="secondary" onClick={onClose}>
          <IconX size={16} /> {t("common.close")}
        </button>
      )}
    </div>
  );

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
  const actLink = webLink(existing ? (start?.source.url ?? null) : form.source.url || (start?.source.url ?? null));
  const online = page.online ?? actLink;
  /** Le lien de l'acte ne montre que sa première page. */
  const direct = isDirectImage(online) && (Boolean(page.online) || index === 0);

  return (
    <div className="act-screen" ref={top}>
      <div className="act-head">
        <h1 id="act-title" tabIndex={-1}>
          {t(householdKey ? "census.edit.title" : quick ? "census.check.title" : "actEntry.title")} <HelpButton topic={quick ? "census" : "actEntry"} />
        </h1>
        {quick && (
          <span className="hint act-source">
            {[form.place, /\d{4}/.exec(form.date)?.[0], form.placeDetail].filter(Boolean).join(" · ")}
            {queue.length > 0 && !ended && <strong className="check-left">{t(remaining ? "census.check.left" : "census.check.lastOne", { count: remaining })}</strong>}
          </span>
        )}
        {start && !quick && <span className="hint act-source">{t(other ? "actEntry.otherOf" : "actEntry.actOf", { title: start.source.title })}</span>}
        <button type="button" className="secondary act-close" onClick={onClose}>
          <IconX size={16} /> {t("common.close")}
        </button>
      </div>
      <div className="act-body">
        <ImagePane images={images} index={Math.min(index, Math.max(0, images.length - 1))} onIndex={setIndex}
          caption={page.kind === "tree" && page.title ? t("actEntry.pageFrom", { title: page.title }) : undefined}
          onRemove={addable && page.kind !== "own" && (page.kind !== "missing" || pages.length > 1) ? removePage : undefined}
          tools={
            addable && (
              <>
                {selectable && (
                  <label className="act-page-kept">
                    <input type="checkbox" checked={page.kept} onChange={(e) => keepPage(e.target.checked)} /> {t(form.census ? "actEntry.householdHere" : "actEntry.actHere")}
                  </label>
                )}
                {index > 0 && page.kind !== "missing" && (
                  <button type="button" className="link act-image-other" onClick={movePage}>
                    <IconArrowLeft size={16} aria-hidden="true" /> {t("actEntry.movePage")}
                  </button>
                )}
                {canAddPage(pages) && (
                  <button type="button" className="link act-image-other" onClick={addPage}>
                    <IconPlus size={16} aria-hidden="true" /> {t("actEntry.addPage")}
                  </button>
                )}
              </>
            )
          }
        >
            <div className={`act-drop${drop.over ? " over" : ""}`} {...drop.props}>
              <IconPhotoPlus size={36} aria-hidden="true" />
              {pages.length > 1 ? (
                <p>
                  <strong>{t("actEntry.pageMissing", { n: index + 1, total: pages.length })}</strong>
                  {pageView(pages, index, actView) && ` · ${t("proposals.actView", { view: pageView(pages, index, actView)! })}`}
                </p>
              ) : (
                sourceId && <p>{t("actEntry.noImage")}</p>
              )}
              {downloadable.length > 1 && (
                <button type="button" className="primary" disabled={fetching} onClick={() => void downloadAll(downloadable)}>
                  <IconDownload size={16} /> {t("actEntry.downloadAll", { count: downloadable.length })}
                </button>
              )}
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
                  {direct && (
                    <button type="button" className={importSuggestions.length || downloadable.length > 1 ? "secondary" : "primary"} disabled={fetching} onClick={() => void download(online)}>
                      <IconDownload size={16} /> {t("actEntry.download")}
                    </button>
                  )}
                  <a className={direct || importSuggestions.length ? "" : "primary button"} href={online} target="_blank" rel="noopener noreferrer">
                    <IconExternalLink size={16} /> {t("actEntry.openOnline")}
                  </a>
                  <p>{t(direct ? "actEntry.downloadHint" : "actEntry.openOnlineHint")}</p>
                </>
              )}
              <p>{t(index > 0 ? "actEntry.dropNext" : "actEntry.drop")}</p>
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
        <input ref={input} type="file" multiple accept={ACCEPTED_TYPES} hidden onChange={(e) => (void choose([...(e.target.files ?? [])]), (e.target.value = ""))} />

        <div className="act-page">
          {proposalId && lastSaved() && !lastSaved()!.reopened && (
            <p className="notice check-saved" role="status">
              <IconCheck size={16} aria-hidden="true" /> {t("census.check.saved", { name: lastSaved()!.label })}{" "}
              <button type="button" className="link" disabled={busy} onClick={() => void undoLast()}>
                {t("census.check.undo")}
              </button>
            </p>
          )}
          {ended && (
            <div className="act-saved card" role="status">
              <h2>
                <IconCheck size={20} aria-hidden="true" /> {t(later.size ? "census.check.endedLater" : "census.check.ended", { count: later.size })}
              </h2>
              <div className="act-actions plain">
                {later.size > 0 && (
                  <button type="button" className="primary" onClick={() => void resumeLater()}>
                    {t("census.check.resume")}
                  </button>
                )}
                <button type="button" className={later.size ? "secondary" : "primary"} onClick={onClose}>
                  {t("census.check.finish")}
                </button>
              </div>
              {error && <p className="error">{error}</p>}
            </div>
          )}
          {step === "saved" && saved && (
            <div className="act-saved card" role="status">
              <h2>
                <IconCheck size={20} aria-hidden="true" /> {t(householdKey ? "census.edit.saved" : form.census ? "census.saved" : "actEntry.saved")}
              </h2>
              <p>{t("actEntry.savedHint")}</p>
              {saved.importFileKept && <p className="hint">{t("importPicker.kept")}</p>}
              <div className="act-actions plain">
                {householdKey && (
                  <button type="button" className="primary" onClick={onClose}>
                    {t("census.check.finish")}
                  </button>
                )}
                {saved.personId && !householdKey && (
                  <button type="button" className="primary" onClick={() => onOpenPerson(saved.personId!)}>
                    {t("actEntry.openRecord")}
                  </button>
                )}
                {!householdKey && (
                  <>
                    <button type="button" className="secondary" onClick={() => onOpenAct(saved.sourceId, true)}>
                      {t(form.census ? "census.nextOnPage" : "actEntry.nextOnPage")} <IconArrowRight size={16} />
                    </button>
                    <button type="button" className="secondary" onClick={() => onOpenAct()}>
                      <IconPhotoPlus size={16} /> {t("actEntry.nextFile")}
                    </button>
                  </>
                )}
                <button type="button" className="secondary" onClick={() => onOpenSource(saved.sourceId)}>
                  {t("actEntry.openSource")}
                </button>
                {saved.revisionId && (
                  <button type="button" className="secondary danger" onClick={() => void undo()} disabled={busy}>
                    <IconArrowBackUp size={16} /> {t(householdKey ? "census.edit.undo" : "actEntry.undo")}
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

          {step !== "saved" && !ended && lacking && <p className="notice warn">{t(form.census ? "census.pagesMissing" : "actEntry.pagesMissing", { pages: lacking })}</p>}
          {step === "check" && preview && (
            <CheckPage
              preview={preview}
              busy={busy}
              error={error}
              changed={changed}
              imageName={toSend?.map((p) => p.fileName).join(", ") || null}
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

          {quick && !ended && step !== "saved" && (
            <div className="check-page">
              {household && <p className="hint">{t(household.householdId ? "census.edit.hint" : "census.edit.completeHint")}</p>}
              {undone && <p className="notice">{t("actEntry.undone")}</p>}
              {resumed && (
                <p className="notice">
                  {t("actEntry.resumed", { date: formatDateTime(resumed) })}{" "}
                  <button type="button" className="link" onClick={restart}>
                    {t("actEntry.restart")}
                  </button>
                </p>
              )}
              {declaredPages(proposal).length > 1 && <p className="notice">{t("census.onPages", { count: declaredPages(proposal).length })}</p>}
              {proposal?.doubt && !doubtSeen && (
                <div className="check-question open">
                  <p>
                    <IconAlertTriangle size={15} aria-hidden="true" /> {t("census.doubt", { text: proposal.doubt })}
                  </p>
                  <div className="check-answers">
                    <button type="button" className="secondary" onClick={() => setDoubtSeen(true)}>
                      {t("census.check.looked")}
                    </button>
                  </div>
                </div>
              )}
              <HouseholdCheck
                members={form.household}
                suggestions={suggestions}
                kin={kin}
                date={form.date}
                accepted={{ links, births }}
                ready={suggested}
                onChange={setMember}
                onAccept={(key, a) => {
                  touched.current = true;
                  setLinks((all) => ({ ...Object.fromEntries(Object.entries(all).filter(([id]) => id.split(".")[0] !== key || isChosen(id))), ...a.links }));
                  setBirths((all) => ({ ...all, [key]: a.births[key] === true }));
                }}
                onAdd={() => update((f) => ({ ...f, household: [...f.household, emptyMember(nextMemberKey(f.household))] }))}
                onLinks={(patch) => {
                  touched.current = true;
                  setLinks((all) => ({ ...all, ...patch }));
                }}
                onRemove={(key) => {
                  setLinks((all) => withoutLine(all, key));
                  update((f) => ({ ...f, household: f.household.filter((m) => m.key !== key) }));
                }}
                onHead={(key) => {
                  // « Enfant du chef » ne vaut plus quand le chef change.
                  setLinks((all) => Object.fromEntries(Object.entries(all).filter(([id]) => isChosen(id))));
                  update((f) => ({ ...f, household: asHead(f.household, key) }));
                }}
              />
              {changed && <p className="notice warn">{t("error.act_changed")}</p>}
              {answeredAll && preview && upToDate && (
                <HouseholdFacts
                  preview={preview}
                  members={form.household}
                  busy={busy}
                  seen={!warnings || seen === warnings}
                  imageName={toSend?.map((p) => p.fileName).join(", ") || null}
                  onSeen={() => setSeen(warnings)}
                  onLink={(id, accepted) => setLinks((l) => ({ ...l, [id]: accepted }))}
                  onBirth={(key, accepted) => setBirths((b) => ({ ...b, [key]: accepted }))}
                />
              )}
              {!answeredAll && suggested && <HouseholdTree members={form.household} used={usedRecords(form.household, suggestions, new Set())} kin={kin} year={Number(/\d{4}/.exec(form.date)?.[0]) || null} closed />}
              <details className="check-more">
                <summary>{t("census.check.more")}</summary>
                {proposal && (
                  <p className="hint pre">
                    <IconRobot size={16} aria-hidden="true" /> {proposal.summary}
                    {"\n"}
                    {proposal.reason}
                  </p>
                )}
                <div className="act-fields">
                  <DateField label={t("census.date")} value={form.date} onChange={(date) => update((f) => ({ ...f, date }))} compact />
                  <PlaceField label={t("census.commune")} value={form.place} onChange={(place) => update((f) => ({ ...f, place }))} />
                  <Field label={t("census.address")} wide>
                    <input value={form.placeDetail} onChange={(e) => update((f) => ({ ...f, placeDetail: e.target.value }))} />
                  </Field>
                </div>
                <PreviousHousehold options={previous} value={form.previous} year={Number(/\d{4}/.exec(form.date)?.[0]) || null} onChange={(key) => update((f) => ({ ...f, previous: key }))} />
                {!existing && <SourceSection value={form.source} onChange={setSource} />}
                <Field label={t("census.notes")} wide className="act-notes">
                  <textarea rows={2} value={form.notes} onChange={(e) => update((f) => ({ ...f, notes: e.target.value }))} />
                </Field>
                {proposal && (
                  <button type="button" className="link" disabled={busy} onClick={() => void reject()}>
                    {t("census.reject")}
                  </button>
                )}
              </details>
              <div className="act-actions">
                <button type="button" className={householdKey || images.some((x) => !x.missing) ? "primary" : "secondary"} disabled={busy || !canSave} onClick={() => void save()} aria-keyshortcuts="Control+Enter" title={t("census.check.shortcut")}>
                  <IconCheck size={16} /> {busy ? t("edit.saving") : t(householdKey ? "census.edit.save" : images.some((x) => !x.missing) ? "census.check.save" : "census.check.saveNoImage")}
                </button>
                <button type="button" className="secondary" disabled={busy} onClick={householdKey ? () => (keepDraft(draftId, null), onClose()) : postpone}>
                  {t(householdKey ? "common.cancel" : "census.check.later")}
                </button>
                {!canSave && !busy && suggested && !error && <span className="hint">{t(answeredAll && (doubtSeen || !proposal?.doubt) && (!warnings || seen === warnings) ? "actEntry.checking" : "census.check.waiting")}</span>}
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === "form" && !quick && (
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
                  {t(sourceId || page.kind !== "missing" ? "actEntry.resumed" : "actEntry.resumedFile", { date: formatDateTime(resumed) })}{" "}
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
                  {start.known.household && openHousehold() && (
                    <>
                      <button type="button" className="link" onClick={() => openHousehold()!({ key: `h:${start.known.household}`, sourceId: start.source.id, other: false })}>
                        {t("census.edit.button")}
                      </button>{" · "}
                    </>
                  )}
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
                    kin={kin}
                    year={Number(/\d{4}/.exec(form.date)?.[0]) || null}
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
                {isStarted(form, blank(start, proposal, household)) && <span className="hint">{t(kept ? "actEntry.draftKept" : "actEntry.draftLost")}</span>}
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
