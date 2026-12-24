// Registres matricules : les deux notes « Service militaire » et « Description physique ».
import { describe, expect, it } from "vitest";
import { MILITARY_NOTE, PHYSICAL_FIELDS, SERVICE_FIELDS, formatRubricNote, isNoteTitle, parseRubricNote } from "../src/military.ts";

describe("notes du registre matricule", () => {
  it("écrit une rubrique par ligne, dans l'ordre, puis relit la même chose", () => {
    const note = {
      values: { matricule: "1234", classe: "1912", services: "Incorporé au 00e RI le 10 octobre 1913.\nPassé au 00e RI le 2 mars 1915." },
      other: "",
    };
    const text = formatRubricNote(note, SERVICE_FIELDS);
    expect(text).toBe(
      "**Classe** : 1912\n**Numéro matricule** : 1234\n**Détail des services** :\nIncorporé au 00e RI le 10 octobre 1913.\nPassé au 00e RI le 2 mars 1915.",
    );
    expect(parseRubricNote(text, SERVICE_FIELDS)).toEqual(note);
  });

  it("garde ce qu'il ne sait pas ranger, et lit les rubriques sans gras ou en anglais", () => {
    const parsed = parseRubricNote("Fiche relevée aux archives.\n\nCheveux : châtains\nEyes: blue\ntaille : 1 m 68\n\nVu sur le registre.", PHYSICAL_FIELDS);
    expect(parsed.values).toEqual({ cheveux: "châtains", yeux: "blue", taille: "1 m 68" });
    expect(parsed.other).toBe("Fiche relevée aux archives.\n\nVu sur le registre.");
    const again = parseRubricNote(formatRubricNote(parsed, PHYSICAL_FIELDS), PHYSICAL_FIELDS);
    expect(again.values).toEqual(parsed.values);
    expect(again.other).toContain("Vu sur le registre.");
  });

  it("reconnaît le titre de la note, accents et casse mis à part", () => {
    expect(isNoteTitle("service MILITAIRE", MILITARY_NOTE)).toBe(true);
    expect(isNoteTitle("Military service", MILITARY_NOTE)).toBe(true);
    expect(isNoteTitle("Note", MILITARY_NOTE)).toBe(false);
  });
});
