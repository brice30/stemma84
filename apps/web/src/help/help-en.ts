/** Built-in help texts (the "?" button), in English. Same keys as help-fr.ts. */
import type { helpFr } from "./help-fr.ts";

export const helpEn: Record<keyof typeof helpFr, string> = {
  "help.open": "Help: {title}",
  "help.close": "Close",

  "help.dashboard.title": "The dashboard",
  "help.dashboard.body": `The home page sums up your tree: how many people, ancestors and sources, what is left to do, and charts showing where your family comes from.

## Reading the dashboard
- Each **tile** gives a key figure (people, ancestors, events, unions, sources, places, media, censuses, research, corrections, backup). The **Details** link opens the matching screen.
- The **charts** (births and deaths per quarter century, ancestors by generation, origin of the ancestors…) show their figures on hover; some unfold into a table.
- Anything with a **dotted underline**, the lines of the rankings and the bars of the chart can be clicked: a first name, a generation, twins… open the **list of the people concerned**, with the reason under each name. A place opens its page in Places. **Back** returns to the dashboard.
- The **Ancestors** tile counts the ancestors of the **main person** (usually you). The **Change the main person…** button lets you choose them.
- **Most original first names**: the names in the tree least given in France since 1900, according to Insee, with the people who bear them. A typing mistake may slip in: correct it in **Settings → Dictionaries**. **See all given names** opens the full list, with feast days.
- **Ancestors by generation** gives the **pedigree collapse**: the share of ancestors already counted elsewhere, because two lines meet.
- **Related couples**: spouses who share an ancestor, sorted by degree, period or place. **Crossings between branches**: two of your blood relatives who formed a couple without being related to each other, for instance an uncle on the father's side and a cousin on the mother's side.
- **Multiple births**: twins, triplets…, their share of all deliveries, sexes, periods, branches and survival at one year.
- **Large families**: the ten couples with the most known children (five at least). Click the number to see the children, or a name to open a parent's record.
- **Censuses by year**: the households and people recorded, then your ancestors found and those **to find** (alive that year, but absent). Click the number to see whom to look for. A list may be missing from the archives, and an ancestor may have lived outside France.

## Limiting to a period
1. At the top right, type the first and last year (for example 1700 and 1850).
2. Dated figures (events, births and deaths, marriages, censuses, origin of the ancestors) then only count that period.
3. The cross clears the period.

## Arranging the page
1. Click **Customise**.
2. The arrows move a block, the cross removes it.
3. **Add a block** puts back a removed block; **Default layout** restores the original order.
4. Click **Done**. The layout is kept on this device.`,

  "help.people.title": "People",
  "help.people.body": `The list of everyone in the tree, sorted by surname.

## Finding someone
- Type a surname or given name in the search box at the top: the list narrows as you type (accents do not matter).
- The **A to Z bar** jumps to the surnames starting with that letter.
- The coloured bars next to a name show how complete the record is; a green ✓ marks a record flagged **finished**, an orange badge the number of pending research tasks and corrections.
- The **Generation** list keeps only the ancestors of one generation (1: the main person, 2: their parents…), in Sosa order: a missing number is an ancestor to look for.
- The **Show** list keeps only **related spouses**, **children of related couples** or **multiple births**. The badges “Related” and “Twins” also mark them in the list.

## Opening and creating a record
- Click a name to open the **record** next to the list.
- **+ New person** (above the list): type the given names, surname and sex, then create the record. It opens, ready to be completed; an empty birth is already there.
- Names are formatted automatically: surname in capitals, given names capitalised.

To link the person to their family, open the record and use the **Parents** and **Unions** sections (see the record's help).`,

  "help.person.title": "A person's record",
  "help.person.body": `The record opens **read-only**: the person's life on the left (events, sources, notes), their family on the right (parents, siblings, unions and children).

## Reading
- Click an event to **unfold** it: full date, place, details, cited sources. Click again to fold it.
- The **dot** before an event shows whether it is complete (filled), to complete (orange: hover to see what is missing) or empty.
- On iPad, **holding the Apple Pencil over a name**, without touching the screen, shows a small card: years, birth, death, parents.
- **Close family**, at the bottom right: a small tree, always in view as the record scrolls, of the parents, siblings, spouses and children. A click opens the relative's record without leaving the screen, and **Edit** mode stays on. Click the title to fold the box; your choice is kept.
- Relatives' names open their record; the **Whole tree** button (or the A key) opens the whole tree, centred on the person.
- **“Related, degree 6”** on a union: the spouses share an ancestor. Click to see the relationship, the civil and canonical degrees, the inbreeding of the children and both lines. **“Crossing”**: both spouses are related to the main person, but not to each other.
- **“Twins with…”** above the siblings leads to the other children of the same birth.

## Editing
1. Click **Edit**, at the top right: the editing controls appear. The mode stays on when you move to a relative, until **Done**.
2. **Click the date or the place** of an event, the given name or the surname, to change it on the spot: **Enter** saves, **Esc** cancels, **Tab** saves and moves on.
3. The pencil ✎ opens the full form: next to the name (identity), on the line of an event, next to a note.
   To **delete the person**, the red **Delete** button is at the top of the record, next to **Done**. You are asked to confirm, and **Follow-up → Change history** lets you undo.
4. Above the events, buttons suggest what is missing: **+ Birth**, **+ Death**, **+ Occupation**, **+ Other event…**
5. The event form shows the type, the date, the place and the record images; the rest is under **More details**. **Save and add** (Shift+Enter) chains several events.
   **Age in the record**: write it as the record does ("52 years", "3 months", "about 40"). Without it, the age is computed from the birth and shown in italics; an orange triangle flags an age that does not match the dates. Without a birth date, the birth is **estimated** from the age in the record; **Save as the birth** keeps it.
   **Notes**: the bar above the text box sets bold, italic, lists or adds a link (also Ctrl+B, Ctrl+I). HTML notes imported from Heredis are shown formatted.
6. In every form: **Enter** saves, **Esc** cancels (Ctrl+Enter in a text area).
7. The **labels** under the name (finished, private, no descendants…) switch on and off with one click. **Add a photo**, at the top of the record, sets a portrait.
8. On a tablet or phone, **swipe left** on an event, a note or a citation: **Edit** and **Delete** appear, even outside Edit mode. A swipe all the way across deletes at once. After a deletion, **Undo** stays at the bottom of the screen for a few seconds.

## Military register
In Edit mode, **Military register** (**Military service** section) opens a form that follows the French military register (registre matricule):
- the **Military service** note: class, service number, recruiting office, level of education, draft board decision, details of service, campaigns, wounds, decorations, successive addresses;
- the **Physical description** note: hair, eyebrows, eyes, forehead, nose, mouth, chin, face, complexion, height, distinguishing marks;
- if the person has none yet, the **Military service** event (date of enlistment, place, unit).
Both notes show apart from the other notes, one field per line. A note already titled "Military service" or "Physical description" is reused: whatever it holds outside the fields is kept. Leave empty what the record does not give; cite the source on the event.

## Adding family
1. In edit mode, under **Parents**: **Add the father**, **Add the mother**, **Add a brother or sister**.
2. Under **Unions**: **Add a spouse**, then **Add a child** under the union.
3. Choose **New person** (created on the spot) or **Person from the tree** (searched by name).
   For a new child, the **date and place of birth** are typed in the same form; for a married spouse, those of the **marriage**. **Add and add another child** chains a family of siblings.
4. The crossed-out ⛓ icon removes a link without deleting the person. For a child with the wrong parents, see below. **Delete this union** appears under an empty union: no spouse, no child, nothing attached.
5. **Twins, triplets…**: Stemma84 recognises them when the dates of birth are complete and within one day. **Confirm** or **Dismiss** settles it; when a date is missing, **Multiple birth…** lets you tick the siblings born at the same time.

## A child has the wrong parents
1. Open the **child's** record, then **Edit**.
2. Under **Parents**, click **Detach from these parents**, then confirm. The couple keeps its marriage and its other children.
3. To attach the child to the right parents: on the record of one of them, under the right union, **Add a child**, then **Person from the tree**.

**Careful**: the crossed-out ⛓ icon next to the father or mother does something else. It removes that parent from the whole couple, so from **all the brothers and sisters** too; Stemma84 warns you first. If you made a mistake, undo it in **Follow-up → Change history**.

## Citing a source
1. On the line of an event without a source, **+ Source**; or, with the event expanded, **+ Cite a source**.
2. **New source**: the title is suggested, in French ("Acte de naissance - DUPONT Jean" for a birth record); fill in the archive, the reference, the image number and the link.
3. Or **Source from the tree** (open first when the tree has sources): sources naming the people are suggested; arrows and Enter choose. One record often proves several facts (a marriage also names the parents).
4. Set the kind of evidence and the reliability, then save.

The pencil of a citation also edits the **repository, call number, view and record number** of its source, without leaving the record.

The **record images** are part of the event: expanded, it shows their thumbnails (a click opens the viewer). In edit mode, the bin on a thumbnail removes the image from the record, and **Add the image of the record** (or a file dropped on the event) stores it in the cited source, and creates the source of the record if there is none yet. The **Record images** field of a new event does the same when saving.

## Seeing all of a person's documents
At the top of the record, **Documents (5)** opens all the images of their records, by date: events, unions, sources for the person, and records where they are named (witness, godparent, notarial deed, census). The number counts records; one of two pages counts once. **Record type**, in the bar, keeps only one kind. People with the same name are never mixed up.

Under **Sources for the person**, each source shows its thumbnails; clicking its title opens the source.

## Merging a duplicate
In edit mode, **Merge…** merges another record (the same person entered twice) into this one. Choose the duplicate: a table sets **person 1** (this record, which stays) against **person 2** (which disappears). For **each detail that differs** (given names, surname, sex, title, labels, birth, baptism, death, burial…), tick the one to keep; for an event, both can also be kept. Nothing is ticked in advance. **Swap 1 and 2** keeps the other record instead.

Everything else of person 2 moves to person 1: other events, notes, sources, media, research, unions and parents. Two unions with the same partner become one, with all the children. The name left out stays as another name, and the notes of an event set aside are added to those of the event kept. Two confirmations are asked before applying; the merge can then be undone from **Follow-up → Change history**. A person is not merged with their partner, parent or child.

## Conclusions (hard cases)
In **Edit** mode, **Write a conclusion** records the question, the evidence for and against with their records, your conclusion and its degree: **certain**, **probable**, **possible** or **unresolved**. It changes no link. The family story takes it up and says what is only probable. An assistant connected to Stemma84 can read it, unless it is private, and propose one: nothing is saved without your agreement.`,

  "help.tree.title": "The tree",
  "help.tree.body": `The tree shows the family around the person in the centre. The view bar at the top changes how it is drawn; the choice is remembered.

## Views
- **Ancestors**: ancestors above (1 to 15 generations), siblings on the left, spouses and children on the right.
- **Hourglass**: ancestors above, descendants below.
- **Descendants**: children, grandchildren… with all their spouses.
- **Compact**: all the descendants of one ancestor at once, with everyone's relationship; **From** picks the starting ancestor.
- **Whole tree**: everyone in the tree, each once: siblings, spouses, their parents and their children. Branches linked to no one else are below, people with no link at the very bottom. From afar, each person is a coloured rectangle: zoom in to read. Each union has its own line colour, so you can follow it where lines cross; clicking a person thickens the lines of their unions and parents. **Find someone in the tree** brings the view to a person.
- **Fan**: ancestors in a circle, best for 10 generations and more; the opening can be set (180°, 240°, 360°).
- **Relationship**: how the person in the centre is related to someone else, drawn from the common ancestor. **See in the whole tree** shows the same path in the middle of the whole family.
- **Timeline**: the person's life in order, with their age and their relatives' events.

## Linking two people
1. In the **whole tree**, click **Link two people**. From a record open beside the tree, **Link to…** takes that person as person 1.
2. Click person 1, then person 2, or choose them with **Find someone in the tree**.
3. The view frames the path that links them, in thick lines; the rest fades. The banner names the relationship, by blood or by marriage.
4. Clicking a name in the banner changes that person, the arrows swap the two. The **cross** or the **Esc** key leaves.

While choosing, a click does not open the record. Once both people are chosen it does again, and the path stays on screen. If two people are related in several ways, only the closest link is shown.

## Marks
- **The more you zoom, the more the box says**: full dates, places, occupation, unions, children, parents.
- The **legend**, at the top left of the drawing, explains the colours and lines of the view; a click on **Legend** folds or opens it.
- **Double line** between two spouses: they share an ancestor. **Dashes**: crossing, both spouses are relatives of the main person but not of each other.
- **×2, ×3**: the person appears several times in the view; hovering lights up all their places. In the whole tree, where everyone is drawn once, the figure counts their places among the main person's ancestors.
- **Twins** start from the same line and bear the badge “Twins”.
- These marks can be hidden in **Settings → Display**.
- **Print**, above the tree, prepares the view shown for printing, with its own help.

## Moving around
- **Drag** (mouse or finger) moves the tree; the **wheel**, a pinch or the − and + buttons zoom; **See the whole tree**, next to them, shows everything.
- **One click** on a card opens its record alongside without moving the tree; **Centre**, at the top of the record, puts the person in the middle. The **Auto-centre** button above the tree does it on every click; the choice is remembered on the device.
- **A double click** opens the record full size, in edit mode. The **cross** on the record, or a click on the **background of the tree**, closes it.
- **Record width**: drag the small bar between the tree and the record; a double click on it restores the original width. The choice is remembered on the device.
- **Previous person**, below the name, goes back to the person who was in the centre before; the arrow next to it goes forward again. The arrows at the very top of the screen change screens instead.
- **Main person** recentres the tree on you; the person in the centre can also be set as the main person (Sosa 1).

## Adding relatives
- First switch to **edit mode**: the **Edit the tree** button (pencil) at the top, or the **E** key. The button turns into a coloured **Edit mode** while it is on; the choice is remembered. Outside this mode the tree is safe to browse.
- The **dotted "+" boxes** are unknown parents: click to create them or pick them from the tree.
- The small round **+** in a card's corner offers Father, Mother, Spouse, Child, Brother or sister.
- For each: **a new person** (name, sex, and if known birth and death date and place), or **someone already in the tree**, searched by name. For a child, the link (biological, adopted…); for a partner, the kind of union and the marriage. It is saved at once.
- The **Add a child** and **Add a spouse** buttons are above the tree; the **Union** list picks the couple the child is added to.`,

  "help.sources.title": "Sources",
  "help.sources.body": `All the sources of the tree: records, registers, censuses, documents. A cited source proves an event or a fact.

## Finding a source
- The search box looks in the title, the reference and the archive.
- **Also in the text of records**: the search also covers the sources' transcriptions and notes. An extract shows under each source found, and the words are highlighted right into the transcription.
- Every word typed must be there; “in quotation marks”, they must follow each other. “labour” finds labourer and labours.
- A surname also finds its **variants** (Settings → Dictionaries → Surnames).
- **Similar spellings** also accepts what sounds or is written almost the same: DUPONT, DUPOND, DUPON.
- **Filters**, under the search: for each criterion, choose “with” or “without”: **transcribed** or **not transcribed**, **with images** or **no image**, with or without call number, cited or not, private or not. **Record type** keeps only births, baptisms, deaths… (several at once if you like). Several filters combine: for example **With images** and **Not transcribed** give the records still to transcribe. The number next to each choice tells how many sources you would get. Click again to remove a filter; **Show all** removes them all.
- On each line, **T** marks a transcribed source and **M** a source with images (markers set in Settings → Display).

## Creating a source
- The easiest way: from a person's record, **+ Cite a source** under the event; the title and type are suggested.
- Or here: **+ New source**, for a source to cite later.
- Paste the online record's **link**: when it contains the call number and the view (often the case), the form suggests them below; **Use it** fills the fields.

## A press article
Choose the **Press** type: the form then asks for the **newspaper**, the **issue date**, the **kind of article** (death notice, obituary, news item, legal notice…), the **page** and the **column**. The title is built on its own: “Death notice - Le Petit Exemple - 14 July 1934”.
A Gallica or RetroNews link often gives the page, the date or the newspaper: the form suggests them below the link; **Use it** fills the fields.

## Source titles
Titles are in French, like "Acte de naissance - DUPONT Jean Pierre" for a birth record, and update by themselves when a name is corrected. To keep a title of your own, untick **Automatic title** in the source form.

The record's images are renamed along with the title; their original name is kept.

If a source is cited by two events of the same type for different people (two marriages for a single record), its title keeps the people of its original title, or no longer changes. **Data check** flags it: remove the wrong citation.`,

  "help.actEntry.title": "Entering a record",
  "help.actEntry.body": `Fill in a single page beside the image of a record: birth, baptism, marriage, death, burial, or a census household.

- Open the record from **Sources**, **Media** or a person's page, then **Enter this record**; or **Enter a record**, at the top of the source list, to start from a new file.
- Zoom the image with the wheel or two fingers. Drag its edge to give it more or less room.
- As soon as a name is typed, similar people in the tree are suggested with the reason. Nothing is linked without your click: choose **This is the person**, otherwise a new person will be created.
- A witness, declarant, godfather or godmother without a person record is named in the note of the record. If it is the father or someone else on the page, say so in the list next to their role.
- **Check before saving** shows everything that will be created or changed. When the record and the tree disagree, you choose. Nothing is written before **Save the record** (**Save the household** for a census).
- A birth is estimated from the age when the tree has none; untick it to leave it empty.
- The record is cited as the source of every fact. **Undo the whole entry** removes everything at once; later, go to Follow-up → History.
- Your page is kept on this device until it is saved. The image of a new file has to be chosen again.

## A census, household by household
1. Choose **Census**, then the year, the town and the address.
2. One line per person, in the order of the list; the first is the head of household. In "Age or year of birth", type **35 years** or **1866**.
3. The head and their family get a person record; a servant or lodger is kept by name, in this household. Every line can be changed.
4. **Household tree**, above the lines: click to open it, everyone is in their place. Green background ✓: record chosen; green border ?: to confirm; dashed +: no record; pale: in the tree but not in the list. A dotted link is given only by the list. Click a person to go to their line. **Close family**, under each suggested record, helps you recognize the right one: it is solid orange, its relatives named in the household are ticked, the others are pale. These trees link nobody.
5. **The same household in the previous census**: choose it to see who arrived and who left. A reason is given only if the tree knows it.
6. **Check before saving** offers the family links, with empty boxes: only those you tick are created.

- **The household continues on the next page**: click **Add the next page** above the image. The images are stored together, in order. When the AI announces several pages, they show by themselves if Stemma84 finds them; otherwise it says which one is missing.
- On a person's record, unfold the Census event, then **Show the household**.
- **Another household on the same page**: after saving, **Another household on this page** keeps the image. If the census has several images, tick **This household is on this page** on those of the household.
- To correct a saved household, open it in **Censuses**, then **Edit this household**.

## Checking the households read by the AI
1. In **Censuses**, click **Start**. The households follow one another, family by family, from the oldest year to the most recent.
2. Compare the list with the image. The safe lines are already ticked; the pencil corrects one.
3. Answer the questions in orange. The small tree appears only there. On the keyboard, type the number of the answer.
4. **Matches the image, next** (Ctrl + Enter) saves and opens the next household. **Later** moves on without saving. **Undo** removes the last household saved and reopens it.

- Nothing is created or linked without your click. **What will be saved** gives the details.
- **Is the image missing?** If you have already put it in the import folder, Stemma84 recognizes it by its file name: **This is the file** shows it. Otherwise, **Import folder** lists all its files. If the image is not in the tree, **View the page at the archives** opens it; download it and drop it here, or copy it then **Paste**, to keep it alongside. When the link leads to the image itself, **Download the image** is enough. You can also **Save without an image, next**.`,
  "help.deed.title": "Notarial deeds and estates",
  "help.deed.body": `A marriage contract, a will, an inventory or a division often says more than civil registration: who inherits, what share, and what the family lived on. Stemma84 keeps this **on the source**, as the deed writes it.

## Detailing a deed
1. Open the deed in **Sources**. Its type must be **Notarial deed**.
2. Click **Detail the deed**, then choose the **kind of deed**: marriage contract, will, deed of gift, probate inventory, division, estate declaration, sale, lease, loan or annuity, receipt, guardianship.
3. Write down the **notary**, their town, and the **registration**: it helps to find the deed in the indexes.
4. **People**: one line per name, with their role (deceased, heir, seller, witness…), the relationship written in the deed and their share. Those the source already concerns are suggested.
5. **Link to a record**: the deed then shows on that person's record, under **Notarial deeds and estates**. A name without a record stays written down.
6. **Assets**: one line per asset, with its value as the deed writes it.

The date of the deed is that of the source (**Date of the document**).

## Values
- "1 200 livres 10 sous 6 deniers", "350 fr. 50" or "20 000 euros" are understood, and the **total** is worked out for you. Debts are taken off.
- Livres, francs and euros are never mixed or converted.
- A value Stemma84 cannot read ("3 écus") stays written, and the screen says it is not counted.

## Leads, never links
- **No record** points out an heir, a seller… the tree does not know yet.
- **Children in the tree the deed does not name**: when a deceased person and their heirs are entered, Stemma84 compares with their known children. A child who died before the deed is not mentioned.
- None of this creates a family link: attaching people is up to you.

## Privacy
For a reader or a share link, a hidden person leaves an empty line, and the deed's assets are hidden with them. In a recent deed, names without a record and assets are always hidden.`,

  "help.source.title": "A source's record",
  "help.source.body": `Everything known about a source: its references, images, transcription, and who cites it.

## Adding images of the record
1. First fill in the archive, reference and image number (pencil ✎): they are used to name the file.
2. Click **Add images** and choose the photos or scans (JPEG, PNG, WebP, TIFF, BMP or PDF, 30 MB at most). A TIFF or BMP is converted to JPEG when it is stored, at full resolution; a multi-page TIFF gives one image per page.
   **Choose from media** takes an image already in the tree instead (the same page as another record, for example): search it by file name, record, person or view, then **Choose**. It stays in its record, and a copy is stored in this one under its name. **Import folder** takes an image you copied into that folder on the server; it leaves the folder once filed. The same buttons exist on an event in Edit mode and in the new event form.
3. The files are copied, renamed and stored automatically in the media folder.

Clicking a thumbnail opens the **viewer**: the magnifier or a double click shows actual size, two fingers enlarge, Esc closes. When there are several images, **swipe** the image (finger or mouse), or use the arrows on it, those of the keyboard or the thumbnails at the bottom; a button in the bar hides these thumbnails. An enlarged image moves instead of changing: use the arrows then.

## Removing an image
The bin on a thumbnail, in the source or in the expanded event of a person's record (Edit mode), removes the image from this record only, after a confirmation. The record, its citations and its transcription stay; so does the same page stored in another record.
- **Remove** keeps the file. **Put the image back** undoes it at once; later, use the change history.
- **Remove and erase the file**: only a backup could bring the file back.

## Transcribing the record
1. Click **Transcribe**: the image is shown large, the text box next to it.
2. Zoom with the **wheel**, two fingers, or with **−** and **+**, move the image by dragging it.
3. The **[illegible]**, **[?]**, **[sic]**, **[…]** buttons insert these marks at the cursor.
4. **Ctrl+S** or **Save** saves.
5. The viewer opened from the record image, in an event of the person's record, lets you transcribe too. On iPad, the Apple Pencil writes by hand in the text box.

## Annotating the image
1. In the viewer, click **Annotate**: pen, highlighter, eraser and four colours appear under the bar.
2. Circle, underline, highlight. With the Apple Pencil, the stroke gets thicker as you press; a finger moves the image instead.
3. **Undo** (Ctrl+Z) removes the last stroke. Everything saves by itself; the original image is never changed.
4. **Done** to stop. The eye in the bar hides or shows the annotations.

## Cited by
The events and people citing the source, each with a link to the record. Deleting a source also removes all its citations.

## People named in the record
Witnesses, godparents, informant, relative mentioned: **Link a person named** links someone of the tree to the record, with their **role** and details. The record then appears on their page, under **Named in other records**. When the record is transcribed, the people it seems to name are suggested: check that it is not someone else with the same name. The same button exists in the unfolded event of a person's page, in Edit mode.

## People named in an article
For a press article, the list is called **People named**. **Link a person named** picks a person of the tree, or creates one (given name, surname, sex), and records their **role** as the article puts it (“the deceased”, “his widow”, “his son-in-law”). The article is added to the sources of their record and shows on their timeline, at the issue date. A person created here still has to be linked to their family from their record.`,

  "help.media.title": "Media",
  "help.media.body": `All the images of the tree as thumbnails: record images (stored in their source), portraits and images of places.

## Browsing
- **All**, **Records**, **Portraits** and **Places** filter; **Unused** joins them when some images are used nowhere. The search looks in names, source titles, places and file names.
- **Record type** keeps only births, baptisms, marriages… based on the linked record, a kind of place image (land registry map, postcard…), or what is **without a record**. A page holding several records appears under each. **Sort by**: date added, type or name.
- The list shows four rows of images; the next four come as you scroll. Thumbnails are small copies; the original is never changed and opens in full quality.
- Under each thumbnail, the title opens the source and the names open the records.
- A page that holds several records is marked **2 records** (or more), with the other records under the thumbnail.
- Click an image to enlarge it; swipe it, or use the arrows, to go to the next one. Esc closes.

## Deleting an image
The bin on a thumbnail asks **Also delete the file on the server?** "No" removes the image from the tree and keeps its file; "Yes" erases the file, which only a backup could bring back. To sort everything at once: Tools → Clean-up.

## How files are filed
Records are filed by type, then by département number: **naissances/30**, **mariages/84**… Abroad, by country: **naissances/Autriche**. With no known place: **naissances/sans-departement**. If images remain to be filed, the owner sees the list at the top of the screen and decides; nothing moves before.

## Attaching a folder of well-named images
If you already have a folder of record images named in French, like "AD30_5E1234_0071_naissance_DUPONT_Jean.jpg" for a birth:
1. Click **Attach a folder**, then **Choose the folder…**. Nothing is sent at this point: only the file names are read.
2. Stemma84 reads the département, reference, image number, record type and person from each name, and suggests the matching source (or one to create).
3. Check the table: untick what does not fit, choose when several sources are possible. **Already in the tree?**: the record may already exist; say whether to use it or create a new one, to avoid a duplicate.
4. Click **Attach the … ticked files**: the files are sent one by one and stored. The order of each record's images is checked at the end.

## The order of a record's images
- Recto, verso, successive views: each image takes its place from its file name (view 0071 before 0072, recto before verso).
- To change the order, **drag** a thumbnail in the source (or in the event, in Edit mode), or use the ‹ › arrows under it. The ✥ button moves it to another source.
- **A page that holds several records** (a baptism and a burial on the same view): the ⧉ button under the thumbnail also attaches the page to another record, suggesting sources with the same call number first. Each record gets its own copy, under its own name. Under the thumbnail, **Same page as:** lists the other records of the page. When a source has a call number and view already stored for another record, its page offers the image: **Attach to this record**.
- **Image order to check**, at the top of this screen, lists the records whose order does not follow the file names; **Put back in name order** restores it.`,

  "help.places.title": "Places and the map",
  "help.places.body": `Two tabs: **Map** and **Places index**.

**Places index** (as in Heredis): all places in a table, sorted by clicking a column title. The **S** column shows the subdivisions (yellow dot: at least one is on the map). Choose a place (Ctrl or Shift for several), then **Edit**, **Replace with…** (merge duplicates: the events and images move to the other place), **Show on the map**, or **Delete unused places**. A single place chosen shows its **subdivisions** (address, hamlet, locality): the pencil renames or places them, for all their events.

**The place sheet**: **Search OpenStreetMap or the IGN** then **Fill in** (only what is missing) or **Replace** (everything); **Keep as typed**; a note; the **variants** (former name, other spelling).

**Map**: on the left, the places of the tree; on the right, the map.

## Exploring the map
- **Show**: the whole tree, a person's ancestors or descendants, or a person's **life path** (their places linked in date order).
- **Events** and **Years** limit what is shown.
- **Points** or **Density**: points group together when zooming out; density colours the busiest areas.
- **Base map**: OpenStreetMap, IGN map, État-major map (1820-1866) or Cassini map (18th century), handy to find a vanished hamlet.
- Clicking a point or a place in the list opens its card: its images, and everything that happened there, with a link to each person.

## Images of a place
Land registry map, old map, postcard, photo…: on the place's card, **Add images** (or drop the files on it). **Choose from media** takes an image already in the tree, without copying it.
- Everything is optional: **kind** (choose from the list or type your own), title, date, hamlet and **origin**. Kind and year are suggested from the file name.
- Clicking the thumbnail opens the image full size; a PDF opens in a new tab.
- The pencil edits, the bin removes the image from the place (**Put the image back** undoes it).
- **Private image**: readers and share links do not see it, unless you show them private records.
- A place with images is not "unused" and cannot be deleted: remove them first, or replace it with another place, which takes them over.

## Putting places on the map
1. **Place known towns** gives their coordinates at once to the French communes recognised without ambiguity.
2. For the others (same names, hamlets, abroad): open the place, **Edit**, then **Click on the map** at the right spot.
3. **Add a place**: search the commune in the catalogue (current and former communes), or type it by hand.
4. A foreign place taken for a French commune (Vienna in Austria put in Isère): **Edit**, **This place is not in France**, type the country, then **Click on the map**. All its events follow.

When entering an event, the **Place** field offers below it the possible places for the name typed: those of the tree, the communes of the catalogue, and "in another country".

Base maps come from the Internet: those services see the area shown, never the names in the tree.`,

  "help.census.title": "Censuses",
  "help.census.body": `All the census households in your tree, whether entered in one go or person by person.

- **Search**: type a name, a town or an address.
- **Filter**: choose a town, a year, or both. The number of households is shown beside each town. **Clear the filters** shows everything again.
- **Sort by** town (households are then gathered under its name), year (oldest or most recent first) or name of the head of household. Your choice is kept on this device.
- Click a household to see its members, and what has changed since the previous census when you have chosen it. An underlined name opens the person's record.
- **Edit this household**, under an open household, reopens it beside its image. The pencil corrects a line; **Choose another record** shows the similar people again; **Choose a record** links a name kept without one. The people's records follow the correction, and **Undo the change** puts everything back as before.
- **Add a family link**, under the pencil, links two people of the household, even if the list writes no relation. Each needs a record, chosen or to be created.
- **Complete this household**: for a census entered person by person, which then becomes a household.
- **Delete this household**, under an open household, removes a household entered twice. The people, their events, the source and the images stay; **Undo** brings it back.
- **Households to enter**: the census is filed in the sources, but not yet the household. **Enter the household** opens the page to fill in beside the image.
- **Enter a census** starts from an empty page: drop or paste the image.
- **Start**: the households read by the AI open one after another for you to check. Only the real questions stand out, in orange.`,
  "help.searchLog.title": "The archive log",
  "help.searchLog.body": `What you have already gone through at the archives, with or without a result, so that you do not read the same register twice.

## Logging a search
1. Click **New entry**.
2. Give the **town or parish**, the **years** and the **record types** you went through. A single year: leave "To year" empty.
3. Choose the **result**: **Found**, **Nothing found** or **To be resumed** (register not finished).
4. If useful, add what you were looking for, the call number and images, the link to the register, the gaps you noticed.

## Have I looked already?
Type the town or the name sought, then choose a record type and a **year**: only the entries covering that year remain.

## How it differs from Research
**Research** says what is still to be found for a person. The log says what has been read, register by register. It is not tied to any person, is left out of the GEDCOM export and is not shown to readers or to accounts limited to a branch.

## With Claude
If you have connected an assistant, it reads this log before advising a register, and can propose adding or completing an entry: it waits for your approval in **AI proposals**.

## The AI's searches
The **By the AI** tab shows what the assistant has searched for itself: for whom, where, with which words, and the result. It logs this on its own, without asking for approval, because nothing enters the tree.
- Before searching, it reads this log and does not repeat the same search.
- **New since then**: what the tree has learned since about the person and close relatives (date, parent, record…). If that changes the search, it may start again, and says why.
- To have one done again, ask for it, or remove the line with the bin.

Its access must allow proposals; with read-only access, it reads this log but cannot write to it.`,
  "help.roadmap.title": "The visit plan",
  "help.roadmap.body": `Your research **to do** and **in progress**, sorted for a visit to the archives: by **repository**, then by **town** and by **register**.

## Before the visit
1. In **Research**, give the town, the department, the register and, if needed, the **archive repository**. With no repository chosen, the search goes to the departmental archives of its department.
2. Choose a repository in the list to keep only that one.
3. Click **Print** (the box before each line is to be ticked in pencil), or keep the screen open on your tablet.

## Already searched
Each search is compared with the **archive log**: same town, same record type, expected year within the years gone through. The note also says whether the register is to be resumed, whether only the ten-year indexes were seen, or whether other years were. **Hide what has already been searched** removes the registers read in full.

The comparison is made on the **name of the town**: write it the same way (accents and hyphens do not matter).`,
  "help.entourage.title": "Recurring associates",
  "help.entourage.body": `The people who keep appearing around a family: **leads** to check in the records, never proof of kinship.

## Witnesses and godparents
A person who is witness, godfather, godmother or informant in **at least two records** of the same household (a couple and their children), without belonging to it. **A single record** is enough if this person bears the surname of one of the spouses, or one of its variants, with no known link: often a relative to identify. The officiant is left out: the mayor or the priest would show up everywhere.

## At the same address
People from different households with the same town and the same **place subdivision** (hamlet, street, house), in births, deaths, censuses and residences. Marriages, baptisms and public places (town hall, hospital, church…) are left out.

## What it takes
- Witnesses must be **linked to the records** (on the source: the people named). A name only written in a transcription is not counted.
- Addresses must be entered the same way, in **Place subdivision**.

**Already linked in the tree** marks a link that you recorded yourself.

An assistant connected to Stemma84 can read these leads.`,
  "help.research.title": "Research to do",
  "help.research.body": `A spreadsheet-like table of the records to find in the archives: what to look for, where, and how far you are.

## Building the list
1. Click **Refresh**: Stemma84 suggests a "to do" task for each record in the tree that has **no source** (birth, marriage, death, census…). The number is announced before anything is created.
2. Or **+ New research** to add one by hand: person, record, commune, register, estimated image, link to the online archives.

## Working
- **List** or **Board** (top right): the board shows one column per status; drag a card to another column to change its status. The choice is remembered by your browser.
- By default, the order follows the work: status, then priority. Click a **column title** to sort otherwise (click again to reverse).
- At first, only the research to do and in progress is shown. **Finished** adds the “Found” and “Not found” ones.
- The **status badges** (To do, In progress, Found, Not found) filter and show the number of each; the lists filter by record type and département.
- **Where to look**: **To look for online**, **Without date or place** (nothing says where to look), or **Too recent to be online** (birth less than 100 years ago, marriage less than 75, death less than 25: archives do not publish these registers yet). The thresholds are changed next to the list and remembered by your browser.
- The total at the top leaves out research **without date or place**: its number is given separately.
- The **status is changed right in the table**; the pencil opens the whole line, the bin deletes it.
- The person's name opens their record.

## Several lines at once
1. Tick the lines (the header box ticks all the lines shown, for example after filtering on a département).
2. In the bar that appears under the table, give them the same status or priority, or delete them.

## Deleting finished research
- **Delete the research found** deletes everything marked “Found”. The number is shown before you confirm.
- The “Not found” ones are kept: their notes say where you have already looked. To delete some, tick them.
- The event, its source and its citations stay, and **Refresh** does not create the task again for a record that has a source.
- **Undo the deletion** appears at once; later, use the change history.

## When the record is found
- Cite the source on the event (by hand, or by accepting a proposal from Claude): the research task for that record becomes "Found" **by itself**, with the source and what locates it ("cote 5 E 12, vue 71, acte n° 34"), and the event becomes "research done".
- The task is matched to the record of the same person (or couple) and the same type. If the person has several (two marriages), the **expected date** decides; when in any doubt, nothing is closed.
- If the citation is removed and the record has no source left, the task goes back to "To do".
- **Catch up** does the same, once, for older tasks: the list of what will be closed is shown first, untick the ones to keep open, and nothing changes before **Close these research tasks**; a backup is made just before.

A research task is never deleted by itself: only **Delete the research found**, **Delete** and the bin do that, when you ask.`,

  "help.corrections.title": "Corrections",
  "help.corrections.body": `The errors and doubts already in the tree, to check and then fix.

## Noting a correction
- **+ New correction**: the person, what is involved, the problem, the proposed correction and the reference supporting it.
- Or from **Data check** (button at the top): each problem found is noted here in one click, with its explanation.

## Deaths and births to add
- **Deaths to add**: a date more than 100 years old concerns the person (their own, or that of a union, a child or a descendant), but their record has no death.
- **Births to add**: the record has neither a birth nor a baptism.
- **Add** or **Add all** creates the event without a date, to be completed; **Dismiss** stops suggesting it.

## Following up
1. The status goes from **To fix** to **In progress**, then **Fixed** or **Dropped**; it is changed right in the table, or by dragging the card in the **Board** view.
2. The **problem** and the **proposed correction** are edited in place: click, type, Enter (Esc cancels).
3. Fix the record (the person's name opens it), note how you checked (the pencil opens the whole line, with its **Note**), and set the correction to "Fixed".
4. Sorting, filters, list or board and tick boxes work as in Research. Finished corrections are hidden after 14 days: **Done:** changes this delay, and a link shows the older ones.
5. **Purge…** deletes the corrections marked “Fixed” or “Dropped”, all of them or the oldest; **Choose in the table** lets you delete only some.

## Closed by the AI
Claude can close a correction itself, after reading the person's record or the document again: **Fixed by Claude on …** or **Dropped by Claude on …** appears under the status, with what it checked. It touches neither the person's record nor the problem you noted. The name shown is that of its access, which must allow proposals.
- If a correction was closed by mistake, the AI can reopen it when you ask: **Reopened by … on …** then appears.
- **Undo**, under the note, puts this correction back as it was.
- A whole batch is undone at once in **Follow-up → Change history**.

Open corrections count in the orange badge of the record.`,

  "help.treePrint.title": "Printing the tree",
  "help.treePrint.body": `The tree's **Print** button starts from the person named at the top and prepares a sheet from A4 to A0, to print or to save as a PDF for a print shop. The preview follows every setting.

## The drawing
- **Fan**: the one on screen, opened to 180, 240 or 360 degrees.
- **Ancestors**: from left to right, the father above the mother.
- **Hourglass**: ancestors above, descendants and their partners below.
- In the ancestors and hourglass drawings, an unknown branch takes no room. Names are never cut: the writing shrinks to fit.
- Optional: years or full dates, places of birth and death, Sosa numbers, colours, legend, title. Photos are not printed.

## Going further back: one sheet per branch
- The screen gives the size of the **smallest writing**. Below 5 points it can no longer be read, and it offers **Split by branch**.
- The first sheet shows the closest generations. At its edge, “→3” means: continued on sheet 3. Each sheet says which one it continues.
- This goes back to the last known ancestors. Branches that stop have no sheet, and an ancestor who appears several times has only one. Small branches share a sheet, 2, 4 or 6 at a time.
- **Generations per sheet**: “Automatic” puts on each sheet as many as stay readable, so a narrow branch goes further back.

## Living people
**Hide living and private people** is ticked each time you open the screen: their box stays, without a name or date. The title you write is printed as it is.

## Printing
- **Print or PDF** opens the browser's print window. Keep the scale at 100% and the paper shown.
- **Cut into A4 sheets to glue**: a large format on an ordinary printer. The orange dashes in the preview show the cuts; sheets overlap by 8 mm, up to the dashed line. At the bottom of each: its row and column.`,

  "help.chronology.title": "The timeline",
  "help.chronology.body": `Every dated event of the tree (births, marriages, deaths…) on a horizontal time line, oldest on the left, newest on the right. It starts on the last ten events.

## Reading it
- Each event is a **dot** on the line, coloured by type: blue for a birth, orange for a death, green for a marriage, yellow for a baptism, pink for a burial, purple for a press article, grey for the rest.
- Its shape tells how precise the date is: a **filled circle** for a sure date, a **hollow circle** for an approximate one (about, estimated, calculated), a **left triangle** for "before", a **right triangle** for "after" or "between".
- The **shaded area** above the line shows where events gather in the period shown.
- When few enough events remain on screen, their **labels** appear ("Birth of …" and the date), linked to their dot by a thin line. Otherwise zoom in: "Zoom in to see event details" reminds you at the bottom.
- Hovering a dot gives its summary and place.

## Moving around
- **Drag** (mouse or finger), or the keyboard **arrows**, to move.
- The **wheel**, a **pinch**, the **+** and **−** keys or the buttons at the bottom right zoom; the middle button goes back to the starting view. Ticks go from years to months to days.
- **Click a dot** to show its label and those of the same date, even from afar; click the background to remove them.
- **Click a label** to open the details below the timeline: the events of that date, their place, and a link to each person.

## Filtering
- **Filter on a person**: only their events (their unions included), or those of all their **ancestors** or **descendants**.
- **Filter on a place**: everything that happened there.
- The chip shows the filter; its cross goes back to the whole tree.
- The **Timeline** button on a person's record, or **Show on the timeline** on a place's card, opens the timeline already filtered.

## Historical context
At the bottom of the timeline, the main events of French history set the family in its time: political regimes, wars, epidemics and famines, laws that changed family life or its records, and great inventions (train, photography, telephone, electricity, motor car, cinema, radio, television…). An invention is dated by its patent or first public showing: it often reached homes much later.
- **Historical context** sets what is shown: **Main events**, **Everything** or **Hidden**. The choice also applies to the tree's **Timeline** view, and this device remembers it.
- **Click an event** to light it up over the full height and open its details, with its **reference** (law, treaty or book). When room is short, a message says how many more will appear as you zoom in.
- A **regional** event (plague of Provence, Alsace-Moselle under Germany, winegrowers' revolt…) only shows if an event of the tree, or of the chosen person, took place in one of those départements.
- This is **context**: Stemma84 never says that the person took part.
- **Add a local event**: a flood, a mine opening, a fire. With a town, it shows for those who have an event there; with a département only, for those of the département; without a place, for the whole tree. A **private** event stays hidden from shares and from the family story. Click the event to edit or delete it (can be undone in the change history).

Only dated events appear; a year alone ("1790") is placed in the middle of the year.`,

  "help.contributions.title": "Family messages",
  "help.contributions.body": `A cousin viewing the tree through a link can write to you what they know: a date, a memory, a mistake, a photo they own. Nothing enters the tree without your agreement.

## Opening the door
1. **Settings → Accounts and sharing**: tick **Can write to me what they know** on a share link or a reader account. The box is empty at first.
2. The visitor then sees **I know something** on every record and on the home page.
3. They write their message, their name and, if they wish, how to reply.

A link already sent follows your choice: no need to create another one.

## Reading and deciding
The messages wait for you in **Follow-up → Messages**, with their number in the menu. For each one:
- **Keep as a note**: adds a note to the record, with the name and date. You can edit the text first. The note is private unless you untick the box.
- **To check: create a research task**: a family memory is a lead. It goes into your research, to be confirmed by a record. This research task is private: visitors do not see it.
- **Already dealt with**: you corrected the record yourself.
- **Refuse**: the message is set aside. The sender is not told.

Messages dealt with stay at the bottom of the page. **Put back to read** brings them back (the note or research task already created stays); **Erase** deletes them for good, with the name and contact details.

## What protects the tree
- **Text only**: no file can be sent. For a photo, the person describes it and you reply to them.
- **A limited number** of messages, to prevent mass sending.
- **Only you read them**: not readers, editors or the AI.
- The name given is **not checked**: anyone who has the link can write. In case of abuse, untick the box or suspend the link.

Messages stay on the server: the Windows application does not show them.`,

  "help.history.title": "Change history",
  "help.history.body": `Every save in the tree becomes a **revision**: who made it, when, where it came from (editing, an accepted AI proposal, an undo, a sync with the Windows app), and the records touched.

## Browsing
1. **Follow-up → Change history** lists the revisions, newest first. Filter by period, and by user when several accounts edit the tree.
2. Click a revision to see each record **added**, **changed**, **removed** or **restored**, field by field: before (struck through) and after.
3. A person's record has its own history too, limited to their changes (names, events, notes, research).

## Undoing
- **Undo this change** reverses the revision: what it added is removed, what it deleted is put back, fields get their previous values.
- If a record has changed since, a clean undo is not possible: **Force the undo** overwrites those newer changes. Do it knowingly.
- An undo is a revision like any other: undoing it brings the original change back.
- Undoing a census household proposed by the AI puts it back among the proposals to check.

The history starts with version 0.22: earlier changes, and those of a GEDCOM import, are not in it. Image files are never erased by an undo.`,

  "help.proposals.title": "AI proposals",
  "help.proposals.body": `When an assistant such as Claude is connected to Stemma84, it never changes the tree itself: it **proposes**, and you decide here. Only the status of **corrections** changes without going through this screen; you can undo that from the Corrections screen.

## Deciding
1. Read the proposal: what it does, **why** (the record, reference, image, reasoning), and the details of the fields.
   Below the reason, the **record** the proposal comes from: its title, call number and view, a thumbnail of its image, and **The record online** when it has a link. **Show the record** opens it large, zoomable, with its transcription alongside: compare the AI's reading with the record.
   When the AI could not read a word, a figure or a name with certainty, an orange **Reading to check** box says so, and the record's image is shown large.
2. **Preview** shows, before deciding, what would change in the tree: each record touched, field by field, before and after (automatic changes included, such as a place created or a source title recomputed). Nothing is saved. If the proposal would fail, the preview says so in advance.
3. **Accept** applies it with your account, exactly like typing it yourself (same checks, logged).
4. **Reject** discards it; it stays visible among the processed proposals, and the assistant sees it.
5. If Stemma84 refuses the change (an unreadable date, for example), the proposal is marked **to review** with the reason: fix and retry, or reject it.

## A record that may already be in the tree
When a proposed image would create a record that may already exist, the card shows the possible records. Choose the one to use, or **create a new record**, then accept.

## Deleting a duplicate record
When a record exists twice and one of them is empty, the AI can propose deleting it. You confirm twice: **Accept** shows the two records side by side, then **Yes, delete this duplicate** deletes it. A record that still holds something is never deleted. The deletion can be undone in **Follow-up → Change history**.

## Several at once
**In order**: proposals are accepted from top to bottom, in the order the AI thought of them. When one needs another, it says which (“To be decided first”) and cannot be accepted while the other is waiting.

Above the list, buttons show only one kind of proposal: **Censuses** (households to enter, and what concerns a census, except deletions), **Images**, **Events**… with their number. **Check all** then takes only those displayed.

Check the proposals you want, or **Check all**, then **Accept selection** or **Reject selection**. They are applied one after the other; those that fail are marked **to review** without stopping the others. You can switch screens meanwhile: the menu shows the progress (“3/10”). Do not close the tab before the end.

**Accept selection** leaves aside what is decided separately, on its card: deleting a duplicate record or a household, a census household to check, a record that may already be in the tree. To check the households one after another, go to **Censuses**, then **Start**.

## Purging the history
**Purge…**, next to the proposals already handled, deletes the accepted or rejected proposals, all of them or the oldest. To delete only some, use the **Delete** button of each one. The tree does not change.

## Images found online
Ask Claude to fetch the image of a record found on an archives website: **See the image on…** opens it on the site, and your server downloads and stores it when you accept. Some sites refuse automatic downloads: the proposal is then marked “to review”, and you have to download the image yourself and drop it on the record.

## Images from the import folder
Copy your record images into the **import** folder of the data folder on the server (for example docker/stemma84/data/import on a Synology), then ask Claude to attach them. For each image, it proposes the source to store it in, or the event whose source will be created. **Show the image** displays the file before you decide. Once accepted, the image is stored with the media and removed from the import folder. If the file has disappeared or an identical image is already in the tree, nothing is added.

The number of pending proposals is shown next to the menu. To connect Claude, see **Settings → AI access** and its "?".`,

  "help.checks.title": "Data check",
  "help.checks.body": `Stemma84 re-reads the whole tree each time this screen opens and lists what looks wrong, each time with **why** it is a problem. Nothing is changed automatically: it reports, you decide.

## Tabs
- **Duplicates**: the same person entered twice, duplicate couple or event. For two persons, **Merge** opens the merge: choose detail by detail what to keep, then confirm twice. For a couple entered twice, **Join** makes them one, with the children and events of both. For a record possibly entered twice, open both sources: a page often holds several records.
- **Family links**: isolated people or branches, same-sex parents, impossible links, empty unions (**Delete this union** removes them one by one).
- **Inconsistent dates**: death before birth, parent too young, child born after the mother's death…
- **Fields**: record without a name, unknown sex, unreadable date, empty event.
- **Ignored**: the problems you judged normal.

Each item is an **error** (impossible), **to check** (unlikely) or a **remark** (hidden unless "Also show simple remarks" is ticked).

## For each problem
1. Click the name to open the record and fix it; the problem goes away at the next **Refresh**.
2. Or **Note in corrections**, to deal with it later.
3. Or **It's normal, ignore** (a real remarriage, a posthumous child…): you are asked to confirm, and **Undo** puts it back at once if you made a mistake.
4. In the **Ignored** tab, **Stop ignoring** puts a problem back in the list.`,

  "help.givenNames.title": "Given names",
  "help.givenNames.body": `This page lists every given name in the tree, with its feast day and how often it has been given in France since 1900. Open it with **Tools → Given names**, or from the dashboard with **See all given names**.

## Sorting and filtering
- **Rarest first** or **Most given first**: by number of births in France since 1900 (Insee file).
- Clicking a column title sorts by that column; a second click reverses the order.
- **Men** or **Women** keeps only their names, and all the figures are then theirs.
- Clicking a name opens the list of the people who bear it.

## Good to know
- All of a person's names count, and a compound name is read piece by piece: "Jean-Baptiste" counts for Jean and for Baptiste.
- **Not listed**: a name never or almost never given since 1900.
- **Typing mistake?**: a name missing from the file, one letter away from a common name. It is sometimes an old spelling. To correct it: **Settings → Dictionaries**.
- **Feast day**: according to the usual French calendar. A name may have other feast days depending on the region and period; the cell stays empty when Stemma84 does not know it.`,

  "help.cleanup.title": "Clean-up",
  "help.cleanup.body": `This screen shows what is duplicated or of no use in the tree. **Nothing is changed by itself.**

## The lists
- **Duplicate births and deaths**: the same person has two births, or two deaths, and one of them has no source.
- **Sources cited nowhere**: no person, couple or event cites them, and no research found them.
- **Images linked to nothing**: neither record nor portrait.
- **Files unknown to the tree** (owner only): files of the media folder that belong to no image.

## Merging two births or two deaths
Tick, then **Merge**: the event with the source is kept. It receives from the other what it lacks (date, place), its notes, its images and its witnesses. The **Comparison** column warns you when the date or place differs: only those of the event with a source are then kept, so check first. If neither has a source, or both do, the choice is yours: see **Tools → Data check**.

## Sorting things out
1. Click a column title to sort; the search narrows the list.
2. Tick what must go (the top box ticks the whole list shown).
3. **Delete** asks for confirmation and, if there are images, a single question for the whole selection: **Also delete the file on the server?**

A deleted source or image can be found again through the history; an erased file, only in a backup.`,

  "help.gedcom.title": "GEDCOM import and export",
  "help.gedcom.body": `GEDCOM is the exchange format of all genealogy software (Heredis, Geneatique, Gramps…).

## Importing a file
1. In your previous software, export the tree as GEDCOM: a .ged file, or a .gdz or .zip archive with the images.
2. Here, choose the file. It is first read without changing anything: the report says what it contains and flags what could not be read.
3. Click **Import**. The import **replaces the whole current tree**: if it already has people, tick **Replace the current tree**. A backup is made just before.
4. With an archive, the images are filed afterwards: keep the page open to follow the progress. If it closes, the server carries on by itself.

Versions 5.5.1 and 7.0 are read. What Heredis adds (GPS coordinates of place subdivisions, labels, research…) is read too.

## Exporting the tree
1. Choose the **version**: 5.5.1 for Heredis, an online site or when in doubt; 7.0 if the other software reads it.
2. Untick what the file must not contain: living people, private data, sources, notes, research, media.
3. For media, choose **the GEDCOM alone, with the names of the images**, or **an archive** with the GEDCOM and the images, those of places included (ZIP in 5.5.1, .gdz in 7.0).
4. Click **Download**.

For a file meant for someone else, untick at least living people and private data. To keep everything, use backups (Settings → Backups).`,

  "help.story.title": "The family story",
  "help.story.body": `The story tells part of the tree in sentences, as a genealogist would: birth, parents, occupations, marriage, children, death. It is made to be read and given to the family.

## Writing a story
1. Choose the **starting person** (the main person is suggested).
2. Choose **what to tell**: their ancestors, one side only (father or mother), their descendants, **their parents, their siblings and the children of each**, or this person only. For ancestors or descendants, also choose the number of **generations**. Siblings are the children of the same two parents: half-brothers and half-sisters are only named with their parent.
3. Tick what you want in it: photos, record images, **historical landmarks**, notes, open questions, index.
4. Click **Write the story**.

## Reading the story
- **One chapter per generation**, with the usual numbers: Sosa (ahnentafel) for ancestors, d'Aboville for descendants (1.2 is the second known child of 1).
- **The small numbers** refer to the sources, gathered at the end. The **°** sign follows what has no source yet: to be checked.
- **Records are told too**: the household of each census (who lived there, with their age), detailed notarial deeds (role, share, property and values), press articles, the time of a birth or death, twins, witnesses without a record of their own. A household or deed shared by several people is detailed only once. The text of an article is only quoted if you tick the notes.
- **Nothing is made up**: every sentence comes from a record. A birth worked out from an age is written "would have been born about…". The fuller your records, the richer the story.
- **Open questions**: what is still missing, and planned research.

## Printing, touching up, copying
- **Print or save as PDF** opens the print window: choose your printer, or "Save as PDF" ("Microsoft Print to PDF" in the Windows app). On iPad, tap Share in the preview.
- **Touch up the text** lets you write in the story. The tree does not change.
- **Copy** puts the whole text on the clipboard, to paste into Word for example.

## Keeping a story and coming back to it
- **Save** keeps the story with your changes, under the name you choose. It appears at the top of the screen, in **Saved stories**: click its name to open it again. You can keep several, and use **Save a copy** for another version.
- **If the tree has changed since**, the screen names each person concerned and shows the new text. You choose: **use it**, or **keep yours**. A passage you have touched up is pointed out, and is never replaced without your agreement.
- **Sources**: numbers already given do not move; a new source takes the next number. The introduction, open questions, record images and indexes stay as they were on the first day: to redo them, write a new story.
- **Not saved yet** shows as long as there are changes to keep. You can go and look at a record and come back: the text is waiting for you, as long as Stemma84 stays open.
- **Who sees them**: the owner and the editors of the whole tree. Not readers, share links or the AI. A deleted story can be recovered from the change history.

## Privacy
Living people and what is marked private are **left out** at first. Tick the boxes to add them, with the consent of living people. The witnesses of a recent record, and people without a record of their own in a recent census, are left out in the same way. Notes and press articles may name someone: read the story again before giving it away.

The story is written by your server, without AI or the Internet. It stops at 400 people and 80 record images; records in PDF are cited, without their image.`,

  "help.calendar.title": "The Republican calendar",
  "help.calendar.body": `Converts dates between the French Republican calendar (1792-1805) and the Gregorian calendar.

1. Type a date in **Gregorian date** ("3 December 1793") or **Republican date** ("13 Frimaire Year II").
2. The equivalent appears at once in the other calendar.

In records, you can type a Republican date directly: it is stored as such and shown with its Gregorian equivalent.`,

  "help.settings.backups.title": "Backups",
  "help.settings.backups.body": `Stemma84 backs up the tree and the media **every night**, and before every risky operation (import, restore, update, merge, replacement, bulk deletion). The oldest backups are deleted automatically (kept: 7 daily, 4 weekly, 12 monthly, the last 10 before an operation and the last 3 before a restore). Those made on demand and imported archives stay.

## Backing up now
Click **Back up now** before a big change.

## Full or light
The **Full backup** switch decides what happens to the images:
- **On**: each image has a copy in the backups. A damaged image can be replaced by its copy.
- **Off** (light backup): images are not copied, and take about half the space. An image erased in Stemma84 is set aside as long as a backup needs it.

With light backup, if the disk fails, or if an image is erased directly in the server's folder, it can only be found in a downloaded full backup. Switching to light backup deletes the copies already made: download a full backup first.

## Keeping a backup for good
Click **Lock**: it is never deleted automatically again, and cannot be deleted by mistake. The button becomes **Locked**; another click unlocks it.

## Going back
1. In the list, find the backup you want (date, number of people).
2. **Check** re-reads the backup without changing anything.
3. **Restore** puts the tree back in that state. The current state is backed up first: a restore can always be undone.
4. Accounts, passwords and share links stay as they are today. Only the archive of another tree or another server brings its own.
5. If images were damaged in the backup, the tree comes back anyway, and the application names them.

## Keeping a copy elsewhere
1. **Download a full backup** gives an archive with the database and all the images, to keep on a USB stick or a disk. It always contains the images, even with light backup.
2. If you wish, give a password to encrypt it (at least 12 characters; essential on a cloud), then **Prepare the download**. Without that password the archive cannot be read: write it down.
3. **Remind me on the home page**: every month, every 3 months or never. On the home page, **Later** puts the reminder off for a week, **Skip this time** until it is next due. Choose "never" if your server is already copied elsewhere in another way.

## Moving to another server or NAS
1. On the old server, download a full backup.
2. On the new one, **Import an archive**: the file is sent and checked, without changing anything.
3. Then **Restore** that archive from the list.

If a backup fails, a red banner appears at the top of the application. An error message ends with its code: note it for troubleshooting.`,

  "help.settings.storage.title": "Disk space",
  "help.settings.storage.body": `The space left on the disk where Stemma84 is installed, in GB and as a percentage. If backups are on another disk, it has its own gauge.

- The gauge separates what Stemma84 uses, all trees included, from the other files on the disk.
- **Orange alert**: less than 10% and less than 50 GB free.
- **Red alert**: less than 5% and less than 10 GB free. The next backups may fail.

The alert appears at the top of every screen, for the owner only.

## Making room
1. Delete other useless files from the disk: they are often the largest.
2. In **Settings → Backups**, delete the backups made on demand that you no longer need. An image present in several backups is stored only once: the gain may be small.
3. On the same screen, turn off **Full backup**: images are no longer kept twice.
4. In **Tools → Clean-up**, erase the images no longer used.`,

  "help.settings.accounts.title": "Accounts and sharing",
  "help.settings.accounts.body": `To let your family take part or browse, without ever giving out your own password.

## Giving someone an account
1. **Add an account**: display name, username, and the role:
- **editor**: enters and edits the tree, and sees everything (or one branch only, see below);
- **reader**: browses without changing anything; you choose what they see.
2. Stemma84 shows a **temporary password**, displayed only once: pass it on to the person.
3. They sign in with it, then choose their own password.
4. If they forget it, **New password** gives another one. The AI they connected, if any, is then cut.

## Sharing with a link, without an account
1. **Create a link**: who it is for ("Cousins on mother's side") and for how long (7 days, 30 days, a year, no limit).
2. Copy the address shown and send it (email, message).
3. Opening it, one browses the tree as a reader, without being able to change anything.
4. Anyone with the address can open it: **Suspend** or **Delete** the link when it is no longer needed.

To try it yourself, open it in a **private browsing** window. In your usual browser, Stemma84 warns you first: opening the link signs you out. To come back, click **Sign in to my account**, at the top of the screen.

## Choosing what is shown
At first, a reader or a link only shows deceased people, without anything private: **so you do not appear yourself**. Three boxes, when creating it or later with **What is shown**, let you add:
- **living people**;
- **records marked private**;
- **private events and notes** (events, sources, images and notes).

To share everything except private events and notes, tick the first two boxes. To share everything, tick all three. A link already sent follows the new choice: no need to create another one.

Before showing living people, ask for their consent: anyone who has the link will see their dates, places and photos.

## Limiting an access to one branch
An account or a link can open only part of the tree: choose **One branch only** when creating it, or later with the **Branch** button. Give the starting person, then what is taken around them:
- **their whole side**: their ancestors and all of those ancestors' descendants (uncles, cousins…), with spouses;
- **their ancestors**: with the brothers and sisters of each;
- **their descendants**: with spouses.

Everything else is invisible and off limits. A limited editor changes the records, events, sources and images of their branch, and adds parents, spouses and children, who join the branch by themselves. They have no GEDCOM import, history, merging or shared settings (places, dictionaries). You find and undo their changes in **Follow-up → Change history**.

Good to know: a record shared by two branches can be read in full (image and transcription), with the names it contains; its title and file names mention only the people shown. If the starting person is deleted from the tree, or if you replace the whole tree with a GEDCOM import, the access shows nothing any more: choose a person again. A limited editor works in the browser: the Windows application linked to the server copies the whole tree, so it is closed to them.

## Letting an editor connect their AI
The **May connect their own AI** box, unticked at first, opens the **AI access** tab in an editor's settings. Their assistant has the same limits as their account, and its proposals bear their name in your list. Untick the box and the access stops at once.

## Who is deemed living
A person is deemed living without any sign of death (no death, no birth over 100 years ago, no marriage or child over 80 years ago). "After 1920" proves nothing, and "between 1920 and 1960" counts as 1960. The **Privacy rules** box lets you change these durations, stop deeming people without any date to be living, and choose the boxes ticked in advance for a new access. These rules also apply to the GEDCOM export and the birthdays.

To hide a deceased person, a source or an event, tick **Private**.`,

  "help.settings.tokens.title": "Connecting Claude (AI access)",
  "help.settings.tokens.body": `You can ask Claude, Anthropic's assistant, to read your tree and suggest additions ("here is the transcription of the record: suggest the events"). It goes through Stemma84's **MCP server**. Stemma84 needs no subscription or API key. Two ways to connect it:

- **The connector** (first box), the simplest: it works in the browser, on tablet and phone, and in the computer app. Stemma84 must be **online over https**.
- **A token** (second box): for the Claude app on a computer, even when Stemma84 can only be reached on the home network.

## The connector, step by step
1. Put Stemma84 online over https (hosting service, or the NAS reverse proxy), then open it at that address: a banner asks whether it is the site's. Answer **Yes, it is** (two-factor authentication will then be required: keep your phone at hand). The box then shows the connector address, in https.
2. On **claude.ai**: **Settings → Connectors → Add custom connector**. Name "Stemma84", address copied from the box, then **Add**.
3. Click **Connect**: the Stemma84 page opens. Sign in with the owner account (or that of an editor allowed to connect their AI), choose **read and propose** or **read only**, then **Allow**.
4. The connector appears in the **Authorised connectors** list. **Remove** cuts its access at once.

## The token, step by step
What you need:
- The **Claude** app for Windows or Mac (claude.ai/download), signed in to your account.
- The computer running Claude must be able to open Stemma84's address (try it in its browser).
- For Claude's Chat tab: **Node.js** installed on that computer (nodejs.org, "LTS" version, default choices).

Then:
1. Here, type a **name** for the token ("Claude on the office PC") and choose **read only** or **read and propose**.
2. Click **Create a token**.
3. Further down, the **Connect Claude** box then shows the configuration text **already filled in** with the address and the token. Pick the tab matching how you use Claude and follow its numbered steps.
4. The token is shown only once: do the configuration right away. If you lose it, remove it and create another one.

## Getting the most from the AI
Type **hello stemma84** to Claude, or open **Getting the most from the AI** at the top of this screen: which conversations to open, with which model, requests to copy, and where to start in your tree without spending much.

## Suggested research and corrections
Ask “Suggest research and corrections”. Claude starts from the leads Stemma84 spots, checks them in the records, then suggests:
- **research**: a missing record, or a parent or child named in a record but missing from the tree;
- **corrections**: a source without an image of the record, a missing link, a typing error.

For a hard case, ask "Propose a conclusion: who is the father of …?". The proposal shows the question, the evidence for and against with its records, the conclusion and its degree. Each one is accepted separately, never in a selection.

Your notes, research notes included, stay notes: Claude uses them as leads without turning them into anything else.

## Reading and transcribing records
Claude opens the record images itself, without you having to display them: those in the tree (media library, source images) and those in the import folder. Ask for example “Transcribe the baptism record of …” or “List the records that have an image but no transcription”. It looks at the whole page, then zooms in part by part to read the handwriting, and proposes the transcription: it is saved only after your approval. Stored images are JPEG or PNG (TIFF and BMP are converted when stored); Claude also reads a TIFF or BMP from the import folder. PDF cannot be read.

## Security
- A token never changes a record directly: its proposals wait for your approval in **Follow-up → AI proposals**. With “read and propose”, the AI keeps its own search log and changes the status of corrections by itself, which can be undone.
- It only reaches the tree: not accounts, backups, history or settings.
- What Claude reads (living people included, and the record images it opens) goes into the conversation, to Anthropic.
- **Remove** cuts access at once. Create one token per computer, so you can remove just one.`,

  "help.settings.dictionaries.title": "Dictionaries",
  "help.settings.dictionaries.body": `The surnames, given names, occupations and archive repositories of the tree. Choose the list at the top; the search filters what is shown.

## Surnames
The same surname is written in several ways from one record to the next: DUPONT, DUPOND, DUPON. Say here which ones are a single name.
- At the top, the surnames that **look alike**: **Same surname** or **Different surnames**. The question is not asked again.
- The **+** next to a surname adds a variant, even one missing from the tree or very different (FABRE and LEFEBVRE). The **cross** removes one.
- Searching for a person or in the records, duplicates, associates and record entry take them into account.
- **No record is changed**: each keeps the name as the document writes it.

## Given names
Each given name used, with the number of people who bear it (men and women) and its other spellings (“Baptiste”, also written “baptiste”).
- The pencil opens the correction: type the right spelling, then **Replace everywhere**. The name changes in every name where it appears, without touching the other given names (“Jean Batiste” becomes “Jean Baptiste”).
- Towards a name already used, the two become one (a typo, a duplicate).
- A female name borne by a man (or the reverse), according to the given names catalogue, is flagged in orange: often it is the person's sex that needs correcting.

## Occupations
Each occupation used, in **Occupation** events and the occupation of the record, with the definition of old trades (brassier, ménager…). The pencil corrects it everywhere in the same way. One occupation per line: "Carpenter, Farmer" counts as two.

## Repositories
Each repository with its type, department and number of sources.
- The pencil edits the name, type, department, website and email.
- **Merge** moves all its sources to another repository, then deletes it: for two records of the same archives.
- The bin deletes a repository with no source left.
- **New repository** creates one.

Each correction is recorded in the history: **Follow-up → Change history** undoes it.`,

  "help.settings.places.title": "Countries",
  "help.settings.places.body": `The **communes of France** (current and former) come with Stemma84 and are suggested as soon as a place name is typed.

For **another country** (Algeria, Italy, Belgium…), choose it in the list then click **Download**: its towns, villages and hamlets are then suggested the same way, with their region and coordinates. Internet is needed during the download (a few seconds to a few minutes depending on the country), not afterwards.

- **Update** downloads the country again.
- **Remove** takes it out of the suggestions; places already in the tree stay.

Each device has its own countries: they are neither backed up nor synchronised. A place not found can also be searched on **OpenStreetMap** or at the **IGN**, from the entry or the place sheet. Source: GeoNames, CC BY 4.0 licence.`,
  "help.settings.display.title": "Display",
  "help.settings.display.body": `Comfort settings, specific to **this device** (phone and computer can be set differently).

- **Language**: French or English. Only the interface changes; names, places, sources and notes stay as they were entered.
- **Light or dark mode**: **Automatic** follows the device's setting; **Light** or **Dark** always keeps the same one.
- **Markers in the source list**: the signs marking, in the source list, a transcribed source (T) and a source with images (M). Letters, emojis (📝 🖼️) or signs of your choice.
- **Tree symbols**: the signs before dates in the tree: genealogical symbols (* birth, ⚭ union, † death), letters (N, M, D), emojis, or your own.
- **Kinship marks**: shows or hides the badges and lines of related couples, crossings and multiple births.`,

  "help.settings.security.title": "Account security",
  "help.settings.security.body": `## Changing your password
1. Type the current password, then the new one twice (at least 12 characters; a phrase of a few words is safer and easier to remember).
2. Do you fear that someone got in? Tick **Also cut the AI's access and the linked laptops**: they do not use the password, and would still work. Synchronise your laptops first; you will then have to link them again, and reconnect Claude.
3. Save. Other devices are signed out.

## Preparing for a forgotten password
1. Click **Create my recovery key** and type your current password.
2. **Write the key down** on paper or keep it in a password manager: it is shown only once.

The day you forget the password, click **Forgotten your password?** when signing in, type the key and choose a new one. The key works only once: create another one afterwards. The phone code, if turned on, is still asked for.

## Turning on two-factor authentication
On top of the password, a 6-digit code given by an app on your phone. Essential if Stemma84 can be reached from the Internet.
1. Install an authenticator app on the phone (Google Authenticator, Microsoft Authenticator, or your password manager's).
2. Click **Turn on two-factor authentication**, then scan the QR code with that app.
3. Type the 6-digit code it shows, then **Confirm**.
4. **Write down the backup codes** and keep them safe: they are used if you lose the phone.

From then on, Stemma84 asks for the current code at each sign-in.`,

  "help.settings.trees.title": "Several trees",
  "help.settings.trees.body": `Stemma84 can hold several unrelated trees, on the server as well as in the Windows app. For example yours and your in-laws'.

## Adding a tree
1. Type its name in **Add a tree**, then **Create the tree**.
2. **Open**: the tree is empty, ready for data entry or a GEDCOM import.
3. As soon as there are two trees, a list at the top of the screen lets you move from one to the other.

## What is separate
Nothing goes from one tree to another:
- people, records, images, places and research;
- family accounts and share links: a cousin invited to one tree does not see the others;
- AI access: one connector or token per tree;
- settings, backups and the synchronisation of a laptop.

Only **your owner account** is the same everywhere, with the same password. Downloaded countries are shared too, so as not to download them twice.

## Deleting a tree
**Delete** asks you to type the name of the tree, then sets it aside: **Put back** brings it back. **Erase for good** removes it from the disk, with its images; only its backups remain. The main tree cannot be deleted.

Trees are managed with the owner account of the main tree.`,
  "help.settings.about.title": "About",
  "help.settings.about.body": `The installed version, the documentation and the source code of Stemma84.

In the Windows app, **Check for updates** tells whether a more recent version exists. The app also checks once a day; turn this off in the **Help → Check every day** menu.

Stemma84 is free and open source. To take part:
- **Report a problem, suggest an idea** opens the requests page on GitHub. Put no real data there (names, records, GEDCOM file).
- **Donate on Ko-fi**, or **Support** at the top of the screen, opens the project's donation page. Nothing is ever asked for using Stemma84.`,
  "help.settings.sync.title": "Synchronising a laptop (offline work)",
  "help.settings.sync.body": `The **Windows app** keeps a full copy of the tree and the images on a laptop, to work without a connection (at the archives), then send everything back to the server.

The mode is chosen during installation, then in the **File → Working mode** menu:
- **Linked to my server**: you sign in with the username and password of the browser, and work on the server. Without a connection, the app offers to carry on with the PC's copy, then sends your changes when it is back. There is nothing else to do.
- **On this PC only**: the tree is on the PC. You can also link it to a server and synchronise by hand, as below.

Synchronising is **optional**: without a server, the Windows app works on its own, with its own tree (entered by hand or imported from a GEDCOM file) and its backups.

**Synchronising by hand, with a key.** On the server (owner):
1. In **Laptops**, name the laptop and click **Add a laptop**.
2. Copy the **key** shown: it is shown only once.

**In the Windows app**:
1. Create your local account at first launch (it protects the laptop if it is lost).
2. Settings → **Synchronisation**: **Link with a key**, paste the server address and the key, then **Link and copy the tree**. The tree and all the images are copied.
3. Work, even offline. Back online, click **Synchronise**: your changes go out, the server's come in.

**Conflicts**: if the same field was changed on both sides between two synchronisations, the most recent change wins, and the other one is kept in **Conflicts** (on the server), where **Restore** puts it back. A record deleted on one side and changed on the other is listed there too.

**Several trees**: each tree is linked separately. Use the address shown with the key, it points to the right tree.

If the server's tree is replaced (restore, GEDCOM import), the laptop offers to **copy the tree again**.`,

  "help.settings.devices.title": "Signed-in devices",
  "help.settings.devices.body": `The devices and browsers signed in to your account, with their last activity.

- You do not recognise a device, or lost a phone: **Sign out** closes its session remotely.
- To be safe, also change your password (Security tab): all other devices are then signed out. A box also lets you cut the AI and the linked laptops.`,

  "help.settings.activity.title": "Activity log",
  "help.settings.activity.body": `Everything security-related, in order: sign-ins (share links included), failed sign-ins, accounts, links and tokens created or removed, backups and restores, exports.

- Several failed sign-ins in a row from an unknown address: someone is trying passwords. Stemma84 already slows them down; turn on two-factor authentication if not done yet.
- A failed backup is listed with its message; the error message ends with a code useful for troubleshooting.`,

  "mcp.title": "Connecting Claude, step by step",
  "mcp.intro": "Address of Stemma84's MCP server: `{url}`. Before starting, open this address (without `/api/mcp`) in the browser of the computer running Claude: Stemma84 must appear.",
  "mcp.filled": "The texts below contain the token you just created: copy them now, the token will not be shown again.",
  "mcp.placeholder": "First create a token above: the texts below will be filled in with it. Otherwise, replace {placeholder} with your token.",
  "mcp.tab.chat": "Claude, Chat tab",
  "mcp.tab.code": "Claude, Code tab",
  "mcp.chat.before": `1. Check that **Node.js** is installed: Windows key, type "PowerShell", Enter, then type \`node -v\` and Enter. A number such as "v24.11.0" must appear. Otherwise install Node.js from nodejs.org (LTS version, default choices), then restart the computer.
2. Open the **Claude** app. Go to **Settings** (bottom left, click your name, then Settings; or Ctrl+comma), **Developer** tab, **Edit Config** button.
3. A folder opens, with the file \`claude_desktop_config.json\`. Right-click it, **Open with**, **Notepad**.
4. Click **Copy** below. In Notepad, erase everything (Ctrl+A then Delete) and paste (Ctrl+V). If the file already listed other servers under "mcpServers", only paste the "stemma84" block next to them.`,
  "mcp.chat.after": `5. Save (Ctrl+S) and close Notepad.
6. **Quit Claude completely**: right-click its icon near the clock, bottom right, then **Quit** (closing the window is not enough). Start it again.
7. Check: in **Settings → Developer**, "stemma84" is listed as "running". In a new chat, ask "With Stemma84, give me a summary of my tree". Claude asks permission to use the tool: allow it.`,
  "mcp.code.before": `1. Choose the folder where you open your genealogy Code sessions (for example Documents\\Genealogy), or create it.
2. Open **Notepad**. Click **Copy** below and paste the text (Ctrl+V).`,
  "mcp.code.after": `3. **File → Save as**, in that folder. At the bottom, Save as type: **All files**, and name: \`.mcp.json\` (with the leading dot). Save.
4. In Claude, **Code** tab, open a new session on that folder.
5. Claude reports the "stemma84" server found in .mcp.json and asks whether you trust it: accept.
6. Check: ask "With Stemma84, give me a summary of my tree".

The token is written in plain text in that file: do not put this folder in a public repository or a shared folder.`,
  "mcp.trouble": `## If it does not work
- **"stemma84" is not listed** in Settings → Developer: the pasted text is malformed. Copy it again in full with the Copy button.
- **"failed" status or connection error**: the computer cannot reach the address. Open it in its browser; away from home, you need the public address (https://…), not the local network one.
- **Error 401**: the token is wrong or was removed. Create a new one and replace it in the configuration.
- **Node.js not found** (Chat tab): install it, then restart the computer.`,
};
