/**
 * Serveur MCP de Stemma84, à l'adresse /api/mcp (transport « Streamable HTTP »
 * du protocole MCP, sans session : chaque requête est indépendante).
 *
 * Seul un jeton d'accès y donne accès (en-tête « Authorization: Bearer stemma84_… ») :
 * créé à la main dans Réglages → Accès de l'IA, ou obtenu par un connecteur
 * après l'accord de l'utilisateur (OAuth, routes/oauth.ts) ; une session du
 * navigateur est refusée. Les outils (paquet @stemma84/mcp) n'accèdent pas à
 * la base : ils appellent l'API de ce même serveur, en interne, avec le même
 * jeton. Tout ce que l'API refuse à ce jeton, l'IA ne peut donc pas le faire.
 *
 * Voir docs/ia-mcp.md pour brancher Claude.
 */
import type { FastifyPluginAsync } from "fastify";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createStemmaMcpServer, type ApiCaller } from "@stemma84/mcp";
import type { ServerConfig } from "../config.ts";
import type { Store } from "../db/store.ts";
import { SERVER_VERSION } from "./health.ts";
import { PART_BODY_LIMIT } from "../media/import-upload.ts";
import { mcpChallenge } from "./oauth.ts";

export const mcpRoutes =
  (store: Store, config: ServerConfig): FastifyPluginAsync =>
  async (app) => {
    // Un morceau d'image (upload_import_file) dépasse la taille ordinaire d'une requête.
    app.post("/", { bodyLimit: PART_BODY_LIMIT }, async (request, reply) => {
      if (!request.tokenScope)
        return reply
          .code(401)
          .header("WWW-Authenticate", mcpChallenge(request, config))
          .send({ error: "token_required" });
      const authorization = request.headers.authorization ?? "";
      const api: ApiCaller = async (method, path, body) => {
        const response = await app.inject({
          method,
          url: path,
          headers: {
            authorization,
            ...(body === undefined
              ? {}
              : { "content-type": "application/json" }),
          },
          payload: body === undefined ? undefined : JSON.stringify(body),
        });
        const json = response.headers["content-type"]
          ?.toString()
          .includes("json");
        return {
          status: response.statusCode,
          data: json ? (response.json() as unknown) : response.body,
        };
      };
      // Le guide est proposé jusqu'au premier outil employé par ce compte, puis plus.
      const account = request.user!.id;
      const offered = store.realDb.prepare("SELECT ai_guide_offered_at FROM users WHERE id = ?").get(account)?.ai_guide_offered_at;
      if (!offered && (request.body as { method?: string } | null)?.method === "tools/call")
        store.realDb.prepare("UPDATE users SET ai_guide_offered_at = ? WHERE id = ?").run(new Date().toISOString(), account);
      const server = createStemmaMcpServer(api, {
        offerGuide: !offered,
        version: SERVER_VERSION,
        canPropose: request.tokenScope === "propose",
      });
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      reply.hijack();
      reply.raw.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(request.raw, reply.raw, request.body);
    });
    // Sans session, il n'y a ni flux d'événements à ouvrir (GET) ni session à fermer (DELETE).
    const notAllowed = async (
      _request: unknown,
      reply: {
        code: (n: number) => {
          header: (k: string, v: string) => { send: (b: unknown) => unknown };
        };
      },
    ) =>
      reply
        .code(405)
        .header("Allow", "POST")
        .send({ error: "method_not_allowed" });
    app.get("/", notAllowed);
    app.delete("/", notAllowed);
  };
