# GEDCOM: what Stemma84 reads and writes

*[Version française](../gedcom.md)*

GEDCOM is the exchange format of genealogy programs. Stemma84 reads and writes two versions:

| Version | File | Choose it |
| --- | --- | --- |
| **5.5.1** (initial choice) | `.ged`, or `.zip` with the images | for Heredis, online sites, and when in doubt |
| **7.0** | `.ged`, or `.gdz` with the images | when the other program can read GEDCOM 7 |

For instructions: [data-entry.md](data-entry.md#exporting-as-gedcom).

## What GEDCOM 7 brings

![Import and export](../images/en/gedcom.webp)

- **A single file with the images.** A `.gdz` archive ("GEDZIP") contains `gedcom.ged` and the images cited. On import, each image is stored in its source or on the person's record (portrait). An image cited but missing is counted, and its name kept.
- **Witnesses, godparents, informant and officiant** attached to the event. When the person has a record in the tree, they appear in the unfolded event; otherwise their name is written in the event's notes. Stemma84's 5.5.1 files carry them too (`_ASSO` tag).
- **The date as written in the record**, next to the date understood by the program: a "Date dans l'acte : …" line in the event's details.
- **A stable identifier** for each record (`UID`), kept from one program to the next.
- **Stricter rules**: always UTF-8, fixed lists of values, program-specific tags declared in the header.

## What is simplified or only kept

- A note formatted in HTML becomes **plain text**.
- "This event did not happen" (`NO`), the **cropping** of a photo (`CROP`), translations (`TRAN`) and external identifiers (`EXID`) are not shown in Stemma84. They are kept and written back on export.
- Blocks of an unknown type, specific to another program, are reported and ignored.
- JPEG, PNG and WebP images can be portraits; records also accept PDF, TIFF and BMP. Sound and video are not taken over.
- On export, **conclusions**, the details of **notarial deeds** and **census households** where a person has no record become notes. When read back, they stay notes.
- Negative or unknown **evidence** of a citation is not written: it comes back as "unknown".
- **Not exported**: corrections, finished research, the archive log, local history events, surname variants, saved stories and the annotations drawn on images. To keep everything, make a backup.

## How it is done

A 7.0 file is first brought to the 5.5.1 form (`packages/core/src/gedcom/v7-read.ts`), then read by the same import. On export, the same text is converted to 7.0 (`v7-write.ts`) following the official tables of the standard (`v7-schema.ts`). The tests read FamilySearch's official examples (`tests/fixtures/gedcom7`) and check our export against these tables.

- A standard tag written somewhere the standard does not provide for takes an underscore (`_DATE` under a source) and is declared in the header with the address of the original term.
- A tag that no longer exists in 7.0 is kept as `_ORIG_…`.
- **Limits**: 50 MB for the GEDCOM, 30 MB per image. The archive itself has no limit; images are filed one by one.

## Own tags

Other programs ignore these tags; Stemma84 reads them back.

### _STEMMA

What GEDCOM does not provide for: labels of the record, record finished, Sosa number; type, view, record number, nature and classification of a source, page, column and kind of a newspaper article; mark of research to do (`TASK`), to tell it from a note; type of an event GEDCOM does not have (military service, written as a free event). In 7.0, the tags it contains also start with an underscore (`_KIND`).

### _LOC

Record of a place that has images (land registry map, postcard…): its name, its full address and its images. Other programs use this extension of the standard. The kind, date, origin, hamlet and "private" mark are under `_STEMMA`. On import, the images are taken over only if they come with the file (`.zip` or `.gdz` archive).

### _RECH

Research notes (as in Heredis), and research to do or in progress, marked `_STEMMA TASK`.

### _FNA

State of the research on an event: `YES` to do, `IN_PROGRESS` in progress, `NO` finished (as in Heredis).

### _UST

Status of the union: `MARRIED` or `COMMON_LAW` (as in Heredis).

### _FIL

Parentage GEDCOM does not provide for: unknown or legitimised (as in Heredis).

### _ETI

Free label of a person or an event (as in Heredis).

### _SUBMAP

GPS coordinates of a place's subdivision: hamlet, street, house (as in Heredis).

### _QUAL

Quality of a citation (as in Heredis); contains `_EVID`.

### _EVID

Type of evidence: `D` direct, `I` indirect.

### _CLS

Person without descendants (as in Heredis).

### _ULS

Person without a union (as in Heredis).

### _PRIM

Main image of the person: their portrait.
