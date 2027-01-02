# Release notes

*[Version française](../notes-de-version.md)*

What changes from one version to the next, from the user's point of view. The most recent is at the top. This page starts with version 0.29.2; earlier versions are described [in French](../notes-de-version.md).

To install or update: [Windows](installation-windows.md), [Synology NAS](installation-synology.md), [Linux server with Portainer](installation-linux-portainer.md).

## 0.64.0

- **Censuses: add a family link** between two people of the household, even if the list writes nothing. Under a line's pencil, choose "child of", "husband or wife of" or "father or mother of", then the person. For a child, the other parent is suggested if they are in the household. See [data entry](data-entry.md#editing-a-saved-household).
- **"Femme Martin" (wife Martin) is no longer offered as the head's wife** when the head has another name: Stemma84 offers the Martin in the household. The same goes for "femme du fils" (son's wife), and for "sa femme" (his wife) written right after the son-in-law.
- **"Leur fils" (their son) is no longer always the head's child**: if he has the name of another man in the household who is old enough, that man and his wife are offered as parents.

## 0.63.1

- **Unions**: the "×" sign before the spouse, often taken for a Delete button, becomes **∞**.
- **Deleting an empty union**: in Edit mode, **Delete this union** appears under a union with no spouse, no child and nothing attached. It can be undone from the history.
- **Deleting a duplicate record** also removes the union it left empty for the other spouse. A union that still holds something is kept.
- **Data check** reports the empty unions already there. Nothing is deleted without your agreement.
- **Removing a spouse** no longer deletes the union if a source, a research or a correction is attached to it.

## 0.63.0

- **The AI can propose a conclusion** on a hard case, or complete the existing one: "Propose a conclusion: who is the father of…?". Nothing is saved without your agreement, and no link in the tree changes. See [the AI](ai-mcp.md#proposing-a-conclusion).
- **To read before accepting**: the proposal shows the question, the degree of certainty, the evidence for and against with its records, and the text. For a change, the previous version is beside it.
- Conclusions are accepted one by one, never in a selection. Private conclusions stay hidden from the AI.
- **Presentation website**: clicked images open large over the page, with **Enlarge** and **Close**. No need to go back any more.

## 0.62.1

- **Editing a household**: a name kept without a record can be linked to an existing record again. The pencil offers **Choose a record**, which opens the search in the tree. The button did nothing when the relation to the head was empty, or for a servant.

## 0.62.0

- **Editing a census household**: open it in **Censuses**, then **Edit this household**. It reopens in the checking screen, beside its image, with the same suggested people. No need to undo the entry and start again. See [data entry](data-entry.md#editing-a-saved-household).
- **The records follow**: date, address, age and occupation are corrected without duplicates, and what you changed by hand stays. If a line changes person, the previous one loses this census. Everything can be undone with one click.
- **Complete this household**: a census entered person by person opens in the same screen and becomes a household.
- **Head of household**: a button puts the right person on the first line.
- Back in **Censuses**, the search, filters and open household are kept.

## 0.61.0

- **Deleting a census household entered twice**: open the household in **Censuses**, or the Census event of a person's record in Edit mode, then **Delete this household**. The confirmation shows the date, town, address, members and source, and points out a source without an image. Only the household and its lines go: people, events, citations, source and images stay. The deletion can be undone from the history. See [data entry](data-entry.md#deleting-a-duplicate-household).
- **The AI can propose this deletion** (`delete_household`): nothing changes before you confirm. When a duplicate record still has a household, it knows the household must be deleted first. See [the AI](ai-mcp.md#deleting-a-duplicate-household).
- **AI proposals**: deletions and removals are no longer filed under censuses, but under **Sources** or **Images**.
- **Research → Catch up**: each research task has its own box. Untick the ones to keep open.
- **Documentation**: on Linux with Portainer, the image now comes from GitHub, and the guide says how to be told about new versions. If Stemma84 is already installed, there is nothing to change. See [the guide](installation-linux-portainer.md).

## 0.60.1

Documentation only: the application does not change.

- **Requirements**: a [page](requirements.md) says what you need before installing: the machine, 20 GB of disk, and an https certificate for the AI.
- **Linux**: the steps to get this certificate with Nginx Proxy Manager, in addition to Caddy. See [the guide](installation-linux-portainer.md).

## 0.60.0

- **Changing your password can cut everything**: a box also cuts the AI's access and the linked laptops, in all your trees. Until now they stayed open and nothing said so. It is also offered with the recovery key. A new password given to a member cuts the AI they connected. See [security](backups-and-security.md).
- **Sharing**: a correction attached to nobody is no longer shown to readers or in share links, because its text may name a living person. A reader to whom you show everything still sees it.
- **Server set up with `STEMMA_PUBLIC_URL` alone**: two-factor authentication becomes mandatory for the owner, as on other servers open to the Internet. **Have your phone at hand the first time you open it after the update.** A banner then asks you to confirm the proxy. If you never filled in this variable, nothing changes.
- **Screenshots** in the documentation taken again.

## 0.59.0

- **Claude closes settled corrections itself**: ask it to check the corrections to do. It reads the person's record or the document again, then sets each one to **Fixed** or **Dropped**, with a note saying what it checked. It never touches the record: a change in the tree remains a proposal to accept. It needs a "read and propose" token. See [the AI](ai-mcp.md#research-and-corrections-proposed-by-claude).
- **Corrections screen**: "Fixed by Claude on …" or "Dropped by Claude on …" appears under the status, with the note and an **Undo** button. A whole batch is undone from the history. You can also write a note by hand.
- **History**: the status of research and corrections is now written out in words.
- **Documentation**: read through and brought up to date. Installation now has one page per machine: [Windows](installation-windows.md), [Synology NAS](installation-synology.md), [Linux server with Portainer](installation-linux-portainer.md), which now asks for a token when installed.

## 0.58.0

- **Checking the censuses read by the AI, much faster**: in **Censuses**, **Start** goes through the households one after the other, family by family, from the oldest year to the most recent. The safe lines are already ticked; only the real questions stand out, in orange, one at a time. **Matches the image, next** saves and opens the next household; **Later** sets it aside; **Undo** goes back on the last one saved. See [data entry](data-entry.md#checking-the-households-read-by-the-ai).
- **Small tree only when in doubt**: it appears only under a question. The household tree stays folded, and disappears when everything is in order.
- **Nothing is created without your click**: for someone missing from the tree, the button says what it adds (record, estimated birth, parents).
- **History**: undoing a household proposed by the AI puts it back among the proposals to check.

## 0.57.0

- **Images of a place**: a place's record now keeps its archive documents (old land registry map, old map, postcard, photo…). **Add images** takes several at once; **Choose from media** uses an image already in the tree, without copying it. Kind, title, date, hamlet and origin are optional, and the kind is free text. See [data entry](data-entry.md#images-of-a-place).
- **Media**: a **Places** button shows these images, and their kinds are added to the type choice. Clicking the place's name opens its record.
- **Sharing**: an image of a place can be private. Readers and share links only see the images of places they already see.
- **GEDCOM export**: the images of places go into the archive and come back on import.
- On a phone, the map of places is no longer squashed when a place's record is open.

## 0.56.1

- **Installing on Ubuntu**: the [documentation](installation-linux-portainer.md) now has a step-by-step guide, with the mouse using Portainer or on the command line. The app itself does not change.

## 0.56.0

- **All of a person's documents**: at the top of their record, the **Documents** button gives the number of their records with an image and opens them one after the other, by date, with their transcription. It gathers their events, unions, sources and the records where they are named, without duplicates and without mixing up people with the same name. A **Record type** choice keeps only one kind.
- **Sources for the person**: image thumbnails appear under each source, as in an unfolded event. A tooltip on the title says that it opens the source. The same goes for a couple's sources.

## 0.55.0

- **Setup code**: on a new server, creating the owner account requires a code shown in the container log and in the `code-installation.txt` file of the data folder. A stranger can no longer take the tree before you. A server that already has its account asks for nothing.
- **Site address recognised on its own**: opened over https, Stemma84 asks whether this is the address of your site. One click is enough, with no variable to fill in and no restart, and the Claude connector gets the right address. If `STEMMA_PUBLIC_URL` or `STEMMA_TRUST_PROXY` is already filled in, nothing changes.
- On a phone, the menu no longer leaves a large gap when the tree is empty or the page short.

## 0.54.0

- **Full or light backup**: in Settings → Backups, a switch lets you stop keeping images twice. With light backup they take about half the space, and an erased image can still be recovered as long as a backup needs it. Nothing changes until you touch it.
- **Reminder on the home page**: Stemma84 suggests downloading a full backup when the last one is more than a month old. The reminder can be set to every month, every 3 months or never.

## 0.53.0

- **Tree, optional automatic centring**: clicking a person opens their record and no longer moves the tree, in every view. The new **Auto-centre** button above the tree brings back centring on every click; it is off at first, and each device remembers your choice.
- **Centre**: when automatic centring is off, this button at the top of the record puts the person in the middle of the tree.

## 0.52.3

- **Small trees, full names**: every box shows the given name and the surname, even when it is the same as that of the person in orange, and no name is cut any more. This applies to censuses and to the "Close family" box on the person record.

## 0.52.2

- **Census, a single small tree for each suggested record**: "Close family" showed two trees one above the other, with the same person in both. There is now only one: their parents above, their siblings beside them, their spouse and children below.
- **Person record**: the "Close family" box follows the same layout, with the person in orange.

## 0.52.1

- **Census, clearer small trees**: in "Close family", the suggested record is solid orange, its relatives named in the household are ticked in light green, the others are pale. A legend says so, and the blue and pink bars are gone from these trees.
- **Census, household tree**: it is now folded into one line above the household. A click opens it, and Stemma84 remembers your choice.

## 0.52.0

- **Disk space**: a new settings page shows the space left on the disk, in GB and as a percentage, and what Stemma84 uses. If backups are on another disk, it has its own gauge. A banner warns the owner when the disk is filling up: orange below 10% and 50 GB free, red below 5% and 10 GB.
- **Locking a backup**: it is never deleted automatically again, and cannot be deleted by mistake.
- **Backups before a restore**: only the last 3 are kept, in addition to the last 10 made before an operation. At the first backup after the update, the oldest are deleted.

## 0.51.2

- **Hautes-Alpes censuses (AD05)**: Stemma84 no longer suggests every image with the call number, but the page of the record. It compares the expected views with the file numbers in the import folder, and each image filed confirms the next ones. If the image is not in the folder, those of another town are no longer suggested instead.

## 0.51.1

- **Hautes-Alpes censuses (AD05)**: images in the import folder are now suggested. The record's call number gives a part (6 M 193/5, view 4), the file name only the general call number and another view (`FRAD005_6M_00193_0053.JPG`): Stemma84 suggests the images with the same call number, to look at before choosing.
- **Import folder**: a file from another department is no longer suggested when the call number is the same (6 M 239 exists in both Gard and Hautes-Alpes).

## 0.51.0

- **Census, household tree**: while you check a census, a small tree at the top of the page shows the whole household. You see at a glance who has a chosen record, who is still to confirm, who is not in the tree, and who the tree knows but the list does not name. Clicking a person takes you to their line. A link given only by the list is dotted.
- **Census, close family**: each suggested record shows their parents, siblings, spouses and children; those also in the list are ticked. Useful to tell apart two people of the same name.

## 0.50.2

- **Tree**: the buttons at the top right are aligned, at the same height.
- **Settings**: in the tables (accounts, share links, AI access, synchronisation, trees), the lines between rows are aligned across the full width again.

## 0.50.1

- **Whole tree view**: clicking a person now places them in the middle of the screen, without changing the zoom. The **Centre on another person** and **Main person** buttons move the view too.
- **Record open alongside**: it follows the person chosen at the top of the tree, in every view.

## 0.50.0

- **Richer family story**: it now tells the household of each census (who lived there, with their age), notarial deeds and estates (role, share, property, total), press articles, the time of births, marriages and deaths, twins, and witnesses without a record of their own. Every fact keeps its source.
- **No repetition**: a household or deed shared by several people is detailed once, then referred to. The text of a press article is only quoted if you tick the notes.
- **Privacy**: hidden people, the witnesses of a recent record and strangers in a recent census stay out of the story.
- **Stories already saved**: when you open them again, Stemma84 offers the new text for each person concerned. Nothing changes without you.
- **Great inventions**: the **Timeline** screens now also show the train, photography, the telephone, electricity, the motor car, cinema, the aeroplane, radio, television… with their date and reference. **Main events** keeps the principal ones, **Everything** shows about thirty. The story mentions two per life, with the historical landmarks.
- **Tree centred on the person**: clicking a card, or searching in the whole tree, now really places that person in the middle of the screen, even when their record opens alongside. The **See the whole tree** button shows everything.
- **Light or dark mode**: in **Settings → Display**, choose **Automatic** (like the device), **Light** or **Dark**. The choice is remembered on the device.

## 0.49.5

- **From one image to the next**: when a record, a census or a military record has several images, swipe the image, with a finger on a tablet or with the mouse. Transparent arrows also sit on the left and right of the image.
- **Page thumbnails**: in full screen, a row of thumbnails leads straight to the page you want. A button in the bar hides it.
- **Several sources for one event**: the viewer goes from one to the next without closing, with the right transcription.
- **Tablet**: in the viewer, two fingers enlarge the image.
- **Phone**: the viewer's Close button no longer goes off the screen.
- **Support the project**: a link to the donation page is in the top bar. Visitors using a sharing link do not see it.

## 0.49.4

- **A child attached to the wrong parents**: on the child's record, in Edit mode, the **Detach from these parents** button removes only the child. The couple keeps its marriage and its other children.
- **Removing a parent**: the crossed-out ⛓ icon now warns that this parent leaves the couple, for all the children.
- **Empty “Parents” block**: it no longer shows when reading; in Edit mode, you can remove it.

## 0.49.3

- **Census household on two pages**: the AI now tells Stemma84 which pages the household is on (4 at most). Stemma84 looks for each image in the tree and in the import folder, shows them beside the entry page and stores them together, in order. A page that cannot be found is pointed out.
- **Add the next page**: the same button is there when you enter a census or another record yourself.
- **Another household on this page**: when the census has several images, tick those the new household is on.

## 0.49.2

- **Dashboard: censuses**. A tile gives the number of households, of people recorded and of households to enter.
- **Censuses by year**: for each census, the households, the people, your ancestors found and those still **to find**. Click a number to open the households or people concerned.
- **Censuses page: filters and sorting**. Filter by town and by year; sort by town (the default), by year or by name of the head of household.
- If you have customised your dashboard, the two blocks come at the end.

## 0.49.1

- **Censuses of Saône-et-Loire (AD71)**: images in the import folder are now suggested. On a microfilm (`6MI007_0210_D.JPG`), the file counts the views of the whole reel and the website those of the commune: Stemma84 suggests the images of the same reel, to look at before choosing. For a name without a call number (`AD071_39_1921_0149.JPG`), it uses the department and the year.
- **Call numbers written with zeros**: **Attach a folder** and the AI also recognise `6M_00193` for call number 6 M 193.

## 0.49.0

- **Log of the AI's searches**: your assistant notes what it searched for, where and with what result, then reads it before searching again. It no longer does the same search twice.
- **New since then**: for each search, Stemma84 says what the tree has learned since about the person and close relatives. If that changes the search, the AI may start again, saying why.
- You see this log in **Follow-up → Archive log → By the AI**, and can remove a line. The AI's access must allow proposals.

## 0.48.1

- **Family messages**: a research task made from a message is now **private**. Share links and readers no longer see its text or the sender's name. Those already made become private too.
- **Private research**: the box now exists for any research task, in **Follow-up → Research**.
- **Put back to read**: a message already kept no longer makes a second note. The screen says the first one still exists.
- **Saved stories**: a person who left the tree and came back is no longer told twice.
- **Searching the records**: a name of several words (LE FEVRE) finds its variants without quotation marks.
- **Notarial deeds**: the total also counts "15 sous 6 deniers", "50 centimes" and "environ 300 francs", and says when a value is approximate.

## 0.48.0

- **"I know something"**: from a share link or a reader account, relatives can write to you what they know about a person. To be allowed for each access in **Settings → Accounts and sharing** (closed at first).
- **Follow-up → Messages**: you keep each message as a note, turn it into a research task to check, or refuse it. Nothing enters the tree without you.
- **Security**: text only, no files, in limited numbers. Only you read the messages: not readers, editors or the AI.

## 0.47.0

- **Notarial deeds and estates**: on a source of type **Notarial deed**, **Detail the deed** records the notary, the people with their role and share, the assets and their value. Marriage contract, will, inventory, division, estate, sale, lease…
- **Values of the time**: livres, sous and deniers, francs or euros. The total is worked out for you, less debts.
- **Leads**: heirs without a record, and children in the tree the deed does not name. No family link is created.
- **On the person's record**: a section gathers the notarial deeds that name them.
- **AI**: Claude details a deed from its transcription, in a single proposal to accept or refuse.

## 0.46.0

- **Saved stories**: in **Tools → Story**, **Save** keeps a story with your changes. You can keep several, open them again, rename them and make a copy.
- **Has the tree changed since?** When you open a story again, the screen shows each person whose record has changed, with the new text. You use it or keep yours. A passage you touched up is never replaced without your agreement.
- **Privacy**: saved stories cannot be seen by readers, share links or the AI.
- **Phone**: the story screen no longer overflows sideways.

## 0.45.0

- **Print the tree**: the tree's **Print** button prepares a fan, the ancestors or an hourglass, from A4 to A0, to print or save as a PDF. The preview follows every setting: generations, dates, places, Sosa numbers, colours, title.
- **One sheet per branch**: when the writing gets too small, the screen says so and offers to split. This goes back to the last known ancestors, with references from one sheet to the next.
- **A4 sheets to glue**: to make a poster with an ordinary printer.
- **Living and private people**: hidden by default when printing.

## 0.44.0

- **Search in the text of records**: in **Sources**, the search also covers transcriptions and notes. A highlighted extract shows under each source found. **Similar spellings** finds misspelt names. A box lets you search titles only.
- **Surname variants**: in **Settings → Dictionaries → Surnames**, say that DUPONT and DUPOND are the same surname. Search, duplicates, associates and record entry take it into account. No record is changed.
- **Associates**: a witness with the same surname as the family, with no known link, is pointed out from a single record.
- **AI**: Claude searches the text of records and gets short extracts, without opening each record.

## 0.43.0

- **Historical context**: the main events of French history (regimes, wars, epidemics and famines, laws) show at the bottom of the **Timeline** and in the tree's **Timeline** view, with the person's age. Each event has its reference. Regional events only show if the family lived there. One setting controls it: **Main events**, **Everything** or **Hidden**.
- **Your own local history**: in the **Timeline**, **Add a local event** records a flood, a factory opening, a fire. It shows for those who lived there, and can stay private.
- **Family story**: a **Historical landmarks** box adds a few events of the time to each life, with their references at the end.

## 0.42.2

- **From the record to the whole tree**: the record's **Tree** button is now **Whole tree** (A key). It always opens the whole tree, centred on the person and with them highlighted, instead of the last view used.

## 0.42.1

- **Import folder**: when checking a census or entering a record, choose the image among the files of the server's import folder. Stemma84 suggests the right one from its name (same image as the link, or same call number, view and year): click **This is the file**. The same choice exists on a source, on an event and in a new event's form.
- **Close family**: the record's small tree is now a box at the bottom right, always in view as you scroll. Click its title to fold it; on a phone, it is folded at first. It disappears while you are filling in a form.

## 0.42.0

- **Censuses menu**: all the census households in the tree, to search by name, town, address or year, and unfold with a click. At the top, the censuses already filed whose household is still to be entered, and the number of households read by the AI to check.
- **Checking a census proposed by the AI**: the page of the list can now be seen beside the household. If another household from the same page is already in the tree, its image is shown by itself. Otherwise, a **View the page at the archives** button opens it: then **drop** the downloaded image, or **paste** it (the image, its address or a screenshot). If the link leads to the image itself, **Download the image** gets it in one click. It stays alongside while you check and is filed with the census.
- **Opening the link in one click**: the online record opens from the proposal's card, at the top of the checking page and next to the **Link** field, without copying the address.
- **Entering a record**: an image can be pasted for other records too, and a record already in the tree without an image can be given one during entry.

## 0.41.0

- **Duplicate births and deaths**: when a person has two births or two deaths and only one has a source, **Tools → Clean-up** detects it and offers to merge them. The event with the source is kept, completed with the other; a different date or place is flagged first. Can be undone in the history.
- **Merging two people**: a research task noted on an event merged into another now follows it.
- **Privacy of links and limited accounts**: a record shared by a person shown and a hidden person kept the latter's name in its title (“Recensement - DUPONT Pierre”) and file names, visible in Sources, Media and people's records. These names are now removed. Nothing to redo: links already sent are fixed too.

## 0.40.0

- **Linking two people in the tree**: in the **whole tree**, choose two people with a click or by name. The path that links them stands out in thick lines, the rest fades, and a banner names the relationship (“… is the uncle of …”), by blood or by marriage.
- **Two shortcuts**: **Link to…** on the record open beside the tree, and **See in the whole tree** in the **Relationship** view.
- **Share links**: opening a link in a browser where you are already signed in no longer replaces your account without warning. Stemma84 asks first, with the choice **Stay signed in** or **Open the link**.
- **When visiting through a link**, a **Sign in to my account** button is at the top of the screen. Below a newly created link, a tip reminds you to try it in private browsing.
- **Presenting the project**: redesigned GitHub home page, a website in French and English, and screenshots throughout the wiki and the documentation, showing an invented family.
- **Support the project**: in **Settings → About**, the **Donate on Ko-fi** button opens the donation page directly.
- **A person's record**: a **Close family** box, below the name, shows a small tree of the parents, siblings, spouses and children. A click goes to the relative's record without changing menu, and Edit mode stays on. Click the box's title to fold it.
- **Deleting a person**: after **Edit**, a red **Delete** button is at the top of the record, next to **Done**. It was hidden in the name form. You are asked to confirm, and the history lets you undo: the deleted person keeps their name there, instead of a “?”.

## 0.39.4

- **AI proposals**: buttons above the list show only one kind of proposal: censuses, images, events, sources… **Check all** takes only those displayed. The filter stays in place when you come back from checking a household.
- **Proposals in order**: they are shown in the order to accept them, the first at the top; **Accept selection** follows the same order. A proposal that needs another says which, and can no longer be accepted too early. The AI can also propose a person and their events in one go.

## 0.39.3

- **Tree**: after a change in the record on the right, the tree keeps your zoom and the place you were looking at, instead of going back to the standard zoom. The same goes for opening or closing the record.
- **Reading a document**: in the viewer, the wheel zooms gently, around the pointer, and stops where you want. The − and + buttons also move in small steps, instead of jumping from 100 to 150, 200 then 300%. Drag the image to move it.

## 0.39.2

- **Entering a record**: the page is kept from the first field on (place, time or call number included). An impossible time is refused; “4:30 pm”, “noon” or “4h30” are understood. An entry sent twice after a lost connection no longer creates a duplicate.
- **Importing an archive**: if the page is closed too early, the server finishes filing the images. An import that replaces the tree also clears the history of the old one, which could no longer be undone.
- **Signing in**: a stranger typing wrong passwords no longer locks your account, unless they use very many addresses; those you usually sign in from stay open.
- **AI access**: the full export, the history, the laptops and the settings are now closed to it. Its tools do not change.
- **Tablet**: the tree's legend is folded at first, so that it no longer hides boxes. If you have already opened or folded it, your choice is kept.
- **Components**: the known flaws in outside components are fixed, on the server and in the tools that build the Windows application.

## 0.39.1

- **“Cause : Y” is gone**: some programs (MyHeritage, Family Tree) write “Y” to say that the event took place. Stemma84 no longer reads it as a cause on import, and removes the lines already imported when it starts.
- **Time through the AI**: when Claude reads the time of a birth, death or marriage in a record, it proposes it; nothing changes without your approval.
- **Safer backups**: an image damaged in the backups no longer prevents you from getting the tree back; it is copied again by the next backup. A backup is also made before merges, replacements and bulk deletions (at most one per hour).
- **Restoring**: accounts, share links and accesses removed since the backup no longer come back. You keep your current password.
- **Laptop**: an image whose sending was cut off is sent again at the next exchange. A record deleted on one side and changed on the other is listed in the conflicts, where you can restore it. The server's history can also undo what came from a laptop. Update both the server and the laptop; the first exchange asks for the whole tree again, once.
- **Merging**: the notes, details and causes of both events are kept, and a private event stays private. Undoing a merge also gives back the main person and the accesses limited to a branch.
- **Privacy**: “after 1920” or “between 1920 and 1960” is no longer enough to consider someone deceased. Sources that nothing cites are no longer shown to readers. People visible until now may therefore be hidden: add a death to them, even undated.
- **Updating**: the copy made before an update is no longer erased if the update fails several times, and a version that is too old refuses to open a more recent tree instead of risking damaging it.

## 0.39.0

- **“Getting the most from the AI” guide**: type “hello stemma84” to Claude, or open it in Settings → AI access. One conversation per task, which model, requests to copy, and where to start in your tree.
- **Fewer tokens**: the instructions Stemma84 gives Claude are about five times shorter; details are read only when useful.

## 0.38.0

- **Entering a census by household**: in **Enter a record**, choose **Census**, then an address, a year and one line per person (name, age or year of birth, occupation, relation to the head). People already known are suggested.
- **Arrivals and departures**: choose the same household in the previous census, and Stemma84 shows who arrived, who left and who stayed, with the reason when the tree knows it.
- **No family link without you**: they are offered with empty boxes. Servants and lodgers are kept by name, without a record, unless you decide otherwise. Everything can be undone in one click.
- **With Claude**: it looks for missing censuses, reads an image and proposes a whole household. You check it beside the image before saving; it cannot be accepted in one click or in a batch.

## 0.37.0

- **Entering a record beside its image**: a single page for a birth, baptism, marriage, death or burial, with the parents, witnesses, ages, occupations and residences. From Sources, Media or a person's record (**Enter this record**), or starting from a new file. On a computer and on a tablet.
- **Fewer duplicates**: people already in the tree are suggested with the reasons; you choose, nothing is linked by itself.
- **Checking before saving**: the list of everything that will be created or changed, and a choice to make when the record and the tree disagree. The record is cited as the source of every fact.
- **Undo the whole entry** in one click, right away or later in the history. The history also warns when something has since been attached to a record it would remove.

## 0.36.0

- **Conclusions on hard cases**: on a person's record, note the question, the evidence for and against with their records, your conclusion and its degree (certain, probable, possible, unresolved). The family story takes it up and says clearly what is only probable.
- **Associates** (**Follow-up → Associates**): witnesses and godparents who keep appearing in a family, and people at the same address, with the records. Leads only: no kinship is deduced.
- **AI**: an assistant connected to Stemma84 reads the conclusions (except private ones) and the associate leads. It cannot write them.

## 0.35.0

- **Archive log** (**Follow-up → Archive log**): record what you have gone through at the archives (town, record types, years, result), even when you found nothing, and filter to see whether you have looked already.
- **Visit plan** (**Follow-up → Visit plan**): your research to do, sorted by archive repository, town and register, to print or read on a tablet. Registers already searched according to the log are marked.
- **With Claude**: it checks the log before advising a register, and can propose adding or completing an entry, which you approve.
- A research entry can name its **archive repository**; with no choice, it is the departmental archives of its department.

## 0.34.0

- **Family story** (**Tools → Story** menu): Stemma84 tells part of the tree in sentences, to read, print or save as a PDF. Choose a person, then their ancestors, one side only, their descendants, their parents with their siblings and the children of each, or that person alone. Every fact refers to its source; what has none is marked, and the questions still open are gathered at the end. Photos, record images, notes and indexes are optional. Living people are left out unless you tick the box.
- **Touch up and copy**: the text can be corrected before printing, without touching the tree, and copied into Word.
- **Sending a record image through the AI**: an assistant with access to the file can drop it in the import folder, then propose attaching it; you always accept first. This uses a lot of your plan: above 20 KB, the assistant must tell you the cost and get your agreement, otherwise Stemma84 refuses the upload.

## 0.33.1

- **Help completed**: after replacing the whole tree with a GEDCOM import, the starting person of accesses limited to one branch must be chosen again. The AI access help states that an editor allowed by the owner can also connect their assistant.

## 0.33.0

- **Security fix, to install without delay.** An address written in a particular way made it possible to read the tree and its images without signing in, living people included. Nothing could be changed this way, and passwords and backups could not be reached. If your server is open to the Internet, update it now. All previous versions are affected.
- **Giving access to a single branch of the tree**: in **Settings → Accounts and sharing**, an account or a link can be limited to one branch. Choose the starting person, then **their whole side**, **their ancestors** or **their descendants**. A limited editor completes and corrects their branch; the rest of the tree is invisible to them and off limits. They have no GEDCOM import or export, no history, no merging and no backups. You see and undo their changes in the history.
- **Other editors' AI**: a box, unticked at first, lets an editor connect their own Claude assistant. This AI has the same limits as their account: in a branch, it only reads and proposes for that branch. Unticking the box cuts the access at once.

## 0.32.2

- **Windows application alone on a PC: no more password.** The tree opens directly, with no account to create. A password chosen earlier is removed the first time the tree is opened, even if it was forgotten. The Windows session protects the tree: give it a password if other people use the PC.
- Nothing changes on a server, nor in the application linked to a server: the password is still asked for.
- **Moving from a PC to a server**: a backup made on a PC without a password, restored on a server, keeps the server's username and password.

## 0.32.1

- **Forgotten your password?** A link on the sign-in screen lets you choose a new one with a **recovery key**. Create this key beforehand in **Settings → Security** and write it down: it is shown only once and works only once. A message reminds the owner until there is one. The phone code, if turned on, is still asked for.
- Without a key, the screen says what to do: ask the owner for a temporary password, or go through the server.

## 0.32.0

- **Windows application: two working modes**, chosen during installation. **On this PC only**: the tree is on the PC, without a server or the Internet. **Linked to my server**: you work directly on the server's tree, as in the browser. You can change this later in the **File → Working mode** menu.
- **Carry on without a connection**: in linked mode, a copy of the tree and the images is kept up to date on the PC. If the server stops answering, the application offers to carry on with this copy; when the server is back, it sends your changes and carries on there.
- **Same sign-in as in the browser**: in linked mode, there is no longer a separate account to create or a key to copy. You give the server's address and your usual username and password. They also open the PC's copy, and a password changed on the server follows.
- **Server**: update it to 0.32.0 too. With an older server, a password change does not follow on the PC.

## 0.31.1

- **Duplicate records, with the AI**: when the same record exists twice and one of them is empty, Claude can propose deleting it. You confirm twice: **Accept** shows the two records side by side, then **Yes, delete this duplicate** deletes it. A record that still has an image, a citation, a transcription, notes or linked research is always kept, and **Accept selection** leaves these proposals aside. The deletion can be undone from the history.
- **Data check**: the **Duplicates** tab reports records possibly entered twice (same repository, call number and view), with a link to each. The link to the record is also there for sources cited by unrelated events.
- **Dashboard: large families**. The ten couples with the most known children, with the years of the births. A click on the number opens the list of children.
- **No duplicates on import**: before creating a record for an image (**Attach a folder**, or an AI proposal), Stemma84 checks whether it is already in the tree. If it may be, it asks you: use the existing record, which receives the image and is cited on the event, or create a new one. Nothing is stored without your choice.
- **AI proposals**: the checkboxes are on the same line as their text again.

## 0.31.0

- **Several trees**: in **Settings → Trees**, create completely separate trees, on the server as well as in the Windows application, even without a server. People, images, accounts, shares, AI access and backups never mix; only your owner account is common. Your current tree keeps its place and address.
- **Moving between trees**: a list appears at the top of the screen as soon as there are two. The Windows application reopens the last one used.
- **Deleting a tree**: it is first set aside and can be put back. Erasing it for good asks for a second confirmation.
- **About**: a new settings tab, also opened by clicking the version number, with the documentation, the source code and the ways to take part in or support the project.
- **Up-to-date Windows application**: once a day it checks whether a new version is out and offers to download it. You can also ask from the **Help** menu or in **About**, and turn the automatic check off.
- **Going back in the tree**: after changing the central person, **Previous person** returns to the one before, and an arrow goes forward again. Your path is kept when you open a record full screen and come back.
- **Width of the record next to the tree**: set it by dragging the bar between them; the choice is remembered. On a large screen, the record can switch to two columns.
- **Windows installer**: the last page soberly recalls how to take part in or support the project.
- **Settings tabs**: they wrap instead of overflowing.

## 0.30.1

- **Clearer whole tree**: union dates and places no longer cover each other, boxes and lines have more room, and branches are arranged so that lines cross less. When you choose a person, the lines of other families fade.
- **Legend on every drawn tree**: at the top left, it explains the colours, the double line, the dashes and the other marks of the view. A click folds it.
- **Zoom**: you can enlarge twice as much as before, and the more you zoom, the more details the box shows: full dates, places, occupation, unions, children, parents, photo.
- **Left menu**: **Follow-up** and **Tools** can be folded, and **Reduce** leaves only the icons. The menu stays on screen when the page scrolls.
- **Sources**: a new filter by record type (births, baptisms, marriages, deaths…), several at once if needed.
- **Research to finish**: when a cited record has its image and permalink, the person's page suggests marking the research for the event as finished.
- **A birth on every new record**: it is created empty with the person, and is completed when you enter the date.
- **Deaths and births to add**: at the top of **Corrections**, Stemma84 suggests a death for people concerned by a date more than 100 years old, and a birth for records without one. Add them one by one, all at once, or dismiss them.
- **Age in the trees**: with an "about" date, the age at death could be wrong by a few years.
- **Given names page**: it no longer overflows on a phone.

## 0.30.0

- **People named in a record**: witnesses, godparents, informant, officiant or a relative mentioned can be linked to the record if they are in the tree, with their role and details. Do it from the page of the record, or from the event on a person's page in Edit mode.
- **Suggestions from the transcription**: when the record is transcribed, Stemma84 suggests the people of the tree it seems to name. Nothing is linked without your approval.
- **On the person's page**: the new **Named in other records** section lists the records in which the person appears, with a link to each.
- **AI connector**: Claude can suggest these links, change them or remove them.
- **Downloading the image of a record**: at your request, Claude proposes the image of a record found online, and your server downloads and stores it when you accept. Some sites refuse automatic downloads: you then have to fetch the image yourself.

## 0.29.6

- **Every given name in the tree**: the new **Tools → Given names** page, also opened from the dashboard with **See all given names**, lists them from the rarest to the most given in France, or the reverse. For each one: its feast day, births in France since 1900, how many people bear it in the tree and their years of birth. You can show only men or only women, and clicking a name opens the list of its bearers.

## 0.29.5

- **Dates**: a date typed in one block, such as `14051989`, is accepted and converted to 14 May 1989. Those saved as they were before version 0.29.4 are still reported in the data checks: open the event and save it to convert them.

## 0.29.4

- **Duplicate couple**: adding a partner to a father, then choosing that same person as the mother of one of his children, created the same couple twice (the parents appeared twice in the tree). The two are now joined at once.
- **Data checks**: for a “Couple entered twice”, the **Join** button makes them one, with the children, events, notes and sources of both. The history lets you undo it.
- **Dates**: a date is no longer checked while you type, but when you leave the field or press Enter. A date in one block, such as `14051989`, is refused; those already saved that way are reported in the data checks ([issue 1](https://github.com/brice30/stemma84/issues/1)).

## 0.29.3

- **Wiki**: the [project's wiki](https://github.com/brice30/stemma84/wiki/English) gathers the first steps, a page per screen, installation and common questions, in French and English. It follows the 0.x versions.
- **English**: the guides are translated, and the menus, messages and installer of the Windows application are in English when Windows or the application is.
- **Help**: the change history is correctly described as being in the **Follow-up** menu, and no longer in **Tools**.

## 0.29.2

**Dashboard**
- Figures and names lead to what they count. A click on a given name opens the people who bear it; the same goes for surnames, occupations, generations, regions, births and deaths, unions, age gaps and twins. Below each name, the list says why the person is there.
- A town opens its record in Places. Recent or empty sources, unused media and a department's research open their screen already filtered.
- **Related couples**: a click on the relationship unfolds the two lines.

**People**
- New **Generation** list: show only the ancestors of one generation, in Sosa order.

**Record images**
- The bin on an image, in a source's record or in an unfolded event of a person's record (Edit mode), removes it from that record only, after confirmation. The record, its citations and its transcription stay. If the same page is also stored in another record, the question says so and that copy is not touched.
- **Remove** keeps the file and can be undone: at once with **Put the image back**, or later from the history. **Remove and erase the file** remains possible.
- Claude can propose to remove an image (`remove_image`). The proposal shows the image concerned, and **Show the record** opens on it.

**Help**
- The help explains how to correct a child attached to the wrong parents: remove the child from the couple, from the father's or the mother's record.
