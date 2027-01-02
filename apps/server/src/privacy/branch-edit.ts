/**
 * Modifications d'un éditeur limité à une branche (privacy/branch.ts).
 *
 * Trois barrières :
 *   1. seules les adresses de BRANCH_ROUTES lui répondent (auth/guard.ts) ;
 *   2. avant l'enregistrement, aucun identifiant envoyé ne doit désigner une
 *      ligne hors de sa branche (refuseOutsideIds) ;
 *   3. après, et avant de valider, chaque ligne changée est relue dans le journal :
 *      elle devait être visible, ou vient d'être créée, et ne touche personne
 *      d'autre. La branche elle-même ne peut ni perdre quelqu'un ni gagner une
 *      personne qui existait déjà ailleurs (sinon, relier deux personnes
 *      suffirait à ouvrir une autre partie de l'arbre).
 * Un refus annule tout l'enregistrement.
 */
import type { DatabaseSync } from "node:sqlite";
import { branchMembers, type Branch } from "./branch.ts";

/** Ce qu'un compte limité à une branche peut enregistrer. Tout le reste est refusé, par défaut. */
export const BRANCH_WRITES = new Set([
  "PATCH /api/persons/:id",
  "DELETE /api/persons/:id",
  "POST /api/persons/:id/relatives",
  "PUT /api/persons/:id/portrait",
  "DELETE /api/persons/:id/portrait",
  "PATCH /api/families/:id",
  "DELETE /api/families/:id",
  "POST /api/families/:id/unlink",
  "POST /api/events",
  "PATCH /api/events/:id",
  "DELETE /api/events/:id",
  "POST /api/participants",
  "PATCH /api/participants/:id",
  "DELETE /api/participants/:id",
  "POST /api/notes",
  "PATCH /api/notes/:id",
  "DELETE /api/notes/:id",
  "POST /api/citations",
  "PATCH /api/citations/:id",
  "DELETE /api/citations/:id",
  "PATCH /api/sources/:id",
  "DELETE /api/sources/:id",
  "POST /api/sources/:id/delete-duplicate",
  "POST /api/sources/:id/images",
  "POST /api/sources/:id/images/reuse",
  "POST /api/sources/:id/images/order",
  "DELETE /api/sources/:id/images/:mediaId",
  "POST /api/media/:id/remove",
  "POST /api/media/:id/place",
  "PUT /api/media/:id/annotations",
  // Un lieu ou un dépôt d'archives nouveau ; ceux qui existent sont communs à tout l'arbre.
  "POST /api/places",
  // Les images d'un lieu : en ajouter, pas changer celles qui y sont.
  "POST /api/places/:id/images",
  "POST /api/places/:id/images/reuse",
  "POST /api/repositories",
  "POST /api/conclusions",
  "PATCH /api/conclusions/:id",
  "DELETE /api/conclusions/:id",
  "POST /api/research",
  "PATCH /api/research/:id",
  "DELETE /api/research/:id",
  "POST /api/research/delete",
  "POST /api/research/bulk",
  "POST /api/corrections",
  "PATCH /api/corrections/:id",
  "DELETE /api/corrections/:id",
  "POST /api/corrections/bulk",
  "POST /api/corrections/:id/undo",
  "POST /api/corrections/missing",
]);

/** Adresses qui ne modifient pas l'arbre : l'IA du compte et ses propositions (contrôlées par leurs propres routes). */
const BRANCH_OTHER = new Set([
  "POST /api/mcp",
  "POST /api/tokens",
  "DELETE /api/tokens/:id",
  "POST /api/oauth/requests/:id",
  "DELETE /api/oauth/grants/:id",
  "POST /api/proposals",
  "POST /api/proposals/:id/accept",
  "POST /api/proposals/:id/reject",
  "POST /api/proposals/:id/preview",
  "POST /api/proposals/purge",
  "DELETE /api/proposals/:id",
  "POST /api/ai-searches",
  // Contrôlées aussi par edit(), comme une modification.
  "POST /api/corrections/close",
  "POST /api/corrections/reopen",
  "DELETE /api/ai-searches/:id",
]);

/** Lectures qui ne passent pas par la copie limitée, ou n'ont pas de sens pour une branche. */
const BRANCH_NO_READ = [
  "/api/accounts",
  "/api/act-entry",
  "/api/backups",
  "/api/cleanup",
  "/api/contributions",
  "/api/desktop",
  "/api/gedcom",
  "/api/media/import",
  "/api/media/refile",
  "/api/revisions",
  "/api/search-log",
  "/api/storage",
  "/api/stories",
  "/api/sync",
];

/** Cette route (méthode et modèle, « /api/persons/:id ») répond-elle à un compte limité à une branche ? */
export function branchMayUse(method: string, template: string): boolean {
  const route = template.length > 1 ? template.replace(/\/$/, "") : template;
  if (method === "GET" || method === "HEAD") return !BRANCH_NO_READ.some((p) => route === p || route.startsWith(`${p}/`));
  return BRANCH_WRITES.has(`${method} ${route}`) || BRANCH_OTHER.has(`${method} ${route}`);
}

/** Une proposition de l'IA porte une adresse précise : correspond-elle à une modification permise ? */
export function branchMayPropose(method: string, path: string): boolean {
  const segments = path.split("/");
  return [...BRANCH_WRITES].some((route) => {
    const [m, template] = route.split(" ") as [string, string];
    const wanted = template.split("/");
    return m === method && wanted.length === segments.length && wanted.every((s, i) => s.startsWith(":") || s === segments[i]);
  });
}

export type BranchRefusal = "outside_branch" | "branch_link";

/** Tables dont chaque ligne appartient à quelqu'un. Les lieux et les dépôts sont communs. */
const OWNED = [
  "persons", "person_names", "families", "family_children", "notes", "events", "event_participants",
  "sources", "citations", "media", "media_links", "research_tasks", "corrections", "multiple_births", "conclusions", "census_households", "census_lines",
  "deeds", "deed_people", "deed_assets",
];
/** Tables communes : on peut y ajouter, pas y changer ce qui existe. */
const SHARED = new Set(["places", "repositories", "dictionary_entries"]);
/** Colonnes qui désignent une ligne d'une table de OWNED. */
const REFERENCES: Record<string, string> = {
  person_id: "persons",
  child_id: "persons",
  partner1_id: "persons",
  partner2_id: "persons",
  family_id: "families",
  event_id: "events",
  source_id: "sources",
  result_source_id: "sources",
  media_id: "media",
  portrait_media_id: "media",
  household_id: "census_households",
  deed_id: "deeds",
};

const has = (db: DatabaseSync, table: string, id: string) => db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(id) !== undefined;

/** Un des identifiants envoyés désigne-t-il une ligne de l'arbre que ce compte ne voit pas ? */
export function namesOutside(db: DatabaseSync, visible: DatabaseSync, ...sent: unknown[]): boolean {
  const ids = new Set<string>();
  const collect = (v: unknown, depth: number): void => {
    if (typeof v === "string") {
      if (v.length > 0 && v.length <= 100 && !/\s/.test(v)) ids.add(v);
    } else if (v && typeof v === "object" && depth < 8) for (const x of Object.values(v)) collect(x, depth + 1);
  };
  for (const s of sent) collect(s, 0);
  for (const id of ids) for (const table of OWNED) if (has(db, table, id) && !has(visible, table, id)) return true;
  return false;
}

/**
 * Relit les changements inscrits au journal après `since`, dans la transaction ;
 * renvoie la raison du refus, ou null si tout est dans la branche.
 * `before` : les personnes de la branche avant l'enregistrement.
 */
export function changesOutside(db: DatabaseSync, visible: DatabaseSync, branch: Branch, before: Set<string>, since: number): BranchRefusal | null {
  const changes = db.prepare("SELECT table_name AS t, row_id AS id, payload, previous FROM change_log WHERE seq > ? ORDER BY seq").all(since) as {
    t: string;
    id: string;
    payload: string | null;
    previous: string | null;
  }[];
  if (changes.length === 0) return null;
  // insertRow est le seul à écrire des valeurs sans leurs valeurs d'avant.
  const created = new Set(changes.filter((c) => c.payload !== null && c.previous === null).map((c) => `${c.t} ${c.id}`));
  const mine = (table: string, id: string) => created.has(`${table} ${id}`) || has(visible, table, id);
  /** Un couple que ce compte voit en entier : ni conjoint ni enfant hors de la branche. */
  const wholeFamily = (id: string): boolean => {
    if (!mine("families", id)) return false;
    const f = db.prepare("SELECT partner1_id AS a, partner2_id AS b FROM families WHERE id = ?").get(id) as { a: string | null; b: string | null } | undefined;
    const children = db.prepare("SELECT child_id AS c FROM family_children WHERE family_id = ? AND deleted_at IS NULL").all(id) as { c: string }[];
    return [f?.a, f?.b, ...children.map((c) => c.c)].every((p) => !p || mine("persons", p));
  };
  for (const c of changes) {
    if (SHARED.has(c.t)) {
      if (!created.has(`${c.t} ${c.id}`)) return "outside_branch";
      continue;
    }
    if (!OWNED.includes(c.t) || !mine(c.t, c.id)) return "outside_branch";
    if (c.t === "families" && !wholeFamily(c.id)) return "outside_branch";
    // La ligne entière, puis ce qui vient d'y être remplacé : rien n'y désigne quelqu'un d'autre.
    const row = db.prepare(`SELECT * FROM ${c.t} WHERE id = ?`).get(c.id) as Record<string, unknown>;
    const previous = c.previous ? (JSON.parse(c.previous) as Record<string, unknown>) : {};
    for (const values of [row, previous]) {
      for (const [column, table] of Object.entries(REFERENCES)) {
        const id = values[column];
        if (typeof id !== "string" || id === "") continue;
        if (table === "families" ? !wholeFamily(id) : !mine(table, id)) return "outside_branch";
      }
    }
  }
  const after = branchMembers(db, branch);
  const deleted = db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NOT NULL");
  for (const id of before) if (!after.has(id) && (id === branch.personId || !deleted.get(id))) return "branch_link";
  for (const id of after) if (!before.has(id) && !created.has(`persons ${id}`)) return "branch_link";
  for (const key of created) if (key.startsWith("persons ") && !after.has(key.slice(8))) return "branch_link";
  return null;
}
