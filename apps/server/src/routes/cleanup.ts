/**
 * Outils → Ménage : ce qui est en double ou ne sert à rien dans l'arbre, à trier, réunir ou supprimer.
 *
 *   GET  /api/cleanup         -> {events, sources, media, files}
 *                                events : naissances et décès sans source, à côté du même
 *                                événement sourcé (persons/repeated-vitals.ts) ;
 *                                sources : actes cités nulle part ;
 *                                media : images rattachées à rien ;
 *                                files : fichiers du dossier des médias que l'arbre ne connaît
 *                                pas (propriétaire seulement)
 *   POST /api/cleanup/delete  {sourceIds, mediaIds, files, eraseFiles} -> {sources, media, erased}
 *   POST /api/cleanup/events  {pairs: [{keptId, droppedId}]} -> {merged}
 *
 * Rien n'est supprimé sans demande. Au moment de supprimer, chaque élément est
 * vérifié de nouveau : ce qui sert entre-temps est laissé. Avec eraseFiles, les
 * fichiers des images supprimées sont effacés aussi ; `files` l'est toujours.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { eraseFiles, looseFiles, removeMedia } from "../media/remove.ts";
import { fuseRepeatedVitals, repeatedVitals } from "../persons/repeated-vitals.ts";
import { edit, Invalid } from "./edit.ts";
import { deleteSource } from "./sources.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Une source est utilisée si un événement, une personne ou un couple encore là la cite, ou si une recherche l'a trouvée. */
const UNUSED_SOURCE = `s.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM citations c
    LEFT JOIN events e ON e.id = c.event_id LEFT JOIN persons p ON p.id = c.person_id LEFT JOIN families f ON f.id = c.family_id
    WHERE c.source_id = s.id AND c.deleted_at IS NULL
      AND ((e.id IS NOT NULL AND e.deleted_at IS NULL) OR (p.id IS NOT NULL AND p.deleted_at IS NULL) OR (f.id IS NOT NULL AND f.deleted_at IS NULL)))
  AND NOT EXISTS (SELECT 1 FROM research_tasks r WHERE r.result_source_id = s.id AND r.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM census_households h WHERE h.source_id = s.id AND h.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM deeds d WHERE d.source_id = s.id AND d.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM conclusions k, json_each(k.evidence) j WHERE k.deleted_at IS NULL AND json_extract(j.value, '$.sourceId') = s.id)`;
const UNUSED_MEDIA = `m.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM sources s WHERE s.id = m.source_id AND s.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM persons p WHERE p.portrait_media_id = m.id AND p.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM media_links l WHERE l.media_id = m.id AND l.deleted_at IS NULL)`;

export function unused(db: DatabaseSync) {
  const sources = (
    db
      .prepare(
        `SELECT s.id, s.title, s.kind, s.call_number, s.created_at, r.name AS repository, (s.transcription IS NOT NULL AND s.transcription <> '') AS transcribed,
                (SELECT COUNT(*) FROM media m WHERE m.source_id = s.id AND m.deleted_at IS NULL) AS images
         FROM sources s LEFT JOIN repositories r ON r.id = s.repository_id WHERE ${UNUSED_SOURCE} ORDER BY s.title COLLATE NOCASE`,
      )
      .all() as Row[]
  ).map((s) => ({
    id: String(s.id),
    title: String(s.title),
    kind: String(s.kind),
    callNumber: str(s.call_number),
    repository: str(s.repository),
    addedAt: String(s.created_at),
    images: Number(s.images),
    transcribed: Number(s.transcribed) === 1,
  }));
  const media = (db.prepare(`SELECT m.id, m.path, m.original_name, m.mime_type, m.size_bytes, m.created_at FROM media m WHERE ${UNUSED_MEDIA} ORDER BY m.path`).all() as Row[]).map((m) => ({
    id: String(m.id),
    path: String(m.path),
    fileName: String(m.original_name || m.path),
    mimeType: String(m.mime_type),
    size: Number(m.size_bytes),
    addedAt: String(m.created_at),
  }));
  return { sources, media };
}

const strings = (v: unknown): string[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 20_000 || !v.every((x) => typeof x === "string")) throw new Invalid();
  return v as string[];
};

export const cleanupRoutes =
  (store: Store, mediaDir: string): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      return { events: repeatedVitals(store.db), ...unused(store.db), files: request.user?.role === "owner" ? looseFiles(store.realDb, mediaDir) : [] };
    });

    app.post("/events", { bodyLimit: 4 * 1024 * 1024 }, async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const pairs = body.pairs;
        if (!Array.isArray(pairs) || pairs.length > 20_000 || !pairs.every((p) => p && typeof p.keptId === "string" && typeof p.droppedId === "string")) throw new Invalid();
        return { merged: fuseRepeatedVitals(db, pairs) };
      }),
    );

    app.post("/delete", { bodyLimit: 4 * 1024 * 1024 }, async (request, reply) => {
      const isOwner = request.user?.role === "owner";
      let paths: string[] = [];
      let loose: string[] = [];
      let counts: { sources: number; media: number } | null = null;
      const answer = edit(store, request, reply, (db, body) => {
        const wantedFiles = strings(body.files);
        if (wantedFiles.length && !isOwner) throw new Invalid("forbidden");
        const now = unused(db);
        const sources = new Set(now.sources.map((s) => s.id));
        const media = new Set(now.media.map((m) => m.id));
        const sourceIds = strings(body.sourceIds).filter((id) => sources.has(id));
        const mediaIds = strings(body.mediaIds).filter((id) => media.has(id));
        const erased: string[] = [];
        for (const id of sourceIds) {
          // Les images d'un acte supprimé n'ont plus d'acte : elles partent avec lui, sauf celles qu'un lieu montre aussi.
          erased.push(...removeMedia(db, (db.prepare("SELECT id FROM media m WHERE source_id = ? AND deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM media_links l WHERE l.media_id = m.id AND l.place_id IS NOT NULL AND l.deleted_at IS NULL)").all(id) as { id: string }[]).map((m) => m.id)));
          deleteSource(db, id);
        }
        const own = removeMedia(db, mediaIds);
        if (body.eraseFiles === true) paths = [...erased, ...own];
        loose = wantedFiles;
        counts = { sources: sourceIds.length, media: erased.length + own.length };
        return { ok: true };
      });
      if (!counts) return answer;
      // L'arbre est enregistré : les fichiers peuvent partir. Seulement ceux de la liste montrée, relue ici.
      const listed = loose.length ? new Set(looseFiles(store.realDb, mediaDir).map((f) => f.path)) : new Set<string>();
      return { ...(counts as { sources: number; media: number }), erased: eraseFiles(store.realDb, mediaDir, [...paths, ...loose.filter((f) => listed.has(f))]) };
    });
  };
