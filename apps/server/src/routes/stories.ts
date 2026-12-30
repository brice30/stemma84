/**
 * Récits de famille enregistrés, avec leurs retouches :
 *
 *   GET    /api/stories           [{id, title, personId, personName, settings, updatedAt}]
 *   GET    /api/stories/:id       … et {version, nodes, facts}
 *   POST   /api/stories           {title, personId, settings, nodes, facts} -> {id, version}
 *   PATCH  /api/stories/:id       {title} ou {version, nodes, facts} -> {version, previous}
 *   DELETE /api/stories/:id
 *
 * Propriétaire et éditeurs de tout l'arbre : un récit peut nommer des personnes
 * vivantes ou privées. Il est donc absent de la copie des lecteurs
 * (privacy/reader-view.ts), des comptes limités à une branche et de l'IA.
 */
import { gunzipSync, gzipSync } from "node:zlib";
import type { FastifyPluginAsync } from "fastify";
import { cleanStoryNodes, type StoryNode } from "@stemma84/core";
import { requireRole } from "../auth/guard.ts";
import type { Store } from "../db/store.ts";
import { STORY_SCOPES } from "../story/story.ts";
import { deleteRow, insertRow, updateRow } from "../tree/write.ts";
import { edit, has, Invalid, text, type Body } from "./edit.ts";

const MAX_BYTES = 8 * 1024 * 1024;
const OPTIONS = ["portraits", "images", "history", "notes", "questions", "index", "living", "private"];

/** Ce que l'arbre disait de chaque personne racontée : nom, empreinte des faits, empreinte du texte. */
type Facts = Record<string, [string, string, string]>;
interface Content {
  nodes: StoryNode[];
  facts: Facts;
}
const pack = (c: Content) => gzipSync(JSON.stringify(c)).toString("base64");
const unpack = (s: string) => JSON.parse(gunzipSync(Buffer.from(s, "base64"), { maxOutputLength: 4 * MAX_BYTES }).toString("utf8")) as Content;

function settings(value: unknown): string {
  const s = value as Record<string, unknown> | null;
  const options = s?.options as Record<string, unknown> | undefined;
  if (typeof s !== "object" || s === null || !STORY_SCOPES.includes(s.scope as never) || !["fr", "en"].includes(s.lang as string) || typeof options !== "object" || options === null) throw new Invalid();
  if (!Number.isInteger(s.generations) || Number(s.generations) < 1 || Number(s.generations) > 20) throw new Invalid();
  return JSON.stringify({ scope: s.scope, generations: s.generations, lang: s.lang, options: Object.fromEntries(OPTIONS.map((o) => [o, options[o] === true])) });
}
function content(body: Body): string {
  const nodes = cleanStoryNodes(body.nodes);
  if (!nodes || nodes.length === 0 || typeof body.facts !== "object" || body.facts === null) throw new Invalid();
  const facts: Facts = {};
  for (const [id, f] of Object.entries(body.facts as Record<string, unknown>)) {
    if (!/^[\w-]{1,64}$/.test(id) || !Array.isArray(f) || f.length !== 3 || !f.every((x) => typeof x === "string" && x.length <= 500)) throw new Invalid();
    facts[id] = f as [string, string, string];
  }
  return pack({ nodes, facts });
}
function title(body: Body): string {
  const said = text(body.title, 200);
  if (!said) throw new Invalid("story_title_required");
  return said;
}

type WithId = { Params: { id: string } };
type Row = Record<string, string | null>;

export const storiesRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const summary = (r: Row) => ({
      id: r.id,
      title: r.title,
      personId: r.person_id,
      personName: r.surname === null && r.given === null ? null : `${r.surname ?? ""} ${r.given ?? ""}`.trim(),
      settings: JSON.parse(String(r.story_settings)) as object,
      updatedAt: r.updated_at,
    });
    const SELECT = `SELECT s.*, n.surname, n.given FROM stories s
      LEFT JOIN persons p ON p.id = s.person_id AND p.deleted_at IS NULL
      LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE s.deleted_at IS NULL`;

    app.get("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      return (store.db.prepare(`${SELECT} ORDER BY s.updated_at DESC`).all() as Row[]).map(summary);
    });
    app.get<WithId>("/:id", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const row = store.db.prepare(`${SELECT} AND s.id = ?`).get(request.params.id) as Row | undefined;
      if (!row) return reply.code(404).send({ error: "not_found" });
      return { ...summary(row), version: row.version, ...unpack(String(row.story_content)) };
    });

    const versionOf = (id: string) => (store.db.prepare("SELECT version FROM stories WHERE id = ?").get(id) as { version: string }).version;
    app.post("/", { bodyLimit: MAX_BYTES }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const personId = body.personId;
        if (typeof personId !== "string" || !db.prepare("SELECT 1 FROM persons WHERE id = ? AND deleted_at IS NULL").get(personId)) throw new Invalid("not_found");
        const id = insertRow(db, "stories", { title: title(body), person_id: personId, story_settings: settings(body.settings), story_content: content(body) });
        return { id, version: versionOf(id) };
      }),
    );
    app.patch<WithId>("/:id", { bodyLimit: MAX_BYTES }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const { id } = request.params;
        const row = db.prepare("SELECT version FROM stories WHERE id = ? AND deleted_at IS NULL").get(id) as { version: string } | undefined;
        if (!row) return false;
        const changes: Record<string, string> = {};
        if (has(body, "title")) changes.title = title(body);
        if (has(body, "nodes")) {
          // Deux personnes, ou deux onglets, sur le même récit : on n'écrase pas les retouches de l'autre.
          if (body.version !== row.version) throw new Invalid("story_changed");
          changes.story_content = content(body);
        }
        updateRow(db, "stories", id, changes);
        return { version: versionOf(id), previous: row.version };
      }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "stories", request.params.id) && { ok: true }));
  };
