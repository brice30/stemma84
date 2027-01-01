<div align="center">

<img src="docs/images/logo.svg" width="88" alt="">

# Stemma84

**Genealogy that starts from the records.**

Free, open-source software that runs at home: every record is sourced, transcribed and linked to its image,<br>and what remains to be found is tracked. *Stemma*, in Latin: the family tree.

[![Latest version](https://img.shields.io/github/v/release/brice30/stemma84?label=version&color=0f766e)](https://github.com/brice30/stemma84/releases/latest)
[![Checks](https://github.com/brice30/stemma84/actions/workflows/verification.yml/badge.svg)](https://github.com/brice30/stemma84/actions/workflows/verification.yml)
[![Licence AGPL v3](https://img.shields.io/badge/licence-AGPL%20v3-0f766e)](LICENSE)

[**Website**](https://brice30.github.io/stemma84/en/) · [**Try it on Windows**](https://github.com/brice30/stemma84/releases/latest) · [**Install on a server**](docs/en/installation.md) · [**Wiki**](https://github.com/brice30/stemma84/wiki/English) · [**Discussions**](https://github.com/brice30/stemma84/discussions) · [**Français**](README.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/en/sombre.webp">
  <img src="docs/images/en/arbre.webp" alt="The tree of a fictional family">
</picture>

</div>

*Every screenshot shows an invented family, whose data are in French. Click an image to enlarge it.*

> **Usable, in active development (0.x versions).** Changes come with each version: keep automatic backups on. What changes: [release notes](docs/en/release-notes.md).

## Why Stemma84

- **Your data stay with you**: on your PC, your NAS or your server. Take them back whenever you like, as GEDCOM, images included.
- **Sources first**: you see at a glance what is proven, and what is not yet.
- **Made for French archives**: Republican calendar, military registers, censuses, call numbers and views read from the links.
- **AI if you want it**: Claude reads the records and proposes; nothing enters the tree without your agreement.

## Start from the record

<table>
<tr>
<td width="50%" valign="top"><a href="docs/images/en/saisir-un-acte.webp"><img src="docs/images/en/saisir-un-acte.webp" alt="Entering a record"></a><br><strong>Entering a record</strong><br>A single page beside the image. Duplicates are avoided, everything is checked before saving.</td>
<td width="50%" valign="top"><a href="docs/images/en/recensement.webp"><img src="docs/images/en/recensement.webp" alt="A census household"></a><br><strong>A census household</strong><br>One line per person, compared with the previous census. No family link without your agreement.</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/images/en/source.webp"><img src="docs/images/en/source.webp" alt="Keeping the proof"></a><br><strong>Keeping the proof</strong><br>Call number, view, permalink, images and transcription, with witnesses linked to their record.</td>
<td width="50%" valign="top"><a href="docs/images/en/presse.webp"><img src="docs/images/en/presse.webp" alt="Reading the press"></a><br><strong>Reading the press</strong><br>Newspaper, date, page and column; the people named are linked to the article.</td>
</tr>
</table>

## See the family

<table>
<tr>
<td width="50%" valign="top"><a href="docs/images/en/fiche.webp"><img src="docs/images/en/fiche.webp" alt="The record"></a><br><strong>The record</strong><br>Close family, events and their sources, notes.</td>
<td width="50%" valign="top"><a href="docs/images/en/arbre-eventail.webp"><img src="docs/images/en/arbre-eventail.webp" alt="The fan"></a><br><strong>The fan</strong><br>Also: ancestors, descendants, hourglass, compact tree, whole tree.</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/images/en/lieux.webp"><img src="docs/images/en/lieux.webp" alt="The map"></a><br><strong>The map</strong><br>What happened in each town, on OpenStreetMap, IGN or old maps.</td>
<td width="50%" valign="top"><a href="docs/images/en/chronologie.webp"><img src="docs/images/en/chronologie.webp" alt="The timeline"></a><br><strong>The timeline</strong><br>Every dated event, for a person, their ancestors or a place.</td>
</tr>
</table>

## Lead the investigation

<table>
<tr>
<td width="50%" valign="top"><a href="docs/images/en/recherches.webp"><img src="docs/images/en/recherches.webp" alt="Research to do"></a><br><strong>Research to do</strong><br>As a list or a board, with priority, register and estimated view.</td>
<td width="50%" valign="top"><a href="docs/images/en/feuille-de-route.webp"><img src="docs/images/en/feuille-de-route.webp" alt="The visit plan"></a><br><strong>The visit plan</strong><br>The same, sorted by repository and register, to take to the archives.</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/images/en/conclusion.webp"><img src="docs/images/en/conclusion.webp" alt="Hard cases"></a><br><strong>Hard cases</strong><br>Evidence for, evidence against, degree of certainty.</td>
<td width="50%" valign="top"><a href="docs/images/en/propositions.webp"><img src="docs/images/en/propositions.webp" alt="AI proposals"></a><br><strong>AI proposals</strong><br>Each with the record it comes from. You accept or reject.</td>
</tr>
</table>

## Share

<table>
<tr>
<td width="50%" valign="top"><a href="docs/images/en/recit.webp"><img src="docs/images/en/recit.webp" alt="The family story"></a><br><strong>The family story</strong><br>The tree told in sentences, with its sources, to print or save as a PDF.</td>
<td width="50%" valign="top"><a href="docs/images/en/comptes.webp"><img src="docs/images/en/comptes.webp" alt="Chosen access"></a><br><strong>Chosen access</strong><br>Read-only, a single branch, or a simple link. Living people are hidden to begin with.</td>
</tr>
</table>

## Installation

Before you start: [the requirements](docs/en/requirements.md).

| On | How |
|---|---|
| **A Windows PC** | Download `Stemma84-Setup-….exe` from the [releases page](https://github.com/brice30/stemma84/releases/latest). Works without the Internet, on its own or linked to your server. [Step by step](docs/en/installation-windows.md) |
| **A Synology NAS** | All with the mouse, in Container Manager. [Step by step](docs/en/installation-synology.md) |
| **A Linux server, Proxmox, a rented server** | With Portainer, or the repository's [docker-compose.yml](docker-compose.yml). [Step by step](docs/en/installation-linux-portainer.md) |

Already have a tree in Heredis, Geneatique or Gramps? Export it as GEDCOM and follow [Getting started](https://github.com/brice30/stemma84/wiki/Getting-started).

## Everything Stemma84 does

<details>
<summary><strong>The full list of features</strong></summary>

- **GEDCOM import and export**, 5.5.1 and 7.0 ([details](docs/en/gedcom.md)), keeping the tags specific to Heredis and other programs, with or without the images.
- **Person's record** showing at a glance whether birth or baptism, marriage and death are entered and sourced; the **Documents** button opens all their records with an image, one after the other.
- **Merging duplicates**, detail by detail, with two confirmations; it can be undone from the history.
- **Browsable tree**: ancestors, descendants, hourglass, fan, compact tree, whole tree, named relationships, highlighted path between two people; relatives can be added from the chart. It can be **printed** from A4 to A0, on one sheet or by branch.
- **Related couples and twins**: common ancestors, civil and canonical degrees, consanguinity, pedigree collapse, crossings between branches, multiple births.
- **Timeline**, **change history** with undo, **dictionaries** of given names, occupations and archive repositories.
- **Historical context**: wars, epidemics, regimes, laws and great inventions beside each life, in the timeline and the family story; add your own local events; can be hidden.
- **Search in the text of records**: transcriptions and notes, with highlighted extracts and similar spellings; **surname variants** (DUPONT, DUPOND) recognised everywhere.
- **Sources of every kind** (civil registration, parish registers, military, notarial, censuses, press…) with call number, view, permalink, images and transcription. The call number and view are suggested from the permalink.
- **People named in a record** (witnesses, godparents, informants…) linked to their own page, with suggestions from the transcription.
- **Media renamed and filed automatically** after what they show ([details](docs/en/media-naming.md)).
- **Places and map**: places index, French towns catalogue and countries to download, OpenStreetMap and IGN, old maps; each place keeps its images (old land registry map, postcard, photo).
- **French Republican calendar**, age written in the record, estimated birth, formatted notes.
- **Entry from the record**: a single page beside the image, duplicates avoided, a list to approve before saving, undone as a whole.
- **Censuses by household**: one line per person, arrivals and departures since the previous census, no family link without your agreement; a menu gathers them and shows those still to be entered. Households read by the AI are checked one after the other, answering only the real questions.
- **Newspaper articles** and **military registers**: dedicated forms; people named in an article are linked to it, and Claude can read both and propose what they teach.
- **Notarial deeds and estates**: notary, heirs and their share, assets and their value in livres or francs, children the deed does not name.
- **Conclusions on hard cases** (evidence for and against, degree of certainty, carried into the story) and **associates**: recurring witnesses and neighbours, as leads.
- **Archive log** and **visit plan**: what has already been read at the archives, and the research to do sorted by repository, town and register, to print or take along on a tablet.
- **Dashboard** and statistics, adjustable **consistency checks**, **research** and **corrections** as a table or a board. Claude can check the corrections and close the settled ones; this can be undone.
- **MCP server** to work on the tree with an AI (Claude): it reads the tree and the record images, and proposes; you accept or reject each change to the tree after a before / after preview. By itself, Claude only writes its search log, closes corrections and drops images into the import folder ([details](docs/en/ai-mcp.md)).
- **Getting the most from the AI**: “hello stemma84” gives a guide to find more while spending fewer tokens (conversations, models, requests to copy, where to start).
- **Family story**: part of the tree told in sentences (censuses, notarial deeds and press included), with its sources, photos and indexes, to print or save as a PDF; your changes are kept, and you are told when the tree has changed since.
- **Several trees** on the same server or PC, completely separate: people, images, accounts, shares and backups.
- **Access limited to one branch**: a relative completes or views their part of the tree, the rest is invisible to them and off limits.
- **"I know something"**: relatives write to you from a share link; you keep or refuse.
- **Read-only sharing** with the family: living people and private data are hidden unless you decide otherwise.
- Automatic **backups**, full or light (images not copied), which can be locked, with a warning when the disk fills up; accounts, two-factor authentication.
- **Windows application**, usable on a PC without the Internet, on its own or linked to your server, with a copy that takes over when there is no connection.
- **Interface in French and English**, with help on each screen.

</details>

## Documentation

For everyday use, the [**wiki**](https://github.com/brice30/stemma84/wiki/English): getting started, one page per screen, common questions. The documents below go into more detail.

| Document | Content |
|---|---|
| [requirements.md](docs/en/requirements.md) | What you need before installing: machine, disk space, https certificate for the AI |
| [installation.md](docs/en/installation.md) | Choosing where to install, then what applies to every server: access from outside, settings, lost password. Step by step: [Windows](docs/en/installation-windows.md), [Synology](docs/en/installation-synology.md), [Linux with Portainer](docs/en/installation-linux-portainer.md) |
| [windows-app.md](docs/en/windows-app.md) | Using the Windows application, on its own or linked to a server |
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

**Feedback is welcome**, in English or French. A question, an idea, a way of working to share: join the [discussions](https://github.com/brice30/stemma84/discussions). A bug: open an [issue](https://github.com/brice30/stemma84/issues), describing what you expected and what happened. Please attach **no real personal data** (names, records, a GEDCOM of your tree): a made-up example is enough.

**Supporting the project**: Stemma84 is free and will stay so. Donations are welcome: they pay for the Claude subscription that keeps the project moving: [donate on Ko-fi](https://ko-fi.com/brice_stemma84).

## Reference data

The catalogues of towns, countries and given names come from Insee and La Poste (Licence Ouverte 2.0): see [docs/en/catalogues.md](docs/en/catalogues.md).

## Licence

[GNU AGPL v3 or later](LICENSE). You may use, change and redistribute Stemma84; if you make a modified version available to others, including through a web server, you must publish your changes under the same licence.

Copyright (C) 2026 the Stemma84 contributors. SPDX-License-Identifier: `AGPL-3.0-or-later`.
