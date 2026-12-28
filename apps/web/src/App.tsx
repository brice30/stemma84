/**
 * Main window, inspired by Heredis: navigation on the left, the current
 * screen in the middle. Everything is behind AuthGate: nothing is shown
 * before signing in. Style: "clair et moderne" (see styles.css).
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBinaryTree,
  IconEraser,
  IconCalendarEvent,
  IconListCheck,
  IconSignature,
  IconShieldCheck,
  IconBooks,
  IconHome,
  IconChecklist,
  IconFileImport,
  IconLogout,
  IconMapPin,
  IconPhoto,
  IconRobot,
  IconSettings,
  IconSitemap,
  IconTool,
  IconUserCircle,
  IconUsers,
  IconZoomQuestion,
  IconRefresh,
  IconHistory,
  IconTimeline,
} from "@tabler/icons-react";
import { t, type TextKey } from "./i18n.ts";
import type { User } from "./api.ts";
import { AuthGate } from "./auth/AuthGate.tsx";
import { BackupAlert } from "./settings/BackupSettings.tsx";
import { SettingsScreen, type SettingsTab } from "./settings/SettingsScreen.tsx";
import { PeopleScreen } from "./people/PeopleScreen.tsx";
import { GedcomScreen } from "./gedcom/GedcomScreen.tsx";
// L'écran Lieux (et Leaflet) n'est chargé qu'à la première ouverture.
const PlacesScreen = lazy(() => import("./places/PlacesScreen.tsx").then((m) => ({ default: m.PlacesScreen })));
import { CalendarTool } from "./tools/CalendarTool.tsx";
import { SourcesScreen } from "./sources/SourcesScreen.tsx";
import { CorrectionsScreen } from "./research/CorrectionsScreen.tsx";
import { ResearchScreen } from "./research/ResearchScreen.tsx";
import { TreeScreen } from "./tree/TreeScreen.tsx";
import { DashboardScreen } from "./dashboard/DashboardScreen.tsx";
import { MediaScreen } from "./media/MediaScreen.tsx";
import { ChecksScreen } from "./tools/ChecksScreen.tsx";
import { GivenNamesScreen } from "./tools/GivenNamesScreen.tsx";
import { CleanupScreen } from "./tools/CleanupScreen.tsx";
import { ProposalsScreen } from "./research/ProposalsScreen.tsx";
import { HistoryScreen } from "./research/HistoryScreen.tsx";
import { ChronologyScreen } from "./tree/ChronologyScreen.tsx";
import { useProposalBatch } from "./research/proposalBatch.ts";
import { api } from "./api.ts";
import { HoverCard } from "./people/HoverCard.tsx";
import type { ListQuery } from "./people/peopleLists.ts";
import { readDesktopSync } from "./settings/SyncSettings.tsx";

type IconType = ComponentType<{ size?: number; stroke?: number; className?: string }>;

/** Menu de gauche : une entrée simple, ou un groupe et ses sous-menus. */
type NavEntry = { key: TextKey; icon: IconType; children?: { key: TextKey; icon: IconType }[] };
const NAV: NavEntry[] = [
  { key: "nav.home", icon: IconHome },
  { key: "nav.people", icon: IconUsers },
  { key: "nav.tree", icon: IconSitemap },
  { key: "nav.chronology", icon: IconTimeline },
  { key: "nav.sources", icon: IconBooks },
  { key: "nav.media", icon: IconPhoto },
  { key: "nav.places", icon: IconMapPin },
  {
    key: "nav.followUp",
    icon: IconListCheck,
    children: [
      { key: "nav.research", icon: IconZoomQuestion },
      { key: "nav.corrections", icon: IconChecklist },
      { key: "nav.proposals", icon: IconRobot },
      { key: "nav.revisions", icon: IconHistory },
    ],
  },
  {
    key: "nav.tools",
    icon: IconTool,
    children: [
      { key: "nav.checks", icon: IconShieldCheck },
      { key: "nav.cleanup", icon: IconEraser },
      { key: "nav.gedcom", icon: IconFileImport },
      { key: "nav.givenNames", icon: IconSignature },
      { key: "nav.calendar", icon: IconCalendarEvent },
    ],
  },
];
/** Un groupe ouvre son premier sous-menu. */
const firstScreen = (key: TextKey): TextKey => NAV.find((n) => n.key === key)?.children?.[0]?.key ?? key;

/** Écran affiché et ce qu'il montre : c'est ce que retiennent les boutons Précédent et Suivant. */
interface View {
  screen: TextKey;
  personId?: string;
  /** La fiche s'ouvre directement en mode Modifier (double-clic dans l'arbre). */
  edit?: boolean;
  sourceId?: string;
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
  const openPerson = (id: string, edit = false) => go({ screen: "nav.people", personId: id, edit });
  // Personne au centre de l'arbre quand on l'ouvre depuis une fiche ; par le menu, l'arbre part de l'individu principal.
  const openTree = (id: string) => go({ screen: "nav.tree", treePersonId: id });
  const openScreen = (key: TextKey) => go({ screen: firstScreen(key) });
  const openSource = (id: string) => go({ screen: "nav.sources", sourceId: id });
  const openPersonId = view.personId;
  const openSourceId = view.sourceId;
  const treePersonId = view.treePersonId;

  // Version installée sur le serveur ; si la page en cache est plus ancienne, on propose de la recharger.
  const [serverVersion, setServerVersion] = useState("");
  useEffect(() => {
    fetch("/api/health")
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

  /** Application Windows : nombre de modifications à envoyer au serveur (null sur le serveur). */
  const [desktopPending, setDesktopPending] = useState<number | null>(null);
  useEffect(() => {
    if (!canEdit) return;
    readDesktopSync().then((s) => setDesktopPending(s && s.connected ? s.pending : s ? 0 : null), () => undefined);
  }, [canEdit, current, treeVersion]);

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
      case "nav.calendar":
        return <CalendarTool />;
      case "nav.givenNames":
        return <GivenNamesScreen key={treeVersion} onList={(list) => go({ screen: "nav.people", list })} />;
      case "nav.checks":
        return <ChecksScreen canEdit={canEdit} onOpenPerson={openPerson} onOpenCorrections={() => openScreen("nav.corrections")} />;
      case "nav.cleanup":
        return <CleanupScreen isOwner={user.role === "owner"} onOpenSource={openSource} />;
      case "nav.home":
        return <DashboardScreen key={treeVersion} role={user.role} onNavigate={(screen, options) => go({ screen, ...options })} onOpenPerson={openPerson} />;
      case "nav.tree":
        return <TreeScreen key={`${treeVersion}-${treePersonId ?? ""}`} initialId={treePersonId} canEdit={canEdit} isOwner={user.role === "owner"} onOpenPerson={(id, edit) => openPerson(id, edit)} />;
      case "nav.chronology":
        return (
          <ChronologyScreen key={`${treeVersion}-${view.chronoPersonId ?? ""}-${view.chronoPlaceId ?? ""}`} initialPersonId={view.chronoPersonId} initialPlaceId={view.chronoPlaceId} onOpenPerson={openPerson} onOpenSource={openSource} />
        );
      case "nav.research":
        return <ResearchScreen key={view.filter ?? ""} initialDepartment={view.filter} canEdit={canEdit} onOpenPerson={openPerson} />;
      case "nav.media":
        return <MediaScreen key={view.filter ?? ""} initialUnused={view.filter === "unused"} canEdit={canEdit} isOwner={user.role === "owner"} onOpenPerson={(id) => openPerson(id)} onOpenSource={openSource} />;
      case "nav.places":
        return (
          <Suspense fallback={<p className="hint">{t("common.loading")}</p>}>
            <PlacesScreen key={`${treeVersion}-${view.placeId ?? ""}-${view.filter ?? ""}`} initialPlaceId={view.placeId} initialUnplaced={view.filter === "unplaced"} canEdit={canEdit} onOpenPerson={(id) => openPerson(id)} onOpenChronology={(placeId) => go({ screen: "nav.chronology", chronoPlaceId: placeId })} />
          </Suspense>
        );
      case "nav.proposals":
        return <ProposalsScreen canEdit={canEdit} onOpenPerson={openPerson} onDecided={() => setProposalsDecided((n) => n + 1)} />;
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
          <span className="app-version" title={t("app.versionTitle", { version: serverVersion || __APP_VERSION__ })}>
            {t("app.version", { version: serverVersion || __APP_VERSION__ })}
          </span>
        </span>
        {stalePage && (
          <button className="stale-page" onClick={() => location.reload()}>
            {t("app.reload", { version: serverVersion })}
          </button>
        )}
        <span className="topbar-right">
          <span className={`server server-${server}`}>
            {t("status.server")} : {server === "checking" ? "…" : t(server === "online" ? "status.online" : "status.offline")}
          </span>
          {/* Un lien de partage n'affiche pas le libellé choisi par le propriétaire (« pour qui »). */}
          <span className="user-chip" title={user.kind === "link" ? t("links.visitor") : user.displayName}>
            <IconUserCircle size={18} /> <span className="topbar-label">{user.kind === "link" ? t("links.visitor") : user.displayName}</span>
          </span>
          <button className="link" onClick={signOut} title={t("auth.logout")} aria-label={t("auth.logout")}>
            <IconLogout size={18} style={{ verticalAlign: -4 }} /> <span className="topbar-label">{t("auth.logout")}</span>
          </button>
        </span>
      </header>
      {user.role === "owner" && <BackupAlert onOpen={() => openSettings("backups")} />}
      <nav className="sidebar">
        {NAV.map(({ key, icon: Icon, children }) =>
          children ? (
            <div key={key} className="nav-group" role="group" aria-label={t(key)}>
              <span className="nav-group-title">
                <Icon size={19} stroke={1.75} className="icon" aria-hidden="true" /> {t(key)}
              </span>
              {children
                .filter(({ key: child }) => !["nav.proposals", "nav.revisions", "nav.cleanup"].includes(child) || canEdit)
                .map(({ key: child, icon: ChildIcon }) => (
                  <button key={child} className={`nav-sub${child === current ? " active" : ""}`} onClick={() => openScreen(child)} aria-current={child === current ? "page" : undefined}>
                    <ChildIcon size={17} stroke={1.75} className="icon" /> {t(child)}
                    {child === "nav.proposals" && batch && !batch.finished ? (
                      <span className="nav-count working" title={t("proposals.progress", { done: batch.done, total: batch.total })} aria-label={t("proposals.progress", { done: batch.done, total: batch.total })}>
                        {batch.done}/{batch.total}
                      </span>
                    ) : child === "nav.proposals" && pendingProposals > 0 && (
                      <span className="nav-count" aria-label={t("proposals.pendingCount", { count: pendingProposals })}>
                        {pendingProposals}
                      </span>
                    )}
                  </button>
                ))}
            </div>
          ) : (
            <button key={key} className={key === current ? "active" : ""} onClick={() => openScreen(key)} aria-current={key === current ? "page" : undefined}>
              <Icon size={19} stroke={1.75} className="icon" /> {t(key)}
            </button>
          ),
        )}
        {desktopPending !== null && (
          <button className="sidebar-bottom" onClick={() => openSettings("sync")}>
            <IconRefresh size={19} stroke={1.75} className="icon" /> {t("nav.sync")}
            {desktopPending > 0 && (
              <span className="nav-count" aria-label={t("sync.pendingCount", { count: desktopPending })}>
                {desktopPending}
              </span>
            )}
          </button>
        )}
        <button className={`sidebar-bottom ${current === "nav.settings" ? "active" : ""}`} onClick={() => openSettings()}>
          <IconSettings size={19} stroke={1.75} className="icon" /> {t("nav.settings")}
        </button>
      </nav>
      <main className="content">{screen()}</main>
      <HoverCard />
    </div>
  );
}
