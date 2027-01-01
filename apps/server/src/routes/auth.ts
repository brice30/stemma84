/**
 * Sign-in routes, under /api/auth.
 *
 *   GET  /status           who is signed in, and whether the first account must be created
 *   POST /setup            creates the owner account (only while there is no account)
 *   POST /login            signs in (password, then the 6-digit code if 2FA is on)
 *   POST /open             application Windows qui travaille seule : ouvre l'arbre sans mot de passe
 *   POST /link             ouvre une session de lecture avec le jeton d'un lien de partage
 *   POST /logout
 *   POST /password         changes one's password (signs out the other devices)
 *   POST /reset-key        crée la clé de secours (mot de passe demandé), montrée une fois
 *   POST /reset            mot de passe oublié : en choisit un nouveau avec la clé de secours
 *   GET  /sessions         devices signed in to one's account
 *   DELETE /sessions/:id   signs one of them out
 *   POST /two-factor/start    creates a secret to type or scan in the authenticator app
 *   POST /two-factor/enable   confirms with a code, returns the recovery codes
 *   POST /two-factor/disable  needs the password and a code
 *   GET  /activity         activity log (owner)
 *
 * Error answers carry a stable code ("invalid_credentials"...) that the web
 * app translates; they never say whether a sign-in name exists.
 */
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { ownerNeeds2fa, type ServerConfig } from "../config.ts";
import type { Store } from "../db/store.ts";
import { audit } from "../auth/audit.ts";
import { SERVER_VERSION } from "./health.ts";
import {
  clearFailures,
  countUsers,
  createResetKey,
  createSession,
  createUser,
  cutOtherAccess,
  deleteAllSessions,
  deleteSession,
  disableTotp,
  enableTotp,
  findOwner,
  findUserById,
  findUserByName,
  findShareLink,
  isResetKey,
  listSessions,
  attemptKeys,
  lockedFor,
  loginWait,
  publicUser,
  NO_PASSWORD,
  recordFailure,
  recordTotpStep,
  removePassword,
  resetWithKey,
  setPassword,
  setPendingTotpSecret,
  useRecoveryCode,
  usernameProblem,
  type Session,
  type UserRow,
} from "../auth/accounts.ts";
import { pendingObligation, requireRole } from "../auth/guard.ts";
import { getMeta } from "../sync/common.ts";
import { forgetSetupCode, needsSetupCode, setupCodeMatches } from "../auth/setup-code.ts";
import { passwordProblem, sameSecret, spendPasswordTime, verifyPassword } from "../security/crypto.ts";
import { checkTotp, newTotpSecret, otpauthUrl } from "../security/totp.ts";

/** Reads a string field of the JSON body, or "" when missing. */
function field(request: FastifyRequest, name: string): string {
  const body = request.body as Record<string, unknown> | undefined;
  const value = body?.[name];
  return typeof value === "string" ? value : "";
}

export function setSessionCookie(request: FastifyRequest, reply: FastifyReply, name: string, token: string, maxAgeSeconds: number | null) {
  const parts = [`${name}=${token}`, "Path=/", "HttpOnly", "SameSite=Strict"];
  // Secure cookies are only sent over HTTPS; on a plain-HTTP local network
  // the browser would drop them, so the flag follows the actual protocol.
  if (request.protocol === "https") parts.push("Secure");
  if (maxAgeSeconds !== null) parts.push(`Max-Age=${maxAgeSeconds}`);
  void reply.header("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(reply: FastifyReply, name: string) {
  void reply.header("Set-Cookie", `${name}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
}

function describeSession(s: Session, current?: Session) {
  return {
    id: s.id,
    createdAt: s.createdAt,
    lastSeenAt: s.lastSeenAt,
    expiresAt: s.expiresAt,
    userAgent: s.userAgent,
    ip: s.ip,
    current: s.id === current?.id,
  };
}

/** « Couper aussi les accès de l'IA et les portables reliés », coché avec le nouveau mot de passe. */
export const wantsCut = (body: unknown): boolean => (body as { cutAccess?: unknown } | undefined)?.cutAccess === true;

export const authRoutes =
  (store: Store, config: ServerConfig): FastifyPluginAsync =>
  async (app) => {
    /** Opens a session for a user who has proven who they are. */
    const signIn = (request: FastifyRequest, reply: FastifyReply, user: UserRow, remember: boolean) => {
      const { token, session } = createSession(store.db, user.id, {
        remember,
        sessionDays: config.sessionDays,
        userAgent: request.headers["user-agent"],
        ip: request.ip,
      });
      setSessionCookie(request, reply, config.sessionCookie, token, remember ? config.sessionDays * 24 * 3600 : null);
      audit(store.db, { action: "login", userId: user.id, username: user.username, ip: request.ip, detail: { remember } });
      const u = publicUser(user);
      return { user: u, csrfToken: session.csrfToken, obligation: pendingObligation(u, config) };
    };

    /** Copie d'un serveur (application Windows) : le mot de passe est celui du serveur, il ne se change pas ici. */
    const onServer = config.desktop && config.desktopMode === "server";

    /**
     * L'application Windows ouvre-t-elle cet arbre sans mot de passe ? Oui quand elle travaille
     * seule : les fichiers sont sur ce PC, non chiffrés, et c'est la session Windows qui les protège.
     * Relié à un serveur, la copie s'ouvre avec le compte du serveur ; tant que l'arbre n'est
     * pas encore relié, il n'y a pas d'autre mot de passe à demander.
     */
    const opensAlone = (): boolean => {
      if (!config.desktop || !config.desktopToken) return false;
      if (config.desktopMode === "alone") return true;
      const owner = findOwner(store.db);
      return owner !== null && (owner.passwordHash === NO_PASSWORD || !getMeta(store.db, "remote_url"));
    };

    app.post("/open", async (request, reply) => {
      const secret = request.headers["x-stemma-desktop"];
      if (!opensAlone() || typeof secret !== "string" || !sameSecret(secret, config.desktopToken!)) return reply.code(401).send({ error: "not_signed_in" });
      let owner = findOwner(store.db);
      if (!owner) {
        if (countUsers(store.db) > 0) return reply.code(409).send({ error: "already_set_up" });
        owner = await createUser(store.db, { username: "proprietaire", displayName: field(request, "displayName").trim() || "Propriétaire", password: null, role: "owner" });
        audit(store.db, { action: "account_created", userId: owner.id, username: owner.username, ip: request.ip, detail: { role: "owner" } });
      } else if (config.desktopMode === "alone" && owner.passwordHash !== NO_PASSWORD && !getMeta(store.db, "remote_url")) {
        // Mot de passe d'une version précédente : il ne sert plus, et bloquerait une archive restaurée ailleurs s'il est oublié.
        removePassword(store.db, owner.id);
        owner = findUserById(store.db, owner.id)!;
      }
      return signIn(request, reply, owner, false);
    });

    app.get("/status", async (request) => {
      const user = request.user ?? null;
      const setupRequired = countUsers(store.db) === 0;
      return {
        setupRequired,
        ...(setupRequired && needsSetupCode(config) ? { setupCodeRequired: true } : {}),
        // Visible avant la connexion : on sait quelle version tourne sans se connecter.
        version: SERVER_VERSION,
        // Base vide mais des sauvegardes existent : le dossier de données n'est sans
        // doute pas branché (conteneur recréé). L'écran de création le signale.
        // Application Windows : seule (« alone ») ou reliée à un serveur (« server »).
        ...(config.desktop ? { desktop: config.desktopMode, opensAlone: opensAlone() } : {}),
        existingBackups: setupRequired ? countSnapshots(config.backupDir) : 0,
        user,
        csrfToken: request.session?.csrfToken ?? null,
        obligation: user ? pendingObligation(user, config) : null,
      };
    });

    app.post("/setup", async (request, reply) => {
      if (countUsers(store.db) > 0) return reply.code(409).send({ error: "already_set_up" });
      if (needsSetupCode(config)) {
        const keys = [`ip:${request.ip}`];
        const wait = lockedFor(store.db, keys);
        if (wait > 0) return reply.code(429).header("Retry-After", String(wait)).send({ error: "too_many_attempts", retryAfterSeconds: wait });
        if (!setupCodeMatches(config, field(request, "code"))) {
          recordFailure(store.db, keys);
          return reply.code(403).send({ error: "setup_code_invalid" });
        }
      }
      const username = field(request, "username").trim();
      const password = field(request, "password");
      const displayName = field(request, "displayName").trim() || username;
      const problem = usernameProblem(username) ?? passwordProblem(password, username);
      if (problem) return reply.code(400).send({ error: problem });
      const user = await createUser(store.db, { username, displayName, password, role: "owner" });
      forgetSetupCode(config);
      audit(store.db, { action: "account_created", userId: user.id, username, ip: request.ip, detail: { role: "owner" } });
      return signIn(request, reply, user, false);
    });

    app.post("/login", async (request, reply) => {
      const username = field(request, "username").trim();
      const password = field(request, "password");
      const code = field(request, "code").trim();
      const remember = (request.body as { remember?: unknown } | undefined)?.remember === true;
      const keys = attemptKeys(username, request.ip);

      const wait = loginWait(store.db, username, request.ip);
      if (wait > 0) {
        return reply.code(429).header("Retry-After", String(wait)).send({ error: "too_many_attempts", retryAfterSeconds: wait });
      }
      const fail = (error: string) => {
        recordFailure(store.db, keys);
        audit(store.db, { action: "login_failed", username, ip: request.ip, detail: { reason: error } });
        return reply.code(401).send({ error });
      };

      const user = findUserByName(store.db, username);
      if (!user) {
        await spendPasswordTime(password);
        return fail("invalid_credentials");
      }
      if (!(await verifyPassword(password, user.passwordHash))) return fail("invalid_credentials");

      if (user.totpEnabled && user.totpSecret) {
        if (!code) return reply.code(401).send({ error: "code_required" });
        const step = checkTotp(user.totpSecret, code, Date.now(), user.totpLastStep ?? undefined);
        if (step !== null) recordTotpStep(store.db, user.id, step);
        else if (useRecoveryCode(store.db, user, code)) {
          audit(store.db, { action: "recovery_code_used", userId: user.id, username: user.username, ip: request.ip });
        } else return fail("invalid_code");
      }
      clearFailures(store.db, keys);
      return signIn(request, reply, user, remember);
    });

    app.post("/link", async (request, reply) => {
      const keys = [`ip:${request.ip}`];
      const wait = lockedFor(store.db, keys);
      if (wait > 0) {
        return reply.code(429).header("Retry-After", String(wait)).send({ error: "too_many_attempts", retryAfterSeconds: wait });
      }
      const user = findShareLink(store.db, field(request, "token").trim());
      if (!user) {
        recordFailure(store.db, keys);
        audit(store.db, { action: "login_failed", username: "(lien)", ip: request.ip, detail: { reason: "invalid_link" } });
        return reply.code(401).send({ error: "invalid_link" });
      }
      // Le lien prend la place de la session ouverte dans ce navigateur : elle est fermée, pas seulement oubliée.
      if (request.session && request.user) {
        deleteSession(store.db, request.session.id, request.session.userId);
        audit(store.db, { action: "logout", userId: request.user.id, username: request.user.username, ip: request.ip });
      }
      // Session courte (la fenêtre du navigateur) : rouvrir le lien suffit pour revenir.
      return signIn(request, reply, user, false);
    });

    app.post("/logout", async (request, reply) => {
      if (request.session) deleteSession(store.db, request.session.id, request.session.userId);
      if (request.user) audit(store.db, { action: "logout", userId: request.user.id, username: request.user.username, ip: request.ip });
      clearSessionCookie(reply, config.sessionCookie);
      return { ok: true };
    });

    app.post("/password", async (request, reply) => {
      const user = findUserById(store.db, request.user!.id)!;
      const current = field(request, "currentPassword");
      const next = field(request, "newPassword");
      if (!(await verifyPassword(current, user.passwordHash))) return reply.code(400).send({ error: "invalid_credentials" });
      const problem = passwordProblem(next, user.username);
      if (problem) return reply.code(400).send({ error: problem });
      await setPassword(store.db, user.id, next);
      deleteAllSessions(store.db, user.id, request.session?.id);
      const detail = wantsCut(request.body) ? { cut: cutOtherAccess(store.db, user.id) } : undefined;
      audit(store.db, { action: "password_changed", userId: user.id, username: user.username, ip: request.ip, detail });
      return { ok: true };
    });

    app.post("/reset-key", async (request, reply) => {
      const user = findUserById(store.db, request.user!.id)!;
      if (user.kind !== "account" || !request.session) return reply.code(403).send({ error: "forbidden" });
      if (onServer) return reply.code(409).send({ error: "password_on_server" });
      // Une session laissée ouverte ne doit pas suffire à se fabriquer un accès durable.
      const keys = attemptKeys(user.username, request.ip);
      const wait = loginWait(store.db, user.username, request.ip);
      if (wait > 0) return reply.code(429).header("Retry-After", String(wait)).send({ error: "too_many_attempts", retryAfterSeconds: wait });
      if (!(await verifyPassword(field(request, "password"), user.passwordHash))) {
        recordFailure(store.db, keys);
        return reply.code(400).send({ error: "invalid_credentials" });
      }
      const key = createResetKey(store.db, user.id);
      audit(store.db, { action: "reset_key_created", userId: user.id, username: user.username, ip: request.ip });
      return { key };
    });

    app.post("/reset", async (request, reply) => {
      if (onServer) return reply.code(409).send({ error: "password_on_server" });
      const username = field(request, "username").trim();
      const password = field(request, "password");
      const keys = attemptKeys(username, request.ip);
      const wait = loginWait(store.db, username, request.ip);
      if (wait > 0) return reply.code(429).header("Retry-After", String(wait)).send({ error: "too_many_attempts", retryAfterSeconds: wait });
      const problem = passwordProblem(password, username);
      if (problem) return reply.code(400).send({ error: problem });
      const user = findUserByName(store.db, username);
      // Même réponse pour un identifiant inconnu, un compte sans clé et une mauvaise clé.
      if (!user || !isResetKey(user, field(request, "key")) || !(await resetWithKey(store.db, user, password))) {
        recordFailure(store.db, keys);
        audit(store.db, { action: "login_failed", username, ip: request.ip, detail: { reason: "invalid_reset_key" } });
        return reply.code(401).send({ error: "invalid_reset_key" });
      }
      clearFailures(store.db, keys);
      deleteAllSessions(store.db, user.id);
      const detail = wantsCut(request.body) ? { cut: cutOtherAccess(store.db, user.id) } : undefined;
      audit(store.db, { action: "password_reset_with_key", userId: user.id, username: user.username, ip: request.ip, detail });
      // Pas de session ici : la connexion qui suit demande aussi le code du téléphone, s'il y en a un.
      return { ok: true };
    });

    app.get("/sessions", async (request) =>
      listSessions(store.db, request.user!.id).map((s) => describeSession(s, request.session)),
    );

    app.delete<{ Params: { id: string } }>("/sessions/:id", async (request, reply) => {
      if (!deleteSession(store.db, request.params.id, request.user!.id)) return reply.code(404).send({ error: "not_found" });
      audit(store.db, { action: "session_closed", userId: request.user!.id, username: request.user!.username, ip: request.ip });
      return { ok: true };
    });

    app.post("/two-factor/start", async (request, reply) => {
      const user = findUserById(store.db, request.user!.id)!;
      if (user.totpEnabled) return reply.code(409).send({ error: "already_enabled" });
      const secret = newTotpSecret();
      setPendingTotpSecret(store.db, user.id, secret);
      return { secret, otpauthUrl: otpauthUrl(secret, user.username) };
    });

    app.post("/two-factor/enable", async (request, reply) => {
      const user = findUserById(store.db, request.user!.id)!;
      if (user.totpEnabled || !user.totpSecret) return reply.code(409).send({ error: "not_started" });
      const step = checkTotp(user.totpSecret, field(request, "code"));
      if (step === null) return reply.code(400).send({ error: "invalid_code" });
      const recoveryCodes = enableTotp(store.db, user.id, step);
      audit(store.db, { action: "two_factor_enabled", userId: user.id, username: user.username, ip: request.ip });
      return { recoveryCodes };
    });

    app.post("/two-factor/disable", async (request, reply) => {
      const user = findUserById(store.db, request.user!.id)!;
      if (!user.totpEnabled || !user.totpSecret) return reply.code(409).send({ error: "not_enabled" });
      if (ownerNeeds2fa(config) && user.role === "owner") return reply.code(403).send({ error: "two_factor_required" });
      const passwordOk = await verifyPassword(field(request, "password"), user.passwordHash);
      const codeOk = checkTotp(user.totpSecret, field(request, "code"), Date.now(), user.totpLastStep ?? undefined) !== null;
      if (!passwordOk || !codeOk) return reply.code(400).send({ error: "invalid_credentials" });
      disableTotp(store.db, user.id);
      audit(store.db, { action: "two_factor_disabled", userId: user.id, username: user.username, ip: request.ip });
      return { ok: true };
    });

    app.get("/activity", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      return store.db
        .prepare("SELECT at, username, action, detail, ip FROM audit_log ORDER BY id DESC LIMIT 300")
        .all()
        .map((row) => ({ ...row, detail: row.detail ? JSON.parse(String(row.detail)) : null }));
    });

  };

/** Nombre d'archives de sauvegarde présentes dans le dossier des sauvegardes. */
function countSnapshots(backupDir: string): number {
  const dir = path.join(backupDir, "snapshots");
  if (!existsSync(dir)) return 0;
  try {
    // Seuls les dossiers de sauvegarde (datés) : pas ceux du NAS (@eaDir, #recycle…).
    return readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}T/.test(f)).length;
  } catch {
    return 0;
  }
}
