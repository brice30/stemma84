/**
 * Menu de gauche. Les écrans de tous les jours restent visibles ; « Suivi » et
 * « Outils » se déplient d'un clic. Tout le menu se réduit à ses icônes, pour
 * laisser la place à l'arbre. Ces choix sont retenus sur l'appareil. Sur
 * téléphone, le menu est une seule ligne qui défile : tout y est déplié.
 */
import { useState, type ComponentType } from "react";
import { IconChevronDown, IconChevronsLeft, IconChevronsRight, IconRefresh, IconSettings, IconHome, IconUsers, IconSitemap, IconTimeline, IconBooks, IconPhoto, IconMapPin, IconListCheck, IconZoomQuestion, IconNotebook, IconRoute, IconUsersGroup, IconChecklist, IconRobot, IconMessages, IconHistory, IconTool, IconShieldCheck, IconEraser, IconFileImport, IconSignature, IconCalendarEvent, IconBook2, IconListDetails } from "@tabler/icons-react";
import { t, type TextKey } from "./i18n.ts";
import type { SettingsTab } from "./settings/SettingsScreen.tsx";

type IconType = ComponentType<{ size?: number; stroke?: number; className?: string }>;
/** Menu de gauche : une entrée simple, ou un groupe et ses sous-menus (`short` : le nom écrit dans le menu, l'autre en infobulle). */
type NavEntry = { key: TextKey; icon: IconType; children?: { key: TextKey; icon: IconType; short?: TextKey }[] };
export const NAV: NavEntry[] = [
  { key: "nav.home", icon: IconHome },
  { key: "nav.people", icon: IconUsers },
  { key: "nav.tree", icon: IconSitemap },
  { key: "nav.chronology", icon: IconTimeline },
  { key: "nav.sources", icon: IconBooks },
  { key: "nav.census", icon: IconListDetails },
  { key: "nav.media", icon: IconPhoto },
  { key: "nav.places", icon: IconMapPin },
  {
    key: "nav.followUp",
    icon: IconListCheck,
    children: [
      { key: "nav.research", icon: IconZoomQuestion },
      { key: "nav.entourage", icon: IconUsersGroup },
      { key: "nav.roadmap", icon: IconRoute, short: "nav.short.roadmap" },
      { key: "nav.searchLog", icon: IconNotebook, short: "nav.short.searchLog" },
      { key: "nav.corrections", icon: IconChecklist },
      { key: "nav.proposals", icon: IconRobot },
      { key: "nav.contributions", icon: IconMessages, short: "nav.short.contributions" },
      { key: "nav.revisions", icon: IconHistory, short: "nav.short.revisions" },
    ],
  },
  {
    key: "nav.tools",
    icon: IconTool,
    children: [
      { key: "nav.checks", icon: IconShieldCheck, short: "nav.short.checks" },
      { key: "nav.cleanup", icon: IconEraser },
      { key: "nav.gedcom", icon: IconFileImport, short: "nav.short.gedcom" },
      { key: "nav.story", icon: IconBook2, short: "nav.short.story" },
      { key: "nav.givenNames", icon: IconSignature },
      { key: "nav.calendar", icon: IconCalendarEvent, short: "nav.short.calendar" },
    ],
  },
];

/** Écrans que seuls les éditeurs voient. */
const EDITORS: TextKey[] = ["nav.searchLog", "nav.proposals", "nav.revisions", "nav.cleanup"];
const OPEN_KEY = "stemma84.nav.open";
const NARROW_KEY = "stemma84.nav.narrow";
const readOpen = (): string[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]") as unknown;
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

interface Count {
  text: string;
  label: string;
  working?: boolean;
}
const Badge = ({ text, label, working }: Count) => (
  <span className={`nav-count${working ? " working" : ""}`} title={label} aria-label={label}>
    {text}
  </span>
);

export function Sidebar({
  current,
  canEdit,
  hidden,
  proposals,
  messages,
  desktopPending,
  onOpen,
  onOpenSettings,
}: {
  current: TextKey;
  canEdit: boolean;
  /** Écrans fermés à ce compte (accès limité à une branche). */
  hidden: TextKey[];
  /** Propositions de l'IA en attente, ou avancement de celles qu'on accepte. */
  proposals: Count | null;
  /** Messages de la famille en attente (propriétaire). */
  messages: Count | null;
  /** Application Windows : modifications à synchroniser ; null ailleurs. */
  desktopPending: number | null;
  onOpen: (key: TextKey) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
}) {
  const [open, setOpen] = useState(readOpen);
  const [narrow, setNarrow] = useState(() => localStorage.getItem(NARROW_KEY) === "1");
  const toggle = (key: string) => {
    const next = open.includes(key) ? open.filter((k) => k !== key) : [...open, key];
    setOpen(next);
    localStorage.setItem(OPEN_KEY, JSON.stringify(next));
  };
  const toggleNarrow = () => {
    setNarrow(!narrow);
    localStorage.setItem(NARROW_KEY, narrow ? "0" : "1");
  };
  return (
    <nav className={`sidebar${narrow ? " narrow" : ""}`}>
      <div className="sidebar-inner">
        {NAV.map(({ key, icon: Icon, children }) => {
          if (!children) {
            return (
              <button key={key} className={key === current ? "active" : ""} onClick={() => onOpen(key)} aria-current={key === current ? "page" : undefined} title={narrow ? t(key) : undefined}>
                <Icon size={19} stroke={1.75} className="icon" /> <span className="nav-label">{t(key)}</span>
              </button>
            );
          }
          const unfolded = open.includes(key);
          const inside = children.some((c) => c.key === current);
          return (
            <div key={key} className={`nav-group${unfolded ? "" : " folded"}`} role="group" aria-label={t(key)}>
              <button className={`nav-group-title${inside && !unfolded ? " active" : ""}`} aria-expanded={unfolded} onClick={() => toggle(key)} title={narrow ? t(key) : undefined}>
                <Icon size={19} stroke={1.75} className="icon" /> <span className="nav-label">{t(key)}</span>
                {/* Replié, le groupe porte le compteur de ce qu'il cache. */}
                {!unfolded && proposals && canEdit && children.some((c) => c.key === "nav.proposals") && <Badge {...proposals} />}
                {!unfolded && messages && children.some((c) => c.key === "nav.contributions") && <Badge {...messages} />}
                <IconChevronDown size={15} className="nav-chevron" />
              </button>
              {children
                .filter((c) => (canEdit || !EDITORS.includes(c.key)) && !hidden.includes(c.key))
                .map(({ key: child, icon: ChildIcon, short }) => (
                  <button
                    key={child}
                    className={`nav-sub${child === current ? " active" : ""}`}
                    onClick={() => onOpen(child)}
                    aria-current={child === current ? "page" : undefined}
                    title={narrow || short ? t(child) : undefined}
                  >
                    <ChildIcon size={17} stroke={1.75} className="icon" /> <span className="nav-label">{t(short ?? child)}</span>
                    {child === "nav.proposals" && proposals && <Badge {...proposals} />}
                    {child === "nav.contributions" && messages && <Badge {...messages} />}
                  </button>
                ))}
            </div>
          );
        })}
        <div className="sidebar-bottom">
          {desktopPending !== null && (
            <button onClick={() => onOpenSettings("sync")} title={narrow ? t("nav.sync") : undefined}>
              <IconRefresh size={19} stroke={1.75} className="icon" /> <span className="nav-label">{t("nav.sync")}</span>
              {desktopPending > 0 && <Badge text={String(desktopPending)} label={t("sync.pendingCount", { count: desktopPending })} />}
            </button>
          )}
          <button className={current === "nav.settings" ? "active" : ""} onClick={() => onOpenSettings()} title={narrow ? t("nav.settings") : undefined}>
            <IconSettings size={19} stroke={1.75} className="icon" /> <span className="nav-label">{t("nav.settings")}</span>
          </button>
          <button className="nav-narrow" onClick={toggleNarrow} title={t(narrow ? "nav.widen" : "nav.narrow")} aria-label={t(narrow ? "nav.widen" : "nav.narrow")}>
            {narrow ? <IconChevronsRight size={18} stroke={1.75} className="icon" /> : <IconChevronsLeft size={18} stroke={1.75} className="icon" />}
            <span className="nav-label">{t("nav.narrowShort")}</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
