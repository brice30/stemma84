/**
 * Builds the HTTP application. Kept separate from index.ts (which only starts
 * listening) so that tests can create an app on a temporary database.
 */
import { randomBytes } from "node:crypto";
import path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import type { ServerConfig } from "./config.ts";
import { requestDatabase, type Store } from "./db/store.ts";
import type { BackupService } from "./backup/service.ts";
import { registerGuard } from "./auth/guard.ts";
import { refreshSourceTitles } from "./sources/titles.ts";
import { transaction } from "./tree/write.ts";
import { splitStoredOccupations } from "./persons/occupations.ts";
import { correctionRoutes, researchRoutes } from "./routes/research.ts";
import { localFactRoutes } from "./routes/local-facts.ts";
import { aiSearchRoutes } from "./routes/ai-searches.ts";
import { searchLogRoutes } from "./routes/search-log.ts";
import { conclusionRoutes } from "./routes/conclusions.ts";
import { entourageRoutes } from "./routes/entourage.ts";
import { treeRoutes } from "./routes/tree.ts";
import { kinshipRoutes } from "./routes/kinship.ts";
import { compactRoutes } from "./routes/compact.ts";
import { dashboardRoutes } from "./routes/dashboard.ts";
import { checkRoutes } from "./routes/checks.ts";
import { storiesRoutes } from "./routes/stories.ts";
import { contributionRoutes } from "./routes/contributions.ts";
import { deedRoutes } from "./routes/deeds.ts";
import { storyRoutes } from "./routes/story.ts";
import { cleanupRoutes } from "./routes/cleanup.ts";
import { fullTreeRoutes } from "./routes/full-tree.ts";
import { relatedRoutes } from "./routes/related.ts";
import { Thumbnails } from "./media/thumbnails.ts";
import { mediaRoutes, portraitRoutes, renameSourceImages, repairViews, sourceImageRoutes, waitsForRefiling } from "./routes/media.ts";
import { convertedSummary, convertStoredImages } from "./media/convert-stored.ts";
import { mediaImportRoutes } from "./routes/media-import.ts";
import { ImageJobs } from "./media/image-jobs.ts";
import { registerSecurityHeaders } from "./security/headers.ts";
import { healthRoutes } from "./routes/health.ts";
import { authRoutes } from "./routes/auth.ts";
import { accountRoutes } from "./routes/accounts.ts";
import { tokenRoutes } from "./routes/tokens.ts";
import { mcpRoutes } from "./routes/mcp.ts";
import { oauthApiRoutes, oauthRoutes } from "./routes/oauth.ts";
import { proposalRoutes } from "./routes/proposals.ts";
import { actEntryRoutes } from "./routes/act-entry.ts";
import { censusRoutes } from "./routes/census.ts";
import { revisionRoutes } from "./routes/revisions.ts";
import { timelineRoutes } from "./routes/timeline.ts";
import { backupRoutes } from "./routes/backups.ts";
import { onlineRoutes } from "./routes/online.ts";
import { storageRoutes } from "./routes/storage.ts";
import { preferencesRoutes } from "./routes/preferences.ts";
import { gedcomRoutes } from "./routes/gedcom.ts";
import { personRoutes } from "./routes/persons.ts";
import { mergeRoutes } from "./routes/merge.ts";
import { eventRoutes, noteRoutes, participantRoutes, personEditRoutes, placeRoutes } from "./routes/edit.ts";
import { placeMapRoutes } from "./routes/places.ts";
import { placeImageRoutes } from "./media/place-images.ts";
import { dictionaryRoutes } from "./routes/dictionaries.ts";
import { familyRoutes, relativeRoutes } from "./routes/family.ts";
import { citationRoutes, repositoryRoutes, sourceRoutes } from "./routes/sources.ts";
import { treesRoutes, shareOwnerAccount } from "./routes/trees.ts";
import type { TreeHost } from "./trees/host.ts";
import { syncHubRoutes } from "./sync/hub.ts";
import { syncClientRoutes } from "./sync/client.ts";

export interface AppDependencies {
  config: ServerConfig;
  store: Store;
  backups: BackupService;
  /** Les autres arbres du serveur (trees/host.ts) ; absent : un seul arbre, sans écran pour en ajouter. */
  trees?: TreeHost;
  /** File des images, commune à tous les arbres : la machine n'en traite pas plus parce qu'il y a plus d'arbres. */
  images?: ImageJobs;
}

/**
 * Erreurs imprévues : le navigateur reçoit un code et une référence courte
 * ({ error: "internal", ref, cause }), jamais la pile d'appels. La même référence
 * est écrite dans le journal du serveur (Container Manager → Journal) avec le
 * détail, pour retrouver la ligne qui correspond au message vu à l'écran.
 * Les erreurs de requête (4xx de Fastify : JSON illisible, trop gros…) gardent leur code.
 */
function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: Error & { statusCode?: number; code?: string }, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) {
      return reply.code(status).send({ error: (error.code ?? `http_${status}`).toLowerCase() });
    }
    const ref = randomBytes(4).toString("hex");
    const cause = typeof error.code === "string" ? error.code : error.name;
    request.log.error({ ref, err: error }, `[${ref}] ${request.method} ${request.url.split("?")[0]} : ${cause} ${error.message}`);
    if (process.env.NODE_ENV === "test") console.error(`[${ref}]`, error);
    return reply.code(status).send({ error: "internal", ref, cause });
  });
}

/** Modifications étendues, qu'une sauvegarde précède (backup/service.ts, beforeChange). */
const BACKED_UP: Record<string, string> = {
  "/api/persons/:a/merge/:b": "avant une fusion",
  "/api/repositories/:id/merge": "avant une fusion",
  "/api/sources/:id/delete-duplicate": "avant une fusion",
  "/api/dictionaries/given-names/rename": "avant un remplacement",
  "/api/dictionaries/occupations/rename": "avant un remplacement",
  "/api/places/:id/replace": "avant un remplacement",
  "/api/places/:id/subdivisions/replace": "avant un remplacement",
  "/api/places/remove-unused": "avant une suppression en masse",
  "/api/media/delete": "avant une suppression en masse",
  "/api/cleanup/delete": "avant une suppression en masse",
  "/api/cleanup/events": "avant une fusion",
  "/api/research/purge": "avant une suppression en masse",
  "/api/research/delete": "avant une suppression en masse",
  "/api/corrections/purge": "avant une suppression en masse",
};

export async function buildApp({ config, store, backups, trees, images: sharedImages }: AppDependencies): Promise<FastifyInstance> {
  // Titres standard des sources : rattrape les bases d'avant cette règle (sans effet ensuite).
  transaction(store.db, () => refreshSourceTitles(store.db));
  // Noms des images d'actes : suivent ce que montre leur source (rattrape aussi les anciens noms).
  const renameImages = (ids?: Set<string>) => {
    // Aperçu d'une proposition (essai à blanc sur une copie de la base) : rien à renommer.
    if (requestDatabase.getStore()) return;
    try {
      renameSourceImages(store.realDb, config.mediaDir, ids);
    } catch {
      // Un renommage raté ne doit empêcher ni le démarrage ni une modification déjà enregistrée.
    }
  };
  store.onSourcesChanged = renameImages;
  // TIFF et BMP rangés avant la conversion au classement : convertis en JPEG (pas dans l'application Windows,
  // qui les reçoit par la synchronisation). Le renommage qui suit donne aux pages leur nom.
  if (!config.desktop) {
    try {
      const result = convertStoredImages(store.realDb, config.mediaDir);
      if ((result.converted || result.failed) && process.env.NODE_ENV !== "test") console.info(convertedSummary(result));
    } catch {
      // Une conversion ratée ne doit pas empêcher le démarrage.
    }
    try {
      const repaired = repairViews(store.realDb);
      if (repaired && process.env.NODE_ENV !== "test") console.info(`Vues corrigées (la cote avait été prise pour la vue) : ${repaired}`);
    } catch {
      // Une réparation ratée non plus.
    }
    try {
      const split = splitStoredOccupations(store.realDb);
      if (split && process.env.NODE_ENV !== "test") console.info(`Professions séparées (plusieurs métiers en un) : ${split}`);
    } catch {
      // Même chose.
    }
  }
  // Des images encore rangées à l'ancienne façon (naissances/AD30/) : rien ne bouge sans l'accord du
  // propriétaire, qui voit d'abord ce qui va changer (écran Médias, GET /api/media/refile).
  if (!waitsForRefiling(store.realDb, config.mediaDir)) renameImages();
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    // Behind a reverse proxy, the visitor's address and the protocol (https)
    // come from X-Forwarded-* headers, trusted only from the declared proxy,
    // or from the one the owner confirmed (online.ts), which may change while running.
    trustProxy: config.trustProxy ?? ((address: string) => config.online.trusts(address)),
  });

  registerSecurityHeaders(app);
  registerGuard(app, store, config);
  registerErrorHandler(app);
  app.addHook("preHandler", async (request) => {
    const reason = request.method === "POST" ? BACKED_UP[request.routeOptions.url ?? ""] : undefined;
    // Ni pour un simple décompte, ni pour l'aperçu d'une proposition (essai sur une copie).
    if (!reason || (request.body as { dryRun?: unknown } | null)?.dryRun === true || requestDatabase.getStore()) return;
    const { user } = request;
    if (user?.role === "owner" || user?.role === "editor") await backups.beforeChange(reason, { userId: user.id, username: user.username });
  });

  // Every API route lives under /api, so that the web app can use all other paths.
  await app.register(healthRoutes(store), { prefix: "/api" });
  await app.register(authRoutes(store, config), { prefix: "/api/auth" });
  await app.register(accountRoutes(store), { prefix: "/api/accounts" });
  await app.register(onlineRoutes(store, config), { prefix: "/api/online" });
  await app.register(tokenRoutes(store), { prefix: "/api/tokens" });
  await app.register(mcpRoutes(store, config), { prefix: "/api/mcp" });
  // Connecteurs de Claude (OAuth) : découverte et jetons à la racine, accord dans l'application.
  await app.register(oauthRoutes(store, config));
  await app.register(oauthApiRoutes(store, config), { prefix: "/api/oauth" });
  await app.register(proposalRoutes(store), { prefix: "/api/proposals" });
  await app.register(revisionRoutes(store), { prefix: "/api/revisions" });
  await app.register(timelineRoutes(store), { prefix: "/api/timeline" });
  await app.register(backupRoutes(backups), { prefix: "/api/backups" });
  await app.register(storageRoutes(() => trees?.main.config ?? config), { prefix: "/api/storage" });
  await app.register(preferencesRoutes(store), { prefix: "/api/preferences" });
  await app.register(personRoutes(store), { prefix: "/api/persons" });
  await app.register(personEditRoutes(store), { prefix: "/api/persons" });
  await app.register(relativeRoutes(store), { prefix: "/api/persons" });
  await app.register(mergeRoutes(store), { prefix: "/api/persons" });
  await app.register(familyRoutes(store), { prefix: "/api/families" });
  await app.register(eventRoutes(store), { prefix: "/api/events" });
  await app.register(participantRoutes(store), { prefix: "/api/participants" });
  await app.register(sourceRoutes(store), { prefix: "/api/sources" });
  await app.register(repositoryRoutes(store), { prefix: "/api/repositories" });
  await app.register(dictionaryRoutes(store), { prefix: "/api/dictionaries" });
  await app.register(citationRoutes(store), { prefix: "/api/citations" });
  await app.register(noteRoutes(store), { prefix: "/api/notes" });
  await app.register(placeRoutes(store), { prefix: "/api/places" });
  await app.register(placeMapRoutes(store, undefined, config.sharedDir), { prefix: "/api/places" });
  await app.register(portraitRoutes(store, config.mediaDir), { prefix: "/api/persons" });
  // Une image à la fois, dans un processus à part, avec un cache sur disque (media/image-jobs.ts).
  const images = sharedImages ?? new ImageJobs({ cacheDir: path.join(config.sharedDir, "cache", "images"), cacheMb: config.imageCacheMb });
  if (!sharedImages) app.addHook("onClose", async () => images.close());
  if (process.env.NODE_ENV !== "test" && !config.basePath) {
    const c = images.capacity;
    app.log.info(`Images : ${c.memoryMb} Mo de mémoire (${c.memorySource === "container" ? "limite du conteneur" : c.memorySource === "setting" ? "STEMMA_IMAGE_MEMORY_MB" : "machine"}), ${c.cpus} cœur(s) ; moteur ${c.engine}, ${images.slots} image(s) à la fois, ${c.maxMegapixels} millions de pixels au plus.`);
  }
  await app.register(gedcomRoutes(store, backups, config.mediaDir, images), { prefix: "/api/gedcom" });
  await app.register(mediaImportRoutes(store, config.mediaDir, config.importDir, images), { prefix: "/api/media/import" });
  const thumbnails = new Thumbnails({ cacheDir: path.join(config.dataDir, "cache", "vignettes"), mediaDir: config.mediaDir, images });
  app.addHook("onClose", async () => thumbnails.close());
  // Sans sharp, chaque image demande un décodage complet : trop lourd pour tout préparer d'avance.
  if (process.env.NODE_ENV !== "test" && images.capacity.engine === "sharp") thumbnails.fillInBackground(() => store.realDb);
  await app.register(mediaRoutes(store, config.mediaDir, images, thumbnails), { prefix: "/api/media" });
  await app.register(placeImageRoutes(store, config.mediaDir, images), { prefix: "/api/places" });
  await app.register(cleanupRoutes(store, config.mediaDir), { prefix: "/api/cleanup" });
  await app.register(sourceImageRoutes(store, config.mediaDir, images), { prefix: "/api/sources" });
  await app.register(actEntryRoutes(store, config.mediaDir, config.importDir, images), { prefix: "/api/act-entry" });
  await app.register(censusRoutes(store, config.mediaDir, config.importDir, images), { prefix: "/api/census" });
  await app.register(researchRoutes(store, backups), { prefix: "/api/research" });
  await app.register(correctionRoutes(store), { prefix: "/api/corrections" });
  await app.register(searchLogRoutes(store), { prefix: "/api/search-log" });
  await app.register(aiSearchRoutes(store), { prefix: "/api/ai-searches" });
  await app.register(localFactRoutes(store), { prefix: "/api/local-facts" });
  await app.register(conclusionRoutes(store), { prefix: "/api/conclusions" });
  await app.register(deedRoutes(store), { prefix: "/api/deeds" });
  await app.register(contributionRoutes(store), { prefix: "/api/contributions" });
  await app.register(entourageRoutes(store), { prefix: "/api/entourage" });
  await app.register(treeRoutes(store), { prefix: "/api/tree" });
  await app.register(kinshipRoutes(store), { prefix: "/api/tree" });
  await app.register(compactRoutes(store), { prefix: "/api/tree" });
  await app.register(fullTreeRoutes(store), { prefix: "/api/tree" });
  await app.register(relatedRoutes(store), { prefix: "/api/related" });
  await app.register(dashboardRoutes(store, backups), { prefix: "/api/dashboard" });
  await app.register(checkRoutes(store), { prefix: "/api/checks" });
  await app.register(storyRoutes(store), { prefix: "/api/story" });
  await app.register(storiesRoutes(store), { prefix: "/api/stories" });
  await app.register(syncHubRoutes(store, config.mediaDir), { prefix: "/api/sync" });
  // Application Windows : relier le portable au serveur et synchroniser (sync/client.ts).
  if (config.desktop) await app.register(syncClientRoutes(store, config, backups), { prefix: "/api/desktop" });

  if (trees) {
    await app.register(treesRoutes(trees, config), { prefix: "/api/trees" });
    shareOwnerAccount(app, trees, config);
  }

  if (config.webDir) {
    // Production: the same server delivers the web app, so only one port is
    // needed behind the reverse proxy.
    await app.register(fastifyStatic, { root: config.webDir });
    // Unknown non-API paths go to the web app (client-side routing).
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith("/api/")) {
        return reply.code(404).send({ error: "not_found" });
      }
      return reply.sendFile("index.html", path.resolve(config.webDir!));
    });
  }

  return app;
}
