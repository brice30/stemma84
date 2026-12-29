/**
 * Réglages → Accès de l'IA : comment brancher Claude, étape par étape.
 *
 * Les textes à copier sont déjà remplis avec l'adresse de ce serveur et, juste
 * après la création d'un jeton, avec le jeton lui-même : il n'y a plus qu'à les
 * copier-coller. Deux façons de faire, selon l'onglet de l'application Claude :
 * « Discussion » (Claude Desktop, par le relais mcp-remote) ou « Code »
 * (Claude Code, par un fichier .mcp.json dans le dossier de travail).
 */
import { apiUrl } from "../treeBase.ts";
import { useState } from "react";
import { IconCopy, IconCheck } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { RichText } from "../help/HelpButton.tsx";

const PLACEHOLDER = "stemma84_VOTRE_JETON";

/** Bloc de texte à copier, avec son bouton. */
export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="copy-block">
      <pre aria-label={label}>{text}</pre>
      <button type="button" className="secondary" onClick={() => void copy()}>
        {copied ? <IconCheck size={15} /> : <IconCopy size={15} />} {copied ? t("accounts.copied") : t("accounts.copy")}
      </button>
    </div>
  );
}

/** Configuration de Claude Desktop (onglet Discussion). */
export function desktopConfig(url: string, token: string): string {
  // mcp-remote refuse une adresse http:// (hors de la machine elle-même) sans --allow-http.
  const args = ["-y", "mcp-remote", url, ...(url.startsWith("http://") ? ["--allow-http"] : []), "--header", "Authorization:${STEMMA84_AUTH}"];
  return JSON.stringify(
    { mcpServers: { stemma84: { command: "npx", args, env: { STEMMA84_AUTH: `Bearer ${token}` } } } },
    null,
    2,
  );
}

/** Fichier .mcp.json de Claude Code (onglet Code). */
export function codeConfig(url: string, token: string): string {
  return JSON.stringify({ mcpServers: { stemma84: { type: "http", url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2);
}

export function McpGuide({ token }: { token: string | null }) {
  const [tab, setTab] = useState<"chat" | "code">("chat");
  const url = `${location.origin}${apiUrl("/api/mcp")}`;
  const value = token ?? PLACEHOLDER;
  return (
    <section className="mcp-guide" aria-labelledby="mcp-guide-title">
      <h3 id="mcp-guide-title">{t("mcp.title")}</h3>
      <RichText text={t("mcp.intro", { url })} />
      {token ? <p className="notice">{t("mcp.filled")}</p> : <p className="hint">{t("mcp.placeholder", { placeholder: PLACEHOLDER })}</p>}
      <div className="tabs" role="tablist">
        {(["chat", "code"] as const).map((name) => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>
            {t(`mcp.tab.${name}`)}
          </button>
        ))}
      </div>
      {tab === "chat" ? (
        <div className="mcp-steps">
          <RichText text={t("mcp.chat.before")} />
          <CopyBlock text={desktopConfig(url, value)} label="claude_desktop_config.json" />
          <RichText text={t("mcp.chat.after")} />
        </div>
      ) : (
        <div className="mcp-steps">
          <RichText text={t("mcp.code.before")} />
          <CopyBlock text={codeConfig(url, value)} label=".mcp.json" />
          <RichText text={t("mcp.code.after")} />
        </div>
      )}
      <RichText text={t("mcp.trouble")} />
    </section>
  );
}
