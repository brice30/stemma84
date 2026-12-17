# Contribuer à Stemma84

## Règle n° 1 : aucune donnée personnelle dans le dépôt

Le dépôt est public. **Aucun arbre réel, aucun nom de personne réelle, aucun acte, aucune image d'archives** ne doit y entrer, ni dans le code, ni dans les tests, ni dans la documentation, ni dans les messages de commit.

- Les exemples utilisent des noms inventés (DUPONT, MARTIN, LEFÈVRE…), des communes inventées (Villeneuve-Exemple, Saint-Fictif) et des adresses en `example.org`.
- Les fichiers de test sont dans `tests/fixtures/` et sont entièrement fictifs.
- Le `.gitignore` refuse par défaut les `.ged`, bases de données et dossiers de médias. Ne le contournez pas.

## Langues

- **Code, commentaires, noms de variables, messages de commit : en anglais**, pour que tout développeur puisse reprendre le projet.
- **Documentation utilisateur : en français** pour l'instant, une traduction anglaise viendra.
- **Textes de l'interface** : jamais écrits en dur, toujours via `t("clé")` (voir `apps/web/src/i18n.ts`).

## Commentaires

Chaque fichier commence par un commentaire qui dit à quoi il sert. Chaque fonction exportée a un commentaire qui dit ce qu'elle fait et, quand ce n'est pas évident, pourquoi elle le fait ainsi. On commente le *pourquoi*, pas ce que le code dit déjà.

## Organisation du dépôt

```
packages/core   modèle de données et logique pure (nommage des médias, GEDCOM…), sans dépendance
apps/server     API HTTP, base SQLite, stockage des médias ; sert aussi l'application web
apps/web        interface (React), utilisée dans le navigateur, sur iPad et dans l'application Windows
docker/         image Docker
docs/           documentation
tests/fixtures  données de test fictives
```

## Commandes

```
npm install          installe les dépendances
npm test             lance les tests
npm run typecheck    vérifie les types TypeScript
npm run dev:server   lance le serveur sur http://127.0.0.1:8484
npm run dev:web      lance l'interface sur http://127.0.0.1:5173
```

Node.js 24 ou plus récent est nécessaire. Il exécute directement les fichiers TypeScript du serveur, sans étape de compilation.

## Avant de proposer une modification

1. `npm test` et `npm run typecheck` passent.
2. Une fonction nouvelle a ses tests.
3. Un choix technique important est noté dans `docs/decisions/`.
4. Une migration de base de données publiée n'est jamais modifiée : on en ajoute une nouvelle.
