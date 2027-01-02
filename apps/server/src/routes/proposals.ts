/**
 * Propositions de modification de l'IA, sous /api/proposals.
 *
 *   POST /                 { operation, method, path, body, summary, reason, sourceId?, doubt? } :
 *                          enregistre une proposition (jeton « lecture et propositions » seulement) ;
 *                          sourceId : l'acte lu ; doubt : ce qui reste douteux dans la lecture
 *   GET  /?status=pending  les propositions : celles à décider dans l'ordre où les accepter, avec ce
 *                          que chacune attend (waitsFor, voir proposal-order.ts), puis les autres,
 *                          les plus récentes d'abord (propriétaire, éditeurs, jetons)
 *   POST /:id/accept       applique la proposition (propriétaire, éditeurs) ; supprimer un acte en
 *                          double ou un foyer recensé demande en plus { confirmed: true }, sinon confirmation_required ;
 *                          proposal_waiting quand une autre doit être décidée avant
 *                          enter_census ne s'accepte pas ici (census_review_required) : le ménage se
 *                          relit et s'enregistre sur la page de saisie (routes/census.ts)
 *   GET  /:id/duplicate    pour delete_source : l'acte à supprimer et l'acte à garder, à comparer,
 *                          et ce qui empêche la suppression s'il y a lieu (propriétaire, éditeurs)
 *   POST /:id/reject       la refuse (propriétaire, éditeurs)
 *   POST /:id/preview      ce que l'accepter changerait, sans rien enregistrer : la proposition
 *                          est jouée sur une copie de l'arbre (voir proposal-preview.ts)
 *   POST /purge            {statuses?, olderThanDays?, dryRun?} supprime de l'historique les
 *                          propositions décidées (acceptées, refusées ; les deux par défaut),
 *                          toutes ou celles décidées depuis plus de N jours (propriétaire, éditeurs)
 *   DELETE /:id            supprime une proposition décidée de l'historique (propriétaire, éditeurs)
 *
 * Un compte limité à une branche (privacy/branch.ts) ne voit et ne décide que les
 * propositions de sa propre IA, qui ne peut rien proposer hors de cette branche.
 * Le propriétaire et les autres éditeurs les voient toutes.
 *
 * Supprimer une proposition ne défait rien dans l'arbre : ce qu'elle a changé
 * reste, avec sa trace au journal d'activité. Une proposition en attente ou à
 * revoir ne se supprime pas : on la refuse.
 *
 * Une proposition est un appel de l'API mis en attente. Seules les opérations
 * de saisie courantes sont permises (OPERATIONS de @stemma84/mcp : créer ou
 * modifier une personne, un événement, une note, une conclusion, une source, une citation, une
 * recherche, une correction, un dépôt, un lieu, rattacher une image du dossier d'import ou
 * d'un site d'archives ; six suppressions seulement : une citation erronée, des recherches,
 * l'image d'un acte, le lien d'une personne nommée dans un acte, un acte vide en double,
 * un foyer recensé). L'acceptation rejoue
 * l'appel au nom de la personne qui accepte, avec son cookie et son jeton
 * CSRF : l'API vérifie la saisie comme si elle l'avait tapée elle-même, la
 * modification est versionnée et inscrite au journal comme les autres.
 */
import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { OPERATIONS, unknownFields, type Operation } from "@stemma84/mcp";
import type { Store } from "../db/store.ts";
import { audit } from "../auth/audit.ts";
import { existingSourceFinder } from "../sources/existing.ts";
import { cleanImportPath, importFileOf, MAX_FETCHED, possibleSources, sourcesOfEvent } from "./media-import.ts";
import { imageUrl } from "../media/remote-image.ts";
import { requireRole, treeSeenBy } from "../auth/guard.ts";
import { branchMayPropose, namesOutside } from "../privacy/branch-edit.ts";
import { PROPOSAL_HEADER } from "./edit.ts";
import { requestDatabase } from "../db/store.ts";
import { memoryCopy } from "../privacy/reader-view.ts";
import { lastChangeSeq } from "../sources/titles.ts";
import { duplicateRefusal, sourceSummary } from "../sources/duplicates.ts";
import { checkReferences, openProposals, orderProposals, resolveReferences } from "./proposal-order.ts";
import { describe, describeChanges } from "./proposal-preview.ts";
import { proposedHousehold } from "./census.ts";
import { conclusionCard, proposedConclusion } from "./conclusions.ts";
import { hasDeed, readDeed } from "../deeds/deeds.ts";
import { Invalid } from "./edit.ts";
import { readPreferences } from "./preferences.ts";

/** Opérations qui écrivent un fichier d'image : pas d'essai à blanc (voir proposal-preview.ts). */
const NOT_SIMULATED = new Set(["attach_media", "fetch_media", "reuse_image"]);

const STATUSES = ["pending", "accepted", "rejected", "failed"];
/** L'acte que delete_source supprimerait. */
const duplicateId = (path: string) => decodeURIComponent(/^\/api\/sources\/([^/]+)/.exec(path)?.[1] ?? "");
/** Le foyer que delete_household supprimerait. */
const householdId = (path: string) => decodeURIComponent(/^\/api\/census\/([^/]+)/.exec(path)?.[1] ?? "");
/** Suppressions à confirmer à part, après avoir vu ce qui partirait : jamais d'un seul geste, ni dans un lot. */
const CONFIRMED = new Set(["delete_source", "delete_household"]);
/** Conclusions sur un cas difficile : montrées en entier sur la carte. */
const CONCLUSIONS = new Set(["create_conclusion", "update_conclusion"]);
/** Morceau de chemin : un identifiant (UUID, ou ce qu'un import a pu créer). */
const ID = "[A-Za-z0-9_-]{1,100}";

/** La proposition correspond-elle exactement à l'opération annoncée ? */
function allowed(operation: string, method: string, path: string): boolean {
  const op = OPERATIONS[operation as Operation];
  if (!op || op.method !== method) return false;
  const pattern = op.path("\u0000").replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace("\u0000", ID);
  return new RegExp(`^${pattern}$`).test(path);
}

/**
 * Propositions en train d'être appliquées : une seconde acceptation de la même
 * (deux onglets, un lot relancé en revenant sur l'écran) est refusée tant que
 * la première n'est pas finie, pour ne jamais l'appliquer deux fois.
 */
const applying = new Set<string>();

/**
 * L'acte d'où vient une proposition, pour le montrer avant d'accepter : celui
 * que l'IA a nommé (source_id), sinon celui que l'opération touche (source
 * modifiée ou citée, image rangée dans une source, sources de l'événement
 * modifié ou de la citation retirée). null quand on ne peut pas le savoir
 * (une personne créée d'après un acte que l'IA n'a pas nommé).
 */
function actOf(db: DatabaseSync, r: Record<string, unknown>, body: Record<string, unknown>) {
  const path = String(r.path);
  let id = typeof r.source_id === "string" ? r.source_id : typeof body.sourceId === "string" ? body.sourceId : null;
  id ??= /^\/api\/(?:sources|deeds)\/([^/]+)/.exec(path)?.[1] ?? null;
  if (!id) {
    const citation = /^\/api\/citations\/([^/]+)/.exec(path)?.[1];
    if (citation) id = (db.prepare("SELECT source_id FROM citations WHERE id = ?").get(decodeURIComponent(citation))?.source_id as string | undefined) ?? null;
  }
  if (!id) {
    const link = /^\/api\/participants\/([^/]+)/.exec(path)?.[1];
    const event = link ? (db.prepare("SELECT event_id FROM event_participants WHERE id = ?").get(decodeURIComponent(link))?.event_id as string | undefined) : undefined;
    if (event) id = sourcesOfEvent(db, event)[0]?.id ?? null;
  }
  if (!id) {
    const event = /^\/api\/events\/([^/]+)/.exec(path)?.[1] ?? (typeof body.eventId === "string" ? body.eventId : undefined);
    if (event) id = sourcesOfEvent(db, decodeURIComponent(event))[0]?.id ?? null;
  }
  // Opération sur une image (remove_image, move_image) : son acte, et cette image-là plutôt que la première.
  // Pour un retrait, toujours l'acte de l'image, même si l'IA en a nommé un autre.
  const mediaId = /^\/api\/media\/([^/]+)\/(?:remove|place)$/.exec(path)?.[1] ?? null;
  if (mediaId && (!id || path.endsWith("/remove"))) id = (db.prepare("SELECT source_id FROM media WHERE id = ?").get(mediaId)?.source_id as string | undefined) ?? null;
  // Suppression d'un doublon : l'acte montré est celui qui partirait.
  if (r.operation === "delete_source") id = duplicateId(path);
  if (r.operation === "delete_household") id = (db.prepare("SELECT source_id FROM census_households WHERE id = ?").get(householdId(path))?.source_id as string | undefined) ?? null;
  if (!id) return null;
  const s = db.prepare("SELECT id, kind, title, call_number, view, url, transcription, repository_id FROM sources WHERE id = ? AND deleted_at IS NULL").get(decodeURIComponent(id));
  if (!s) return null;
  const images = db
    .prepare("SELECT id, mime_type FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position, created_at, rowid")
    .all(String(s.id)) as { id: string; mime_type: string }[];
  const shown = images.some((m) => m.id === mediaId) ? images.filter((m) => m.id === mediaId) : images;
  const repository = s.repository_id ? (db.prepare("SELECT name FROM repositories WHERE id = ?").get(String(s.repository_id))?.name as string | undefined) : undefined;
  return {
    id: String(s.id),
    kind: String(s.kind),
    title: String(s.title),
    repository: repository ?? null,
    callNumber: (s.call_number as string | null) ?? null,
    view: (s.view as string | null) ?? null,
    url: (s.url as string | null) ?? null,
    hasTranscription: Boolean(s.transcription),
    images: images.length,
    // Première image affichable (pas un PDF ni un TIFF), pour la vignette ; l'image visée s'il y en a une.
    firstImageId: shown.find((m) => m.mime_type !== "application/pdf" && m.mime_type !== "image/tiff")?.id ?? null,
  };
}

/** Sources qui sont peut-être déjà l'acte que cette proposition créerait : la personne qui l'accepte choisit. */
function existingFor(db: DatabaseSync, operation: string, body: Record<string, unknown>, find?: ReturnType<typeof existingSourceFinder>) {
  return (operation === "attach_media" || operation === "fetch_media") && !body.sourceId ? possibleSources(db, body, find) : [];
}

function row(r: Record<string, unknown>, db?: DatabaseSync, find?: ReturnType<typeof existingSourceFinder>, forAi = false) {
  const body = JSON.parse(String(r.body)) as Record<string, unknown>;
  return {
    id: String(r.id),
    tokenName: (r.token_name as string | null) ?? null,
    operation: String(r.operation),
    method: String(r.method),
    path: String(r.path),
    body,
    summary: String(r.summary),
    reason: String(r.reason),
    doubt: (r.doubt as string | null) || null,
    act: db ? actOf(db, r, body) : null,
    // Une fois décidée, la comparaison avec « avant » n'a plus de sens : seul le détail des champs reste.
    conclusion: db && CONCLUSIONS.has(String(r.operation)) && (r.status === "pending" || r.status === "failed") ? conclusionCard(db, String(r.operation), String(r.path), body, forAi) : null,
    existing: db && (r.status === "pending" || r.status === "failed") ? existingFor(db, String(r.operation), body, find) : [],
    status: String(r.status),
    createdAt: String(r.created_at),
    decidedAt: (r.decided_at as string | null) ?? null,
    decidedBy: (r.decided_by as string | null) ?? null,
    result: r.result ? (JSON.parse(String(r.result)) as unknown) : null,
  };
}

export const proposalRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;
    /** La proposition demandée ; celle d'un autre n'existe pas pour un compte limité à une branche. */
    const find = (request: FastifyRequest, id: string, more = "") => {
      const found = db().prepare(`SELECT * FROM proposals WHERE id = ? ${more}`).get(id);
      return found && request.user!.branch && found.user_id !== request.user!.id ? undefined : found;
    };

    app.post("/", async (request, reply) => {
      if (request.tokenScope !== "propose") return reply.code(403).send({ error: "forbidden" });
      const b = (request.body ?? {}) as Record<string, unknown>;
      const operation = String(b.operation ?? "");
      const method = String(b.method ?? "");
      let path = String(b.path ?? "");
      const summary = typeof b.summary === "string" ? b.summary.trim().slice(0, 300) : "";
      const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 4000) : "";
      let body = b.body && typeof b.body === "object" && !Array.isArray(b.body) ? (b.body as Record<string, unknown>) : null;
      if (!allowed(operation, method, path) || !body || !summary || !reason) return reply.code(400).send({ error: "invalid" });
      // Elle porte peut-être sur ce qu'une autre proposition créera (ou vient de créer).
      const referred = checkReferences(db(), path, body, request.user!.branch ? request.user!.id : null);
      if (!referred) return reply.code(400).send({ error: "proposal_reference" });
      ({ path, body } = referred);
      // L'arbre tel que le compte de cette IA le voit.
      const tree = treeSeenBy(request, store);
      if (request.user!.branch && (!branchMayPropose(method, path) || namesOutside(store.db, tree, path.split("/"), body, b.sourceId))) return reply.code(403).send({ error: "outside_branch" });
      const doubt = typeof b.doubt === "string" ? b.doubt.trim().slice(0, 1000) || null : null;
      const sourceId = typeof b.sourceId === "string" && b.sourceId.trim() ? b.sourceId.trim() : null;
      // L'acte nommé doit exister : sinon l'écran ne pourrait pas le montrer.
      if (sourceId && !tree.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId)) return reply.code(400).send({ error: "source_not_found" });
      // Un champ que l'opération ne lit pas : refusé tout de suite, plutôt qu'ignoré ou en échec à l'acceptation.
      const unknown = unknownFields(operation as Operation, body as Record<string, unknown>);
      if (unknown.length) return reply.code(400).send({ error: "unknown_fields", fields: unknown });
      // Supprimer des recherches : chacune doit exister, sinon l'assistant s'est trompé d'identifiant.
      if (operation === "delete_research") {
        const ids = (body as Record<string, unknown>).ids;
        if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 || !ids.every((x) => typeof x === "string")) return reply.code(400).send({ error: "invalid" });
        const alive = tree.prepare("SELECT 1 FROM research_tasks WHERE id = ? AND deleted_at IS NULL");
        const missing = (ids as string[]).filter((x) => !alive.get(x));
        if (missing.length) return reply.code(400).send({ error: "research_not_found", ids: missing });
      }
      // Supprimer un doublon : l'acte à garder doit exister, et l'autre être vide.
      if (operation === "delete_source") {
        const refusal = duplicateRefusal(tree, duplicateId(path), (body as Record<string, unknown>).keepSourceId);
        if (refusal) return reply.code(400).send(refusal);
      }
      // Supprimer un foyer : il doit exister.
      if (operation === "delete_household" && !tree.prepare("SELECT 1 FROM census_households WHERE id = ? AND deleted_at IS NULL").get(householdId(path))) return reply.code(400).send({ error: "household_not_found" });
      // Un ménage : relu dès maintenant comme il le sera à la saisie, pour que l'assistant corrige.
      if (operation === "enter_census") {
        try {
          proposedHousehold(tree, body as Record<string, unknown>, readPreferences(store));
        } catch (error) {
          if (error instanceof Invalid) return reply.code(400).send({ error: error.code });
          throw error;
        }
      }
      // Une conclusion : des preuves, un degré, des actes de l'arbre ; jamais une conclusion privée.
      if (CONCLUSIONS.has(operation)) {
        try {
          proposedConclusion(tree, operation, path, body as Record<string, unknown>);
        } catch (error) {
          if (error instanceof Invalid) return reply.code(400).send({ error: error.code });
          throw error;
        }
      }
      // Un acte notarié : relu dès maintenant comme il le sera à l'acceptation.
      if (operation === "enter_deed") {
        const act = decodeURIComponent(path.split("/")[3] ?? "");
        if (!tree.prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(act)) return reply.code(400).send({ error: "source_not_found" });
        if (hasDeed(tree, act)) return reply.code(400).send({ error: "deed_exists" });
        try {
          readDeed(tree, body as Record<string, unknown>);
        } catch (error) {
          if (error instanceof Invalid) return reply.code(400).send({ error: error.code });
          throw error;
        }
      }
      // Retirer une image : elle doit être dans un acte.
      if (operation === "remove_image" && !tree.prepare("SELECT 1 FROM media WHERE id = ? AND source_id IS NOT NULL AND deleted_at IS NULL").get(/^\/api\/media\/([^/]+)/.exec(path)?.[1] ?? ""))
        return reply.code(400).send({ error: "image_not_found" });
      // Rattacher une image : on vérifie dès maintenant ce qui ferait échouer l'acceptation,
      // pour que l'assistant corrige sa proposition au lieu de la laisser « à revoir ».
      if (operation === "attach_media" || operation === "fetch_media") {
        const f = body as Record<string, unknown>;
        if (operation === "fetch_media") {
          // Les adresses sont seulement relues ici : rien n'est téléchargé avant l'acceptation.
          const urls = Array.isArray(f.urls) && f.urls.length ? f.urls : [f.url];
          try {
            if (urls.length > MAX_FETCHED) throw new Error("too_many");
            urls.forEach(imageUrl);
            if (f.pageUrl) imageUrl(f.pageUrl);
          } catch {
            return reply.code(400).send({ error: "fetch_bad_url" });
          }
        } else try {
          // Plusieurs fichiers (images d'un même acte) : chacun doit être un chemin du dossier d'import.
          const files = Array.isArray(f.files) && f.files.length ? f.files : [importFileOf(f)];
          if (files.length > 20) throw new Error("too_many");
          for (const file of files) cleanImportPath(file);
        } catch {
          return reply.code(400).send({ error: "import_path_invalid" });
        }
        if (!f.sourceId && !f.eventId) return reply.code(400).send({ error: "attach_target_required" });
        // Un événement déjà sourcé : dire à l'assistant dans quelle(s) source(s) ranger l'image.
        if (!f.sourceId && typeof f.eventId === "string" && f.newSource !== true) {
          const sources = sourcesOfEvent(tree, f.eventId);
          if (sources.length) return reply.code(400).send({ error: "event_has_source", sources });
          // L'acte est peut-être déjà dans l'arbre, sans être cité : l'assistant vérifie avant d'en proposer un second.
          const existing = possibleSources(tree, f);
          if (existing.length) return reply.code(400).send({ error: "source_may_exist", sources: existing });
        }
      }
      const json = JSON.stringify(body);
      if (json.length > 200_000) return reply.code(400).send({ error: "too_large" });
      const pending = Number(db().prepare("SELECT COUNT(*) AS n FROM proposals WHERE status = 'pending'").get()?.n ?? 0);
      if (pending >= 2000) return reply.code(429).send({ error: "too_many_proposals" });
      const token = request.tokenId ? db().prepare("SELECT name FROM api_tokens WHERE id = ?").get(request.tokenId) : undefined;
      const id = randomUUID();
      db()
        .prepare(
          `INSERT INTO proposals (id, user_id, token_id, token_name, operation, method, path, body, summary, reason, source_id, doubt, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, request.user!.id, request.tokenId ?? null, (token?.name as string | undefined) ?? null, operation, method, path, json, summary, reason, sourceId, doubt, new Date().toISOString());
      return { id };
    });

    app.get<{ Querystring: { status?: string } }>("/", async (request, reply) => {
      if (!request.tokenScope && !requireRole(request, reply, "owner", "editor")) return;
      const status = request.query.status;
      if (status && !STATUSES.includes(status)) return reply.code(400).send({ error: "invalid" });
      const mine = request.user!.branch ? request.user!.id : null;
      const rows = db()
        .prepare(
          `SELECT p.*, u.display_name AS author FROM proposals p LEFT JOIN users u ON u.id = p.user_id
           WHERE (? IS NULL OR p.status = ?) AND (? IS NULL OR p.user_id = ?) ORDER BY p.status NOT IN ('pending', 'failed'), p.created_at DESC LIMIT 3000`,
        )
        .all(status || null, status || null, mine, mine);
      // L'acte de chaque proposition se lit dans l'arbre tel que la personne le voit.
      const tree = store.db;
      // Les sources ne sont lues qu'une fois pour toute la liste.
      const finder = existingSourceFinder(tree);
      const { order, waitsFor } = orderProposals(db(), openProposals(db(), mine));
      const rank = new Map(order.map((id, i) => [id, i]));
      // Les décidées n'ont pas de rang : elles restent après, dans leur ordre (tri stable).
      const place = (r: Record<string, unknown>) => rank.get(String(r.id)) ?? rank.size;
      rows.sort((a, b) => place(a) - place(b));
      return rows.map((r) => ({ ...row(r, tree, finder, request.tokenScope !== undefined), waitsFor: waitsFor.get(String(r.id)) ?? [], author: r.user_id && r.user_id !== request.user!.id ? ((r.author as string | null) ?? null) : null }));
    });

    app.post<{ Params: { id: string } }>("/:id/accept", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const found = find(request, request.params.id);
      if (!found) return reply.code(404).send({ error: "not_found" });
      const p = row(found);
      if (p.status !== "pending" && p.status !== "failed") return reply.code(409).send({ error: "already_decided" });
      if (!allowed(p.operation, p.method, p.path)) return reply.code(400).send({ error: "invalid" });
      // Un ménage se relit ligne par ligne : jamais accepté d'un clic, ni dans un lot.
      if (p.operation === "enter_census") return reply.code(409).send({ error: "census_review_required" });
      if (CONFIRMED.has(p.operation) && (request.body as { confirmed?: unknown } | null)?.confirmed !== true) return reply.code(409).send({ error: "confirmation_required" });
      // Une autre doit être décidée avant : rien n'est essayé, celle-ci reste telle quelle.
      if (orderProposals(db(), openProposals(db(), request.user!.branch ? request.user!.id : null)).waitsFor.has(p.id)) return reply.code(409).send({ error: "proposal_waiting" });
      // L'acte à créer est peut-être déjà dans l'arbre : la personne dit laquelle prendre, ou d'en créer une autre.
      let payload = p.body;
      const existing = existingFor(treeSeenBy(request, store), p.operation, p.body);
      if (existing.length) {
        const choice = (request.body ?? {}) as { sourceId?: unknown; newSource?: unknown };
        const chosen = existing.find((s) => s.sourceId === choice.sourceId);
        if (!chosen && choice.newSource !== true) return reply.code(409).send({ error: "source_choice_required" });
        payload = chosen ? { ...p.body, sourceId: chosen.sourceId, citeEvent: true } : { ...p.body, newSource: true };
      }
      if (applying.has(p.id)) return reply.code(409).send({ error: "already_deciding" });
      applying.add(p.id);
      try {
        // Rejoue l'appel avec la session de la personne qui accepte : mêmes droits, mêmes contrôles.
        const response = await app.inject({
          method: p.method as "POST" | "PATCH" | "DELETE",
          url: p.path,
          headers: {
            cookie: request.headers.cookie ?? "",
            "x-csrf-token": String(request.headers["x-csrf-token"] ?? ""),
            "content-type": "application/json",
            // L'historique dira « proposition de l'IA », avec son résumé.
            [PROPOSAL_HEADER]: p.id,
          },
          payload: JSON.stringify(payload),
        });
        const result = response.headers["content-type"]?.toString().includes("json") ? (response.json() as unknown) : null;
        const ok = response.statusCode < 300;
        db()
          .prepare("UPDATE proposals SET status = ?, decided_at = ?, decided_by = ?, result = ? WHERE id = ?")
          .run(ok ? "accepted" : "failed", new Date().toISOString(), request.user!.username, JSON.stringify(result), p.id);
        if (ok) resolveReferences(db(), p, result);
        audit(db(), {
          action: ok ? "proposal_accepted" : "proposal_failed",
          userId: request.user!.id,
          username: request.user!.username,
          ip: request.ip,
          detail: { id: p.id, operation: p.operation, summary: p.summary },
        });
        if (!ok) return reply.code(422).send({ error: (result as { error?: string } | null)?.error ?? "proposal_failed" });
        return { ok: true, result };
      } finally {
        applying.delete(p.id);
      }
    });

    app.get<{ Params: { id: string } }>("/:id/duplicate", async (request, reply) => {
      if (request.tokenScope || !requireRole(request, reply, "owner", "editor")) return request.tokenScope ? reply.code(403).send({ error: "forbidden" }) : undefined;
      const found = find(request, request.params.id, "AND operation = 'delete_source'");
      if (!found) return reply.code(404).send({ error: "not_found" });
      const p = row(found);
      const id = duplicateId(p.path);
      const keep = typeof p.body.keepSourceId === "string" ? p.body.keepSourceId : "";
      return { remove: sourceSummary(db(), id), keep: sourceSummary(db(), keep), refusal: duplicateRefusal(db(), id, keep) };
    });

    app.post<{ Params: { id: string } }>("/:id/preview", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const found = find(request, request.params.id);
      if (!found) return reply.code(404).send({ error: "not_found" });
      const p = row(found);
      if (!allowed(p.operation, p.method, p.path)) return reply.code(400).send({ error: "invalid" });
      if (p.operation === "enter_census") return reply.code(409).send({ error: "census_review_required" });
      if (NOT_SIMULATED.has(p.operation)) {
        // Où l'image serait rangée : la source donnée, ou celle de l'acte visé.
        const sourceId = p.operation === "reuse_image" ? p.path.split("/")[3] : typeof p.body.sourceId === "string" ? p.body.sourceId : null;
        const eventId = typeof p.body.eventId === "string" ? p.body.eventId : null;
        return {
          simulated: false,
          source: sourceId && db().prepare("SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL").get(sourceId) ? describe(db(), "sources", sourceId) : null,
          event: eventId && db().prepare("SELECT 1 FROM events WHERE id = ? AND deleted_at IS NULL").get(eventId) ? describe(db(), "events", eventId) : null,
          changes: [],
        };
      }
      const copy = memoryCopy(db());
      try {
        const since = lastChangeSeq(copy);
        // Le même appel que l'acceptation, mais toute la requête voit la copie. « await » est à l'intérieur :
        // l'appel ne part qu'à ce moment, et dehors il écrirait dans le vrai arbre.
        const response = await requestDatabase.run(copy, async () =>
          await app.inject({
            method: p.method as "POST" | "PATCH" | "DELETE",
            url: p.path,
            headers: {
              cookie: request.headers.cookie ?? "",
              "x-csrf-token": String(request.headers["x-csrf-token"] ?? ""),
              "content-type": "application/json",
            },
            payload: JSON.stringify(p.body),
          }),
        );
        const result = response.headers["content-type"]?.toString().includes("json") ? (response.json() as { error?: string } | null) : null;
        if (response.statusCode >= 300) return { simulated: true, ok: false, error: result?.error ?? "proposal_failed", changes: [] };
        return { simulated: true, ok: true, changes: describeChanges(db(), copy, since) };
      } finally {
        copy.close();
      }
    });

    app.post<{ Params: { id: string } }>("/:id/reject", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      // En train d'être appliquée : la refuser maintenant la marquerait « refusée » alors qu'elle s'applique.
      if (!find(request, request.params.id)) return reply.code(404).send({ error: "not_found" });
      if (applying.has(request.params.id)) return reply.code(409).send({ error: "already_deciding" });
      const changed = db()
        .prepare("UPDATE proposals SET status = 'rejected', decided_at = ?, decided_by = ? WHERE id = ? AND status IN ('pending', 'failed')")
        .run(new Date().toISOString(), request.user!.username, request.params.id);
      if (changed.changes === 0) return reply.code(404).send({ error: "not_found" });
      return { ok: true };
    });

    app.post("/purge", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const decided = ["accepted", "rejected"];
      const statuses = body.statuses === undefined ? decided : body.statuses;
      if (!Array.isArray(statuses) || statuses.length === 0 || !statuses.every((v) => decided.includes(v as string))) return reply.code(400).send({ error: "invalid" });
      const days = body.olderThanDays === undefined || body.olderThanDays === null ? 0 : Number(body.olderThanDays);
      if (!Number.isInteger(days) || days < 0 || days > 36500) return reply.code(400).send({ error: "invalid" });
      const before = days > 0 ? new Date(Date.now() - days * 86_400_000).toISOString() : null;
      const where = `status IN (${statuses.map(() => "?").join(", ")})${before ? " AND COALESCE(decided_at, created_at) < ?" : ""}${request.user!.branch ? " AND user_id = ?" : ""}`;
      const args = [...(statuses as string[]), ...(before ? [before] : []), ...(request.user!.branch ? [request.user!.id] : [])];
      const ids = (db().prepare(`SELECT id FROM proposals WHERE ${where}`).all(...args) as { id: string }[]).map((r) => r.id);
      if (body.dryRun === true) return { count: ids.length, ids };
      const removed = db().prepare(`DELETE FROM proposals WHERE ${where}`).run(...args);
      return { count: Number(removed.changes) };
    });

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      if (!find(request, request.params.id)) return reply.code(404).send({ error: "not_found" });
      const removed = db().prepare("DELETE FROM proposals WHERE id = ? AND status IN ('accepted', 'rejected')").run(request.params.id);
      if (removed.changes === 0) return reply.code(404).send({ error: "not_found" });
      return { ok: true };
    });
  };
