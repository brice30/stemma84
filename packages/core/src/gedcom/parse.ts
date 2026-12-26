/**
 * GEDCOM reader (5.5.1 and 7.0): turns the text of a .ged file into a tree of lines.
 *
 * A GEDCOM file is a list of lines "LEVEL [@XREF@] TAG [VALUE]"; a line
 * belongs to the closest line above it with a smaller level. Long texts are
 * split over CONT (new line) and CONC (same line) lines, which are joined
 * back here so that the rest of the code sees whole values.
 *
 * This file knows nothing about genealogy: see import.ts for the meaning of
 * the tags.
 */

export interface GedcomNode {
  level: number;
  /** Record identifier without the @ signs ("I1"), on level 0 records only. */
  xref?: string;
  tag: string;
  /** Value with CONT/CONC lines joined; "" when there is none. */
  value: string;
  children: GedcomNode[];
  /** Line number in the file (1-based), for error messages. */
  line: number;
}

export interface ParseProblem {
  line: number;
  message: string;
  /** The same problem as a code, for the interface. */
  code: "unreadable_line" | "bad_level";
}

export interface ParsedGedcom {
  records: GedcomNode[];
  problems: ParseProblem[];
}

const LINE = /^\s*(\d+)\s+(?:@([^@]+)@\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/s;

/** With `version7`, the "@" doubled at the start of a value is read as one (GEDCOM 7.0 escaping). */
export function parseGedcom(text: string, options: { version7?: boolean } = {}): ParsedGedcom {
  const records: GedcomNode[] = [];
  const problems: ParseProblem[] = [];
  const stack: GedcomNode[] = [];
  const lines = text.replace(/^﻿/, "").split(/\r\n|\r|\n/);

  lines.forEach((raw, index) => {
    if (raw.trim() === "") return;
    const match = LINE.exec(raw);
    if (!match) {
      problems.push({ line: index + 1, message: "Ligne illisible, ignorée", code: "unreadable_line" });
      return;
    }
    const level = Number(match[1]);
    const tag = match[3]!.toUpperCase();
    // A value pointing to a record ("@S1@") is kept with its @ signs.
    const value = options.version7 ? (match[4] ?? "").replace(/^@@/, "@") : (match[4] ?? "");
    const parent = level > 0 ? stack[level - 1] : undefined;
    if (level > 0 && !parent) {
      problems.push({ line: index + 1, message: "Niveau incohérent, ligne ignorée", code: "bad_level" });
      return;
    }
    if (parent && (tag === "CONT" || tag === "CONC")) {
      parent.value += (tag === "CONT" ? "\n" : "") + value;
      return;
    }
    const node: GedcomNode = { level, tag, value, children: [], line: index + 1 };
    if (match[2]) node.xref = match[2];
    if (parent) parent.children.push(node);
    else records.push(node);
    stack[level] = node;
    stack.length = level + 1;
  });

  return { records, problems };
}

/** First child with this tag. */
export function child(node: GedcomNode | undefined, tag: string): GedcomNode | undefined {
  return node?.children.find((c) => c.tag === tag);
}

/** Value of the first child with this tag, or undefined. */
export function childValue(node: GedcomNode | undefined, tag: string): string | undefined {
  const c = child(node, tag);
  return c && c.value !== "" ? c.value : undefined;
}

/** "@I1@" -> "I1"; undefined for anything else. */
export function pointer(value: string | undefined): string | undefined {
  const m = value ? /^@([^@]+)@$/.exec(value.trim()) : null;
  return m ? m[1] : undefined;
}

/**
 * Writes a node and its children back as GEDCOM lines, starting at the given
 * level. Used to keep, as found, what Stemma84 does not understand.
 */
export function toGedcomText(node: GedcomNode, level = node.level): string {
  const head = node.xref ? `${level} @${node.xref}@ ${node.tag}` : `${level} ${node.tag}`;
  const [first, ...rest] = node.value.split("\n");
  const out = [first ? `${head} ${first}` : head];
  for (const line of rest) out.push(`${level + 1} CONT ${line}`);
  for (const c of node.children) out.push(toGedcomText(c, level + 1));
  return out.join("\n");
}
