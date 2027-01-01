/**
 * Protection of the API, applied to every /api request before its route:
 *
 * 1. Only a few routes are open without signing in (health check, sign-in,
 *    creation of the first account).
 * 2. A request is identified by its session cookie, or by a personal access
 *    token ("Authorization: Bearer ...") for the MCP server and scripts.
 * 3. Requests that change something must be JSON, and with a cookie they must
 *    carry the session's CSRF token: a malicious site cannot make the browser
 *    send them on the user's behalf.
 * 4. An owner who must enable two-factor authentication, or a user who must
 *    change their password, can only reach the /api/auth routes until done.
 * 5. Un lecteur (compte « lecteur » ou lien de partage) est servi depuis une
 *    copie de la base sans les personnes vivantes ni les données privées
 *    (privacy/reader-view.ts), sauf ce que le propriétaire a choisi de lui
 *    montrer, et sauf pour /api/auth (son propre compte).
 *    Il ne peut rien modifier. Il peut seulement écrire au propriétaire, si celui-ci
 *    l'a permis pour cet accès (routes/contributions.ts).
 * 6. Un compte limité à une branche (privacy/branch.ts) lit une copie réduite à
 *    cette branche, éditeur compris ; il n'enregistre que par les adresses de
 *    privacy/branch-edit.ts, et routes/edit.ts vérifie chaque changement.
 *
 * L'adresse contrôlée est celle que le routeur a comprise : une adresse écrite
 * autrement (« /%61pi/persons ») est refusée, sinon elle passerait à côté.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { ownerNeeds2fa, type ServerConfig } from "../config.ts";
import { requestDatabase, type Store } from "../db/store.ts";
import { branchMayUse } from "../privacy/branch-edit.ts";
import { SHOWS_ALL, readerDatabase } from "../privacy/reader-view.ts";
import { sameSecret } from "../security/crypto.ts";
import { mcpChallenge } from "../routes/oauth.ts";
import { SYNC_KEY_PREFIX, findSyncDevice, type SyncDevice } from "../sync/common.ts";
import {
  countUsers,
  findApiToken,
  findOwner,
  findSession,
  findUserById,
  publicUser,
  touchSession,
  type Role,
  type Session,
  type User,
} from "./accounts.ts";

/** Seules routes qui reçoivent un fichier brut plutôt que du JSON (le jeton CSRF reste exigé). */
const RAW_UPLOADS = new Set(["POST /api/backups/upload", "POST /api/gedcom/upload"]);
const isOctetStream = (request: FastifyRequest) =>
  (request.headers["content-type"] ?? "")
    .split(";")[0]!
    .trim()
    .toLowerCase() === "application/octet-stream";

/** Les seules requêtes non-lecture permises à un jeton, selon sa portée. */
const TOKEN_WRITES: Record<"read" | "propose", Set<string>> = {
  read: new Set(["POST /api/mcp"]),
  propose: new Set(["POST /api/mcp", "POST /api/proposals", "POST /api/media/import/upload",
    // Son propre journal, hors de l'arbre (routes/ai-searches.ts).
    "POST /api/ai-searches",
    // Le statut des corrections, annulable (routes/research.ts).
    "POST /api/corrections/close", "POST /api/corrections/reopen"]),
};

/**
 * Ce qu'un jeton d'accès (IA) peut atteindre : le contenu de l'arbre, comme les outils du serveur MCP.
 * Le reste lui est fermé d'office : comptes, sauvegardes, export complet, historique, portables, réglages…
 */
const TOKEN_ALLOWED = [
  "mcp", "persons", "families", "events", "participants", "sources", "citations", "repositories", "notes", "places", "dictionaries",
  "media", "census", "conclusions", "entourage", "related", "tree", "timeline", "story", "dashboard", "checks",
  "research", "corrections", "search-log", "ai-searches", "proposals",
];
const tokenMayReach = (path: string) => TOKEN_ALLOWED.includes(path.split("/")[2] ?? "");

declare module "fastify" {
  interface FastifyRequest {
    /** Signed-in user, set by the guard. */
    user?: User;
    /** Cookie session, when signed in through the web app. */
    session?: Session;
    /** Scope of the access token, when signed in with one. */
    tokenScope?: "read" | "propose";
    /** Identifiant du jeton d'accès utilisé. */
    tokenId?: string;
    /** Copie expurgée de la base, pour un lecteur. */
    readerDb?: DatabaseSync;
    /** Portable relié par sa clé de synchronisation (sync/hub.ts). */
    syncDevice?: SyncDevice;
  }
}

/** Routes reachable without being signed in. */
const PUBLIC_ROUTES = new Set([
  "GET /api/health",
  "GET /api/auth/status",
  "POST /api/auth/setup",
  "POST /api/auth/login",
  "POST /api/auth/reset",
  // Refusée sans le secret de l'application Windows (routes/auth.ts).
  "POST /api/auth/open",
  "POST /api/auth/link",
]);

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Ce qu'une clé de synchronisation permet (voir sync/hub.ts). */
const SYNC_PATHS = [
  /^GET \/api\/sync\/(snapshot|changes)$/,
  /^POST \/api\/sync\/push$/,
  /^POST \/api\/sync\/media\/[^/]+$/,
  /^GET \/api\/media\/[^/]+\/file$/,
  /^GET \/api\/auth\/status$/,
];

/** Ce que l'application Windows demande d'elle-même à son serveur : lire l'état, synchroniser, recopier. */
const DESKTOP_PATHS = new Set(["GET /api/desktop/sync", "POST /api/desktop/sync/run", "POST /api/desktop/sync/recopy"]);
/** Premier lancement relié à un serveur : on s'y connecte avant qu'un compte existe sur ce PC (sync/client.ts). */
const DESKTOP_SIGN_IN = "POST /api/desktop/sync/sign-in";

/** Reads one cookie from the Cookie header. */
export function readCookie(
  request: FastifyRequest,
  name: string,
): string | null {
  const header = request.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

/** Whether the user must do something in /api/auth before using the rest. */
export function pendingObligation(
  user: User,
  config: ServerConfig,
): "change_password" | "enable_two_factor" | null {
  if (user.mustChangePassword) return "change_password";
  if (ownerNeeds2fa(config) && user.role === "owner" && !user.totpEnabled)
    return "enable_two_factor";
  return null;
}

/** Identifies the request (cookie or token). Does not refuse anything. */
export function identify(
  request: FastifyRequest,
  store: Store,
  config: ServerConfig,
): void {
  const db = store.realDb;
  const bearer = /^Bearer\s+(.+)$/i.exec(
    request.headers.authorization ?? "",
  )?.[1];
  if (bearer?.startsWith(SYNC_KEY_PREFIX)) {
    const device = findSyncDevice(db, bearer);
    const user = device ? findUserById(db, device.userId) : null;
    if (device && user) {
      request.user = publicUser(user);
      request.syncDevice = device;
    }
    return;
  }
  if (bearer) {
    const token = findApiToken(db, bearer);
    const user = token ? findUserById(db, token.userId) : null;
    // Autorisation retirée par le propriétaire : l'accès de l'IA cesse aussitôt.
    if (token && user?.ai) {
      request.user = publicUser(user);
      request.tokenScope = token.scope;
      request.tokenId = token.id;
    }
    return;
  }
  const cookie = readCookie(request, config.sessionCookie);
  if (!cookie) return;
  const session = findSession(db, cookie);
  const user = session ? findUserById(db, session.userId) : null;
  if (session && user) {
    touchSession(db, session, config.sessionDays);
    request.session = session;
    request.user = publicUser(user);
  }
}

/** L'adresse demandée est-elle écrite comme la route qui va répondre ? (seuls les paramètres peuvent être encodés) */
function writtenAsRouted(path: string, template: string): boolean {
  const sent = path.split("/");
  return template.split("/").every((part, i) => part.startsWith(":") || part === "*" || part === (sent[i] ?? ""));
}

export function registerGuard(
  app: FastifyInstance,
  store: Store,
  config: ServerConfig,
): void {
  app.addHook("onRequest", async (request, reply) => {
    const path = request.url.split("?")[0]!;
    const template = request.routeOptions.url ?? "";
    if (template.startsWith("/api") && !writtenAsRouted(path, template)) return reply.code(400).send({ error: "bad_address" });
    if (!path.startsWith("/api/")) return;
    identify(request, store, config);

    const unsafe = !SAFE_METHODS.has(request.method);
    if (
      unsafe &&
      hasBody(request) &&
      !isJson(request) &&
      !(RAW_UPLOADS.has(`${request.method} ${path}`) && isOctetStream(request))
    ) {
      return reply.code(415).send({ error: "json_required" });
    }
    const route = `${request.method} ${path}`;
    if (PUBLIC_ROUTES.has(route)) return;
    if (config.desktop && route === DESKTOP_SIGN_IN && countUsers(store.realDb) === 0) return;
    // L'application Windows agit au nom du propriétaire du PC, avec le secret qu'elle vient de donner à ce serveur.
    const desktopSecret = request.headers["x-stemma-desktop"];
    if (!request.user && config.desktopToken && typeof desktopSecret === "string" && DESKTOP_PATHS.has(route) && sameSecret(desktopSecret, config.desktopToken)) {
      const owner = findOwner(store.realDb);
      if (owner) request.user = publicUser(owner);
    }

    if (!request.user) {
      // Le serveur MCP dit au connecteur comment obtenir un accès (OAuth, routes/oauth.ts).
      if (path === "/api/mcp")
        reply.header("WWW-Authenticate", mcpChallenge(request, config));
      return reply.code(401).send({ error: "not_signed_in" });
    }

    if (request.session && unsafe) {
      const sent = request.headers["x-csrf-token"];
      if (
        typeof sent !== "string" ||
        !sameSecret(sent, request.session.csrfToken)
      ) {
        return reply.code(403).send({ error: "csrf" });
      }
    }
    // Une clé de synchronisation ne sert qu'à l'échange avec le portable et à la lecture des images.
    if (request.syncDevice && !SYNC_PATHS.some((allowed) => allowed.test(`${request.method} ${path}`))) {
      return reply.code(403).send({ error: "sync_key_only" });
    }
    // Un jeton ne modifie rien : il parle au serveur MCP, et une portée « propose »
    // peut en plus enregistrer des propositions, que l'utilisateur valide ensuite,
    // tenir son journal de recherches et clore des corrections (TOKEN_WRITES).
    if (
      request.tokenScope &&
      unsafe &&
      !TOKEN_WRITES[request.tokenScope].has(`${request.method} ${path}`)
    ) {
      return reply.code(403).send({ error: "read_only_token" });
    }
    // Un jeton (IA) ne sert qu'à l'arbre : ni comptes, ni sauvegardes, ni export, ni historique, ni sécurité.
    if (
      request.tokenScope &&
      !tokenMayReach(path) &&
      path !== "/api/auth/status"
    ) {
      return reply.code(403).send({ error: "token_not_allowed" });
    }
    const obligation = pendingObligation(request.user, config);
    if (obligation && !path.startsWith("/api/auth/")) {
      return reply.code(403).send({ error: obligation });
    }
    if (path.startsWith("/api/auth/")) return;
    const { role, shows, branch } = request.user;
    const writesToOwner = request.user.contributes && `${request.method} ${template.replace(/\/$/, "")}` === "POST /api/contributions";
    if (role === "reader" && unsafe && !writesToOwner) return reply.code(403).send({ error: "forbidden" });
    if (branch && template && !writesToOwner && !branchMayUse(request.method, template)) return reply.code(403).send({ error: "branch_forbidden" });
    // Une modification passe sur la vraie base : edit() vérifie qu'elle reste dans la branche.
    if (role === "reader" || (branch && !unsafe)) request.readerDb = readerDatabase(store.realDb, role === "reader" ? shows : SHOWS_ALL, branch);
  });
  // Le reste de la requête (route comprise) voit la copie : `done` est appelé
  // à l'intérieur du contexte, qui suit alors toute la suite de la requête.
  app.addHook("onRequest", (request, _reply, done) => {
    if (request.readerDb) requestDatabase.run(request.readerDb, done);
    else done();
  });
}

function hasBody(request: FastifyRequest): boolean {
  const length = request.headers["content-length"];
  return (
    (length !== undefined && length !== "0") ||
    request.headers["transfer-encoding"] !== undefined
  );
}

function isJson(request: FastifyRequest): boolean {
  return (request.headers["content-type"] ?? "")
    .toLowerCase()
    .startsWith("application/json");
}

/** Refuses the request unless the user has one of the roles. Use at the top of a route. */
export function requireRole(
  request: FastifyRequest,
  reply: FastifyReply,
  ...roles: Role[]
): boolean {
  if (request.user && roles.includes(request.user.role)) return true;
  void reply.code(403).send({ error: "forbidden" });
  return false;
}

/** Refuse la demande si le compte ne peut pas brancher d'IA (propriétaire, éditeur autorisé). */
export function requireAi(request: FastifyRequest, reply: FastifyReply): boolean {
  if (request.user?.ai) return true;
  void reply.code(403).send({ error: "forbidden" });
  return false;
}

/** L'arbre tel que ce compte le voit, pour une demande qui n'est pas une lecture. */
export function treeSeenBy(request: FastifyRequest, store: Store): DatabaseSync {
  const branch = request.user?.branch;
  return branch ? readerDatabase(store.db, SHOWS_ALL, branch) : store.db;
}

/** Address of the visitor: the real one behind a trusted proxy, otherwise the connection's. */
export function clientIp(request: FastifyRequest): string {
  return request.ip;
}
