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
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ServerConfig } from "../config.ts";
import type { Store } from "../db/store.ts";
import { sameSecret } from "../security/crypto.ts";
import {
  findApiToken,
  findSession,
  findUserById,
  publicUser,
  touchSession,
  type Role,
  type Session,
  type User,
} from "./accounts.ts";

export const SESSION_COOKIE = "stemma84_session";

declare module "fastify" {
  interface FastifyRequest {
    /** Signed-in user, set by the guard. */
    user?: User;
    /** Cookie session, when signed in through the web app. */
    session?: Session;
    /** Scope of the access token, when signed in with one. */
    tokenScope?: "read" | "propose";
  }
}

/** Routes reachable without being signed in. */
const PUBLIC_ROUTES = new Set(["GET /api/health", "GET /api/auth/status", "POST /api/auth/setup", "POST /api/auth/login"]);

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Reads one cookie from the Cookie header. */
export function readCookie(request: FastifyRequest, name: string): string | null {
  const header = request.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

/** Whether the user must do something in /api/auth before using the rest. */
export function pendingObligation(user: User, config: ServerConfig): "change_password" | "enable_two_factor" | null {
  if (user.mustChangePassword) return "change_password";
  if (config.requireOwner2fa && user.role === "owner" && !user.totpEnabled) return "enable_two_factor";
  return null;
}

/** Identifies the request (cookie or token). Does not refuse anything. */
export function identify(request: FastifyRequest, store: Store, config: ServerConfig): void {
  const db = store.db;
  const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.authorization ?? "")?.[1];
  if (bearer) {
    const token = findApiToken(db, bearer);
    const user = token ? findUserById(db, token.userId) : null;
    if (token && user) {
      request.user = publicUser(user);
      request.tokenScope = token.scope;
    }
    return;
  }
  const cookie = readCookie(request, SESSION_COOKIE);
  if (!cookie) return;
  const session = findSession(db, cookie);
  const user = session ? findUserById(db, session.userId) : null;
  if (session && user) {
    touchSession(db, session, config.sessionDays);
    request.session = session;
    request.user = publicUser(user);
  }
}

export function registerGuard(app: FastifyInstance, store: Store, config: ServerConfig): void {
  app.addHook("onRequest", async (request, reply) => {
    const path = request.url.split("?")[0]!;
    if (!path.startsWith("/api/")) return;
    identify(request, store, config);

    const unsafe = !SAFE_METHODS.has(request.method);
    if (unsafe && hasBody(request) && !isJson(request)) {
      return reply.code(415).send({ error: "json_required" });
    }
    if (PUBLIC_ROUTES.has(`${request.method} ${path}`)) return;

    if (!request.user) return reply.code(401).send({ error: "not_signed_in" });

    if (request.session && unsafe) {
      const sent = request.headers["x-csrf-token"];
      if (typeof sent !== "string" || !sameSecret(sent, request.session.csrfToken)) {
        return reply.code(403).send({ error: "csrf" });
      }
    }
    if (request.tokenScope === "read" && unsafe) {
      return reply.code(403).send({ error: "read_only_token" });
    }
    const obligation = pendingObligation(request.user, config);
    if (obligation && !path.startsWith("/api/auth/")) {
      return reply.code(403).send({ error: obligation });
    }
  });
}

function hasBody(request: FastifyRequest): boolean {
  const length = request.headers["content-length"];
  return (length !== undefined && length !== "0") || request.headers["transfer-encoding"] !== undefined;
}

function isJson(request: FastifyRequest): boolean {
  return (request.headers["content-type"] ?? "").toLowerCase().startsWith("application/json");
}

/** Refuses the request unless the user has one of the roles. Use at the top of a route. */
export function requireRole(request: FastifyRequest, reply: FastifyReply, ...roles: Role[]): boolean {
  if (request.user && roles.includes(request.user.role)) return true;
  void reply.code(403).send({ error: "forbidden" });
  return false;
}

/** Address of the visitor: the real one behind a trusted proxy, otherwise the connection's. */
export function clientIp(request: FastifyRequest): string {
  return request.ip;
}
