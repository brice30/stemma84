/**
 * Les arbres du serveur (trees/host.ts), sous /api/trees :
 *
 *   GET    /              { current, canManage, trees, removed } : ceux que ce visiteur peut ouvrir
 *   POST   /              { name } -> { id, path } : nouvel arbre vide
 *   PATCH  /:id           { name }
 *   POST   /:id/open      ouvre une session du propriétaire dans cet arbre -> { path }
 *   DELETE /:id           { confirm: <nom de l'arbre> } : mis de côté, peut être remis
 *   POST   /removed/:id/restore
 *   DELETE /removed/:id   { confirm: <nom de l'arbre> } : effacé pour de bon
 *
 * Ajouter, renommer, supprimer : le propriétaire du premier arbre seulement.
 * Les autres comptes n'existent que dans leur arbre : ils n'en voient aucun
 * autre, sauf ceux où ce navigateur est déjà connecté.
 */
import type { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { ServerConfig } from "../config.ts";
import { audit } from "../auth/audit.ts";
import { cutOtherAccess, deleteAllSessions, deleteSession, findOwner, findSession } from "../auth/accounts.ts";
import { readCookie } from "../auth/guard.ts";
import { TreeError, type OpenTree, type TreeHost } from "../trees/host.ts";
import { MAIN_TREE } from "../trees/paths.ts";
import { setSessionCookie, wantsCut } from "./auth.ts";

const STATUS: Record<string, number> = { tree_not_found: 404, tree_name_taken: 409 };
const field = (request: FastifyRequest, name: string): string => {
  const value = (request.body as Record<string, unknown> | undefined)?.[name];
  return typeof value === "string" ? value : "";
};

export const treesRoutes =
  (host: TreeHost, config: ServerConfig): FastifyPluginAsync =>
  async (app) => {
    const here = () => host.trees.find((t) => t.config === config)!;
    const isManager = (request: FastifyRequest) => request.user?.role === "owner" && Boolean(request.session) && request.user.id === host.managerId();
    /** Le propriétaire de cet arbre l'est aussi de l'autre (même compte). */
    const ownsToo = (request: FastifyRequest, tree: OpenTree) => request.user?.role === "owner" && Boolean(request.session) && host.ownerId(tree) === request.user.id;
    const signedInto = (request: FastifyRequest, tree: OpenTree) => {
      const cookie = readCookie(request, tree.config.sessionCookie);
      return cookie !== null && findSession(tree.store.realDb, cookie) !== null;
    };
    const log = (request: FastifyRequest, tree: OpenTree, action: string, detail: Record<string, unknown>) =>
      audit(tree.store.realDb, { action, userId: request.user!.id, username: request.user!.username, ip: request.ip, detail });

    /** Réservé au propriétaire du serveur, erreurs traduites. */
    const manage = async (request: FastifyRequest, reply: FastifyReply, work: () => unknown) => {
      if (!isManager(request)) return reply.code(403).send({ error: "forbidden" });
      try {
        return await work();
      } catch (error) {
        if (error instanceof TreeError) return reply.code(STATUS[error.code] ?? 400).send({ error: error.code });
        throw error;
      }
    };

    app.get("/", async (request) => {
      const manager = isManager(request);
      const current = here();
      return {
        current: current.id,
        canManage: manager,
        trees: [
          ...host.trees
            .filter((tree) => tree === current || manager || ownsToo(request, tree) || signedInto(request, tree))
            .map((tree) => ({
              id: tree.id,
              name: host.nameOf(tree.id),
              path: host.pathOf(tree.id),
              main: tree.id === MAIN_TREE,
              // Le compte y est connu : on passe d'un arbre à l'autre sans se reconnecter.
              direct: ownsToo(request, tree),
              // Pour les autres comptes : ni le nombre de personnes ni l'état des sauvegardes.
              persons: manager ? Number(tree.store.realDb.prepare("SELECT COUNT(*) AS n FROM persons WHERE deleted_at IS NULL").get()!.n) : null,
              backupAlert: manager ? tree.backups.status().alert : null,
              broken: false,
            })),
          ...(manager ? host.broken : []).map((id) => ({ id, name: host.nameOf(id), path: host.pathOf(id), main: false, direct: false, persons: null, backupAlert: null, broken: true })),
        ],
        removed: manager ? host.removed() : [],
      };
    });

    app.post("/", (request, reply) =>
      manage(request, reply, async () => {
        const tree = await host.create(field(request, "name"), here());
        log(request, host.main, "tree_created", { id: tree.id, name: host.nameOf(tree.id) });
        return { id: tree.id, path: host.pathOf(tree.id) };
      }),
    );

    app.patch<{ Params: { id: string } }>("/:id", (request, reply) =>
      manage(request, reply, () => {
        const name = host.rename(request.params.id, field(request, "name"));
        log(request, host.main, "tree_renamed", { id: request.params.id, name });
        return { name };
      }),
    );

    app.post<{ Params: { id: string } }>("/:id/open", async (request, reply) => {
      const from = here();
      const to = host.tree(request.params.id);
      if (!to || (to !== from && !ownsToo(request, to) && !isManager(request))) return reply.code(404).send({ error: "tree_not_found" });
      const token = readCookie(request, config.sessionCookie);
      // Une sauvegarde d'un autre serveur a pu amener un autre propriétaire : il faut alors s'y connecter.
      if (to !== from && token && request.session && ownsToo(request, to)) {
        host.shareCredentials(from, to);
        // La même session (même jeton) dans l'autre base : se déconnecter d'un arbre déconnecte des autres.
        const row = from.store.realDb.prepare("SELECT * FROM sessions WHERE id = ?").get(request.session.id)!;
        const columns = Object.keys(row);
        to.store.realDb.prepare(`INSERT OR REPLACE INTO sessions (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...columns.map((c) => row[c]!));
        setSessionCookie(request, reply, to.config.sessionCookie, token, request.session.remember ? config.sessionDays * 24 * 3600 : null);
      }
      return { path: host.pathOf(to.id) };
    });

    /** Le nom de l'arbre, retapé, confirme la suppression. */
    const confirmed = (request: FastifyRequest, name: string | null) => {
      if (field(request, "confirm").trim().toLowerCase() !== (name ?? "").toLowerCase()) throw new TreeError("tree_confirm");
    };

    app.delete<{ Params: { id: string } }>("/:id", (request, reply) =>
      manage(request, reply, async () => {
        const { id } = request.params;
        const tree = host.tree(id);
        if (!tree) throw new TreeError("tree_not_found");
        // Depuis un autre arbre : celui qui répond ne peut pas se fermer lui-même.
        if (tree === here()) throw new TreeError("tree_current");
        const name = host.nameOf(id);
        if (tree !== host.main) confirmed(request, name);
        await host.remove(id);
        log(request, host.main, "tree_removed", { id, name });
        return { ok: true };
      }),
    );

    app.post<{ Params: { id: string } }>("/removed/:id/restore", (request, reply) =>
      manage(request, reply, async () => {
        const tree = await host.putBack(request.params.id);
        log(request, host.main, "tree_restored", { id: tree.id, name: host.nameOf(tree.id) });
        return { id: tree.id, path: host.pathOf(tree.id) };
      }),
    );

    app.delete<{ Params: { id: string } }>("/removed/:id", (request, reply) =>
      manage(request, reply, async () => {
        const tree = host.removed().find((t) => t.id === request.params.id);
        if (!tree) throw new TreeError("tree_not_found");
        confirmed(request, tree.name);
        await host.erase(tree.id);
        log(request, host.main, "tree_erased", { id: tree.id, name: tree.name });
        return { ok: true };
      }),
    );
  };

/**
 * Le propriétaire a le même compte dans tous ses arbres : ce qu'il change dans
 * l'un (mot de passe, double authentification, déconnexion) vaut pour les autres.
 */
export function shareOwnerAccount(app: FastifyInstance, host: TreeHost, config: ServerConfig): void {
  app.addHook("onSend", async (request, reply) => {
    if (request.method === "GET" || request.method === "HEAD" || reply.statusCode >= 400) return;
    const path = request.url.split("?")[0]!;
    const from = host.trees.find((t) => t.config === config);
    if (!from) return;
    // Une ancienne sauvegarde remise ramène un ancien mot de passe : celui du premier arbre fait foi.
    if (/^\/api\/backups\/[^/]+\/restore$/.test(path)) return host.shareCredentials(host.main, from);
    if (!path.startsWith("/api/auth/")) return;
    const others = host.trees.filter((t) => t !== from);
    for (const to of others) host.shareCredentials(from, to);
    if (path === "/api/auth/reset") {
      // Mot de passe oublié : personne n'est connecté, on reconnaît le propriétaire à son identifiant.
      const typed = (request.body as { username?: unknown } | undefined)?.username;
      const owner = findOwner(from.store.realDb);
      if (!owner || typeof typed !== "string" || typed.trim().toLowerCase() !== owner.username.toLowerCase()) return;
      for (const to of others.filter((t) => host.ownerId(t) === owner.id)) {
        deleteAllSessions(to.store.realDb, owner.id);
        if (wantsCut(request.body)) cutOtherAccess(to.store.realDb, owner.id);
      }
      return;
    }
    const user = request.user;
    if (user?.role !== "owner" || !request.session) return;
    for (const to of others.filter((t) => host.ownerId(t) === user.id)) {
      const db = to.store.realDb;
      if (path === "/api/auth/logout") deleteSession(db, request.session.id, user.id);
      else if (path === "/api/auth/password") {
        deleteAllSessions(db, user.id, request.session.id);
        if (wantsCut(request.body)) cutOtherAccess(db, user.id);
      }
      else if (path.startsWith("/api/auth/sessions/")) deleteSession(db, path.slice("/api/auth/sessions/".length), user.id);
    }
  });
}
