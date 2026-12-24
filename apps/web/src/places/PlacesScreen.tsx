/**
 * Écran Lieux, inspiré de Gramps Web : la liste des lieux de l'arbre à gauche,
 * la carte à droite.
 *
 * - Qui : tout l'arbre, les ancêtres ou les descendants d'une personne, ou le
 *   parcours d'une personne (ses lieux reliés dans l'ordre, comme la vue
 *   « Géographie » de Gramps).
 * - Quoi et quand : naissances, unions, décès, autres ; une période en années.
 * - Comment : des points (regroupés quand on dézoome) ou une carte de densité.
 * - Un lieu choisi montre ce qui s'y est passé et les personnes, avec un lien vers leur fiche.
 * - Ajouter ou modifier un lieu : depuis le catalogue des communes (coordonnées
 *   comprises), ou à la main, puis un clic sur la carte pour le placer.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { IconCurrentLocation, IconMapPinPlus, IconMapPins, IconPencil, IconTrash, IconWand, IconX, IconTimeline } from "@tabler/icons-react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { eventName } from "../people/PersonRecord.tsx";
import { Buttons, Field, useSave } from "../people/editing.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import { BASES, CATEGORY_COLORS, PlaceMap, type Base, type Category, type JourneyStep, type MapPoint } from "./PlaceMap.tsx";
import { HelpButton } from "../help/HelpButton.tsx";

interface Place {
  id: string;
  short: string;
  full: string;
  latitude: number | null;
  longitude: number | null;
  name: string;
  postalCode: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  regionName: string | null;
  country: string;
}
interface MapEvent {
  placeId: string;
  people: string[];
  category: Category;
  year: number | null;
  detail: string | null;
  latitude: number | null;
  longitude: number | null;
}
interface MapData {
  places: Place[];
  events: MapEvent[];
  people: Record<string, string>;
}
interface PlaceDetail extends Place {
  events: { id: string; type: string; label: string | null; category: Category; date: string | null; year: number | null; detail: string | null; people: { id: string; name: string }[] }[];
}
interface Journey {
  name: string;
  steps: { eventId: string; type: string; label: string | null; date: string | null; year: number | null; placeId: string; place: string; detail: string | null; latitude: number | null; longitude: number | null }[];
}

const SCOPES = ["all", "ancestors", "descendants", "journey"] as const;
type Scope = (typeof SCOPES)[number];
const CATEGORIES: Category[] = ["birth", "union", "death", "other"];
const VIEW_KEY = "stemma84.places.view";
const BASE_KEY = "stemma84.places.base";

const gpsText = (p: { latitude: number | null; longitude: number | null }) => (p.latitude !== null && p.longitude !== null ? `${p.latitude}, ${p.longitude}` : "");

export function PlacesScreen({ canEdit, onOpenPerson, onOpenChronology }: { canEdit: boolean; onOpenPerson: (id: string) => void; onOpenChronology?: (placeId: string) => void }) {
  const [data, setData] = useState<MapData | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [scope, setScope] = useState<Scope>("all");
  const [who, setWho] = useState<PersonListItem | null>(null);
  const [journey, setJourney] = useState<Journey | null>(null);
  const [categories, setCategories] = useState<Set<Category>>(new Set(CATEGORIES));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [density, setDensity] = useState(localStorage.getItem(VIEW_KEY) === "density");
  const [base, setBase] = useState<Base>((BASES as readonly string[]).includes(localStorage.getItem(BASE_KEY) ?? "") ? (localStorage.getItem(BASE_KEY) as Base) : "osm");
  const [query, setQuery] = useState("");
  const [onlyUnplaced, setOnlyUnplaced] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<PlaceDetail | null>(null);
  const [focus, setFocus] = useState<{ latitude: number; longitude: number; zoom?: number } | null>(null);
  /** Formulaire ouvert : un nouveau lieu (null) ou un lieu à modifier. */
  const [form, setForm] = useState<{ place: Place | null } | null>(null);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<{ latitude: number; longitude: number } | null>(null);
  const [completing, setCompleting] = useState(false);

  // Données de la carte : tout l'arbre, ou les ancêtres / descendants de la personne choisie.
  useEffect(() => {
    const lineage = (scope === "ancestors" || scope === "descendants") && who;
    if ((scope === "ancestors" || scope === "descendants") && !who) return;
    const url = lineage ? `/api/places/map?person=${who!.id}&scope=${scope}` : "/api/places/map";
    api<MapData>("GET", url)
      .then(setData)
      .catch((e) => setError(errorText(e)));
  }, [scope, who, version]);

  // Parcours d'une personne.
  useEffect(() => {
    if (scope !== "journey" || !who) {
      setJourney(null);
      return;
    }
    api<Journey>("GET", `/api/places/journey?id=${who.id}`)
      .then(setJourney)
      .catch((e) => setError(errorText(e)));
  }, [scope, who, version]);

  // Ce qui s'est passé dans le lieu choisi.
  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    api<PlaceDetail>("GET", `/api/places/${selected}/events`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [selected, version]);

  const yearFrom = Number(from) || null;
  const yearTo = Number(to) || null;
  const dated = yearFrom !== null || yearTo !== null;
  const keep = (e: { category: Category; year: number | null }) =>
    categories.has(e.category) && (!dated || (e.year !== null && (yearFrom === null || e.year >= yearFrom) && (yearTo === null || e.year <= yearTo)));

  const placesById = useMemo(() => new Map((data?.places ?? []).map((p) => [p.id, p])), [data]);

  /** Les points de la carte : un par lieu, et un par précision placée (hameau, rue). */
  const points = useMemo((): MapPoint[] => {
    if (!data) return [];
    if (scope === "journey") {
      return (journey?.steps ?? [])
        .filter((s) => s.latitude !== null && s.longitude !== null)
        .map((s, i) => ({ key: s.placeId, latitude: s.latitude!, longitude: s.longitude!, count: 1, category: "other" as Category, title: `${i + 1}. ${s.place}`, selected: s.placeId === selected }));
    }
    const groups = new Map<string, { placeId: string; latitude: number; longitude: number; detail: string | null; counts: Record<Category, number>; people: Set<string> }>();
    for (const e of data.events) {
      if (!keep(e)) continue;
      const place = placesById.get(e.placeId);
      const own = e.latitude !== null && e.longitude !== null;
      const latitude = own ? e.latitude : (place?.latitude ?? null);
      const longitude = own ? e.longitude : (place?.longitude ?? null);
      if (latitude === null || longitude === null) continue;
      const key = own ? `${e.placeId}|${e.detail ?? ""}|${latitude},${longitude}` : e.placeId;
      let g = groups.get(key);
      if (!g) {
        g = { placeId: e.placeId, latitude, longitude, detail: own ? e.detail : null, counts: { birth: 0, union: 0, death: 0, other: 0 }, people: new Set() };
        groups.set(key, g);
      }
      g.counts[e.category]++;
      for (const id of e.people) g.people.add(id);
    }
    const out: MapPoint[] = [...groups.values()].map((g) => {
      const place = placesById.get(g.placeId);
      const count = CATEGORIES.reduce((n, c) => n + g.counts[c], 0);
      const main = CATEGORIES.reduce((a, c) => (g.counts[c] > g.counts[a] ? c : a), "other" as Category);
      const names = [...g.people].map((id) => data.people[id] ?? "?");
      const who = names.length ? `\n${names.slice(0, 6).join(", ")}${names.length > 6 ? ` ${t("places.andMore", { count: names.length - 6 })}` : ""}` : "";
      return {
        key: g.placeId,
        latitude: g.latitude,
        longitude: g.longitude,
        count,
        category: main,
        title: `${g.detail ? `${g.detail}, ` : ""}${place?.short ?? ""} · ${t("places.eventCount", { count })}${who}`,
        selected: g.placeId === selected,
      };
    });
    // Tout l'arbre, sans filtre : les lieux placés où rien n'est encore saisi apparaissent aussi.
    if (scope === "all" && !dated && categories.size === CATEGORIES.length) {
      const shown = new Set(out.map((p) => p.key));
      for (const p of data.places) {
        if (!shown.has(p.id) && p.latitude !== null && p.longitude !== null) {
          out.push({ key: p.id, latitude: p.latitude, longitude: p.longitude, count: 0, category: "other", title: `${p.short} · ${t("places.noEvent")}`, selected: p.id === selected });
        }
      }
    }
    return out;
  }, [data, journey, scope, categories, yearFrom, yearTo, selected, placesById]);

  const journeySteps = useMemo((): JourneyStep[] | null => {
    if (scope !== "journey" || !journey) return null;
    return journey.steps
      .filter((s) => s.latitude !== null && s.longitude !== null)
      .map((s) => ({ latitude: s.latitude!, longitude: s.longitude!, label: `${eventName(s.type, s.label)}${s.date ? ` · ${s.date}` : ""} · ${s.detail ? `${s.detail}, ` : ""}${s.place}` }));
  }, [scope, journey]);

  /** Nombre d'événements par lieu (selon les filtres), pour la liste. */
  const counts = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of data?.events ?? []) if (keep(e)) n.set(e.placeId, (n.get(e.placeId) ?? 0) + 1);
    return n;
  }, [data, categories, yearFrom, yearTo]);

  const list = useMemo(() => {
    const q = fold(query.trim());
    const lineageOnly = scope === "ancestors" || scope === "descendants";
    return (data?.places ?? []).filter(
      (p) =>
        (!q || fold(p.full).includes(q)) &&
        (!onlyUnplaced || p.latitude === null) &&
        (!lineageOnly || counts.has(p.id)),
    );
  }, [data, query, onlyUnplaced, counts, scope]);
  const unplaced = (data?.places ?? []).filter((p) => p.latitude === null).length;

  const choose = (id: string) => {
    setSelected(id);
    const p = placesById.get(id);
    if (p && p.latitude !== null && p.longitude !== null) setFocus({ latitude: p.latitude, longitude: p.longitude });
  };
  const toggleCategory = (c: Category) =>
    setCategories((old) => {
      const next = new Set(old);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  const changeView = (value: boolean) => {
    setDensity(value);
    localStorage.setItem(VIEW_KEY, value ? "density" : "points");
  };
  const changeBase = (value: Base) => {
    setBase(value);
    localStorage.setItem(BASE_KEY, value);
  };
  const complete = async () => {
    setCompleting(true);
    try {
      const r = await api<{ placed: number; remaining: number }>("POST", "/api/places/complete", {});
      alert(t("places.completed", { placed: r.placed, remaining: r.remaining }));
      setVersion((v) => v + 1);
    } catch (e) {
      alert(errorText(e));
    } finally {
      setCompleting(false);
    }
  };
  const remove = async (place: Place) => {
    if (!confirm(t("places.deleteConfirm", { name: place.short }))) return;
    try {
      await api("DELETE", `/api/places/${place.id}`);
      setSelected(null);
      setVersion((v) => v + 1);
    } catch (e) {
      alert(errorText(e));
    }
  };

  if (error) return <p className="error">{error}</p>;

  return (
    <div className="card places-screen">
      <div className="places-head">
        <h1>
          {t("nav.places")} <HelpButton topic="places" />
        </h1>
        <span className="hint">{data ? t("places.summary", { count: data.places.length, unplaced }) : t("common.loading")}</span>
        {canEdit && (
          <span className="places-actions">
            {unplaced > 0 && (
              <button type="button" className="secondary" disabled={completing} onClick={() => void complete()} title={t("places.completeHint")}>
                <IconWand size={16} /> {t("places.complete")}
              </button>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => {
                setForm({ place: null });
                setPicked(null);
              }}
            >
              <IconMapPinPlus size={16} /> {t("places.add")}
            </button>
          </span>
        )}
      </div>

      <div className="places-filters">
        <label>
          {t("places.scope")}
          <select value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
            {SCOPES.map((s) => (
              <option key={s} value={s}>
                {t(`places.scope.${s}`)}
              </option>
            ))}
          </select>
        </label>
        {scope !== "all" && (
          <div className="places-who">
            <PersonPicker value={who} onChange={setWho} />
          </div>
        )}
        {scope !== "journey" && (
          <>
            <span className="places-categories" role="group" aria-label={t("places.categories")}>
              {CATEGORIES.map((c) => (
                <label key={c} className={`chip toggle-chip${categories.has(c) ? " on" : ""}`}>
                  <input type="checkbox" checked={categories.has(c)} onChange={() => toggleCategory(c)} />
                  <span className="dot" style={{ background: CATEGORY_COLORS[c] }} aria-hidden="true" />
                  {t(`places.category.${c}`)}
                </label>
              ))}
            </span>
            <span className="places-years">
              {t("places.years")}
              <input inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="1600" aria-label={t("places.yearFrom")} />
              –
              <input inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2000" aria-label={t("places.yearTo")} />
            </span>
            <span className="segmented" role="group" aria-label={t("places.view")}>
              <button type="button" className={!density ? "active" : ""} aria-pressed={!density} onClick={() => changeView(false)}>
                {t("places.view.points")}
              </button>
              <button type="button" className={density ? "active" : ""} aria-pressed={density} onClick={() => changeView(true)}>
                {t("places.view.density")}
              </button>
            </span>
          </>
        )}
        <label>
          {t("places.base")}
          <select value={base} onChange={(e) => changeBase(e.target.value as Base)}>
            {BASES.map((b) => (
              <option key={b} value={b}>
                {t(`places.base.${b}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="places-layout">
        <aside className="places-list">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("places.search")} aria-label={t("places.search")} />
          {unplaced > 0 && (
            <label className="checkbox">
              <input type="checkbox" checked={onlyUnplaced} onChange={(e) => setOnlyUnplaced(e.target.checked)} />
              {t("places.onlyUnplaced", { count: unplaced })}
            </label>
          )}
          <ul>
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" className={`place-row${p.id === selected ? " active" : ""}`} onClick={() => choose(p.id)} title={p.full}>
                  <span className="place-name">{p.short}</span>
                  {p.latitude === null && <span className="chip warn">{t("places.unplaced")}</span>}
                  <span className="place-count">{counts.get(p.id) ?? 0}</span>
                </button>
              </li>
            ))}
            {data && list.length === 0 && <li className="hint">{t("places.none")}</li>}
          </ul>
        </aside>

        <div className="places-map-area">
          {picking && (
            <div className="places-picking">
              <IconCurrentLocation size={16} /> {t("places.pickHint")}
              <button type="button" className="link" onClick={() => setPicking(false)}>
                {t("common.cancel")}
              </button>
            </div>
          )}
          <PlaceMap
            base={base}
            points={points}
            density={density && scope !== "journey"}
            journey={journeySteps}
            picking={picking}
            focus={focus}
            onPointClick={choose}
            onPick={(latitude, longitude) => {
              setPicked({ latitude, longitude });
              setPicking(false);
            }}
          />
          {scope === "journey" && journey && (
            <ol className="journey-list">
              {journey.steps.map((s) => (
                <li key={s.eventId}>
                  <button type="button" className="link" onClick={() => choose(s.placeId)}>
                    {eventName(s.type, s.label)}
                  </button>
                  {s.date ? ` · ${s.date}` : ""} · {s.detail ? `${s.detail}, ` : ""}
                  {s.place}
                  {s.latitude === null && <span className="chip warn">{t("places.unplaced")}</span>}
                </li>
              ))}
              {journey.steps.length === 0 && <li className="hint">{t("places.noJourney")}</li>}
            </ol>
          )}
        </div>

        {(form || detail) && (
          <aside className="places-side">
            {form ? (
              <PlaceForm
                key={form.place?.id ?? "new"}
                place={form.place}
                picked={picked}
                picking={picking}
                onPick={() => setPicking(true)}
                onSaved={(id) => {
                  setForm(null);
                  setPicking(false);
                  setSelected(id);
                  setVersion((v) => v + 1);
                }}
                onCancel={() => {
                  setForm(null);
                  setPicking(false);
                }}
              />
            ) : (
              detail && (
                <div className="place-detail">
                  <div className="place-detail-head">
                    <h2>{detail.short}</h2>
                    <button type="button" className="icon-button" onClick={() => setSelected(null)} title={t("common.close")} aria-label={t("common.close")}>
                      <IconX size={18} />
                    </button>
                  </div>
                  <p className="hint">{detail.full}</p>
                  <p className="hint">{detail.latitude !== null ? `${t("places.gps")} : ${gpsText(detail)}` : t("places.unplacedLong")}</p>
                  {canEdit && (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          setForm({ place: detail });
                          setPicked(null);
                        }}
                      >
                        <IconPencil size={15} /> {t("places.edit")}
                      </button>
                      {detail.events.length === 0 && (
                        <button type="button" className="secondary danger" onClick={() => void remove(detail)}>
                          <IconTrash size={15} /> {t("places.delete")}
                        </button>
                      )}
                    </div>
                  )}
                  <h3>
                    <IconMapPins size={16} /> {t("places.eventsHere", { count: detail.events.length })}
                  </h3>
                  {onOpenChronology && detail.events.length > 0 && (
                    <button type="button" className="secondary small" onClick={() => onOpenChronology(detail.id)}>
                      <IconTimeline size={15} /> {t("chrono.show")}
                    </button>
                  )}
                  <ul className="place-events">
                    {detail.events.map((e) => (
                      <li key={e.id}>
                        <span className="dot" style={{ background: CATEGORY_COLORS[e.category] }} aria-hidden="true" />
                        <span>
                          <strong>{eventName(e.type, e.label)}</strong>
                          {e.date ? ` · ${e.date}` : ""}
                          {e.detail ? ` · ${e.detail}` : ""}
                          <br />
                          {e.people.map((p, i) => (
                            <span key={p.id}>
                              {i > 0 && ` ${t("places.and")} `}
                              <button type="button" className="link" onClick={() => onOpenPerson(p.id)}>
                                {p.name}
                              </button>
                            </span>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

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
function PlaceForm({
  place,
  picked,
  picking,
  onPick,
  onSaved,
  onCancel,
}: {
  place: Place | null;
  picked: { latitude: number; longitude: number } | null;
  picking: boolean;
  onPick: () => void;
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
  });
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

  const fromCatalogue = (c: CatalogueCommune) => {
    setV({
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
      if (place) {
        await api("PATCH", `/api/places/${place.id}`, v);
        savedId.current = place.id;
      } else {
        const r = await api<{ id: string; existing?: boolean }>("POST", "/api/places", v);
        if (r.existing) alert(t("places.exists"));
        savedId.current = r.id;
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
      <Field label={t("places.gps")} hint={t("edit.placeDetailGpsHint")}>
        <span className="gps-field">
          <input value={v.gps} onChange={(e) => set({ gps: e.target.value })} inputMode="decimal" />
          <button type="button" className={`secondary${picking ? " active" : ""}`} onClick={onPick}>
            <IconCurrentLocation size={15} /> {t("places.pick")}
          </button>
        </span>
      </Field>
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} />
    </form>
  );
}
