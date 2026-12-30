# Synchronisation (offline work)

*[Version française](../synchronisation.md)*

The aim: take the tree away on a Windows laptop, work on it without a connection (in an archive reading room, for instance), then send the changes back to the server and receive those made on the server in the meantime.

- The **server** (the NAS, or the online instance) is the reference.
- The **laptop** uses the [Windows application](windows-app.md), which runs the same server on a full copy of the tree and all the images.
- One laptop per tree is what was planned for. Several also work, since each one exchanges with the server, but that is not the main purpose.

## Linking a laptop

**Application installed as "Linked to my server"**: the server's address and your usual sign-in are enough, and the exchanges then happen by themselves (see [windows-app.md](windows-app.md), "Working linked to the server"). The application signs in to the server once, creates there the key described below, then closes that session; the password is not kept in clear text. At each exchange, the server gives this PC the name and password fingerprint of the account that linked it, never those of other accounts nor two-factor authentication: the copy thus opens with the same sign-in.

![Settings → Synchronisation](../images/en/synchroniser.webp)

The same form exists in **On this PC only** mode, in Settings → Synchronisation; the PC's account then stays separate and the exchange is started by hand. You can also link with a key:

1. On the **server**, the owner opens Settings → Synchronisation → **Laptops**, names the laptop and clicks **Add a laptop**.
2. The server shows a **key** (`stemma84sync_…`), only once. It keeps only its fingerprint (SHA-256).
3. In the **Windows application**, open Settings → Synchronisation → **Link with a key**, paste the server's address and the key, then click **Link and copy the tree**.
4. The laptop first backs up its own tree. It then replaces it with the server's, and downloads all the images, checking the fingerprint of each one.

The key only allows synchronisation: it gives access to the copy of the tree, the exchange of changes and the download of images. It gives access neither to accounts, nor to backups, nor to settings. The server refuses it at any other address (`sync_key_only`). It acts on behalf of the account that created it, which must be allowed to edit the tree. **Remove**, next to the laptop in the list, cancels the key at once.

**Several trees**: each is linked separately, with its own key. The address to paste is the one shown with the key, for example `https://genealogy.example.org/arbres/cousins`. On the laptop, first create an empty tree in **Settings → Trees**, open it, then link it: the open tree is the one that is replaced.

## Synchronising

The **Synchronise** button is in Settings → Synchronisation and in the application's left bar, with the number of changes to send. It does, in order:

1. **Sending.** The laptop sends its changes since the last exchange (`POST /api/sync/push`), read from its `change_log`. Each changed field goes with its version.
2. **Images from the laptop.** The server replies with the list of images it is missing, including those of an earlier exchange that was cut off. The laptop sends them (`POST /api/sync/media/:id`), and the server checks the fingerprint of each one.
3. **Receiving.** The laptop receives the server's changes since the last exchange (`GET /api/sync/changes`), without those it has just sent.
4. **Images from the server.** The laptop downloads the images it is missing.

An image that did not get through (connection lost, file missing) is asked for again at the next synchronisation.

## Versions and conflicts

Each change is recorded in `change_log` with a **version**: a hybrid logical clock (`date-counter-device`). It stays in order even if a device's clock is slightly wrong. The server's device name is `server`, each laptop has its own (`desktop-…`).

The comparison is made **field by field**: if the laptop corrected a date and the server a place of the same event, both changes are kept.

If **the same field** was changed on both sides between two exchanges, the most recent version wins. **The other value is not lost**: it is stored in the `sync_conflicts` table, which you review on the server, in Settings → Synchronisation → **Conflicts**.

- **Restore** puts the value set aside back in place of the one kept. The laptop receives it at the next exchange.
- **Keep** closes the conflict without changing anything.

Fields that belong together form a single conflict. For example, a date is saved both as typed and in a form used for sorting, and these two fields make one conflict.

A deletion is a mark (`deleted_at`): it is passed on like a change. If you restore a value on a deleted record, the record reappears, with what had been deleted together with it.

If a record is deleted on one side and changed or completed on the other between two exchanges, the deletion wins, but it is listed in **Conflicts**: **Restore** puts the record back.

What a laptop sends makes one change in the server's history (Follow-up → Change history), which can be undone like the others. Those received before version 0.39.1 cannot be undone: their previous values were not kept.

A laptop less up to date than the server leaves aside the information it does not know yet. After its update, it asks for the whole tree again, once.

## When the tree must be copied again

Some operations replace the whole tree without going through the log:
- **restoring a backup**;
- **importing a GEDCOM file**;
- on the laptop's side, a restore made in the application.

Each one changes the tree's **epoch**, an identifier stored in `sync_meta`. If the server's epoch has changed, the server refuses the exchange (`409 epoch_changed`). The laptop then offers to **Copy the server's tree again**. Changes not sent yet would be lost, so the laptop is backed up first.

## What is synchronised

- **Synchronised:** people, names, couples and children, events and participants, places, repositories, sources, citations, notes, images and their links, research, corrections, dictionaries, surname variants, local history events, saved stories, detailed notarial deeds, preserved GEDCOM tags. The tree's preferences follow too, from the server to the laptop.
- **Not synchronised:** accounts, access tokens, share links, family messages, backups and the activity log. Each device keeps its own. On the laptop, you sign in with the local account created at first launch or, in linked mode, with the server's.

## Tables

| Table | Role |
|---|---|
| `change_log` | Log of each change (table, record, fields, version, device). |
| `sync_meta` | Epoch of the tree; on the laptop: linked server, key, positions in the logs, date of the last exchange. |
| `sync_devices` | On the server: linked laptops, fingerprint of their key, last exchange, removal date. |
| `sync_conflicts` | On the server: values set aside, to restore or keep. |

## Addresses

All these addresses start with `/api/sync` on the server. The Windows application has its own under `/api/desktop/sync`, for its Settings screen.

| Address | Role |
|---|---|
| `GET /snapshot` | Full copy of the tree (first copy, new copy). |
| `GET /changes?since=&epoch=` | Changes on the server since a position. |
| `POST /push` | Changes from the laptop; reply: conflicts, missing images. |
| `GET` / `POST /media/:id` | One image, in base64, with its fingerprint. |
| `GET` / `POST /devices`, `DELETE /devices/:id` | Laptops (owner, not with a key). |
| `GET /conflicts`, `POST /conflicts/:id/restore` or `/keep` | Conflicts. |

The code is in `apps/server/src/sync/`:
- `hub.ts`: the server side;
- `client.ts`: the laptop side;
- `common.ts`: both.

The end-to-end tests (copy, exchange both ways, conflict, restore, removed key, replaced tree) are in `apps/server/test/sync.test.ts`.
