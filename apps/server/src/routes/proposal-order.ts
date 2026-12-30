/**
 * L'ordre des propositions de l'IA : ce qu'il faut accepter avant quoi.
 *
 * L'IA les envoie dans un ordre logique (une date corrigée, puis l'image de l'acte,
 * puis les parents) : la liste suit cet ordre, la plus ancienne d'abord, sauf quand
 * une proposition en demande une autre, qui passe alors devant.
 *
 * Deux liens :
 *   - obligatoire (waitsFor) : acceptée trop tôt, elle échouerait, ou ferait échouer
 *     l'autre. Le serveur la refuse tant que l'autre n'est pas décidée ;
 *   - préférable : seul l'ordre de la liste en tient compte.
 *
 * Une proposition peut aussi porter sur ce qu'une autre créera (« la naissance de la
 * personne proposée juste avant ») : l'IA donne alors l'identifiant de cette
 * proposition à la place de celui de la fiche. Quand elle est acceptée,
 * resolveReferences le remplace par le vrai.
 */
import type { DatabaseSync } from "node:sqlite";

type Body = Record<string, unknown>;
export interface OpenProposal {
  id: string;
  operation: string;
  path: string;
  body: Body;
  summary: string;
}

type Made = "person" | "family" | "event" | "source" | "place" | "repository";
/** Ce que chaque opération crée. */
const MAKES: Record<string, readonly Made[]> = {
  create_person: ["person"],
  add_relative: ["person", "family"],
  create_event: ["event"],
  create_source: ["source"],
  create_place: ["place"],
  create_repository: ["repository"],
  attach_media: ["source"],
  fetch_media: ["source"],
};
const FIELD: Record<string, Made> = { personId: "person", familyId: "family", eventId: "event", sourceId: "source", placeId: "place", repositoryId: "repository" };
const SEGMENT: Record<string, Made> = { persons: "person", events: "event", sources: "source", places: "place", repositories: "repository" };

const target = (path: string) => {
  const m = /^\/api\/([^/]+)\/([^/]+)(\/.*)?$/.exec(path);
  return m ? { segment: m[1]!, id: decodeURIComponent(m[2]!), rest: m[3] ?? "" } : null;
};

/** Les fiches que nomme une proposition : cible du chemin et champs. */
function named(path: string, body: Body): { id: string; made: Made }[] {
  const out: { id: string; made: Made }[] = [];
  const to = target(path);
  if (to && SEGMENT[to.segment]) out.push({ id: to.id, made: SEGMENT[to.segment]! });
  for (const [field, made] of Object.entries(FIELD)) if (typeof body[field] === "string") out.push({ id: body[field], made });
  return out;
}

function createdId(operation: string, result: Body, made: Made): string | null {
  if (!MAKES[operation]?.includes(made)) return null;
  const id = result[`${made}Id`] ?? (operation.startsWith("create_") ? result.id : null);
  return typeof id === "string" ? id : null;
}

function replaceReference(path: string, body: Body, from: string, idOf: (made: Made) => string | null): { path: string; body: Body } {
  const to = target(path);
  const place = to && to.id === from && SEGMENT[to.segment] ? idOf(SEGMENT[to.segment]!) : null;
  const next = { ...body };
  for (const [field, made] of Object.entries(FIELD)) if (next[field] === from) next[field] = idOf(made) ?? from;
  return { path: place ? `/api/${to!.segment}/${encodeURIComponent(place)}${to!.rest}` : path, body: next };
}

/**
 * À l'arrivée d'une proposition qui en nomme d'autres : celles déjà acceptées sont
 * remplacées par la fiche créée. null si l'une ne peut pas servir (refusée, d'un
 * autre compte, ou qui ne crée pas ce qu'on lui demande).
 */
export function checkReferences(db: DatabaseSync, path: string, body: Body, onlyUser: string | null): { path: string; body: Body } | null {
  const find = db.prepare("SELECT operation, status, result, user_id FROM proposals WHERE id = ?");
  let sent = { path, body };
  for (const { id, made } of named(path, body)) {
    const p = find.get(id);
    if (!p) continue;
    const operation = String(p.operation);
    if ((onlyUser && p.user_id !== onlyUser) || p.status === "rejected" || !MAKES[operation]?.includes(made)) return null;
    if (p.status !== "accepted") continue;
    const result = JSON.parse(String(p.result ?? "null")) as Body | null;
    if (!result || !createdId(operation, result, made)) return null;
    sent = replaceReference(sent.path, sent.body, id, (m) => createdId(operation, result, m));
  }
  return sent;
}

/** Une proposition vient d'être acceptée : celles qui portaient sur ce qu'elle crée reçoivent le vrai identifiant. */
export function resolveReferences(db: DatabaseSync, accepted: { id: string; operation: string }, result: unknown): void {
  if (!MAKES[accepted.operation] || !result || typeof result !== "object") return;
  const waiting = db
    .prepare("SELECT id, path, body FROM proposals WHERE status IN ('pending', 'failed') AND (instr(path, ?) > 0 OR instr(body, ?) > 0)")
    .all(accepted.id, accepted.id);
  for (const w of waiting) {
    const next = replaceReference(String(w.path), JSON.parse(String(w.body)) as Body, accepted.id, (made) => createdId(accepted.operation, result as Body, made));
    db.prepare("UPDATE proposals SET path = ?, body = ? WHERE id = ?").run(next.path, JSON.stringify(next.body), String(w.id));
  }
}

export interface Waiting {
  id: string;
  summary: string;
  /** Refusée : ce qu'elle devait créer n'existera pas. */
  rejected: boolean;
}

/** Les propositions à décider (`open`, la plus ancienne d'abord), dans l'ordre où les accepter, et ce que chacune attend. */
export function orderProposals(db: DatabaseSync, open: OpenProposal[]): { order: string[]; waitsFor: Map<string, Waiting[]> } {
  const byId = new Map(open.map((p) => [p.id, p]));
  const waitsFor = new Map<string, Waiting[]>();
  const before = new Map<string, Set<string>>();
  const after = (p: OpenProposal, first: OpenProposal, required: boolean) => {
    if (p === first) return;
    before.set(p.id, (before.get(p.id) ?? new Set()).add(first.id));
    const list = waitsFor.get(p.id) ?? [];
    if (required && !list.some((w) => w.id === first.id)) waitsFor.set(p.id, [...list, { id: first.id, summary: first.summary, rejected: false }]);
  };
  const group = (key: (p: OpenProposal) => string | null) => {
    const out = new Map<string, OpenProposal[]>();
    for (const p of open) {
      const k = key(p);
      if (k) out.set(k, [...(out.get(k) ?? []), p]);
    }
    return out;
  };
  const on = (operation: string) => (p: OpenProposal) => (p.operation === operation ? (target(p.path)?.id ?? null) : null);
  const text = (v: unknown) => (typeof v === "string" ? v : null);

  const households = group((p) => (p.operation === "enter_census" && p.body.otherHousehold !== true ? text(p.body.sourceId) : null));
  const reorders = group(on("reorder_images"));
  const eventUpdates = group(on("update_event"));
  const researchUpdates = group(on("update_research"));
  const reuses = group((p) => (p.operation === "reuse_image" ? text(p.body.mediaId) : null));
  const moves = group(on("move_image"));
  const rejected = db.prepare("SELECT summary FROM proposals WHERE id = ? AND status = 'rejected'");
  const all = (list: OpenProposal[] | undefined, p: OpenProposal, required: boolean) => list?.forEach((first) => after(p, first, required));

  for (const p of open) {
    for (const { id } of named(p.path, p.body)) {
      const first = byId.get(id);
      if (first) after(p, first, true);
      else {
        const gone = rejected.get(id);
        if (gone) waitsFor.set(p.id, [...(waitsFor.get(p.id) ?? []), { id, summary: String(gone.summary), rejected: true }]);
      }
    }
    const to = target(p.path)?.id ?? "";
    switch (p.operation) {
      case "enter_census":
        // Un second foyer sur la même page : le premier d'abord, il serait refusé ensuite.
        if (p.body.otherHousehold === true) all(households.get(text(p.body.sourceId) ?? ""), p, true);
        break;
      case "attach_media":
      case "fetch_media":
        // L'ordre des images nomme toutes celles de l'acte : une de plus le ferait échouer.
        all(reorders.get(text(p.body.sourceId) ?? ""), p, true);
        // L'image prend son nom de l'événement : la date corrigée d'abord.
        all(eventUpdates.get(text(p.body.eventId) ?? ""), p, false);
        break;
      case "reuse_image":
        all(reorders.get(to), p, true);
        break;
      case "remove_image":
      case "move_image": {
        if (p.operation === "remove_image") all(reuses.get(to), p, true);
        const source = text(db.prepare("SELECT source_id FROM media WHERE id = ?").get(to)?.source_id);
        if (source && (p.operation === "remove_image" || (p.body.sourceId && p.body.sourceId !== source))) all(reorders.get(source), p, true);
        break;
      }
      case "reorder_images":
        // Une image nommée qui n'est pas encore dans l'acte : son déplacement d'abord.
        for (const id of Array.isArray(p.body.mediaIds) ? p.body.mediaIds : [])
          all(moves.get(String(id))?.filter((m) => m.body.sourceId === to && db.prepare("SELECT source_id FROM media WHERE id = ?").get(String(id))?.source_id !== to), p, true);
        break;
      case "delete_research":
        for (const id of Array.isArray(p.body.ids) ? p.body.ids : []) all(researchUpdates.get(String(id)), p, false);
        break;
    }
  }

  const order: string[] = [];
  const seen = new Set<string>();
  const place = (p: OpenProposal) => {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    for (const id of before.get(p.id) ?? []) place(byId.get(id)!);
    order.push(p.id);
  };
  open.forEach(place);
  return { order, waitsFor };
}

/** Les propositions à décider, la plus ancienne d'abord ; `userId` : seulement les siennes. */
export function openProposals(db: DatabaseSync, userId: string | null): OpenProposal[] {
  return db
    .prepare("SELECT id, operation, path, body, summary FROM proposals WHERE status IN ('pending', 'failed') AND (? IS NULL OR user_id = ?) ORDER BY created_at, rowid")
    .all(userId, userId)
    .map((r) => ({ id: String(r.id), operation: String(r.operation), path: String(r.path), body: JSON.parse(String(r.body)) as Body, summary: String(r.summary) }));
}
