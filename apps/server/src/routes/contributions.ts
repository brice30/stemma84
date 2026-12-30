/**
 * « Je sais quelque chose » : la famille écrit au propriétaire depuis un lien de
 * partage ou un compte lecteur.
 *
 *   POST   /api/contributions            {personId?, topic, message, sender, contact?} -> {ok}   (lecteur autorisé)
 *   GET    /api/contributions            les messages, en attente d'abord          (propriétaire)
 *   GET    /api/contributions/count      {pending}                                 (propriétaire)
 *   POST   /api/contributions/:id/accept {as: note | research | none, personId?, text?, isPrivate?}
 *   POST   /api/contributions/:id/refuse
 *   POST   /api/contributions/:id/reopen
 *   DELETE /api/contributions/:id        efface le message pour de bon (il porte un nom, un contact)
 *
 * C'est la seule écriture ouverte à un lecteur (auth/guard.ts), donc à qui a le lien :
 *   - fermée tant que le propriétaire ne l'a pas permise pour cet accès (users.can_contribute) ;
 *   - du texte seulement, court, jamais un fichier ; l'écran l'affiche tel quel, sans mise en forme ni lien ;
 *   - en nombre limité, par adresse, par accès, et au total en attente ;
 *   - une fiche ne se désigne que si ce lecteur la voit (store.db est sa copie de l'arbre) ;
 *   - rien n'entre dans l'arbre avant la décision du propriétaire ;
 *   - ni les lecteurs, ni les éditeurs, ni l'IA ne lisent ces messages, et ils ne partent pas sur le portable.
 */
import { randomUUID } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { audit } from "../auth/audit.ts";
import { clientIp, requireRole } from "../auth/guard.ts";
import type { Store } from "../db/store.ts";
import { exists, insertRow } from "../tree/write.ts";
import { edit, Invalid, text, type Body } from "./edit.ts";

const TOPICS: readonly unknown[] = ["add", "correct", "document"];
export const LIMITS = { perAddressHour: 20, perAccessDay: 50, pending: 300 };
const HOUR = 3600_000;
const BODY_BYTES = 32 * 1024;

type Row = Record<string, string | null>;
type WithId = { Params: { id: string } };

/** Nom d'une fiche visible dans cette base, ou null si elle n'y est pas. */
function nameOf(db: DatabaseSync, id: string): string | null {
  const row = db
    .prepare(
      `SELECT trim(coalesce(n.surname, '') || ' ' || coalesce(n.given, '')) AS name FROM persons p
       LEFT JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE p.id = ? AND p.deleted_at IS NULL`,
    )
    .get(id) as Row | undefined;
  return row ? (row.name ?? "") : null;
}

/** Ce qui a été tiré de ce message et existe encore dans l'arbre. */
function keptAs(db: DatabaseSync, message: Row): "note" | "research" | null {
  if (!message.created_id) return null;
  if (exists(db, "notes", message.created_id)) return "note";
  return exists(db, "research_tasks", message.created_id) ? "research" : null;
}

/** Sans caractères de contrôle ni de sens d'écriture, qui peuvent déguiser un texte. */
const plain = (value: unknown, max: number): string | null => {
  if (typeof value === "string" && value.length > max) throw new Invalid("message_too_long");
  return text(typeof value === "string" ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "") : value, max);
};
const line = (value: unknown, max: number) => plain(typeof value === "string" ? value.replace(/\s+/g, " ") : value, max);

export const contributionRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    /** Envois récents par adresse ; en mémoire, car aucune adresse n'est gardée avec un message. */
    const recent = new Map<string, number[]>();
    const tooMany = (ip: string, userId: string, now: number): boolean => {
      for (const [key, times] of recent) {
        const kept = times.filter((x) => x > now - HOUR);
        if (kept.length) recent.set(key, kept);
        else recent.delete(key);
      }
      if ((recent.get(ip)?.length ?? 0) >= LIMITS.perAddressHour) return true;
      const count = (sql: string, ...values: string[]) => Number(store.realDb.prepare(`SELECT COUNT(*) AS n FROM contributions WHERE ${sql}`).get(...values)!.n);
      return count("user_id = ? AND created_at > ?", userId, new Date(now - 24 * HOUR).toISOString()) >= LIMITS.perAccessDay || count("status = 'pending'") >= LIMITS.pending;
    };

    app.post("/", { bodyLimit: BODY_BYTES }, async (request, reply) => {
      const user = request.user!;
      if (!user.contributes) return reply.code(403).send({ error: "forbidden" });
      const body = (request.body ?? {}) as Body;
      if (typeof body !== "object" || Array.isArray(body)) return reply.code(400).send({ error: "invalid" });
      try {
        const message = plain(body.message, 4000);
        const sender = line(body.sender, 100);
        const contact = line(body.contact, 200);
        const personId = text(body.personId, 100);
        if (!TOPICS.includes(body.topic)) throw new Invalid();
        if (!message) throw new Invalid("message_required");
        if (!sender) throw new Invalid("sender_required");
        // store.db est ici la copie de ce lecteur : une personne masquée répond comme une personne inconnue.
        const label = personId ? nameOf(store.db, personId) : null;
        if (personId && label === null) throw new Invalid("not_found");
        const now = Date.now();
        const ip = clientIp(request);
        if (tooMany(ip, user.id, now)) return reply.code(429).send({ error: "too_many_messages" });
        recent.set(ip, [...(recent.get(ip) ?? []), now]);
        const id = randomUUID();
        store.realDb
          .prepare("INSERT INTO contributions (id, user_id, via, person_id, person_label, topic, message, sender, contact, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(id, user.id, user.displayName, personId, label, String(body.topic), message, sender, contact, new Date(now).toISOString());
        audit(store.realDb, { action: "contribution_received", userId: user.id, username: user.username, ip, detail: { id } });
        return { ok: true };
      } catch (error) {
        if (error instanceof Invalid) return reply.code(error.code === "not_found" ? 404 : 422).send({ error: error.code });
        throw error;
      }
    });

    app.get("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const rows = store.realDb.prepare("SELECT * FROM contributions ORDER BY status = 'pending' DESC, created_at DESC").all() as Row[];
      return rows.map((r) => {
        const name = r.person_id ? nameOf(store.realDb, r.person_id) : null;
        return {
          id: r.id,
          via: r.via,
          topic: r.topic,
          message: r.message,
          sender: r.sender,
          contact: r.contact,
          status: r.status,
          result: r.result,
          /** La note ou la recherche qui en vient et existe encore : un message remis à lire n'en crée pas une seconde. */
          kept: keptAs(store.realDb, r),
          createdAt: r.created_at,
          decidedAt: r.decided_at,
          /** La fiche telle qu'elle est aujourd'hui ; null si elle n'existe plus. */
          person: name === null ? null : { id: r.person_id, name },
          personLabel: r.person_label,
        };
      });
    });

    app.get("/count", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      return { pending: Number(store.realDb.prepare("SELECT COUNT(*) AS n FROM contributions WHERE status = 'pending'").get()!.n) };
    });

    const decide = (db: DatabaseSync, id: string, status: string, result: string | null) =>
      db.prepare("UPDATE contributions SET status = ?, result = ?, decided_at = ? WHERE id = ?").run(status, result, status === "pending" ? null : new Date().toISOString(), id).changes > 0;

    app.post<WithId>("/:id/accept", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      return edit(store, request, reply, (db, body) => {
        const row = db.prepare("SELECT * FROM contributions WHERE id = ?").get(request.params.id) as Row | undefined;
        if (!row) return false;
        if (row.status !== "pending") throw new Invalid("message_decided");
        const as = body.as;
        if (as !== "note" && as !== "research" && as !== "none") throw new Invalid();
        let created: string | null = null;
        if (as !== "none") {
          if (keptAs(db, row)) throw new Invalid("message_kept");
          const personId = text(body.personId, 100) ?? row.person_id;
          if (!personId || !exists(db, "persons", personId)) throw new Invalid("person_required");
          const said = text(body.text, 20000);
          if (!said) throw new Invalid("message_required");
          created =
            as === "note"
              ? insertRow(db, "notes", { kind: "general", person_id: personId, title: text(body.title, 200), text: said, is_private: body.isPrivate === false ? 0 : 1 })
              : insertRow(db, "research_tasks", { person_id: personId, origin: text(body.title, 500), notes: said, is_private: 1 });
        }
        decide(db, row.id!, "accepted", as);
        if (created) db.prepare("UPDATE contributions SET created_id = ? WHERE id = ?").run(created, row.id!);
        return { ok: true, createdId: created };
      });
    });

    for (const [action, status] of [["refuse", "refused"], ["reopen", "pending"]] as const) {
      app.post<WithId>(`/:id/${action}`, async (request, reply) => {
        if (!requireRole(request, reply, "owner")) return;
        return decide(store.realDb, request.params.id, status, null) ? { ok: true } : reply.code(404).send({ error: "not_found" });
      });
    }

    app.delete<WithId>("/:id", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const gone = store.realDb.prepare("DELETE FROM contributions WHERE id = ?").run(request.params.id).changes > 0;
      return gone ? { ok: true } : reply.code(404).send({ error: "not_found" });
    });
  };
