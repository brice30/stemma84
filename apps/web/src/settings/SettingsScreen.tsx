/** Settings: backups and activity for the owner, security and devices for everyone. */
import { useState } from "react";
import type { User } from "../api.ts";
import { t, type TextKey } from "../i18n.ts";
import { BackupSettings } from "./BackupSettings.tsx";
import { DisplaySettings } from "./DisplaySettings.tsx";
import { ActivitySettings, DevicesSettings, SecuritySettings } from "./SecuritySettings.tsx";

export type SettingsTab = "backups" | "security" | "devices" | "activity" | "display";

export function SettingsScreen({ user, initialTab, onUserChanged }: { user: User; initialTab?: SettingsTab; onUserChanged: () => void }) {
  const owner = user.role === "owner";
  const tabs: SettingsTab[] = owner ? ["backups", "display", "security", "devices", "activity"] : ["display", "security", "devices"];
  const [tab, setTab] = useState<SettingsTab>(initialTab && tabs.includes(initialTab) ? initialTab : tabs[0]!);
  return (
    <>
      <h1>{t("settings.title")}</h1>
      <div className="tabs" role="tablist">
        {tabs.map((name) => (
          <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>
            {t(`settings.${name}` as TextKey)}
          </button>
        ))}
      </div>
      {tab === "backups" && <BackupSettings />}
      {tab === "display" && <DisplaySettings />}
      {tab === "security" && <SecuritySettings user={user} onChanged={onUserChanged} />}
      {tab === "devices" && <DevicesSettings />}
      {tab === "activity" && <ActivitySettings />}
    </>
  );
}
