# Travailler avec Claude (serveur MCP)

Stemma84 n'embarque aucune intelligence artificielle et ne demande aucune clé d'API. Il publie un **serveur MCP** (Model Context Protocol, le protocole ouvert qui relie un assistant à des outils). Un assistant comme Claude s'y branche pour :

- lire l'arbre : chercher une personne, lire sa fiche, son ascendance et sa descendance, un lien de parenté, une chronologie, les sources et leurs transcriptions, les lieux, les recherches à faire, les corrections, le contrôle des données, le tableau de bord ;
- **proposer** des modifications : un événement trouvé dans un acte, une transcription, une recherche à faire, une correction… Rien ne change dans l'arbre tant que vous n'avez pas accepté la proposition dans Stemma84.

## 1. Créer un jeton

**Réglages → Accès de l'IA** (propriétaire) : donnez un nom au jeton (« Claude sur le PC du bureau ») et choisissez ce qu'il permet.

- **Lecture seule** : l'assistant lit l'arbre.
- **Lecture et propositions** : il peut aussi proposer des modifications.

Le jeton (il commence par `stemma84_`) n'est montré qu'une fois : copiez-le tout de suite. Créez un jeton par appareil ou par usage, et retirez-le quand il ne sert plus : il cesse aussitôt de marcher. La liste montre la dernière utilisation de chaque jeton.

Dans tous les cas, un jeton **ne modifie jamais rien directement** et n'atteint **que l'arbre** : ni les comptes, ni les sauvegardes, ni les autres jetons, ni les réglages de sécurité.

## 2. Brancher Claude

L'adresse du serveur MCP est celle de Stemma84 suivie de `/api/mcp`. Elle est rappelée sous la liste des jetons, par exemple `https://genealogie.example.org/api/mcp`, ou `http://192.168.1.20:8484/api/mcp` sur le réseau de la maison. L'ordinateur où tourne Claude doit pouvoir joindre cette adresse.

### Claude Code (application de bureau, onglet Code, ou terminal)

Dans un terminal, une seule fois (remplacez l'adresse et le jeton) :

```
claude mcp add --transport http stemma84 https://genealogie.example.org/api/mcp --header "Authorization: Bearer stemma84_votre_jeton"
```

### Claude Desktop (onglet Chat)

Claude Desktop passe par un petit relais, `mcp-remote`, qui demande que **Node.js** soit installé sur le PC (nodejs.org). Menu **Réglages → Développeur → Modifier la configuration**, puis ajoutez dans `claude_desktop_config.json` :

```json
{
  "mcpServers": {
    "stemma84": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://genealogie.example.org/api/mcp", "--header", "Authorization:${STEMMA84_AUTH}"],
      "env": { "STEMMA84_AUTH": "Bearer stemma84_votre_jeton" }
    }
  }
}
```

Redémarrez Claude Desktop : les outils de Stemma84 apparaissent dans la liste des connecteurs.

### claude.ai dans le navigateur

Les connecteurs personnalisés de claude.ai demandent une connexion OAuth, que Stemma84 ne propose pas encore. Utilisez Claude Code ou Claude Desktop.

## 3. Ce que l'on peut demander

- « Trouve Jean DUPONT né vers 1825 et résume sa vie. »
- « Quels ancêtres n'ont pas d'acte de naissance sourcé sur les 6 premières générations ? »
- « Voici la transcription de l'acte de décès (cote, vue) : propose les événements à ajouter. »
- « Relis le contrôle des données et propose des corrections. »

## 4. Accepter ou refuser les propositions

**Suivi → Propositions de l'IA** (le menu affiche le nombre de propositions en attente). Chaque proposition dit **ce qu'elle fait**, **pourquoi** (l'acte, la cote, la vue, le raisonnement), quel jeton l'a faite, et le détail des champs.

- **Accepter** applique la modification avec votre compte, exactement comme une saisie à la main : mêmes contrôles (une date illisible est refusée), modification versionnée et inscrite au journal.
- Si Stemma84 refuse la saisie, la proposition passe **« à revoir »** avec la raison : vous pouvez la réessayer (après avoir corrigé la fiche) ou la refuser.
- **Refuser** l'écarte ; elle reste visible dans « propositions déjà traitées ». L'assistant voit le sort de ses propositions et évite de les refaire.

Le propriétaire et les éditeurs peuvent accepter ou refuser. Les propositions ne suppriment jamais rien : seules les opérations de saisie courantes sont possibles (créer ou modifier une personne, un événement, une note, une source, une citation, une recherche, une correction, ajouter un parent, un conjoint ou un enfant).

## Ce qui part chez Anthropic

Ce que Claude lit dans votre arbre (fiches, sources, transcriptions) fait partie de la conversation et est donc envoyé à Anthropic, comme tout ce que vous tapez dans Claude. Le jeton agit au nom du propriétaire : il voit aussi **les personnes vivantes** et les données privées. Pour un usage où cela ne convient pas, ne branchez pas Claude, ou demandez-lui de ne travailler que sur une branche ancienne.

## Pour les développeurs

- Les outils sont dans [apps/mcp](../apps/mcp/src/index.ts) (paquet `@stemma84/mcp`, SDK MCP officiel). Ils n'accèdent jamais à la base : chaque outil appelle l'API HTTP avec le jeton de l'utilisateur.
- Le serveur les publie à `POST /api/mcp` ([routes/mcp.ts](../apps/server/src/routes/mcp.ts)), transport « Streamable HTTP » sans session, réponses JSON. Les appels internes passent par la même API (`app.inject`), donc par les mêmes contrôles que le navigateur.
- Un jeton ne peut faire que des lectures, plus `POST /api/mcp` ; un jeton « propositions » peut en plus `POST /api/proposals` ([auth/guard.ts](../apps/server/src/auth/guard.ts)).
- Une proposition est un appel de l'API mis en attente (table `proposals`, migration 011). Le serveur vérifie que la méthode et le chemin correspondent exactement à l'une des opérations prévues (`OPERATIONS` du paquet MCP), puis l'acceptation rejoue l'appel avec la session de la personne qui accepte ([routes/proposals.ts](../apps/server/src/routes/proposals.ts)).
