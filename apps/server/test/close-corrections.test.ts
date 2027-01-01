// L'IA clôt des corrections et les remet à faire, sans proposition à accepter. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const PASSWORD = "cheval agrafe batterie";
let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
let jean: string;
const post = async (url: string, body: object) => {
  const r = await owner.request("POST", url, body);
  expect(r.status, `${url} ${JSON.stringify(r.json)}`).toBe(200);
  return r.json;
};
const correction = async (problem: string, more: object = {}) => (await post("/api/corrections", { personId: jean, problem, proposedFix: "Mettre 06:00", ...more })).id as string;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", { username: "proprietaire", displayName: "Propriétaire", password: PASSWORD });
  jean = (await post("/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).id;
});
afterEach(async () => t.close());

const ai = async (scope: "read" | "propose", who = owner, name = "Claude") => {
  const { token } = (await who.request("POST", "/api/tokens", { name, scope })).json;
  const send = async (url: string, payload: object) => {
    const r = await t.app.inject({ method: "POST", url, headers: { authorization: `Bearer ${token}` }, payload });
    return { status: r.statusCode, json: r.json() };
  };
  const rpc = async (method: string, params: object) => {
    const r = await t.app.inject({
      method: "POST", url: "/api/mcp",
      headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream", "content-type": "application/json" },
      payload: { jsonrpc: "2.0", id: 1, method, params },
    });
    return r.json().result;
  };
  /** Un outil du serveur MCP ; `null` : refusé, ou absent pour ce jeton. */
  const tool = async (name: string, args: object) => {
    const result = await rpc("tools/call", { name, arguments: args });
    return result && !result.isError ? JSON.parse(result.content[0].text) : null;
  };
  return { send, tool, rpc };
};
type Listed = { id: string; status: string; note: string | null; checkedOn: string | null; statusBy: string | null; statusAt: string | null; problem: string; proposedFix: string | null };
const all = async (who = owner) => (await who.request("GET", "/api/corrections")).json as Listed[];
const one = async (id: string) => (await all()).find((c) => c.id === id)!;
const pending = async () => (await owner.request("GET", `/api/persons/${jean}`)).json.pending.corrections as number;
const revisions = async () => (await owner.request("GET", "/api/revisions")).json.revisions as { id: string; username: string; summary: string | null; count: number }[];
const today = () => new Date().toLocaleDateString("sv-SE");

describe("corrections closes par l'IA", () => {
  it("traite chaque ligne à part, et ne change que le statut, la note et la vérification", async () => {
    const [a, b, c] = [await correction("Heure fausse"), await correction("Mention marginale"), await correction("À garder")];
    const before = (await owner.request("GET", `/api/persons/${jean}`)).json;
    const { tool } = await ai("propose");
    expect(await pending()).toBe(3);
    const lines = [
      { id: a, status: "corrigée", note: " fiche à 06:00, conforme à l'acte 5 E 1234 " },
      { id: "inconnue", status: "corrigée", note: "rien" },
      { id: c, status: "sans suite", note: "  " },
      { id: b, status: "sans suite", note: "la fiche était juste" },
      { id: a, status: "sans suite", note: "deux fois dans le lot" },
    ];
    expect(await tool("close_corrections", { corrections: lines })).toEqual([
      { id: a, result: "closed" },
      { id: "inconnue", result: "not_found" },
      { id: c, result: "invalid" },
      { id: b, result: "closed" },
      { id: a, result: "already_closed" },
    ]);
    expect(await one(a)).toMatchObject({ status: "found", note: "fiche à 06:00, conforme à l'acte 5 E 1234", checkedOn: today(), statusBy: "Claude", problem: "Heure fausse", proposedFix: "Mettre 06:00" });
    expect(await one(b)).toMatchObject({ status: "not_found", note: "la fiche était juste" });
    expect(await one(c)).toMatchObject({ status: "todo", note: null, statusBy: null });
    expect(await pending()).toBe(1);
    const after = (await owner.request("GET", `/api/persons/${jean}`)).json;
    expect({ ...after, pending: null }).toEqual({ ...before, pending: null });
    // L'assistant les retrouve par statut, avec la note.
    expect((await tool("list_corrections", { status: "found" })).map((x: Listed) => [x.id, x.note])).toEqual([[a, "fiche à 06:00, conforme à l'acte 5 E 1234"]]);
    expect(await tool("list_corrections", {})).toHaveLength(3);
    // Un lot qui ne change rien n'encombre pas l'historique.
    const count = (await revisions()).length;
    await tool("close_corrections", { corrections: [{ id: a, status: "corrigée", note: "encore" }] });
    expect(await revisions()).toHaveLength(count);
  });

  it("s'inscrit à l'historique au nom du jeton, et s'annule pour une correction ou pour tout le lot", async () => {
    const ids = [await correction("Un", { checkedOn: "Sur l'acte" }), await correction("Deux", { status: "in_progress" })];
    const { tool, send } = await ai("propose");
    const close = () => tool("close_corrections", { corrections: ids.map((id) => ({ id, status: "corrigée", note: "vérifié" })) });
    await close();
    const [lot] = await revisions();
    expect(lot).toMatchObject({ username: "Claude", summary: "close_corrections", count: 2 });
    await post(`/api/revisions/${lot!.id}/undo`, {});
    expect(await one(ids[0]!)).toMatchObject({ status: "todo", note: null, checkedOn: "Sur l'acte", statusBy: null, statusAt: null });
    expect(await one(ids[1]!)).toMatchObject({ status: "in_progress", note: null, checkedOn: null });

    await close();
    // L'IA n'annule pas elle-même.
    expect((await send(`/api/corrections/${ids[0]}/undo`, {})).status).toBe(403);
    await post(`/api/corrections/${ids[0]}/undo`, {});
    expect(await one(ids[0]!)).toMatchObject({ status: "todo", note: null, checkedOn: "Sur l'acte", statusBy: null });
    expect(await one(ids[1]!)).toMatchObject({ status: "found", statusBy: "Claude" });
    expect((await owner.request("POST", `/api/corrections/${ids[0]}/undo`, {})).json.error).toBe("undo_unavailable");
  });

  it("remet à faire une correction close par erreur, annulable aussi", async () => {
    const id = await correction("Un");
    const byHand = await correction("Deux", { status: "found", checkedOn: "Dans la presse" });
    const { tool } = await ai("propose");
    await tool("close_corrections", { corrections: [{ id, status: "corrigée", note: "vérifié" }] });
    await new Promise((r) => setTimeout(r, 5));
    const again = { corrections: [{ id, note: "l'acte dit 07:00" }, { id: byHand, note: "à relire" }, { id: "inconnue", note: "x" }] };
    expect(await tool("reopen_corrections", again)).toEqual([{ id, result: "reopened" }, { id: byHand, result: "reopened" }, { id: "inconnue", result: "not_found" }]);
    expect((await tool("reopen_corrections", again))[0]).toEqual({ id, result: "already_open" });
    expect(await one(id)).toMatchObject({ status: "todo", note: "l'acte dit 07:00", checkedOn: null, statusBy: "Claude" });
    expect(await one(byHand)).toMatchObject({ status: "todo", checkedOn: "Dans la presse" });
    expect(await pending()).toBe(2);
    // Annuler revient à la clôture, puis la clôture s'annule à son tour.
    await post(`/api/corrections/${id}/undo`, {});
    expect(await one(id)).toMatchObject({ status: "found", note: "vérifié", checkedOn: today() });
    await post(`/api/corrections/${id}/undo`, {});
    expect(await one(id)).toMatchObject({ status: "todo", note: null, statusBy: null });
  });

  it("n'attribue plus à l'IA un statut changé à la main", async () => {
    const ids = [await correction("Un"), await correction("Deux")];
    const { tool } = await ai("propose");
    await tool("close_corrections", { corrections: ids.map((id) => ({ id, status: "corrigée", note: "vérifié" })) });
    // Le même statut renvoyé par le formulaire ne change rien à la signature.
    await owner.request("PATCH", `/api/corrections/${ids[0]}`, { status: "found", note: "vérifié, folio 3" });
    expect(await one(ids[0]!)).toMatchObject({ statusBy: "Claude", note: "vérifié, folio 3" });
    await owner.request("PATCH", `/api/corrections/${ids[0]}`, { status: "in_progress" });
    await post("/api/corrections/bulk", { ids: [ids[1]], status: "not_found" });
    for (const c of await all()) expect(c).toMatchObject({ statusBy: null, statusAt: null });
  });

  it("refuse un jeton en lecture seule, un appel mal formé, et un compte sans jeton", async () => {
    const id = await correction("Un");
    const line = { id, status: "found", note: "vérifié" };
    const reading = await ai("read");
    const names = (await reading.rpc("tools/list", {})).tools.map((x: { name: string }) => x.name);
    expect(names).toContain("list_corrections");
    for (const name of ["close_corrections", "reopen_corrections"]) expect(names).not.toContain(name);
    expect(await reading.tool("close_corrections", { corrections: [{ ...line, status: "corrigée" }] })).toBeNull();
    const { send, tool } = await ai("propose");
    for (const action of ["close", "reopen"]) {
      expect((await reading.send(`/api/corrections/${action}`, { corrections: [line] })).status).toBe(403);
      expect((await owner.request("POST", `/api/corrections/${action}`, { corrections: [line] })).status).toBe(403);
      for (const corrections of [undefined, [], "tout", Array(501).fill(line)]) expect((await send(`/api/corrections/${action}`, { corrections })).status).toBe(400);
    }
    expect((await send("/api/corrections/close", { corrections: [{ ...line, status: "todo" }, null, { ...line, note: "x".repeat(1001) }] })).json.results.map((r: { result: string }) => r.result)).toEqual(["invalid", "invalid", "invalid"]);
    expect(await tool("close_corrections", { corrections: [{ ...line, status: "terminée" }] })).toBeNull();
    expect((await one(id)).status).toBe("todo");
  });

  it("reste dans la branche d'un compte limité, et tait le nom du jeton aux lecteurs", async () => {
    const other = (await post("/api/persons", { given: "Luc", surname: "Ailleurs", sex: "M" })).id;
    await post("/api/events", { personId: jean, type: "DEAT", date: "1860" });
    const [mine, theirs] = [await correction("Un"), await correction("Deux", { personId: other })];
    const signIn = async (username: string, more: object) => {
      const { password } = await post("/api/accounts", { username, displayName: username, ...more });
      const b = browser(t.app);
      await b.request("POST", "/api/auth/login", { username, password });
      await b.request("POST", "/api/auth/password", { currentPassword: password, newPassword: `${PASSWORD} deux` });
      return b;
    };
    const editor = await signIn("tante", { role: "editor", ai: true, branch: { personId: jean, kind: "descendants" } });
    const { tool } = await ai("propose", editor, "IA de la tante");
    expect(await tool("close_corrections", { corrections: [theirs, mine].map((id) => ({ id, status: "corrigée", note: "vérifié" })) })).toEqual([{ id: theirs, result: "not_found" }, { id: mine, result: "closed" }]);
    expect((await one(theirs)).status).toBe("todo");
    expect((await one(mine)).statusBy).toBe("IA de la tante");
    const reader = await signIn("cousin", { role: "reader" });
    expect((await all(reader)).find((c) => c.id === mine)).toMatchObject({ status: "found", note: "vérifié", statusBy: null });
    expect((await editor.request("POST", `/api/corrections/${theirs}/undo`, {})).status).toBe(403);
    expect((await editor.request("POST", `/api/corrections/${mine}/undo`, {})).status).toBe(200);
    expect((await one(mine)).status).toBe("todo");
  });

  it("donne à l'IA les règles pour clore", async () => {
    const { rpc } = await ai("propose");
    const guide = (await rpc("tools/call", { name: "get_guide", arguments: { topic: "research" } })).content[0].text as string;
    expect(guide).toContain("close_corrections");
    expect(guide).toContain("Jamais parce qu'un acte est introuvable");
  });
});
