import { describe, expect, it } from "vitest";
import { OPERATIONS } from "../../mcp/src/index.ts";
import { proposalKind } from "../src/research/proposalKinds.ts";

const p = (operation: string, body: Record<string, unknown> = {}, kind?: string) => ({ operation, body, act: kind ? { kind } : null });

describe("genre d'une proposition", () => {
  it("range chaque opération permise à l'IA", () => {
    for (const operation of Object.keys(OPERATIONS)) expect(proposalKind(p(operation)), operation).not.toBe("other");
  });
  it("réunit tout ce qui touche un recensement", () => {
    expect(proposalKind(p("enter_census"))).toBe("census");
    expect(proposalKind(p("attach_media", {}, "census"))).toBe("census");
    expect(proposalKind(p("create_event", { type: "CENS" }))).toBe("census");
    expect(proposalKind(p("create_source", { kind: "census" }))).toBe("census");
  });
  it("range les suppressions d'après l'opération, même sur un recensement", () => {
    expect(["delete_citation", "delete_source", "delete_household", "remove_image"].map((op) => proposalKind(p(op, {}, "census")))).toEqual(["sources", "sources", "sources", "images"]);
  });
  it("range les conclusions à part, même tirées d'un recensement", () => {
    expect(["create_conclusion", "update_conclusion"].map((op) => proposalKind(p(op, {}, "census")))).toEqual(["conclusions", "conclusions"]);
  });
  it("laisse les autres actes à leur place", () => {
    expect(proposalKind(p("attach_media", {}, "civil"))).toBe("images");
    expect(proposalKind(p("create_event", { type: "BIRT" }))).toBe("events");
  });
});
