#!/bin/sh
# Starts the Stemma84 server inside the container.
#
# Docker creates missing bind-mounted folders (./data, ./sauvegardes) as root,
# and some NAS give them owners the container does not know. The server runs
# as the unprivileged "node" user, so when the container starts as root we
# first give the data and backup folders to that user, then drop privileges.
# Started with `user:` set in docker-compose.yml, it simply runs the server.
set -e

# Dossier /backups monté (dossier du NAS ou de la machine) et rien d'autre de
# demandé : les sauvegardes y vont, sans variable à régler. Sinon elles restent
# dans le dossier de données (<données>/backups), qui est toujours conservé.
if [ -z "$STEMMA_BACKUP_DIR" ] && grep -q " /backups " /proc/self/mountinfo 2>/dev/null; then
  export STEMMA_BACKUP_DIR=/backups
fi

if [ "$(id -u)" = "0" ]; then
  for dir in "$STEMMA_DATA_DIR" "${STEMMA_BACKUP_DIR:-$STEMMA_DATA_DIR/backups}"; do
    mkdir -p "$dir"
    # Only when needed: chown on thousands of media files takes time.
    if [ "$(stat -c %u "$dir")" != "$(id -u node)" ]; then
      chown -R node:node "$dir"
    fi
  done
  # Dossier d'import (images d'actes que l'IA propose de rattacher) : l'utilisateur
  # y copie ses fichiers depuis le NAS, le serveur les en retire une fois rangés.
  # Ouvert en écriture à tous, sans toucher aux fichiers qu'il contient.
  mkdir -p "$STEMMA_DATA_DIR/import"
  chown node:node "$STEMMA_DATA_DIR/import"
  chmod 0777 "$STEMMA_DATA_DIR/import"
  exec su-exec node "$@"
fi

exec "$@"
