/**
 * Réglages → Pays : comme les pays qu'on coche dans Heredis. Les communes de France
 * sont livrées ; on télécharge ici les villes et villages d'autres pays (Algérie,
 * Italie, Belgique…), proposés ensuite pendant la saisie d'un lieu. Source :
 * GeoNames (CC BY 4.0). Il faut Internet le temps du téléchargement, plus ensuite.
 */
import { useEffect, useState } from "react";
import { IconDownload, IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, t } from "../i18n.ts";

interface Installed {
  code: string;
  name: string;
  places: number;
  downloadedAt: string;
}

export function CountrySettings() {
  const [data, setData] = useState<{ installed: Installed[]; available: { code: string; name: string }[] } | null>(null);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = () =>
    api<NonNullable<typeof data>>("GET", "/api/places/countries")
      .then(setData)
      .catch((e) => setError(errorText(e)));
  useEffect(() => {
    void load();
  }, []);

  const download = async (code: string) => {
    setBusy(code);
    setError("");
    try {
      await api("POST", `/api/places/countries/${code}`);
      setChoice("");
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const remove = async (c: Installed) => {
    if (!confirm(t("countries.removeConfirm", { name: c.name }))) return;
    setError("");
    try {
      await api("DELETE", `/api/places/countries/${c.code}`);
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (!data) return <p className="hint">{error || t("common.loading")}</p>;
  const installed = new Set(data.installed.map((c) => c.code));
  return (
    <div className="card stack">
      <h2>{t("countries.title")}</h2>
      <p className="hint">{t("countries.hint")}</p>
      <p>{t("countries.france")}</p>
      {data.installed.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>{t("countries.country")}</th>
              <th className="num">{t("countries.places")}</th>
              <th>{t("countries.downloadedAt")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.installed.map((c) => (
              <tr key={c.code}>
                <td>
                  <strong>{c.name}</strong>
                </td>
                <td className="num">{c.places.toLocaleString()}</td>
                <td>{dateText(c.downloadedAt.slice(0, 10))}</td>
                <td className="narrow">
                  <button type="button" className="secondary" disabled={busy !== null} onClick={() => void download(c.code)} title={t("countries.refresh")}>
                    <IconDownload size={15} /> {busy === c.code ? t("countries.downloading") : t("countries.refresh")}
                  </button>
                  <button type="button" className="icon-button" title={t("countries.remove")} aria-label={t("countries.remove")} onClick={() => void remove(c)}>
                    <IconTrash size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form
        className="gps-field"
        onSubmit={(e) => {
          e.preventDefault();
          if (choice) void download(choice);
        }}
      >
        <select value={choice} onChange={(e) => setChoice(e.target.value)} aria-label={t("countries.choose")}>
          <option value="">{t("countries.choose")}</option>
          {data.available
            .filter((c) => !installed.has(c.code))
            .map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
        </select>
        <button type="submit" className="primary" disabled={!choice || busy !== null}>
          <IconDownload size={15} /> {busy && !installed.has(busy) ? t("countries.downloading") : t("countries.download")}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      <p className="hint">{t("countries.credit")}</p>
    </div>
  );
}
