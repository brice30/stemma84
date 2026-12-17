/**
 * Main window layout, inspired by Heredis: navigation on the left, the
 * current screen in the middle. Everything is behind AuthGate: nothing is
 * shown before signing in. The screens themselves come in the next steps.
 */
import { useEffect, useState } from "react";
import { t, type TextKey } from "./i18n.ts";
import type { User } from "./api.ts";
import { AuthGate } from "./auth/AuthGate.tsx";
import { BackupAlert } from "./settings/BackupSettings.tsx";
import { SettingsScreen, type SettingsTab } from "./settings/SettingsScreen.tsx";

const NAV: TextKey[] = [
  "nav.people",
  "nav.tree",
  "nav.sources",
  "nav.media",
  "nav.places",
  "nav.research",
  "nav.corrections",
  "nav.gedcom",
];

type ServerState = "checking" | "online" | "offline";

export function App() {
  return <AuthGate>{(user, signOut) => <MainWindow user={user} signOut={signOut} />}</AuthGate>;
}

function MainWindow({ user, signOut }: { user: User; signOut: () => void }) {
  const [current, setCurrent] = useState<TextKey>("nav.people");
  const [settingsTab, setSettingsTab] = useState<SettingsTab | undefined>();
  const [server, setServer] = useState<ServerState>("checking");

  useEffect(() => {
    fetch("/api/health")
      .then((r) => setServer(r.ok ? "online" : "offline"))
      .catch(() => setServer("offline"));
  }, []);

  const openSettings = (tab?: SettingsTab) => {
    setSettingsTab(tab);
    setCurrent("nav.settings");
  };

  return (
    <div className="layout">
      <header className="topbar">
        <strong>{t("app.title")}</strong>
        <span className="topbar-right">
          <span className={`server server-${server}`}>
            {t("status.server")} : {server === "checking" ? "…" : t(server === "online" ? "status.online" : "status.offline")}
          </span>
          <span>{user.displayName}</span>
          <button className="link" onClick={signOut}>
            {t("auth.logout")}
          </button>
        </span>
      </header>
      {user.role === "owner" && <BackupAlert onOpen={() => openSettings("backups")} />}
      <nav className="sidebar">
        {NAV.map((key) => (
          <button key={key} className={key === current ? "active" : ""} onClick={() => setCurrent(key)}>
            {t(key)}
          </button>
        ))}
        <button className={`sidebar-bottom ${current === "nav.settings" ? "active" : ""}`} onClick={() => openSettings()}>
          {t("nav.settings")}
        </button>
      </nav>
      <main className="content">
        {current === "nav.settings" ? (
          <SettingsScreen key={settingsTab ?? "default"} user={user} initialTab={settingsTab} onUserChanged={() => location.reload()} />
        ) : (
          <>
            <h1>{t(current)}</h1>
            <p>{t("home.empty")}</p>
          </>
        )}
      </main>
    </div>
  );
}
