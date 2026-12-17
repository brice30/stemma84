// Tests of the catalogue readers on tiny made-up samples (no download).
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  currentSuccessor,
  departmentOfCommune,
  parseCsv,
  readZip,
  usualSex,
  type CommuneMovement,
} from "../src/catalogues/build.ts";

/** Builds a one-file ZIP archive (deflate), like the INSEE ones. */
function zipOf(name: string, content: string): Buffer {
  const data = Buffer.from(content, "utf8");
  const packed = deflateRawSync(data);
  const nameBytes = Buffer.from(name, "utf8");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  central.writeUInt32LE(0, 42);
  const centralStart = local.length + nameBytes.length + packed.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBytes.length, 12);
  end.writeUInt32LE(centralStart, 16);
  return Buffer.concat([local, nameBytes, packed, central, nameBytes, end]);
}

describe("catalogue readers", () => {
  it("reads a ZIP archive", () => {
    const files = readZip(zipOf("a.csv", "x,y\n1,2\n"));
    expect(files.get("a.csv")?.toString()).toBe("x,y\n1,2\n");
  });

  it("parses quoted CSV with either separator", () => {
    expect(parseCsv('"COM","LIBELLE"\r\n"30999","Villeneuve-Exemple, ""le haut"""\r\n')).toEqual([
      { COM: "30999", LIBELLE: 'Villeneuve-Exemple, "le haut"' },
    ]);
    expect(parseCsv("sexe;prenom\n1;JEAN\n", ";")).toEqual([{ sexe: "1", prenom: "JEAN" }]);
  });

  it("finds the department of a commune code", () => {
    expect(departmentOfCommune("30999")).toBe("30");
    expect(departmentOfCommune("2A004")).toBe("2A");
    expect(departmentOfCommune("97105")).toBe("971");
  });

  it("follows successive mergers to the current commune", () => {
    const moves: CommuneMovement[] = [
      { mod: "31", date: "1972-01-01", before: "30901", after: "30902", afterType: "COM" },
      { mod: "32", date: "2016-01-01", before: "30902", after: "30999", afterType: "COM" },
      { mod: "10", date: "1990-01-01", before: "30999", after: "30999", afterType: "COM" },
    ];
    const current = (c: string) => c === "30999";
    expect(currentSuccessor("30901", moves, current)).toBe("30999");
    expect(currentSuccessor("30777", moves, current)).toBeNull();
  });

  it("gives a usual sex only to clearly gendered names", () => {
    expect(usualSex(1000, 1)).toBe("M");
    expect(usualSex(5, 2000)).toBe("F");
    expect(usualSex(400, 600)).toBe("U");
  });
});
