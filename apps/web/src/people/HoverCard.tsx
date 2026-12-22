/**
 * Carte au survol du stylet : sur un iPad récent, l'Apple Pencil approché d'un
 * nom (fiche, liste des personnes, arbre) montre, sans toucher l'écran, une petite
 * carte avec les années, la naissance, le décès, la profession et les parents.
 *
 * Seul le stylet en survol (pointerType « pen », sans contact) la fait apparaître :
 * ni la souris, ni le doigt. Les éléments concernés portent data-person-id.
 * Les fiches lues sont gardées en mémoire le temps de la session de la page.
 */
import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { dateText, t } from "../i18n.ts";
import { eventName, type PersonRecordData } from "./PersonRecord.tsx";

/** Délai avant d'afficher la carte, pour ne pas clignoter en passant (ms). */
const DELAY = 300;
const cache = new Map<string, Promise<PersonRecordData>>();
/** Oublie les fiches gardées (après une modification). */
export const forgetHoverCards = () => cache.clear();

const load = (id: string) => {
  let p = cache.get(id);
  if (!p) {
    p = api<PersonRecordData>("GET", `/api/persons/${id}`);
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
};

interface Shown {
  record: PersonRecordData;
  /** Position de l'élément survolé dans la fenêtre. */
  rect: DOMRect;
}

export function HoverCard() {
  const [shown, setShown] = useState<Shown | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const currentId = useRef<string | null>(null);

  useEffect(() => {
    const hide = () => {
      clearTimeout(timer.current);
      currentId.current = null;
      setShown(null);
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "pen" || e.buttons !== 0) return;
      const el = (e.target as Element | null)?.closest<HTMLElement>("[data-person-id]");
      const id = el?.dataset.personId;
      if (!el || !id) return hide();
      if (id === currentId.current) return;
      hide();
      currentId.current = id;
      timer.current = setTimeout(() => {
        load(id).then(
          (record) => {
            if (currentId.current === id && el.isConnected) setShown({ record, rect: el.getBoundingClientRect() });
          },
          () => undefined,
        );
      }, DELAY);
    };
    const onOut = (e: PointerEvent) => {
      if (e.pointerType !== "pen") return;
      const from = (e.target as Element | null)?.closest("[data-person-id]");
      const to = (e.relatedTarget as Element | null)?.closest?.("[data-person-id]");
      if (from && from !== to) hide();
    };
    // Le stylet touche l'écran, s'éloigne, ou la page défile : la carte s'en va.
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("pointerleave", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("pointerleave", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!shown) return null;
  const { record: r, rect } = shown;
  const name = r.names[0] ?? { given: "", surname: "" };
  const fact = (types: string[]) => {
    const e = r.events.find((x) => types.includes(x.type));
    if (!e) return null;
    const date = e.date ? dateText(e.date) : e.dateText;
    const text = [date, e.place?.short].filter(Boolean).join(", ");
    return text ? { label: eventName(e.type, null), text } : null;
  };
  const facts = [fact(["BIRT"]) ?? fact(["BAPM", "CHR"]), fact(["DEAT"]) ?? fact(["BURI", "CREM"])].filter(Boolean) as { label: string; text: string }[];
  const parents = r.parents[0];
  const parentNames = [parents?.father, parents?.mother].filter(Boolean).map((p) => `${p!.given} ${p!.surname}`.trim());
  // Sous l'élément s'il y a la place, sinon au-dessus.
  const below = rect.bottom + 180 < window.innerHeight;
  const style = {
    left: Math.max(8, Math.min(rect.left, window.innerWidth - 300)),
    ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }),
  };
  return (
    <div className="hover-card" style={style} role="tooltip">
      <strong>
        {name.given} <span className="surname">{name.surname.toUpperCase()}</span>
      </strong>
      {r.years && <span className="hint"> · {r.years}</span>}
      {facts.map((f) => (
        <div key={f.label}>
          <span className="hint">{f.label} :</span> {f.text}
        </div>
      ))}
      {r.occupations.length > 0 && <div className="hint">{r.occupations.join(", ")}</div>}
      {parentNames.length > 0 && (
        <div>
          <span className="hint">{t("hover.parents")} :</span> {parentNames.join(` ${t("hover.and")} `)}
        </div>
      )}
    </div>
  );
}
