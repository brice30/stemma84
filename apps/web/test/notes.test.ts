// Mise en forme des notes, et notes HTML importées (Heredis). Données fictives.
import { describe, expect, it } from "vitest";
import { htmlToNote, isHtml, noteSource, parseInline, parseNote, plainNote, shortUrl } from "../src/notes/format.ts";

describe("note formatting", () => {
  it("reads bold, italic, links and bare addresses", () => {
    expect(parseInline("Un **mot** en *italique*, [l'acte](https://archives.example.org/a) et https://example.org/b.")).toEqual([
      { kind: "text", text: "Un " },
      { kind: "strong", children: [{ kind: "text", text: "mot" }] },
      { kind: "text", text: " en " },
      { kind: "em", children: [{ kind: "text", text: "italique" }] },
      { kind: "text", text: ", " },
      { kind: "link", href: "https://archives.example.org/a", children: [{ kind: "text", text: "l'acte" }] },
      { kind: "text", text: " et " },
      { kind: "link", href: "https://example.org/b", children: [{ kind: "text", text: "https://example.org/b" }] },
      { kind: "text", text: "." },
    ]);
    // Une étoile ou un tiret bas isolés restent du texte.
    expect(parseInline("2 * 3 et fichier_acte_12")).toEqual([{ kind: "text", text: "2 * 3 et fichier_acte_12" }]);
    // Seuls les liens http et https deviennent des liens.
    expect(parseInline("[x](javascript:alert(1))")).toEqual([{ kind: "text", text: "[x](javascript:alert(1))" }]);
  });

  it("makes paragraphs, line breaks, lists and headings", () => {
    const blocks = parseNote("# Recherches\nPremière ligne\nseconde ligne\n\n- un\n- deux\n1. premier\n2. second");
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "paragraph", "list", "list"]);
    expect(blocks[1]).toMatchObject({ kind: "paragraph", lines: [[{ text: "Première ligne" }], [{ text: "seconde ligne" }]] });
    expect(blocks[2]).toMatchObject({ ordered: false, items: [[{ text: "un" }], [{ text: "deux" }]] });
    expect(blocks[3]).toMatchObject({ ordered: true });
  });

  it("shortens a bare address to its site", () => {
    expect(shortUrl("https://www.archives.example.org/series/x?s=1")).toBe("archives.example.org/…");
    expect(shortUrl("https://example.org/")).toBe("example.org");
  });
});

describe("HTML notes from another program", () => {
  const html =
    '<div><ul><li style="margin:0px"><p style="font-family:arial;"><span>Naissance: </span><a href="https://archives.example.org/x?s=A_1.jpg&amp;e=A_2.jpg">https://archives.example.org/x?s=A_1.jpg&amp;e=A_2.jpg</a></p></li>' +
    '<li><p><span>D&#233;c&#232;s: </span><a href="https://archives.example.org/y">voir l\'acte</a></p></li></ul><br /></div>' +
    "<p>Un <b>texte </b>en <i>italique</i> &amp; fin.</p><p>Ligne<br>suivante</p><script>x</script>";

  it("is recognised and turned into formatted text", () => {
    expect(isHtml(html)).toBe(true);
    expect(isHtml("Une note **simple** < 3 lignes")).toBe(false);
    expect(htmlToNote(html)).toBe(
      [
        "- Naissance: https://archives.example.org/x?s=A_1.jpg&e=A_2.jpg",
        "- Décès: [voir l'acte](https://archives.example.org/y)",
        "",
        "Un **texte** en *italique* & fin.",
        "",
        "Ligne",
        "suivante",
      ].join("\n"),
    );
  });

  it("leaves plain notes as they are, and gives a one-line summary without marks", () => {
    expect(noteSource("Une note\nsimple")).toBe("Une note\nsimple");
    expect(plainNote("- **Projet** : [acte](https://example.org/a)")).toBe("Projet : acte");
  });
});
