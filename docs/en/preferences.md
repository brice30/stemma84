# Tree preferences

*[Version française](../preferences.md)*

Modelled on those of Heredis. They are saved **with the tree**, on the server: the PC, the laptop and the iPad behave the same way. Only the owner can change them. Code: [packages/core/src/preferences.ts](../../packages/core/src/preferences.ts), which also gives the default values.

The preferences are read and saved by the server (`GET` / `PUT /api/preferences`). There is no general screen to change them yet; the privacy rules are in **Settings → Accounts and sharing**.

Some preferences are saved but have **no effect yet**: they are marked with an asterisk (*) below.

## General

| Preference | Choices | Default |
|---|---|---|
| Search by name * | starts with / contains | starts with |
| Autocomplete (suggestions while typing) * | yes / no | yes |
| Person shown when opening * | root person / last person shown | last person |
| Main person (root person, Sosa 1) | a person of the tree, chosen from Home | none |

Stemma84 always opens on Home.

Heredis's **automatic saving** has no equivalent: each change is saved at once on the server, and backups are daily (see [backups-and-security.md](backups-and-security.md)).

## Countries

- Units *: metric or US.
- **Countries offered when entering places** *: by default France, Belgium, Spain, Italy, Monaco and Switzerland. French towns come from the Insee catalogue; those of other countries are downloaded in **Settings → Countries**.

## Data entry

| Preference | Choices | Default |
|---|---|---|
| Order of dates typed in figures | day month year / month day year | day month year |
| Default event created for a birth * | birth / baptism | birth |
| … for a death * | death / burial | death |
| … for a union * | marriage / banns / contract / other union | marriage |
| Font and size of notes * | | system font, 11 |
| Default evidence of a citation | direct / indirect / negative / unknown | direct |
| Default signature | yes / no / ? | ? |
| Default research state of an event (except occupations) | none / to do / in progress / finished | in progress |

**Negative evidence** records that a source was consulted without finding anything (no record in the register): valuable information, which avoids searching the same place twice.

## Display

![Settings → Display](../images/en/affichage.webp)

- Light or dark mode: automatic (like the device), always light or always dark. Remembered on the device, like the language, the tree symbols, the kinship marks and those of the list of sources.
- Name *: in capitals, with an initial capital or as typed; order "SURNAME Given names" or "Given names SURNAME".
- Places *: the case of each level (town, code, department, region, country).
- Numbering *: Sosa, d'Aboville, none.

### When is an event "complete"?

This is what fills the bar of the gauge entirely in the list of people. Each criterion can be kept or not:

| Criterion | Default |
|---|---|
| The date is neither missing, nor approximate ("about", "before"), nor incomplete (year only) | yes |
| The place is given | yes |
| A source is attached (negative evidence does not count) | yes |
| … and its evidence is direct | no |
| The research state is neither "to do" nor "in progress" | yes |

Bar almost empty: no event. Half height: event entered but not complete. Full: complete. The **Record finished** tick stays manual.

## Consistency

Thresholds of the consistency checks:

| Check | Men | Women |
|---|---|---|
| Minimum age at the birth of a child | 15 | 13 |
| Maximum age at the birth of a child | 70 | 50 |
| Maximum age at death | 100 | 100 |
| Minimum age at marriage | 15 | 12 |
| Maximum age at marriage | 70 | 60 |

And: at least 240 days between two births by the same mother (except twins, 1 day), and at most 30 years between spouses.

The checks also report a death before birth, a marriage before birth or after death, and a child born after the death of the mother or more than 300 days after that of the father.

**No false alarm on uncertain dates**: "about 1790" is understood as "between 1785 and 1795", and an alert is raised only if the problem exists whatever the exact date in that range. Births too close together are checked only on exact dates. Code: [packages/core/src/consistency.ts](../../packages/core/src/consistency.ts).

## Privacy

These rules decide who is deemed living, and therefore hidden from readers and share links. They are set in **Settings → Accounts and sharing**.

| Rule | Choices | Default |
|---|---|---|
| Deemed deceased if born at least this long ago | 75 to 130 years | 100 years |
| Or if married or had a child at least this long ago | 50 to 130 years | 80 years |
| People without any date deemed living | yes / no | yes |
| Boxes ticked in advance for a new reader or a new link (living people, private people, private records) | yes / no | no |

See [backups-and-security.md](backups-and-security.md#sharing-with-the-family).

## Capitalisation exceptions

Words written as they are by automatic formatting, one list per field, each of which can be turned on:

- **Given names**: 1er, au, aux, de, des, dit, dite, du, et, l, la, le, ou, and the numerals I to XVIII ("Louis XIV", "Jean dit Pierre");
- **Surnames**: d', de, of, van, von, y ("van DEN BERG", "d'EXEMPLE");
- **Places**: ordinals (1er, 2ème… "Paris 10ème") and small words (à, au, aux, d', de, du, des, en, et, l', la, le, les, lès, lez, sous, sur, and the foreign particles ab, am, an, del, der, di).

For a single place handled badly, tick **Keep as typed** on its record: its name keeps the capitals typed. There is no equivalent for surnames and given names.
