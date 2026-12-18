/**
 * Main window, inspired by Heredis: navigation on the left, the current
 * screen in the middle. Everything is behind AuthGate: nothing is shown
 * before signing in. Style: "clair et moderne" (see styles.css).
 */
import { useEffect, useState, type ComponentType } from "react";
import {
  IconBinaryTree,
  IconBooks,
  IconHome,
  IconChecklist,
  IconFileImport,
  IconLogout,
  IconMapPin,
  IconPhoto,
  IconSettings,
  IconSitemap,
  IconTool,
  IconUserCircle,
  IconUsers,
  IconZoomQuestion,
} from "@tabler/icons-react";
import { t, type TextKey } from "./i18n.ts";
import type { User } from "./api.ts";
import { AuthGate } from "./auth/AuthGate.tsx";
import { BackupAlert } from "./settings/BackupSettings.tsx";
import { SettingsScreen, type SettingsTab } from "./settings/SettingsScreen.tsx";
import { PeopleScreen } from "./people/PeopleScreen.tsx";
import { GedcomScreen } from "./gedcom/GedcomScreen.tsx";
import { CalendarTool } from "./tools/CalendarTool.tsx";
import { SourcesScreen } from "./sources/SourcesScreen.tsx";
import { CorrectionsScreen } from "./research/CorrectionsScreen.tsx";
import { ResearchScreen } from "./research/ResearchScreen.tsx";
import { TreeScreen } from "./tree/TreeScreen.tsx";
import { DashboardScreen } from "./dashboard/DashboardScreen.tsx";

type IconType = ComponentType<{ size?: number; stroke?: number; className?: string }>;

const NAV: [TextKey, IconType][] = [
  ["nav.home", IconHome],
  ["nav.people", IconUsers],
  ["nav.tree", IconSitemap],
  ["nav.sources", IconBooks],
  ["nav.media", IconPhoto],
  ["nav.places", IconMapPin],
  ["nav.research", IconZoomQuestion],
  ["nav.corrections", IconChecklist],
  ["nav.gedcom", IconFileImport],
  ["nav.tools", IconTool],
];

type ServerState = "checking" | "online" | "offline";

export function App() {
  return <AuthGate>{(user, signOut) => <MainWindow user={user} signOut={signOut} />}</AuthGate>;
}

function MainWindow({ user, signOut }: { user: User; signOut: () => void }) {
  const [current, setCurrent] = useState<TextKey>("nav.home");
  const [settingsTab, setSettingsTab] = useState<SettingsTab | undefined>();
  const [server, setServer] = useState<ServerState>("checking");
  // Changes after an import, so that the individuals list is read again.
  const [treeVersion, setTreeVersion] = useState(0);
  // A person or a source opened from another screen.
  const [openPersonId, setOpenPersonId] = useState<string | undefined>();
  const [openSourceId, setOpenSourceId] = useState<string | undefined>();
  const canEdit = user.role !== "reader";
  const openPerson = (id: string) => {
    setOpenPersonId(id);
    setCurrent("nav.people");
  };
  // Personne au centre de l'arbre quand on l'ouvre depuis une fiche ; par le menu, l'arbre part de l'individu principal.
  const [treePersonId, setTreePersonId] = useState<string | undefined>();
  const openTree = (id: string) => {
    setTreePersonId(id);
    setCurrent("nav.tree");
  };
  const openScreen = (key: TextKey) => {
    if (key === "nav.tree") setTreePersonId(undefined);
    setCurrent(key);
  };
  const openSource = (id: string) => {
    setOpenSourceId(id);
    setCurrent("nav.sources");
  };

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

  const openSettings = (tab?: SettingsTab) => {
    setSettingsTab(tab);
    setCurrent("nav.settings");
  };

  function screen() {
    switch (current) {
      case "nav.settings":
        return <SettingsScreen key={settingsTab ?? "default"} user={user} initialTab={settingsTab} onUserChanged={() => location.reload()} />;
      case "nav.people":
        return (
          <PeopleScreen
            key={`${treeVersion}-${openPersonId ?? ""}`}
            onImport={() => setCurrent("nav.gedcom")}
            canEdit={canEdit}
            initialId={openPersonId}
            onOpenSource={openSource}
            onOpenTree={openTree}
          />
        );
      case "nav.gedcom":
        return (
          <GedcomScreen
            onDone={() => {
              setTreeVersion((v) => v + 1);
              setCurrent("nav.people");
            }}
          />
        );
      case "nav.sources":
        return <SourcesScreen key={openSourceId ?? ""} initialId={openSourceId} canEdit={canEdit} onOpenPerson={openPerson} />;
      case "nav.tools":
        return <CalendarTool />;
      case "nav.home":
        return <DashboardScreen key={treeVersion} role={user.role} onNavigate={openScreen} onOpenPerson={openPerson} />;
      case "nav.tree":
        return <TreeScreen key={`${treeVersion}-${treePersonId ?? ""}`} initialId={treePersonId} canEdit={canEdit} isOwner={user.role === "owner"} onOpenPerson={openPerson} />;
      case "nav.research":
        return <ResearchScreen canEdit={canEdit} onOpenPerson={openPerson} />;
      case "nav.corrections":
        return <CorrectionsScreen canEdit={canEdit} onOpenPerson={openPerson} />;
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
          <span className="user-chip" title={user.displayName}>
            <IconUserCircle size={18} /> <span className="topbar-label">{user.displayName}</span>
          </span>
          <button className="link" onClick={signOut} title={t("auth.logout")} aria-label={t("auth.logout")}>
            <IconLogout size={18} style={{ verticalAlign: -4 }} /> <span className="topbar-label">{t("auth.logout")}</span>
          </button>
        </span>
      </header>
      {user.role === "owner" && <BackupAlert onOpen={() => openSettings("backups")} />}
      <nav className="sidebar">
        {NAV.map(([key, Icon]) => (
          <button key={key} className={key === current ? "active" : ""} onClick={() => openScreen(key)}>
            <Icon size={19} stroke={1.75} className="icon" /> {t(key)}
          </button>
        ))}
        <button className={`sidebar-bottom ${current === "nav.settings" ? "active" : ""}`} onClick={() => openSettings()}>
          <IconSettings size={19} stroke={1.75} className="icon" /> {t("nav.settings")}
        </button>
      </nav>
      <main className="content">{screen()}</main>
    </div>
  );
}
