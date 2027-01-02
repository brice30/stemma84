# Contribuer à Stemma84

## Règle n° 1 : aucune donnée personnelle dans le dépôt

Le dépôt est public. **Aucun arbre réel, aucun nom de personne réelle, aucun acte, aucune image d'archives** ne doit y entrer, ni dans le code, ni dans les tests, ni dans la documentation, ni dans les messages de commit.

- Les exemples utilisent des noms inventés (DUPONT, MARTIN, LEFÈVRE…), des communes inventées (Villeneuve-Exemple, Saint-Fictif) et des adresses en `example.org`.
- Les fichiers de test sont dans `tests/fixtures/` et sont entièrement fictifs.
- Le `.gitignore` refuse par défaut les `.ged`, bases de données et dossiers de médias. Ne le contournez pas.

## Langues

- **Noms de variables, de fonctions et de fichiers de code : en anglais. Commentaires : en français.**
- **Documentation utilisateur : en français (`docs/`) et en anglais (`docs/en/`, `README.en.md`)**. Une modification se fait dans les deux ; `node scripts/wiki.mjs` signale une section présente dans une seule langue. Restent en français seulement : ce fichier, `docs/interface.md`, `docs/feuille-de-route.md`, `docs/decisions/` et les notes de version antérieures à 0.29.2.
- **Textes de l'interface** : jamais écrits en dur, toujours via `t("clé")` (voir `apps/web/src/i18n.ts`).

## Commentaires

Chaque fichier commence par un commentaire qui dit à quoi il sert. Chaque fonction exportée a un commentaire qui dit ce qu'elle fait et, quand ce n'est pas évident, pourquoi elle le fait ainsi. On commente le *pourquoi*, pas ce que le code dit déjà.

## Organisation du dépôt

```
packages/core   modèle de données et logique pure (nommage des médias, GEDCOM…), sans dépendance
apps/server     API HTTP, base SQLite, stockage des médias ; sert aussi l'application web
apps/web        interface (React), utilisée dans le navigateur, sur tablette et dans l'application Windows
apps/mcp        outils MCP pour l'IA, publiés par le serveur
desktop/        application Windows (Electron), à part des espaces de travail npm
docker/         image Docker
docs/           documentation (docs/en/ : en anglais)
scripts/        wiki, site de présentation, captures d'écran
tests/fixtures  données de test fictives
```

## Le wiki

Ses pages sont fabriquées par `scripts/wiki.mjs` : l'aide de l'application, les documents utiles de `docs/`, et `docs/wiki/` pour l'accueil, les premiers pas, les questions fréquentes (dans les deux langues). Les captures viennent de `docs/images/`. On corrige donc ici, jamais dans le wiki.

- **Correctif** (0.30.0 → 0.30.1) : le wiki ne change pas.
- **Nouvelle version 0.x** (0.29 → 0.30) : il est réécrit tout seul par `.github/workflows/wiki.yml`.
- **Version majeure** (0.x → 1.0) : avant de publier, tout relire et vérifier dans l'application, en français et en anglais : aide, documents, pages de `docs/wiki/`, et refaire les captures.

`node scripts/wiki.mjs <dossier>` fabrique les pages chez soi et signale les liens cassés et les captures manquantes. Une nouvelle page d'aide doit avoir la sienne (`SHOTS`, dans ce script).

## Les captures d'écran

Le README, la documentation, le wiki et le site emploient les mêmes images : `docs/images/fr/` et `docs/images/en/`. Elles sont prises toutes seules, sur une famille inventée et un serveur temporaire effacé à la fin. Jamais de capture d'un vrai arbre.

```
npm run build --workspace @stemma84/web
node scripts/captures/run.mjs              # toutes, environ 1 min 30
node scripts/captures/run.mjs fiche arbre  # celles dont le nom contient ces mots
```

Il faut Chrome (autre emplacement : variable `STEMMA_CHROME`). La liste est dans `scripts/captures/shots.mjs`, la famille dans `scripts/captures/family.mjs`.

## Le site de présentation

https://brice30.github.io/stemma84/ est fabriqué par `scripts/site.mjs` (textes dans les deux langues) et `site/style.css`, puis mis en ligne par `.github/workflows/site.yml` à chaque envoi qui le touche. Chez soi : `node scripts/site.mjs <dossier>`.

## Commandes

```
npm install          installe les dépendances
npm test             lance les tests
npm run typecheck    vérifie les types TypeScript
npm run dev:server   lance le serveur sur http://127.0.0.1:8484
npm run dev:web      lance l'interface sur http://127.0.0.1:5173
```

Node.js 24 ou plus récent est nécessaire. Il exécute directement les fichiers TypeScript du serveur, sans étape de compilation.

## Numéros de version

Un numéro s'écrit **MAJEUR.MINEUR.CORRECTIF** (par exemple 0.49.4). Le projet est encore en 0.x.

| Ce qui change | Numéro | Exemple |
|---|---|---|
| Un défaut corrigé, ou une petite amélioration d'un écran qui existe déjà | CORRECTIF | 0.49.3 → 0.49.4 |
| Une fonction vraiment nouvelle | MINEUR, et le correctif revient à 0 | 0.49.4 → 0.50.0 |
| Un très grand ensemble de nouveautés, décidé par le propriétaire du dépôt | MAJEUR | 0.x → 1.0.0 |

Dans le doute entre correctif et mineur : si l'on complète ce qui existe, c'est un correctif.

**Seul le propriétaire du dépôt change le numéro, au moment de publier.** Une pull request n'y touche pas, et n'ajoute pas de section aux notes de version : elle décrit dans son texte ce qui change pour l'utilisateur. Deux propositions en cours ne se disputent ainsi jamais le même numéro.

Pour le changer, le même numéro va dans les six `package.json` : la racine, `packages/core`, `apps/server`, `apps/web`, `apps/mcp` et `desktop`. Puis `npm install --package-lock-only --ignore-scripts`, à la racine et dans `desktop/`, met à jour les deux `package-lock.json`. Un numéro déjà publié ne ressert jamais.

## Publier une version

À chaque envoi sur `main`, l'onglet **Actions** de GitHub vérifie le code, puis publie l'image Docker et l'installateur Windows quand tout est vert (15 à 30 minutes). Chaque version a sa section `## x.y.z` dans `docs/notes-de-version.md` et `docs/en/release-notes.md`.

L'image part chez GitHub (`ghcr.io`) et, si c'est réglé, sur **Docker Hub**, celle que la documentation recommande sur un Synology (GitHub pour Linux et Portainer). À faire une seule fois par le propriétaire du dépôt :

1. Sur hub.docker.com, créer un jeton d'accès (**Account settings → Personal access tokens**, droits *Read & Write*).
2. Dans le dépôt GitHub, **Settings → Secrets and variables → Actions → New repository secret** : `DOCKERHUB_USERNAME` (le nom du compte) et `DOCKERHUB_TOKEN` (le jeton).

Fabriquer l'installateur Windows à la main : voir [docs/application-windows.md](docs/application-windows.md#fabriquer-linstallateur).

## Avant de proposer une modification

1. `npm test` et `npm run typecheck` passent.
2. Une fonction nouvelle a ses tests.
3. Un choix technique important est noté dans `docs/decisions/`.
4. Une migration de base de données publiée n'est jamais modifiée : on en ajoute une nouvelle.
5. Le numéro de version ne change pas (voir [Numéros de version](#numéros-de-version)).
6. La pull request ne traite qu'un sujet. Si elle règle une issue, sa description contient `Fixes #` suivi du numéro : l'issue se ferme à la fusion.
