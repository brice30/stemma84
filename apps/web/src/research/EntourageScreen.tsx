/**
 * Témoins et voisins qui reviennent (GET /api/entourage) : des pistes, avec les
 * actes concernés. EntourageList sert aussi au rappel de la fiche d'une personne.
 */
import { useEffect, useState } from "react";
import { IconUsersGroup } from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, t } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { eventName } from "../people/PersonRecord.tsx";
import { roleName } from "../sources/Mentions.tsx";
import { People } from "./ResearchScreen.tsx";

interface Act {
  eventId: string;
  type: string;
  label: string | null;
  date: string | null;
  people: { id: string; name: string }[];
  role?: string;
}
interface Leads {
  witnesses: { person: { id: string; name: string }; family: { id: string; name: string }[]; linked: boolean; sameName: boolean; acts: Act[] }[];
  neighbours: { place: string; detail: string; people: { id: string; name: string }[]; linked: boolean; acts: Act[] }[];
}

function Acts({ acts, onOpenPerson }: { acts: Act[]; onOpenPerson: (id: string) => void }) {
  return (
    <ul>
      {acts.map((a) => (
        <li key={a.eventId}>
          {a.role && <strong>{roleName(a.role)} · </strong>}
          {[eventName(a.type, a.label), a.date && dateText(a.date, false)].filter(Boolean).join(" ")} — <People people={a.people} onOpenPerson={onOpenPerson} />
        </li>
      ))}
    </ul>
  );
}

function EntourageList({ leads, onOpenPerson }: { leads: Leads; onOpenPerson: (id: string) => void }) {
  const known = <span className="chip">{t("entourage.linked")}</span>;
  return (
    <>
      {leads.witnesses.length > 0 && <h3>{t("entourage.witnesses")}</h3>}
      {leads.witnesses.map((w) => (
        <article key={`${w.person.id}|${w.family.map((p) => p.id).join()}`}>
          <p>
            <strong>
              <People people={[w.person]} onOpenPerson={onOpenPerson} />
            </strong>{" "}
            {w.acts.length === 1 ? t("entourage.inActOf") : t("entourage.inActsOf", { count: w.acts.length })} <People people={w.family} onOpenPerson={onOpenPerson} /> {w.linked && known}{" "}
            {w.sameName && !w.linked && <span className="chip">{t("entourage.sameName")}</span>}
          </p>
          <Acts acts={w.acts} onOpenPerson={onOpenPerson} />
        </article>
      ))}
      {leads.neighbours.length > 0 && <h3>{t("entourage.neighbours")}</h3>}
      {leads.neighbours.map((n) => (
        <article key={`${n.place}|${n.detail}`}>
          <p>
            <strong>
              {n.detail}, {n.place}
            </strong>{" "}
            {n.linked && known}
          </p>
          <Acts acts={n.acts} onOpenPerson={onOpenPerson} />
        </article>
      ))}
    </>
  );
}

export function EntourageScreen({ onOpenPerson }: { onOpenPerson: (id: string) => void }) {
  const [leads, setLeads] = useState<Leads | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Leads>("GET", "/api/entourage")
      .then(setLeads)
      .catch((e) => setError(errorText(e)));
  }, []);
  if (error) return <p className="error">{error}</p>;
  if (!leads) return <p className="hint">{t("common.loading")}</p>;
  return (
    <div className="card tracking entourage">
      <div className="tracking-head">
        <h1>
          {t("nav.entourage")} <HelpButton topic="entourage" />
        </h1>
      </div>
      <p className="hint">{t("entourage.caution")}</p>
      {leads.witnesses.length + leads.neighbours.length === 0 ? <p className="hint">{t("entourage.empty")}</p> : <EntourageList leads={leads} onOpenPerson={onOpenPerson} />}
    </div>
  );
}

/** Sur la fiche : les pistes qui concernent cette personne, repliées. */
export function PersonEntourage({ personId, onOpenPerson }: { personId: string; onOpenPerson: (id: string) => void }) {
  const [leads, setLeads] = useState<Leads | null>(null);
  useEffect(() => {
    setLeads(null);
    api<Leads>("GET", `/api/entourage?personId=${encodeURIComponent(personId)}`).then(setLeads, () => setLeads(null));
  }, [personId]);
  const count = leads ? leads.witnesses.length + leads.neighbours.length : 0;
  if (!leads || count === 0) return null;
  return (
    <details className="record-entourage entourage">
      <summary>
        <IconUsersGroup size={16} aria-hidden="true" /> {t("entourage.onRecord", { count })}
      </summary>
      <p className="hint">{t("entourage.caution")}</p>
      <EntourageList leads={leads} onOpenPerson={onOpenPerson} />
    </details>
  );
}
