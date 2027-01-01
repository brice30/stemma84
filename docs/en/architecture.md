# Architecture

*[Version française](../architecture.md)*

## Overview

```
            ┌──────────────────── Server (Docker on a NAS, Proxmox or VPS) ──────┐
 Browser    │  ┌────────────┐   ┌──────────────┐   ┌────────────────────────┐   │
 iPad  ─────┼─▶│ web        │──▶│  HTTP API    │──▶│ SQLite + media folder  │   │
 family     │  │ (React)    │   │  (Fastify)   │   │     (/data volume)     │   │
            │  └────────────┘   └──────┬───────┘   └────────────────────────┘   │
            └──────────────────────────┼───────────────────────────────────────┘
                                       │ synchronisation
            ┌──────────────────────────┼─────────── Windows application ────────┐
            │  web interface ──▶ same server, locally ──▶ copy of SQLite+media │
            └──────────────────────────────────────────────────────────────────┘
 Claude ──▶ MCP server ──▶ HTTP API
```

- **A single server code base.** It runs in Docker on the server, and the same code runs inside the Windows application, on a local copy of the data. This is what makes offline work possible without writing two applications.
- **A single port.** In production, the server also delivers the web interface: the reverse proxy has only one address to serve (port 8484 by default, can be changed).
- **The web interface** is the same everywhere: browser, iPad (can be installed like an app), Windows application.
- **The MCP server** turns the AI's requests into calls to the HTTP API. It never accesses the database directly. Its tools are in `apps/mcp`; the Stemma84 server publishes them itself at `/api/mcp`, protected by an access token: nothing to install separately. The AI's changes are only proposals, applied when the user accepts them; only its search log and the status of corrections are written at once. See [ai-mcp.md](ai-mcp.md).

## Components

| Folder | Role | Technologies |
|---|---|---|
| `packages/core` | Data model, pure business rules (media naming, reading and writing GEDCOM, Sosa calculations, consistency checks). No disk or network access, hence easy to test. | TypeScript |
| `apps/server` | HTTP API, database, media storage, accounts and rights, synchronisation. | Node.js 24, Fastify, SQLite built into Node (`node:sqlite`) |
| `apps/web` | User interface, in French and English (`i18n.ts`, `i18n-en.ts`: type checking fails if a text is not translated). | React, Vite |
| `desktop` | Windows application: embeds the server and the interface, works offline. Outside the npm workspaces. See [windows-app.md](windows-app.md). | Electron, electron-builder, esbuild |
| `apps/mcp` | MCP tools for the AI (reading the tree, proposals), published by the server at `/api/mcp`. | Official MCP SDK |

The reasons for these choices are in [decisions/0001-choix-techniques.md](../decisions/0001-choix-techniques.md) (in French).

## Data on disk

Everything that belongs to the user is in **a single folder** (`/data` in Docker):

```
data/
  stemma84.db            SQLite database
  media/                 files, filed by type then by department (see media-naming.md)
  import/                images dropped here, to attach to a source (by hand or by the AI)
  backups/               backups; incoming/: archives received, while they are read
  catalogues-pays.db     countries downloaded in Settings → Countries
  adresse.json           confirmed https address
  code-installation.txt  code asked for at first launch, erased once the account is created
  cache/images/          thumbnails and images ready to display, rebuilt when needed
  arbres/<id>/           another tree: its database, its media, its name (arbre.json)
  arbres-supprimes/      trees set aside, to put back or erase
```

Backing up this folder is enough to back up everything. `STEMMA_BACKUP_DIR` puts the backups elsewhere. Those of the other trees are in `arbres/<id>/`, inside the backups folder.

## Several trees

A single process serves all the trees, on a single port. `TreeHost` (`apps/server/src/trees/host.ts`) opens a full instance for each: configuration, database, backups, Fastify server. No request can therefore mix two trees.

- The main tree stays at the root (`/`), in the data folder itself: an existing installation does not change. The others are at `/arbres/<id>/`, interface and API included.
- Each tree has its own session cookie, accounts, tokens and synchronisation keys. Only the owner's account is copied from one tree to another (same username, same password, same two-factor authentication).
- Shared: downloaded countries and the image processing queue, to spare memory. Daily backups are staggered by 10 minutes per tree.
- A tree that does not open (damaged database) is reported and does not stop the others from starting.
- The `/api/trees` API is reserved for the owner of the main tree and refused to AI tokens.

## Access rights

- **Owner**: everything.
- **Editor**: edits the tree, does not manage accounts. They connect their AI only if the owner has allowed it.
- **Reader** (family), by account or share link: viewing only; they can write a message to the owner if allowed to. Living people and everything marked "private" are removed by the server, except what the owner chooses to show; the server answers from a copy of the database that does not contain these data (see [backups-and-security.md](backups-and-security.md#sharing-with-the-family) for the rule that decides who is living).

An editor's or reader's account, or a share link, can be **limited to one branch**: a person's ancestors, descendants or family. The rest of the tree is neither shown to them nor open to their changes, and their AI follows the same limit.

## Synchronisation (offline work)

The aim: work on the laptop without a connection, in an archive reading room, then find your changes on the server, and the other way round.

1. **Universal identifiers.** Each record gets a unique identifier (UUID) created by the device that creates it. Two offline devices therefore cannot create two records with the same number.
2. **Change log.** Each change is written to the `change_log` table with a hybrid logical clock (a precise date completed by a counter, which stays consistent even if a device's clock is slightly wrong).
3. **Exchange.** When reconnected, the application sends its changes since the last synchronisation and receives the server's.
4. **Conflicts.** If the same field was changed on both sides, the most recent change wins, **and the other is kept in a list of conflicts** the user can consult and restore. Nothing is lost silently.
5. **Deletions.** A deletion is a mark (`deleted_at`), so that it can be passed on to other devices.
6. **Media.** Files are transferred separately, identified by their SHA-256 fingerprint: a file already present is never sent again.

The iPad works connected to the server. The details (a laptop's key, order of the exchange, conflicts, new copy) are in [synchronisation.md](synchronisation.md).

## Related couples and multiple births

`apps/server/src/persons/related.ts` computes blood relationships, `births.ts` multiple births; the routes are in `routes/related.ts` (`/api/related/…`) and one of them, `/marks`, gives the screens all their marks.

- **Paths**: for each common ancestor, the pairs of lines that have only that ancestor in common. An ancestor of the common ancestors is therefore not counted again. Two spouses who are both ancestors form a single link.
- **Coefficient**: computed separately, by the recurrence of the kinship coefficient, exact even when links are very numerous; the list of links shown, however, is limited.
- **Loops in parentage** (data damaged by an import): the faulty link is ignored during the calculation.
- **Cache**: in memory, one per open database. After a write, parentage, unions and dates are compared with those of the previous calculation; only the people changed and their descendants are recomputed. A reader has their own database without the hidden people, hence their own cache: nothing shows of a link going through a hidden person.
- **Status**: only the user's decisions are saved (`multiple_births` table); what is detected never is.

## GEDCOM import

- Tags that are understood are converted into the model.
- Known Heredis tags are read (`_FNA` research state, `_RECH` research and research notes, `_CREA`…); tags not understood are kept as they are in the `gedcom_extras` table and written back on export.
- GEDCOM 7.0: a 7.0 file is brought to the 5.5.1 form before the import (`v7-read.ts`), and the export is converted to 7.0 at the end (`v7-write.ts`, from the standard's tables, `v7-schema.ts`). See [gedcom.md](gedcom.md).
- An archive (`.gdz`, `.zip`) is streamed to disk, into the backups' waiting folder, then read one file at a time (`apps/server/src/media/unzip.ts`). After the tree, the images are filed in several requests of a few seconds each, so that a proxy does not cut them off; the archive is erased at the end, or after two hours.
- The export (`packages/core/src/gedcom/export.ts`) writes GEDCOM in UTF-8. What GEDCOM does not provide for (labels of the record, record finished, Sosa; type, view, record number, nature and classification of a source) goes into a `_STEMMA` tag, read back by the import and ignored by other programs. Images of places are in `_LOC` records. Images are cited by their path in the media folder (`OBJE.FILE`), preceded by `media/` in the ZIP archive (streamed by `apps/server/src/media/zip.ts`). The Heredis tags read on import (`_CLS`, `_ULS`, `_ETI`, `PLAC._SUBMAP`, `EMAIL`) are written back as they were. A test checks that a file imported, exported then imported again gives the same tree.
- Heredis's GEDCOM does not contain the links to the media: **Attach a folder**, in the Media screen, reads the file names (repository, call number, view, record type, name) and proposes where each one goes; the user confirms.
