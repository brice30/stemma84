/**
 * Chercher un lieu ou une adresse sur OpenStreetMap ou à l'IGN (France), comme la
 * fenêtre de géolocalisation d'Heredis : on corrige le texte cherché au besoin,
 * on clique sur la source, puis on choisit une réponse.
 * - Pour une subdivision : « Choisir » reprend les coordonnées.
 * - Pour un lieu (withModes) : « Compléter » remplit ce qui manque, « Remplacer »
 *   reprend tout ce que la réponse donne, nom compris.
 * La recherche demande une connexion Internet ; seul le texte cherché est envoyé.
 */
import { useState } from "react";
import { IconSearch } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

export interface GeoResult {
  source: "osm" | "ign";
  label: string;
  name: string;
  latitude: number;
  longitude: number;
  postalCode: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  regionName: string | null;
  country: string | null;
  kind: string | null;
}

export function GeoSearch({
  initial,
  onChoose,
  withModes,
}: {
  initial: string;
  onChoose: (r: GeoResult, mode: "complete" | "replace") => void;
  /** Lieu : deux boutons, Compléter et Remplacer ; sinon un seul, Choisir. */
  withModes?: boolean;
}) {
  const [query, setQuery] = useState(initial);
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const search = async (source: "osm" | "ign") => {
    setBusy(true);
    setError("");
    try {
      setResults(await api<GeoResult[]>("GET", `/api/places/geocode?source=${source}&q=${encodeURIComponent(query.trim())}`));
    } catch (e) {
      setError(errorText(e));
      setResults(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="geo-search stack">
      <span className="gps-field">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("geo.query")}
          placeholder={t("geo.query")}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void search("osm");
            }
          }}
        />
        <button type="button" className="secondary" disabled={busy || query.trim().length < 2} onClick={() => void search("osm")} title={t("geo.osmHint")}>
          <IconSearch size={15} /> OpenStreetMap
        </button>
        <button type="button" className="secondary" disabled={busy || query.trim().length < 2} onClick={() => void search("ign")} title={t("geo.ignHint")}>
          <IconSearch size={15} /> IGN
        </button>
      </span>
      {busy && <p className="hint">{t("geo.searching")}</p>}
      {error && <p className="error">{error}</p>}
      {results && results.length === 0 && <p className="hint">{t("geo.none")}</p>}
      {results && results.length > 0 && (
        <ul className="catalogue-results geo-results">
          {results.map((r, i) => (
            <li key={`${r.latitude},${r.longitude},${i}`}>
              <span className="geo-result">
                <span>
                  <strong>{r.name}</strong> <span className="hint">{r.label}</span>
                  {r.kind && <span className="hint"> · {r.kind}</span>}
                </span>
                <span className="geo-result-actions">
                  {withModes ? (
                    <>
                      <button type="button" className="secondary" onClick={() => onChoose(r, "complete")} title={t("geo.completeHint")}>
                        {t("geo.complete")}
                      </button>
                      <button type="button" className="secondary" onClick={() => onChoose(r, "replace")} title={t("geo.replaceHint")}>
                        {t("geo.replace")}
                      </button>
                    </>
                  ) : (
                    <button type="button" className="secondary" onClick={() => onChoose(r, "replace")}>
                      {t("geo.choose")}
                    </button>
                  )}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint geo-credit">{t("geo.credit")}</p>
    </div>
  );
}
