# Tree preferences

*[Version française](../preferences.md)*

Modelled on those of Heredis. They are saved **with the tree**, on the server: the PC, the laptop and the iPad behave the same way. Only the owner can change them. Code: [packages/core/src/preferences.ts](../../packages/core/src/preferences.ts), which also gives the default values.

The preferences are read and saved by the server (`GET` / `PUT /api/preferences`). There is no general screen to change them yet; the privacy rules are in **Settings → Accounts and sharing**.

## General

| Preference | Choices | Default |
|---|---|---|
| Search by name | starts with / contains | starts with |
| Autocomplete (suggestions while typing) | yes / no | yes |
| Person shown when opening | root person / last person shown | last person |

Heredis's **automatic saving** has no equivalent: each change is saved at once on the server, and backups are daily (see [backups-and-security.md](backups-and-security.md)).

## Countries

- Units: metric or US.
- **Countries offered when entering places**: by default France, Belgium, Spain, Italy, Monaco and Switzerland. French towns come from the Insee catalogue; those of other countries are downloaded in **Settings → Countries**.

## Data entry

| Preference | Choices | Default |
|---|---|---|
| Order of dates typed in figures | day month year / month day year | day month year |
| Default event created for a birth | birth / baptism | birth |
| … for a death | death / burial | death |
| … for a union | civil marriage / religious marriage / contract / other union | civil marriage |
| Font and size of notes | | system font, 11 |
| Default evidence of a citation | direct / indirect / negative / unknown | direct |
| Default signature | yes / no / ? | ? |
| Default research state of an event | none / to do / in progress / finished | in progress |

**Negative evidence** records that a source was consulted without finding anything (no record in the register): valuable information, which avoids searching the same place twice.

## Display

![Settings → Display](../images/en/affichage.webp)

- Light or dark mode: automatic (like the device), always light or always dark. Remembered on the device.
- Name: in capitals, with an initial capital or as typed; order "SURNAME Given names" or "Given names SURNAME".
- Places: the case of each level (town, code, department, region, country).
- Numbering: Sosa, d'Aboville, none.

### When is an event "complete"?

This is what fills the bar of the gauge entirely in the list of people. Each criterion is turned on or off:

| Criterion | Default |
|---|---|
| The date is neither missing, nor approximate ("about", "before"), nor incomplete (year only) | yes |
| The place is given | yes |
| A source is attached (negative evidence does not count) | yes |
| … and its evidence is direct | no |
| The research state is neither "to do" nor "in progress" | yes |

Bar almost empty: no event. Half height: event entered but not complete. Full: complete. The "record finished" tick stays manual.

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

## Capitalisation exceptions

Words written as they are by automatic formatting, one list per field, each of which can be turned on:

- **Given names**: 1er, au, aux, de, des, dit, dite, du, et, l, la, le, ou, and the numerals I to XVIII ("Louis XIV", "Jean dit Pierre");
- **Surnames**: d', de, of, van, von, y ("van DEN BERG", "d'EXEMPLE");
- **Places**: ordinals (1er, 2ème… "Paris 10ème") and small words (à, de, du, des, en, la, le, les, lès, lez, sous, sur, and the foreign particles ab, am, an, del, der, di).

For a single name handled badly, you can also keep the spelling typed in its dictionary (see [catalogues.md](catalogues.md)).
