/**
 * Formulaire d'un lieu (écran Lieux, carte et index) : depuis le catalogue des
 * communes, ou à la main ; un clic sur la carte donne les coordonnées quand la
 * carte est à côté (onPick).
 *
 * Comme la fiche d'un lieu d'Heredis : une note (privée ou non), et les variantes
 * (ancien nom, autre graphie : « Lunden » pour « Londres ») rattachées au lieu principal.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { IconCurrentLocation, IconX } from "@tabler/icons-react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { t } from "../i18n.ts";
import { Buttons, Field, forgetPlaces, usePlaces, useSave } from "../people/editing.tsx";
import { GeoSearch, type GeoResult } from "./GeoSearch.tsx";

/** Champs d'un lieu que le formulaire modifie. */
export interface PlaceFields {
  id: string;
  short: string;
  name: string;
  postalCode: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  regionName: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  notes?: string | null;
  notesPrivate?: boolean;
  keepCase?: boolean;
  /** Lieu principal dont celui-ci est une variante. */
  variantOf?: string | null;
}

export const gpsText = (p: { latitude: number | null; longitude: number | null }) => (p.latitude !== null && p.longitude !== null ? `${p.latitude}, ${p.longitude}` : "");

interface CatalogueCommune {
  name: string;
  kind: string;
  departmentCode: string | null;
  departmentName: string | null;
  regionName: string | null;
  country: string;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  until: string | null;
  currentName: string | null;
}

/** Ajouter ou modifier un lieu : depuis le catalogue des communes, ou à la main. */
export function PlaceForm({
  place,
  picked,
  picking,
  onPick,
  onSaved,
  onCancel,
  variants,
}: {
  place: PlaceFields | null;
  /** Variantes du lieu (index des lieux) ; absent : la rubrique n'est pas montrée. */
  variants?: { id: string; short: string }[];
  picked?: { latitude: number; longitude: number } | null;
  picking?: boolean;
  /** Absent : pas de carte à côté, pas de bouton « Cliquer sur la carte ». */
  onPick?: () => void;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState({
    name: place?.name ?? "",
    postalCode: place?.postalCode ?? "",
    departmentCode: place?.departmentCode ?? "",
    departmentName: place?.departmentName ?? "",
    regionName: place?.regionName ?? "",
    country: place?.country ?? "France",
    gps: place ? gpsText(place) : "",
    notes: place?.notes ?? "",
    notesPrivate: place?.notesPrivate ?? false,
    keepCase: place?.keepCase ?? false,
    variantOf: place?.variantOf ?? "",
  });
  const places = usePlaces();
  const others = places.filter((p) => p.id !== place?.id);
  const mainLabel = others.find((p) => p.id === v.variantOf)?.short ?? "";
  const [mainText, setMainText] = useState<string | null>(null);
  const [variantList, setVariantList] = useState(variants ?? []);
  const [variantText, setVariantText] = useState("");
  const set = (patch: Partial<typeof v>) => setV((old) => ({ ...old, ...patch }));
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<CatalogueCommune[]>([]);
  const savedId = useRef("");
  const countryInput = useRef<HTMLInputElement>(null);
  // Lieu pris à tort pour une commune française (Vienne en Autriche placée en Isère) :
  // on retire ce qui vient de la France, puis on tape le pays et on place le lieu sur la carte.
  const abroad = () => {
    set({ postalCode: "", departmentCode: "", departmentName: "", regionName: "", country: "", gps: "" });
    countryInput.current?.focus();
  };
  const { busy, error, run } = useSave(() => onSaved(savedId.current));

  // Un clic sur la carte remplit les coordonnées.
  useEffect(() => {
    if (picked) set({ gps: `${picked.latitude}, ${picked.longitude}` });
  }, [picked]);

  // Recherche dans le catalogue des communes, pendant la frappe.
  useEffect(() => {
    if (search.trim().length < 2) {
      setFound([]);
      return;
    }
    const timer = window.setTimeout(() => {
      api<CatalogueCommune[]>("GET", `/api/places/catalogue?q=${encodeURIComponent(search.trim())}`)
        .then(setFound)
        .catch(() => setFound([]));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Réponse d'OpenStreetMap ou de l'IGN : « Compléter » remplit les champs vides, « Remplacer » reprend tout.
  const [geoOpen, setGeoOpen] = useState(false);
  const fromGeo = (r: GeoResult, mode: "complete" | "replace") => {
    const fields = {
      name: r.name,
      postalCode: r.postalCode ?? "",
      departmentCode: r.departmentCode ?? "",
      departmentName: r.departmentName ?? "",
      regionName: r.regionName ?? "",
      country: r.country ?? v.country,
      gps: `${r.latitude}, ${r.longitude}`,
    };
    if (mode === "replace") set(fields);
    else
      setV((old) => ({
        ...old,
        ...Object.fromEntries(Object.entries(fields).filter(([k, value]) => value && (!String(old[k as keyof typeof old] ?? "").trim() || k === "gps" && !old.gps.trim()))),
      }));
    setGeoOpen(false);
  };

  const fromCatalogue = (c: CatalogueCommune) => {
    set({
      name: c.name,
      postalCode: c.postalCode ?? "",
      departmentCode: c.departmentCode ?? "",
      departmentName: c.departmentName ?? "",
      regionName: c.regionName ?? "",
      country: c.country,
      gps: c.latitude !== null && c.longitude !== null ? `${c.latitude}, ${c.longitude}` : "",
    });
    setSearch("");
    setFound([]);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const body = { ...v, variantOf: v.variantOf || null };
      if (place) {
        await api("PATCH", `/api/places/${place.id}`, body);
        savedId.current = place.id;
      } else {
        const r = await api<{ id: string; existing?: boolean }>("POST", "/api/places", body);
        if (r.existing) alert(t("places.exists"));
        savedId.current = r.id;
      }
      // Les champs Lieu des fiches relisent la liste des lieux.
      forgetPlaces();
      // Variantes ajoutées ou retirées dans la fiche.
      if (variants) {
        const before = new Set(variants.map((x) => x.id));
        const after = new Set(variantList.map((x) => x.id));
        for (const x of variantList) if (!before.has(x.id)) await api("PATCH", `/api/places/${x.id}`, { variantOf: savedId.current });
        for (const x of variants) if (!after.has(x.id)) await api("PATCH", `/api/places/${x.id}`, { variantOf: null });
      }
    });
  };

  return (
    <form className="place-form stack" onSubmit={submit}>
      <div className="place-detail-head">
        <h2>{place ? t("places.editTitle", { name: place.short }) : t("places.addTitle")}</h2>
        <button type="button" className="icon-button" onClick={onCancel} title={t("common.close")} aria-label={t("common.close")}>
          <IconX size={18} />
        </button>
      </div>
      <Field label={t("places.fromCatalogue")} hint={t("places.fromCatalogueHint")}>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus={!place} />
      </Field>
      {found.length > 0 && (
        <ul className="catalogue-results">
          {found.map((c, i) => (
            <li key={`${c.name}-${c.departmentCode}-${i}`}>
              <button type="button" onClick={() => fromCatalogue(c)}>
                <strong>{c.name}</strong> {c.departmentCode ? `(${c.departmentCode})` : ""} <span className="hint">{c.departmentName ?? c.country}</span>
                {c.currentName && <span className="hint"> · {t("places.formerCommune", { name: c.currentName })}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="form-grid">
        <Field label={t("places.field.name")}>
          <input value={v.name} onChange={(e) => set({ name: e.target.value })} required />
        </Field>
        <Field label={t("places.field.postalCode")}>
          <input value={v.postalCode} onChange={(e) => set({ postalCode: e.target.value })} />
        </Field>
        <Field label={t("places.field.departmentCode")}>
          <input value={v.departmentCode} maxLength={3} onChange={(e) => set({ departmentCode: e.target.value })} />
        </Field>
        <Field label={t("places.field.departmentName")}>
          <input value={v.departmentName} onChange={(e) => set({ departmentName: e.target.value })} />
        </Field>
        <Field label={t("places.field.regionName")}>
          <input value={v.regionName} onChange={(e) => set({ regionName: e.target.value })} />
        </Field>
        <Field label={t("places.field.country")} hint={t("places.abroadHint")}>
          <input ref={countryInput} value={v.country} onChange={(e) => set({ country: e.target.value })} />
          {fold(v.country || "france") === "france" && (
            <button type="button" className="link" onClick={abroad}>
              {t("places.abroad")}
            </button>
          )}
        </Field>
      </div>
      {geoOpen ? (
        <GeoSearch initial={[v.name, v.departmentName, v.country].filter((x) => x.trim()).join(", ")} withModes onChoose={fromGeo} />
      ) : (
        <button type="button" className="link" onClick={() => setGeoOpen(true)}>
          {t("geo.search")}
        </button>
      )}
      <Field label={t("places.gps")} hint={t("edit.placeDetailGpsHint")}>
        <span className="gps-field">
          <input value={v.gps} onChange={(e) => set({ gps: e.target.value })} inputMode="decimal" />
          {onPick && (
            <button type="button" className={`secondary${picking ? " active" : ""}`} onClick={onPick}>
              <IconCurrentLocation size={15} /> {t("places.pick")}
            </button>
          )}
        </span>
      </Field>
      <label className="checkbox">
        <input type="checkbox" checked={v.keepCase} onChange={(e) => set({ keepCase: e.target.checked })} /> {t("places.field.keepCase")}
      </label>
      <Field label={t("places.field.notes")} wide>
        <textarea value={v.notes} onChange={(e) => set({ notes: e.target.value })} rows={3} />
      </Field>
      <label className="checkbox">
        <input type="checkbox" checked={v.notesPrivate} onChange={(e) => set({ notesPrivate: e.target.checked })} /> {t("places.field.notesPrivate")}
      </label>
      {variantList.length === 0 && (
        <Field label={t("places.field.variantOf")} hint={t("places.field.variantOfHint")}>
          <input
            list="place-form-mains"
            value={mainText ?? mainLabel}
            onChange={(e) => {
              setMainText(e.target.value);
              const found = others.find((p) => p.short === e.target.value.trim());
              set({ variantOf: found?.id ?? "" });
            }}
            autoComplete="off"
          />
          <datalist id="place-form-mains">
            {others.map((p) => (
              <option key={p.id} value={p.short}>
                {p.full}
              </option>
            ))}
          </datalist>
        </Field>
      )}
      {variants && !v.variantOf && (
        <fieldset className="place-variants">
          <legend>{t("places.variants")}</legend>
          {variantList.length === 0 && <p className="hint">{t("places.variantsNone")}</p>}
          <ul>
            {variantList.map((x) => (
              <li key={x.id}>
                {x.short}{" "}
                <button type="button" className="link" onClick={() => setVariantList((l) => l.filter((y) => y.id !== x.id))}>
                  {t("places.variantRemove")}
                </button>
              </li>
            ))}
          </ul>
          <span className="gps-field">
            <input list="place-form-variants" value={variantText} onChange={(e) => setVariantText(e.target.value)} placeholder={t("places.variantAdd")} aria-label={t("places.variantAdd")} autoComplete="off" />
            <button
              type="button"
              className="secondary"
              disabled={!others.some((p) => p.short === variantText.trim())}
              onClick={() => {
                const found = others.find((p) => p.short === variantText.trim());
                if (found && !variantList.some((x) => x.id === found.id)) setVariantList((l) => [...l, { id: found.id, short: found.short }]);
                setVariantText("");
              }}
            >
              {t("places.variantAddButton")}
            </button>
          </span>
          <datalist id="place-form-variants">
            {others.map((p) => (
              <option key={p.id} value={p.short}>
                {p.full}
              </option>
            ))}
          </datalist>
        </fieldset>
      )}
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} />
    </form>
  );
}
