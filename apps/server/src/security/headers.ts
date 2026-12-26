/**
 * Security headers added to every response.
 *
 * - Content-Security-Policy: the page may only load its own scripts and
 *   styles (and map tiles from OpenStreetMap and the IGN), which blocks most injected-script attacks; it cannot be shown
 *   inside another site's frame (clickjacking).
 * - HSTS, only when the request came over HTTPS (through the reverse proxy):
 *   browsers will then refuse plain HTTP for this site.
 * - API answers are never cached: they may contain private data. Images only
 *   may be kept by the browser, which must ask again before each use.
 */
import type { FastifyInstance } from "fastify";

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  // Fonds de carte de l'écran Lieux : OpenStreetMap et IGN (Géoplateforme).
  "img-src 'self' data: blob: https://tile.openstreetmap.org https://data.geopf.fr",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

/** Gardé par le navigateur, mais jamais montré sans repasser par le serveur (avec une ETag). */
export const REVALIDATED = "private, no-cache";

export function registerSecurityHeaders(app: FastifyInstance): void {
  app.addHook("onSend", async (request, reply) => {
    reply.header("Content-Security-Policy", CSP);
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "same-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    reply.header("Cross-Origin-Opener-Policy", "same-origin");
    if (request.protocol === "https") {
      reply.header("Strict-Transport-Security", "max-age=31536000");
    }
    // Une route peut demander « no-cache » : le navigateur garde l'image, mais redemande au serveur
    // (qui vérifie la session) avant chaque emploi. Images et vignettes seulement (routes/media.ts).
    if (request.url.startsWith("/api/") && reply.getHeader("Cache-Control") !== REVALIDATED) reply.header("Cache-Control", "no-store");
  });
}
