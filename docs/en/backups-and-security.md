# Backups and access security

*[Version française](../sauvegarde-et-securite.md)*

A tree represents years of research: it must never be lost. It also holds data about living people, which only those you choose should see.

> Before opening the server to the Internet, open it over https and confirm its address in the banner that appears (or declare the reverse proxy, `STEMMA_TRUST_PROXY`): two-factor authentication then becomes mandatory for the owner.

## Backups

![Settings → Backups](../images/en/sauvegardes.webp)

### Automatic

- **Every day**, at a time you can set (3 a.m. by default), the server makes a full, consistent copy of the database, even while it is in use (SQLite's `VACUUM INTO` command, which does not block work).
- **Media** are backed up at the same time, incrementally: only new or changed files are copied, recognised by their SHA-256 fingerprint. The copies already stored are read again; a damaged one is redone, and reported as a warning on the backup.
- **Full or light**: the **Full backup** switch (**Settings → Backups**, on at first, separate for each tree) can be turned off so that images are no longer kept twice. The original then serves as the copy: it is read back every night, and set aside in the backups if it is erased or replaced from Stemma84. In return, the backup folder no longer contains the images: a failure of the data disk, or a file erased by hand, can only be recovered from a downloaded full backup. If Hyper Backup or another tool copies your backups out of the house, it must then copy the data folder too.
- **Before each risky operation**, a copy is made automatically: GEDCOM import, merging people or sources, replacing in a dictionary, bulk deletion, restore. For merges, replacements and bulk deletions, which can also be undone in the history, a backup less than an hour old is enough; if it fails, the operation still goes ahead and the alert banner appears.
- **Before an application update**, the database alone is copied, without the images, to `avant-mise-a-jour` in the data folder. The last 3 copies are kept. They are not in the list of backups: you put them back by hand (see [installation.md](installation.md#going-back-to-the-previous-version)).
- **Retention**: 7 daily, 4 weekly and 12 monthly backups (can be changed), the last 10 made before an operation and the last 3 made before a restore. The oldest are erased automatically. Those made on request and imported archives stay.
- **Lock**: a locked backup (**Settings → Backups**, "Lock") is never erased automatically, and must be unlocked before it can be deleted. It does not take the place of any other.
- **Disk space**: **Settings → Disk space** shows the free space, in GB and as a percentage, on the data disk and on the backup disk if it is a different one. A banner warns the owner: orange below 10% and 50 GB free, red below 5% and 10 GB.
- **The destination folder can be set** (`STEMMA_BACKUP_DIR`), preferably on another disk than the data. On a Synology, Hyper Backup can then send this folder out of the house: a backup that stays in the same device protects neither against theft nor against fire.
- **Checking**: each backup is read back and verified after being written. A failure is shown in the application (alert banner), not only in a log; if no backup has succeeded for more than 48 hours, the alert stays visible.

### On request

- **Back up now**, in **Settings → Backups**.
- **Download a full backup**: a `.tar` archive (readable by 7-Zip, Windows, macOS and Linux, with no size limit) containing the database, the media under their usual names, a manifest with the fingerprint of each file and instructions. It can be **encrypted with a password** of at least 12 characters (AES-256-GCM, `.tar.chiffre` file), useful for keeping it on a USB stick or a cloud; it is decrypted with `npm run decrypt-backup -w @stemma84/server -- <file>`.
- **Reminder**: the home page suggests that the owner download a full backup when the last one is more than a month old (or 3 months, or never: **Remind me on the home page**). Only a completed download counts.
- **GEDCOM export** at any time: it is not a full backup (it does not hold everything Stemma84 knows), but it is a copy that all genealogy programs can read.

### Restoring

- From the application (owner only): list of backups with date, size and number of people, then **Restore**.
- Before restoring, the current state is itself backed up: a restore can always be undone.
- **A downloaded archive** (from this server or another one: new NAS, move to a rented server) is restored from the application: **Settings → Backups → Import an archive**. The file is sent (progress bar, no size limit on Stemma84's side), decrypted with its password if needed, then **checked**: each file must match the fingerprint noted in the archive, and the database must be fully readable and not come from a later version of Stemma84. The archive then appears in the list ("imported archive") **without changing anything in the tree**; you then use **Restore**, as for the others, which backs up the current state first. Imported archives are kept like backups made on request.
- **Damaged images**: an image whose copy is damaged or missing does not prevent the restore. It is taken from the current media if it is still there; otherwise the application names it. Only a damaged database makes the restore refused, without changing anything.
- **Accounts and access**: a backup of the same tree does not touch accounts, passwords, share links, the access of the AI and laptops, or family messages: what has been removed since does not come back. The archive of **another** tree or another server (new NAS) brings its own: you sign in with those that were valid when it was made (the application reminds you before restoring). One exception: an archive from a PC without a password keeps the username and password of the server it is restored on.
- Behind a reverse proxy, a large archive may exceed the upload size it allows (`client_max_body_size` in Nginx, for example): increase it, or restore by hand: with the server stopped, replace `stemma84.db` and the `media` folder with those of the archive (instructions in the archive).
- An upload that was not imported stays in the `incoming` folder of the backups. If it is more than two hours old, it is erased when the next upload starts.
- Media missing from the restored backup are never erased: they are moved to a `media-retires-<date>` folder.
- **Restore test**: the **Check** button verifies that a backup can be fully read, without replacing anything.

### Several trees

Each tree has its own backups, in `arbres/<name>` of the backup folder, and is restored without touching the others. The main tree's backup does not contain the other trees: to download an archive of each, open it, then go to **Settings → Backups**. A deleted tree is set aside, and its backups remain even after **Erase for good**.

### Offline Windows application

The laptop's local copy is itself backed up on the laptop, and the server keeps the history of the synchronised changes: losing a laptop only loses what was never synchronised.

## Access security

### Accounts

![Settings → Accounts and sharing](../images/en/comptes.webp)

- **At first launch**, the application asks you to create the owner account. There is **no default password**.
- **Roles**: owner (everything, including settings, accounts and backups), editor (data entry), reader (viewing). An editor sees living people and private data. GEDCOM import and export are for the owner only.
- **Passwords**: 12 characters minimum, never stored in plain text (salted `scrypt` hash), compared in constant time.
- **Two-factor authentication (TOTP)** with an app such as Google Authenticator or the one built into your password manager; strongly recommended. It is required for the owner once the site's address is confirmed in the banner, `STEMMA_TRUST_PROXY` or an https address in `STEMMA_PUBLIC_URL` is filled in, or `STEMMA_REQUIRE_2FA` is `true`. Ten backup codes are given when you turn it on.
- **Other people's accounts**: the owner creates them in **Settings → Accounts and sharing**, with the editor or reader role. The server gives a **temporary password**, shown only once, which the person must change at their first sign-in. The owner can change the role, disable the account (its devices are signed out at once), enable it again or delete it. There is only one owner, who cannot be changed from this screen.
- **Access limited to one branch**: an account or a link can open a single branch. The server then answers from a copy of the tree reduced to that branch: the rest is never sent. Changes are checked three times: only data entry operations are open; no identifier sent may point to anything outside the branch; and before saving, every changed row is read again, a single deviation cancelling everything. Linking two people cannot open another part of the tree. Synchronisation, which copies the whole tree, is closed to these accounts.
- **Forgotten password**: nothing is sent by email (there is no mail server to set up); the owner gives the member a new temporary password (**New password** button), and the owner changes their own with a command on the server (see [installation.md](installation.md#lost-password)). Simpler: anyone can create a **recovery key** beforehand (**Settings → Security**), shown only once and stored as a hash. It lets you choose a new password on the sign-in screen, once; all devices are then signed out, the phone code is still asked for, and failed attempts are slowed down like those of the sign-in.
- **Windows application alone on a PC**: no password, the Windows session protects the tree. The application's window opens with a secret that changes at each launch; a browser or another program does not get in through the same address. An archive made on this PC and restored on a server keeps the server's username and password.
- **Changing your password** signs out the other devices, but not the AI or the linked laptops, which do not use the password. If you fear a stranger got in, tick **Also cut the AI's access and the linked laptops**: they are removed in all your trees. Synchronise your laptops first; you will have to link them again, and reconnect Claude. The same box is offered with the recovery key. When the owner gives a member a new password, the AI that member connected is cut automatically.
- **Several trees**: accounts and share links exist only in the tree where they were created. Only the owner's account is the same everywhere; changing its password or signing out applies everywhere at once.

### Signing in

![Settings → Security](../images/en/securite.webp)

- **Sessions** use `HttpOnly`, `SameSite=Strict` cookies, also `Secure` when the site is opened over https. With "stay signed in", they expire after 30 days without a visit (can be set); otherwise, after 12 hours at most. Everyone sees the list of their own signed-in devices (**Settings → Signed-in devices**) and can sign them out remotely.
- **Against password guessing**: after 5 failures, a growing wait (one hour at most) for that IP address. The account itself is only closed after 50 failures, all addresses together, so that a stranger cannot keep you out; an address you signed in from less than 90 days ago then stays open. Failures are logged.
- **CSRF protection** on all requests that change data.

### Sharing with the family

- With a **reader account**, or a read-only **share link**: an address to send, without an account or a password, valid for 7 days, 30 days, a year or until you remove it; you can suspend or delete it at any time. The link contains a random 256-bit token, placed after the `#` of the address: it is never sent to the logs of web servers or proxies, and the application removes it from the address bar as soon as it has read it. The server keeps only its fingerprint: a lost link cannot be recovered, you create another one. Each link is a reader account without a password: its openings are in the activity log, with its last visit. If you open a link in a browser where you are already signed in, Stemma84 asks first: **Stay signed in**, or **Open the link**, which signs you out of this tree in this browser.
- **Family messages** ("I know something"): the only writing open to a reader, and only if the owner allowed it for that account or link (closed at first).
  - The message waits outside the tree, in a table of its own. Nothing enters the tree before the owner decides, and only the owner reads the messages. The AI has no access to them.
  - Text only, 4,000 characters at most, no files. It is shown as it is, without formatting or clickable links; invisible characters are removed.
  - Limits: 20 messages per hour and per IP address, 50 per day and per access, 300 waiting in all.
  - A hidden record answers like an unknown one: a message cannot be used to guess who is hidden.
  - The IP address is not kept with the message; its arrival is in the activity log, like sign-ins.
- A reader can **change nothing**, cannot export the tree as GEDCOM, and cannot see the backups.
- **Living people** and **private records, sources, media, events and notes** are removed **by the server** before anything is sent to the reader, except what the owner chooses to show for that account or link (three separate choices, all hidden at first: living people; private records; private events, sources, media and notes). They are not merely hidden by the display. A person is deemed living when there is **no sign of death**: no death, burial or cremation (even undated), no birth or baptism 100 or more years ago, no marriage (or other couple event) 80 or more years ago, no child born 80 or more years ago. An imprecise date counts by the latest it allows: "between 1920 and 1960" counts as 1960, "about 1920" as 1925, and "after 1920" proves nothing. So a person without any date is deemed living: when in doubt, hide. A **source that nothing cites** is hidden too: there is no telling whom it is about. These two durations and the case of people without any date are set in **Settings → Accounts and sharing** (tree preferences); any change is in the activity log.
- **How**: for a reader, the server answers from an **in-memory copy of the database** from which all of this has been erased ([privacy/reader-view.ts](../../apps/server/src/privacy/reader-view.ts)): hidden people with their names, events, notes, photos, citations, research and corrections; their lines in censuses and notarial deeds; the assets of recent notarial deeds, or those naming a hidden person; the date and place of unions where one spouse is hidden (the other spouse and the visible children stay); sources used only for hidden people (their title carries the person's name) and their images; places no longer used by anything visible, with their images; the entry dictionaries; everything that was deleted; the change history, the AI's proposals and searches, the archive log, saved stories, family messages, the accounts and the sessions. All reading routes go through this copy, images included: a screen added later cannot, by oversight, show what must stay hidden. There is one copy per combination of choices in use. The copy is rebuilt as soon as the tree changes (and on 1 January, when people reach 100 years).
- **What can still be read**: a record shared by a visible person and a hidden one stays visible. Its title and file names no longer name the hidden person, but **its image and transcription stay whole**: the name can be read there. To avoid this, mark the source as private. A correction attached to a visible person can be read too: do not name a living person in it. Those attached to nobody are hidden, except from a reader who sees everything.

### AI access (MCP)

- For the owner, and for the editors they allowed ("May connect their own AI" box). An account's AI has exactly its limits: limited to one branch, it only reads and proposes for that branch.
- With a **personal token**, created in **Settings → AI access**, which can be removed at any time; the list shows when each one was last used.
- The token is sent in the `Authorization: Bearer stemma84_…` header to the MCP server (`/api/mcp`). It acts on behalf of the person who created it, but **on the tree only**: it can reach neither accounts, nor backups, nor other tokens, nor the full export, nor the history, nor the linked laptops, nor the settings (`token_not_allowed` refusal), even if stolen.
- **Two scopes**: "read only", or "read and propose". No token changes a record directly (`read_only_token` refusal): a proposal waits in **Follow-up → AI proposals** until the owner or an editor accepts it; it is then applied with their account and the usual checks. Proposals only touch everyday work on the tree, and only five deletions are possible (see [ai-mcp.md](ai-mcp.md#4-accept-or-reject-proposals)).
- **What the AI writes without approval**, with the "read and propose" scope: its search log; the status, note and check date of corrections, which can be undone; images dropped in the import folder, outside the tree.
- What the assistant reads goes into the conversation, to its provider (Anthropic for Claude), living people included: see [ai-mcp.md](ai-mcp.md).
- Tokens are stored as fingerprints and shown only once, when created. Their creation and removal are in the activity log.
- With the **connector** (OAuth 2.1): an assistant such as claude.ai registers by itself (`/oauth/register`), which gives it no access; only the **owner**, or an editor they allowed to connect their own AI, can authorise it once signed in (two-factor authentication included if it is on), on the "Allow access to your tree" page, which shows in bold the site the browser will go back to. Return addresses are fixed at registration (https, or http to the computer itself); PKCE proof (S256) is mandatory; a code works only once and lasts 10 minutes. The connector receives one-hour tokens, with exactly the limits of a personal token, and a 90-day refresh token replaced at each use. **Remove** in Settings → AI access cuts everything at once. Authorisations and removals are in the activity log.

### The server

- **HTTPS**: provided by the reverse proxy (the Synology's, Nginx Proxy Manager, Caddy, Traefik…). The application only trusts the proxy's headers (`X-Forwarded-For`, `X-Forwarded-Proto`) if the owner has confirmed the site's address while coming through it, or if told to (`STEMMA_TRUST_PROXY`); otherwise an attacker could pass for another address.
- **Setup code**: creating the owner account requires a code that only the person who installed the server can read (container log, or `code-installation.txt` file in the data folder, erased once the account is created). It is not asked by the Windows application, nor by a server that listens only on its own machine, without a proxy. Attempts are slowed down like those of a password.
- **Listening** on `127.0.0.1` by default outside Docker: nothing is exposed unless you decide so.
- **Security headers**: content policy (CSP), no display inside a frame, HSTS behind HTTPS. The only exceptions are the base map images, loaded from `tile.openstreetmap.org` and `data.geopf.fr` (IGN); these services see the map area shown, never the tree's data.
- **File uploads**: limited size, type checked on the content and not only on the extension, cleaned names; no path supplied by the browser is used as it is (no way out of the media folder).
- **Activity log**: sign-ins (share links included), failures, creation, change and deletion of accounts, links and tokens, backups and restores. The owner can read its last 300 lines there. Changes to the tree are kept separately, in **Follow-up → Change history**.
- **Dependencies**: `npm audit` at each version; no version is announced as ready while a known flaw remains open.
- **The container** runs as an unprivileged user.

## Settings

| Variable | Role | Default |
|---|---|---|
| `STEMMA_BACKUP_DIR` | backup folder | `/backups` if mounted, otherwise `<data>/backups` |
| `STEMMA_BACKUP_TIME` | time of the daily backup | `03:00` |
| `STEMMA_BACKUP_KEEP` | daily / weekly / monthly retention | `7/4/12` |
| `STEMMA_TRUST_PROXY` | address of the trusted reverse proxy | none |
| `STEMMA_SESSION_DAYS` | duration of "stay signed in" | `30` |
| `STEMMA_PUBLIC_URL` | public address (https), for the Claude connector | worked out from the request |
| `STEMMA_REQUIRE_2FA` | two-factor authentication mandatory for the owner | `true` if a proxy or an https address is declared, or the address confirmed |
| `STEMMA_SETUP_CODE` | setup code chosen beforehand (at least 8 letters or digits) | drawn at random |
