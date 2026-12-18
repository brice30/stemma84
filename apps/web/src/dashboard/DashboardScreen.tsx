/**
 * Écran « Accueil » : le tableau de bord de l'arbre (inspiré de Heredis).
 *
 * En haut, les chiffres clés en tuiles, chacune avec un bouton « Détail » vers
 * l'écran correspondant. Puis les graphiques et tableaux : naissances et décès
 * par période, ascendants par génération (avec les implexes), actes non sourcés
 * par génération, âge à la première union, recherches par département, noms,
 * prénoms, professions et communes les plus fréquents, anniversaires à venir et
 * éphéméride du jour.
 *
 * Les ancêtres partent de la personne de référence (Sosa 1), que le
 * propriétaire choisit ici.
 */
import { useEffect, useState, type ReactNode } from "react";
import {
  IconAlertTriangle,
  IconBooks,
  IconCake,
  IconCalendarEvent,
  IconChecklist,
  IconCircleCheck,
  IconDatabase,
  IconPhoto,
  IconMapPin,
  IconUsers,
  IconZoomQuestion,
  IconBinaryTree,
} from "@tabler/icons-react";
import type { Role } from "../api.ts";
import { api } from "../api.ts";
import { errorText, hasText, t, type TextKey } from "../i18n.ts";
import { PersonPicker } from "../research/PersonPicker.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";

interface Ranked {
  name: string;
  count: number;
}
interface Dashboard {
  progress: { startedAt: string | null; lastChangeAt: string | null };
  people: { total: number; recent: number; male: number; female: number; unknown: number; living: number | null };
  events: { birth: number; baptism: number; union: number; death: number; burial: number };
  places: { total: number; mapped: number; top: Ranked[] };
  sources: { total: number; recent: number; bare: number };
  names: { surnames: number; topSurnames: Ranked[]; given: number; topGiven: Ranked[]; occupations: number; topOccupations: Ranked[] };
  media: { total: number; used: number };
  periods: { from: number; to: number; births: number; deaths: number }[];
  unionAge: { from: number; to: number; men: number | null; menCount: number; women: number | null; womenCount: number }[];
  ancestors: {
    rootId: string;
    rootName: string;
    total: number;
    monthAgo: number;
    generations: { generation: number; theoretical: number; found: number; distinct: number }[];
    unsourced: { generation: number; acts: number; unsourced: number }[];
  } | null;
  research: { open: number; byDepartment: { code: string | null; count: number }[] };
  corrections: { open: number };
  birthdays: { personId: string; name: string; date: string; days: number; age: number }[];
  ephemeris: { type: string; year: number | null; people: { id: string; name: string }[] }[];
  backup: { alert: string | null; lastSuccessAt: string | null } | null;
}

export type DashboardTarget = "nav.people" | "nav.tree" | "nav.sources" | "nav.media" | "nav.places" | "nav.research" | "nav.corrections" | "nav.settings";

const nf = new Intl.NumberFormat("fr-FR");
const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "—");
const eventLabel = (type: string) => {
  const key = `event.${type}`;
  return hasText(key) ? t(key) : type;
};

export function DashboardScreen({ role, onNavigate, onOpenPerson }: { role: Role; onNavigate: (target: DashboardTarget) => void; onOpenPerson: (id: string) => void }) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [choosingRoot, setChoosingRoot] = useState(false);

  useEffect(() => {
    api<Dashboard>("GET", "/api/dashboard")
      .then(setData)
      .catch((e) => setError(errorText(e)));
  }, [version]);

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
        <h1>{t("dashboard.title")}</h1>
        <span className="hint">
          {t("dashboard.progress", { started: dateText(data.progress.startedAt), last: dateText(data.progress.lastChangeAt) })}
        </span>
      </div>

      <div className="tiles">
        <Tile icon={<IconUsers size={18} />} title={t("nav.people")} onDetail={() => onNavigate("nav.people")}>
          <Big value={data.people.total} />
          <p className="tile-line">{t("dashboard.recentPeople", { n: nf.format(data.people.recent) })}</p>
          <p className="tile-line">{t("dashboard.sexes", { m: nf.format(data.people.male), f: nf.format(data.people.female), u: nf.format(data.people.unknown) })}</p>
          {data.people.living !== null && <p className="tile-line">{t("dashboard.living", { n: nf.format(data.people.living) })}</p>}
        </Tile>

        <Tile icon={<IconBinaryTree size={18} />} title={t("dashboard.ancestors")} onDetail={a ? () => onNavigate("nav.tree") : undefined}>
          {a ? (
            <>
              <Big value={a.total} />
              <p className="tile-line">{t("dashboard.ofRoot", { name: a.rootName })}</p>
              <p className="tile-line">{t("dashboard.monthAgo", { n: nf.format(a.monthAgo) })}</p>
            </>
          ) : (
            <p className="tile-line">{role === "owner" ? t("dashboard.noRoot") : t("dashboard.noRootReader")}</p>
          )}
          {rootChooser}
        </Tile>

        <Tile icon={<IconCalendarEvent size={18} />} title={t("dashboard.events")}>
          <dl className="tile-counts">
            {(
              [
                ["event.BIRT", data.events.birth],
                ["event.BAPM", data.events.baptism],
                ["event.MARR", data.events.union],
                ["event.DEAT", data.events.death],
                ["event.BURI", data.events.burial],
              ] as [TextKey, number][]
            ).map(([key, n]) => (
              <div key={key}>
                <dt>{t(key)}</dt>
                <dd>{nf.format(n)}</dd>
              </div>
            ))}
          </dl>
        </Tile>

        <Tile icon={<IconBooks size={18} />} title={t("nav.sources")} onDetail={() => onNavigate("nav.sources")}>
          <Big value={data.sources.total} />
          <p className="tile-line">{t("dashboard.recentSources", { n: nf.format(data.sources.recent) })}</p>
          <p className="tile-line">{t("dashboard.bareSources", { n: nf.format(data.sources.bare) })}</p>
        </Tile>

        <Tile icon={<IconMapPin size={18} />} title={t("nav.places")} onDetail={() => onNavigate("nav.places")}>
          <Big value={data.places.total} />
          <p className="tile-line">{t("dashboard.mapped", { p: pct(data.places.mapped, data.places.total) })}</p>
        </Tile>

        <Tile icon={<IconPhoto size={18} />} title={t("nav.media")} onDetail={() => onNavigate("nav.media")}>
          <Big value={data.media.total} />
          <p className="tile-line">{t("dashboard.mediaUse", { used: nf.format(data.media.used), unused: nf.format(data.media.total - data.media.used) })}</p>
        </Tile>

        <Tile icon={<IconZoomQuestion size={18} />} title={t("nav.research")} onDetail={() => onNavigate("nav.research")}>
          <Big value={data.research.open} />
          <p className="tile-line">{t("dashboard.openResearch")}</p>
        </Tile>

        <Tile icon={<IconChecklist size={18} />} title={t("nav.corrections")} onDetail={() => onNavigate("nav.corrections")}>
          <Big value={data.corrections.open} />
          <p className="tile-line">{t("dashboard.openCorrections")}</p>
        </Tile>

        {data.backup && (
          <Tile icon={<IconDatabase size={18} />} title={t("dashboard.backup")} onDetail={() => onNavigate("nav.settings")}>
            <p className={`tile-status ${data.backup.alert ? "bad" : "good"}`}>
              {data.backup.alert ? <IconAlertTriangle size={18} /> : <IconCircleCheck size={18} />}
              {data.backup.alert ? t(data.backup.alert === "failed" ? "dashboard.backupFailed" : "dashboard.backupStale") : t("dashboard.backupOk")}
            </p>
            <p className="tile-line">{t("dashboard.backupLast", { date: dateText(data.backup.lastSuccessAt) })}</p>
          </Tile>
        )}
      </div>

      <div className="panels">
        {data.periods.length > 0 && (
          <Panel title={t("dashboard.periods")} wide>
            <PeriodChart periods={data.periods} />
          </Panel>
        )}

        {a && a.generations.length > 0 && (
          <Panel title={t("dashboard.generations")} hint={t("dashboard.generationsHint")}>
            <table className="table dash-table">
              <thead>
                <tr>
                  <th scope="col">{t("dashboard.generation")}</th>
                  <th scope="col" className="num">{t("dashboard.theoretical")}</th>
                  <th scope="col" className="num">{t("dashboard.found")}</th>
                  <th scope="col" className="num">{t("dashboard.distinct")}</th>
                  <th scope="col">{t("dashboard.completeness")}</th>
                </tr>
              </thead>
              <tbody>
                {a.generations.map((g) => (
                  <tr key={g.generation}>
                    <td>{g.generation}</td>
                    <td className="num">{nf.format(g.theoretical)}</td>
                    <td className="num">{nf.format(g.found)}</td>
                    <td className="num">{nf.format(g.distinct)}</td>
                    <td>
                      <Meter value={pct(g.found, g.theoretical)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

        {a && (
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
                      <td className="num">{nf.format(g.unsourced)}</td>
                      <td>
                        <Meter value={pct(g.acts - g.unsourced, g.acts)} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Panel>
        )}

        {data.unionAge.length > 0 && (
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
                    <td className="num">{u.men === null ? "—" : t("dashboard.ageOf", { age: String(u.men).replace(".", ","), n: u.menCount })}</td>
                    <td className="num">{u.women === null ? "—" : t("dashboard.ageOf", { age: String(u.women).replace(".", ","), n: u.womenCount })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

        {data.research.byDepartment.length > 0 && (
          <Panel title={t("dashboard.researchByDepartment")}>
            <RankedList items={data.research.byDepartment.map((d) => ({ name: d.code ?? t("dashboard.noDepartment"), count: d.count }))} />
          </Panel>
        )}

        {data.names.topSurnames.length > 0 && (
          <Panel title={t("dashboard.surnames", { n: nf.format(data.names.surnames) })}>
            <RankedList items={data.names.topSurnames} />
          </Panel>
        )}
        {data.names.topGiven.length > 0 && (
          <Panel title={t("dashboard.given", { n: nf.format(data.names.given) })}>
            <RankedList items={data.names.topGiven} />
          </Panel>
        )}
        {data.names.topOccupations.length > 0 && (
          <Panel title={t("dashboard.occupations", { n: nf.format(data.names.occupations) })}>
            <RankedList items={data.names.topOccupations} />
          </Panel>
        )}
        {data.places.top.length > 0 && (
          <Panel title={t("dashboard.topPlaces")}>
            <RankedList items={data.places.top} />
          </Panel>
        )}

        {role !== "reader" && (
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
        )}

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
      </div>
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

function Big({ value }: { value: number }) {
  return <p className="tile-big">{nf.format(value)}</p>;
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

/** Liste classée : nom, barre proportionnelle au plus grand, nombre. */
function RankedList({ items }: { items: Ranked[] }) {
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <ol className="ranked">
      {items.map((i) => (
        <li key={i.name}>
          <span className="ranked-name">{i.name}</span>
          <span className="ranked-bar">
            <span style={{ width: `${(i.count / max) * 100}%` }} />
          </span>
          <span className="ranked-count">{nf.format(i.count)}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Naissances et décès par quart de siècle : barres groupées, une seule échelle,
 * légende, valeur exacte au survol (et dans le tableau dépliable dessous).
 */
function PeriodChart({ periods }: { periods: Dashboard["periods"] }) {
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
                <rect className="hit" x={left + i * groupW} y={0} width={groupW} height={H + 30} />
                <BarRect x={x} y={y(p.births) + 4} h={H - y(p.births)} w={bar} className="series-1" />
                <BarRect x={x + bar + 2} y={y(p.deaths) + 4} h={H - y(p.deaths)} w={bar} className="series-2" />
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
                <td className="num">{p.births}</td>
                <td className="num">{p.deaths}</td>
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
