/**
 * Settings: backups, accounts and activity for the owner, security and devices for everyone (a share link: display only).
 * Dictionnaires (prénoms, professions, dépôts d'archives) : propriétaire et éditeurs.
 */
import { useState } from "react";
import { isWithoutPassword, type User } from "../api.ts";
import { t, type TextKey } from "../i18n.ts";
import { AccountsSettings } from "./AccountsSettings.tsx";
import { BackupSettings } from "./BackupSettings.tsx";
import { StorageSettings } from "./StorageSettings.tsx";
import { TokensSettings } from "./TokensSettings.tsx";
import { ConnectorSettings } from "./ConnectorSettings.tsx";
import { AiGuide } from "./AiGuide.tsx";
import { DisplaySettings } from "./DisplaySettings.tsx";
import { ActivitySettings, DevicesSettings, SecuritySettings } from "./SecuritySettings.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { SyncSettings } from "./SyncSettings.tsx";
import { DictionariesSettings } from "./DictionariesSettings.tsx";
import { TreesSettings } from "./TreesSettings.tsx";
import { AboutSettings } from "./AboutSettings.tsx";
import { CountrySettings } from "./CountrySettings.tsx";

export type SettingsTab = "backups" | "storage" | "sync" | "accounts" | "tokens" | "dictionaries" | "places" | "security" | "devices" | "activity" | "display" | "trees" | "about";

export function SettingsScreen({ user, initialTab, onUserChanged }: { user: User; initialTab?: SettingsTab; onUserChanged: () => void }) {
  const owner = user.role === "owner";
  // Un lien de partage n'a ni mot de passe ni appareils à gérer.
  const all: SettingsTab[] = owner
    ? ["backups", "storage", "trees", "sync", "accounts", "tokens", "dictionaries", "places", "display", "security", "devices", "activity", "about"]
    : user.kind === "link"
      ? ["display", "about"]
      : user.role === "editor"
        ? ["display", ...(user.branch ? [] : (["dictionaries", "sync"] as const)), ...(user.ai ? (["tokens"] as const) : []), "security", "devices", "about"]
        : ["display", "security", "devices", "about"];
  // Application Windows seule : pas de mot de passe, donc rien à y régler.
  const tabs = isWithoutPassword() ? all.filter((name) => name !== "security" && name !== "devices") : all;
  const [tab, setTab] = useState<SettingsTab>(initialTab && tabs.includes(initialTab) ? initialTab : tabs[0]!);
  return (
    <>
      <h1>
        {t("settings.title")} <HelpButton key={tab} topic={`settings.${tab}`} />
      </h1>
      <div className="tabs" role="tablist">
        {tabs.map((name) => (
          <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>
            {t(`settings.${name}` as TextKey)}
          </button>
        ))}
      </div>
      {tab === "backups" && <BackupSettings />}
      {tab === "storage" && <StorageSettings />}
      {tab === "trees" && <TreesSettings />}
      {tab === "about" && <AboutSettings />}
      {tab === "sync" && <SyncSettings user={user} />}
      {tab === "accounts" && <AccountsSettings />}
      {tab === "tokens" && (
        <>
          <AiGuide />
          <ConnectorSettings />
          <TokensSettings />
        </>
      )}
      {tab === "display" && <DisplaySettings />}
      {tab === "dictionaries" && <DictionariesSettings />}
      {tab === "places" && <CountrySettings />}
      {tab === "security" && <SecuritySettings user={user} onChanged={onUserChanged} />}
      {tab === "devices" && <DevicesSettings />}
      {tab === "activity" && <ActivitySettings />}
    </>
  );
}
