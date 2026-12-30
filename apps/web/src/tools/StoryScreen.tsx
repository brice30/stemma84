/**
 * Outils → Récit de famille : une partie de l'arbre racontée en phrases, avec
 * ses sources, à imprimer ou à enregistrer en PDF (impression du navigateur).
 * Le texte vient du serveur (story/story.ts). On peut le retoucher et le garder,
 * sans rien changer à l'arbre ; en le rouvrant, l'écran montre ce qui a changé
 * dans l'arbre depuis (storyNodes.ts).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { IconCopy, IconDeviceFloppy, IconPencil, IconPrinter } from "@tabler/icons-react";
import { cleanStoryNodes, storyText, type StoryNode } from "@stemma84/core";
import { api, ApiError } from "../api.ts";
import { errorText, formatDateTime, localeTag, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import { keepMine, OPTIONS, storyChanges, storyFacts, storyNodes, takeNew, type Change, type Facts, type Option, type Story } from "./storyNodes.ts";
import { imagesLoaded, readStory, StoryText } from "./StoryText.tsx";

type Person = NonNullable<Parameters<typeof PersonPicker>[0]["value"]>;
const SCOPES = ["ancestors", "paternal", "maternal", "descendants", "siblings", "person"] as const;
interface Settings {
  scope: (typeof SCOPES)[number];
  generations: number;
  lang: string;
  options: Record<Option, boolean>;
}
interface Listed {
  id: string;
  title: string;
  personId: string;
  personName: string | null;
  settings: Settings;
  updatedAt: string;
}
/** Le récit à l'écran. */
interface Current {
  nodes: StoryNode[];
  facts: Facts;
  personId: string;
  settings: Settings;
  /** Change quand le texte affiché est remplacé, pour repartir d'une page neuve. */
  key: number;
  saved: { id: string; title: string; version: string } | null;
}
/** Choix et texte en cours, retrouvés en revenant sur l'écran, par le même compte. */
const kept: { userId: string; person: Person | null; scope: Settings["scope"]; generations: number; options: Settings["options"]; draft: { current: Current; dirty: boolean } | null } = {
  userId: "",
  person: null,
  scope: "ancestors",
  generations: 4,
  options: { portraits: true, images: false, history: true, notes: false, questions: true, index: true, living: false, private: false },
  draft: null,
};
const titleOf = (nodes: StoryNode[]): string => {
  for (const n of nodes) {
    if (typeof n === "string") continue;
    const found = n.tag === "h1" ? storyText([n]).trim() : titleOf(n.kids ?? []);
    if (found) return found;
  }
  return "";
};
const storyOf = (personId: string, s: Settings) => {
  const flag = (o: Option) => (s.options[o] ? "1" : "0");
  return api<Story>("GET", `/api/story?${new URLSearchParams({ personId, scope: s.scope, generations: String(s.generations), lang: s.lang, living: flag("living"), private: flag("private"), notes: flag("notes"), questions: flag("questions"), history: flag("history") })}`);
};

export function StoryScreen({ userId, canSave, onOpenPerson, onOpenSource }: { userId: string; canSave: boolean; onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void }) {
  if (kept.userId !== userId) Object.assign(kept, { userId, person: null, draft: null });
  const [person, setPerson] = useState(kept.person);
  const [scope, setScope] = useState(kept.scope);
  const [generations, setGenerations] = useState(kept.generations);
  const [options, setOptions] = useState(kept.options);
  const [current, setCurrent] = useState<Current | null>(kept.draft?.current ?? null);
  /** Retouches pas encore enregistrées. */
  const [dirty, setDirty] = useState(kept.draft?.dirty ?? false);
  const [now, setNow] = useState<Story | "gone" | null>(null);
  const [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [list, setList] = useState<Listed[]>([]);
  const [naming, setNaming] = useState<{ title: string; copy: boolean } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const page = useRef<HTMLElement>(null);

  useEffect(() => {
    Object.assign(kept, { person, scope, generations, options });
  }, [person, scope, generations, options]);
  // On part de l'individu principal.
  useEffect(() => {
    if (kept.person) return;
    Promise.all([api<{ general: { rootPersonId: string | null } }>("GET", "/api/preferences"), api<Person[]>("GET", "/api/persons")]).then(
      ([prefs, people]) => setPerson((p) => p ?? people.find((x) => x.id === prefs.general.rootPersonId) ?? null),
      () => undefined,
    );
  }, []);
  const reload = () => (canSave ? api<Listed[]>("GET", "/api/stories").then(setList, (e: unknown) => setError(errorText(e))) : undefined);
  useEffect(() => void reload(), []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Le texte de la page : elle fait foi dès qu'on y a écrit. */
  const written = (c: Current): Current => (page.current ? { ...c, nodes: readStory(page.current) } : c);
  // En quittant l'écran (pour corriger une fiche, par exemple), le récit est mis de côté : il revient avec lui.
  const latest = useRef({ current, dirty });
  latest.current = { current, dirty };
  useLayoutEffect(
    () => () => {
      const { current: c, dirty: d } = latest.current;
      kept.draft = c && { current: written(c), dirty: d };
    },
    [],
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const mayLeave = () => !dirty || confirm(t("story.loseChanges"));
  const show = (c: Current | null) => {
    setCurrent(c);
    setDirty(false);
    setEditing(false);
    setNaming(null);
    setNow(null);
    setEmpty(false);
    setMessage("");
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const write = () => {
    if (!person || !mayLeave()) return;
    void run(async () => {
      const settings: Settings = { scope, generations, lang: localeTag().slice(0, 2), options };
      const story = await storyOf(person.id, settings);
      show(null);
      if (story.chapters.every((c) => c.sections.length === 0)) return setEmpty(true);
      const nodes = storyNodes(story, options, new Date().toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" }));
      // Les choix sont ceux du moment : changer une case ensuite ne touche pas un texte retouché.
      setCurrent({ nodes, facts: storyFacts(story, nodes), personId: person.id, settings, key: Date.now(), saved: null });
    });
  };
  const compare = async (c: Pick<Current, "personId" | "settings">) => {
    try {
      setNow(await storyOf(c.personId, c.settings));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setNow("gone");
      else throw e;
    }
  };
  const open = (s: Listed) => {
    if (!mayLeave()) return;
    void run(async () => {
      const got = await api<Listed & { version: string; nodes: unknown; facts: Facts }>("GET", `/api/stories/${s.id}`);
      show({ nodes: cleanStoryNodes(got.nodes) ?? [], facts: got.facts, personId: got.personId, settings: got.settings, key: Date.now(), saved: { id: got.id, title: got.title, version: got.version } });
      await compare(got);
    });
  };
  // Retrouvé en revenant sur l'écran : l'arbre a pu changer entre-temps.
  useEffect(() => {
    if (current) void run(() => compare(current));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (title: string, copy: boolean) => {
    if (!current) return;
    void run(async () => {
      const c = written(current);
      const body = { nodes: c.nodes, facts: c.facts };
      const saved =
        c.saved && !copy
          ? { ...c.saved, ...(await api<{ version: string }>("PATCH", `/api/stories/${c.saved.id}`, { ...body, version: c.saved.version })) }
          : { title, ...(await api<{ id: string; version: string }>("POST", "/api/stories", { ...body, title, personId: c.personId, settings: c.settings })) };
      // La page reste telle quelle : seul le nom du récit change.
      setCurrent({ ...current, facts: c.facts, saved });
      setDirty(false);
      setNaming(null);
      setMessage(t("story.saved"));
      await reload();
    });
  };
  const rename = () => {
    if (!renaming?.title.trim()) return;
    void run(async () => {
      const { version, previous } = await api<{ version: string; previous: string }>("PATCH", `/api/stories/${renaming.id}`, { title: renaming.title });
      // Texte changé ailleurs avant le nouveau nom : l'ancienne version reste, et l'enregistrement le dira.
      const { saved } = current ?? {};
      if (current && saved?.id === renaming.id) setCurrent({ ...current, saved: { ...saved, title: renaming.title.trim(), version: saved.version === previous ? version : saved.version } });
      setRenaming(null);
      await reload();
    });
  };
  const remove = (s: Listed) => {
    if (!confirm(t("story.deleteConfirm", { title: s.title }))) return;
    void run(async () => {
      await api("DELETE", `/api/stories/${s.id}`);
      // Le texte à l'écran reste : il redevient un récit à enregistrer.
      if (current?.saved?.id === s.id) {
        setCurrent({ ...current, saved: null });
        setDirty(true);
      }
      await reload();
    });
  };

  /** Les différences se cherchent dans le texte retenu ; une retouche en cours est lue au moment de choisir. */
  const changes = useMemo(() => (current && now && now !== "gone" ? storyChanges(current.nodes, current.facts, now) : []), [current, now]);
  const fresh = useMemo(() => (current && now && now !== "gone" ? sectionTexts(now, current.settings.options) : new Map<string, StoryNode>()), [current, now]);
  const settle = (wanted: Change[], take: boolean) => {
    if (!current || !now || now === "gone") return;
    let c = written(current);
    // Retouché depuis l'affichage de la liste : on le sait en relisant la page.
    const today = new Map(storyChanges(c.nodes, c.facts, now).map((x) => [x.personId, x]));
    for (const w of wanted) {
      const change = today.get(w.personId);
      if (!change || (take && wanted.length > 1 && change.retouched)) continue;
      c = { ...c, ...(take ? takeNew(c, change, now, c.settings.options) : keepMine(c, change, now)) };
    }
    setCurrent({ ...c, key: Date.now() });
    setDirty(true);
    setMessage("");
  };

  const print = async () => {
    // Une image pas encore arrivée s'imprimerait en blanc.
    setBusy(true);
    await imagesLoaded();
    await Promise.allSettled([...(page.current?.querySelectorAll("img") ?? [])].map((img) => img.decode()));
    setBusy(false);
    // Le nom proposé pour le PDF est le titre de la page.
    const before = document.title;
    document.title = page.current?.querySelector("h1")?.textContent ?? before;
    window.print();
    document.title = before;
  };
  const copy = () => {
    const range = document.createRange();
    range.selectNodeContents(page.current!);
    const selection = getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    // Seule façon de copier la mise en forme aussi sur un serveur sans https.
    const done = document.execCommand("copy");
    selection.removeAllRanges();
    setMessage(t(done ? "story.copied" : "story.copyFailed"));
  };
  /** Un collage n'apporte que du texte : ni image ni mise en page d'un autre site. */
  const paste = (e: ClipboardEvent) => {
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
  };

  const links = useMemo(() => ({ onOpenPerson, onOpenSource }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const untouched = changes.filter((c) => !c.retouched);
  return (
    <div className="stack story-screen">
      <div className="page-head no-print">
        <h1>
          {t("nav.story")} <HelpButton topic="story" />
        </h1>
      </div>
      {list.length > 0 && (
        <section className="card stack no-print">
          <h2>{t("story.savedList")}</h2>
          <ul className="story-list">
            {list.map((s) => (
              <li key={s.id} className={current?.saved?.id === s.id ? "current" : undefined}>
                {renaming?.id === s.id ? (
                  <form
                    className="story-name"
                    onSubmit={(e) => {
                      e.preventDefault();
                      rename();
                    }}
                  >
                    <input value={renaming.title} maxLength={200} autoFocus aria-label={t("story.name")} onChange={(e) => setRenaming({ ...renaming, title: e.target.value })} />
                    <button type="submit" className="primary" disabled={busy || !renaming.title.trim()}>
                      {t("story.save")}
                    </button>
                    <button type="button" className="secondary" onClick={() => setRenaming(null)}>
                      {t("common.cancel")}
                    </button>
                  </form>
                ) : (
                  <>
                    <span>
                      <button type="button" className="link" disabled={busy} onClick={() => open(s)}>
                        {s.title}
                      </button>
                      <small className="hint">
                        {[s.personName, t(`story.scope.${s.settings.scope}` as TextKey), formatDateTime(s.updatedAt)].filter(Boolean).join(" · ")}
                      </small>
                    </span>
                    <button type="button" className="link" onClick={() => setRenaming({ id: s.id, title: s.title })}>
                      {t("story.rename")}
                    </button>
                    <button type="button" className="link danger" disabled={busy} onClick={() => remove(s)}>
                      {t("story.delete")}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card stack no-print">
        <p className="hint">{t("story.intro")}</p>
        <div className="story-from">
          <strong>{t("story.from")}</strong>
          <PersonPicker value={person} onChange={setPerson} />
        </div>
        <div className="story-choices">
          <label>
            {t("story.scope")}
            <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
              {SCOPES.map((s) => (
                <option key={s} value={s}>
                  {t(`story.scope.${s}` as TextKey)}
                </option>
              ))}
            </select>
          </label>
          {scope !== "person" && scope !== "siblings" && (
            <label>
              {t("story.generations")}
              <select value={generations} onChange={(e) => setGenerations(Number(e.target.value))}>
                {[2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="story-options" role="group" aria-label={t("story.options")}>
          {OPTIONS.map((o) => (
            <label key={o} className="check">
              <input type="checkbox" checked={options[o]} onChange={(e) => setOptions({ ...options, [o]: e.target.checked })} /> {t(`story.option.${o}` as TextKey)}
            </label>
          ))}
        </div>
        {options.living && <p className="notice">{t("story.livingHint")}</p>}
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" className="primary" onClick={write} disabled={!person || busy}>
            {t(busy ? "common.loading" : "story.write")}
          </button>
        </div>
      </section>
      {empty && <p className="card">{t("story.empty")}</p>}
      {current && (
        <>
          <div className="story-actions no-print">
            <button type="button" className="primary" onClick={() => void print()} disabled={busy}>
              <IconPrinter size={17} /> {t("story.print")}
            </button>
            <button type="button" className="secondary" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              <IconPencil size={17} /> {t(editing ? "story.editDone" : "story.edit")}
            </button>
            {canSave && !naming && (
              <button
                type="button"
                className={dirty ? "primary" : "secondary"}
                disabled={busy || (current.saved !== null && !dirty)}
                onClick={() => (current.saved ? save(current.saved.title, false) : setNaming({ title: titleOf(written(current).nodes).slice(0, 200), copy: false }))}
              >
                <IconDeviceFloppy size={17} /> {t("story.save")}
              </button>
            )}
            {canSave && !naming && current.saved && (
              <button type="button" className="secondary" disabled={busy} onClick={() => setNaming({ title: t("story.copyName", { title: current.saved!.title }).slice(0, 200), copy: true })}>
                {t("story.saveCopy")}
              </button>
            )}
            <button type="button" className="secondary" onClick={copy}>
              <IconCopy size={17} /> {t("story.copy")}
            </button>
            {naming && (
              <form
                className="story-name"
                onSubmit={(e) => {
                  e.preventDefault();
                  save(naming.title.trim(), naming.copy);
                }}
              >
                <label>
                  {t("story.name")}
                  <input value={naming.title} maxLength={200} autoFocus onChange={(e) => setNaming({ ...naming, title: e.target.value })} />
                </label>
                <button type="submit" className="primary" disabled={busy || !naming.title.trim()}>
                  <IconDeviceFloppy size={17} /> {t("story.save")}
                </button>
                <button type="button" className="secondary" onClick={() => setNaming(null)}>
                  {t("common.cancel")}
                </button>
              </form>
            )}
            <span className={dirty && !message ? "story-dirty" : "hint"} role="status">
              {message || t(dirty ? (canSave ? "story.unsaved" : "story.unsavedReader") : editing ? "story.editHint" : "story.printHint")}
            </span>
          </div>
          {now === "gone" && <p className="notice no-print">{t("story.personGone")}</p>}
          {changes.length > 0 && (
            <section className="card stack story-changes no-print">
              <h2>{t("story.changesTitle", { n: changes.length })}</h2>
              <p className="hint">{t("story.changesHint")}</p>
              <div className="story-actions">
                {untouched.length > 1 && (
                  <button type="button" className="secondary" onClick={() => settle(untouched, true)}>
                    {t("story.takeAll", { n: untouched.length })}
                  </button>
                )}
                {changes.length > 1 && (
                  <button type="button" className="secondary" onClick={() => settle(changes, false)}>
                    {t("story.keepAll")}
                  </button>
                )}
              </div>
              {changes.map((c) => (
                <details key={c.personId}>
                  <summary>
                    <strong>{c.name}</strong> · {t(`story.change.${c.kind}`)}
                    {c.retouched && <span className="chip">{t("story.retouched")}</span>}
                  </summary>
                  {fresh.has(c.personId) && (
                    <div className="story story-new">
                      <StoryText nodes={[fresh.get(c.personId)!]} links={null} />
                    </div>
                  )}
                  {c.retouched && <p className="hint">{t("story.retouchedHint")}</p>}
                  <div className="story-actions">
                    <button type="button" className="secondary" onClick={() => settle([c], true)}>
                      {t(`story.take.${c.kind}`)}
                    </button>
                    <button type="button" className="secondary" onClick={() => settle([c], false)}>
                      {t(`story.keep.${c.kind}`)}
                    </button>
                  </div>
                </details>
              ))}
            </section>
          )}
          <article
            key={current.key}
            ref={page}
            className={`story${editing ? " editing" : ""}`}
            contentEditable={editing}
            suppressContentEditableWarning
            onPaste={paste}
            onInput={() => {
              setDirty(true);
              setMessage("");
            }}
          >
            <StoryText nodes={current.nodes} links={editing ? null : links} />
          </article>
        </>
      )}
    </div>
  );
}

/** Le passage d'aujourd'hui pour chaque personne, à montrer avant de choisir. */
function sectionTexts(now: Story, options: Settings["options"]): Map<string, StoryNode> {
  const out = new Map<string, StoryNode>();
  const walk = (nodes: StoryNode[]) => {
    for (const n of nodes) {
      if (typeof n === "string") continue;
      if (n.section) out.set(n.section, n);
      else walk(n.kids ?? []);
    }
  };
  walk(storyNodes(now, options, ""));
  return out;
}
