# Data entry guide

*[Version française](../saisie.md)*

Owners and editors edit the tree; readers only view it. An editor limited to one branch only edits that branch (see [Sharing the tree with the family](#sharing-the-tree-with-the-family)).

## Creating a person

**People** screen → **New person** (above the list). Given names, surname, sex, then **Create the record**: the record opens, ready to be completed. Since everyone was born, an empty **birth** is already there: just enter the date and place. The same goes for a parent, partner or child created from a record.

Names are formatted automatically: surname in capitals, given names with an initial capital ("jean pierre dupont" becomes "Jean Pierre DUPONT"). Some words are kept as they are (particles, compound names…): see "Capitalisation exceptions" in [preferences.md](preferences.md#capitalisation-exceptions).

## Reading a record

![A person's record](../images/en/fiche.webp)

The record opens **for reading**, in two columns (one on a narrow screen):

- **on the left**, the person's life: their events, one line each (type, date, place, and on the right the number of sources), then their sources and notes;
- **on the right**, their family: parents, brothers and sisters, then each union with the spouse, the couple's events and the children (→).

At the bottom right of the record, the **Close family** box stays in view as you scroll and shows a small tree: the person in orange, their parents above, their siblings beside them, their spouse and children below. A click opens the relative's record without changing screen, and Edit mode stays on. It disappears while a form is open, so that nothing you typed is lost. Click the box's title to fold it; the choice is kept on the device. On a phone, it is folded at first.

The person's **research to do** has its own box, below the identity and above the two columns, so as not to be confused with the notes.

Clicking an event unfolds it: full date (with its republican or Gregorian equivalent), full place, details, sources cited. A second click folds it. Hovering over the date or the place also gives the full version. A small dot shows the state of the event: solid teal if complete, orange if something is missing, empty if not entered. **Hovering over the orange dot** says what is missing: for example exact date, place, source. Occupations have no dot: a trade is never "to complete". A record without a permalink is not counted as incomplete for that reason; what makes an event complete is described in [preferences.md](preferences.md#when-is-an-event-complete).

The **orange badge** next to the name counts the person's research to do and corrections to check; it also appears in the list.

In the list, a record marked **finished** carries a green ✓ badge instead of the completeness bars, and the **A to Z bar** goes straight to the surnames starting with a letter.

## Editing a record

The **Edit** button, at the top right, brings out all the entry controls; **Done** returns to reading (an open form must first be saved or cancelled). Edit mode **stays on from one record to the next** (when going to the father, a child…) until Done, for as long as the browser session lasts. Readers never see these controls.

![The record in Edit mode](../images/en/fiche-modifier.webp)

### Editing in place

In Edit mode, the date and place of each event, and the given name and surname at the top of the record, are underlined with dots: **a click** turns them into a field. **Enter** saves, **Esc** cancels, **Tab** saves and moves to the next value, and leaving the field saves too. An unreadable date is not saved: the field stays open with the message. An unknown place is created, as in the form. A small tick confirms the save. An event without a date or a place shows "+ date" and "+ place".

### Swiping to edit or delete (tablet, phone)

On a touch screen, with a finger or a stylus (Apple Pencil included), **swipe left** on an event's line, a note or a citation: two buttons appear on the right, **Edit** (opens the form) and **Delete**. This works even outside Edit mode, for anyone allowed to edit the tree.

- A **short swipe** leaves the buttons open; touching elsewhere closes them. Only one line is open at a time.
- A **long swipe**, to the left edge, deletes directly.
- After a deletion, the item disappears and a banner offering **Undo** stays for a few seconds at the bottom of the screen. If you do not undo, the deletion is then sent; it is also sent at once if you delete something else, change records or leave the page. Deleting an event also removes its citations; removing a citation keeps the source in the tree.
- A mostly vertical movement scrolls the record as usual, and nothing starts against the left edge of the screen, reserved for Safari's back gesture.
- With the mouse, nothing changes: the pencil ✎ remains the usual way.

### Forms

The pencil ✎ opens the item's full form:

- **next to the name**: identity (given names, surname, nickname, sex, title);
- **on an event's line**: the event (no need to unfold it);
- **next to a note**: the note;
- **next to a citation**: the citation, and the repository, call number, view and record number of its source (see below).

An event's form first shows the essentials: type, date (read back below the field), place and, for a new event, the images of the record. The rest (place subdivision, GPS, tags, time, research state, details, notes, "private" box, and the label except for an "other" event or an occupation) is under **More details**. This part opens by itself when one of these fields is filled in (the number is shown), and stays open from one time to the next if you left it open. The cursor lands in the date for an existing event.

On the keyboard, in all the forms of the record: **Enter** saves, **Esc** cancels (you are asked to confirm if something was typed), **Ctrl+Enter** saves from a text area. On closing, the cursor returns to the control that opened the form. The **Delete** button is set apart, below the others.

**Deleting the person**: the red **Delete** button, at the top of the record next to **Done**. Their events, notes and links with families are removed too. You are asked to confirm; a mistake can be undone in **Follow-up → Change history**.

### Adding events

At the top of the events, buttons offer **what is missing**: **Birth**, **Baptism**, **Death**, **Burial** (an emergency baptism counts as a baptism, a cremation as a burial), then **Add an occupation** and **Other event…**; under a union, **Marriage** as long as it is not entered. The form opens with the type already chosen and the cursor in the date. **Save and add** (Shift+Enter) saves and immediately opens a new form, to enter several events in a row.

The **labels** appear below the name as soon as you click Edit: died for France, father or mother cannot be found, no descendants, record finished, private record… A click turns a label on or off, and it is saved at once, without a form.

### Age in the record

Many records give the person's age: "died aged 52", "the groom, aged 25". This age has its own field, **Age in the record**, in the event's form:
- **Where to find it.** For a death, a burial, a marriage, a marriage contract or a census, the field is next to the place. For other events, it is under **More details**. There is none for a birth or an occupation.
- **For a couple.** A couple event (marriage, contract…) has two fields: **Husband's age** and **Wife's age**.
- **How to write it.** As in the record: "35 years", "35 years and 3 months", "8 days", "2 weeks", "about 40 years", "less than a year", "stillborn", or in French ("35 ans et 3 mois", "un an et demi", "mort-né"). A number alone counts as years.
- **What is not understood** ("of full age", "in infancy") is kept as it is.

**The computed age.** When the birth date is known (or, failing that, the baptism's), Stemma84 computes the age at the date of the event:
- **Two dates exact to the day:** the exact age ("34 years", "1 year and 3 months", "12 days").
- **One approximate date:** the possible ages ("29 or 30", "29 to 33"), or "about 40" for a birth "about" a year.
- **No calculation** for birth and baptism themselves, for an estate, or when the uncertainty exceeds ten years.

**Display.**
- The event's line shows the record's age or, failing that, the computed age, in italics and less prominent.
- The unfolded event gives both.
- In the form, the computed age is suggested in grey in the empty field.

**Ages that do not agree.** If the record's age is too far from the computed age, an orange triangle says so: more than two years less, or more than three years more. Old records often round ages, hence this tolerance. It is often the sign of a wrong date, or of confusion with a namesake.

**Estimated birth.** When a person has neither a dated birth nor a dated baptism, Stemma84 works out their birth from the age written in a record. For example, "died on 3 May 1890, aged 52" gives a birth **about 1837**. It appears at the top of the events, with the record it comes from:
- **How it is computed.** An age in years counts completed years: the person was born between 52 and 53 years before the record. The middle year is kept. An age in months or days, with a record dated to the day, gives the day.
- **Several ages.** If there are several, the record dated to the day wins, then the oldest one: a young groom's age is more reliable than an old man's.
- **No estimate** for an age "less than" or "more than", an age not understood, or a record dated too vaguely.
- **Saving it.** In Edit mode, **Save as the birth** creates the Birth event with a "calculated" date (`CAL 1837` in GEDCOM, or `ABT` if the age was "about"). The estimate disappears as soon as a birth or a baptism is dated.

**GEDCOM.** Ages are read and written with the `AGE` tag, under the event, or under `HUSB` and `WIFE` for a marriage. GEDCOM does not know "about": "about 40 years" is exported as `40y`.

### Occupations

A person can have several trades during their life: **Add an occupation** (in Edit mode) adds one, as many times as needed. Only the name of the trade is required; date, place and source are optional. Each occupation is a line of the person's life, and all of them appear below the name, at the top of the record. Dated occupations are placed at their date, the others at the end of the list.

**One trade per line.** Several trades typed in a row ("Carpenter, Farmer, Miller") give as many occupations: the following ones take over the date, the place and the sources; the details and notes stay on the first. Two trades are separated by: a comma, a semicolon, a dash between spaces, "/", "+" and "puis" (then). Kept whole: "Sage-femme" (hyphen), "Employé des postes et télégraphes" ("et"), "Domestique, chez un notaire" and "Gendarme, retraité" (a detail, not another trade).

When a GEDCOM file is imported, each occupation (OCCU tag) likewise becomes a line, dated or not, separated in the same way.

### Notes

Notes are easy to format. The small bar above the text area offers:
- **Bold** and **Italic** (also Ctrl+B and Ctrl+I, or Cmd on Mac and iPad);
- **Bulleted list** and **Numbered list**;
- **Link**: it asks for the address.

What the bar adds stays readable in the text, and you can also type it yourself:

| You type | You read |
|---|---|
| `**word**` | **word** in bold |
| `*word*` | *word* in italics |
| `- item` at the start of a line | a bulleted list |
| `1. item` at the start of a line | a numbered list |
| `# Title` at the start of a line | a heading |
| `[the record](https://…)` | a link named "the record" |
| an address `https://…` alone | a link, shortened to the site's name (full address on hover) |

An empty line separates two paragraphs; a simple line break is kept. This formatting applies to the notes of a person or a couple, and those of an event, a source and a research item.

**Notes imported in HTML.** Heredis writes its notes in HTML. They are shown formatted, with their lists, bold and links. At the first edit, the note is saved in the form above. HTML is never shown as it is: no script, no style, no link other than `http` or `https`. On GEDCOM export, a note goes as it is saved (with its `**`, `-`, `[…](…)`), readable in any program.

The **Add a note** button is under each section and each union.

### The military register

![Military service and physical description](../images/en/service-militaire.webp)

A French military register sheet ("registre matricule", kept by the recruiting office) is stored in **two notes** of the person, apart from the others, in the **Military service** section of the record:

- the military service note: class, registration number, recruiting office, level of education, decision of the review board, details of service (enlistment, units, ranks, discharge…), campaigns, wounds, decorations, successive residences;
- the physical description note: hair, eyebrows, eyes, forehead, nose, mouth, chin, face, complexion, height, distinguishing marks.

In Edit mode, **Military register** opens a form with these fields. If it does not exist yet, it also creates the **Military service** event (enlistment date, place, unit); the source is cited on that event, with its images, as for any record.

Each note stays ordinary text, readable in any program and kept as it is by the GEDCOM export: one field per line, its name in bold. The field names are in French, whatever the language of the interface, so that the form can read them back:

```
**Classe** : 1912
**Numéro matricule** : 1234
**Détail des services** :
Incorporé au 00e régiment d'infanterie le 10 octobre 1913.
Passé au 00e régiment d'infanterie le 2 mars 1915.
```

A field of several lines goes on until the next field (or an empty line). A note already titled "Service militaire" or "Description physique" (imported from Heredis, for example) is taken over by the form: the lines it cannot place in a field are kept, at the end. The fields are described in [packages/core/src/military.ts](../../packages/core/src/military.ts).

### The photo

In Edit mode, the photo icon below the circle with the initials lets you choose an image (JPEG, PNG or WebP, 10 MB at most) to illustrate the person. It replaces the initials; clicking it opens it large. You can change or remove it: removing the photo does not delete the file, which stays in the media folder, filed in `portraits/` under the person's name (`portraits/DUPONT_Jean-Pierre.jpg`).

### Seeing all of a person's documents

At the top of the person's record, **Documents (5)** opens the viewer on all the images of their records, from the oldest to the most recent; undated ones come last. The number counts the records that have at least one image: a record of two pages counts as one. Without an image, the button does not appear.

It gathers the records of their events and unions, the sources for the person, and the records where they are named: witness, godparent, notarial deed, census entered by household. Each record appears only once, even when cited in several places. Everything follows the links of the tree, not names: two people with the same name are never mixed up. A child's record is not included, unless the person is linked to it.

**Record type**, in the bar, keeps only births, marriages, censuses… The transcription of each record is next to it, and anyone who can edit can correct it there.

Under **Sources for the person** and under a couple's sources, each source also shows the thumbnails of its images. Clicking its title opens the source.

### Attaching a record's image while entering it

The images of the record are part of the event. Unfolded, an event shows the thumbnails of its sources' images (a click opens the viewer, a PDF opens in a new tab), and a small icon on the line says there are some. In Edit mode, **Add the image of the record**, or a file dropped on the unfolded event, stores the image in the source cited (you choose which one if the event cites several). If it cites none, Stemma84 creates the record's source ("Acte de naissance - DUPONT Jean", date taken from the event), cites it on the event and stores the files in it, named as described below.

A new event's form also has a **Record images** field, which does the same on saving. **Choose from media**, next to it (and on the event in Edit mode), takes an image already in the tree instead of sending one: see below. You then complete the source (repository, call number, view) with the citation's pencil. If a file is refused (too large, unknown format), the event stays saved and a message says which one.

Under a union, **Add a source** cites a record for the couple: if they have only one event (marriage, civil partnership…), the source is cited for that event; otherwise, for the couple.

### Merging two people (duplicate)

When the same person was entered twice, the two records are brought together, as in Heredis:

1. **Open the merge**: on the record, in Edit mode, **Merge…**, then choose the duplicate; or, in **Tools → Data check**, Duplicates tab, **Merge** on the duplicate reported. The open record is **Person 1**: it stays. The other is **Person 2**: it disappears. **Swap 1 and 2** exchanges the roles.
2. **Choose detail by detail**: a table puts the two people face to face. For each detail that differs, tick the one to keep: given names, surname, nickname, sex, title, suffix, signature, personal number, tags, photo, Sosa number, boxes (private, died for France, no descendants…), and the events one has only once (birth, baptism, death, burial, cremation). For an event, you can also **keep both**. Nothing is ticked in advance: as long as a detail is not chosen, you cannot continue. Details that are identical, or empty on one side, are folded: the value filled in is kept.
3. **First confirmation**: a summary of the choices and of what moves from person 2 to person 1.
4. **Second confirmation**: **Yes, merge**.

What the merge does:
- everything else from person 2 moves to person 1: other names, events, notes, sources cited, media, research, corrections, roles as witness or godparent, unions and parents;
- the main name set aside, if different, becomes an **other name** of person 1 (no spelling is lost);
- the event set aside gives its sources, images and witnesses to the one kept, and completes what it lacks (date, place…); different details, notes and causes are put one after the other, and the event stays **private** if either was; two identical events (same type, date and place) become one;
- two unions with the same spouse become one, with all the children, events and notes; a child counted twice in a family is counted once;
- if person 2 was the main person, person 1 becomes it, and accesses limited to their branch start from person 1.

The merge is a single change in the history (**Follow-up → Change history**): it can be undone there like the others, and person 2 comes back, with their role as main person and their accesses if any. You cannot merge a person with their spouse, parent or child. To merge two duplicate sets of parents, merge the parents first: their identical unions then join by themselves.

## Family links

On the record, the **Parents** and **Unions** sections offer:

- **Add the father**, **Add the mother**: in place of the missing parent;
- **Add a brother or sister**: a child of the same parents (even when the parents are unknown);
- **Add a spouse**: creates a new union, with its type (married, unmarried couple, union);
- **Add a child**: under a union, a child of the couple; **Add a child (other parent unknown)** when the other parent is not known.

Each time, you choose between a **new person** (given names, surname, sex; the surname is suggested) and a **Person from the tree** (search by name, accents ignored). For a child, a brother or a sister, you specify the **parentage**: biological, adoption, foster, legitimation. The sex is chosen with a click; for a spouse, the sex opposite to the person's is suggested.

For a new person, the form also asks for the **date and place of birth**, then **of death**; for a married **spouse**, the **date and place of the marriage** as well. Everything is optional. If an event is refused (an unreadable date, for example), the person stays added and a message says so. From a record, **Add and add another child** (**Add and add another** for a brother or sister; Shift+Enter) saves and reopens the form at once, to enter siblings in a row.

The type of union is changed directly in the list at the top of each union.

The crossed-out ⛓ icon next to a parent, a spouse, a child or a sibling **removes the link** (after confirmation); the person's record is not deleted. A union with nobody left disappears; a union with a single person left is kept if something is still attached to it: event, note, source, research or correction (a marriage whose spouse was removed keeps its date and place).

**Deleting an empty union.** In Edit mode, **Delete this union** appears under a union with a single spouse, no child and nothing attached. No person is deleted, and it can be undone from the history. Deleting a duplicate record also removes the union it would leave empty. Those left from before are in **Tools → Data check**, Family links tab.

### A child attached to the wrong parents

1. Open the **child's** record, then **Edit**.
2. Under **Parents**, click **Detach from these parents**, then confirm.

The child no longer has parents; their record, the couple, its marriage and its other children do not change. To attach them to the right parents, open the record of one of them and, under the right union, **Add a child** → **Person from the tree**. You can also detach the child from the father's or mother's record: the crossed-out ⛓ icon next to their name, in the union's **Children** list.

**Careful**: on the child's record, the crossed-out ⛓ icon next to the father or the mother removes that parent **from the whole couple**. All the brothers and sisters lose them too, and the couple no longer has that spouse. Stemma84 says so before doing it. Use it only if that parent is wrong for all the siblings. A mistake can be undone in **Follow-up → Change history**.

A **Parents** block left empty (no father, mother, brother or sister) is only shown in Edit mode. **Detach from these parents** removes it, with any marriage left there without spouses; to get that marriage back, undo the removal of the parents in the history instead.

Stemma84 refuses:

- loops: a person cannot become their own ancestor (choosing one's grandson as father, for example);
- duplicates: the same couple twice, the same child twice in a couple;
- a second father or a second mother in the same family.

### Related couples and crossings

For each union, Stemma84 looks for the **common ancestors** of the two spouses. If it finds any, the union carries a badge saying they are related, with the degree; a click shows:

- the relationship in plain words ("second cousins");
- the **civil degree**: the number of generations from one to the common ancestor, plus those of the other;
- the **canonical degree** (that of Church dispensations): the longer of the two branches; if they are unequal, both are given;
- the **consanguinity of the children**: for each common ancestor and each path, (1/2) to the power (generations on both sides + 1), increased if the ancestor is themself born of a related couple. First cousins give 1/16, second cousins 1/64;
- a diagram of the two lines, **one per link** when the couple is related in several ways. The ancestors of the common ancestors are not counted again.

Only blood links known in the tree count: neither adoption, nor a shared surname. Two DUPONTs without a known common ancestor are not reported.

A **crossing** is the opposite: two people who are both relatives of the **main person**, but not of each other. Example: Jean DUPONT's paternal uncle marries a first cousin of his maternal grandmother. The union carries the **Crossing** badge; a click gives each one's relationship.

In the list of people, **Show** keeps only the **related spouses**, the **children of related couples** or the **multiple births**.

**Showing a single generation**: below **Show**, the **Generation** list keeps only the direct ancestors of the main person at that generation (1: themself, 2: their parents, 5: their 16 great-great-grandparents), in the order of the Sosa numbers (the Ahnentafel numbering: father 2n, mother 2n+1), with the number of places found. A number missing from the sequence is an ancestor to look for. **All ancestors** lists them all.

### Twins, triplets…

Children of the **same couple**, with **complete** birth dates **no more than a day apart** (births around midnight), are reported by themselves: a "Twins" or "Triplets" badge on the record, in the list and on the tree's cards. Approximate dates and years alone are ignored, as are two children with the same given name and sex, who are more likely a duplicate.

On the record, in Edit mode, above the brothers and sisters:

- **Confirm**: you have checked it in the records;
- **Dismiss**: it is not a multiple birth, Stemma84 will not mention it again;
- **Back to "detected"**: returns to what the dates say;
- **Multiple birth…**: if a date is missing, tick the brothers and sisters born at the same time; **Remove** cancels it.

This choice is in the history and is synchronised. It is not written in the GEDCOM export, which has no tag for it: the birth dates are there.

## Sources

On the line of an event without a source, in Edit mode, **Source** (in orange) opens the citation at once; with the event unfolded, **Cite a source** does the same; below the events, **Cite a source for the person** (what the source says of the person without being an event: a signature, a relationship…). You choose:

- **New source**: the title is computed from the event and the people (see [Source titles](#source-titles)), and so is the type of source (parish register for a baptism or a burial, civil registration for a birth…). You complete the archive repository (or **New repository…**: name, type, department), the call number, the view or views, the record number, the document's date and the link (permalink);
- **Source from the tree** (open from the start as soon as the tree has sources): a single record often proves several things (a marriage record also gives the spouses' parents); you find it by its title, call number or repository. Before any search, sources whose title carries the name of a person in the record are suggested, those of the expected record type first. The arrow keys go through the list, Enter chooses, then Enter cites.

**Call number and view from the link.** Many archive links contain the call number and the view of the record shown. Some carry the image name (`…/FRAD030_5E1234_0071.jpg`, or `?s=…_0001.jpg&e=…_0071.jpg` where `e` is the image shown), others parameters (`cote=4 E 98`, `vue=12`, `#vue/12`). As soon as the link is pasted into the **Link** field, the source's form shows what the link says below it, with the **Use it** button, which fills in the fields.
- Only what is missing or different is offered.
- A range entered ("70-72") that contains the link's view is considered right.
- The repository is offered too when the link gives the department and a single departmental repository of the tree matches it.
- The call number is written with spaces (`5E1234` → `5 E 1234`); correct it if the archives write it otherwise.
- An `ark:` link alone says nothing of the call number: nothing is offered.

Claude can also list the sources whose link differs from the record, and propose to correct them (see [ai-mcp.md](ai-mcp.md)).

For each citation, you specify:

- the **type of evidence**: direct (the record states the fact), indirect (the fact is deduced; an age at death gives an approximate birth), negative (the fact is not in the register), not assessed;
- the **reliability** from 0 (doubtful) to 3 (certain), like the GEDCOM QUAY tag;
- **what the source says**: record number, page, age stated…

The pencil next to a citation edits or removes it (the source stays in the tree). It also edits, below, **the repository, call number, view and record number of the source**, without leaving the record; if the source is cited elsewhere, a warning reminds you that the change applies to all its citations, and the **All the fields of the source** link opens the Sources screen. A source's title is a link to its record in the **Sources** screen.

When a cited record already has its image and its permalink while the research for the event is still "to do" or "in progress", the person's page suggests, above the events, **marking it finished** with one click.

A cited source counts for the gauge: depending on the preferences, an event becomes "complete" when it has an exact date, a place, a source (direct only, if you chose so) and finished research.

### The Sources screen

All the tree's sources, with a search on the title, call number and repository, and the number of citations of each. The **Filters** button, below the search, filters the catalogue. Each criterion is chosen "with" or "without": **Transcribed** or **Not transcribed**, **With images** or **No image**, with or without notes, with or without a call number, cited or not, private or not. **Date added** separates the sources **added in the last 30 days** from the **older** ones. **Record type** shows only births, baptisms, marriages, deaths…; you can choose several, for example births and baptisms. Several filters combine, and a source must meet them all: **With images** and **Not transcribed** give the records still to be transcribed. Next to each choice is the number of sources you would get. A second click removes a filter, **Show all** removes them all; the filters chosen stay visible as badges when the panel is closed, and are kept when you come back from a record.

- **Also in the text of records**, a tick box: the search also covers the sources' transcriptions and notes. Untick it to search only the title, call number and repository. An extract shows under each source found, and the words are highlighted right into the transcription.
  - Every word typed must be there; “in quotation marks”, they must follow each other. “labour” finds labourer and labours.
  - A surname also finds its **variants** (Settings → Dictionaries → Surnames).
  - **Similar spellings** also accepts what sounds or is written almost the same: DUPONT, DUPOND, DUPON.

![A source's record](../images/en/source.webp)

On each line, **T** marks a transcribed source and **M** a source with images. These two marks are changed in **Settings → Display**: letters, emojis (📝 🖼️) or signs of your choice; the choice applies to the device. A source's record shows its details, its transcription, its notes, and **Cited by**: each event or person that cites it, with a link to the record. The pencil opens all the fields (certainty of the source; nature: original, copy, abstract; author, personal classification, transcription, private source). **New source** creates a source without citing it right away. Deleting a source also removes all its citations.

### Newspaper articles

![A newspaper article](../images/en/presse.webp)

A press cutting (birth, marriage or death notice, obituary, news item, legal notice, military column, award) is a source of type **Press**. Its form changes:

- **Newspaper**: the newspaper's title ("Le Petit Exemple"). It is also used to name the image (`presse/1934-07-14_Le-Petit-Exemple_DUPONT.jpg`, see [media-naming.md](media-naming.md));
- **Issue date**: the date printed at the top of the newspaper;
- **Kind of article**, **Page** and **Column**: to find the article in the issue;
- the call number, view and record number disappear: they are of no use for a newspaper.

The title is composed by itself as long as **Automatic title** is ticked: kind of article, newspaper, date. The rule for records does not apply to articles.

**From the link.** Pasted into **Link**, a Gallica link gives the page (`…/ark:/12148/bpt6k…/f3.item`: page 3) or the issue date (`…/date19340714`); a RetroNews link (`…/journal/le-petit-exemple/14-juillet-1934/…`) gives the newspaper and the date. The form offers them below the link, with **Use it**. Nothing is downloaded: Stemma84 only reads the address.

**The image.** Attach the whole newspaper page, or the article alone cut out: **Add images**, as for a record. The transcription holds the text of the article, as printed.

**People named.** On the article's record, the **People named** list replaces "Cited by". **Link a person named** chooses a person from the tree or creates one (given name, surname, sex), and notes their **role** as the article puts it ("the deceased", "his widow", "his son-in-law"). Each person linked receives a citation of the article on their record (direct evidence, the role as a note): the article appears in their sources, on their timeline at the issue date, and in the GEDCOM export. A person created here still has to be attached to their family.

To draw events from the article (the death, the funeral, an award), an occupation or a residence, enter them on the record and cite the article. Claude can propose it (see [ai-mcp.md](ai-mcp.md#newspaper-articles)).

In the GEDCOM export, the page, column and kind go in the source's `_STEMMA` block (`PAGE`, `COLN`, `GENRE`), the newspaper in `TYPE` and the issue date in `DATE`.

### Notarial deeds and estates

![A marriage contract in detail](../images/en/acte-notarie.webp)

A marriage contract, a will, an inventory or a division often says more than civil registration: who inherits, what share, and what the family lived on. Stemma84 keeps this **on the source**, as the deed writes it.

#### Detailing a deed

1. Open the deed in **Sources**. Its type must be **Notarial deed**.
2. Click **Detail the deed**, then choose the **kind of deed**: marriage contract, will, deed of gift, probate inventory, division, estate declaration, sale, lease, loan or annuity, receipt, guardianship.
3. Write down the **notary**, their town, and the **registration**: it helps to find the deed in the indexes.
4. **People**: one line per name, with their role (deceased, heir, seller, witness…), the relationship written in the deed and their share. Those the source already concerns are suggested.
5. **Link to a record**: the deed then shows on that person's record, under **Notarial deeds and estates**. A name without a record stays written down.
6. **Assets**: one line per asset, with its value as the deed writes it.

The date of the deed is that of the source (**Document date**).

#### Values

- "1 200 livres 10 sous 6 deniers", "350 fr. 50" or "20 000 euros" are understood, and the **total** is worked out for you. Debts are taken off.
- Livres, francs and euros are never mixed or converted.
- A value Stemma84 cannot read ("3 écus") stays written, and the screen says it is not counted.

#### Leads, never links
- **No record** points out an heir, a seller… the tree does not know yet.
- **Children in the tree the deed does not name**: when a deceased person and their heirs are entered, Stemma84 compares with their known children. A child who died before the deed is not mentioned.
- None of this creates a family link: attaching people is up to you.

#### Privacy
For a reader or a share link, a hidden person leaves an empty line, and the deed's assets are hidden with them. In a recent deed, names without a record and assets are always hidden.

In the GEDCOM export, the details go into a note of the source: the format has nothing for them.

### Source titles

Titles follow a single form, in French whatever the language of the interface, because they are part of the tree's data: **"Acte de naissance - DUPONT Jean Pierre"** (birth record), "Acte de mariage - DUPONT Jean et MARTIN Marie" (marriage record). They are computed and kept up to date automatically:

- **the document** (record of birth, baptism, marriage, death, burial, census, military register, will…) is read from the title, recognising the usual ways of writing it and bringing them back to the standard form. The title says what the record is: a baptism record cited to prove a birth remains a baptism record. If the title does not say, the document is deduced from the event cited;
- **the people** are those of the event matching the document (the baptism for a baptism record, the marriage and both spouses for a marriage record), with their name as written on their record. Correcting a surname or a given name therefore corrects the titles of its sources.

A source whose document cannot be deduced (cited only on a miscellaneous event or on a person) keeps its title.

**A source cited by several events.** Citations are read in the order they were entered: without a conflict, the oldest one gives the people. A marriage record also cited for the birth of one of the spouses, for example, keeps the marriage. But if several events of the same type name different people (two marriages of different couples for a single marriage record), one of the citations is probably a mistake:

- the title keeps the people named by the source's **original title**, otherwise its current title;
- if neither allows a choice, the title is no longer changed;
- the **Data check** reports the source as cited by unrelated events: open it, check the record and remove the wrong citation with the pencil. The title is recomputed as soon as a citation is added or removed. Only citations with **direct evidence** count: a marriage record giving the spouses' births, or a birth record giving the parents', is cited with **indirect evidence** and is not reported. Twins declared in the same record (birth or baptism) and censuses are not reported either.

At the first recalculation, the old title is kept and shown in the source's record, under **Original title**: nothing is lost (a call number or a page number written in an imported title, for example). The titles of the whole database are brought to the standard form when the server starts and after each GEDCOM import.

To write a title of your own, untick **Automatic title** in the source's form: that title is never changed again. Ticking the box again returns to the standard title.

### Record images

In a source's record, **Add images** attaches the photo or scan of the record: JPEG, PNG, WebP, TIFF, BMP or PDF, 30 MB at most per file, several at once if needed (front and back, several views). Each file is copied into the media folder, filed and renamed automatically after the source: repository, call number, view, record type and people of the event matching the title (`naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg`, see [media-naming.md](media-naming.md)). It is therefore better to cite the source and fill in the repository, call number and view **before** adding the image. The file's original name is kept in the database. The same image is not added twice to a source.

**An image already in the tree.** **Choose from media** opens the media library as thumbnails, with a search in the file name, the record's title, the people and the view. **Choose** stores the image in the record: it stays in its own, and a copy is filed in this one under its name, as for a page carrying several records. The images of the record itself are not offered.

**An image from the import folder.** **Import folder**, next to it (on a source, on an event in Edit mode and in a new event's form), lists the images copied into that folder on the server, with a search. Those whose name points to this record come first, with the reason. **Choose** files the image in the record, then removes it from the folder. An account limited to a branch has no access to it.

**TIFF and BMP converted to JPEG.** Stemma84 checks the format of each image when filing it. A TIFF or BMP is converted to JPEG, at full resolution and quality 90: the difference cannot be seen, and the file is 5 to 10 times lighter. It is then shown everywhere (thumbnail, viewer, transcription, annotations) and Claude can read it. A multi-page TIFF becomes one image per page, in order. The original is not kept: the quality copy stays at the archives, at the permalink's address. An unreadable file (damaged, or a rare variant of the format) is refused with a message. This applies to every way in: adding from a record, attaching a folder, the import folder, Claude's proposals. PDF stays PDF.

The name follows the source: if its title is recomputed (a person renamed, a citation corrected) or if its call number or view changes, its images are renamed at once. The original name does not change. An image is not renamed when its source is cited by unrelated events, nor when the same file serves another source.

Clicking a thumbnail opens the **viewer**: the image large, the transcription next to it (below on a phone). The magnifier, or a double-click on the image, switches to actual size to read the details; Esc closes. PDFs open in a new tab.

When there are several images, go from one to the next by **swiping** the image (finger or mouse), with the arrows on it, those of the keyboard or the thumbnails at the bottom, which a button in the bar hides. An enlarged image moves instead of changing: the arrows then turn the page. Two fingers enlarge it.

You can also **drop files** anywhere in the source's images box, or on the record in a person's record, even outside Edit mode.

**Removing an image from the record.** In a person's record (event unfolded, in Edit mode) as in the source's record, a thumbnail's bin, **Remove this image**, asks for confirmation then removes the image from this record only. The record, its citations and its transcription stay. If the same page is also stored in another record, the question says so, and the other record's copy is not touched. **Remove** keeps the file in the media folder: **Put the image back** appears at once, and the **Change history** can undo it later. **Remove and erase the file** cannot be fully undone: only a backup keeps the file. An image that also serves as a portrait leaves the record but stays on the person's.

The file kept appears in **Tools → Clean-up**, among the files unknown to the tree: deleting it there prevents putting the image back.

**Deleting from the Media screen.** A thumbnail's bin asks **Also delete the file on the server?** "No" removes the image from the tree and leaves its file in the media folder; "Yes" erases the file. The history brings back the image's record, but not an erased file: only a backup keeps it. In the Windows application, the file concerned is the PC's copy.

#### The order of images and their place

A record often has several images: front and back, left and right pages, a record spread over two views. Their order matters: it is that of the viewer and the transcription.

- **When added**, each image takes its place according to its file name, even if the files arrive out of order. The clues read are the view (`…_0071.jpg` before `…_0072.jpg`), the front before the back (`acte_recto`, `acte_verso`, `f12r`, `f12v`), numbered copies (`acte.jpg`, `acte (2).jpg`, `acte_3.jpg`) and the order of shooting (`IMG_2041`, `IMG_2043`). These names are compared only if they have the same form: `scan.jpg` and `acte.jpg` say nothing of the order, and the new image then goes last. A view noted when adding comes before the name. An order chosen by hand is not changed by later additions.
- **Changing the order** (owner and editors): in the source's record, or in the unfolded event in Edit mode, **drag** a thumbnail to its place. A blue bar shows where it will go. The **‹ ›** arrows below each thumbnail move the image one step forward or back, with a finger or the keyboard.
- **Moving to another source**: the ✥ button below the thumbnail. It first offers the event's other sources, then a search by title or call number; the image goes after the images of the source chosen. In an event citing several sources, you can also drag the image onto a thumbnail of the other source. Annotations follow the image; the transcription stays with its source.
- **A page carrying several records**: a single register view often contains several records, for example a baptism and a burial. Each record then has its own image: a copy of the page, stored in its source and named after it (see [media-naming.md](media-naming.md)). Copies are recognised by their identical content.
  - **Spotting**: below the thumbnail, **Same page as:** gives the other records on the page, with a link to each. In the media library, the thumbnail says how many records it carries.
  - **Reusing**: the ⧉ button below the thumbnail attaches the page to another record as well. It first offers the sources with the same call number, then a search by title or call number. The image stays in its record.
  - **Finding a page already stored**: when a source has a call number and a view, and another source with the same call number already has an image for that view (or a view within "274-276"), the source's record offers that page: **Attach to this record**.
  - A page is attached only once to a given source. The import folder accepts a file identical to another record's image, and files it under the name of the record concerned.
- **Files follow the order**: the first image carries the source's name, the next ones the same name followed by `_2`, `_3`… Two images swapped swap their names.
- **Order to check**: when the order does not follow the original file names, an orange warning says so in the source and in the event, with the order of the names. The **Put back in name order** button restores it. The **Media** screen lists all the records concerned at the top ("Image order to check"), to go over an old import in one go.

### Transcribing a record

The **Transcribe** button, at the top of a source's record (owner and editors), opens the record's image large and, next to it, the area where you type the text (below on a phone). You transcribe while looking at the image:

- the **wheel** zooms gently around the pointer, with no fixed steps, up to 400%; the **−** and **+** buttons do the same in small steps, keeping the same spot of the image at the centre; the percentage returns to the whole image, as does a double-click on the image;
- the zoomed image is **moved by dragging it**, without leaving the text;
- the signs **[illisible]** (illegible), **[?]**, **[sic]** and **[…]** are inserted with a click where the cursor is;
- **Ctrl+S** or **Save** saves; closing with unsaved changes asks for confirmation;
- the arrow keys stay in the text; the ‹ › buttons of the bar go from one image to the next.

Without an image, the text area opens alone. The viewer opened from a thumbnail also has its **Transcribe** button. The **With images** and **Not transcribed** filters of the Sources screen, together, list the records still to be transcribed.

The same viewer opens from the record's image **in an unfolded event**: it shows the images of the event's sources one after the other, each with its source's transcription next to it, and anyone who can edit can transcribe there without going through the Sources screen. On an iPad, the Apple Pencil writes by hand in the text area, and the iPad converts the handwriting into text (iPadOS's Scribble feature, nothing to set in Stemma84).

### Linking the people named in a record

A record often names people other than its subject: witnesses, godparents, informant, officiant, a relative mentioned. Those who are in the tree can be linked to it:

- **from the record** (Sources screen), **People named in the record** section: **Link a person named**, then choose the person, their **role** and optional **details**, as the record gives them ("uncle of the groom, 45, farmer");
- **from the person's page**, in Edit mode, in the unfolded event: the same button.

If the record proves several events, choose the one in which the person is named. A record that is not cited on any event cannot receive a person: cite it first.

**Suggestions from the transcription.** When the record is transcribed, Stemma84 suggests the people of the tree whose surname and at least one given name appear in it, a few words apart. The subjects of the record, their parents, people already linked, and those born after the record or more than a hundred years before are left out. These are leads: someone else with the same name may be among them, and nothing is linked without your click.

The person linked sees the record on their own page, under **Named in other records**, with a link to the person concerned and to the record. The pencil changes the role, the bin removes the link (the person and the record stay), and the history lets you undo. The link is exported to GEDCOM (`ASSO`). For a press article, see [Newspaper articles](#newspaper-articles).

### Annotating a record's image

In the viewer, **Annotate** (owner and editors) lays a drawing layer over the image: circle a name, underline a marginal note, highlight a passage. The **image file is never modified**: the strokes are saved separately and laid on top when displayed.

- Tools: **pen** (thin stroke; with the Apple Pencil, it thickens when you press), **highlighter** (wide and translucent), **eraser** (touching a stroke erases it), and four colours: red, blue, green, yellow.
- **Undo** (or Ctrl+Z) reverses the last gesture. Strokes are saved by themselves one second after the last one; the state is shown in the toolbar.
- Once a stylus has been used, **the finger no longer draws**: it moves the zoomed image, as in Notes on the iPad. Without a stylus, the finger and the mouse draw.
- Zoom stays available while annotating; the strokes follow the image.
- **Done** leaves annotation. The strokes are then shown to everyone, readers included; the eye in the bar **hides** them while you read.
- Annotations are not exported in the GEDCOM file; they are in the backups.

### Card on hovering with the Apple Pencil

On an iPad that allows it (iPad Pro M2 or later, iPad Air M2 or later, with the Apple Pencil Pro or Apple Pencil 2), bringing the tip of the stylus close to a name without touching the screen shows a small card: years, birth (or baptism), death (or burial), occupation and parents. It works on the relatives in the record, the list of people and the tree's cards. The card goes away when the stylus moves off or touches the screen. Neither the mouse nor a finger makes it appear.

The iPad does not pass the other Apple Pencil gestures (squeezing, double tap, rotation) on to websites: only an iPad app could use them.

## Entering a record beside its image

A single page to fill in, beside the image of a **birth**, **baptism**, **marriage**, **death** or **burial** record, or of a [census](#entering-a-census-by-household). For the owner and the editors of the whole tree.

![A birth record being entered](../images/en/saisir-un-acte.webp)

### Opening the page

- **The image is already in the tree**: open it from **Sources**, **Media** or a person's record, then **Enter this record**. What the tree already knows is filled in.
- **The image is a new file**: **Sources → Enter a record**, then drop or choose the file. It is only filed in the tree when you save. If the same image is already there, Stemma84 says so and offers to open its record.

On a computer and on a tablet held sideways, the image and the page are side by side; on an upright tablet, the image stays at the top and the page scrolls below. Drag the edge of the image to change the split. Zoom with the wheel, two fingers, a double-click or the buttons. A PDF or a TIFF opens in another tab.

### Filling in the page

Choose the type of record, then the date, the place and the people: parents, bride and groom, spouse, and as many witnesses, declarants and godparents as needed. For each, the age, occupation and residence written in the record. Leave empty whatever the record does not say.

As soon as a name is typed, Stemma84 shows similar people **already in the tree**, and why: same name or a name that sounds the same, matching birth, same parents, same spouse. **This is the person** chooses them; **Search the tree** finds someone else. Nothing is linked without your click.

- A main person (child, parents, bride and groom, deceased, spouse) with no record chosen gets a **new person record**.
- A witness, declarant or godparent with no record chosen is **named in the note** of the record. If the declarant is the father, choose "this is: father" next to their role.

**Time**: "16:30", "4:30 pm", "4h30", "noon" or "midnight" are understood and written on 24 hours; an impossible time is refused.

The page is kept on the device from the first field filled in until it is saved: you can leave it and come back. The image of a new file is not kept, so it has to be chosen again.

### Checking before saving

This button shows the **list of everything that will be created or changed**, person by person, with the details field by field. Nothing is saved yet.

- **The record and the tree disagree** (date, place, age, parent…): choose **Keep the tree** or **Use the record**. For a different marriage date, a second marriage can be added alongside (civil and religious). An empty field in the tree is simply completed.
- **Estimated births**: someone whose birth is unknown to the tree is given one, worked out from their age. Untick it to leave it empty. A known birth is never changed by an age; a discrepancy is pointed out.
- **Possible duplicates**: a new person looks very much like someone in the tree.

If the tree changes in the meantime, the list is rebuilt and shown to you again.

### Saving, then undoing if needed

**Save the record** writes everything at once. The record is cited as the source of every fact; occupations and residences become events dated from the record.

Next: open the person, enter the **next record on this page** (the image and call number are carried over, the record has its own source), or **Undo the whole entry**. Undoing remains possible later in the [history](history.md). It removes the image from the tree, but its file stays on the server until the [clean-up](#clean-up).

## Entering a census by household

Same page and same rules as for [a record](#entering-a-record-beside-its-image): choose **Census** at the top of the page. A source of type census opens there directly.

![A household beside the census page](../images/en/recensement.webp)

The **Censuses** menu gathers the households already in the tree (search by name, town or address, filters by town and year, sorting by town, year or name of the head of household; a click unfolds the household) and those still to be entered: their record is filed, but not yet their household.

### Checking the households read by the AI

In the **Censuses** menu, **Start** opens the first household to check, then the next ones follow: town by town, one family after another, from the oldest year to the most recent. Someone confirmed in 1901 is thus often recognised by itself in 1906.

1. **Compare the list with the image.** The safe lines are already ticked ✓, with their record. Stemma84 ticks one only if the name, sex, age and family links in the tree agree, with no possible namesake and no doubt reported by the AI. The pencil lets you correct a line.
2. **Answer the questions in orange**, one at a time: **This is the person**, **Create a record**, **Keep the name only** or **Search the tree**. The create button says what it adds (born about 1908, child of Joseph and Rose). On the keyboard, type the number of the answer.
3. **Matches the image, next** (Ctrl + Enter) saves the household and opens the next one. **Later** moves on without saving. **Undo**, at the top of the next household, removes what has just been saved and reopens the household.

The small tree appears only under a question. The household tree stays folded, and disappears when everything is in order. Nothing is created or linked without your click: **What will be saved** gives the details. The rest (town, source, previous household, notes, rejection) is folded at the bottom.

### Filling in the household

Enter the year (or date), the town and the address, then **one line per person**, in the order of the list: surname, given names, age or year of birth ("35 years" or "1866"), occupation and relation to the head. The first line is the head of household.

- People **already in the tree** are suggested under each line, with the reasons. Nothing is linked without your click.
- With no record chosen, the head and their family get a **new person record**; a servant, worker or lodger is **kept by name**, in this household. Every line can be changed.

The **household tree**, folded above the lines, opens when you click its title; Stemma84 remembers your choice. It puts everyone in their place: the couple, their children, their parents, then the other people in the household. Click a person to go to their line.

- **✓ on green**: record chosen. **? with a green border**: record suggested, to confirm. **Dashed +**: no record in the tree. **Pale**: someone the tree knows and the list does not name (spouses and parents, even if already dead; children, only if they could be alive that year).
- A **solid** line is a link already in the tree; a **dotted** one is a link given only by the list.
- A mother, nephew or brother-in-law the tree does not link stays with the other people in the household, with the relation as written: Stemma84 does not guess kinship.

Under each suggested record, **Close family** shows in a single tree their parents above, their siblings beside them, their spouse and children below; the suggested record is solid orange, those the list also names are ticked in light green, the others are pale. The first is open; open another to compare two people of the same name. These trees only show: they choose and link nobody.

### Seeing the page while checking

A household proposed by the AI opens beside the image of the list. If it is not in the tree yet:

- **It is already in the import folder**: Stemma84 suggests the file from its name, either the same as the image in the link (`FRAD030_135_1886_6M239_0015.jpg`), or the same call number, view and year, or the surname and a given name of the people. When the record's call number gives a part (6 M 193/5, view 4) and the file name only the general call number (`FRAD005_6M_00193_0053.JPG`), Stemma84 works out the page by comparing the expected views with the file numbers, then from the images already filed; if only the order of the parts decides, it asks you to look. So give each record its full call number and view. Failing that, it shows the images of the same microfilm (`6MI007_0210_D.JPG`: the view on the reel is not the view in the commune) or, with no call number in the name (`AD071_39_1921_0149.JPG`), those of the same department and year: **Look at this file** shows it so you can check. **This is the file** shows it; **Other image** sets it aside. **Import folder** lists all the files, with a search. When you save, the image is filed with the record and leaves the import folder; it stays there if an AI proposal is waiting for it for another record.
- **The same page was already used** for another household (same repository, call number, view, year and town): it is shown by itself, and will be filed with this household too. **Other image** sets it aside if it is not the right one.
- **The link leads to the image itself** (JPEG file, PDF, IIIF address): **Download the image** gets it in one click.
- **Otherwise**, **View the page at the archives** opens it in another tab. Many sites, including the Gard archives, refuse automatic downloads and do not allow their pages to be shown inside another; Stemma84 does not work around this. Download the image on the site and drop it on the page, or copy it (the image, its direct address, or a screenshot with Windows + Shift + S) then click **Paste** or press Ctrl + V.

The image is filed with the census when you save. Once shown, the arrow above it saves it on your device.

Taking a file from the import folder, pasting an image and opening the link also work for other records without an image.

### A household on two pages

A household often starts at the bottom of one page and ends at the top of the next.

- **With the AI**: it says which pages the household is on. Stemma84 looks for each image in the tree, then in the import folder, and shows them all: move between them with the arrows above the image. If one is missing, a message says so and its place waits for the image; if the AI gave their direct addresses, **Download the 2 pages** fetches them. **Remove this page** takes away a page announced by mistake.
- **By hand**: **Add the next page**, above the image, then give the second image. You can also choose both files at once. The view you typed follows: "12" becomes "12-13". **Move before** changes the order.
- When you save, all the images are stored with the census, in order. You can save even if one is missing, and add it to the source later.
- **Another household on this page** starts from the last page. Tick **This household is on this page** on each page it is on.

There are 4 pages at most. The button is there for other records too.

### Comparing with the previous census

Stemma84 looks for the same household in an earlier census, from the people in common or the address, including censuses entered person by person. **You choose** the right one, look for another, or answer "None of these households".

The next page then shows the **arrivals**, the **departures** and those **in both**. A reason is given only if the tree knows it (birth, death, marriage, another household the same year); otherwise Stemma84 says it does not know.

### Checking and saving

- **Family links**: the census suggests them, it does not prove them. The boxes are empty, and only the links you tick are created. "Child of the wife" is offered separately, because the list does not say so. Nephew, mother-in-law, son-in-law… stay as text.
- **Estimated births**: only for those whose birth the tree does not know; untick to refuse. A known birth is never changed; a discrepancy is pointed out.
- Each record gets a **Census** event (date, address, age, relation as written) and the occupation, with the census as the source. A census of the same year and place already on the record is completed, not duplicated.

**Undo the whole entry** removes everything at once. To read it again, unfold the Census event on a person's record, then **Show the household**.

### Editing a saved household

Open the household in **Censuses** (or the Census event of a person's record in Edit mode), then **Edit this household**. It is the same screen as for [checking the households read by the AI](#checking-the-households-read-by-the-ai), beside the image, with the answers already given.

- The **pencil** corrects a line. **Choose another record** asks the question again, with the similar records, the small tree and the one the AI had pointed to. For a name kept without a record, **Choose a record** does the same and opens the search in the tree. **This is the head of household** puts the line first.
- The date, town, address and previous household are folded at the bottom.
- **Add a family link**, under the pencil, links the line to any other in the household: "child of" (one or two parents), "husband or wife of", "father or mother of". Useful when the list writes no relation, or when the household holds two families. Both people need a record, chosen or to be created. The link shows on both lines, and the cross removes it. This button is also there when checking the households read by the AI.
- Stemma84 only offers a link by itself when the list writes "wife", "son" or "daughter", and when it is missing from the tree. "Femme Martin" (wife Martin), when the head has another name, means the wife of the Martin in the household, not of the head. Likewise, "leur fils" (their son) Martin, written after the son-in-law Martin and his wife, is offered as their child: same name, and at least 16 years apart.
- **Save the changes** also corrects the census and the occupation on the people's records, without duplicates. What you changed there by hand stays. **Undo the change** puts everything back as before.
- Someone removed from the household loses what it had given them: their census, occupation and estimated birth, if they come only from it. Their record and family links stay; Stemma84 says so when they date from this entry.

**Complete this household** replaces this button when the census was entered person by person: the list opens with the people already known, and becomes a household when you save. What is already on the records does not change. A census noted on a couple cannot be opened this way.

### Deleting a duplicate household

The same household has sometimes been entered twice, under two sources. Unfold the extra one in **Censuses** (or the Census event of a person's record, in Edit mode, then **Show the household**) and click **Delete this household**. The confirmation shows the date, town, address, members and source; it points out a source without an image, which helps to recognise the duplicate.

- **What goes**: the household and its lines, and its links with the previous and next censuses. The people, their events, the citations, the source and its images stay.
- If some Census events are in no other household, the confirmation says so: these people then stay in the list, as a census entered person by person.
- **Undo** appears straight away; later, the deletion is undone in [the history](history.md). If the source has been deleted in the meantime, bring it back first.
- Reserved for the owner and the editors of the whole tree.

In a GEDCOM export, a household containing names without a record becomes a note of its first person; imported again, it does not become a household.

## Conclusions on hard cases

On the record, in **Edit** mode, the **Conclusions** block is for uncertain parentage and records that contradict each other: the **question**, what it is about (father, mother, something else), the **evidence for** and **against** (a sentence and, if any, the record), the **conclusion** and its degree: **certain**, **probable**, **possible** or **unresolved**.

![A conclusion on the record](../images/en/conclusion.webp)

- A conclusion **changes no link**: links are edited as usual.
- The AI can **propose** one, which you accept or reject. See [the AI](ai-mcp.md#proposing-a-conclusion).
- In the **family story**, a father or mother whose parentage is discussed is followed by "probable parentage", "only possible" or "not established". The discussion is told with its records; an unresolved case goes with the open questions when they are requested.
- A **private** conclusion, or one about a living person, is hidden like the rest. A record used as evidence is not offered for clean-up.
- In **GEDCOM**, it becomes a note on the person; on re-import it stays a note.

## The tree

The **Tree** screen opens on the **main person** (Sosa 1, see below). It shows one card per person around the central one: their ancestors above (1 to 15 generations, your choice is remembered), their brothers and sisters on the left, **all their spouses** on the right (in the order of the unions) and under each one the children of that union. Each card carries the photo or initials, the SURNAME, the given names, and the birth and death preceded by their symbol. The date and town of the marriage are in a banner below each couple, preceded by the union symbol ⚭.

![A person's ancestors](../images/en/arbre.webp)

- The **ancestors' other unions** are shown too, up to the great-grandparents: the first wife of a grandfather who divorced and remarried appears next to him, on a card with a dotted border, joined by a line marked ⚭ (hover for the date and place). They are placed on the outside: left of the fathers, right of the mothers.
- **A click** on a card opens, without moving the tree, **their record next to the tree** (below on a phone); you can read it and edit it, and **Full screen** opens it in the People screen. The cross, always visible at the top of the record, or a click on the tree's background closes it (the background closes nothing while an entry is in progress). **A double-click** opens the record full screen, in Edit mode (the **Open the record** button does the same from the keyboard).
- **Centre**, at the top of the record, puts that person in the middle of the tree. The **Auto-centre** button above the tree does it on every click; it is off at first, and the choice is remembered on the device. **Centre on another person…**, **Main person** and **Previous person** always move the view.
- The **symbols** before dates are chosen in **Settings → Display**: genealogical symbols (* birth, ⚭ union, † death), letters, emojis, or your own. The choice applies to the device.
- You **move** the tree by dragging it, with the mouse or a finger, and **zoom** with the wheel, by pinching or with the − and + buttons; the third button shows the whole tree.
- The higher you go, the smaller the cards: full up to the great-grandparents, then with the years only (generations 5 and 6), then with the name alone. The central person is always placed in the middle of the screen, with as much family around them as fits at a readable size; the third zoom button shows the whole tree, even with 10 generations or more. Zoom in to read, and hover over a card for the name and the years.
- A small arrow at the top of a card says that the parents are known: **Centre** on that person to move the tree up.
- **Completing the tree** (owner and editors): click **Edit the tree**, at the top, or press the **E key**. The button becomes **Edit mode**; a second click leaves it. It is off at first, to avoid stray clicks, and the choice is remembered on the device. In this mode, unknown parents appear as **dotted "+" boxes** (over two generations): a click opens the form to create the person or choose someone from the tree. The **Add a child** and **Add a spouse** buttons appear above the tree.
- When the person had several unions, all are drawn; in edit mode, the **Union** list above the tree chooses the couple the child is added to.
- The **width of the record** is set by hand: drag the small bar between the tree and the record, with the mouse or a finger (or with the left and right arrow keys when the bar is selected). When wide enough, the record switches to two columns. A double-click on the bar restores the original width. The choice is remembered on the device. On a narrow screen, the record stays below the tree and takes the full width.
- **Previous person**, below the central person's name, goes back to the one who was in the centre before, as many times as needed; the arrow next to it goes forward again. These buttons appear as soon as you have changed person. Your path is still there when you come back from a record opened full screen. The arrows at the very top of the screen move between screens instead.
- After moving around, the **Main person** button centres the tree on them again.
- From a record, the **Whole tree** button or the **A key** opens the [whole tree](#the-whole-tree), centred on the person, who is highlighted. The other views are one click away, centred on them too. From the menu, the tree always starts from the main person (or the first person in the list as long as none is chosen).

### Adding a relative from a card

In **edit mode**, each card of the Ancestors, Hourglass and Descendants views has a small round **"+"** in its corner (when hovering with the mouse; always visible on the central person, on the chosen card and on a touch screen). It opens a menu: **Father** and **Mother** (only if missing), **Spouse**, **Child**, **Brother or sister**. The form opens over the tree: new person or person already in the tree.

### The tree's views

The view bar, at the top of the tree, changes the way you see the central person's family (the choice is remembered):

- **Ancestors**: the cards described above.
- **Hourglass**: ancestors above and all the descendants below; two lists set the number of generations on each side.
- **Descendants**: children, grandchildren… over 1 to 10 generations, each with their spouses (all their unions) and the children of each union under the line leading to them. Each branch takes the width of its own descendants, so that nothing overlaps.
- **Fan**: see below.
- **Relationship**: the link between the central person and another, at first the main person ("change" to choose another). The sentence gives the relationship ("DUPONT Antoine is the grandfather of DUPONT Jean Pierre") and the **civil degree**, that is the number of generations from each to the common ancestor, added together. The diagram shows the common ancestor (or couple) at the top and each line coming down. Without a known common ancestor, the view shows the path through unions (relationship by marriage). **See in the whole tree** shows the same path in the whole tree view.
- **Timeline**: the person's life in order, with their age at each event; added to it, during their lifetime, are the births of their brothers, sisters and children, the deaths of their parents, spouse and children, and the events of their unions. One colour per relative; a name opens the record next to it. The **historical context** of their life is slipped in at its date, and can be hidden (see below).
- **Compact** and **Whole tree**: see below.

### Historical context

At the bottom of the timeline, the main events of French history set the family in its time: political regimes, wars, epidemics and famines, laws that changed family life or its records, and great inventions (train, photography, telephone, electricity, motor car, cinema, radio, television…). An invention is dated by its patent or first public showing: it often reached homes much later.
- **Historical context** sets what is shown: **Main events**, **Everything** or **Hidden**. The choice also applies to the tree's **Timeline** view, and this device remembers it.
- **Click an event** to light it up over the full height and open its details, with its **reference** (law, treaty or book). When room is short, a message says how many more will appear as you zoom in.
- A **regional** event (plague of Provence, Alsace-Moselle under Germany, winegrowers' revolt…) only shows if an event of the tree, or of the chosen person, took place in one of those départements.
- This is **context**: Stemma84 never says that the person took part.
- **Add a local event**: a flood, a mine opening, a fire. With a town, it shows for those who have an event there; with a département only, for those of the département; without a place, for the whole tree. A **private** event stays hidden from shares and from the family story. Click the event to edit or delete it (can be undone in the change history).

Local events are not written to the GEDCOM export (the format has no place for them); an import that replaces the tree keeps them.

### The fan

The **Fan** view replaces the cards with a fan of ancestors: the central person in the middle, each generation on a ring, the father to the left of the mother. It is the way to see **10 generations and more** at a glance.

![Seven generations as a fan](../images/en/arbre-eventail.webp)

- The four lines (paternal grandfather and grandmother, maternal grandfather and grandmother) each have their colour.
- On the first four rings, the surname, given names and years follow the arc; beyond, the text starts from the centre and shrinks with the space available. Hovering over a box gives its **Sosa number**, the name and the years.
- The **spread** can be set: 180° (half circle), 240° or 360° (full circle). The choice is remembered.
- Same gestures as for the cards: click to see the record alongside, double-click to open it large, drag and zoom. In edit mode, dotted boxes are the unknown parents: a click to add them.

### Printing the tree

The **Print** button, at the top of the tree, starts from the person at the centre and prepares one or more sheets, from **A4 to A0**, to print or to save as a PDF for a print shop.

![The settings and the sheet preview](../images/en/arbre-imprimer.webp)

- **Three drawings**: the fan (the one on screen, at 180, 240 or 360°), the ancestors from left to right, the hourglass. Optional: years or full dates, places of birth and death, Sosa numbers, colours by line, legend, title. Photos are not printed.
- **Readable or not**: the screen gives the size of the smallest writing and warns below 5 points. Then use larger paper, fewer generations, or one sheet per branch.
- **One sheet per branch**: this goes back to the last known ancestors, with no limit on generations. The first sheet shows the closest ones; at its edge, “→3” points to sheet 3, and each branch says which sheet it continues. Branches that stop have no sheet; small ones share a sheet, 2, 4 or 6 at a time.
- **Living and private people**: hidden each time you open the screen, their box stays without a name or date. The ancestors of someone born more than 80 years ago (the period set in **Settings → Accounts and sharing**) are taken as deceased, even without a date. The title you write is printed as it is.
- **Cut into A4 sheets to glue**: a large format on an ordinary printer. Sheets overlap by 8 mm, up to the dashed line; at the bottom of each, its row and column. Keep the scale at 100%.

### The compact tree

![The compact tree](../images/en/arbre-compact.webp)

The **Compact** view shows **all the descendants of an ancestor at once** (inspired by MyFamilyTree): the central person's line and all the collateral branches, uncles, cousins and their children. Each person fits in a small box:

- a border and a dot coloured by sex (blue, pink; grey if unknown), and a star on the **reference person** (the one at the centre of the tree);
- the SURNAME and given names, the years of birth and death with the **age at death** (preceded by "~" when a date has no day) and the shortened town, "Villeneuve-Exemple (30)";
- in italics, the **relationship with the reference person**: "uncle", "first cousin", "mother"; a spouse from another family is named after the person they married.

Spouses are on the right, in a dotted box; the date and town of the marriage are below the line joining them, and the children of each union underneath. The **From** list chooses the starting ancestor: by default the most distant of the paternal line; it offers all the ancestors whose parents are unknown, with their generation (the reference person is the 1st, as with Sosa numbers). Same gestures as the other views. Beyond 4,000 people, the lowest branches are cut and a message says so: choose a closer ancestor.

### The whole tree

The **Whole tree** view shows **every person in the tree**, each only once: siblings, siblings' spouses, their parents, their children, in-laws… People in a union are side by side, their children below. Branches linked to nobody else are drawn apart, below the main branch, and people without any link in a grid at the very bottom.

![The whole tree](../images/en/arbre-complet.webp)

- From afar, each person is just a blue, pink or grey rectangle; when you zoom in, their name, years and place appear. Only what is on screen is drawn, so that thousands of people stay smooth.
- **The more you zoom, the more the box says**: full dates and places, then occupation, unions, children, parents and photo, as far as there is room. The same goes for every view made of boxes (not the fan).
- **Find someone in the tree**: type a surname, a given name or a year, choose, and the view goes to the person.
- A click opens the record next to the tree without moving the view (with **Auto-centre**, it also puts the person in the middle, at the same zoom); a double-click opens it large. **Centre on another person…** and **Main person**, at the top, move the view too.
- **Union lines**: each union has its colour (six colours, never the same for two neighbouring unions, unless there are too many). Lines inevitably cross in a large family, but do not overlap: they are shifted by a few points. A click on a person thickens the lines of their unions and parents, and fades the others.
- **Link two people**: click the button, then person 1 and person 2 (or choose them by name). The view frames the path that links them, in thick lines and outlines, and the rest fades; the banner names the relationship, by blood or by marriage. You can change either person, swap them, or leave with the cross or the **Esc** key. While choosing, a click does not open the record. On a record open beside the tree, **Link to…** takes that person as person 1. Only the closest link is shown.

### Marks in the tree

- The **legend**, in the top left corner of the drawing, explains the colours, lines and marks of the view on screen. A click on **Legend** folds or reopens it; the device remembers this choice. On a small screen or a tablet, it is folded at first.
- **A double line** between two related spouses, **dashes** for a crossing: both spouses are relatives of the main person, but not of each other.
- **×2, ×3** on a person present several times in the view; when hovering, all their places light up. In the whole tree, where everyone is drawn only once, the figure counts their places among the main person's ancestors.
- The children of a **multiple birth** start from a single line and carry the matching badge.

**Settings → Display → Kinship marks** hides the badges and these lines on the device; the dashboard and the filters stay.

### The main person

This is the person whose ancestors are counted (Sosa 1), usually yourself. The owner chooses them either in the tree, with the **Set as main person** button when the person is at the centre, or in the **Ancestors** tile of the dashboard. Their name then carries the "main person" label at the top of the tree.

## The dashboard

![The dashboard](../images/en/tableau-de-bord.webp)

The **Home** screen, opened when you sign in, sums up the tree:

- **tiles**: people (including those added in the last 30 days, and split by sex), ancestors of the main person (today and a month ago), events (including unions, see below), sources (including those without image, transcription or note), places (share placed on the map), media used or not, censuses (households, people recorded, households to enter), open research and corrections, state of the last backup (owner only). The **Details** link opens the matching screen;
- **births and deaths by quarter-century**, as bars, with the figures on hover and a table that unfolds;
- **ancestors by generation**: possible places, places found and distinct people; the gap between found and distinct is the **pedigree collapse**, given by generation and in total (1 − distinct ÷ found);
- **related couples**: the relationship, degrees, common ancestors and consanguinity, sorted by degree, period or place; **crossings between branches**: each one's relationship with the main person;
- **multiple births**: number and share of deliveries, sexes, paternal or maternal branch, survival at 1 year when the death is known, families with several, and distribution by half-century;
- **sourced records by generation** of direct ancestors;
- **censuses by year**: households and people recorded (those with a record in the tree), ancestors of the main person found, and those **to find**. An ancestor is to be found in a French census if already born and not yet dead; without a known death, up to 90 years old, and without a known birth, not at all. The number of households opens the **Censuses** screen on that year, the others the list of people. Not every list was kept, and an ancestor may have lived outside France: 100% is not always possible;
- **average age at first union**, men and women, by half-century;
- **age gap between spouses**, by half-century of the union (the couple's earliest): by how many years the man is older on average (negative: the woman), and the share of couples where one or the other is the elder. **Unions**: each couple counts once. A marriage, a civil partnership (PACS) or an unmarried couple counts even without a source; any other couple event counts if it is **dated and sourced**, whatever its type or label, except a divorce, a separation or an annulment. **PACS** and **Free union** are chosen in the list of types of a couple's event; they are saved as Heredis exports them (`EVEN`, `TYPE PACS`);
- **large families**: the ten couples with the most known children, from five up, with the years of the first and last births (failing that, baptisms). The number of children opens their list, from first-born to last. Foster children do not count, and half-siblings count with their own couple. Within a chosen period, a family counts by its first birth;
- **ancestors' origins by region**: the current region of the place of birth (or baptism) of each ancestor of the main person; a place outside France counts for its country;
- **research to do by department**, and the most frequent **surnames**, **given names**, **occupations** and **towns**;
- **most original first names**: the ten given names in the tree least given in France since 1900, according to the Insee file supplied with Stemma84, with the people who bear them. All of a person's given names count, and a compound name is read piece by piece. Above 5,000 births, a name is no longer listed. "Not in the Insee file": a name never or almost never given since 1900; if it differs by only one letter from a common name, it is set aside as a likely typing error. The period chosen does not apply to it. **See all given names** opens the **Tools → Given names** page: the full list, rarest first or most given first, for everyone, men or women, with the number of births in France since 1900, the number of people in the tree, their years of birth and the **feast day** (usual French calendar; empty when unknown). Likely typing errors are included, and marked;
- the **birthdays** of the next 30 days (people deemed living; shown to the owner, the editors, and readers allowed to see living people) and **on this day**: what happened in the tree on a day like today.

**Everything underlined with dots leads to what it counts**, as do the lines of the rankings and the bars of the chart:

- a given name, a surname, an occupation, a generation, a region of origin, a number of births, unions or twins opens the **People** screen reduced to the people concerned. Below each name, the reason: Sosa number, event with its year and place, age at the union, age gap, spouse or twin. A couple counts as one on the dashboard and gives two people;
- **Without source**, by generation: the ancestors with a record lacking a source, and the records in question;
- a **town** opens its record in Places; the share placed on the map opens the places to be placed;
- recent or empty sources, unused media and a department's research open their screen already filtered;
- in **Related couples**, a click on the relationship unfolds the two lines on the spot.

The cross next to the list's title returns to everyone; the **Back** button returns to the dashboard.

**Period**: the two years at the top right limit what is dated to that period: number of events, births and deaths, age at first union, age gap between spouses (year of the union), censuses, ancestors' origins (year of birth) and most frequent towns. What is not dated is then not counted; the People, Sources, Places and Media tiles stay on the whole tree. The cross clears the period.

**Customise**: each tile and table gets arrows to move it and a cross to remove it; the **Add a block…** list puts back a removed block, **Default layout** returns to the original order. The layout and the period are kept in the browser (each person their own, on each device).

## Research and corrections

Two screens are used for follow-up, like a spreadsheet but linked to the tree; they are in the **Follow-up** menu. Each has a **How does it work?** box recalling what it is for.

- **Research** is a record to find in the archives (where to look, and how far you have got).
- A **correction** is an error or a doubt already in the tree, to check then correct.

Neither is deleted by itself: when it is done, its status becomes "Found" or "Fixed".

The two screens can be shown as a **list** (the table, sortable) or as a **board by status**, one column per status, where you drag a card to change its status. By default, the order follows the work: status, finished ones last, then priority. These choices are remembered by the browser.

### Research to do

The **Research** screen lists what remains to be found: priority (1 urgent to 5 "one day"), Sosa number, person, record, expected date, town, department, register and estimated view, status. The form adds the archive repository (with no choice, the departmental archives of the department), the reliability of the register, a landmark, a link to the online archives, what to compare on the record, the call number found and notes. **Private research task, hidden from readers** removes it from what the family sees.

![Research to do](../images/en/recherches.webp)

- The **Record or subject** column says what you are looking for: the record, followed by the beginning of the note. Research without a record shows the beginning of its note, and the whole note on hover.
- **Clicking a column title** sorts the table; a second click reverses the order.
- The **status badges** (To do, In progress, Found, Not found) filter the rows and give the number of each; by default, only research to do and in progress is shown. **Finished** adds or removes those found and not found with one click. Two lists filter by record and by department, and the search box looks in names, towns, registers and notes.
- The **status is changed directly in the table**; the pencil opens the row to edit it, the bin deletes it. The person's name opens their record.
- **Several rows at once**: tick the rows you want (the box in the title ticks all the rows shown, for example after filtering by department). A bar appears below the table to give them the same **status** or **priority**, or to **delete** them. Only rows ticked *and shown* are changed: a row hidden by a filter is not touched.
- **Delete the research found** (owner and editors) deletes all the "Found" research at once, after confirmation with their number. The "Not found" ones are kept: their notes say where you have already looked. To delete some, tick them.
- **What deleting research does not touch**: the event, the source and the citations stay. **Refresh** does not create again the research for a record that has a source. **Undo the deletion** appears at once; later, it is undone from the **Change history**.
- **Refresh** reads the list again and prepares in one go a "to do" research item for each record (birth, baptism, marriage, death, burial, census, military register, will…) that has **no source** and **no research** for the same record and the same person or couple, and whose research is not marked **finished**. The event's date, town and department are taken over. The number is announced before creating; running it again later creates only what is missing.

#### When the record is found

Research **closes by itself** when its record receives a cited source: by hand, through an accepted AI proposal, or by attaching a record's image.

- It becomes "Found"; the source is noted as the result, and the call number found is filled in from the source: "cote 5 E 12, vue 71, acte n° 34". The event moves to "research finished", and the badge on the person's record goes down accordingly.
- **Which record?** The research targets the record of the same type, for the same person or couple. Marriage research noted on a person targets the marriages of their unions. Research created by **Refresh** knows its event from the start.
- **Several possible records** (two marriages, two baptisms): the expected date decides, to the year, or to the day if both dates are complete. Without a date, or if two records fit, nothing is closed. An expected date that contradicts the record (1840 for a birth in 1825) also prevents closing.
- Two **namesakes** are never confused: the rule compares people, not names.
- If the citation is **removed** and the record has no source left, the research closed by that source returns to "To do", and so does the event. Research marked "Found" by hand does not change.
- **Catch up** applies the rule, once, to older open research whose record is already sourced. The list is shown first (person, record, date, source, call number) without changing anything; untick the research to keep open, for instance when the cited source is not the record you are looking for. The number of items left open because of a doubt is given separately. After your agreement, a backup is made, then the ticked ones are closed. Nothing is deleted; the change history keeps the trace of each change.

#### Where to look

The **Where to look** list sorts the work:

- **To look for online**: research that has a date or a place, and whose record is not too recent.
- **Without date or place**: no expected date, town or department. These do not count in the header's total; their number is given separately.
- **Too recent to be online**: births less than 100 years ago, marriages less than 75, deaths less than 25, according to the expected date (or that of the record targeted). Archives have generally not published more recent registers yet. The three thresholds are changed next to the list and remembered by the browser.

Research noted in Heredis **stays as notes**: on import, it becomes research notes of the person or couple (titled with the record's name when they were attached to a record), never rows of this screen. Only the research exported by Stemma84 itself comes back here when its file is imported again. New research comes from the **Refresh** button and from the AI's proposals (see [ai-mcp.md](ai-mcp.md)).

### Corrections

The **Corrections** screen notes the errors and anomalies to check: person, what is concerned, problem, proposed correction, reference that supports it, how it was checked, note, status (To fix, In progress, Fixed, Dropped). Sorting, filters, editing and tick boxes (status or deletion of several corrections at once) work as for research. The **Data check** button opens the automatic search for inconsistencies (see below); from there, each problem found is noted here with a click.

The problem and the proposed correction are edited in place, with a click. Finished corrections are hidden 14 days after their last change; the **Done** list changes this delay (always hidden, 7, 14, 30 or 90 days, always shown), and **Show the N older ones** brings them back.

![Corrections](../images/en/corrections.webp)

When Claude closes a correction, the status is followed by **Fixed by Claude on …** or **Dropped by Claude on …**, with its note; if it reopened the correction, by **Reopened by Claude on …**. **Undo** puts the correction back as it was; a whole batch is undone from the history. Changing the status by hand removes this mention. See [the AI](ai-mcp.md#research-and-corrections-proposed-by-claude).

At the top of the screen, Stemma84 suggests the events that must be missing:

- **Deaths to add**: the person has no death, burial or cremation, although a date more than 100 years old concerns them. It is one of their events, or that of a union, a child or a descendant; the reason is shown on the row. "After 1900" is not enough, since the real date may be more recent.
- **Births to add**: the record has neither a birth nor a baptism (records imported, or created before version 0.30.1).

**Add** creates the event without a date, to be completed; **Add all** does it for the whole list, and can be undone at once in the **Change history**. **Dismiss** stops the suggestion for this person; a link shows the dismissed suggestions again.

**Purging old corrections**: the **Purge…** button, at the top of the table (owner and editors of the whole tree), deletes the "Fixed" and "Dropped" rows at once.

- You choose the statuses, then the age: all, or only those unchanged for more than 30, 90, 180 or 365 days.
- The number of rows concerned is shown before you confirm. A row to do or in progress is never deleted.
- **To delete only some**, **Choose in the table** shows the finished rows and ticks them: untick those to keep, then **Delete** in the bar below the table.

Open research and corrections count in the **badge** of the person's record. A reader sees both tables without being able to change them.

### Recurring associates

**Follow-up → Associates** (and a folded box on the person's record) points out leads, with the records concerned. No kinship is deduced.

![Associates](../images/en/entourage.webp)

- **Witnesses, godparents, informants** present in at least two records of the same household (a couple and their children) without belonging to it. A single record is enough for a person with the same surname as one of the spouses (or a [variant](catalogues.md#the-trees-dictionaries)), with no known link. The officiant is left out. Only people linked to the records count, not names in a transcription.
- **Neighbours**: different households at the same town and place detail, in births, deaths, censuses and residences. Marriages, baptisms and public places are left out.

### The visit plan

**Follow-up → Visit plan** sorts the research **to do** and **in progress** for a visit to the archives: by **repository**, then by **town** and by **register** (failing that, by record type). Read it on a tablet or print it (**Print**), with a box to tick in pencil before each line. The list at the top keeps a single repository.

![The visit plan](../images/en/feuille-de-route.webp)

The repository is chosen in the research entry. With no choice, it is the **departmental archives** of its department, under the name they have in the repository dictionary if there is one.

Each search is compared with the archive log (same town, same record type, expected year): **Already searched**, **to be resumed**, **ten-year indexes already seen** or **register already seen** for other years. **Hide what has already been searched** removes the registers read in full. Readers and accounts limited to a branch see the plan without these notes.

### The archive log

**Follow-up → Archive log** keeps track of what has been gone through, with or without a result: town, department, record types, years, result (**Found**, **Nothing found**, **To be resumed**), what was sought, call number and images, link, date, remarks. The filters answer "have I looked already?": town or name, record type, year covered, result.

**By me** shows your own entries, **By the AI** the searches your assistant noted by itself: for whom, where, with which words, and the result. It reads them so as not to search for the same thing twice. **New since then** says what the tree has learned since about the person. The bin deletes an entry: the AI may then do that search again.

![The archive log](../images/en/journal.webp)

The log is not tied to any person: it is left out of the GEDCOM export, an import replacing the tree keeps it, and only the owner and whole-tree editors see it.

### AI proposals

When an assistant such as Claude is connected to Stemma84 (see [ai-mcp.md](ai-mcp.md)), the changes it proposes arrive in **Follow-up → AI proposals**, with the number waiting next to the menu. Each says what it does and why (the record, call number, view): **Accept** applies it like an entry by hand, **Reject** sets it aside. Nothing changes in the tree before you agree.

Buttons filter by kind (censuses, people and links, events, images…). When a proposal depends on another, it says which one to decide first. **Purge…** removes those already accepted or rejected from the history; the tree does not change.

## Menus and navigation

In the left menu, the everyday screens stay visible: Home, People, Tree, Timeline, Sources, Censuses, Media and Places. A click on **Follow-up** or **Tools** unfolds or folds the others:

- **Follow-up**: Research, Associates, Visit plan, Archive log, Corrections, AI proposals, Family messages (owner only), Change history;
- **Tools**: Data check, Clean-up, GEDCOM import / export, Family story, Given names, Republican calendar.

Some names are shortened there, the full name appears on hover. A reader does not see the screens reserved for data entry. When folded, **Follow-up** keeps the number of pending proposals and of messages to read.

**Reduce**, at the very bottom, leaves only the icons, to give the tree more room; the double arrow reopens it. The device remembers these choices. On a phone, the menu is a single scrolling line. The **Back** and **Forward** arrows, to the left of the application's name, return to the previous screen or record, as in a browser; Alt+← and Alt+→, as well as the mouse's side buttons, do the same.

## The media library

The **Media** screen shows all the tree's images as thumbnails: record images, stored in their source, portraits and [images of places](#images-of-a-place). The **All**, **Records**, **Portraits**, **Places** and **Unused** buttons filter, with their number (the last two appear only if there are any); the search covers people's names, the source's title, the place and the file name. Below each thumbnail, the title opens the source and the names open the records. Clicking the image enlarges it: the arrows (buttons or keyboard) go from one image to the next, Esc closes; PDFs open in a new tab.

![The media library](../images/en/medias.webp)

An image is normally added where it makes sense: in the record (**Record images** field), in the source's record, through a person's photo, or on a place's record.

**Sorting and filtering.** **Record type** keeps only births, baptisms, marriages, deaths, burials… according to the linked record; a page carrying several records appears under each, the kinds of place images (land registry map, postcard…) follow in the same list, and **Without a record** shows the rest (portraits, sources without a recognised event). **Sort by** date added, record type or name.

**Light thumbnails.** The list shows small JPEG copies (400 pixels at most), made by the server and kept in `<data>/cache/vignettes`; the original image is never modified and opens in full quality. Those of images already present are prepared little by little in the background. This folder can be erased: it is rebuilt. The list shows four rows of images; the next four are requested only when you scroll down.

**Filing of the images.** If some images remain in the old folders (`naissances/AD30`, `naissances/AD`), the owner sees at the top of the screen what will move, and nothing moves before they agree. See [media-naming.md](media-naming.md).

### Attaching an existing folder

For those who already have a folder of well-named record images, **Attach a folder** (owner and editors) files them in one go:

1. **Choose the folder…**: the browser lets you choose a whole folder, subfolders included; only JPEG, PNG, WebP, TIFF, BMP and PDF files of 30 MB at most are kept. **Nothing is sent at this stage**: only names and sizes are read.
2. In each file (and folder) name, Stemma84 reads the **department** (`AD30`, `FRAD030`), the **call number**, the **view**, the **record type**, the **SURNAME** in capitals and the **given names** that follow; see [media-naming.md](media-naming.md).
3. For each file, it proposes: the **source** with that call number, or the one cited on that person's record; or a **source to create** when the record exists without a source; or a list **to choose from** when several fit. A file without a proposal or already in the tree (same original name and same size) is unticked.
4. Check the table, untick or choose, then **Attach the … ticked files**: they are sent one by one, copied, renamed and filed like an image added by hand; a source to create is first created and cited on the record.
5. **The order is checked during the import.** Files go in the order of their names (view 9 before view 10), and each takes its place among the record's images. The images of one record without a source (front and back, two views) all go to the source created for the first file. At the end, Stemma84 checks the order of the images of each record received. It says that everything is in order, or how many records need checking (see [The order of images and their place](#the-order-of-images-and-their-place)).
6. **No duplicate records.** Before creating a source, Stemma84 looks for the record in the tree, not yet cited on the event: same call number and view, or a title that names the person, for a record of the same type. The row is then marked **already in the tree?** and is not ticked. You choose: use that record (it receives the image and is cited on the event), or create a new record. The choice applies to all the images of the same record. Nothing is attached without it. Another person's record on the same page is not taken for a duplicate.

Files named "mariage SURNAME1 SURNAME2" without given names are looked for among the marriages whose spouses bear these two surnames.

## Data check

**Tools → Data check** reads the whole tree again each time it opens (and with the **Refresh** button) and lists what looks wrong, each point with **why it is a problem**, figures included ("born 10 years after the death of their mother"). The owner and the editors have access to it.

![Data check](../images/en/controle.webp)

Problems are sorted into tabs (**All** brings them together):

- **Duplicates**: two records with the same surname and given names (accents and capitals ignored) and either the same year of birth (within a year), the same year of death, or the same parents; two couples formed of the same people (**Join** makes them one, with the children, events, notes and sources of both); the same event entered twice; the same **record** possibly entered twice (same repository, call number and view), when one is cited nowhere or both prove the same event. A page often holds several records: open them to check.
- **Family links**: an **isolated** person or branch (no link with the main person); same-sex parents with children (often a father and a mother swapped, or a wrongly entered sex); a couple without any partner; a child registered twice in the same family; a person declared as their own parent; a child attached to two biological families.
- **Inconsistent dates**: death before birth, child born after the death of the mother or more than 300 days after that of the father, parent too young or too old at the birth, births too close together for one mother, marriage too young, too late, before birth or after death, large age gap between spouses, unlikely age at death, event after death (except burial, will, probate…), according to the thresholds of the tree's preferences (see [preferences.md](preferences.md#consistency)).
- **Fields**: record without a name, unknown sex, several births, deaths or burials for one person, several marriages for one couple, unreadable date (badly imported), empty event (no date, place, note or source).

Points are marked **Certain error** (impossible), **To check** (unlikely) or **Remark** (worth knowing); remarks are hidden as long as "Also show simple remarks" is not ticked. For each point:

- the names open the records;
- **Note in corrections** creates a correction with the problem and its explanation, to deal with later;
- **It's normal, ignore** (after confirmation) removes it from the list (a real remarriage, a posthumous child…). Right afterwards, **Undo** puts it back if you made a mistake. Ignored points are in the **Ignored** tab: **Stop ignoring** puts a point back in the list, **Show everything again** puts them all back. An ignored point disappears from this tab once the problem is corrected in the tree.

Nothing is changed automatically: the check reports, you decide.

## Clean-up

**Tools → Clean-up** (owner and editors) lists what is duplicated or of no use: **duplicate births and deaths**, **sources cited nowhere**, **images linked to nothing** and, for the owner, **files unknown to the tree** in the media folder. Each list can be sorted by column, filtered with the search and ticked. Nothing is deleted without confirmation; for images, the question about the file is asked once for the whole selection. When deleting, the server checks again that each item is unused. A source found by research is not offered.

**Duplicate births and deaths.** A person sometimes has two births or two deaths, one with a source, the other without (after an import, for example). **Merge** keeps the one with the source; it receives from the other the date or place it lacks, its notes, images, witnesses and research tasks. When the date or place differs, the row says **Different, to check**: only those of the event with a source are kept. A backup is made first, and the [history](history.md) lets you undo. If neither has a source, or both do, the clean-up offers nothing; the data check reports it.

## Dates

Type the date as you write it. When you leave the field (or press Enter), Stemma84 shows below it what it understood, or "Date not understood"; nothing is checked while you type.

| You type | Stemma84 understands |
|---|---|
| `12 March 1825`, `March 12, 1825`, `12th March 1825`, `12/03/1825`, `1825-03-12` | 12 March 1825 |
| `March 1825`, `03/1825` | March 1825 |
| `1825` | 1825 |
| `about 1890`, `c. 1890`, `~1890` | about 1890 |
| `before 1802` / `after 1802` | before / after 1802 |
| `between 1790 and 1795` | between 1790 and 1795 |
| `from 1820 to 1830` | a period |
| `13 Frimaire Year II`, `13 frimaire an II`, `germinal an XI`, `an IV` | a republican date |
| `5e jour complémentaire an III` | a complementary day (sans-culottide) |

Dates can also be typed in French, whatever the language chosen: `12 mars 1825`, `1er mars 1825`, `vers 1890`, `avant 1802`, `après 1802`, `estimé 1790`, `calculé 1790`, `entre 1790 et 1795`, `de 1820 à 1830`.

With figures only, the day comes first by default (`12/03/1825` is 12 March), in English too. Separators are optional: `14051989` is converted to 14 May 1989. The year needs its four figures (`140589` is refused).

A republican date is saved as it is, in its calendar, and shown with its Gregorian equivalent; a Gregorian date of the period (22 September 1792 to 31 December 1805) is shown with its republican equivalent. The **converter** is in **Tools**.

Dates are saved in GEDCOM format (`ABT 1890`, `@#DFRENCH R@ 13 FRIM 2`): you can also type them directly in that form.

## The interface language

Stemma84 speaks French and English. The language is chosen in **Settings → Display**, or with the "Français · English" links below the sign-in screen; it is remembered on the device. Without a choice, Stemma84 takes the browser's language: an English-speaking cousin who opens a share link arrives directly in English.

Only the interface changes: names, places, source titles, notes and transcriptions stay as they were entered. Relationships are named the English way ("second cousin once removed").

## Places

The **Place** field suggests the places already in the tree. As long as the name typed is not one of them, the **possible places** of that name appear below the field:
- the tree's places with that name ("Vienne (38)", "Vienne (Autriche)");
- the towns of the catalogue (Vienne in Isère, Vienne-en-Val…), created with their department, region and coordinates;
- the towns and villages of the **downloaded countries** (Settings → Countries), with their region and coordinates;
- **Search OpenStreetMap or the IGN** (the French mapping agency): correct the text searched if needed, click **OpenStreetMap** (the whole world) or **IGN** (addresses and localities in France), then choose an answer; the place is created with its postcode, department, region, country and coordinates;
- the same name **in another country**: type the country, and the place is created outside France, without coordinates (to be placed on the map later, in the Places screen).

Without a choice in the list, a name that is not in the tree creates a new place in France. The same name typed twice gives the same place.

**The place subdivision** (under **More details**) is the precise address, hamlet or locality of the event, inside the town, as in Heredis. The field suggests the subdivisions already used for that place; choosing one takes over its GPS coordinates. A subdivision typed identically (case and spaces aside) that is already placed elsewhere in the tree receives its coordinates on saving.

### The places index

The **Places** screen has two tabs: **Map** (below) and **Places index**, the list of all the tree's places in the manner of Heredis, one line per place: town, postcode, department, region, country, latitude, longitude, number of uses (events and research) and the **S** column for subdivisions (black dot: none is placed; yellow dot: at least one is placed on the map).

![The places index](../images/en/lieux-index.webp)

- A click on a column title sorts the list (a second click reverses the order); the search filters by name, department, region or country.
- Choose a place with a click, several with Ctrl or Shift; a double-click opens its record.
- **Add**, **Edit**, **Delete** (only a place that is not used), **Show on the map**.
- **Replace with…**: the events, research and images of the places chosen move to another place, then they are deleted. This is how you merge duplicate places ("Vienne" and "Vienne (38)").
- **Delete unused places** removes at once the places used by no event or research and with no image.

**The place's record** (Add or Edit) has, besides the town, postcode, department, region, country and coordinates:
- the search on OpenStreetMap or the IGN: for each answer, **Fill in** completes only the empty fields and the coordinates, **Replace** takes everything the answer gives, name included;
- **Keep as typed**: the name is kept as typed (otherwise "saint-gilles" becomes "Saint-Gilles");
- a **note** about the place, with its **private** box (removed from shared views);
- **Variant of** and **Variants**: a former name or another spelling of the same place ("Saint-Gilles-du-Gard" for "Saint-Gilles"). The variant keeps its events, but they are shown on the map and in the record of the main place.

**Subdivisions**: when you choose a single place in the index, its subdivisions appear below, with the number of events and their coordinates. The pencil renames a subdivision or places it (coordinates typed, or found on OpenStreetMap or the IGN): the change applies to all its events. **Replace with** merges one subdivision into another.

**The online search** goes through the Stemma84 server: only the text searched is sent to OpenStreetMap or the IGN, never a person's name. It needs an Internet connection; one search at a time, when you click.

### Countries (Settings → Countries)

French towns come with Stemma84. For another country, the owner chooses it in **Settings → Countries** and clicks **Download**: its towns, villages and hamlets (source GeoNames, CC BY 4.0 licence) are then suggested when entering a place, with their region and coordinates, and **Place known towns** uses them too. Only the country's code is sent. The file is stored in the data folder (`catalogues-pays.db`): it is neither backed up nor synchronised, each device downloads its own countries. **Update** downloads it again, **Remove** takes it out of the suggestions (the tree's places stay).

### The Places screen and the map

The **Places** menu shows on the left the list of the tree's places (with the number of events of each) and on the right the map.

![The map of places](../images/en/lieux.webp)

- **Show**: the whole tree, a person's ancestors or descendants, or a person's **life path**: their places numbered and joined in date order, with the list of steps below the map.
- **Events**: births (green), unions (pink), deaths (grey), others (orange). **Years**: only the events of that period (undated events are then left out).
- **Points** or **Density**: points are grouped when you zoom out (the figure is the number of places); hovering over a point gives the place, the number of events and the people. Density colours the areas where most happened.
- **Base map**: OpenStreetMap, IGN map, État-major map (1820-1866) or Cassini map (18th century), useful for finding a vanished hamlet.
- A click on a point or on a place in the list opens its record: full address, coordinates, [images](#images-of-a-place), and everything that happened there, with a link to each person's record.
- A subdivision with its own GPS coordinates (locality, street) has its own point.

**Add a place**: searching for the town in the catalogue (current and vanished ones) fills in the name, department, region and coordinates. You can also enter everything by hand, then **Click on the map** where the place is. **Edit** corrects a place, for all its events at once; **Delete** appears only for a place used by no event and with no image.

**A foreign place filed in France** (Vienne in Austria taken for Vienne in Isère): **Edit**, then **This place is not in France** removes the postcode, department, region and coordinates; type the country, then **Click on the map** where the place is.

**Place known towns** gives coordinates to the places that have none, from the catalogue, when the name and department point to a single town, and from the downloaded countries for a place outside France (same name, same country, a single spot). Namesakes without a department and localities remain to be placed by hand (the box showing only the places without coordinates lists them).

The base maps come from the Internet (OpenStreetMap and the IGN's Géoplateforme): without a connection, the map stays grey, but the list and the records work. These services see the area shown and your Stemma84's address (without the page), not the names in the tree: OpenStreetMap refuses requests that do not say which site they come from. If it still refuses to send its map to a computer, the IGN map is shown instead and a message says so; the map you chose stays remembered.

### Images of a place

An old land registry map, a period map, a postcard, a photo of the church: a place's record (**Places** screen, click the place) keeps them under **Images of the place**, with one thumbnail per image. A click opens it full size, with zoom and moving from one image to the next; a PDF opens in a new tab.

- **Add images**: one or more files (JPEG, PNG, WebP, TIFF, BMP or PDF, 30 MB at most), chosen or dropped on the record. Nothing is sent before you save.
- **Choose from media**: an image already in the tree, for example the map attached to a notarial record. It stays in its record and is not copied.
- Everything is optional: the **kind**, the **title**, the **date** ("about 1908" is understood), the **hamlet**, district or street, and the **origin** (archive and call number, collection, website). For several files added together, the kind and origin are typed only once.
- **The kind is free text**: the list suggests land registry map, old map, plan, postcard, photo, engraving, aerial view, poster, press article, and those you have already used; you can type another. The kind and year are suggested when the file name gives them (`cadastre_1832_section_B.jpg`); the image itself is not analysed.
- The **pencil** edits; the **bin** removes the image from the place, and **Put the image back** undoes it. An image used for nothing else then leaves the tree, but its file stays.

**Who sees them.** A reader or a share link sees the images of the places they already see. A **private image** is hidden from them, unless you show them private records; the record of a hidden person stays hidden, even when chosen for a place. An editor limited to a branch can add images, but not edit or remove those already there.

**Merging or deleting a place.** **Replace with…** moves the images to the other place, without duplicates. A place with images is not counted as unused and cannot be deleted until they are removed.

## What is recorded at each change

Each change receives a date and a version number, and is written to the change log (`change_log` table). This is the log offline synchronisation reads (see [architecture.md](architecture.md)). Deletions are marks, so that they can be passed on to other devices.

## What comes from Heredis

The import also reads what Heredis adds to GEDCOM:

- the **GPS coordinates of the place subdivision** (hamlet, street, house): in the record, an unfolded event shows a **See the spot on the map** link (or **See the town on the map** when only the town is placed); in an event's form, the **GPS coordinates of the subdivision** field is typed "43.6754, 4.6222";
- the **no descendants** and **no union** boxes, which turn on the labels of the same name;
- the **free tags** of a person or an event: they appear as badges and are edited in the **Tags** field (words separated by commas), below the labels to tick on the record or in the event's form;
- the **archives' email address**, stored by Heredis in the source: it goes to the archive repository (shown in the source's record), or to the source's notes if it has no repository.

All of this is written back on export, under Heredis's tags.

## Importing a GEDCOM file

**Tools → GEDCOM import / export**: drop a `.ged` file (version 5.5.1 or 7.0), or a `.gdz` or `.zip` archive containing the GEDCOM and the images. Nothing changes before you agree: a report shows what the file contains, and a backup is made just before the import.

![The import and export screen](../images/en/gedcom.webp)

With an archive, the images are filed after the tree, with their progress on screen: a record's image in its source, the portrait on the person's record. Keep the page open to follow the progress; if it closes, the server carries on by itself, as long as it is not restarted. A file already present in the media folder is reused, not copied.

Witnesses and godparents who have a record in the tree appear in the unfolded event and on the page of the record; a click opens their page. Others can be linked: see [Linking the people named in a record](#linking-the-people-named-in-a-record).

## Exporting as GEDCOM

**Tools → GEDCOM import / export**, "Export the tree" box: the **Download the GEDCOM file** button gives a `stemma84-YYYY-MM-DD.ged` file (UTF-8) with the whole tree: people and their names, couples and children (with parentage), events with date, place, cause, age and notes, places with coordinates, sources, repositories and call numbers, citations with reliability and direct or indirect evidence, research still open, research notes (as `_RECH`, like Heredis) and the research state of events.

**GEDCOM version**: **5.5.1** is read by all programs; keep it for Heredis or an online site. **7.0** is the recent standard; with the images, it gives a single `.gdz` file. The differences are in [gedcom.md](gedcom.md).

**What the file contains** is chosen with boxes, all ticked at first: living people, private data, sources, notes, research, media. Without living people, their unions and the sources that speak only of them are left out too. For media: **the GEDCOM alone, with the names of the images**, or **an archive** (ZIP, or `.gdz` for version 7.0) with the GEDCOM and the images, those of places included, in a `media` folder; an image whose file is missing is named in `images-manquantes.txt`.

- **To share the file**, untick at least living people and private data (people, events, sources and notes marked private).
- **To keep everything**, use the backups (**Settings → Backups**).
- **What GEDCOM does not provide for** (tags of the record, record finished, Sosa number, record type and view of a source) is written in a tag specific to Stemma84: other programs ignore it, and Stemma84 reads it back if you import the file again.
- Only the owner can export; each export is noted in the log.

## Telling and printing the family's history

**Tools → Story.** The story tells part of the tree in sentences, as a genealogist would: birth, parents, occupations, marriage, children, death. It is made to be read and given to the family.

![The family story](../images/en/recit.webp)

### Writing a story

1. Choose the **starting person** (the main person is suggested).
2. Choose **what to tell**: their ancestors, one side only (father or mother), their descendants, **their parents, their siblings and the children of each**, or this person only. For ancestors or descendants, also choose the number of **generations**. Siblings are the children of the same two parents: half-brothers and half-sisters are only named with their parent.
3. Tick what you want in it: photos, record images, historical landmarks, notes, open questions, index.
4. Click **Write the story**.

### Reading the story

- **One chapter per generation**, with the usual numbers: Sosa (ahnentafel) for ancestors, d'Aboville for descendants (1.2 is the second known child of 1).
- **The small numbers** refer to the sources, gathered at the end. The **°** sign follows what has no source yet: to be checked.
- **Records are told too**: the household of each census (who lived there, with their age), detailed notarial deeds (role, share, property and values), press articles, the time of a birth or death, twins, witnesses without a record of their own. A household or deed shared by several people is detailed only once. The text of an article is only quoted if you tick the notes.
- **Nothing is made up**: every sentence comes from a record. A birth worked out from an age is written "would have been born about…". The fuller your records, the richer the story.
- **Historical landmarks**: for each person, at most five events of their time, with their age, the closest to them first (their town, their region), and two great inventions. Their references are gathered at the end. Untick the box for a story without them.
- **Open questions**: what is still missing, and planned research.

### Printing, touching up, copying

- **Print or save as PDF** opens the print window: choose your printer, or "Save as PDF" ("Microsoft Print to PDF" in the Windows app). On iPad, tap Share in the preview.
- **Touch up the text** lets you write in the story. The tree does not change.
- **Copy** puts the whole text on the clipboard, to paste into Word for example.

### Keeping a story and coming back to it

- **Save** keeps the story with your changes, under the name you choose. It appears at the top of the screen, in **Saved stories**: click its name to open it again. You can keep several, and use **Save a copy** for another version.
- **If the tree has changed since**, the screen names each person concerned and shows the new text. You choose: **use it**, or **keep yours**. A passage you have touched up is pointed out, and is never replaced without your agreement.
- **Sources**: numbers already given do not move; a new source takes the next number. The introduction, open questions, record images and indexes stay as they were on the first day: to redo them, write a new story.
- **Not saved yet** shows as long as there are changes to keep. You can go and look at a record and come back: the text is waiting for you, as long as Stemma84 stays open.
- **Who sees them**: the owner and the editors of the whole tree. Not readers, share links or the AI. A deleted story can be recovered from the change history.

### Privacy

Living people and what is marked private are **left out** at first. Tick the boxes to add them, with the consent of living people. The witnesses of a recent record, and people without a record of their own in a recent census, are left out in the same way. Notes and press articles may name someone: read the story again before giving it away.

The story is written by your server, without AI or the Internet. It stops at 400 people and 80 record images; records in PDF are cited, without their image.

## Sharing the tree with the family

**Settings → Accounts and sharing** (owner only).

![Accounts and sharing](../images/en/comptes.webp)

- **Add an account**: display name, username, and the role:
  - **editor**: enters and edits the tree, and sees everything;
  - **reader**: views the tree without changing anything; you choose what they see.

  Stemma84 shows a **temporary password**: pass it on to the person (it is shown only once). They change it at their first sign-in. If they forget it, the **New password** button gives another one.
- **Create a link**: say who it is for ("Cousins on the mother's side"), and for how long (7, 30 or 365 days, or until you remove it). Copy the address shown and send it: opening it, one views the tree as a reader, without an account or a password. Anyone who has the address can open it: **Suspend** or **Delete** the link when it is no longer needed.
- **Choosing what is shown**: at first, a reader or a link shows only deceased people, without what is marked private; so you do not appear yourself. Three boxes, when creating it or later with the **What is shown** button, add **living people**, **records marked private**, and **private events and notes** (events, sources, images and notes). To share everything except private events and notes, tick the first two. A link already sent follows the new choice as soon as the page is reloaded. Ask living people for their consent before showing them.
- **Limiting an access to one branch**: an account or a link can open only part of the tree: choose **One branch only** when creating it, or later with the **Branch** button. Give the starting person, then what is taken around them:
  - **their whole side**: their ancestors and all of those ancestors' descendants (uncles, cousins…), with spouses;
  - **their ancestors**: with the brothers and sisters of each;
  - **their descendants**: with spouses.

  Everything else is invisible and off limits. A limited editor changes the records, events, sources and images of their branch, and adds parents, spouses and children, who join the branch by themselves. They have no GEDCOM import, history, merging or shared settings (places, dictionaries). You find and undo their changes in **Follow-up → Change history**.

  Good to know: a record shared by two branches can be read in full (image and transcription), with the names it contains; its title and file names mention only the people shown. If the starting person is deleted from the tree, or if you replace the whole tree with a GEDCOM import, the access shows nothing any more: choose a person again. A limited editor works in the browser: the Windows application linked to the server copies the whole tree, so it is closed to them.
- **Letting an editor connect their AI**: the **May connect their own AI** box, unticked at first, opens the **AI access** tab in an editor's settings. Their assistant has the same limits as their account, and its proposals bear their name in your list. Untick the box and the access stops at once.
- **Receiving what the family knows**: tick **Can write to me what they know** (unticked at first) on a link or a reader account. An **I know something** button then appears on the home screen and on every record. The messages reach you in **Follow-up → Family messages**: **Keep as a note**, **To check: create a research task**, **Already dealt with** or **Refuse**. Nothing enters the tree without you.
- **Who is deemed living**: as long as they are hidden, living people appear nowhere (list, tree, dashboard, map, sources). A person without any sign of death is deemed living: no death or burial, no birth 100 or more years ago, no marriage or child born 80 or more years ago. An imprecise date counts by the latest it allows: "between 1920 and 1960" counts as 1960, and "after 1920" proves nothing. A source that nothing cites is hidden too. **To show an elderly person whose death is not noted** without showing living people, add a death, even undated.
- **Privacy rules** (third box): change the duration after the birth (100 years at first, from 75 to 130), the one after a marriage or a child (80 years at first, from 50 to 130), and the case of **people without any date** (deemed living at first). The number of people deemed living is shown once the rules are saved. You also choose there the boxes ticked in advance for a new access; accesses already created keep their choice. These rules also apply to the GEDCOM export without living people and to the dashboard's birthdays.
- To hide a deceased person, an event or a source, tick **Private**. The images of a private source are hidden with it.
- Disabling or deleting an account or a link signs out at once the devices that use it. Sign-ins are in the **Activity log**.
