/**
 * Main window, inspired by Heredis: navigation on the left, the current
 * screen in the middle. Everything is behind AuthGate: nothing is shown
 * before signing in. Style: "clair et moderne" (see styles.css).
 */
import { apiUrl } from "./treeBase.ts";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { IconArrowLeft, IconArrowRight, IconBinaryTree, IconHeart, IconLogout, IconUserCircle } from "@tabler/icons-react";
import { DONATE_URL } from "./links.ts";
import { t, type TextKey } from "./i18n.ts";
import type { User } from "./api.ts";
import { AuthGate } from "./auth/AuthGate.tsx";
import { BackupAlert } from "./settings/BackupSettings.tsx";
import { OnlineAddressPrompt } from "./settings/OnlineAddress.tsx";
import { StorageAlert } from "./settings/StorageSettings.tsx";
import { ResetKeyReminder } from "./settings/ResetKey.tsx";
import { SettingsScreen, type SettingsTab } from "./settings/SettingsScreen.tsx";
import { PeopleScreen } from "./people/PeopleScreen.tsx";
import { GedcomScreen } from "./gedcom/GedcomScreen.tsx";
// L'écran Lieux (et Leaflet) n'est chargé qu'à la première ouverture.
const PlacesScreen = lazy(() => import("./places/PlacesScreen.tsx").then((m) => ({ default: m.PlacesScreen })));
import { CalendarTool } from "./tools/CalendarTool.tsx";
import { StoryScreen } from "./tools/StoryScreen.tsx";
import { SourcesScreen } from "./sources/SourcesScreen.tsx";
import { CorrectionsScreen } from "./research/CorrectionsScreen.tsx";
import { ResearchScreen } from "./research/ResearchScreen.tsx";
import { SearchLogScreen } from "./research/SearchLogScreen.tsx";
import { CensusScreen } from "./research/CensusScreen.tsx";
import { RoadmapScreen } from "./research/RoadmapScreen.tsx";
import { EntourageScreen } from "./research/EntourageScreen.tsx";
import { TreeScreen } from "./tree/TreeScreen.tsx";
import { DashboardScreen } from "./dashboard/DashboardScreen.tsx";
import { MediaScreen } from "./media/MediaScreen.tsx";
import { ChecksScreen } from "./tools/ChecksScreen.tsx";
import { GivenNamesScreen } from "./tools/GivenNamesScreen.tsx";
import { CleanupScreen } from "./tools/CleanupScreen.tsx";
import { ContributionsScreen } from "./contributions/ContributionsScreen.tsx";
import { KnowSomething } from "./contributions/KnowSomething.tsx";
import { ProposalsScreen } from "./research/ProposalsScreen.tsx";
import { HistoryScreen } from "./research/HistoryScreen.tsx";
import { ChronologyScreen } from "./tree/ChronologyScreen.tsx";
import { useProposalBatch } from "./research/proposalBatch.ts";
import { ActEntryScreen } from "./acts/ActEntryScreen.tsx";
import { setActOpener, setHouseholdOpener } from "./acts/opener.ts";
import { setCanContribute, setLimitedToBranch, api, isWithoutPassword } from "./api.ts";
import { NAV, Sidebar } from "./Sidebar.tsx";
import { TreeSwitcher } from "./settings/TreeSwitcher.tsx";
import { HoverCard } from "./people/HoverCard.tsx";
import type { ListQuery } from "./people/peopleLists.ts";
import { readDesktopSync } from "./settings/SyncSettings.tsx";


/** Un groupe ouvre son premier sous-menu. */
const firstScreen = (key: TextKey): TextKey => NAV.find((n) => n.key === key)?.children?.[0]?.key ?? key;

/** Écran affiché et ce qu'il montre : c'est ce que retiennent les boutons Précédent et Suivant. */
interface View {
  screen: TextKey;
  personId?: string;
  /** La fiche s'ouvre directement en mode Modifier (double-clic dans l'arbre). */
  edit?: boolean;
  sourceId?: string;
  /** Saisir un acte : un autre acte de la page de cette source ; `entry` rouvre une page vide. */
  otherAct?: boolean;
  entry?: number;
  /** La page vide s'ouvre sur « Recensement ». */
  census?: boolean;
  /** Foyer de recensement proposé par l'IA, à relire sur la page de saisie. */
  proposalId?: string;
  /** Foyer déjà enregistré, à modifier sur la même page. */
  householdKey?: string;
  /** Arbre ouvert depuis la fiche de cette personne : affichage complet, centré sur elle. */
  treePersonId?: string;
  /** Chronologie filtrée sur une personne ou un lieu. */
  chronoPersonId?: string;
  chronoPlaceId?: string;
  settingsTab?: SettingsTab;
  /** Individus : liste ciblée (une génération, un prénom…). */
  list?: ListQuery;
  /** Médias, recherches, lieux : filtre à l'ouverture ; lieu à montrer. */
  filter?: string;
  placeId?: string;
}

type ServerState = "checking" | "online" | "offline";

export function App() {
  return <AuthGate>{(user, signOut) => <MainWindow user={user} signOut={signOut} />}</AuthGate>;
}

function MainWindow({ user, signOut }: { user: User; signOut: () => void }) {
  // Navigation : chaque écran ouvert entre dans l'historique du navigateur, si
  // bien que Précédent / Suivant (boutons, touches Alt+flèches, souris) y reviennent.
  const [view, setView] = useState<View>(() => (history.state?.stemma as View | undefined) ?? { screen: "nav.home" });
  const position = useRef<{ index: number; last: number }>({ index: Number(history.state?.index ?? 0), last: Number(history.state?.index ?? 0) });
  const [, setMoves] = useState(0);
  const go = useCallback((next: View) => {
    const index = position.current.index + 1;
    position.current = { index, last: index };
    history.pushState({ stemma: next, index }, "");
    setView(next);
    setMoves((n) => n + 1);
  }, []);
  /** À la place de l'écran montré : Précédent revient à celui d'avant. */
  const goInPlace = useCallback((next: View) => {
    history.replaceState({ stemma: next, index: position.current.index }, "");
    setView(next);
  }, []);
  useEffect(() => {
    if (!history.state?.stemma) history.replaceState({ stemma: view, index: 0 }, "");
    const onPop = (e: PopStateEvent) => {
      const state = e.state as { stemma?: View; index?: number } | null;
      if (!state?.stemma) return;
      position.current = { ...position.current, index: Number(state.index ?? 0) };
      setView(state.stemma);
      setMoves((n) => n + 1);
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const canBack = position.current.index > 0;
  const canForward = position.current.index < position.current.last;
  const current = view.screen;
  const settingsTab = view.settingsTab;
  const [server, setServer] = useState<ServerState>("checking");
  // Changes after an import, so that the individuals list is read again.
  const [treeVersion, setTreeVersion] = useState(0);
  const canEdit = user.role !== "reader";
  /** Compte limité à une branche : ni lieux communs, ni contrôles à ignorer (voir isLimitedToBranch). */
  const canEditAll = canEdit && !user.branch;
  setLimitedToBranch(Boolean(user.branch));
  setCanContribute(user.contributes);
  const openPerson = (id: string, edit = false) => go({ screen: "nav.people", personId: id, edit });
  // Depuis une fiche, l'arbre s'ouvre en affichage complet, centré sur la personne ; par le menu, l'arbre part de l'individu principal.
  const openTree = (id: string) => go({ screen: "nav.tree", treePersonId: id });
  const openScreen = (key: TextKey) => go({ screen: firstScreen(key) });
  const openSource = (id: string) => go({ screen: "nav.sources", sourceId: id });
  const openAct = (sourceId?: string, otherAct?: boolean) => go({ screen: "nav.actEntry", sourceId, otherAct, entry: Date.now() });
  const openCensusProposal = (proposalId: string, sourceId?: string, otherAct?: boolean) => go({ screen: "nav.actEntry", sourceId, otherAct, proposalId, entry: Date.now() });
  setActOpener(canEditAll ? openAct : null);
  setHouseholdOpener(canEditAll ? (h) => go({ screen: "nav.actEntry", sourceId: h.sourceId ?? undefined, otherAct: h.other, householdKey: h.key, entry: Date.now() }) : null);
  const openPersonId = view.personId;
  const openSourceId = view.sourceId;
  const treePersonId = view.treePersonId;

  // Version installée sur le serveur ; si la page en cache est plus ancienne, on propose de la recharger.
  const [serverVersion, setServerVersion] = useState("");
  useEffect(() => {
    fetch(apiUrl("/api/health"))
      .then(async (r) => {
        setServer(r.ok ? "online" : "offline");
        if (r.ok) setServerVersion(String((await r.json()).version ?? ""));
      })
      .catch(() => setServer("offline"));
  }, []);
  const stalePage = serverVersion !== "" && serverVersion !== __APP_VERSION__;

  // Propositions de l'IA en attente : nombre affiché dans le menu, relu à chaque changement d'écran.
  const [pendingProposals, setPendingProposals] = useState(0);
  // Lot de propositions accepté ou refusé en arrière-plan : son avancement reste visible dans le menu.
  const batch = useProposalBatch();
  const [proposalsDecided, setProposalsDecided] = useState(0);
  useEffect(() => {
    if (!canEdit) return;
    api<unknown[]>("GET", "/api/proposals?status=pending").then((l) => setPendingProposals(l.length), () => setPendingProposals(0));
  }, [canEdit, current, proposalsDecided]);

  // Messages de la famille en attente ; ils restent sur le serveur, donc jamais dans l'application Windows.
  const [messages, setMessages] = useState(0);
  const [messagesDecided, setMessagesDecided] = useState(0);
  useEffect(() => {
    if (user.role !== "owner") return;
    api<{ pending: number }>("GET", "/api/contributions/count").then((r) => setMessages(r.pending), () => setMessages(0));
  }, [user.role, current, messagesDecided]);

  /** Application Windows : nombre de modifications à envoyer au serveur (null sur le serveur). */
  const [desktopPending, setDesktopPending] = useState<number | null>(null);
  useEffect(() => {
    if (!canEdit) return;
    readDesktopSync().then(
      (s) => {
        setDesktopPending(s && s.connected ? s.pending : s ? 0 : null);
        setLocalCopy(s?.mode === "server");
      },
      () => undefined,
    );
  }, [canEdit, current, treeVersion]);
  /** Application Windows reliée à un serveur : ici, c'est la copie de ce PC. */
  const [localCopy, setLocalCopy] = useState(false);
  // Pas encore relié, ou première copie en cours : c'est là que ça se passe.
  useEffect(() => {
    if (!canEdit) return;
    readDesktopSync().then((s) => s?.mode === "server" && !s.lastSyncAt && go({ screen: "nav.settings", settingsTab: "sync" }), () => undefined);
  }, []);

  const openSettings = (tab?: SettingsTab) => go({ screen: "nav.settings", settingsTab: tab });

  function screen() {
    switch (current) {
      case "nav.settings":
        return <SettingsScreen key={settingsTab ?? "default"} user={user} initialTab={settingsTab} onUserChanged={() => location.reload()} />;
      case "nav.people":
        return (
          <PeopleScreen
            key={treeVersion}
            onSelect={(id) => id !== openPersonId && go({ screen: "nav.people", personId: id, list: view.list })}
            list={view.list}
            onList={(list) => go({ screen: "nav.people", personId: openPersonId, list })}
            onImport={() => openScreen("nav.gedcom")}
            canEdit={canEdit}
            initialId={openPersonId}
            initialEdit={view.edit}
            onOpenSource={openSource}
            onOpenTree={openTree}
            onOpenChronology={(id) => go({ screen: "nav.chronology", chronoPersonId: id })}
          />
        );
      case "nav.gedcom":
        return (
          <GedcomScreen
            onDone={() => {
              setTreeVersion((v) => v + 1);
              openScreen("nav.people");
            }}
          />
        );
      case "nav.sources":
        return <SourcesScreen key={openSourceId ?? ""} initialId={openSourceId} canEdit={canEdit} onOpenPerson={openPerson} />;
      case "nav.census":
        return <CensusScreen key={`${treeVersion}-${view.filter ?? ""}`} initialYear={view.filter} canEnter={canEditAll} onOpenPerson={(id) => openPerson(id)} onOpenSource={openSource} onEnter={(sourceId) => go({ screen: "nav.actEntry", sourceId, census: true, entry: Date.now() })} onOpenProposals={() => openScreen("nav.proposals")} onCheck={(q) => openCensusProposal(q.id, q.sourceId ?? undefined, q.other)} />;
      case "nav.actEntry":
        if (!canEditAll) return null;
        return (
          <ActEntryScreen
            key={`${openSourceId ?? ""}-${view.otherAct ? 1 : 0}-${view.entry ?? ""}`}
            sourceId={openSourceId}
            other={view.otherAct}
            proposalId={view.proposalId}
            householdKey={view.householdKey}
            census={view.census}
            onDecided={() => setProposalsDecided((n) => n + 1)}
            onOpenProposals={() => openScreen("nav.proposals")}
            onOpenCensus={(q) => goInPlace({ screen: "nav.actEntry", sourceId: q.sourceId ?? undefined, otherAct: q.other, proposalId: q.id, entry: Date.now() })}
            onOpenAct={openAct}
            onOpenPerson={(id) => openPerson(id)}
            onOpenSource={openSource}
            onOpenHistory={() => openScreen("nav.revisions")}
            onClose={() => (canBack ? history.back() : openScreen("nav.sources"))}
            onChanged={() => setTreeVersion((v) => v + 1)}
          />
        );
      case "nav.calendar":
        return <CalendarTool />;
      case "nav.story":
        return <StoryScreen key={treeVersion} userId={user.id} canSave={canEditAll} onOpenPerson={(id) => openPerson(id)} onOpenSource={openSource} />;
      case "nav.givenNames":
        return <GivenNamesScreen key={treeVersion} onList={(list) => go({ screen: "nav.people", list })} />;
      case "nav.checks":
        return <ChecksScreen canEdit={canEditAll} onOpenPerson={openPerson} onOpenSource={openSource} onOpenCorrections={() => openScreen("nav.corrections")} />;
      case "nav.cleanup":
        return <CleanupScreen isOwner={user.role === "owner"} onOpenPerson={openPerson} onOpenSource={openSource} />;
      case "nav.home":
        return <DashboardScreen key={treeVersion} role={user.role} onNavigate={(screen, options) => go({ screen, ...options })} onOpenPerson={openPerson} />;
      case "nav.tree":
        return <TreeScreen key={`${treeVersion}-${treePersonId ?? ""}`} initialId={treePersonId} initialMode={treePersonId ? "full" : undefined} canEdit={canEdit} isOwner={user.role === "owner"} onOpenPerson={(id, edit) => openPerson(id, edit)} />;
      case "nav.chronology":
        return (
          <ChronologyScreen key={`${treeVersion}-${view.chronoPersonId ?? ""}-${view.chronoPlaceId ?? ""}`} initialPersonId={view.chronoPersonId} initialPlaceId={view.chronoPlaceId} canEdit={canEditAll} onOpenPerson={openPerson} onOpenSource={openSource} />
        );
      case "nav.research":
        return <ResearchScreen key={view.filter ?? ""} initialDepartment={view.filter} canEdit={canEdit} onOpenPerson={openPerson} />;
      case "nav.entourage":
        return <EntourageScreen key={treeVersion} onOpenPerson={openPerson} />;
      case "nav.roadmap":
        return <RoadmapScreen key={treeVersion} canReadLog={canEditAll} onOpenPerson={openPerson} />;
      case "nav.searchLog":
        return <SearchLogScreen key={treeVersion} own={canEditAll} onOpenPerson={openPerson} />;
      case "nav.media":
        return <MediaScreen key={view.filter ?? ""} initialUnused={view.filter === "unused"} canEdit={canEdit} isOwner={user.role === "owner"} onOpenPerson={(id) => openPerson(id)} onOpenSource={openSource} onOpenPlace={(placeId) => go({ screen: "nav.places", placeId })} />;
      case "nav.places":
        return (
          <Suspense fallback={<p className="hint">{t("common.loading")}</p>}>
            <PlacesScreen key={`${treeVersion}-${view.placeId ?? ""}-${view.filter ?? ""}`} initialPlaceId={view.placeId} initialUnplaced={view.filter === "unplaced"} canEdit={canEditAll} canAddImages={canEdit} onOpenPerson={(id) => openPerson(id)} onOpenChronology={(placeId) => go({ screen: "nav.chronology", chronoPlaceId: placeId })} />
          </Suspense>
        );
      case "nav.proposals":
        return <ProposalsScreen canEdit={canEdit} onOpenPerson={openPerson} onOpenSource={openSource} onOpenCensus={openCensusProposal} onDecided={() => setProposalsDecided((n) => n + 1)} />;
      case "nav.contributions":
        return user.role === "owner" ? <ContributionsScreen onOpenPerson={(id) => openPerson(id)} onOpenAccounts={() => openSettings("accounts")} onDecided={() => setMessagesDecided((n) => n + 1)} /> : null;
      case "nav.revisions":
        return <HistoryScreen canEdit={canEdit} onOpenPerson={openPerson} />;
      case "nav.corrections":
        return <CorrectionsScreen canEdit={canEdit} onOpenPerson={openPerson} onOpenChecks={() => openScreen("nav.checks")} />;
      default:
        return (
          <div className="card empty">
            <h2>{t(current)}</h2>
            <p>{t("home.soon")}</p>
          </div>
        );
    }
  }

  return (
    <div className="layout">
      <header className="topbar">
        <span className="history-buttons" role="group" aria-label={t("nav.history")}>
          <button className="icon-button" onClick={() => history.back()} disabled={!canBack} title={t("nav.back")} aria-label={t("nav.back")} aria-keyshortcuts="Alt+ArrowLeft">
            <IconArrowLeft size={18} />
          </button>
          <button className="icon-button" onClick={() => history.forward()} disabled={!canForward} title={t("nav.forward")} aria-label={t("nav.forward")} aria-keyshortcuts="Alt+ArrowRight">
            <IconArrowRight size={18} />
          </button>
        </span>
        <span className="brand">
          <span className="brand-mark">
            <IconBinaryTree size={18} />
          </span>
          {t("app.title")}
          <button className="app-version" onClick={() => openSettings("about")} title={t("app.versionTitle", { version: serverVersion || __APP_VERSION__ })}>
            {t("app.version", { version: serverVersion || __APP_VERSION__ })}
          </button>
        </span>
        <TreeSwitcher onManage={() => openSettings("trees")} />
        {stalePage && (
          <button className="stale-page" onClick={() => location.reload()}>
            {t("app.reload", { version: serverVersion })}
          </button>
        )}
        <span className="topbar-right">
          {/* La famille qui visite par un lien de partage n'est pas sollicitée. */}
          {user.kind !== "link" && (
            <a className="donate-link" href={DONATE_URL} target="_blank" rel="noopener" title={t("about.donate")} aria-label={t("about.donate")}>
              <IconHeart size={16} aria-hidden="true" /> <span className="topbar-label">{t("nav.donate")}</span>
            </a>
          )}
          <span className={`server server-${server}`}>
            {localCopy ? t("status.localCopy") : <>{t("status.server")} : {server === "checking" ? "…" : t(server === "online" ? "status.online" : "status.offline")}</>}
          </span>
          {/* Un lien de partage n'affiche pas le libellé choisi par le propriétaire (« pour qui »). */}
          <span className="user-chip" title={user.kind === "link" ? t("links.visitor") : user.displayName}>
            <IconUserCircle size={18} /> <span className="topbar-label">{user.kind === "link" ? t("links.visitor") : user.displayName}</span>
          </span>
          {/* Visite par lien : quitter la visite mène à l'écran de connexion, le bouton le dit en toutes lettres. */}
          {user.kind === "link" && <button className="secondary" onClick={signOut}>{t("links.signIn")}</button>}
          {user.kind !== "link" && !isWithoutPassword() && <button className="link" onClick={signOut} title={t("auth.logout")} aria-label={t("auth.logout")}>
            <IconLogout size={18} style={{ verticalAlign: -4 }} /> <span className="topbar-label">{t("auth.logout")}</span>
          </button>}
        </span>
      </header>
      {user.role === "owner" && (
        <div className="alerts">
          {!localCopy && !isWithoutPassword() && <OnlineAddressPrompt />}
          <BackupAlert onOpen={() => openSettings("backups")} />
          <StorageAlert onOpen={() => openSettings("storage")} />
          {!localCopy && !isWithoutPassword() && <ResetKeyReminder user={user} onOpen={() => openSettings("security")} />}
        </div>
      )}
      <Sidebar
        current={current === "nav.actEntry" ? (view.census || view.proposalId || view.householdKey ? "nav.census" : "nav.sources") : current}
        canEdit={canEdit}
        hidden={[
          ...(user.role === "owner" && desktopPending === null ? [] : ["nav.contributions" as const]),
          ...(user.branch ? (["nav.revisions", "nav.cleanup", "nav.gedcom", ...(user.ai ? [] : ["nav.proposals" as const, "nav.searchLog" as const])] as const) : []),
        ]}
        messages={messages > 0 ? { text: String(messages), label: t("contributions.pendingCount", { count: messages }) } : null}
        proposals={
          batch && !batch.finished
            ? { text: `${batch.done}/${batch.total}`, label: t("proposals.progress", { done: batch.done, total: batch.total }), working: true }
            : pendingProposals > 0
              ? { text: String(pendingProposals), label: t("proposals.pendingCount", { count: pendingProposals }) }
              : null
        }
        desktopPending={desktopPending}
        onOpen={openScreen}
        onOpenSettings={openSettings}
      />
      <main className="content">
        {user.branch && current === "nav.home" && <p className="notice branch-notice">{t(canEdit ? "branch.noticeEditor" : "branch.notice")}</p>}
        {user.contributes && current === "nav.home" && (
          <div className="notice contribute-notice">
            <span>{t("contribute.notice")}</span> <KnowSomething />
          </div>
        )}
        {screen()}
      </main>
      <HoverCard />
    </div>
  );
}
