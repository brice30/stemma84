/**
 * Saisie à partir de l'acte (propriétaire et éditeurs de tout l'arbre), sous /api/act-entry.
 *
 *   GET  /start?sourceId=   de quoi ouvrir l'écran sur un acte de l'arbre : sa source, ses
 *                           images, et ce que l'arbre en sait déjà (type, date, personnes)
 *   POST /file    {data | importPath}   un nouveau fichier : est-il lisible, et déjà dans l'arbre ?
 *   POST /fetch   {url}     l'image à cette adresse directe, téléchargée pour la page : {fileName, mimeType, data}.
 *                           Rien n'est rangé ; un site qui refuse n'est pas contourné (media/remote-image.ts)
 *   POST /suggest {type, date, people}   personnes de l'arbre ressemblantes, par clé
 *   POST /preview {…saisie} la liste de ce qui serait créé ou modifié ; rien n'est enregistré
 *   POST /        {…saisie, fingerprint, file?}   enregistre tout, en une seule révision :
 *                           {personId, sourceId, revisionId}. Refusé si un choix manque
 *                           (act_choices), et si la liste n'est plus celle qui a été
 *                           montrée (act_changed, avec la nouvelle).
 *                           file : {data, fileName}, ou {importPath} pour un fichier du dossier
 *                           d'import, qui le quitte une fois rangé (importFileKept s'il y reste
 *                           parce que le serveur n'a pas pu l'effacer)
 *
 * L'annulation est celle de l'historique : POST /api/revisions/:id/undo.
 * La saisie elle-même est décrite dans acts/entry.ts, ses règles dans acts/apply.ts.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { parseDateInput, placeShortLabel } from "@stemma84/core";
import { requireRole } from "../auth/guard.ts";
import type { Store } from "../db/store.ts";
import type { ImageJobs } from "../media/image-jobs.ts";
import { ServerBusy } from "../media/image-jobs.ts";
import { downloadImage } from "../media/remote-image.ts";
import { applyAct, revisionSummary } from "../acts/apply.ts";
import { RepeatedEntries } from "../acts/repeated.ts";
import { ACT_TYPES, FILIATIONS, readEntry, SUBJECTS, type ActType, type Sex } from "../acts/entry.ts";
import { suggestPeople, type Named } from "../acts/matching.ts";
import { previewAct, type ActPreview, type HouseholdPreview } from "../acts/preview.ts";
import { actType, refreshSourceTitles } from "../sources/titles.ts";
import { currentRevisionId } from "../tree/write.ts";
import { edit, Invalid, text, type Body } from "./edit.ts";
import { parentFamilies, roles, type FamilyRow } from "./family.ts";
import { insideFolder } from "../backup/service.ts";
import { convertFirst, decodeUpload, documentType, MAX_SOURCE_IMAGE_BYTES, preconvertedPages, sourceImages, storeSourceImage } from "./media.ts";
import { clearImportFile, readImportFile } from "./media-import.ts";
import { readPreferences } from "./preferences.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
export const UPLOAD_LIMIT = Math.ceil(MAX_SOURCE_IMAGE_BYTES * 1.4) + 256 * 1024;

/** L'enregistrement attend une nouvelle vérification : la liste n'est plus la même. */
export class Changed extends Error {
  readonly preview: ActPreview | HouseholdPreview;
  constructor(preview: ActPreview | HouseholdPreview) {
    super("act_changed");
    this.preview = preview;
  }
}

export function refuse(reply: FastifyReply, error: unknown) {
  if (error instanceof Invalid) return reply.code(error.code === "not_found" ? 404 : error.code === "invalid" ? 400 : 422).send({ error: error.code });
  if (error instanceof Changed) return reply.code(409).send({ error: "act_changed", preview: error.preview });
  if (error instanceof ServerBusy) return reply.code(503).header("Retry-After", "15").send({ error: "server_busy" });
  throw error;
}

/** Le lieu tel que l'écran l'écrit dans ses champs (« Vienne (38) »). */
export function placeLabel(db: DatabaseSync, id: string | null): string | null {
  const p = id ? (db.prepare("SELECT name, department_code, country FROM places WHERE id = ?").get(id) as Row | undefined) : undefined;
  return p ? placeShortLabel({ name: String(p.name), departmentCode: str(p.department_code) ?? undefined, country: str(p.country) ?? undefined }) : null;
}

/** Date et adresse d'un recensement déjà cité fiche par fiche. */
function censusEvent(db: DatabaseSync, sourceId: string) {
  const e = db
    .prepare("SELECT e.* FROM citations c JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL WHERE c.source_id = ? AND c.deleted_at IS NULL AND e.type = 'CENS' ORDER BY e.date_sort IS NULL, c.created_at LIMIT 1")
    .get(sourceId) as Row | undefined;
  return e ? { date: str(e.date_gedcom), time: null, place: placeLabel(db, str(e.place_id)), placeDetail: str(e.place_detail), age: null, husbandAge: null, wifeAge: null } : null;
}

/** Ce que l'arbre sait déjà de l'acte d'une source : l'événement qu'elle cite et ses personnes. */
function knownAct(db: DatabaseSync, sourceId: string) {
  const kind = String((db.prepare("SELECT kind FROM sources WHERE id = ?").get(sourceId) as Row).kind);
  // Un recensement : la liste entière se saisit par foyer (routes/census.ts).
  const household = db.prepare("SELECT 1 FROM census_households WHERE source_id = ? AND deleted_at IS NULL").get(sourceId) !== undefined;
  const type = kind === "census" || household ? "CENS" : actType(db, sourceId, kind);
  if (type === "CENS") return { type, event: censusEvent(db, sourceId), people: [], household };
  if (!ACT_TYPES.includes(type as ActType)) return { type: null, event: null, people: [] };
  const act = type as ActType;
  const rows = db
    .prepare(
      `SELECT e.* FROM citations c JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL
       WHERE c.source_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at, c.rowid`,
    )
    .all(sourceId) as Row[];
  const wanted = { BIRT: ["BIRT"], BAPM: ["BAPM", "CHR"], MARR: ["MARR"], DEAT: ["DEAT"], BURI: ["BURI", "CREM"] }[act];
  const e = rows.find((r) => wanted.includes(String(r.type)));
  if (!e) return { type: act, event: null, people: [] };
  const people: { key: string; personId: string; surname: string; given: string; sex: Sex }[] = [];
  const add = (key: string, id: string | null) => {
    const p = id && (db.prepare("SELECT p.sex, n.surname, n.given FROM persons p LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE p.id = ? AND p.deleted_at IS NULL").get(id) as Row | undefined);
    if (p) people.push({ key, personId: id, surname: String(p.surname ?? ""), given: String(p.given ?? ""), sex: p.sex as Sex });
  };
  const family = e.family_id ? (db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL").get(String(e.family_id)) as unknown as FamilyRow | undefined) : undefined;
  if (act === "MARR" && family) {
    const r = roles(db, family);
    add("husband", r.father);
    add("wife", r.mother);
  } else add(SUBJECTS[act][0]!, str(e.person_id));
  for (const [child, father, mother] of FILIATIONS[act]) {
    const id = people.find((p) => p.key === child)?.personId;
    const parents = id ? parentFamilies(db, id)[0] : undefined;
    if (!parents) continue;
    const r = roles(db, parents);
    add(father, r.father);
    add(mother, r.mother);
  }
  return { type: act, event: { date: str(e.date_gedcom), time: str(e.time), place: placeLabel(db, str(e.place_id)), placeDetail: str(e.place_detail), age: str(e.age), husbandAge: str(e.husband_age), wifeAge: str(e.wife_age) }, people };
}

export const actEntryRoutes =
  (store: Store, mediaDir: string, importDir: string, images: ImageJobs): FastifyPluginAsync =>
  async (app) => {
    const repeated = new RepeatedEntries();
    app.get<{ Querystring: { sourceId?: string } }>("/start", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      const db = store.realDb;
      const id = request.query.sourceId ?? "";
      const s = db
        .prepare("SELECT s.*, r.name AS repository FROM sources s LEFT JOIN repositories r ON r.id = s.repository_id WHERE s.id = ? AND s.deleted_at IS NULL")
        .get(id) as Row | undefined;
      if (!s) return reply.code(404).send({ error: "not_found" });
      return {
        source: {
          id,
          title: String(s.title),
          kind: String(s.kind),
          repositoryId: str(s.repository_id),
          repository: str(s.repository),
          callNumber: str(s.call_number),
          view: str(s.view),
          recordNumber: str(s.record_number),
          documentDate: str(s.document_date_gedcom),
          transcription: str(s.transcription),
          url: str(s.url),
          citations: Number((db.prepare("SELECT COUNT(*) AS n FROM citations WHERE source_id = ? AND deleted_at IS NULL").get(id) as Row).n),
        },
        images: sourceImages(db, id).map((m) => ({ id: m.id, fileName: path.basename(m.path), mimeType: m.mimeType, view: m.view })),
        known: knownAct(db, id),
      };
    });

    app.post("/file", { bodyLimit: UPLOAD_LIMIT }, async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      try {
        const body = (request.body ?? {}) as Body;
        const data = body.importPath ? readImportFile(importDir, body.importPath).data : decodeUpload(body.data, MAX_SOURCE_IMAGE_BYTES);
        const type = documentType(data);
        if (!type) throw new Invalid("not_document");
        const known = store.realDb
          .prepare(
            `SELECT DISTINCT s.id, s.title FROM media m JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL
             WHERE m.sha256 = ? AND m.deleted_at IS NULL ORDER BY s.title`,
          )
          .all(createHash("sha256").update(data).digest("hex")) as { id: string; title: string }[];
        return { mimeType: type.mime, known };
      } catch (error) {
        return refuse(reply, error);
      }
    });

    app.post("/fetch", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      try {
        const { data, fileName } = await downloadImage((request.body as Body | undefined)?.url, MAX_SOURCE_IMAGE_BYTES, documentType);
        return { fileName, mimeType: documentType(data)!.mime, data: data.toString("base64") };
      } catch (error) {
        return refuse(reply, error);
      }
    });

    app.post("/suggest", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      const body = (request.body ?? {}) as Body;
      try {
        if (!ACT_TYPES.includes(body.type as ActType) || !Array.isArray(body.people) || body.people.length > 60) throw new Invalid();
        // On tape encore : une date pas finie ou incomprise ne compte simplement pas.
        const order = readPreferences(store).entry.dateOrder;
        const people = (body.people as Body[]).map(
          (p): Named => ({
            key: text(p.key, 40) ?? "",
            role: text(p.role, 40) ?? "",
            personId: text(p.personId, 100),
            surname: text(p.surname, 200),
            given: text(p.given, 200),
            sex: (["M", "F"].includes(p.sex as string) ? p.sex : "U") as Sex,
            age: text(p.age, 60),
            birthDate: parseDateInput(text(p.birthDate, 100) ?? "", order) || null,
          }),
        );
        return { suggestions: suggestPeople(store.realDb, body.type as ActType, parseDateInput(text(body.date, 100) ?? "", order) || null, people) };
      } catch (error) {
        return refuse(reply, error);
      }
    });

    app.post("/preview", { bodyLimit: 1024 * 1024 }, async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      try {
        const prefs = readPreferences(store);
        return previewAct(store.realDb, readEntry((request.body ?? {}) as Body, prefs), prefs);
      } catch (error) {
        return refuse(reply, error);
      }
    });

    app.post("/", { bodyLimit: UPLOAD_LIMIT }, async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      try {
        const prefs = readPreferences(store);
        const body = (request.body ?? {}) as Body;
        const entry = readEntry(body, prefs);
        // Le fichier d'abord : illisible, rien ne doit être enregistré.
        const hash = RepeatedEntries.hash(body);
        // Déjà enregistré (demande renvoyée) : un fichier d'import a pu quitter son dossier depuis.
        const done = repeated.find(store.realDb, request.user!.id, hash);
        if (done) return done;
        const upload = await readUpload(images, importDir, body, entry);
        // À partir d'ici, plus aucune attente : l'arbre ne peut pas changer entre l'essai et l'enregistrement.
        const already = repeated.find(store.realDb, request.user!.id, hash);
        if (already) return already;
        const preview = previewAct(store.realDb, entry, prefs);
        if (preview.fingerprint !== body.fingerprint) throw new Changed(preview);
        if (preview.undecided > 0) throw new Invalid("act_choices");
        const result = await edit(
          store,
          request,
          reply,
          (db) => {
            const { personId, sourceId } = applyAct(db, entry, prefs);
            storeImage(db, mediaDir, sourceId, upload, entry.mediaId);
            return { personId, sourceId, revisionId: currentRevisionId() };
          },
          { kind: "edit", summary: revisionSummary(entry) },
        );
        if (!result || typeof result !== "object" || !("sourceId" in result)) return result;
        const kept = upload?.importPath && !clearImportFile(store.realDb, importDir, upload.importPath);
        const answer = kept ? { ...result, importFileKept: true } : result;
        repeated.keep(store.realDb, request.user!.id, hash, answer);
        return answer;
      } catch (error) {
        return refuse(reply, error);
      }
    });
  };

interface Upload {
  data: Buffer;
  type: { mime: string; ext: string };
  name: string;
  pages: ReturnType<typeof preconvertedPages>;
  /** Fichier du dossier d'import : à en retirer une fois rangé. */
  importPath: string | null;
}
/** Le nouveau fichier envoyé avec la saisie, lu et converti ; null s'il n'y en a pas. */
export async function readUpload(images: ImageJobs, importDir: string, body: Body, entry: { newSource: Body | null; mediaId: string | null }): Promise<Upload | null> {
  const file = body.file && typeof body.file === "object" ? (body.file as Body) : null;
  if (!file) return null;
  // Un acte déjà dans l'arbre peut aussi recevoir l'image qui lui manquait.
  if (entry.mediaId) throw new Invalid();
  const importPath = text(file.importPath, 500);
  const { data, name } = importPath ? readImportFile(importDir, importPath) : { data: decodeUpload(file.data, MAX_SOURCE_IMAGE_BYTES), name: text(file.fileName, 300) ?? "" };
  const type = documentType(data);
  if (!type) throw new Invalid("not_document");
  return { data, type, name, pages: preconvertedPages(await convertFirst(images, data)), importPath };
}
/** Range l'image avec sa source : le nouveau fichier, ou une image de l'arbre reprise. */
export function storeImage(db: DatabaseSync, mediaDir: string, sourceId: string, upload: Upload | null, mediaId: string | null): void {
  if (!upload && !mediaId) return;
  // L'image prend son nom du titre de la source, donc des citations qui viennent d'être faites.
  refreshSourceTitles(db, [sourceId]);
  const view = str((db.prepare("SELECT view FROM sources WHERE id = ?").get(sourceId) as Row).view);
  if (upload) storeSourceImage(db, mediaDir, sourceId, upload.data, upload.type, upload.name, view, upload.pages);
  else reuseImage(db, mediaDir, sourceId, mediaId!, view);
}

/** Une page de registre porte souvent plusieurs actes : son image est copiée pour celui-ci. */
function reuseImage(db: DatabaseSync, mediaDir: string, sourceId: string, mediaId: string, view: string | null): void {
  const media = db.prepare("SELECT path, original_name, view FROM media WHERE id = ? AND deleted_at IS NULL").get(mediaId) as Row | undefined;
  if (!media) throw new Invalid("not_found");
  const file = insideFolder(mediaDir, String(media.path));
  if (!existsSync(file) || !statSync(file).isFile()) throw new Invalid("media_file_missing");
  const data = readFileSync(file);
  const type = documentType(data);
  if (!type) throw new Invalid("not_document");
  storeSourceImage(db, mediaDir, sourceId, data, type, String(media.original_name || path.basename(String(media.path))), view ?? str(media.view));
}
