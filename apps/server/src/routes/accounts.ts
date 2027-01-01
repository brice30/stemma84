/**
 * Comptes et liens de partage, gérés par le propriétaire (Réglages → Comptes) :
 *
 *   GET    /api/accounts                   comptes et liens, avec leur dernière visite
 *   GET    /api/accounts/living            { count } personnes tenues pour vivantes (privacy/living.ts)
 *   POST   /api/accounts                   { username, displayName, role, shows?, branch?, ai?, contributes? } -> { id, password }
 *   PATCH  /api/accounts/:id               { role?, displayName?, disabled?, shows?, branch?, ai?, contributes? }
 *   POST   /api/accounts/:id/password      nouveau mot de passe provisoire -> { password }
 *   DELETE /api/accounts/:id
 *   POST   /api/accounts/links             { label, days?, shows?, branch?, contributes? } -> { id, token }
 *
 * Un compte créé reçoit un mot de passe provisoire, montré une seule fois au
 * propriétaire, que la personne change à sa première connexion. Un lien de
 * partage est un accès en lecture seule sans mot de passe, comme un lecteur :
 * son jeton n'est montré qu'à la création. Désactiver ou supprimer un compte ou
 * un lien coupe aussitôt ses sessions.
 *
 * `branch` limite l'accès à une branche de l'arbre : { personId, kind }, ou null pour
 * tout l'arbre (privacy/branch.ts). `ai` permet à un éditeur de brancher son IA,
 * qui a les mêmes limites que lui.
 *
 * `contributes` permet à un lecteur ou à un lien d'écrire au propriétaire (routes/contributions.ts) ; non par défaut.
 *
 * Rôles : « editor » (modifie l'arbre, voit tout) et « reader » (lecture seule,
 * sans les personnes vivantes ni les données privées, sauf ce que `shows` lui
 * montre : { living, privatePeople, privateActs }). Il n'y a qu'un
 * propriétaire, qui ne peut ni se retirer ni se désactiver.
 */
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { Store } from "../db/store.ts";
import { audit } from "../auth/audit.ts";
import {
  createShareLink,
  createUser,
  cutOtherAccess,
  deleteAccount,
  listAccounts,
  setPassword,
  temporaryPassword,
  updateAccount,
  usernameProblem,
  type Role,
} from "../auth/accounts.ts";
import { requireRole } from "../auth/guard.ts";
import { BRANCH_KINDS, type Branch, type BranchKind } from "../privacy/branch.ts";
import { exists } from "../tree/write.ts";
import { livingPersonIds, privacyRules } from "../privacy/living.ts";
import { SHOWS_NOTHING_MORE, type ReaderShows } from "../privacy/reader-view.ts";

const ASSIGNABLE: Role[] = ["editor", "reader"];
/** Durée de validité maximale d'un lien, en jours (sans durée : valable jusqu'à ce qu'on le retire). */
const MAX_LINK_DAYS = 3650;

type Body = Record<string, unknown>;
const bodyOf = (request: FastifyRequest) => (request.body ?? {}) as Body;
const textOf = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const optional = (v: unknown) => v === undefined || typeof v === "boolean";

/** Lit `shows` (partiel accepté, complété par `current`) ; null si une valeur n'est pas oui ou non. */
function readShows(value: unknown, current: ReaderShows): ReaderShows | null {
  if (value === undefined) return current;
  if (typeof value !== "object" || value === null) return null;
  const shows = { ...current };
  for (const key of Object.keys(SHOWS_NOTHING_MORE) as (keyof ReaderShows)[]) {
    const wanted = (value as Body)[key];
    if (wanted === undefined) continue;
    if (typeof wanted !== "boolean") return null;
    shows[key] = wanted;
  }
  return shows;
}

export const accountRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;
    const target = (id: string) => listAccounts(db()).find((a) => a.id === id);
    /** Lit `branch` : undefined si absent, null pour tout l'arbre ; « bad » si elle ne désigne personne. */
    const readBranch = (value: unknown): Branch | null | undefined | "bad" => {
      if (value === undefined || value === null) return value;
      const { personId, kind } = value as Body;
      if (typeof personId !== "string" || !BRANCH_KINDS.includes(kind as BranchKind) || !exists(db(), "persons", personId)) return "bad";
      return { personId, kind: kind as BranchKind };
    };
    const log = (request: FastifyRequest, action: string, detail: Record<string, unknown>) =>
      audit(db(), { action, userId: request.user!.id, username: request.user!.username, ip: request.ip, detail });

    app.get("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      return listAccounts(db());
    });

    app.get("/living", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      return { count: livingPersonIds(db()).size };
    });

    app.post("/", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const body = bodyOf(request);
      const username = textOf(body.username, 40);
      const displayName = textOf(body.displayName, 100) || username;
      const role = body.role as Role;
      const problem = usernameProblem(username) ?? (ASSIGNABLE.includes(role) ? null : "invalid_role");
      if (problem) return reply.code(400).send({ error: problem });
      const shows = readShows(body.shows, privacyRules(db()).shows);
      const branch = readBranch(body.branch);
      if (!shows || branch === "bad" || (body.ai !== undefined && typeof body.ai !== "boolean") || !optional(body.contributes)) return reply.code(400).send({ error: "invalid" });
      const ai = body.ai === true;
      const contributes = body.contributes === true;
      if (listAccounts(db()).some((a) => a.username.toLowerCase() === username.toLowerCase())) {
        return reply.code(409).send({ error: "username_taken" });
      }
      const password = temporaryPassword();
      const user = await createUser(db(), { username, displayName, password, role });
      await setPassword(db(), user.id, password, true);
      updateAccount(db(), user.id, { shows, branch, ai, contributes });
      log(request, "account_created", { id: user.id, username, role, shows, branch: branch ?? null, ai, contributes });
      return { id: user.id, password };
    });

    app.post("/links", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const body = bodyOf(request);
      const label = textOf(body.label, 100);
      if (!label) return reply.code(400).send({ error: "label_required" });
      const days = body.days === undefined || body.days === null ? null : Number(body.days);
      if (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_LINK_DAYS)) return reply.code(400).send({ error: "invalid" });
      const expiresAt = days === null ? null : new Date(Date.now() + days * 24 * 3600_000).toISOString();
      const shows = readShows(body.shows, privacyRules(db()).shows);
      const branch = readBranch(body.branch);
      if (!shows || branch === "bad" || !optional(body.contributes)) return reply.code(400).send({ error: "invalid" });
      const link = await createShareLink(db(), { label, expiresAt });
      const contributes = body.contributes === true;
      updateAccount(db(), link.id, { shows, branch, contributes });
      log(request, "link_created", { id: link.id, label, expiresAt, shows, branch: branch ?? null, contributes });
      return link;
    });

    app.patch<{ Params: { id: string } }>("/:id", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const account = target(request.params.id);
      if (!account) return reply.code(404).send({ error: "not_found" });
      if (account.role === "owner") return reply.code(400).send({ error: "owner_locked" });
      const body = bodyOf(request);
      const changes: { role?: Role; displayName?: string; disabled?: boolean; shows?: ReaderShows; branch?: Branch | null; ai?: boolean; contributes?: boolean } = {};
      if (body.role !== undefined) {
        if (!ASSIGNABLE.includes(body.role as Role) || account.kind === "link") return reply.code(400).send({ error: "invalid_role" });
        changes.role = body.role as Role;
      }
      if (body.displayName !== undefined) {
        const name = textOf(body.displayName, 100);
        if (!name) return reply.code(400).send({ error: "invalid" });
        changes.displayName = name;
      }
      if (body.disabled !== undefined) {
        if (typeof body.disabled !== "boolean") return reply.code(400).send({ error: "invalid" });
        changes.disabled = body.disabled;
      }
      if (body.shows !== undefined) {
        const shows = readShows(body.shows, account.shows);
        if (!shows) return reply.code(400).send({ error: "invalid" });
        changes.shows = shows;
      }
      if (body.branch !== undefined) {
        const branch = readBranch(body.branch);
        if (branch === "bad") return reply.code(400).send({ error: "invalid" });
        changes.branch = branch;
      }
      if (body.ai !== undefined) {
        if (typeof body.ai !== "boolean" || account.kind === "link") return reply.code(400).send({ error: "invalid" });
        changes.ai = body.ai;
      }
      if (body.contributes !== undefined) {
        if (typeof body.contributes !== "boolean") return reply.code(400).send({ error: "invalid" });
        changes.contributes = body.contributes;
      }
      updateAccount(db(), account.id, changes);
      log(request, "account_changed", { id: account.id, username: account.username, ...changes });
      return { ok: true };
    });

    app.post<{ Params: { id: string } }>("/:id/password", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const account = target(request.params.id);
      if (!account) return reply.code(404).send({ error: "not_found" });
      if (account.role === "owner" || account.kind === "link") return reply.code(400).send({ error: "owner_locked" });
      const password = temporaryPassword();
      await setPassword(db(), account.id, password, true);
      db().prepare("DELETE FROM sessions WHERE user_id = ?").run(account.id);
      // Son IA aussi : sinon celui qui s'était introduit garderait un accès.
      cutOtherAccess(db(), account.id);
      log(request, "password_reset", { id: account.id, username: account.username });
      return { password };
    });

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const account = target(request.params.id);
      if (!account) return reply.code(404).send({ error: "not_found" });
      if (account.role === "owner") return reply.code(400).send({ error: "owner_locked" });
      deleteAccount(db(), account.id);
      log(request, "account_deleted", { id: account.id, username: account.username, kind: account.kind });
      return { ok: true };
    });
  };
