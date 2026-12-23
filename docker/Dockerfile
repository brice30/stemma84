# Image of the Stemma84 server, which also delivers the web app.
# Build from the repository root:  docker build -f docker/Dockerfile -t stemma84 .

# --- Stage 1: install everything and build the web app ----------------------
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/server/package.json apps/server/
COPY apps/mcp/package.json apps/mcp/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY . .
RUN npm run build --workspace @stemma84/web
# Reference catalogues (communes, given names, countries, occupations), built
# from public INSEE and La Poste files downloaded during the build.
# Small heap: the build must also succeed on NAS with little memory.
RUN NODE_OPTIONS=--max-old-space-size=192 npm run catalogues --workspace @stemma84/server
RUN npm prune --omit=dev
# sharp (traitement des images d'actes) est un module natif, livré compilé pour
# Alpine Intel et ARM : on vérifie ici qu'il se charge, plutôt que de découvrir
# sur le NAS qu'il faut se rabattre sur le JavaScript pur, bien plus gourmand.
RUN node -e "const s = require('sharp'); console.log('sharp', s.versions.sharp, 'libvips', s.versions.vips)"

# --- Stage 2: what actually runs --------------------------------------------
FROM node:24-alpine
# su-exec: lets the entrypoint drop root privileges (see docker/entrypoint.sh).
RUN apk add --no-cache su-exec
WORKDIR /app
# TZ : fuseau horaire de l'heure des sauvegardes et des journaux. Déjà rempli,
# il apparaît dans Container Manager et Portainer, où on peut le changer.
# STEMMA_PUBLIC_URL et STEMMA_TRUST_PROXY sont déclarées vides pour la même
# raison : elles s'affichent dans la liste des variables, prêtes à remplir quand
# le site est mis en ligne (adresse https publique, adresse du reverse proxy).
# Vides, elles ne changent rien (voir apps/server/src/config.ts).
ENV NODE_ENV=production \
    TZ=Europe/Paris \
    STEMMA_HOST=0.0.0.0 \
    STEMMA_PORT=8484 \
    STEMMA_DATA_DIR=/data \
    STEMMA_WEB_DIR=/app/apps/web/dist \
    STEMMA_PUBLIC_URL="" \
    STEMMA_TRUST_PROXY=""
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/packages/core ./packages/core
COPY --from=build /app/apps/server ./apps/server
# Outils MCP pour l'IA, publiés par le serveur à l'adresse /api/mcp.
COPY --from=build /app/apps/mcp ./apps/mcp
COPY --from=build /app/apps/web/dist ./apps/web/dist

# The database and the media files live in /data, backups in /backups
# (when STEMMA_BACKUP_DIR points there): mount volumes on them.
RUN mkdir -p /data /backups && chown node:node /data /backups
VOLUME /data
# Plain COPY then chmod: COPY --chmod needs BuildKit, which the Docker of
# some NAS (Synology Container Manager) does not use.
COPY docker/entrypoint.sh /usr/local/bin/stemma84-entrypoint
RUN chmod 755 /usr/local/bin/stemma84-entrypoint
EXPOSE 8484
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${STEMMA_PORT}/api/health" || exit 1
ENTRYPOINT ["stemma84-entrypoint"]
CMD ["node", "apps/server/src/index.ts"]
