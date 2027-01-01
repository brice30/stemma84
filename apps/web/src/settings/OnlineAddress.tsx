/**
 * Adresse publique du site (propriétaire du premier arbre ; apps/server/src/online.ts).
 *
 * Le navigateur est le seul à connaître la vraie adresse https : quand le propriétaire ouvre
 * l'arbre par une adresse que le serveur ne connaît pas encore, un bandeau la lui fait confirmer.
 */
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

interface Online {
  /** Réglée par les variables du conteneur : rien à demander. */
  managed: boolean;
  /** Adresse donnée par STEMMA_PUBLIC_URL : seul le proxy reste à confirmer, et seulement à cette adresse. */
  fixed: boolean;
  publicUrl: string | null;
  ignored: string | null;
  proxyChanged: boolean;
}

export function OnlineAddressPrompt() {
  const [online, setOnline] = useState<Online | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const here = location.origin;
  useEffect(() => {
    if (location.protocol === "https:") api<Online>("GET", "/api/online").then(setOnline, () => {});
  }, []);
  if (!online || online.managed || online.ignored === here || (online.publicUrl === here && !online.proxyChanged) || (online.fixed && online.publicUrl !== here)) return null;

  const answer = async (body: { url: string } | { ignore: string }) => {
    setBusy(true);
    setError("");
    try {
      await api("PUT", "/api/online", body);
      // Le serveur demande maintenant la double authentification : la page repart de là.
      if ("url" in body) location.reload();
      else setOnline(null);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <div className="alert info online-prompt" role="status">
      <span>
        {t("online.question")} <strong>{here}</strong>
        <br />
        <small>{t("online.why")}</small>
        {error && <span className="error"> {error}</span>}
      </span>
      <span className="form-buttons">
        <button className="primary" disabled={busy} onClick={() => void answer({ url: here })}>
          {t("online.yes")}
        </button>
        <button className="secondary" disabled={busy} onClick={() => void answer({ ignore: here })}>
          {t("online.no")}
        </button>
      </span>
    </div>
  );
}

/** Dans Réglages → Accès de l'IA : l'adresse confirmée, et de quoi l'oublier. */
export function ConfirmedAddress({ onChanged }: { onChanged: () => void }) {
  const [online, setOnline] = useState<Online | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Online>("GET", "/api/online").then(setOnline, () => {});
  }, []);
  if (!online?.publicUrl || online.managed || online.fixed) return null;
  const forget = async () => {
    if (!confirm(t("online.forgetConfirm"))) return;
    try {
      await api("DELETE", "/api/online");
      setOnline(null);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <p className="hint">
      {t("online.confirmed", { url: online.publicUrl })}{" "}
      <button className="link" onClick={() => void forget()}>
        {t("online.forget")}
      </button>
      {error && <span className="error"> {error}</span>}
    </p>
  );
}
