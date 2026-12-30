# Stemma84

> *stemma*: in Latin, the family tree.

*[Version française](README.md)*

Free, self-hosted genealogy software, designed for working on sources: every record is sourced, transcribed and attached to its images, and the research still to be done is tracked as in a spreadsheet.

> **Project status: usable, in active development (0.x versions).** Data entry, sources and images, tree, research, sharing, backups, AI and the Windows application are in place. Changes come with each version: keep automatic backups on. What changes: [docs/en/release-notes.md](docs/en/release-notes.md).

## What Stemma84 does

- **GEDCOM import and export**, 5.5.1 and 7.0 ([details](docs/en/gedcom.md)), keeping the tags specific to Heredis and other programs, with or without the images.
- **Person's record** showing at a glance whether birth or baptism, marriage and death are entered and sourced.
- **Merging duplicates**, detail by detail, with two confirmations; it can be undone from the history.
- **Browsable tree**: ancestors, descendants, hourglass, fan, compact tree, whole tree, named relationships; relatives can be added from the chart.
- **Related couples and twins**: common ancestors, civil and canonical degrees, consanguinity, pedigree collapse, crossings between branches, multiple births.
- **Timeline**, **change history** with undo, **dictionaries** of given names, occupations and archive repositories.
- **Sources of every kind** (civil registration, parish registers, military, notarial, censuses, press…) with call number, view, permalink, images and transcription. The call number and view are suggested from the permalink.
- **People named in a record** (witnesses, godparents, informants…) linked to their own page, with suggestions from the transcription.
- **Media renamed and filed automatically** after what they show ([details](docs/en/media-naming.md)).
- **Places and map**: places index, French towns catalogue and countries to download, OpenStreetMap and IGN, old maps.
- **French Republican calendar**, age written in the record, estimated birth, formatted notes.
- **Entry from the record**: a single page beside the image, duplicates avoided, a list to approve before saving, undone as a whole.
- **Censuses by household**: one line per person, arrivals and departures since the previous census, no family link without your agreement.
- **Conclusions on hard cases** (evidence for and against, degree of certainty, carried into the story) and **associates**: recurring witnesses and neighbours, as leads.
- **Archive log** and **visit plan**: what has already been read at the archives, and the research to do sorted by repository, town and register, to print or take along on a tablet.
- **Dashboard** and statistics, adjustable **consistency checks**, **research** and **corrections** as a table or a board.
- **MCP server** to work on the tree with an AI (Claude): it reads the tree and the record images, and proposes; you accept or reject each change after a before / after preview ([details](docs/en/ai-mcp.md)).
- **Getting the most from the AI**: “hello stemma84” gives a guide to find more while spending fewer tokens (conversations, models, requests to copy, where to start).
- **Family story**: part of the tree told in sentences, with its sources, photos and indexes, to print or save as a PDF.
- **Several trees** on the same server or PC, completely separate: people, images, accounts, shares and backups.
- **Access limited to one branch**: a relative completes or views their part of the tree, the rest is invisible to them and off limits.
- **Read-only sharing** with the family: living people and private data are hidden unless you decide otherwise.
- Automatic **backups**, accounts, two-factor authentication.
- **Windows application**, usable on a PC without the Internet, on its own or linked to your server, with a copy that takes over when there is no connection.
- **Interface in French and English**, with help on each screen.

## Installation

See [docs/en/installation.md](docs/en/installation.md) (Docker: Synology, Proxmox, rented server) and [docs/en/windows-app.md](docs/en/windows-app.md) (Windows PC).

## Documentation

For everyday use, the [**wiki**](https://github.com/brice30/stemma84/wiki/English): getting started, one page per screen, common questions. The documents below go into more detail.

| Document | Content |
|---|---|
| [installation.md](docs/en/installation.md) | Installing and configuring the server |
| [windows-app.md](docs/en/windows-app.md) | Installing and using the Windows application |
| [data-entry.md](docs/en/data-entry.md) | The complete guide: people, events, sources and images, research, places |
| [ai-mcp.md](docs/en/ai-mcp.md) | Working with Claude: connecting it, what it reads, its proposals |
| [backups-and-security.md](docs/en/backups-and-security.md) | Backups, accounts, sharing, protecting the server |
| [synchronisation.md](docs/en/synchronisation.md) | Linking a laptop, exchanging changes, conflicts |
| [gedcom.md](docs/en/gedcom.md) | What Stemma84 reads and writes |
| [media-naming.md](docs/en/media-naming.md) | How files are renamed and filed |
| [preferences.md](docs/en/preferences.md) | Tree preferences, consistency checks |
| [catalogues.md](docs/en/catalogues.md) | Entry rules, dictionaries, catalogues supplied |
| [history.md](docs/en/history.md) | Change history: who changed what, undoing |
| [architecture.md](docs/en/architecture.md) | Components and how they communicate |
| [data-model.md](docs/en/data-model.md) | The data and why it is organised this way |
| [release-notes.md](docs/en/release-notes.md) | What changes in each version |

The project's working notes (interface design, roadmap, technical decisions, contribution rules) are in French only. Identifiers in the code are in English, comments in French.

## An enthusiast's project

Stemma84 is developed by an amateur genealogist, in their spare time, with the help of **Claude**, Anthropic's AI assistant. The author is not a professional developer: they define the software and check each screen and rule, and Claude writes the code.

## Contribute and support the project

**Feedback is welcome**: bug reports, ideas, feature requests. Open an *issue*, in English or French, describing what you expected and what happened. Please attach **no real personal data** (names, records, a GEDCOM of your tree): a made-up example is enough.

**Supporting the project**: Stemma84 is free and will stay so. Donations are welcome: they pay for the Claude subscription that keeps the project moving: [donate on Ko-fi](https://ko-fi.com/brice_stemma84).

## Reference data

The catalogues of towns, countries and given names come from Insee and La Poste (Licence Ouverte 2.0): see [docs/en/catalogues.md](docs/en/catalogues.md).

## Licence

[GNU AGPL v3 or later](LICENSE). You may use, change and redistribute Stemma84; if you make a modified version available to others, including through a web server, you must publish your changes under the same licence.

Copyright (C) 2026 the Stemma84 contributors. SPDX-License-Identifier: `AGPL-3.0-or-later`.
