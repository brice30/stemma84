/**
 * Connexion d'un assistant par OAuth 2.1, comme le demandent les connecteurs
 * de Claude (claude.ai, applications pour téléphone et tablette) : plus de
 * jeton à coller à la main, l'utilisateur clique sur « Autoriser » dans Stemma84.
 *
 * Le déroulé, côté connecteur :
 *  1. POST /api/mcp sans jeton -> 401 avec l'en-tête WWW-Authenticate, qui
 *     indique où lire la description du serveur (RFC 9728) ;
 *  2. GET /.well-known/oauth-protected-resource, puis
 *     GET /.well-known/oauth-authorization-server (RFC 8414) : les adresses à appeler ;
 *  3. POST /oauth/register : le connecteur s'inscrit lui-même (RFC 7591) ;
 *  4. le navigateur de l'utilisateur ouvre GET /oauth/authorize, qui renvoie vers
 *     l'écran « Autoriser » de l'application (#/autoriser/<demande>). L'utilisateur
 *     se connecte s'il ne l'est pas, choisit lecture seule ou propositions, et
 *     accepte ou refuse (/api/oauth/requests/:id) ; son navigateur repart vers
 *     le connecteur avec un code à usage unique ;
 *  5. POST /oauth/token : le connecteur échange ce code (avec la preuve PKCE)
 *     contre un jeton d'accès d'une heure et un jeton de renouvellement.
 *
 * Un jeton d'accès OAuth est un jeton ordinaire (table api_tokens), rattaché à
 * son accès (oauth_grants) : il a exactement les mêmes limites qu'un jeton
 * créé à la main (lecture seule ou propositions ; ni comptes, ni sauvegardes,
 * ni réglages ; voir auth/guard.ts). Seul le propriétaire peut donner un accès.
 * Les accès se retirent dans Réglages → Accès de l'IA (/api/oauth/grants).
 *
 * Le serveur ne garde que l'empreinte SHA-256 des codes, secrets et jetons.
 */
import { createHash, randomUUID } from "node:crypto";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { ServerConfig } from "../config.ts";
import type { Store } from "../db/store.ts";
import { audit } from "../auth/audit.ts";
import { requireRole } from "../auth/guard.ts";
import { randomToken, sameSecret, sha256 } from "../security/crypto.ts";
import { TOKEN_PREFIX } from "./tokens.ts";

const ACCESS_SECONDS = 3600;
const REFRESH_DAYS = 90;
const CODE_MINUTES = 10;
/** Au-delà, les inscriptions jamais suivies d'un accord sont refusées (protection contre le remplissage). */
const MAX_CLIENTS = 500;

type Scope = "read" | "propose";

/** Adresse publique du serveur, sans « / » final. */
export function publicBase(
  request: FastifyRequest,
  config: ServerConfig,
): string {
  return `${config.publicUrl ?? `${request.protocol}://${request.host}`}${config.basePath}`;
}

/** Adresse du serveur MCP, telle qu'un connecteur doit la saisir. */
export const mcpUrl = (request: FastifyRequest, config: ServerConfig) =>
  `${publicBase(request, config)}/api/mcp`;

/** En-tête d'une réponse 401 du serveur MCP : il dit au connecteur où trouver la marche à suivre. */
export function mcpChallenge(
  request: FastifyRequest,
  config: ServerConfig,
): string {
  return `Bearer resource_metadata="${publicBase(request, config)}/.well-known/oauth-protected-resource/api/mcp"`;
}

const now = () => new Date().toISOString();
const later = (seconds: number) =>
  new Date(Date.now() + seconds * 1000).toISOString();
const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/**
 * Adresse de retour acceptable : https, ou http vers l'ordinateur lui-même
 * (applications installées qui écoutent en local). Jamais de fragment.
 */
function acceptableRedirect(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2000) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.hash) return false;
  if (url.protocol === "https:") return true;
  return (
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  );
}

/** Ajoute des paramètres à une adresse de retour (en gardant les siens). */
function withParams(
  address: string,
  params: Record<string, string | null | undefined>,
): string {
  const url = new URL(address);
  for (const [key, value] of Object.entries(params))
    if (value) url.searchParams.set(key, value);
  return url.toString();
}

/** Page d'erreur simple, quand on ne peut pas renvoyer l'erreur au connecteur. */
function errorPage(reply: FastifyReply, message: string) {
  const escaped = message.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
  return reply
    .code(400)
    .type("text/html; charset=utf-8")
    .send(
      `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Stemma84</title></head>` +
        `<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:3rem auto;padding:0 1rem;line-height:1.5">` +
        `<h1>Stemma84</h1><p>${escaped}</p><p><a href="/">Ouvrir Stemma84</a></p></body></html>`,
    );
}

function findClient(db: DatabaseSync, id: string) {
  const row = db
    .prepare(
      "SELECT id, name, redirect_uris, secret_hash FROM oauth_clients WHERE id = ?",
    )
    .get(id);
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    redirectUris: JSON.parse(String(row.redirect_uris)) as string[],
    secretHash: (row.secret_hash as string | null) ?? null,
  };
}

/** PKCE S256 : l'empreinte du vérificateur doit être le défi reçu au départ. */
function pkceMatches(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  return sameSecret(
    createHash("sha256").update(verifier).digest("base64url"),
    challenge,
  );
}

/** Crée un jeton d'accès court et un nouveau jeton de renouvellement pour un accès. */
function issueTokens(
  db: DatabaseSync,
  grant: { id: string; userId: string; scope: Scope; clientName: string },
) {
  const access = `${TOKEN_PREFIX}${randomToken()}`;
  const refresh = `${TOKEN_PREFIX}r_${randomToken()}`;
  const at = now();
  // Les jetons expirés de cet accès ne servent plus à rien.
  db.prepare(
    "DELETE FROM api_tokens WHERE grant_id = ? AND expires_at <= ?",
  ).run(grant.id, at);
  db.prepare(
    "INSERT INTO api_tokens (id, user_id, name, token_hash, scope, created_at, grant_id, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    randomUUID(),
    grant.userId,
    grant.clientName,
    sha256(access),
    grant.scope,
    at,
    grant.id,
    later(ACCESS_SECONDS),
  );
  db.prepare(
    "UPDATE oauth_grants SET refresh_hash = ?, refresh_expires_at = ?, last_used_at = ? WHERE id = ?",
  ).run(sha256(refresh), later(REFRESH_DAYS * 86400), at, grant.id);
  return {
    access_token: access,
    token_type: "Bearer",
    expires_in: ACCESS_SECONDS,
    refresh_token: refresh,
    scope: grant.scope,
  };
}

/** Retire un accès : ses jetons cessent aussitôt de marcher. */
export function revokeGrant(db: DatabaseSync, id: string): void {
  db.prepare("DELETE FROM api_tokens WHERE grant_id = ?").run(id);
  db.prepare(
    "UPDATE oauth_grants SET revoked_at = ?, refresh_hash = NULL, code_hash = NULL WHERE id = ?",
  ).run(now(), id);
}

/** Routes publiques, à la racine du site : découverte, inscription, autorisation, jetons. */
export const oauthRoutes =
  (store: Store, config: ServerConfig): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;
    // Le point d'échange des jetons reçoit des formulaires (application/x-www-form-urlencoded), comme le veut OAuth.
    app.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string" },
      (_request, body, done) => {
        done(null, Object.fromEntries(new URLSearchParams(String(body))));
      },
    );

    const resourceMetadata = async (request: FastifyRequest) => ({
      resource: mcpUrl(request, config),
      authorization_servers: [publicBase(request, config)],
      scopes_supported: ["read", "propose"],
      bearer_methods_supported: ["header"],
      resource_name: "Stemma84",
    });
    app.get("/.well-known/oauth-protected-resource", resourceMetadata);
    app.get("/.well-known/oauth-protected-resource/api/mcp", resourceMetadata);

    app.get("/.well-known/oauth-authorization-server", async (request) => {
      const base = publicBase(request, config);
      return {
        issuer: base,
        authorization_endpoint: `${base}/oauth/authorize`,
        token_endpoint: `${base}/oauth/token`,
        registration_endpoint: `${base}/oauth/register`,
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: [
          "none",
          "client_secret_post",
          "client_secret_basic",
        ],
        scopes_supported: ["read", "propose"],
        service_documentation:
          "https://github.com/brice30/stemma84/blob/main/docs/ia-mcp.md",
      };
    });

    // Inscription d'un connecteur (RFC 7591). Ouverte à tous : elle ne donne
    // aucun accès, seul l'accord de l'utilisateur en donne un.
    app.post("/oauth/register", async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const uris = body.redirect_uris;
      if (
        !Array.isArray(uris) ||
        uris.length === 0 ||
        uris.length > 10 ||
        !uris.every(acceptableRedirect)
      ) {
        return reply
          .code(400)
          .send({
            error: "invalid_redirect_uri",
            error_description:
              "redirect_uris: https addresses (or http://localhost) are required",
          });
      }
      const method = body.token_endpoint_auth_method ?? "none";
      if (
        method !== "none" &&
        method !== "client_secret_post" &&
        method !== "client_secret_basic"
      ) {
        return reply
          .code(400)
          .send({
            error: "invalid_client_metadata",
            error_description: "unsupported token_endpoint_auth_method",
          });
      }
      // Ménage : les inscriptions de plus d'un jour jamais suivies d'un accès.
      db()
        .prepare(
          "DELETE FROM oauth_clients WHERE created_at < ? AND id NOT IN (SELECT client_id FROM oauth_grants)",
        )
        .run(new Date(Date.now() - 86400_000).toISOString());
      const count = (
        db().prepare("SELECT COUNT(*) AS n FROM oauth_clients").get() as {
          n: number;
        }
      ).n;
      if (count >= MAX_CLIENTS)
        return reply
          .code(429)
          .send({
            error: "temporarily_unavailable",
            error_description: "too many registrations",
          });

      const id = randomUUID();
      const name = text(body.client_name, 100) || "Assistant";
      const secret = method === "none" ? null : randomToken();
      const issuedAt = Math.floor(Date.now() / 1000);
      db()
        .prepare(
          "INSERT INTO oauth_clients (id, name, redirect_uris, secret_hash, created_at) VALUES (?, ?, ?, ?, ?)",
        )
        .run(
          id,
          name,
          JSON.stringify(uris),
          secret ? sha256(secret) : null,
          now(),
        );
      return reply.code(201).send({
        client_id: id,
        client_id_issued_at: issuedAt,
        client_name: name,
        redirect_uris: uris,
        token_endpoint_auth_method: method,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        ...(secret
          ? { client_secret: secret, client_secret_expires_at: 0 }
          : {}),
      });
    });

    // Début de l'autorisation, dans le navigateur de l'utilisateur.
    app.get("/oauth/authorize", async (request, reply) => {
      const q = request.query as Record<string, string | undefined>;
      const client = q.client_id ? findClient(db(), q.client_id) : null;
      if (!client)
        return errorPage(
          reply,
          "Ce connecteur n'est pas inscrit auprès de Stemma84. Supprimez-le dans Claude puis ajoutez-le de nouveau.",
        );
      const redirect =
        q.redirect_uri ??
        (client.redirectUris.length === 1 ? client.redirectUris[0] : undefined);
      if (!redirect || !client.redirectUris.includes(redirect)) {
        return errorPage(
          reply,
          "L'adresse de retour de ce connecteur ne correspond pas à son inscription.",
        );
      }
      const iss = publicBase(request, config);
      const fail = (error: string, description: string) =>
        reply.redirect(
          withParams(redirect, {
            error,
            error_description: description,
            state: q.state,
            iss,
          }),
        );
      if (q.response_type !== "code")
        return fail("unsupported_response_type", "response_type must be code");
      if (!q.code_challenge || q.code_challenge_method !== "S256")
        return fail("invalid_request", "PKCE with S256 is required");
      if (
        q.resource &&
        ![mcpUrl(request, config), iss, `${iss}/`].includes(q.resource)
      )
        return fail("invalid_target", "unknown resource");

      db()
        .prepare("DELETE FROM oauth_requests WHERE expires_at < ?")
        .run(now());
      const id = randomToken(24);
      db()
        .prepare(
          "INSERT INTO oauth_requests (id, client_id, redirect_uri, state, code_challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(
          id,
          client.id,
          redirect,
          q.state ?? null,
          q.code_challenge,
          later(CODE_MINUTES * 60),
        );
      // L'écran « Autoriser » de l'application, qui demande d'abord de se connecter si besoin.
      return reply.redirect(`${config.basePath}/#/autoriser/${id}`);
    });

    // Échange d'un code, ou renouvellement (RFC 6749 §4.1.3 et §6).
    app.post("/oauth/token", async (request, reply) => {
      reply.header("Cache-Control", "no-store").header("Pragma", "no-cache");
      const body = (request.body ?? {}) as Record<string, string | undefined>;
      // Le client se présente dans le corps, ou par l'en-tête « Basic ».
      let clientId = body.client_id;
      let clientSecret = body.client_secret;
      const basic = /^Basic\s+(.+)$/i.exec(
        request.headers.authorization ?? "",
      )?.[1];
      if (basic) {
        const [user, ...rest] = Buffer.from(basic, "base64")
          .toString("utf8")
          .split(":");
        clientId = decodeURIComponent(user ?? "");
        clientSecret = decodeURIComponent(rest.join(":"));
      }
      const client = clientId ? findClient(db(), clientId) : null;
      if (
        !client ||
        (client.secretHash &&
          !(
            clientSecret && sameSecret(sha256(clientSecret), client.secretHash)
          ))
      ) {
        return reply.code(401).send({ error: "invalid_client" });
      }
      const invalidGrant = (description: string) =>
        reply
          .code(400)
          .send({ error: "invalid_grant", error_description: description });

      if (body.grant_type === "authorization_code") {
        const row = body.code
          ? db()
              .prepare(
                "SELECT g.id, g.user_id, g.scope, g.code_expires_at, g.code_challenge, g.redirect_uri FROM oauth_grants g WHERE g.code_hash = ? AND g.client_id = ? AND g.revoked_at IS NULL",
              )
              .get(sha256(body.code), client.id)
          : undefined;
        if (!row) return invalidGrant("unknown or already used code");
        if (String(row.code_expires_at) < now())
          return invalidGrant("code expired");
        if (body.redirect_uri && body.redirect_uri !== row.redirect_uri)
          return invalidGrant("redirect_uri mismatch");
        if (
          !body.code_verifier ||
          !pkceMatches(body.code_verifier, String(row.code_challenge))
        )
          return invalidGrant("PKCE verification failed");
        db()
          .prepare(
            "UPDATE oauth_grants SET code_hash = NULL, code_expires_at = NULL, code_challenge = NULL WHERE id = ?",
          )
          .run(String(row.id));
        return issueTokens(db(), {
          id: String(row.id),
          userId: String(row.user_id),
          scope: row.scope as Scope,
          clientName: client.name,
        });
      }

      if (body.grant_type === "refresh_token") {
        const row = body.refresh_token
          ? db()
              .prepare(
                "SELECT id, user_id, scope, refresh_expires_at FROM oauth_grants WHERE refresh_hash = ? AND client_id = ? AND revoked_at IS NULL",
              )
              .get(sha256(body.refresh_token), client.id)
          : undefined;
        if (!row || String(row.refresh_expires_at) < now())
          return invalidGrant("unknown, revoked or expired refresh token");
        return issueTokens(db(), {
          id: String(row.id),
          userId: String(row.user_id),
          scope: row.scope as Scope,
          clientName: client.name,
        });
      }
      return reply.code(400).send({ error: "unsupported_grant_type" });
    });
  };

/**
 * Côté application (session du propriétaire) :
 *
 *   GET    /api/oauth/requests/:id   la demande en attente : nom du connecteur, site de retour
 *   POST   /api/oauth/requests/:id   { allow, scope } -> { redirect } : adresse où renvoyer le navigateur
 *   GET    /api/oauth/grants         { mcpUrl, grants } : adresse à donner à Claude, et les accès donnés
 *   DELETE /api/oauth/grants/:id     retire un accès
 */
export const oauthApiRoutes =
  (store: Store, config: ServerConfig): FastifyPluginAsync =>
  async (app) => {
    const db = () => store.realDb;

    const pending = (id: string) => {
      const row = db()
        .prepare(
          "SELECT r.id, r.client_id, r.redirect_uri, r.state, r.code_challenge, c.name FROM oauth_requests r JOIN oauth_clients c ON c.id = r.client_id WHERE r.id = ? AND r.expires_at > ?",
        )
        .get(id, now());
      return row
        ? {
            id: String(row.id),
            clientId: String(row.client_id),
            clientName: String(row.name),
            redirectUri: String(row.redirect_uri),
            state: (row.state as string | null) ?? null,
            codeChallenge: String(row.code_challenge),
          }
        : null;
    };

    app.get<{ Params: { id: string } }>(
      "/requests/:id",
      async (request, reply) => {
        if (!requireRole(request, reply, "owner")) return;
        const p = pending(request.params.id);
        if (!p) return reply.code(404).send({ error: "oauth_request_expired" });
        return {
          clientName: p.clientName,
          redirectHost: new URL(p.redirectUri).host,
        };
      },
    );

    app.post<{ Params: { id: string } }>(
      "/requests/:id",
      async (request, reply) => {
        if (!requireRole(request, reply, "owner")) return;
        const p = pending(request.params.id);
        if (!p) return reply.code(404).send({ error: "oauth_request_expired" });
        const body = (request.body ?? {}) as {
          allow?: unknown;
          scope?: unknown;
        };
        const iss = publicBase(request, config);
        db().prepare("DELETE FROM oauth_requests WHERE id = ?").run(p.id);
        if (body.allow !== true) {
          return {
            redirect: withParams(p.redirectUri, {
              error: "access_denied",
              error_description: "The user refused",
              state: p.state,
              iss,
            }),
          };
        }
        const scope: Scope = body.scope === "read" ? "read" : "propose";
        // Codes jamais échangés : sans intérêt passé leur délai.
        db()
          .prepare(
            "DELETE FROM oauth_grants WHERE code_hash IS NOT NULL AND refresh_hash IS NULL AND code_expires_at < ?",
          )
          .run(now());
        const code = randomToken();
        const id = randomUUID();
        db()
          .prepare(
            "INSERT INTO oauth_grants (id, client_id, user_id, scope, created_at, code_hash, code_expires_at, code_challenge, redirect_uri) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          )
          .run(
            id,
            p.clientId,
            request.user!.id,
            scope,
            now(),
            sha256(code),
            later(CODE_MINUTES * 60),
            p.codeChallenge,
            p.redirectUri,
          );
        audit(db(), {
          action: "oauth_authorized",
          userId: request.user!.id,
          username: request.user!.username,
          ip: request.ip,
          detail: {
            id,
            client: p.clientName,
            site: new URL(p.redirectUri).host,
            scope,
          },
        });
        return {
          redirect: withParams(p.redirectUri, { code, state: p.state, iss }),
        };
      },
    );

    app.get("/grants", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return;
      const grants = db()
        .prepare(
          `SELECT g.id, g.scope, g.created_at, g.last_used_at, c.name, c.redirect_uris FROM oauth_grants g JOIN oauth_clients c ON c.id = g.client_id
           WHERE g.user_id = ? AND g.revoked_at IS NULL AND g.refresh_hash IS NOT NULL ORDER BY g.created_at DESC`,
        )
        .all(request.user!.id)
        .map((r) => ({
          id: String(r.id),
          clientName: String(r.name),
          site: hostOf((JSON.parse(String(r.redirect_uris)) as string[])[0]),
          scope: String(r.scope),
          createdAt: String(r.created_at),
          lastUsedAt: (r.last_used_at as string | null) ?? null,
        }));
      return { mcpUrl: mcpUrl(request, config), grants };
    });

    app.delete<{ Params: { id: string } }>(
      "/grants/:id",
      async (request, reply) => {
        if (!requireRole(request, reply, "owner")) return;
        const row = db()
          .prepare(
            "SELECT id FROM oauth_grants WHERE id = ? AND user_id = ? AND revoked_at IS NULL",
          )
          .get(request.params.id, request.user!.id);
        if (!row) return reply.code(404).send({ error: "not_found" });
        revokeGrant(db(), request.params.id);
        audit(db(), {
          action: "oauth_revoked",
          userId: request.user!.id,
          username: request.user!.username,
          ip: request.ip,
          detail: { id: request.params.id },
        });
        return { ok: true };
      },
    );
  };

function hostOf(address: string | undefined): string {
  try {
    return address ? new URL(address).host : "";
  } catch {
    return "";
  }
}
