# Working with Claude (MCP server)

*[Version française](../ia-mcp.md)*

Stemma84 contains no artificial intelligence and asks for no API key. It publishes an **MCP server** (Model Context Protocol, the open protocol that connects an assistant to tools). An assistant such as Claude connects to it to:

- read the tree: search for a person, read their record, ancestors and descendants, a relationship, related couples and crossings between branches (`list_related_couples`), twins and triplets (`list_multiple_births`), a timeline, sources and their transcriptions, places, research to do, the archive log, conclusions on hard cases, recurring witnesses and neighbours (`get_entourage`), corrections, the data check, the dashboard;
- **propose** changes: an event found in a record, a transcription, research to do, a correction… Nothing changes in the tree until you accept the proposal in Stemma84.

## 1. Create a token

**Settings → AI access** (owner, and editors they allowed): name the token ("Claude on the office PC") and choose what it allows.

- **Read only**: the assistant reads the tree.
- **Read and propose**: it can also propose changes.

The token (it starts with `stemma84_`) is shown only once: copy it right away. Create one token per device or use, and remove it when it is no longer needed: it stops working at once. The list shows when each token was last used.

In every case, a token **never changes a record directly**. With "read and propose", the assistant writes only three things by itself: its search log; the status, note and check date of corrections, which you can undo; images dropped in the import folder, outside the tree. A token reaches **only the tree**: neither accounts, nor backups, nor other tokens, nor the full export, nor the history, nor the linked laptops, nor the settings.

The connector described below needs no token.

## 2. Connect Claude

Two ways:

- **the connector** (OAuth): Stemma84 is added once and for all to your Claude account, and works wherever you use that account: browser, tablet, phone and computer app. No token to copy: you click "Allow" in Stemma84. Stemma84 must be **online, over https**;
- **a token** pasted into the configuration of the Claude app on a computer: also works when Stemma84 can only be reached on the home network.

### The connector (browser, tablet, phone)

![Settings → AI access](../images/en/brancher-claude.webp)

Preparing Stemma84, once:

1. Put Stemma84 online over https, with a hosting service or behind a reverse proxy (the NAS one, for example): see [installation.md](installation.md#access-from-outside).
2. Open it at that address with the owner account, and answer **Yes, it is** to the banner asking whether this is the site's address. This is the address Stemma84 gives to connectors. (If the container's `STEMMA_PUBLIC_URL` variable is filled in, it is the one used. Nothing is asked if `STEMMA_TRUST_PROXY` is.)
3. In **Settings → AI access**, the **Claude connector** box shows the address to give Claude: `https://genealogy.example.org/api/mcp`. It must start with https.

Adding the connector in Claude:

1. On **claude.ai**, in a browser: **Settings → Connectors → Add custom connector**.
2. Name: "Stemma84". Address: the one in the box (Copy button). Then **Add**.
3. Click **Connect**: Stemma84's **Allow access to your tree** page opens. Sign in if needed with the **owner** account, or that of an editor allowed to connect their AI, choose **read and propose** or **read only**, then **Allow**. Check that the return site shown in bold is indeed `claude.ai`.
4. Back on claude.ai, the connector is active. In a chat, on any device, check that it is turned on in the tools menu, then ask "With Stemma84, give me a summary of my tree".

The wording on claude.ai may vary slightly. With a Team or Enterprise plan, an administrator of the organisation adds the connector.

What happens behind the scenes (OAuth 2.1, as the MCP protocol requires): Claude reads the server's description (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`), registers (`/oauth/register`), sends you to the authorisation page (`/oauth/authorize`), then exchanges the code received (PKCE proof) for a one-hour access token and a 90-day refresh token (`/oauth/token`). These tokens have the same limits as one created by hand. The **Authorised connectors** box lists them; **Remove** cuts the access at once. Each authorisation and each removal is noted in the activity log.

**Several trees**: a connector or a token opens a single tree. To connect another one, open it and use the address in its box, for example `https://genealogy.example.org/arbres/cousins/api/mcp`. Give the connector a name that tells them apart ("Stemma84 cousins").

### With a token (Claude app on a computer)

**Settings → AI access**, **Connecting Claude, step by step** box. Just after a token is created, the texts to copy are **already filled in** there with your server's address and the token; you only have to follow the numbered steps. The screen's "?" button says it all again.

Before starting:

- install the **Claude** app for Windows or Mac (claude.ai/download) and sign in;
- check that the computer running Claude opens Stemma84's address in its browser. Away from home, you need the public address (https://…), not the local network one.

The MCP server's address is Stemma84's followed by `/api/mcp`, for example `https://genealogy.example.org/api/mcp`.

#### Claude's Chat tab

Claude goes through a small relay, `mcp-remote`, which needs **Node.js**.

1. Check that Node.js is installed: Windows key, type "PowerShell", Enter, then `node -v` and Enter. A number such as "v24.11.0" must appear. Otherwise, install it from nodejs.org (LTS version, default choices) and restart the computer.
2. In Claude: **Settings** (bottom left, your name, then Settings; or Ctrl+comma) → **Developer** tab → **Edit Config**.
3. A folder opens with the file `claude_desktop_config.json`: right-click → **Open with** → **Notepad**.
4. Replace its content with the text below (copied from Stemma84, it is already filled in). If it already listed other servers under "mcpServers", only add the "stemma84" block next to them.

```json
{
  "mcpServers": {
    "stemma84": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://genealogy.example.org/api/mcp", "--header", "Authorization:${STEMMA84_AUTH}"],
      "env": { "STEMMA84_AUTH": "Bearer stemma84_your_token" }
    }
  }
}
```

   For an `http://` address (home network), `mcp-remote` also needs `"--allow-http"` right after the address; the text copied from Stemma84 adds it by itself.
5. Save (Ctrl+S), close Notepad.
6. **Quit Claude completely** (right-click its icon near the clock → Quit) and start it again.
7. Check: Settings → Developer shows "stemma84" as "running". In a new chat, ask "With Stemma84, give me a summary of my tree" and allow the tool.

#### Claude's Code tab

1. Choose the folder where you open your genealogy Code sessions.
2. In Notepad, paste the text below (copied from Stemma84) and save it in that folder under the name `.mcp.json` (Save as type: **All files**).

```json
{
  "mcpServers": {
    "stemma84": {
      "type": "http",
      "url": "https://genealogy.example.org/api/mcp",
      "headers": { "Authorization": "Bearer stemma84_your_token" }
    }
  }
}
```

3. Open a Code session on that folder; accept the "stemma84" server when Claude offers it.
4. Check by asking "With Stemma84, give me a summary of my tree".

The token is written in plain text in this file: do not put this folder in a public repository or a shared folder.

If you installed Claude Code on the command line, `claude mcp add --transport http stemma84 <address> --header "Authorization: Bearer <token>"` does the same.

#### If it does not work

- **"stemma84" does not appear** in Settings → Developer: the pasted text is malformed; copy it again in full.
- **"failed" status or connection error**: the computer cannot reach the address; open it in its browser.
- **Error 401**: the token is wrong or was removed; create another one.
- **Node.js not found**: install it, then restart the computer.

## 3. What you can ask

- "Find Jean DUPONT born about 1825 and sum up his life."
- "Which ancestors have no sourced birth record in the first 6 generations?"
- "Here is the transcription of the death record (call number, view): propose the events to add."
- "Go through the data check and propose corrections."
- "Suggest research and corrections."
- "Attach the images of the import folder to their sources."
- "Transcribe the baptism record of Jean DUPONT." ; "Which records have an image but no transcription?"

### Reading and transcribing record images

Claude sees the images itself, through the connector: you need neither open them in Stemma84 nor send them.

- **list_media** lists the tree's images with their names: the original file name and the stored one (repository, call number, view, record type, person), the source, the people of the record and the other records on the same page. It searches these names and filters by source, by kind (records, portraits or images of places), or records **not transcribed yet**. **get_source** gives the images of a record; **list_import_files** those of the import folder.
- **view_image** opens an image: the whole page reduced (about 1,500 pixels a side), then an **enlarged part** to read the handwriting (`region`: left, top, width, height, as fractions of the page). It can also rotate the image and switch to high-contrast grey for faded ink. The server processes a small number of images at a time, depending on the machine (only one on a 2-core NAS): requested in parallel, the others wait their turn, and beyond 30 seconds the AI receives "server busy, try again". An image too large for the server's memory is refused with a message (see [installation.md](installation.md#memory-and-record-images)).
- Claude transcribes line by line, without modernising the spelling, using Stemma84's signs: [illisible] (illegible), [?], [sic], […]. A page often carries several records: it transcribes only the source's own.
- The transcription arrives as a **proposal** (update_source): nothing is saved without your agreement. If the source already has one, Claude shows the differences.
- Formats: stored images are JPEG or PNG, since Stemma84 converts TIFF and BMP files when storing them. In the import folder, Claude also reads a TIFF (its first page) or a BMP. A light WebP is shown as it is; PDF cannot be shown.

The images Claude opens are part of the conversation, like the rest (see [What goes to Anthropic](#what-goes-to-anthropic)).

### Military registers

Claude also reads French military registration sheets ("registres matricules"): the whole page first (often two sheets on a double page), then the sheet in strips. It transcribes the sheet in the source, then proposes the person's two notes, laid out as the **Military register** form writes them: military service (class, number, office, education, review board, service, campaigns, wounds, decorations, residences) and physical description. If the notes already exist, it proposes to complete them, keeping their content. It also proposes the **Military service** event if it is missing, and points out the residences and occupation the sheet brings, to be checked before adding them. See [data-entry.md](data-entry.md#the-military-register).

### Newspaper articles

Claude also reads press cuttings. On a full newspaper page, it first looks for the article, then transcribes that alone in the source (newspaper, issue date, page, column, kind). It then proposes:

- to **link each person named** who is already in the tree to the article, with their role as the article puts it ("the deceased", "his widow");
- a **research item** for each person named who is missing from the tree, rather than creating them: that is for you to decide;
- the **events** the article reveals (death, funeral, marriage, decoration), an **occupation** or a **residence** at the issue date, each citing the article;
- a **note** summing up a story (news item, obituary, trial), with the newspaper and the date.

A notice often appears a few days after the event: without another date, Claude writes "before" followed by the issue date. See [data-entry.md](data-entry.md#newspaper-articles).

### Research and corrections proposed by Claude

- **Conclusions and associates**: Claude reads your conclusions with the person's record and keeps to their degree of certainty; private conclusions are hidden from it. `get_entourage` gives it the recurring witnesses and neighbours, as leads, never as proof of kinship. It can propose a conclusion, see [below](#proposing-a-conclusion).
- **Searching the records**: ask "which records mention a miller?": `list_sources` with `text` searches transcriptions and notes and returns short extracts, without opening each record. Confirmed surname variants count too.
- **The archive log**: Claude reads it (`list_search_log`) so as not to send you back to a register already gone through. Tell it "I went through the Saint-Fictif marriages from 1793 to 1802, nothing found": it proposes the entry (`create_search_log`) or completes an existing one (`update_search_log`), which you accept like the rest.
- **The log of its own searches**: Claude logs every search it makes (`log_ai_search`) and reads this log (`list_ai_searches`) before starting another. It does not repeat one, unless the tree has learned something new since about the person or close relatives; it then says what has changed. The log is written without your approval, because it is outside the tree: you see it in **Follow-up → Archive log → By the AI**, where you can remove a line. It needs a "read and propose" token. The log is not copied to the Windows app connected to a server.
- **Closing corrections**: ask "check the corrections to do and close those that are settled". Claude reads the person's record or the document again, then closes them (`close_corrections`, at most 500 at a time): **Fixed** if the change really is in the tree, **Dropped** if there is nothing to change or if you decided so. Each time it gives a note saying what it checked. It leaves open a correction with a proposal waiting, with something left to do, or with a doubt. `reopen_corrections` reopens a correction closed by mistake. This happens without your approval, because only the status, the note and the check date change. The **Corrections** screen shows who closed the correction and when ("Fixed by… on…", "Dropped by… on…"), with the note. Everything can be undone: one correction at a time with **Undo**, in that screen, or the whole batch in the **Change history**. It needs a "read and propose" token.
- **Notarial deeds**: ask "detail Jean's probate inventory from its transcription". Claude sends the whole deed as one proposal (`enter_deed`): notary, people, shares and assets. The preview shows every line before you accept. It never replaces a deed you have already detailed, and an unknown heir remains a lead.
- **Censuses**: `find_missing_censuses` tells Claude which censuses a person should appear in and is missing from, `list_censuses` what is already entered and the images still waiting, `get_census` reads a household. Ask it for example "Read the 1896 census and propose the Fictif household": it sends the whole household as one proposal (`enter_census`). **Open and check** opens the [entry page](data-entry.md#entering-a-census-by-household) filled in beside the image. To check several households in a row, open the **Censuses** menu and click **Start**: the sure lines are already ticked, you only answer the questions in orange, then **Matches the image, next** saves and moves on to the next household ([data-entry.md](data-entry.md#checking-the-households-read-by-the-ai)). **Later** moves on without saving. If the household continues on another page, Claude says so (`pages`, 4 pages at most) and gives the view, file or address of each: Stemma84 shows and stores them all. No family link is created without your click. This proposal is never accepted in one click or in a batch. These tools hide living or private people, and names without a record in recent censuses, even with the owner's token.

The **find_leads** tool gives Claude the leads that Stemma84 spots by itself. Claude checks them in the records, then proposes:

- **research**: what you need to look for in the archives, based on what the tree already holds. This can be a missing record (birth, marriage, death… without a source), or a parent or child named in a transcribed record but missing from the tree;
- **corrections**: a source without an image of the record, a missing link (source linked to nobody, record naming a person of the tree without being linked to them), a typing error (name, date or place different from the record), an inconsistency from the data check.

Each proposal arrives in the **AI proposals** screen; once accepted, it becomes a row of the Research or Corrections screen. Your own notes, research notes included, stay notes: Claude can use them as leads, but does not turn them into research or corrections in your place.

### Attaching record images

For a large number of record images (downloaded from the archives, scanned), there is no need to send them one by one:

1. Copy them into the **`import`** folder of the data folder, for example `docker/stemma84/data/import` on a Synology (File Station, Synology Drive or the network share). Subfolders are allowed. Stemma84 creates this folder at start-up.
2. Ask Claude: "Attach the images of the import folder to their sources."
3. Claude reads the list of files (**list_import_files** tool) with what Stemma84 understands of each name: the call number and the view, or the person and the record type, as **Attach a folder** does in the Media screen ([media-naming.md](media-naming.md)). It checks in the tree, then proposes the **attach_media** operation for each file:
   - to an **existing source** (`sourceId`), when only one matches: the image is stored there;
   - to an **event without a source** (`eventId`): the source will be created, cited on the event, and the image stored in it.

   When several sources are possible with no way to choose, it tells you instead of proposing.

   The files of **one record** (front and back, successive views) go in **a single proposal**, with `files` instead of `file`, in order. They all go to the same source, and each image takes its place there according to its name.

   An `eventId` whose event **already has a source** is refused as soon as it is proposed, with the list of its sources: Claude must then choose the right one with `sourceId`. It can also add `newSource: true` to create another source all the same, when the existing one is not the record itself (a census cited for a birth, for example). Once the proposal is accepted, the reply gives the source where the image was stored (`sourceId`) and whether it has just been created (`sourceCreated`).

   When the record **may already be in the tree** without being cited on the event (same call number and view, or a title that names the person), the proposal is refused too (`source_may_exist`), with the possible sources, so that Claude checks. If it still proposes a new source (`newSource: true`), **you are the one who chooses**: the card shows the possible records, and **Accept** waits until you say which one to use, or to create a new one. The record chosen receives the image and is cited on the event. **Accept selection** leaves these proposals aside. The same goes for a downloaded image (`fetch_media`).
4. In **AI proposals**, **Show the image** displays the file before you decide. When you accept, the image is stored and renamed in the media like the others ([media-naming.md](media-naming.md)), then removed from the import folder.

Checks on acceptance: if the file is no longer in the folder, or if the target source already has this image (same content, whatever its name), the proposal is marked "to review" and nothing is added. An identical image stored for **another record** is accepted: a register page often carries several records, and each has its own copy, under its own name. The import folder is not backed up: keep your originals until they are attached.

For now, only record images are concerned: Claude leaves out press cuttings and family photos.

### Downloading the image of a record found online

When Claude finds a record on an archives website, ask it to fetch the image. It then proposes the **fetch_media** operation: the address of the image, and the source to store it in (or the event without a source, whose source will be created with its call number, view, repository and the link to the page). In **AI proposals**, **See the image on…** opens the image on the site before you decide. When you accept, your server downloads it, then stores and renames it like the others.

- **It does not work everywhere.** The site must give a direct address for the image. Many only show it in their viewer, ask you to accept terms, or refuse automatic downloads. Stemma84 does not work around these refusals: the proposal is marked "to review" with the explanation, and you download the image yourself and drop it on the record.
- **Terms of the site**: check that they allow you to download and reuse the image.
- **Limits**: 10 images per proposal, 30 MB each (JPEG, PNG, WebP, TIFF, BMP or PDF). The server needs Internet access. It sends no account or cookie, and refuses addresses on the home network.
- The image does not go through Claude: downloading it uses almost nothing of your plan. Having Claude read or transcribe it does.

### Sending an image from the conversation

You can also attach the image of a record to the conversation, from a tablet or a phone, and ask Claude to add it. With the **upload_import_file** tool, it drops the image in the import folder, then proposes attaching it (**attach_media**). The tree only changes when you accept.

- **The assistant needs access to the file itself**, through a tool that runs code (to be turned on in its settings). Seeing the image is not enough: without this tool, drop it on the record yourself.
- **It is very expensive, and you are warned first**: the image goes through the conversation, in parts, at about 700 tokens per KB. A 500 KB register page would take more than 300,000, often more than a conversation allows: this is mostly suited to small images. Above 20 KB, the assistant must tell you the size and the estimated cost, then wait for your agreement; without it, Stemma84 refuses the upload (`upload_costly`). Dropping the image on the record yourself, or having the server download it (above), uses almost nothing.
- **Checks**: the access must be "read and propose". The image only appears once complete, after its fingerprint and format have been checked; no file is overwritten. 30 MB limit. An interrupted upload is deleted after an hour.
- An account limited to one branch cannot drop images in this folder, which is shared by the whole tree.

### Archive repositories

**list_repositories** gives Claude the tree's repositories. When a record it proposes comes from archives missing from the tree (municipal archives, another department, the French defence archives), it does not leave the source without a repository: it names it in the proposal (`newRepository`: name, type, department), and the repository is created when you accept, or reused if it already exists under that name. It can also propose a repository alone (**create_repository**) or correct an existing one (**update_repository**: website, email address, department). Repositories are reviewed in **Settings → Dictionaries**.

**Places.** **list_places** gives Claude the tree's places. Several places often share a name (Vienne in Isère and Vienne, the French name of Vienna, in Austria): in an event, it gives the tree's place when there is one, otherwise the name with the department (`placeDepartment`, in France) or the country (`placeCountry`), according to the record; the place is created on acceptance, or reused if it already exists. It can also propose a place alone (**create_place**: name, country, department, coordinates) or correct an existing one (**update_place**), for example a foreign place wrongly filed in France. As always, these are proposals: nothing changes before you accept them.

### Call number and view from the links

Links to online records often contain the call number and the view of the image shown (`FRAD030_5E1234_0071.jpg`, `cote=`, `vue=`). **find_leads** lists the sources whose link gives a call number or a view that is missing or different on the record (`corrections.linkClues`, with `fromLink`). Claude then proposes **update_source** with the call number or the view, quoting the link; it points out a difference rather than replacing a call number already entered without a reason.

### The order of record images

"Check the order of my record images": Claude calls **check_image_order**. The tool lists the records whose images do not follow the original file names (views, front and back, folios), with the current and the expected order. **get_source** also gives a record's images in order, with their original names. Claude then proposes:
- **reorder_images**: all the images of the source, in the right order (`mediaIds`);
- **move_image**: an image stored in the wrong record, to another source (`sourceId`, and `before` for its place);
- **add_participant**: links to a record a person of the tree who is named in it without being its subject (witness, godfather, godmother, informant, officiant, other), with details. **update_participant** changes the role, **remove_participant** removes the link. **get_source** and **get_person** give these links (`mentions`);
- **remove_image**: removes an image from its record (`targetId` = the image). The record, its citations and its transcription stay, as does the same page stored in another record. Preferable to **move_image** when the right record already has that page;
- **reuse_image**: a page already in the tree, attached to another record as well (`targetId` = the source, `mediaId` = the image). For each image, **get_source** gives the other records of the same page (`otherActs`), and `pageSuggestions`: the pages already stored for another record with the same call number and view.

As always, nothing changes before you agree. Records whose names say nothing of the order are not reported.

### Proposals checked as soon as they are sent

Each operation accepts only its own fields, listed in the description of **propose_change** (for example `kind` for a source: civil, parish, military, notarial, census, press, other). An unknown field (`path` instead of `file`, a typing error) is refused immediately, with the list of accepted fields: Claude corrects its proposal instead of letting it fail when you accept it. Proposals saved before this rule can still be applied.

## Getting the most from the AI: find more, spend less

Type **hello stemma84** to Claude: it gives a guide (one conversation per task, which model, requests to copy, habits that save tokens) and the first three conversations to open, based on what is waiting in your tree. The same guide can be read, at no cost, in **Settings → AI access → Getting the most from the AI**. On first use, Claude mentions it in one line.

The instructions Stemma84 gives Claude are short; the details (images, research, sources, military, censuses, press, notarial deeds) are read only when needed.

## 4. Accept or reject proposals

**Follow-up → AI proposals** (the menu shows how many are waiting). Each proposal says **what it does**, **why** (the record, the call number, the view, the reasoning), which token made it, and the detail of the fields.

![Proposals, with the record they come from](../images/en/propositions.webp)

- **The record** the proposal comes from is shown below the reason: its title, repository, call number and view, the thumbnail of its first image, and **The record online** when the source has a link. **Show the record** opens the image large, zoomable, with the transcription next to it, to compare Claude's reading with the record. Claude names the record it read (`sourceId` of **propose_change**); if it does not, Stemma84 finds it when the operation points to it (source changed or cited, sources of the event changed, citation removed).

- **Reading to check**: when Claude could not read a word, a figure, a name or a date with certainty, it says so (`doubt`: "the given name may read Jean or Jeanne"). The proposal shows it in an orange box, with the record's image large. Check on the record before accepting, or reject.

- **Preview** shows what accepting would change: each record touched (added, changed or removed), field by field, before and after, automatic changes included (place created, source title recomputed). The proposal is played on a copy of the tree in memory: nothing is saved, and a proposal that would fail says so in advance. For an image (attach, reuse), the preview says in which source it will be stored; the image itself is seen with **Show the image**.

- **Accept** applies the change with your account, exactly like typing it yourself: same checks (an unreadable date is refused), versioned and logged.
- If Stemma84 refuses the entry, the proposal is marked **to review** with the reason: you can try again (after correcting the record) or reject it.
- **Reject** sets it aside; it stays visible among the proposals already handled. The assistant sees what became of its proposals and avoids making them again.
- **In order**: proposals are accepted from top to bottom, in the order the AI thought of them. The AI can thus propose a new person and their events together. When one needs another, it says which (“To be decided first”) and cannot be accepted while the other is waiting.
- **Filter**: above the list, buttons show only one kind of proposal: **Censuses** (households to enter, and anything concerning a census), **Images**, **Events**… with their number. **Check all** then takes only those displayed.
- **Several at once**: tick proposals (or **Check all**), then **Accept selection** or **Reject selection**. They are applied one after the other; those Stemma84 refuses are marked "to review" without stopping the others.
  - **The batch goes on if you change screens**: the menu shows its progress ("3/10") next to AI proposals, and the screen picks up where it is when you come back.
  - Closing or reloading the tab during the batch asks for confirmation, because the rest would not be sent; what is already accepted stays so. Just start the batch again afterwards.
  - The same proposal is never applied twice, even when accepted at the same time from two tabs: the second request is refused until the first is finished.
- **Purging the history**: **Purge…**, next to the proposals already handled, deletes accepted or rejected proposals, all of them or only those decided more than 30, 90, 180 or 365 days ago. The number concerned is shown before you confirm. To delete only some, each handled proposal has its own **Delete** button. Nothing changes in the tree: what they changed stays, with its trace in the activity log. Proposals waiting or to review cannot be deleted: reject them. The assistant no longer sees deleted proposals and might make again one that was rejected then purged.

The owner and the editors can accept or reject. An editor limited to a branch sees and decides only the proposals of their own AI. That AI cannot use the import folder or download an image, create a person or a source alone (without linking it to the branch), enter a census or a notarial deed, write in the archive log, or change a place or a repository.

Only everyday entry operations are possible: create or change a person, an event, a note, a conclusion, a source, a place, a repository, research or an archive log entry; create a correction; cite a source; add a parent, a spouse or a child; link a person named in a record; enter a census or a notarial deed; file the images of records.

Proposals delete almost nothing. Only six deletions are possible:

- a **wrong citation** (`delete_citation`): the event and the source stay; this is what is needed to correct a source cited by unrelated events, which the data check reports;
- the **link of a person named in a record** (`remove_participant`): the person and the record stay;
- a **record's image** (`remove_image`, `targetId` = the image): it leaves that record only, its file is kept, and the removal can be undone from the history; the proposal shows the image concerned;
- **research** (`delete_research`): a single item (`targetId`) or a list (`ids`, 500 at most) in one proposal; the event, the source and the citations stay, and the deletion can be undone from the history. Claude is instructed not to propose those marked "Not found", unless you ask;
- a **census household entered twice** (`delete_household`), see below;
- an **empty duplicate record** (`delete_source`), see below.

### Proposing a conclusion

For uncertain parentage or records that contradict each other, ask for example "Propose a conclusion: who is the father of Jean DUPONT?". Claude rereads the person's record and the source records, then proposes a conclusion (`create_conclusion`) or completes the existing one (`update_conclusion`).

- **The card shows it in full**: the question, the degree of certainty, the evidence for and against with its records, the text. Clicking a record opens it. For a change, today's conclusion is beside the proposed one.
- **Each is decided separately**: **Accept selection** leaves conclusions aside.
- Claude must give at least one piece of evidence and a degree, and is instructed to quote what contradicts its answer too. It never deduces kinship from the surname alone.
- A conclusion **changes no link** in the tree. Claude can neither delete one, nor read or change a private conclusion.
- Once accepted, it is not private: the family story takes it up, and those who see the person's record read it. You can correct it or make it private from the record.

### Deleting a duplicate record

The same record is sometimes in the sources twice, one of the two having stayed empty. Claude can propose deleting that one (`delete_source`: `targetId` = the duplicate, `keepSourceId` = the record to keep), one proposal per duplicate. Ask it for example "Look for duplicate records": the data check reports them to it.

1. **Accept** deletes nothing: it opens the comparison, "Will be deleted" and "Will be kept", with the title, type, date, call number, view, images, citations, people named, creation date, and the origin when the history knows it. Differences stand out in colour.
2. **Yes, delete this duplicate** deletes it. The record kept is not changed, and the deletion can be undone from the history.

- The record to delete must be **empty**: if it still has an image, a citation, a transcription, notes, research that found it or a census household, the proposal is refused, saying what is left. Claude then first proposes moving that content, or deleting the duplicate household. The check is done again at the second confirmation.
- **Accept selection** leaves these proposals aside and says so: each is confirmed separately.
- The server checks the second confirmation (`confirmation_required` otherwise), and an assistant's token can give neither of the two.

### Deleting a duplicate household

When a household has been entered twice, Claude can propose deleting the extra one (`delete_household`: `targetId` = the household's identifier, no other field). **Accept** shows the household and its source; **Yes, delete this household** deletes it. Only the household and its lines go, and the deletion can be undone from the history. **Accept selection** leaves these proposals aside too. See [data entry](data-entry.md#deleting-a-duplicate-household).

If the household's source is itself a duplicate, Claude proposes deleting it next, once the household is gone.

## What goes to Anthropic

What Claude reads in your tree (records, sources, transcriptions, the record images it opens) is part of the conversation and is therefore sent to Anthropic, like everything you type in Claude. The token acts on behalf of the person who created it, with their limits (one branch, if any). The owner's token also sees **living people** and private data. Two exceptions: private conclusions are hidden from it, and the census tools hide living or private people. Where that does not suit you, do not connect Claude, or ask it to work only on an old branch.

## For developers

- The tools are in [apps/mcp](../../apps/mcp/src/index.ts) (`@stemma84/mcp` package, official MCP SDK). They never access the database: each tool calls the HTTP API with the user's token.
- The server publishes them at `POST /api/mcp` ([routes/mcp.ts](../../apps/server/src/routes/mcp.ts)), "Streamable HTTP" transport without sessions, JSON replies. Internal calls go through the same API (`app.inject`), hence through the same checks as the browser.
- The import folder (`<data>/import`) is read by `GET /api/media/import` and stored by `POST /api/media/import/attach`, the `attach_media` operation ([routes/media-import.ts](../../apps/server/src/routes/media-import.ts)). `POST /api/media/import/fetch` (`fetch_media`) first downloads the image ([media/remote-image.ts](../../apps/server/src/media/remote-image.ts)): public addresses only, checked on connection and at each redirect.
- Images for the AI: `GET /api/media` (list_media) and `GET /api/media/:id/preview` or `GET /api/media/import/preview?path=` (view_image). The preview is JSON with the image in base64. Parameters: `max`, `region=left,top,width,height`, `rotate`, `enhance=1`. Reducing and cropping are done with sharp ([media/sharp-ops.ts](../../apps/server/src/media/sharp-ops.ts)), shipped compiled for Docker (Intel and ARM) and for the Windows application; failing that, in pure JavaScript ([media/image-ops.ts](../../apps/server/src/media/image-ops.ts)). They run in separate processes, limited in number according to the machine, with a disk cache ([media/image-jobs.ts](../../apps/server/src/media/image-jobs.ts)). Other possible replies: 503 `server_busy` (try again), 503 `image_failed` or `image_timeout`, 422 `image_too_large_for_server`.
- Image order: `GET /api/media/order-check` (check_image_order tool), `POST /api/sources/:id/images/order` (reorder_images) and `POST /api/media/:id/place` (move_image), in [routes/media.ts](../../apps/server/src/routes/media.ts).
- A token can read only the tree's addresses (`TOKEN_ALLOWED` list) and call `POST /api/mcp`. A "propose" token can also call `POST /api/proposals`, `/api/media/import/upload`, `/api/ai-searches`, `/api/corrections/close` and `/api/corrections/reopen` ([auth/guard.ts](../../apps/server/src/auth/guard.ts)).
- A proposal is an API call put on hold (`proposals` table, migrations 011, 013 and 019; fields allowed per operation: `OPERATION_FIELDS` of the MCP package). The server checks that the method and the path match exactly one of the planned operations (`OPERATIONS` of the MCP package), then acceptance replays the call with the session of the person accepting ([routes/proposals.ts](../../apps/server/src/routes/proposals.ts)).
