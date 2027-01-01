# 0001. Choix techniques de départ

Date : 2026-12-17. Statut : adopté.

## Contexte

- Un serveur auto-hébergé (Synology en premier, mais aussi Proxmox ou un serveur loué), accessible de l'extérieur derrière un reverse proxy.
- Un travail hors ligne sur PC Windows, synchronisé ensuite.
- Un usage sur iPad.
- Un code public, repris facilement par d'autres développeurs.

## Décisions

1. **TypeScript partout** (serveur, interface, logique commune). Un seul langage, très répandu, et les règles métier écrites une seule fois dans `packages/core`.
2. **Node.js 24**, qui exécute directement le TypeScript : pas d'étape de compilation pour le serveur.
3. **SQLite via `node:sqlite`**, intégré à Node. Aucune base de données séparée à installer, aucun module natif à compiler, un fichier unique facile à sauvegarder. Largement suffisant pour quelques milliers ou dizaines de milliers de personnes.
4. **Fastify** pour l'API HTTP : léger, rapide, bien documenté.
5. **React + Vite** pour l'interface : l'écosystème le plus courant, utilisable dans le navigateur, sur iPad et dans Electron.
6. **Docker** comme mode d'installation principal : il fonctionne sur Synology (Container Manager), Proxmox (VM ou conteneur LXC avec Docker) et tout serveur Linux. Un hébergement web mutualisé qui ne fait que du PHP ne convient pas.
7. **Electron** pour l'application Windows (phase 3), plutôt que Tauri : Electron embarque Node.js, donc le même serveur peut tourner en local sans être réécrit. Le prix est une application plus lourde (environ 100 Mo), acceptable ici.
8. **Noms dans le code en anglais, commentaires en français** (révisé le 17/12/2026 pour que le propriétaire du projet puisse lire les explications), documentation utilisateur en français, interface traduisible dès le départ. Les commentaires anciens encore en anglais sont traduits au fil des modifications. *(Depuis, l'interface et la documentation utilisateur existent en français et en anglais.)*

## Conséquences

- `node:sqlite` est récent ; s'il posait problème, le passage à `better-sqlite3` ne toucherait que `apps/server/src/db/`.
- La synchronisation impose des identifiants UUID et des suppressions par marquage dans toutes les tables dès maintenant.
