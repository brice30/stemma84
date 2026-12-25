/**
 * Onglet « Subdivisions » d'un lieu dans l'index des lieux (comme dans Heredis) :
 * les hameaux, lieux-dits et adresses précises employés par ses événements.
 * Modifier change le nom ou les coordonnées dans tous ces événements ;
 * Remplacer par fond une subdivision dans une autre (« rue haute » et « Rue Haute »).
 */
import { useEffect, useState } from "react";
import { IconPencil, IconReplace } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { gpsText } from "./PlaceForm.tsx";
import { GeoSearch, type GeoResult } from "./GeoSearch.tsx";

interface Subdivision {
  name: string;
  events: number;
  latitude: number | null;
  longitude: number | null;
}

export function PlaceSubdivisions({ place, canEdit, onChanged }: { place: { id: string; short: string; full: string }; canEdit: boolean; onChanged: () => void }) {
  const [subs, setSubs] = useState<Subdivision[] | null>(null);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<{ from: string; name: string; gps: string } | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Subdivision[]>("GET", `/api/places/${place.id}/subdivisions`)
      .then(setSubs)
      .catch((e) => setError(errorText(e)));
  }, [place.id, version]);

  const run = async (path: string, body: unknown) => {
    setError("");
    try {
      await api("POST", `/api/places/${place.id}/subdivisions/${path}`, body);
      setEditing(null);
      setReplacing(null);
      setVersion((v) => v + 1);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (!subs) return <p className="hint">{error || t("common.loading")}</p>;
  return (
    <section className="place-subdivisions stack">
      <h3>{t("subdivisions.title", { name: place.short })}</h3>
      {subs.length === 0 && <p className="hint">{t("subdivisions.none")}</p>}
      {subs.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>{t("subdivisions.name")}</th>
              <th className="num">{t("placeIndex.col.events")}</th>
              <th>{t("places.gps")}</th>
              {canEdit && <th />}
            </tr>
          </thead>
          <tbody>
            {subs.map((s) =>
              editing?.from === s.name ? (
                <tr key={s.name}>
                  <td colSpan={canEdit ? 4 : 3}>
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run("update", { from: editing.from, name: editing.name, gps: editing.gps });
                      }}
                    >
                      <div className="form-grid">
                        <label>
                          {t("subdivisions.name")}
                          <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required autoFocus />
                        </label>
                        <label>
                          {t("places.gps")}
                          <input value={editing.gps} onChange={(e) => setEditing({ ...editing, gps: e.target.value })} inputMode="decimal" />
                        </label>
                      </div>
                      <GeoSearch initial={`${editing.name}, ${place.full}`} onChoose={(r: GeoResult) => setEditing({ ...editing, gps: `${r.latitude}, ${r.longitude}` })} />
                      <p className="hint">{t("subdivisions.editHint", { count: s.events })}</p>
                      <span className="place-index-actions">
                        <button type="submit" className="primary">
                          {t("edit.save")}
                        </button>
                        <button type="button" className="secondary" onClick={() => setEditing(null)}>
                          {t("common.cancel")}
                        </button>
                      </span>
                    </form>
                  </td>
                </tr>
              ) : (
                <tr key={s.name}>
                  <td>
                    <strong>{s.name}</strong>
                  </td>
                  <td className="num">{s.events}</td>
                  <td>{gpsText(s) || <span className="hint">{t("subdivisions.unplaced")}</span>}</td>
                  {canEdit && (
                    <td className="narrow">
                      <button type="button" className="icon-button" title={t("places.edit")} aria-label={t("places.edit")} onClick={() => setEditing({ from: s.name, name: s.name, gps: gpsText(s) })}>
                        <IconPencil size={15} />
                      </button>
                      {subs.length > 1 && (
                        <button type="button" className="icon-button" title={t("placeIndex.replace")} aria-label={t("placeIndex.replace")} onClick={() => setReplacing(s.name)}>
                          <IconReplace size={15} />
                        </button>
                      )}
                      {replacing === s.name && (
                        <select
                          autoFocus
                          aria-label={t("subdivisions.replaceBy", { name: s.name })}
                          defaultValue=""
                          onChange={(e) => e.target.value && confirm(t("subdivisions.replaceConfirm", { from: s.name, by: e.target.value, count: s.events })) && void run("replace", { from: s.name, by: e.target.value })}
                          onBlur={() => setReplacing(null)}
                        >
                          <option value="">{t("subdivisions.replaceBy", { name: s.name })}</option>
                          {subs
                            .filter((x) => x.name !== s.name)
                            .map((x) => (
                              <option key={x.name} value={x.name}>
                                {x.name}
                              </option>
                            ))}
                        </select>
                      )}
                    </td>
                  )}
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
