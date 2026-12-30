/**
 * Outils → Récit de famille : une partie de l'arbre racontée en phrases, avec
 * ses sources, à imprimer ou à enregistrer en PDF (impression du navigateur).
 * Le texte vient du serveur (story/story.ts) ; on peut le retoucher avant de
 * l'imprimer, sans rien changer à l'arbre.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconCopy, IconPencil, IconPrinter } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, localeTag, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { portraitUrl } from "../people/Portrait.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import { fileUrl, opensAsFile } from "../sources/SourceImages.tsx";

type Person = NonNullable<Parameters<typeof PersonPicker>[0]["value"]>;
/** Réponse de /api/story. */
type Run = string | { person: string; text: string; number?: string } | { source: number } | { unsourced: true };
interface Places {
  sections: { personId: string; number: string }[];
}
interface Story {
  title: string;
  intro: string[];
  method: string[];
  chapters: { title: string; sections: { personId: string; number: string; name: string; years: string; portraitId: string | null; paragraphs: { kind: "text" | "item" | "note" | "context"; runs: Run[] }[] }[] }[];
  questions: { personId: string; number: string; name: string; items: string[] }[];
  sources: { number: number; id: string; text: string; url: string | null; images: { id: string; mimeType: string }[] }[];
  history: { title: string; years: string; source: string | null }[];
  people: ({ name: string; years: string } & Places)[];
  places: ({ name: string } & Places)[];
}

const SCOPES = ["ancestors", "paternal", "maternal", "descendants", "siblings", "person"] as const;
const OPTIONS = ["portraits", "images", "history", "notes", "questions", "index", "living", "private"] as const;
type Option = (typeof OPTIONS)[number];
/** Images d'actes imprimées au plus : au-delà, la page devient trop lourde pour une tablette. */
const MAX_IMAGES = 80;
/** Choix retrouvés en revenant sur l'écran. */
const kept: { person: Person | null; scope: (typeof SCOPES)[number]; generations: number; options: Record<Option, boolean> } = {
  person: null,
  scope: "ancestors",
  generations: 4,
  options: { portraits: true, images: false, history: true, notes: false, questions: true, index: true, living: false, private: false },
};

export function StoryScreen({ onOpenPerson, onOpenSource }: { onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void }) {
  const [person, setPerson] = useState(kept.person);
  const [scope, setScope] = useState(kept.scope);
  const [generations, setGenerations] = useState(kept.generations);
  const [options, setOptions] = useState(kept.options);
  const [story, setStory] = useState<{ story: Story; options: typeof options; key: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const retouched = useRef(false);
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

  const write = async () => {
    if (!person || (retouched.current && !confirm(t("story.loseChanges")))) return;
    setBusy(true);
    setError("");
    setMessage("");
    const flag = (o: Option) => (options[o] ? "1" : "0");
    const query = new URLSearchParams({ personId: person.id, scope, generations: String(generations), lang: localeTag().slice(0, 2), living: flag("living"), private: flag("private"), notes: flag("notes"), questions: flag("questions"), history: flag("history") });
    try {
      const answer = await api<Story>("GET", `/api/story?${query}`);
      retouched.current = false;
      setEditing(false);
      // Les choix sont ceux du moment : changer une case ensuite ne touche pas un texte retouché.
      setStory({ story: answer, options, key: Date.now() });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const print = async () => {
    // Une image pas encore arrivée s'imprimerait en blanc.
    setBusy(true);
    await imageQueue;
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

  const people = story?.story.chapters.reduce((n, c) => n + c.sections.length, 0) ?? 0;
  return (
    <div className="stack story-screen">
      <div className="page-head no-print">
        <h1>
          {t("nav.story")} <HelpButton topic="story" />
        </h1>
      </div>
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
          <button type="button" className="primary" onClick={() => void write()} disabled={!person || busy}>
            {t(busy ? "common.loading" : "story.write")}
          </button>
        </div>
      </section>
      {story && people === 0 && <p className="card">{t("story.empty")}</p>}
      {story && people > 0 && (
        <>
          <div className="story-actions no-print">
            <button type="button" className="primary" onClick={() => void print()} disabled={busy}>
              <IconPrinter size={17} /> {t("story.print")}
            </button>
            <button type="button" className="secondary" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              <IconPencil size={17} /> {t(editing ? "story.editDone" : "story.edit")}
            </button>
            <button type="button" className="secondary" onClick={copy}>
              <IconCopy size={17} /> {t("story.copy")}
            </button>
            <span className="hint" role="status">
              {message || t(editing ? "story.editHint" : "story.printHint")}
            </span>
          </div>
          <article
            key={story.key}
            ref={page}
            className={`story${editing ? " editing" : ""}`}
            contentEditable={editing}
            suppressContentEditableWarning
            onInput={() => (retouched.current = true)}
          >
            <StoryPage story={story.story} options={story.options} links={editing ? null : { onOpenPerson, onOpenSource }} />
          </article>
        </>
      )}
    </div>
  );
}

/** Images d'actes demandées l'une après l'autre : le serveur en réduit peu à la fois. */
let imageQueue: Promise<unknown> = Promise.resolve();

/** Image d'un acte, réduite à la taille d'une page : des dizaines d'originaux satureraient une tablette. */
function ActImage({ id, alt }: { id: string; alt: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let live = true;
    imageQueue = imageQueue.then(async () => {
      if (!live) return;
      const small = await api<{ mimeType: string; data: string }>("GET", `/api/media/${id}/preview?max=1600`).catch(() => null);
      if (live) setSrc(small ? `data:${small.mimeType};base64,${small.data}` : fileUrl(id));
      // Laisse l'image se poser dans la page avant la suivante, et avant l'impression.
      await new Promise((done) => setTimeout(done));
    });
    return () => {
      live = false;
    };
  }, [id]);
  return src ? <img src={src} alt={alt} /> : null;
}

type Links = { onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void } | null;

function StoryPage({ story, options, links }: { story: Story; options: Record<Option, boolean>; links: Links }) {
  const link = (action: (() => void) | undefined, children: ReactNode) => (
    <span className={action ? "story-link" : undefined} onClick={action}>
      {children}
    </span>
  );
  const runs = (list: Run[]) =>
    list.map((r, i) =>
      typeof r === "string" ? (
        r
      ) : "person" in r ? (
        <span key={i}>
          {link(links ? () => links.onOpenPerson(r.person) : undefined, r.text)}
          {r.number && <span className="story-ref"> ({t("story.no", { n: r.number })})</span>}
        </span>
      ) : "source" in r ? (
        <sup key={i}>
          {i > 0 && typeof list[i - 1] === "object" && "source" in (list[i - 1] as object) ? "," : ""}
          {r.source}
        </sup>
      ) : (
        <span key={i} className="story-unsourced">
          °
        </span>
      ),
    );
  const where = (sections: Places["sections"]) => sections.map((s) => s.number).filter(Boolean).join(", ");
  const alone = story.chapters.length === 1 && story.chapters[0]!.sections[0]!.number === "";
  const figures = story.sources.flatMap((s) => s.images.filter((m) => !opensAsFile(m.mimeType)).map((m) => ({ ...m, source: s })));
  return (
    <>
      <header className="story-head">
        <h1>{story.title}</h1>
        <p className="story-date">{t("story.writtenOn", { date: new Date().toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" }) })}</p>
      </header>
      {story.intro.length > 0 && <p>{story.intro.join(" ")}</p>}
      <p className="story-method">{story.method.join(" ")}</p>
      {story.chapters.map((c) => (
        <section key={c.title} className="story-chapter">
          {!alone && <h2>{c.title}</h2>}
          {c.sections.map((s) => (
            <section key={s.personId} className="story-person">
              <h3>
                {s.number && <span className="story-number">{s.number}</span>} {link(links ? () => links.onOpenPerson(s.personId) : undefined, s.name)} {s.years && <small>{s.years}</small>}
              </h3>
              {options.portraits && s.portraitId && <img className="story-portrait" src={portraitUrl(s.portraitId)} alt="" />}
              {s.paragraphs.map((p, i) => (
                <p key={i} className={p.kind === "text" ? undefined : `story-${p.kind}`}>
                  {runs(p.runs)}
                </p>
              ))}
            </section>
          ))}
        </section>
      ))}
      {story.questions.length > 0 && (
        <section className="story-annex">
          <h2>{t("story.questions")}</h2>
          {story.questions.map((q) => (
            <p key={q.personId}>
              <strong>
                {q.number && `${q.number} · `}
                {q.name}
              </strong>{" "}
              — {q.items.join(" ")}
            </p>
          ))}
        </section>
      )}
      {story.sources.length > 0 && (
        <section className="story-annex">
          <h2>{t("story.sources")}</h2>
          {story.sources.map((s) => (
            <p key={s.id} className="story-source">
              {s.number}. {link(links ? () => links.onOpenSource(s.id) : undefined, s.text)}
              {s.url && <span className="story-url"> {s.url}</span>}
            </p>
          ))}
        </section>
      )}
      {story.history.length > 0 && (
        <section className="story-annex">
          <h2>{t("story.history")}</h2>
          {story.history.map((h, i) => (
            <p key={i} className="story-source">
              {h.years} · {h.title}
              {h.source && <span className="story-url"> — {h.source}</span>}
            </p>
          ))}
        </section>
      )}
      {options.images && figures.length > 0 && (
        <section className="story-annex">
          <h2>{t("story.images")}</h2>
          {figures.length > MAX_IMAGES && <p className="story-method">{t("story.imagesCut", { n: MAX_IMAGES, total: figures.length })}</p>}
          {figures.slice(0, MAX_IMAGES).map((m) => (
            <figure key={m.id}>
              <ActImage id={m.id} alt={m.source.text} />
              <figcaption>
                {m.source.number}. {m.source.text}
              </figcaption>
            </figure>
          ))}
        </section>
      )}
      {options.index && !alone && (
        <section className="story-annex">
          <h2>{t("story.peopleIndex")}</h2>
          <div className="story-index">
            {story.people.map((p, i) => (
              <p key={i}>
                {p.name} {p.years && <small>({p.years.trim()})</small>} <span className="story-ref">· {where(p.sections)}</span>
              </p>
            ))}
          </div>
          {story.places.length > 0 && (
            <>
              <h2>{t("story.placesIndex")}</h2>
              <div className="story-index">
                {story.places.map((p) => (
                  <p key={p.name}>
                    {p.name} <span className="story-ref">· {where(p.sections)}</span>
                  </p>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
