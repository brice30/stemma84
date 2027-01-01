/**
 * Écran « Accueil » : le tableau de bord de l'arbre (inspiré de Heredis).
 *
 * En haut, les chiffres clés en tuiles, chacune avec un bouton « Détail » vers
 * l'écran correspondant. Puis les graphiques et tableaux : naissances et décès
 * par période, ascendants par génération (avec les implexes), actes non sourcés
 * par génération, recensements par année, âge à la première union, grandes fratries, recherches par département, noms,
 * prénoms, professions et communes les plus fréquents, prénoms les plus originaux, anniversaires à venir et
 * éphéméride du jour.
 *
 * Chaque chiffre ou nom mène à ce qu'il compte (Go.tsx) : la liste des personnes
 * concernées (people/peopleLists.ts), un lieu, ou les sources, médias et
 * recherches déjà filtrés.
 *
 * Les ancêtres partent de la personne de référence (Sosa 1), que le
 * propriétaire choisit ici.
 *
 * Personnalisation (« Personnaliser ») : chaque tuile et chaque tableau se
 * retire (×), se déplace (flèches) ou revient (« + Ajouter ») ; la disposition
 * est gardée dans ce navigateur. Le filtre « Période » limite aux années choisies
 * ce qui est daté (voir routes/dashboard.ts).
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  IconAlertTriangle,
  IconBooks,
  IconCake,
  IconCalendarEvent,
  IconChecklist,
  IconCircleCheck,
  IconDatabase,
  IconListDetails,
  IconPhoto,
  IconMapPin,
  IconUsers,
  IconZoomQuestion,
  IconBinaryTree,
  IconAdjustmentsHorizontal,
  IconArrowLeft,
  IconArrowRight,
  IconPlus,
  IconX,
} from "@tabler/icons-react";
import type { Role } from "../api.ts";
import { api } from "../api.ts";
import { errorText, hasText, localeTag, t, type TextKey } from "../i18n.ts";
import { PersonPicker } from "../research/PersonPicker.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { NO_DEPARTMENT } from "../research/ResearchScreen.tsx";
import { presetFilters } from "../sources/sourceFilters.ts";
import type { ListQuery } from "../people/peopleLists.ts";
import { Go } from "./Go.tsx";
import { DownloadReminder } from "./DownloadReminder.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { Crossings, MultipleBirths, percent, RelatedCouples } from "../related/DashboardPanels.tsx";

interface Ranked {
  name: string;
  count: number;
}
/** Prénom rare : naissances en France depuis 1900 (0 : absent du fichier de l'Insee). */
interface RareName {
  name: string;
  births: number;
  persons: number;
  bearers: { id: string; name: string; year: number | null }[];
}
interface Dashboard {
  progress: { startedAt: string | null; lastChangeAt: string | null };
  people: { total: number; recent: number; male: number; female: number; unknown: number; living: number | null };
  events: { birth: number; baptism: number; union: number; death: number; burial: number };
  /** Couples, une fois chacun, d'après ce qui les unit. */
  unions: { total: number; married: number; pacs: number; free: number; other: number };
  places: { total: number; mapped: number; top: (Ranked & { id: string })[] };
  sources: { total: number; recent: number; bare: number };
  names: { surnames: number; topSurnames: Ranked[]; given: number; topGiven: Ranked[]; rareGiven: RareName[]; occupations: number; topOccupations: Ranked[] };
  media: { total: number; used: number };
  periods: { from: number; to: number; births: number; deaths: number }[];
  unionAge: { from: number; to: number; men: number | null; menCount: number; women: number | null; womenCount: number }[];
  spouseGap: { from: number; to: number; count: number; average: number | null; manOlder: number; womanOlder: number; sameYear: number }[];
  /** Couples de `minimum` enfants connus ou plus, et les dix plus grandes fratries. */
  siblings: { total: number; minimum: number; top: { familyId: string; parents: { id: string; name: string }[]; children: number; from: number | null; to: number | null }[] };
  period: { from: number | null; to: number | null };
  ancestors: {
    rootId: string;
    rootName: string;
    total: number;
    monthAgo: number;
    implex: { found: number; distinct: number; rate: number };
    generations: { generation: number; theoretical: number; found: number; distinct: number; implex: number }[];
    unsourced: { generation: number; acts: number; unsourced: number }[];
    origins: Ranked[];
    originsUnknown: number;
  } | null;
  /** `found` et `missing` : ancêtres trouvés dans ce recensement, et ceux qui devraient y être. */
  census: { households: number; people: number; toEnter: number; years: { year: number; households: number; people: number; found: number; missing: number }[] };
  research: { open: number; byDepartment: { code: string | null; count: number }[] };
  corrections: { open: number };
  related: { couples: number; crossings: number; multipleBirths: { births: number } };
  birthdays: { personId: string; name: string; date: string; days: number; age: number }[];
  ephemeris: { type: string; year: number | null; people: { id: string; name: string }[] }[];
  backup: { alert: string | null; lastSuccessAt: string | null; reminderDue: boolean; lastDownloadAt: string | null } | null;
}

/** Tuiles (chiffres clés) et tableaux, dans l'ordre par défaut. */
const TILES = ["people", "ancestors", "events", "sources", "places", "media", "census", "research", "corrections", "backup"] as const;
const PANELS = ["periods", "generations", "relatedCouples", "crossings", "multipleBirths", "largeSiblings", "origins", "unsourced", "censusYears", "unionAge", "spouseGap", "researchByDepartment", "surnames", "given", "rareGiven", "occupations", "topPlaces", "birthdays", "ephemeris"] as const;
type BlockId = (typeof TILES)[number] | (typeof PANELS)[number];
const LAYOUT_KEY = "stemma84.dashboard.layout";
const PERIOD_KEY = "stemma84.dashboard.period";
interface Layout {
  order: string[];
  hidden: string[];
}
function readLayout(): Layout {
  try {
    const v = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "null") as Layout | null;
    if (v && Array.isArray(v.order) && Array.isArray(v.hidden)) return v;
  } catch {
    // disposition illisible : celle par défaut
  }
  return { order: [], hidden: [] };
}
/** Blocs montrés, dans l'ordre choisi ; ceux qu'une nouvelle version ajoute viennent à la fin. */
function arrange<T extends string>(all: readonly T[], layout: Layout): T[] {
  const known = layout.order.filter((id): id is T => (all as readonly string[]).includes(id));
  return [...known, ...all.filter((id) => !known.includes(id))].filter((id) => !layout.hidden.includes(id));
}

export type DashboardTarget = "nav.people" | "nav.tree" | "nav.sources" | "nav.media" | "nav.places" | "nav.census" | "nav.research" | "nav.corrections" | "nav.givenNames" | "nav.settings";

const nf = new Intl.NumberFormat(localeTag());
const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" }) : "—");
const eventLabel = (type: string) => {
  const key = `event.${type}`;
  return hasText(key) ? t(key) : type;
};

export function DashboardScreen({ role, onNavigate: navigate, onOpenPerson: openPerson }: { role: Role; onNavigate: (target: DashboardTarget, options?: { list?: ListQuery; filter?: string; placeId?: string }) => void; onOpenPerson: (id: string) => void }) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [choosingRoot, setChoosingRoot] = useState(false);
  const [layout, setLayout] = useState(readLayout);
  const [arranging, setArranging] = useState(false);
  const [period, setPeriod] = useState<{ from: string; to: string }>(() => {
    try {
      return { from: "", to: "", ...(JSON.parse(localStorage.getItem(PERIOD_KEY) ?? "{}") as object) };
    } catch {
      return { from: "", to: "" };
    }
  });
  // On n'interroge le serveur qu'avec des années complètes.
  const query = useMemo(() => {
    const q = new URLSearchParams();
    if (/^\d{3,4}$/.test(period.from)) q.set("from", period.from);
    if (/^\d{3,4}$/.test(period.to)) q.set("to", period.to);
    return q.toString();
  }, [period]);

  useEffect(() => {
    localStorage.setItem(PERIOD_KEY, JSON.stringify(period));
    const timer = setTimeout(() => {
      api<Dashboard>("GET", `/api/dashboard${query ? `?${query}` : ""}`)
        .then(setData)
        .catch((e) => setError(errorText(e)));
    }, 300);
    return () => clearTimeout(timer);
  }, [version, query]);

  // En partant vers un détail, on note la hauteur de la page dans l'historique :
  // Précédent ramène au même endroit, pas en haut du tableau de bord.
  const leaving = <A extends unknown[]>(leave: (...args: A) => void) => (...args: A) => {
    history.replaceState({ ...history.state, scroll: window.scrollY }, "");
    leave(...args);
    window.scrollTo(0, 0);
  };
  const onNavigate = leaving(navigate);
  const onOpenPerson = leaving(openPerson);
  const loaded = data !== null;
  useEffect(() => {
    const y = Number(history.state?.scroll ?? 0);
    if (!loaded || !y) return;
    window.scrollTo(0, y);
    const reached = window.scrollY;
    // Certains blocs arrivent un peu après : on se recale, sauf si l'utilisateur a déjà fait défiler.
    const timer = setTimeout(() => window.scrollY === reached && window.scrollTo(0, y), 500);
    return () => clearTimeout(timer);
  }, [loaded]);

  const saveLayout = (next: Layout) => {
    setLayout(next);
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
  };
  const tiles = arrange(TILES, layout);
  const panels = arrange(PANELS, layout);
  const hidden = [...TILES, ...PANELS].filter((id) => layout.hidden.includes(id));
  const move = (list: BlockId[], id: BlockId, step: -1 | 1) => {
    const i = list.indexOf(id);
    const j = i + step;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j]!, next[i]!];
    const others = [...tiles, ...panels].filter((x) => !list.includes(x));
    saveLayout({ ...layout, order: [...(list === tiles ? next : others), ...(list === tiles ? others : next)] });
  };
  const hide = (id: BlockId) => saveLayout({ order: [...tiles, ...panels], hidden: [...layout.hidden, id] });
  const show = (id: string) => saveLayout({ order: [...tiles, ...panels, id], hidden: layout.hidden.filter((x) => x !== id) });

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;

  const setRoot = async (p: PersonListItem | null) => {
    setChoosingRoot(false);
    if (!p) return;
    try {
      const prefs = await api<{ general: Record<string, unknown> }>("GET", "/api/preferences");
      await api("PUT", "/api/preferences", { ...prefs, general: { ...prefs.general, rootPersonId: p.id } });
      setVersion((v) => v + 1);
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (data.people.total === 0) {
    return (
      <div className="card empty">
        <h1>{t("dashboard.title")}</h1>
        <p className="hint">{t("dashboard.empty")}</p>
      </div>
    );
  }

  const a = data.ancestors;
  /** Ouvre la liste des personnes derrière un chiffre. */
  const people = (kind: string, value: string | number, from?: number | null, to?: number | null) => () => onNavigate("nav.people", { list: { kind, value: String(value), from, to } });
  const allGiven = (
    <p className="panel-more">
      <button type="button" className="link" onClick={() => onNavigate("nav.givenNames")}>
        {t("dashboard.allGiven")}
      </button>
    </p>
  );
  /** La même, dans la période choisie en haut de la page. */
  const inPeriod = (kind: string, value: string) => people(kind, value, data.period.from, data.period.to);
  /** Une tranche d'années d'un tableau, réduite à la période choisie. */
  const slice = (kind: string, value: string, s: { from: number; to: number }) =>
    people(kind, value, Math.max(s.from, data.period.from ?? s.from), Math.min(s.to, data.period.to ?? s.to));
  const sources = (filters: Parameters<typeof presetFilters>[0]) => () => {
    presetFilters(filters);
    onNavigate("nav.sources");
  };
  /** Un nombre cliquable, sauf zéro : il n'y aurait rien à montrer. */
  const count = (n: number, onClick: () => void, text: string = nf.format(n)) => (n > 0 ? <Go onClick={onClick}>{text}</Go> : text);
  const rootChooser =
    role === "owner" ? (
      choosingRoot ? (
        <PersonPicker value={null} onChange={(p) => void setRoot(p)} />
      ) : (
        <button type="button" className="link" onClick={() => setChoosingRoot(true)}>
          {a ? t("dashboard.changeRoot") : t("dashboard.chooseRoot")}
        </button>
      )
    ) : null;

  return (
    <div className="dashboard">
      <div className="dashboard-head">
        <h1>
          {t("dashboard.title")} <HelpButton topic="dashboard" />
        </h1>
        <span className="hint">
          {t("dashboard.progress", { started: dateText(data.progress.startedAt), last: dateText(data.progress.lastChangeAt) })}
        </span>
        <span className="dashboard-tools">
          <span className="dashboard-period" title={t("dashboard.periodHint")}>
            {t("dashboard.periodFilter")}
            <input inputMode="numeric" maxLength={4} placeholder={t("dashboard.periodFrom")} value={period.from} onChange={(e) => setPeriod({ ...period, from: e.target.value.replace(/\D/g, "") })} aria-label={t("dashboard.periodFromLabel")} />
            {t("dashboard.periodAnd")}
            <input inputMode="numeric" maxLength={4} placeholder={t("dashboard.periodTo")} value={period.to} onChange={(e) => setPeriod({ ...period, to: e.target.value.replace(/\D/g, "") })} aria-label={t("dashboard.periodToLabel")} />
            {(period.from || period.to) && (
              <button type="button" className="icon-button" onClick={() => setPeriod({ from: "", to: "" })} title={t("dashboard.periodClear")} aria-label={t("dashboard.periodClear")}>
                <IconX size={14} />
              </button>
            )}
          </span>
          <button type="button" className={arranging ? "primary" : "secondary"} onClick={() => setArranging((v) => !v)} aria-pressed={arranging}>
            <IconAdjustmentsHorizontal size={16} /> {arranging ? t("dashboard.arrangeDone") : t("dashboard.arrange")}
          </button>
        </span>
      </div>
      {data.backup?.reminderDue && <DownloadReminder lastDownloadAt={data.backup.lastDownloadAt} />}
      {(data.period.from !== null || data.period.to !== null) && (
        <p className="hint dashboard-period-note">
          {t("dashboard.periodNote", { from: data.period.from ?? "…", to: data.period.to ?? "…" })}
        </p>
      )}
      {arranging && (
        <div className="dashboard-arrange">
          <span className="hint">{t("dashboard.arrangeHint")}</span>
          {/* Toujours là (grisée s'il n'y a rien à rajouter) : retirer un bloc ne décale pas les autres sous la souris. */}
          {(
            <label className="dashboard-add">
              <IconPlus size={16} aria-hidden="true" />
              <select value="" disabled={hidden.length === 0} onChange={(e) => e.target.value && show(e.target.value)} aria-label={t("dashboard.add")}>
                <option value="">{hidden.length === 0 ? t("dashboard.addNone") : t("dashboard.add")}</option>
                {hidden.map((id) => (
                  <option key={id} value={id}>
                    {t(`dashboard.block.${id}` as TextKey)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="link" onClick={() => saveLayout({ order: [], hidden: [] })}>
            {t("dashboard.arrangeReset")}
          </button>
        </div>
      )}

      <div className="tiles">
      {tiles.map((id) => {
        const block = tileBlock(id);
        return block ? (
          <Block key={id} id={id} arranging={arranging} first={tiles[0] === id} last={tiles.at(-1) === id} onMove={(step) => move(tiles, id, step)} onHide={() => hide(id)}>
            {block}
          </Block>
        ) : null;
      })}
      </div>

      <div className="panels">
      {panels.map((id) => {
        const block = panelBlock(id);
        return block ? (
          <Block key={id} id={id} arranging={arranging} wide={id === "periods"} first={panels[0] === id} last={panels.at(-1) === id} onMove={(step) => move(panels, id, step)} onHide={() => hide(id)}>
            {block}
          </Block>
        ) : null;
      })}
      </div>
    </div>
  );

  function tileBlock(id: (typeof TILES)[number]): ReactNode {
    if (!data) return null;
    switch (id) {
      case "people":
        return (
          <Tile icon={<IconUsers size={18} />} title={t("nav.people")} onDetail={() => onNavigate("nav.people")}>
          <Big value={data.people.total} />
          <p className="tile-line">{count(data.people.recent, people("recent", ""), t("dashboard.recentPeople", { n: nf.format(data.people.recent) }))}</p>
          <p className="tile-line">
            {([["M", data.people.male], ["F", data.people.female], ["U", data.people.unknown]] as const).map(([sex, n], i) => (
              <Fragment key={sex}>
                {i > 0 && " · "}
                {count(n, people("sex", sex), t(`dashboard.sex.${sex}`, { n: nf.format(n) }))}
              </Fragment>
            ))}
          </p>
          {data.people.living !== null && <p className="tile-line">{count(data.people.living, people("living", ""), t("dashboard.living", { n: nf.format(data.people.living) }))}</p>}
        </Tile>
        );
      case "ancestors":
        return (
          <Tile icon={<IconBinaryTree size={18} />} title={t("dashboard.ancestors")} onDetail={a ? () => onNavigate("nav.tree") : undefined}>
          {a ? (
            <>
              <Big value={a.total} onClick={people("generation", "all")} />
              <p className="tile-line">{t("dashboard.ofRoot", { name: a.rootName })}</p>
              <p className="tile-line">{t("dashboard.monthAgo", { n: nf.format(a.monthAgo) })}</p>
            </>
          ) : (
            <p className="tile-line">{role === "owner" ? t("dashboard.noRoot") : t("dashboard.noRootReader")}</p>
          )}
          {rootChooser}
        </Tile>
        );
      case "events":
        return (
          <Tile icon={<IconCalendarEvent size={18} />} title={t("dashboard.events")}>
          <div className="tile-counts">
            {(
              [
                ["event.BIRT", data.events.birth, inPeriod("event", "BIRT")],
                ["event.BAPM", data.events.baptism, inPeriod("event", "BAPM")],
                ["dashboard.unions", data.unions.total, inPeriod("union", "all")],
                ["event.DEAT", data.events.death, inPeriod("event", "DEAT")],
                ["event.BURI", data.events.burial, inPeriod("event", "BURI")],
              ] as [TextKey, number, () => void][]
            ).map(([key, n, open]) => (
              <button key={key} type="button" disabled={n === 0} onClick={open} title={t("dashboard.seePeople")}>
                <span>{t(key)}</span>
                <strong>{nf.format(n)}</strong>
              </button>
            ))}
          </div>
          {data.unions.total > data.unions.married && (
            <p className="tile-line" title={t("dashboard.unionsHint")}>
              {t("dashboard.unionsDetail")}{" "}
              {(["married", "pacs", "free", "other"] as const)
                .filter((k) => data.unions[k] > 0)
                .map((k, i) => (
                  <Fragment key={k}>
                    {i > 0 && " · "}
                    <Go onClick={inPeriod("union", k)}>
                      {t(`dashboard.unions.${k}`)} {nf.format(data.unions[k])}
                    </Go>
                  </Fragment>
                ))}
            </p>
          )}
        </Tile>
        );
      case "sources":
        return (
          <Tile icon={<IconBooks size={18} />} title={t("nav.sources")} onDetail={() => onNavigate("nav.sources")}>
          <Big value={data.sources.total} />
          <p className="tile-line">{count(data.sources.recent, sources({ recent: true }), t("dashboard.recentSources", { n: nf.format(data.sources.recent) }))}</p>
          <p className="tile-line">{count(data.sources.bare, sources({ image: false, transcription: false, notes: false }), t("dashboard.bareSources", { n: nf.format(data.sources.bare) }))}</p>
        </Tile>
        );
      case "places":
        return (
          <Tile icon={<IconMapPin size={18} />} title={t("nav.places")} onDetail={() => onNavigate("nav.places")}>
          <Big value={data.places.total} />
          <p className="tile-line">{count(data.places.total - data.places.mapped, () => onNavigate("nav.places", { filter: "unplaced" }), t("dashboard.mapped", { p: pct(data.places.mapped, data.places.total) }))}</p>
        </Tile>
        );
      case "media":
        return (
          <Tile icon={<IconPhoto size={18} />} title={t("nav.media")} onDetail={() => onNavigate("nav.media")}>
          <Big value={data.media.total} />
          <p className="tile-line">
            {t("dashboard.mediaUsed", { n: nf.format(data.media.used) })} ·{" "}
            {count(data.media.total - data.media.used, () => onNavigate("nav.media", { filter: "unused" }), t("dashboard.mediaUnused", { n: nf.format(data.media.total - data.media.used) }))}
          </p>
        </Tile>
        );
      case "census":
        return (
          <Tile icon={<IconListDetails size={18} />} title={t("nav.census")} onDetail={() => onNavigate("nav.census")}>
          <Big value={data.census.households} />
          <p className="tile-line">{t("dashboard.households")}</p>
          <p className="tile-line">{count(data.census.people, inPeriod("census", "all"), t("dashboard.censusPeople", { n: nf.format(data.census.people) }))}</p>
          {data.census.toEnter > 0 && <p className="tile-line">{count(data.census.toEnter, () => onNavigate("nav.census"), t("dashboard.censusToEnter", { n: nf.format(data.census.toEnter) }))}</p>}
        </Tile>
        );
      case "research":
        return (
          <Tile icon={<IconZoomQuestion size={18} />} title={t("nav.research")} onDetail={() => onNavigate("nav.research")}>
          <Big value={data.research.open} />
          <p className="tile-line">{t("dashboard.openResearch")}</p>
        </Tile>
        );
      case "corrections":
        return (
          <Tile icon={<IconChecklist size={18} />} title={t("nav.corrections")} onDetail={() => onNavigate("nav.corrections")}>
          <Big value={data.corrections.open} />
          <p className="tile-line">{t("dashboard.openCorrections")}</p>
        </Tile>
        );
      case "backup":
        return data.backup ? (
          <Tile icon={<IconDatabase size={18} />} title={t("dashboard.backup")} onDetail={() => onNavigate("nav.settings")}>
            <p className={`tile-status ${data.backup.alert ? "bad" : "good"}`}>
              {data.backup.alert ? <IconAlertTriangle size={18} /> : <IconCircleCheck size={18} />}
              {data.backup.alert ? t(data.backup.alert === "failed" ? "dashboard.backupFailed" : "dashboard.backupStale") : t("dashboard.backupOk")}
            </p>
            <p className="tile-line">{t("dashboard.backupLast", { date: dateText(data.backup.lastSuccessAt) })}</p>
          </Tile>
        ) : null;
    }
  }

  function panelBlock(id: (typeof PANELS)[number]): ReactNode {
    if (!data) return null;
    switch (id) {
      case "periods":
        return data.periods.length > 0 ? (
          <Panel title={t("dashboard.periods")} wide>
            <PeriodChart periods={data.periods} onOpen={(type, p) => slice("event", type, p)()} />
          </Panel>
        ) : null;
      case "generations":
        return a && a.generations.length > 0 ? (
          <Panel title={t("dashboard.generations")} hint={t("dashboard.generationsHint")}>
            <table className="table dash-table tight">
              <thead>
                <tr>
                  <th scope="col">{t("dashboard.generation")}</th>
                  <th scope="col" className="num">{t("dashboard.theoretical")}</th>
                  <th scope="col" className="num">{t("dashboard.found")}</th>
                  <th scope="col" className="num">{t("dashboard.distinct")}</th>
                  <th scope="col" className="num" title={t("dashboard.implexHint")}>{t("dashboard.implex")}</th>
                  <th scope="col" className="num" title={t("dashboard.completeness")} aria-label={t("dashboard.completeness")}>%</th>
                </tr>
              </thead>
              <tbody>
                {a.generations.map((g) => (
                  <tr key={g.generation}>
                    <td>
                      <Go onClick={people("generation", g.generation)}>{g.generation}</Go>
                    </td>
                    <td className="num">{nf.format(g.theoretical)}</td>
                    <td className="num">{nf.format(g.found)}</td>
                    <td className="num">
                      <Go onClick={people("generation", g.generation)}>{nf.format(g.distinct)}</Go>
                    </td>
                    <td className="num">{g.implex > 0 ? percent(g.implex) : "—"}</td>
                    <td className="num" title={t("dashboard.completeness")}>
                      {pct(g.found, g.theoretical)} %
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>{t("dashboard.total")}</th>
                  <td className="num">{nf.format(a.implex.found)}</td>
                  <td className="num">{nf.format(a.implex.distinct)}</td>
                  <td className="num">
                    <strong>{percent(a.implex.rate)}</strong>
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </Panel>
        ) : null;
      case "relatedCouples":
        return (
          <Panel title={t("dashboard.relatedCouples", { n: nf.format(data.related.couples) })} hint={t("dashboard.relatedCouplesHint")}>
            <RelatedCouples version={data} onOpen={onOpenPerson} />
          </Panel>
        );
      case "crossings":
        return a ? (
          <Panel title={t("dashboard.crossings", { n: nf.format(data.related.crossings) })} hint={t("dashboard.crossingsHint", { name: a.rootName })}>
            <Crossings version={data} onOpen={onOpenPerson} />
          </Panel>
        ) : null;
      case "multipleBirths":
        return (
          <Panel title={t("dashboard.multipleBirths", { n: nf.format(data.related.multipleBirths.births) })}>
            <MultipleBirths version={data} onOpen={onOpenPerson} onList={(value) => people("births", value)()} />
          </Panel>
        );
      case "largeSiblings":
        return data.siblings.top.length > 0 ? (
          <Panel title={t("dashboard.largeSiblings", { n: nf.format(data.siblings.total) })} hint={t("dashboard.largeSiblingsHint", { n: data.siblings.minimum })}>
            <ul className="plain-list dash-list">
              {data.siblings.top.map((s) => (
                <li key={s.familyId}>
                  <strong>
                    <Go onClick={people("siblings", s.familyId)}>{t("dashboard.childrenCount", { n: s.children })}</Go>
                  </strong>{" "}
                  {s.from !== null && <span className="hint">{s.from === s.to ? s.from : `${s.from}–${s.to}`}</span>}
                  <br />
                  {s.parents.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && t("common.and")}
                      <button type="button" className="link" onClick={() => onOpenPerson(p.id)}>
                        {p.name || t("dashboard.unnamed")}
                      </button>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </Panel>
        ) : null;
      case "unsourced":
        return a ? (
          <Panel title={t("dashboard.unsourced")} hint={t("dashboard.unsourcedHint")}>
            <table className="table dash-table">
              <thead>
                <tr>
                  <th scope="col">{t("dashboard.generation")}</th>
                  <th scope="col" className="num">{t("dashboard.acts")}</th>
                  <th scope="col" className="num">{t("dashboard.unsourcedCount")}</th>
                  <th scope="col">{t("dashboard.sourcedShare")}</th>
                </tr>
              </thead>
              <tbody>
                {a.unsourced
                  .filter((g) => g.acts > 0)
                  .map((g) => (
                    <tr key={g.generation}>
                      <td>{g.generation}</td>
                      <td className="num">{nf.format(g.acts)}</td>
                      <td className="num">{count(g.unsourced, people("unsourced", g.generation))}</td>
                      <td>
                        <Meter value={pct(g.acts - g.unsourced, g.acts)} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Panel>
        ) : null;
      case "censusYears": {
        const years = data.census.years;
        const found = years.reduce((n, y) => n + y.found, 0);
        const missing = years.reduce((n, y) => n + y.missing, 0);
        const share = (f: number, m: number) => (f + m > 0 ? `${pct(f, f + m)} %` : "—");
        return years.length > 0 ? (
          <Panel title={t("dashboard.censusYears")} hint={a ? t("dashboard.censusYearsHint", { name: a.rootName }) : undefined}>
            <div className="dash-scroll census-years">
            <table className="table dash-table tight">
              <thead>
                <tr>
                  <th scope="col">{t("dashboard.censusYear")}</th>
                  <th scope="col" className="num">{t("dashboard.censusHouseholds")}</th>
                  <th scope="col" className="num">{t("dashboard.censusPersons")}</th>
                  {a && (
                    <>
                      <th scope="col" className="num" title={t("dashboard.censusFoundHint")}>{t("dashboard.ancestors")}</th>
                      <th scope="col" className="num" title={t("dashboard.censusMissingHint")}>{t("dashboard.censusMissing")}</th>
                      <th scope="col" className="num" title={t("dashboard.censusShare")} aria-label={t("dashboard.censusShare")}>%</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {years.map((y) => (
                  <tr key={y.year}>
                    <td>{y.year}</td>
                    <td className="num">{y.households > 0 ? <Go title={t("dashboard.censusSee")} onClick={() => onNavigate("nav.census", { filter: String(y.year) })}>{nf.format(y.households)}</Go> : "—"}</td>
                    <td className="num">{y.people > 0 ? count(y.people, people("census", y.year)) : "—"}</td>
                    {a && (
                      <>
                        <td className="num">{y.found > 0 ? count(y.found, people("censusFound", y.year)) : "—"}</td>
                        <td className="num">{count(y.missing, people("censusMissing", y.year))}</td>
                        <td className="num" title={t("dashboard.censusShare")}>{share(y.found, y.missing)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
              {a && (
                <tfoot>
                  <tr>
                    <th scope="row">{t("dashboard.total")}</th>
                    <td className="num">{nf.format(data.census.households)}</td>
                    <td className="num" title={t("dashboard.censusDistinct")}>{nf.format(data.census.people)}</td>
                    <td className="num">{nf.format(found)}</td>
                    <td className="num">{nf.format(missing)}</td>
                    <td className="num">
                      <strong>{share(found, missing)}</strong>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
            </div>
          </Panel>
        ) : null;
      }
      case "unionAge":
        return data.unionAge.length > 0 ? (
          <Panel title={t("dashboard.unionAge")} hint={t("dashboard.unionAgeHint")}>
            <table className="table dash-table">
              <thead>
                <tr>
                  <th scope="col">{t("dashboard.period")}</th>
                  <th scope="col" className="num">{t("dashboard.men")}</th>
                  <th scope="col" className="num">{t("dashboard.women")}</th>
                </tr>
              </thead>
              <tbody>
                {data.unionAge.map((u) => (
                  <tr key={u.from}>
                    <td>
                      {u.from}–{u.to}
                    </td>
                    <td className="num">{u.men === null ? "—" : <Go onClick={slice("unionAge", "M", u)}>{t("dashboard.ageOf", { age: String(u.men).replace(".", ","), n: u.menCount })}</Go>}</td>
                    <td className="num">{u.women === null ? "—" : <Go onClick={slice("unionAge", "F", u)}>{t("dashboard.ageOf", { age: String(u.women).replace(".", ","), n: u.womenCount })}</Go>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        ) : null;
      case "researchByDepartment":
        return data.research.byDepartment.length > 0 ? (
          <Panel title={t("dashboard.researchByDepartment")}>
            <RankedList items={data.research.byDepartment.map((d) => ({ name: d.code ?? t("dashboard.noDepartment"), count: d.count, open: () => onNavigate("nav.research", { filter: d.code ?? NO_DEPARTMENT }) }))} />
          </Panel>
        ) : null;
      case "surnames":
        return data.names.topSurnames.length > 0 ? (
          <Panel title={t("dashboard.surnames", { n: nf.format(data.names.surnames) })}>
            <RankedList items={data.names.topSurnames.map((r) => ({ ...r, open: people("surname", r.name) }))} />
          </Panel>
        ) : null;
      case "given":
        return data.names.topGiven.length > 0 ? (
          <Panel title={t("dashboard.given", { n: nf.format(data.names.given) })}>
            <RankedList items={data.names.topGiven.map((r) => ({ ...r, open: people("given", r.name) }))} />
            {allGiven}
          </Panel>
        ) : null;
      case "rareGiven":
        return data.names.rareGiven.length > 0 ? (
          <Panel title={t("dashboard.rareGiven")} hint={t("dashboard.rareGivenHint")}>
            <ul className="plain-list dash-list">
              {data.names.rareGiven.map((r) => (
                <li key={r.name}>
                  <strong>
                    <Go onClick={people("anyGiven", r.name)}>{r.name}</Go>
                  </strong>{" "}
                  <span className="hint">{r.births === 0 ? t("dashboard.rareAbsent") : t("dashboard.rareBirths", { n: nf.format(r.births) })}</span>
                  <br />
                  {r.bearers.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && ", "}
                      <button type="button" className="link" onClick={() => onOpenPerson(p.id)}>
                        {p.name}
                      </button>
                      {p.year !== null && ` (${p.year})`}
                    </span>
                  ))}
                  {r.persons > r.bearers.length && (
                    <span className="hint">
                      {" "}
                      <Go onClick={people("anyGiven", r.name)}>{t("dashboard.rareMore", { n: nf.format(r.persons - r.bearers.length) })}</Go>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {allGiven}
          </Panel>
        ) : null;
      case "occupations":
        return data.names.topOccupations.length > 0 ? (
          <Panel title={t("dashboard.occupations", { n: nf.format(data.names.occupations) })}>
            <RankedList items={data.names.topOccupations.map((r) => ({ ...r, open: people("occupation", r.name) }))} />
          </Panel>
        ) : null;
      case "topPlaces":
        return data.places.top.length > 0 ? (
          <Panel title={t("dashboard.topPlaces")}>
            <RankedList items={data.places.top.map((r) => ({ ...r, open: () => onNavigate("nav.places", { placeId: r.id }) }))} />
          </Panel>
        ) : null;
      case "birthdays":
        return role !== "reader" || data.birthdays.length > 0 ? (
          <Panel title={t("dashboard.birthdays")} icon={<IconCake size={18} />}>
            {data.birthdays.length === 0 ? (
              <p className="hint">{t("dashboard.noBirthdays")}</p>
            ) : (
              <ul className="plain-list dash-list">
                {data.birthdays.map((b) => (
                  <li key={b.personId}>
                    <button type="button" className="link" onClick={() => onOpenPerson(b.personId)}>
                      {b.name}
                    </button>{" "}
                    <span className="hint">
                      {b.days === 0 ? t("dashboard.today", { age: b.age }) : t("dashboard.inDays", { days: b.days, age: b.age })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ) : null;
      case "ephemeris":
        return (
          <Panel title={t("dashboard.ephemeris")} icon={<IconCalendarEvent size={18} />}>
          {data.ephemeris.length === 0 ? (
            <p className="hint">{t("dashboard.noEphemeris")}</p>
          ) : (
            <ul className="plain-list dash-list">
              {data.ephemeris.map((e, i) => (
                <li key={i}>
                  <strong>{e.year ?? "?"}</strong> · {eventLabel(e.type)} :{" "}
                  {e.people.map((p, j) => (
                    <span key={p.id}>
                      {j > 0 && t("common.and")}
                      <button type="button" className="link" onClick={() => onOpenPerson(p.id)}>
                        {p.name}
                      </button>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        );
      case "origins":
        return a && a.origins.length > 0 ? (
          <Panel title={t("dashboard.origins")} hint={t("dashboard.originsHint", { n: nf.format(a.originsUnknown) })}>
            <RankedList items={a.origins.map((r) => ({ ...r, open: inPeriod("origin", r.name) }))} />
          </Panel>
        ) : null;
      case "spouseGap":
        return data.spouseGap.length > 0 ? (
          <Panel title={t("dashboard.spouseGap")} hint={t("dashboard.spouseGapHint")}>
            <table className="table dash-table">
              <thead>
                <tr>
                  <th scope="col">{t("dashboard.period")}</th>
                  <th scope="col" className="num">{t("dashboard.gapAverage")}</th>
                  <th scope="col" className="num">{t("dashboard.gapManOlder")}</th>
                  <th scope="col" className="num">{t("dashboard.gapWomanOlder")}</th>
                  <th scope="col" className="num">{t("dashboard.gapCouples")}</th>
                </tr>
              </thead>
              <tbody>
                {data.spouseGap.map((g) => (
                  <tr key={g.from}>
                    <td>
                      {g.from}–{g.to}
                    </td>
                    <td className="num">{g.average === null ? "—" : t(Math.abs(g.average) < 2 ? "dashboard.year" : "dashboard.years", { n: String(g.average).replace(".", ",") })}</td>
                    <td className="num">{count(g.manOlder, slice("spouseGap", "man", g), `${pct(g.manOlder, g.count)} %`)}</td>
                    <td className="num">{count(g.womanOlder, slice("spouseGap", "woman", g), `${pct(g.womanOlder, g.count)} %`)}</td>
                    <td className="num">{count(g.count, slice("spouseGap", "all", g))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        ) : null;
    }
  }
}

/** Un bloc du tableau de bord ; en mode « Personnaliser », ses boutons pour le déplacer ou le retirer. */
function Block({ id, arranging, wide, first, last, onMove, onHide, children }: { id: string; arranging: boolean; wide?: boolean; first: boolean; last: boolean; onMove: (step: -1 | 1) => void; onHide: () => void; children: ReactNode }) {
  const name = t(`dashboard.block.${id}` as TextKey);
  return (
    <div className={`dash-block${wide ? " wide" : ""}${arranging ? " arranging" : ""}`}>
      {children}
      {arranging && (
        <span className="dash-block-tools">
          <button type="button" className="icon-button" onClick={() => onMove(-1)} disabled={first} title={t("dashboard.moveBefore", { name })} aria-label={t("dashboard.moveBefore", { name })}>
            <IconArrowLeft size={14} />
          </button>
          <button type="button" className="icon-button" onClick={() => onMove(1)} disabled={last} title={t("dashboard.moveAfter", { name })} aria-label={t("dashboard.moveAfter", { name })}>
            <IconArrowRight size={14} />
          </button>
          <button type="button" className="icon-button" onClick={onHide} title={t("dashboard.hide", { name })} aria-label={t("dashboard.hide", { name })}>
            <IconX size={14} />
          </button>
        </span>
      )}
    </div>
  );
}

function Tile({ icon, title, onDetail, children }: { icon: ReactNode; title: string; onDetail?: () => void; children: ReactNode }) {
  return (
    <section className="card tile">
      <h2 className="tile-title">
        {icon} {title}
      </h2>
      <div className="tile-body">{children}</div>
      {onDetail && (
        <button type="button" className="link tile-detail" onClick={onDetail}>
          {t("dashboard.detail")}
        </button>
      )}
    </section>
  );
}

function Big({ value, onClick }: { value: number; onClick?: () => void }) {
  return <p className="tile-big">{onClick && value > 0 ? <Go onClick={onClick}>{nf.format(value)}</Go> : nf.format(value)}</p>;
}

function Panel({ title, hint, icon, wide, children }: { title: string; hint?: string; icon?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`card panel${wide ? " wide" : ""}`}>
      <h2 className="panel-title">
        {icon} {title}
      </h2>
      {hint && <p className="hint panel-hint">{hint}</p>}
      {children}
    </section>
  );
}

/** Barre de remplissage avec son pourcentage écrit à côté. */
function Meter({ value }: { value: number }) {
  return (
    <span className="meter" role="img" aria-label={`${value} %`}>
      <span className="meter-track">
        <span className="meter-fill" style={{ width: `${Math.min(100, value)}%` }} />
      </span>
      <span className="meter-value">{value} %</span>
    </span>
  );
}

/** Liste classée : nom, barre proportionnelle au plus grand, nombre ; toute la ligne mène au détail. */
function RankedList({ items }: { items: (Ranked & { open: () => void })[] }) {
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <ol className="ranked">
      {items.map((i) => (
        <li key={i.name}>
          <button type="button" onClick={i.open} title={i.name}>
            <span className="ranked-name">{i.name}</span>
            <span className="ranked-bar">
              <span style={{ width: `${(i.count / max) * 100}%` }} />
            </span>
            <span className="ranked-count">{nf.format(i.count)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/**
 * Naissances et décès par quart de siècle : barres groupées, une seule échelle,
 * légende, valeur exacte au survol (et dans le tableau dépliable dessous). Un
 * clic sur une barre ouvre les personnes ; la moitié gauche de chaque période vaut
 * pour les naissances, la droite pour les décès, pour viser une petite barre.
 */
function PeriodChart({ periods, onOpen }: { periods: Dashboard["periods"]; onOpen: (type: "BIRT" | "DEAT", period: { from: number; to: number }) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...periods.flatMap((p) => [p.births, p.deaths]), 1);
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const H = 180;
  const groupW = 34;
  const bar = 12;
  const left = 36;
  const W = left + periods.length * groupW + 8;
  const y = (v: number) => H - (v / top) * H;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const shown = hover === null ? null : periods[hover]!;
  return (
    <div className="period-chart">
      <div className="chart-legend">
        <span>
          <i className="swatch series-1" /> {t("dashboard.births")}
        </span>
        <span>
          <i className="swatch series-2" /> {t("dashboard.deaths")}
        </span>
        <span className="hint chart-readout" aria-live="polite">
          {shown ? t("dashboard.periodReadout", { from: shown.from, to: shown.to, b: shown.births, d: shown.deaths }) : t("dashboard.hoverHint")}
        </span>
      </div>
      <div className="chart-scroll">
        <svg width={W} height={H + 30} role="img" aria-label={t("dashboard.periods")}>
          {ticks.map((v) => (
            <g key={v}>
              <line className="grid" x1={left} x2={W} y1={y(v) + 4} y2={y(v) + 4} />
              <text className="axis" x={left - 6} y={y(v) + 8} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {periods.map((p, i) => {
            const x = left + i * groupW + (groupW - 2 * bar - 2) / 2;
            return (
              <g key={p.from} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={hover === i ? "active" : undefined}>
                <rect className="hover" x={left + i * groupW} y={0} width={groupW} height={H + 30} />
                <BarRect x={x} y={y(p.births) + 4} h={H - y(p.births)} w={bar} className="series-1" />
                <BarRect x={x + bar + 2} y={y(p.deaths) + 4} h={H - y(p.deaths)} w={bar} className="series-2" />
                {p.births > 0 && <rect className="hit" x={left + i * groupW} y={0} width={groupW / 2} height={H + 4} onClick={() => onOpen("BIRT", p)} />}
                {p.deaths > 0 && <rect className="hit" x={left + i * groupW + groupW / 2} y={0} width={groupW / 2} height={H + 4} onClick={() => onOpen("DEAT", p)} />}
                {i % Math.max(1, Math.ceil(periods.length / 12)) === 0 && (
                  <text className="axis" x={left + i * groupW + groupW / 2} y={H + 22} textAnchor="middle">
                    {p.from}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <details className="chart-table">
        <summary>{t("dashboard.asTable")}</summary>
        <table className="table dash-table">
          <thead>
            <tr>
              <th scope="col">{t("dashboard.period")}</th>
              <th scope="col" className="num">{t("dashboard.births")}</th>
              <th scope="col" className="num">{t("dashboard.deaths")}</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.from}>
                <td>
                  {p.from}–{p.to}
                </td>
                <td className="num">{p.births > 0 ? <Go onClick={() => onOpen("BIRT", p)}>{p.births}</Go> : 0}</td>
                <td className="num">{p.deaths > 0 ? <Go onClick={() => onOpen("DEAT", p)}>{p.deaths}</Go> : 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** Barre arrondie en haut seulement, posée sur la ligne de base. */
function BarRect({ x, y, w, h, className }: { x: number; y: number; w: number; h: number; className: string }) {
  if (h <= 0) return null;
  const r = Math.min(4, h, w / 2);
  return <path className={className} d={`M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`} />;
}

function niceStep(max: number): number {
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough || 1));
  // Des effectifs : jamais de graduation à 0,5.
  return Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? power * 10);
}
