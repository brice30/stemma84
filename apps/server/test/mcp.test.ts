// Serveur MCP (/api/mcp) et propositions de l'IA, avec le client MCP officiel.
// Arbre fictif.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import jpeg from "jpeg-js";
import { browser, testServer } from "./helpers.ts";
import { receivePart } from "../src/media/import-upload.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => {
  await t.close();
});

/** Un client MCP branché sur le serveur de test (sans réseau : les requêtes passent par app.inject). */
async function connect(token: string) {
  const fetchLike = async (url: string | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => (headers[key] = value));
    const response = await t.app.inject({ method: (init?.method ?? "GET") as "POST", url: u.pathname + u.search, headers, payload: init?.body as string | undefined });
    const out = new Headers();
    for (const [k, v] of Object.entries(response.headers)) if (v !== undefined) out.set(k, String(v));
    return new Response(response.statusCode === 202 || response.statusCode === 204 ? null : response.body, { status: response.statusCode, headers: out });
  };
  const transport = new StreamableHTTPClientTransport(new URL("http://stemma84.test/api/mcp"), {
    fetch: fetchLike as typeof fetch,
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "essai", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

const token = async (scope: "read" | "propose") => (await owner.request("POST", "/api/tokens", { name: `Essai ${scope}`, scope })).json.token as string;
const textOf = (result: unknown) => ((result as { content: unknown }).content as { type: string; text: string }[])[0]!.text;

async function family() {
  const jean = (await owner.request("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
  await owner.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" });
  const marie = (await owner.request("POST", "/api/persons", { given: "Marie", surname: "Exemple", sex: "F" })).json.id as string;
  return { jean, marie };
}

describe("serveur MCP", () => {
  it("cherche un recensement, le lit, puis propose un foyer entier que l'utilisateur vérifie", async () => {
    const { jean } = await family();
    const client = await connect(await token("propose"));
    const read = async (name: string, args: object) => JSON.parse(textOf(await client.callTool({ name, arguments: args as Record<string, unknown> })));
    expect(textOf(await client.callTool({ name: "get_guide", arguments: { topic: "census" } }))).toContain("find_missing_censuses");
    expect((await read("find_missing_censuses", { personId: jean })).missing.map((m: { year: number }) => m.year)).toContain(1851);

    const fields = {
      date: "1851",
      placeName: "Villeneuve-Exemple",
      placeDepartment: "30",
      placeDetail: "Le Mas",
      newSource: { callNumber: "10 M 5" },
      members: [
        { given: "Jean", surname: "Fictif", sex: "M", age: "26 ans", relation: "chef", personId: jean },
        { given: "Rose", surname: "Essai", age: "20 ans", relation: "domestique", doubt: "prénom peu lisible" },
      ],
    };
    const propose = (more: object) => client.callTool({ name: "propose_change", arguments: { operation: "enter_census", fields: { ...fields, ...more }, summary: "Saisir le foyer Fictif, 1851", reason: "Liste lue sur l'image" } });
    expect(textOf(await propose({ fatherId: "x" }))).toContain("fatherId");
    const sent = await propose({});
    expect(sent.isError, textOf(sent)).toBeFalsy();
    expect(textOf(sent)).toContain("page préremplie");
    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    expect((await owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {})).json.error).toBe("census_review_required");
    expect((await read("list_censuses", {})).total).toBe(0);

    const { placeName, placeDepartment, placeDetail, newSource, members, date } = fields;
    const entry = { date, place: { placeName, placeDepartment, placeDetail }, source: { new: newSource }, members: members.map(({ doubt: _d, personId: _p, ...m }: Record<string, unknown>, i) => ({ ...m, key: `m${i}`, personId: i === 0 ? jean : null })) };
    const { fingerprint } = (await owner.request("POST", "/api/census/preview", entry)).json;
    expect((await owner.request("POST", "/api/census", { ...entry, fingerprint, proposalId: proposal!.id })).status).toBe(200);

    const found = await read("list_censuses", { commune: "villeneuve", year: 1851 });
    expect(found.households).toEqual([expect.objectContaining({ members: ["Jean FICTIF", "Rose ESSAI"] })]);
    expect((await read("get_census", { key: found.households[0].key })).members[1]).toMatchObject({ personId: null, relation: "domestique" });
    expect((await read("find_missing_censuses", { personId: jean })).missing.map((m: { year: number }) => m.year)).not.toContain(1851);
    await client.close();
  });

  it("donne les couples apparentés et les naissances multiples, avec les noms", async () => {
    const add = async (given: string, surname: string, sex: string, birth?: string) => {
      const id = (await owner.request("POST", "/api/persons", { given, surname, sex })).json.id as string;
      if (birth) await owner.request("POST", "/api/events", { personId: id, type: "BIRT", date: birth });
      return id;
    };
    const union = async (p1: string, p2: string, children: string[]) => {
      const { familyId } = (await owner.request("POST", `/api/persons/${p1}/relatives`, { relation: "partner", personId: p2 })).json;
      for (const c of children) expect((await owner.request("POST", `/api/persons/${p1}/relatives`, { relation: "child", personId: c, familyId })).status).toBeLessThan(300);
    };
    const [pere, mere, fils, fille, bru, gendre, cousin, cousine] = [
      await add("Jean", "Fictif", "M"), await add("Marie", "Exemple", "F"),
      await add("Paul", "Fictif", "M", "3 mai 1820"), await add("Rose", "Fictif", "F", "4 mai 1820"),
      await add("Anne", "Martin", "F"), await add("Louis", "Dupont", "M"),
      await add("Pierre", "Fictif", "M"), await add("Lucie", "Dupont", "F"),
    ];
    await union(pere, mere, [fils, fille]);
    await union(fils, bru, [cousin]);
    await union(gendre, fille, [cousine]);
    await union(cousin, cousine, []);
    const client = await connect(await token("read"));
    const related = JSON.parse(textOf(await client.callTool({ name: "list_related_couples", arguments: {} })));
    expect(related.couples).toHaveLength(1);
    expect(related.couples[0]).toMatchObject({ kinship: "cousins germains", civil: 4, canonical: 2, coefficientText: "1/16" });
    expect(related.couples[0].links[0].ancestors.map((p: { name: string }) => p.name).sort()).toEqual(["EXEMPLE Marie", "FICTIF Jean"]);
    const births = JSON.parse(textOf(await client.callTool({ name: "list_multiple_births", arguments: {} })));
    expect(births.births).toEqual([expect.objectContaining({ status: "detected", children: [expect.objectContaining({ id: fils }), expect.objectContaining({ id: fille })] })]);
    const overview = JSON.parse(textOf(await client.callTool({ name: "tree_overview", arguments: {} })));
    expect(overview.related).toMatchObject({ couples: 1, multipleBirths: { births: 1 } });
    await client.close();
  });

  it("donne le guide avec un plan d'après l'arbre, et ne le propose qu'à la première utilisation", async () => {
    const page = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    const source = (await owner.request("POST", "/api/sources", { title: "Naissance (fictif)" })).json.id as string;
    await owner.request("POST", `/api/sources/${source}/images`, { data: `data:image/jpeg;base64,${page.toString("base64")}`, fileName: "a.jpg" });
    const bearer = await token("read");
    const first = await connect(bearer);
    expect(first.getInstructions()).toContain("Première utilisation");
    const guide = textOf(await first.callTool({ name: "get_guide", arguments: {} }));
    expect(guide).toContain("**Transcrire les actes** (actes à transcrire : 1)");
    expect(textOf(await first.callTool({ name: "get_guide", arguments: { lang: "en" } }))).toContain("records to transcribe: 1");
    await first.close();
    const again = await connect(bearer);
    expect(again.getInstructions()).not.toContain("Première utilisation");
    await again.close();
  });

  it("lit l'arbre avec un jeton en lecture seule, sans outil de proposition", async () => {
    const { jean } = await family();
    const client = await connect(await token("read"));
    const tools = (await client.listTools()).tools.map((x) => x.name);
    expect(tools).toContain("search_persons");
    expect(tools).toContain("get_source");
    expect(tools).not.toContain("propose_change");
    // Consignes des registres matricules : les rubriques des deux notes, telles que Stemma84 les relit.
    const rules = async (topic: string) => textOf(await client.callTool({ name: "get_guide", arguments: { topic } }));
    const instructions = await rules("military");
    expect(instructions).toContain("note « Service militaire »");
    expect(instructions).toContain("« **Classe** : … »");
    expect(instructions).toContain("« **Cheveux** : … »");
    expect(await rules("press")).toContain("Articles de presse (source de type press)");
    expect(client.getInstructions()!.length).toBeLessThan(5000);

    const found = JSON.parse(textOf(await client.callTool({ name: "search_persons", arguments: { query: "fictif jean" } })));
    expect(found.persons).toEqual([expect.objectContaining({ id: jean, name: "FICTIF Jean", birth: "1825" })]);
    const record = textOf(await client.callTool({ name: "get_person", arguments: { id: jean } }));
    expect(record).toContain("1825");
    const missing = await client.callTool({ name: "get_person", arguments: { id: "inconnu" } });
    expect(missing.isError).toBe(true);
    for (const name of ["tree_overview", "list_related_couples", "list_multiple_births", "check_data", "list_research", "list_corrections", "list_search_log", "get_entourage", "list_sources", "list_places", "list_proposals"]) {
      expect((await client.callTool({ name, arguments: {} })).isError, name).toBeFalsy();
    }
    await client.close();
  });

  it("propose de retirer une citation erronée, retirée quand on accepte", async () => {
    const { jean } = await family();
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    const cited = (await owner.request("POST", "/api/citations", { eventId: birth, newSource: { title: "Acte de naissance", kind: "civil" } })).json;
    const client = await connect(await token("propose"));
    const answer = await client.callTool({
      name: "propose_change",
      arguments: { operation: "delete_citation", targetId: cited.id, fields: {}, summary: "Retirer la citation", reason: "L'acte ne concerne pas cette naissance (essai)" },
    });
    expect(answer.isError).toBeFalsy();
    await client.close();
    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    expect((await owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {})).status).toBe(200);
    expect((await owner.request("GET", `/api/sources/${cited.sourceId}`)).json.citations).toHaveLength(0);
  });

  it("propose une ligne du journal des dépouillements, lue ensuite par l'assistant", async () => {
    const client = await connect(await token("propose"));
    const answer = await client.callTool({
      name: "propose_change",
      arguments: {
        operation: "create_search_log",
        fields: { commune: "Saint-Fictif", acts: ["birth"], yearFrom: 1820, yearTo: 1830, result: "nothing" },
        summary: "Noter le dépouillement",
        reason: "Registre parcouru par l'utilisateur (essai)",
      },
    });
    expect(answer.isError).toBeFalsy();
    const read = async (args: object) => JSON.parse(textOf(await client.callTool({ name: "list_search_log", arguments: { ...args } })));
    expect(await read({})).toEqual([]);

    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    expect((await owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {})).status).toBe(200);
    expect(await read({ commune: "saint fictif", year: 1825, act: "birth" })).toEqual([expect.objectContaining({ result: "nothing" })]);
    expect(await read({ year: 1900 })).toEqual([]);
    await client.close();
  });

  it("propose de supprimer une ou plusieurs recherches en une seule proposition", async () => {
    const { jean } = await family();
    const ids: string[] = [];
    for (const eventType of ["BAPM", "DEAT", "BURI", "CENS"]) ids.push((await owner.request("POST", "/api/research", { personId: jean, eventType, status: "found" })).json.id);
    const client = await connect(await token("propose"));
    const propose = (args: Record<string, unknown>) =>
      client.callTool({ name: "propose_change", arguments: { operation: "delete_research", fields: {}, summary: "Supprimer des recherches", reason: "Actes trouvés (essai)", ...args } });
    expect((await propose({})).isError).toBe(true);
    expect((await propose({ fields: { ids: "tout" } })).isError).toBe(true);
    const wrong = await propose({ targetId: "inconnue" });
    expect(wrong.isError).toBe(true);
    expect(textOf(wrong)).toContain("research_not_found");
    expect((await propose({ targetId: ids[0] })).isError).toBeFalsy();
    expect((await propose({ fields: { ids: [ids[1], ids[2]] } })).isError).toBeFalsy();
    await client.close();

    const pending = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; body: { ids: string[] } }[];
    expect(pending.map((p) => p.body.ids).sort((a, c) => a.length - c.length)).toEqual([[ids[0]], [ids[1], ids[2]]]);
    // Rien ne change avant l'accord ; l'aperçu dit ce qui partira.
    expect((await owner.request("GET", "/api/research")).json).toHaveLength(4);
    const list = pending.find((p) => p.body.ids.length === 2)!;
    const preview = (await owner.request("POST", `/api/proposals/${list.id}/preview`, {})).json;
    expect(preview.changes.map((c: { table: string; kind: string }) => [c.table, c.kind])).toEqual([["research_tasks", "delete"], ["research_tasks", "delete"]]);
    for (const p of pending) expect((await owner.request("POST", `/api/proposals/${p.id}/accept`, {})).status).toBe(200);
    expect(((await owner.request("GET", "/api/research")).json as { id: string }[]).map((r) => r.id)).toEqual([ids[3]]);
  });

  it("crée et corrige les lieux, et range un événement dans le bon homonyme", async () => {
    const { jean } = await family();
    // Lieu rangé à tort en France.
    const wrong = (await owner.request("POST", "/api/places", { name: "Bourg-Exemple", departmentCode: "30", departmentName: "Gard", gps: "43.9, 4.1" })).json.id as string;
    const client = await connect(await token("propose"));
    for (const args of [
      { operation: "create_place", fields: { name: "Ville-Exemple", country: "Autriche", gps: "48.2, 16.37" }, summary: "Nouveau lieu", reason: "Essai" },
      { operation: "update_place", targetId: wrong, fields: { country: "Autriche", departmentCode: "", departmentName: "", gps: "" }, summary: "Lieu en Autriche", reason: "Essai" },
      { operation: "create_event", fields: { personId: jean, type: "RESI", date: "1880", placeName: "Bourg-Exemple", placeCountry: "Autriche" }, summary: "Domicile", reason: "Essai" },
    ]) {
      expect((await client.callTool({ name: "propose_change", arguments: args })).isError).toBeFalsy();
    }
    await client.close();
    // Dans l'ordre où elles ont été faites : le lieu corrigé avant le domicile.
    const pending = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; operation: string }[];
    const order = ["create_place", "update_place", "create_event"];
    for (const p of [...pending].sort((x, y) => order.indexOf(x.operation) - order.indexOf(y.operation))) {
      expect((await owner.request("POST", `/api/proposals/${p.id}/accept`, {})).status).toBe(200);
    }
    const places = (await owner.request("GET", "/api/places")).json as { id: string; short: string }[];
    expect(places.map((p) => p.short).sort()).toEqual(["Bourg-Exemple (Autriche)", "Ville-Exemple (Autriche)"]);
    // Le domicile va dans le lieu corrigé, sans en créer un autre.
    const map = (await owner.request("GET", "/api/places/map")).json;
    expect(map.events.filter((e: { placeId: string }) => e.placeId === wrong)).toHaveLength(1);
  });

  it("liste les dépôts et crée celui d'un acte proposé quand il manque", async () => {
    const { jean } = await family();
    const client = await connect(await token("propose"));
    expect(JSON.parse(textOf(await client.callTool({ name: "list_repositories", arguments: {} })))).toEqual([]);
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    const answer = await client.callTool({
      name: "propose_change",
      arguments: {
        operation: "cite_source",
        fields: { eventId: birth, newSource: { title: "Acte de naissance", kind: "civil", callNumber: "1 E 12", newRepository: { name: "Archives municipales de Villefictive", kind: "AM", departmentCode: "99" } } },
        summary: "Citer l'acte de naissance",
        reason: "Registre des naissances de Villefictive, 1 E 12 (essai)",
      },
    });
    expect(answer.isError).toBeFalsy();
    const created = await client.callTool({
      name: "propose_change",
      arguments: { operation: "create_repository", fields: { name: "Archives municipales de Villefictive", kind: "AM", departmentCode: "99" }, summary: "Nouveau dépôt", reason: "Essai" },
    });
    expect(created.isError).toBeFalsy();
    await client.close();
    for (const p of (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[]) {
      expect((await owner.request("POST", `/api/proposals/${p.id}/accept`, {})).status).toBe(200);
    }
    // Un seul dépôt : le second est repris, pas créé en double.
    const repos = (await owner.request("GET", "/api/repositories")).json as { name: string; sources: number }[];
    expect(repos).toEqual([expect.objectContaining({ name: "Archives municipales de Villefictive", sources: 1, departmentCode: "99" })]);
  });

  it("montre l'acte d'où vient une proposition, et ce qui reste douteux dans sa lecture", async () => {
    const { jean } = await family();
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    const cited = (
      await owner.request("POST", "/api/citations", {
        eventId: birth,
        newSource: { title: "Acte de naissance", kind: "civil", callNumber: "5 E 1234", view: "71", url: "https://archives.example.org/registre/5E1234/vue/71" },
      })
    ).json;
    const client = await connect(await token("propose"));
    // L'acte nommé par l'IA, avec un doute de lecture.
    const named = await client.callTool({
      name: "propose_change",
      arguments: {
        operation: "update_person",
        targetId: jean,
        fields: { given: "Jean Baptiste" },
        summary: "Compléter le prénom",
        reason: "Acte de naissance, vue 71",
        sourceId: cited.sourceId,
        doubt: "Le second prénom peut se lire Baptiste ou Bastien",
      },
    });
    expect(named.isError).toBeFalsy();
    // Sans sourceId : l'acte est retrouvé d'après l'événement modifié.
    await client.callTool({ name: "propose_change", arguments: { operation: "update_event", targetId: birth, fields: { date: "13 mars 1825" }, summary: "Corriger la date", reason: "Vue 71" } });
    // Un acte qui n'existe pas : refusé tout de suite.
    const wrong = await client.callTool({
      name: "propose_change",
      arguments: { operation: "update_person", targetId: jean, fields: { nickname: "Jeannot" }, summary: "Surnom", reason: "Essai", sourceId: "inconnue" },
    });
    expect(wrong.isError).toBe(true);
    expect(textOf(wrong)).toContain("source_not_found");
    await client.close();

    const list = (await owner.request("GET", "/api/proposals?status=pending")).json as { summary: string; doubt: string | null; act: Record<string, unknown> | null }[];
    const first = list.find((p) => p.summary === "Compléter le prénom")!;
    expect(first.doubt).toBe("Le second prénom peut se lire Baptiste ou Bastien");
    expect(first.act).toMatchObject({ id: cited.sourceId, callNumber: "5 E 1234", view: "71", url: "https://archives.example.org/registre/5E1234/vue/71", images: 0, firstImageId: null });
    const second = list.find((p) => p.summary === "Corriger la date")!;
    expect(second).toMatchObject({ doubt: null, act: { id: cited.sourceId } });
  });

  it("propose l'heure d'un événement, sur 24 heures seulement", async () => {
    const { jean } = await family();
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    const client = await connect(await token("propose"));
    const propose = (time: string) =>
      client.callTool({ name: "propose_change", arguments: { operation: "update_event", targetId: birth, fields: { time }, summary: "Ajouter l'heure", reason: "Lue dans l'acte" } });
    expect((await propose("onze heures du soir")).isError).toBe(true);
    expect((await propose("23:00")).isError).toBeFalsy();
    await client.close();

    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    expect((await owner.request("POST", `/api/proposals/${proposal!.id}/accept`)).status).toBe(200);
    const event = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { id: string }) => e.id === birth);
    expect(event.time).toBe("23:00");
  });

  it("refuse dès la proposition un champ inconnu, mais applique encore une ancienne proposition avec « path »", async () => {
    const { jean } = await family();
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    writeFileSync(path.join(t.config.importDir, "a.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const bearer = await token("propose");

    // Par l'outil : refus immédiat, avec les champs acceptés.
    const client = await connect(bearer);
    const answer = await client.callTool({
      name: "propose_change",
      arguments: { operation: "attach_media", fields: { path: "a.png", eventId: birth }, summary: "Rattacher a.png", reason: "Essai" },
    });
    expect(answer.isError).toBe(true);
    expect(textOf(answer)).toContain("path");
    expect(textOf(answer)).toContain("« file »");
    const person = await client.callTool({
      name: "propose_change",
      arguments: { operation: "update_person", targetId: jean, fields: { prenom: "Jean" }, summary: "Prénom", reason: "Essai" },
    });
    expect(textOf(person)).toContain("prenom");
    await client.close();

    // Par l'API directement : refus aussi, avec la liste des champs inconnus.
    const raw = await t.app.inject({
      method: "POST",
      url: "/api/proposals",
      headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
      payload: JSON.stringify({ operation: "attach_media", method: "POST", path: "/api/media/import/attach", body: { path: "a.png", eventId: birth }, summary: "Rattacher a.png", reason: "Essai" }),
    });
    expect(raw.statusCode).toBe(400);
    expect(raw.json()).toEqual({ error: "unknown_fields", fields: ["path"] });

    // Une proposition enregistrée avant cette règle, avec « path », s'applique encore.
    t.store.realDb
      .prepare("INSERT INTO proposals (id, operation, method, path, body, summary, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)")
      .run("ancienne", "attach_media", "POST", "/api/media/import/attach", JSON.stringify({ path: "import/a.png", eventId: birth }), "Rattacher a.png", "Essai", new Date().toISOString());
    expect((await owner.request("POST", "/api/proposals/ancienne/accept", {})).status).toBe(200);
    expect(existsSync(path.join(t.config.importDir, "a.png"))).toBe(false);
  });

  it("attach_media sur un événement déjà sourcé : refusé avec les sources, sauf newSource", async () => {
    const { jean } = await family();
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    const existing = (await owner.request("POST", "/api/citations", { eventId: birth, newSource: { title: "Acte de naissance", kind: "civil" } })).json.sourceId as string;
    writeFileSync(path.join(t.config.importDir, "a.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const client = await connect(await token("propose"));
    const refused = await client.callTool({
      name: "propose_change",
      arguments: { operation: "attach_media", fields: { file: "a.png", eventId: birth }, summary: "Rattacher", reason: "Essai" },
    });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("event_has_source");
    expect(textOf(refused)).toContain(existing);

    // Dans la source existante : la réponse dit où l'image est rangée.
    const ok = await client.callTool({
      name: "propose_change",
      arguments: { operation: "attach_media", fields: { file: "a.png", sourceId: existing }, summary: "Rattacher", reason: "Essai" },
    });
    expect(ok.isError).toBeFalsy();
    await client.close();
    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    const accepted = await owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {});
    expect(accepted.json.result).toMatchObject({ sourceId: existing, sourceCreated: false });
  });

  it("un acte peut-être déjà dans l'arbre : l'utilisateur choisit avant que l'image soit rangée", async () => {
    const { jean } = await family();
    const event = (await owner.request("POST", "/api/events", { personId: jean, type: "BAPM", date: "13 mars 1825" })).json.id as string;
    const existing = (await owner.request("POST", "/api/sources", { title: "Acte de baptême", kind: "parish", callNumber: "GG 1", view: "12" })).json.id as string;
    writeFileSync(path.join(t.config.importDir, "a.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const client = await connect(await token("propose"));
    const propose = (more: object) =>
      client.callTool({ name: "propose_change", arguments: { operation: "attach_media", fields: { file: "a.png", eventId: event, callNumber: "GG 1", view: "12", ...more }, summary: "Rattacher", reason: "Essai" } });
    const refused = textOf(await propose({}));
    expect(refused).toContain("source_may_exist");
    expect(refused).toContain(existing);
    expect((await propose({ newSource: true })).isError).toBeFalsy();
    await client.close();

    const pending = async () => (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; existing: { sourceId: string }[] }[];
    const [p] = await pending();
    expect(p!.existing.map((s) => s.sourceId)).toEqual([existing]);
    // Même demandée par l'assistant, une nouvelle source attend le choix de l'utilisateur.
    for (const body of [{}, { sourceId: "inconnue" }]) {
      const blind = await owner.request("POST", `/api/proposals/${p!.id}/accept`, body);
      expect([blind.status, blind.json.error]).toEqual([409, "source_choice_required"]);
    }
    expect(await pending()).toHaveLength(1);
    const accepted = await owner.request("POST", `/api/proposals/${p!.id}/accept`, { sourceId: existing });
    expect(accepted.json.result).toMatchObject({ sourceId: existing, sourceCreated: false });
    const shown = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { id: string }) => e.id === event);
    expect(shown.citations.map((c: { sourceId: string }) => c.sourceId)).toEqual([existing]);
    expect((await owner.request("GET", "/api/sources")).json).toHaveLength(1);
  });

  it("donne les pistes de recherches et de corrections", async () => {
    const { jean, marie } = await family();
    const acte = (await owner.request("POST", "/api/sources", { title: "Acte de naissance - FICTIF Jean", kind: "civil", transcription: "Fils de Pierre Fictif et d'Anne Exemple" })).json.id as string;
    expect((await owner.request("POST", "/api/citations", { personId: jean, sourceId: acte })).status).toBe(200);
    const seule = (await owner.request("POST", "/api/sources", { title: "Recensement fictif", kind: "census" })).json.id as string;
    await owner.request("POST", `/api/persons/${jean}/relatives`, { relation: "partner", personId: marie, kind: "married" });

    const client = await connect(await token("read"));
    const leads = JSON.parse(textOf(await client.callTool({ name: "find_leads", arguments: {} })));
    expect(leads.research.withoutParents.items).toEqual([
      expect.objectContaining({ personId: jean, sourcesToRead: [{ id: acte, title: "Acte de naissance - FICTIF Jean" }] }),
    ]);
    expect(leads.research.couplesWithoutChildren.total).toBe(1);
    expect(leads.corrections.sourcesWithoutImage.items.map((s: { sourceId: string }) => s.sourceId)).toEqual([acte]);
    expect(leads.corrections.sourcesNotCited.items.map((s: { sourceId: string }) => s.sourceId)).toEqual([seule]);
    await client.close();
  });

  it("refuse sans jeton, avec un jeton retiré, ou avec une session du navigateur", async () => {
    expect((await t.app.inject({ method: "POST", url: "/api/mcp", headers: { "content-type": "application/json" }, payload: "{}" })).statusCode).toBe(401);
    expect((await owner.request("POST", "/api/mcp", {})).json.error).toBe("token_required");
    const created = (await owner.request("POST", "/api/tokens", { name: "Retiré", scope: "read" })).json as { id: string; token: string };
    await owner.request("DELETE", `/api/tokens/${created.id}`);
    await expect(connect(created.token)).rejects.toThrow();
  });

  it("propose une modification, que le propriétaire accepte ; rien ne change avant", async () => {
    const { jean } = await family();
    const client = await connect(await token("propose"));
    expect((await client.listTools()).tools.map((x) => x.name)).toContain("propose_change");
    const answer = await client.callTool({
      name: "propose_change",
      arguments: {
        operation: "create_event",
        fields: { personId: jean, type: "DEAT", date: "3 mai 1871", placeName: "Villefictive" },
        summary: "Ajouter le décès de Jean FICTIF le 3 mai 1871",
        reason: "Acte de décès fictif, cote 4 E 000, vue 12",
      },
    });
    expect(answer.isError).toBeFalsy();
    const before = (await owner.request("GET", `/api/persons/${jean}`)).json;
    expect(JSON.stringify(before)).not.toContain("1871");

    const list = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; summary: string; tokenName: string }[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ tokenName: "Essai propose", summary: "Ajouter le décès de Jean FICTIF le 3 mai 1871" });
    expect((await owner.request("POST", `/api/proposals/${list[0]!.id}/accept`, {})).status).toBe(200);
    const after = (await owner.request("GET", `/api/persons/${jean}`)).json;
    expect(JSON.stringify(after)).toContain("1871");
    expect((await owner.request("POST", `/api/proposals/${list[0]!.id}/accept`, {})).status).toBe(409);

    // L'IA voit le sort de sa proposition.
    const seen = JSON.parse(textOf(await client.callTool({ name: "list_proposals", arguments: {} })));
    expect(seen[0].status).toBe("accepted");
    await client.close();
  });

  it("liste le dossier d'import et propose de rattacher une image, rangée quand on accepte", async () => {
    const { jean } = await family();
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    mkdirSync(path.join(t.config.importDir, "AD30"), { recursive: true });
    const file = path.join(t.config.importDir, "AD30", "naissance_FICTIF_Jean.png");
    writeFileSync(file, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

    const client = await connect(await token("propose"));
    const listed = JSON.parse(textOf(await client.callTool({ name: "list_import_files", arguments: {} })));
    expect(listed.total).toBe(1);
    expect(listed.files[0]).toMatchObject({ path: "AD30/naissance_FICTIF_Jean.png", proposed: false, match: { status: "event", eventId: birth } });

    // Sans source ni événement, ou avec un chemin hors du dossier : refusé tout de suite.
    const missing = await client.callTool({
      name: "propose_change",
      arguments: { operation: "attach_media", targetId: birth, fields: { file: "AD30/naissance_FICTIF_Jean.png" }, summary: "Sans cible", reason: "Essai" },
    });
    expect(missing.isError).toBe(true);
    const outside = await client.callTool({
      name: "propose_change",
      arguments: { operation: "attach_media", fields: { file: "../stemma84.db", eventId: birth }, summary: "Hors du dossier", reason: "Essai" },
    });
    expect(textOf(outside)).toContain("import_path_invalid");

    const answer = await client.callTool({
      name: "propose_change",
      arguments: {
        operation: "attach_media",
        fields: { file: "AD30/naissance_FICTIF_Jean.png", eventId: birth },
        summary: "Rattacher l'acte de naissance de Jean FICTIF",
        reason: "Fichier naissance_FICTIF_Jean.png : nom et type d'acte de la personne, naissance sans source",
      },
    });
    expect(answer.isError).toBeFalsy();
    const again = JSON.parse(textOf(await client.callTool({ name: "list_import_files", arguments: {} })));
    expect(again.files[0].proposed).toBe(true);
    expect(existsSync(file)).toBe(true);

    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    const accepted = await owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {});
    expect(accepted.status).toBe(200);
    expect(accepted.json.result.sourceCreated).toBe(true);
    expect(existsSync(file)).toBe(false);
    expect(JSON.parse(textOf(await client.callTool({ name: "list_import_files", arguments: {} }))).total).toBe(0);
    await client.close();
  });

  it("rattache les images d'un même acte ensemble, contrôle leur ordre et propose de le corriger", async () => {
    const { jean } = await family();
    const birth = (await owner.request("GET", `/api/persons/${jean}`)).json.events.find((e: { type: string }) => e.type === "BIRT").id as string;
    const jpeg = (n: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, n]);
    writeFileSync(path.join(t.config.importDir, "naissance_0013.jpg"), jpeg(1));
    writeFileSync(path.join(t.config.importDir, "naissance_0014.jpg"), jpeg(2));
    const client = await connect(await token("propose"));

    // Les deux vues dans une seule proposition (données à l'envers : les noms disent l'ordre).
    const answer = await client.callTool({
      name: "propose_change",
      arguments: { operation: "attach_media", fields: { files: ["naissance_0014.jpg", "naissance_0013.jpg"], eventId: birth }, summary: "Rattacher les deux vues", reason: "Vues 13 et 14 (essai)" },
    });
    expect(answer.isError).toBeFalsy();
    expect(JSON.parse(textOf(await client.callTool({ name: "list_import_files", arguments: {} }))).files.every((f: { proposed: boolean }) => f.proposed)).toBe(true);
    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    const accepted = (await owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {})).json.result;
    expect(accepted.mediaIds).toHaveLength(2);
    const sourceId = accepted.sourceId as string;
    const source = JSON.parse(textOf(await client.callTool({ name: "get_source", arguments: { id: sourceId } })));
    expect(source.images.map((i: { originalName: string }) => i.originalName)).toEqual(["naissance_0013.jpg", "naissance_0014.jpg"]);
    expect(source.imageOrder).toBeNull();

    // Rangées à l'envers à la main : le contrôle le voit, la proposition le corrige.
    const [first, second] = source.images.map((i: { id: string }) => i.id);
    await owner.request("POST", `/api/sources/${sourceId}/images/order`, { mediaIds: [second, first] });
    const checks = JSON.parse(textOf(await client.callTool({ name: "check_image_order", arguments: {} })));
    expect(checks).toEqual([expect.objectContaining({ sourceId, expected: [first, second] })]);
    const fix = await client.callTool({
      name: "propose_change",
      arguments: { operation: "reorder_images", targetId: sourceId, fields: { mediaIds: [first, second] }, summary: "Vue 13 avant vue 14", reason: "Noms des fichiers (essai)" },
    });
    expect(fix.isError).toBeFalsy();
    const other = (await owner.request("POST", "/api/sources", { title: "Autre acte (fictif)" })).json.id as string;
    const move = await client.callTool({
      name: "propose_change",
      arguments: { operation: "move_image", targetId: second, fields: { sourceId: other }, summary: "Déplacer la vue 14", reason: "Essai" },
    });
    expect(move.isError).toBeFalsy();
    // Dans l'ordre où elles ont été faites (la liste les montre ainsi).
    for (const p of ((await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; operation: string }[]))
      expect([p.operation, (await owner.request("POST", `/api/proposals/${p.id}/accept`, {})).json]).toEqual([p.operation, expect.objectContaining({ ok: true })]);
    expect(JSON.parse(textOf(await client.callTool({ name: "check_image_order", arguments: {} })))).toEqual([]);
    expect((await owner.request("GET", `/api/sources/${other}`)).json.images.map((i: { id: string }) => i.id)).toEqual([second]);
    await client.close();
  });

  it("voit qu'une page porte deux actes et propose de la reprendre pour le second", async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 7]);
    const baptism = (await owner.request("POST", "/api/sources", { title: "Baptême (fictif)", callNumber: "GG 9", view: "12" })).json.id as string;
    const burial = (await owner.request("POST", "/api/sources", { title: "Sépulture (fictif)", callNumber: "GG 9", view: "12" })).json.id as string;
    const page = (await owner.request("POST", `/api/sources/${baptism}/images`, { data: `data:image/jpeg;base64,${jpeg.toString("base64")}`, fileName: "GG9_0012.jpg" })).json;
    const client = await connect(await token("propose"));
    const read = JSON.parse(textOf(await client.callTool({ name: "get_source", arguments: { id: burial } })));
    expect(read.pageSuggestions).toEqual([expect.objectContaining({ mediaId: page.mediaId, sourceId: baptism })]);
    const answer = await client.callTool({
      name: "propose_change",
      arguments: { operation: "reuse_image", targetId: burial, fields: { mediaId: page.mediaId }, summary: "Même page", reason: "GG 9, vue 12 : la sépulture suit le baptême (essai)" },
    });
    expect(answer.isError).toBeFalsy();
    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    expect((await owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {})).status).toBe(200);
    const after = JSON.parse(textOf(await client.callTool({ name: "get_source", arguments: { id: burial } })));
    expect(after.images[0].otherActs).toEqual([{ sourceId: baptism, title: "Baptême (fictif)" }]);
    expect(after.pageSuggestions).toEqual([]);

    // Puis la retire de la sépulture : le baptême garde la sienne.
    const copy = after.images[0].id as string;
    const remove = (targetId: string, fields = {}) =>
      client.callTool({ name: "propose_change", arguments: { operation: "remove_image", targetId, fields, summary: "Retirer la page", reason: "Essai" } });
    expect(textOf(await remove("inconnue"))).toContain("image_not_found");
    expect(textOf(await remove(copy, { eraseFile: true }))).toContain("champ(s) inconnu(s)");
    expect((await remove(copy)).isError).toBeFalsy();
    const [removal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; act: unknown }[];
    expect(removal!.act).toMatchObject({ id: burial, firstImageId: copy });
    const preview = (await owner.request("POST", `/api/proposals/${removal!.id}/preview`, {})).json;
    expect(preview.changes).toEqual([expect.objectContaining({ table: "media", id: copy, kind: "delete" })]);
    expect((await owner.request("GET", `/api/sources/${burial}`)).json.images).toHaveLength(1);
    expect((await owner.request("POST", `/api/proposals/${removal!.id}/accept`, {})).status).toBe(200);
    expect((await owner.request("GET", `/api/sources/${burial}`)).json.images).toEqual([]);
    expect((await owner.request("GET", `/api/sources/${baptism}`)).json.images.map((i: { id: string }) => i.id)).toEqual([page.mediaId]);
    await client.close();
  });

  it("supprime un acte en double après deux confirmations, jamais s'il contient quelque chose", async () => {
    const { jean } = await family();
    const event = (await owner.request("POST", "/api/events", { personId: jean, type: "BAPM", date: "13 mars 1825" })).json.id as string;
    const make = async (title: string, more = {}) => (await owner.request("POST", "/api/sources", { title, callNumber: "GG 1", view: "12", ...more })).json.id as string;
    const keep = await make("Acte de baptême de Jean FICTIF");
    const citation = (await owner.request("POST", "/api/citations", { eventId: event, sourceId: keep })).json.id as string;
    expect(citation).toBeTruthy();
    const empty = await make("Acte de baptême - FICTIF Jean");
    const client = await connect(await token("propose"));
    const propose = (targetId: string, fields: Record<string, unknown>) =>
      client.callTool({ name: "propose_change", arguments: { operation: "delete_source", targetId, fields, summary: "Supprimer le doublon", reason: "Même cote, même vue (essai)" } });

    // Refus dès l'envoi.
    expect(textOf(await propose(empty, {}))).toContain("keepSourceId");
    expect(textOf(await propose("inconnue", { keepSourceId: keep }))).toContain("source_not_found");
    expect(textOf(await propose(empty, { keepSourceId: "inconnue" }))).toContain("keep_source_not_found");
    expect(textOf(await propose(empty, { keepSourceId: empty }))).toContain("same_source");
    const cited = textOf(await propose(keep, { keepSourceId: empty }));
    expect(cited).toContain("source_not_empty");
    expect(cited).toContain('"citations":1');
    for (const content of [{ transcription: "L'an mil huit cent" }, { notes: "À relire" }]) {
      expect(textOf(await propose(await make("Acte rempli", content), { keepSourceId: keep }))).toContain("source_not_empty");
    }
    // L'assistant sait laquelle est la plus récente, et d'où elle vient.
    const read = JSON.parse(textOf(await client.callTool({ name: "get_source", arguments: { id: empty } })));
    expect(read.origin).toBe("app");
    expect(Date.parse(read.createdAt)).toBeGreaterThan(0);

    expect((await propose(empty, { keepSourceId: keep })).isError).toBeFalsy();
    const pending = async () => (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; act: { id: string } }[];
    const [first] = await pending();
    expect(first!.act.id).toBe(empty);

    const before = (await owner.request("GET", `/api/sources/${keep}`)).json;
    // Une seule confirmation (ou un lot) ne supprime rien.
    const once = await owner.request("POST", `/api/proposals/${first!.id}/accept`, {});
    expect([once.status, once.json.error]).toEqual([409, "confirmation_required"]);
    expect(await pending()).toHaveLength(1);
    const compare = (await owner.request("GET", `/api/proposals/${first!.id}/duplicate`)).json;
    expect(compare).toMatchObject({ refusal: null, remove: { id: empty, citations: [], images: 0 }, keep: { id: keep, callNumber: "GG 1", citations: [{ eventType: "BAPM", people: ["FICTIF Jean"] }] } });
    // Un jeton d'assistant ne peut ni comparer ni confirmer.
    const bearer = { authorization: `Bearer ${await token("propose")}` };
    const byToken = await t.app.inject({ method: "POST", url: `/api/proposals/${first!.id}/accept`, headers: bearer, payload: { confirmed: true } });
    expect(byToken.statusCode).toBeGreaterThanOrEqual(401);

    // Remplie entre-temps : refusée à la seconde confirmation, et gardée.
    await owner.request("PATCH", `/api/sources/${empty}`, { notes: "Ajoutée depuis" });
    const filled = await owner.request("POST", `/api/proposals/${first!.id}/accept`, { confirmed: true });
    expect([filled.status, filled.json.error]).toEqual([422, "source_not_empty"]);
    expect((await owner.request("GET", `/api/proposals/${first!.id}/duplicate`)).json.refusal).toMatchObject({ error: "source_not_empty", remaining: { notes: true } });
    expect((await owner.request("GET", `/api/sources/${empty}`)).status).toBe(200);
    await owner.request("PATCH", `/api/sources/${empty}`, { notes: "" });

    expect((await owner.request("POST", `/api/proposals/${first!.id}/accept`, { confirmed: true })).status).toBe(200);
    expect((await owner.request("GET", `/api/sources/${empty}`)).status).toBe(404);
    expect((await owner.request("GET", `/api/sources/${keep}`)).json).toEqual(before);
    // Dans l'historique, au nom de l'IA, et annulable.
    const [revision] = (await owner.request("GET", "/api/revisions")).json.revisions as { id: string; kind: string }[];
    expect(revision!.kind).toBe("proposal");
    expect((await owner.request("POST", `/api/revisions/${revision!.id}/undo`, {})).status).toBe(200);
    expect((await owner.request("GET", `/api/sources/${empty}`)).status).toBe(200);
    await client.close();
  });

  it("propose de supprimer un foyer en double, que l'utilisateur confirme, puis sa source", async () => {
    const entry = (callNumber: string) => ({ date: "1891", place: { placeName: "Villeneuve-Exemple", placeDepartment: "30", placeDetail: "Le Mas" }, source: { new: { callNumber } }, members: [{ key: "a", given: "Rose", surname: "Essai", sex: "F", age: "20 ans", relation: "domestique" }] });
    const enter = async (callNumber: string) => {
      const e = entry(callNumber);
      const { fingerprint } = (await owner.request("POST", "/api/census/preview", e)).json;
      return (await owner.request("POST", "/api/census", { ...e, fingerprint })).json as { householdId: string; sourceId: string };
    };
    const [keep, twin] = [await enter("10 M 5"), await enter("10 M 5 bis")];
    for (const c of t.store.realDb.prepare("SELECT id FROM citations WHERE source_id = ? AND deleted_at IS NULL").all(twin.sourceId)) await owner.request("DELETE", `/api/citations/${c.id}`);
    const client = await connect(await token("propose"));
    const propose = (operation: string, targetId: string, fields = {}) => client.callTool({ name: "propose_change", arguments: { operation, targetId, fields, summary: "Supprimer le doublon", reason: "Même page (essai)" } });
    const alive = () => t.store.realDb.prepare("SELECT 1 FROM census_households WHERE id = ? AND deleted_at IS NULL").get(twin.householdId) !== undefined;

    // La source d'abord : refusée, en disant quoi proposer avant.
    const early = textOf(await propose("delete_source", twin.sourceId, { keepSourceId: keep.sourceId }));
    for (const said of ["source_not_empty", "delete_household", twin.householdId]) expect(early).toContain(said);
    expect(textOf(await propose("delete_household", "inconnu"))).toContain("household_not_found");
    expect(textOf(await propose("delete_household", twin.householdId, { keepSourceId: keep.sourceId }))).toContain("champ(s) inconnu(s)");

    // Le même droit que les autres propositions : rien avec un jeton de lecture, et jamais de suppression directe.
    const payload = { operation: "delete_household", method: "DELETE", path: `/api/census/${twin.householdId}`, body: {}, summary: "Essai", reason: "Essai" };
    const read = { authorization: `Bearer ${await token("read")}` };
    expect((await t.app.inject({ method: "POST", url: "/api/proposals", headers: read, payload })).statusCode).toBe(403);
    for (const scope of ["read", "propose"] as const)
      expect((await t.app.inject({ method: "DELETE", url: `/api/census/${twin.householdId}`, headers: { authorization: `Bearer ${await token(scope)}` } })).statusCode).toBe(403);
    expect(alive()).toBe(true);

    expect((await propose("delete_household", `h:${twin.householdId}`)).isError).toBeFalsy();
    const [p] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; act: { id: string } }[];
    expect(p!.act.id).toBe(twin.sourceId);
    const once = await owner.request("POST", `/api/proposals/${p!.id}/accept`, {});
    expect([once.status, once.json.error, alive()]).toEqual([409, "confirmation_required", true]);
    expect((await owner.request("POST", `/api/proposals/${p!.id}/accept`, { confirmed: true })).status).toBe(200);
    expect(alive()).toBe(false);
    const [revision] = (await owner.request("GET", "/api/revisions")).json.revisions as { kind: string }[];
    expect(revision!.kind).toBe("proposal");
    expect((await propose("delete_source", twin.sourceId, { keepSourceId: keep.sourceId })).isError).toBeFalsy();
    await client.close();
  });

  it("dépose une image dans le dossier d'import, en morceaux, puis la rattache après accord", async () => {
    const image = Buffer.from(jpeg.encode({ width: 300, height: 200, data: Buffer.alloc(300 * 200 * 4, 180) }, 80).data);
    const sha256 = createHash("sha256").update(image).digest("hex");
    const third = Math.ceil(image.length / 3);
    const piece = (n: number) => image.subarray((n - 1) * third, n * third).toString("base64");
    const reader = await connect(await token("read"));
    expect((await reader.listTools()).tools.some((x) => x.name === "upload_import_file")).toBe(false);
    await reader.close();
    const client = await connect(await token("propose"));
    const send = (args: Record<string, unknown>) => client.callTool({ name: "upload_import_file", arguments: args });
    const fileName = "GG9_0012_naissance_DUPONT_Jean.png";

    const begun = JSON.parse(textOf(await send({ fileName, content: piece(1), part: 1, parts: 3, size: image.length, sha256 })));
    expect(begun).toMatchObject({ received: 1, parts: 3 });
    const { uploadId } = begun;
    // Rien dans la liste tant que le fichier n'est pas entier.
    expect(JSON.parse(textOf(await client.callTool({ name: "list_import_files", arguments: {} }))).total).toBe(0);
    const early = await send({ fileName, content: piece(3), part: 3, parts: 3, uploadId });
    expect(early.isError).toBe(true);
    expect(textOf(early)).toContain("upload_part_missing");
    const done = JSON.parse(textOf(await send({ fileName, content: piece(2), part: 2, parts: 3, uploadId })));
    // L'extension suit le contenu.
    expect(done).toMatchObject({ file: "GG9_0012_naissance_DUPONT_Jean.jpg", size: image.length, alreadyThere: false });
    expect(done.match).toBeTruthy();
    expect(readFileSync(path.join(t.config.importDir, done.file)).equals(image)).toBe(true);
    expect((await client.callTool({ name: "view_image", arguments: { importFile: done.file } })).isError).toBeFalsy();

    // Le même fichier : pas de copie. Un autre du même nom : un numéro, rien n'est écrasé.
    const whole = (data: Buffer, name: string, hash = createHash("sha256").update(data).digest("hex")) => send({ fileName: name, content: data.toString("base64"), sha256: hash });
    expect(JSON.parse(textOf(await whole(image, done.file)))).toMatchObject({ file: done.file, alreadyThere: true });
    const other = Buffer.from(jpeg.encode({ width: 30, height: 20, data: Buffer.alloc(30 * 20 * 4, 90) }, 80).data);
    expect(JSON.parse(textOf(await whole(other, done.file))).file).toBe("GG9_0012_naissance_DUPONT_Jean_2.jpg");

    const refused = async (answer: Promise<unknown>, code: string) => {
      const a = (await answer) as { isError?: boolean };
      expect(a.isError).toBe(true);
      expect(textOf(a as never)).toContain(code);
    };
    await refused(whole(image, "../ailleurs.jpg"), "file_name_invalid");
    await refused(whole(image, "a\\b.jpg"), "file_name_invalid");
    await refused(whole(image, "x.jpg", "0".repeat(64)), "upload_hash_mismatch");
    await refused(whole(Buffer.from("<html>pas une image</html>"), "x.jpg"), "not_document");
    await refused(send({ fileName: "x.jpg", content: "pas du base64 !", sha256 }), "upload_not_base64");
    await refused(send({ fileName: "x.jpg", content: piece(1) }), "upload_hash_required");
    await refused(send({ fileName: "x.jpg", content: piece(2), part: 2, parts: 3, uploadId: "../../data" }), "upload_unknown");
    await refused(send({ fileName: "x.jpg", content: piece(1), part: 1, parts: 3, sha256 }), "upload_size_required");

    // Une image lourde : rien n'est reçu tant que l'utilisateur, prévenu du coût, n'a pas accepté.
    const heavy = { fileName: "lourd.jpg", content: piece(1), part: 1, parts: 300, size: 500 * 1024, sha256 };
    const warned = await send(heavy);
    expect(warned.isError).toBe(true);
    expect(textOf(warned)).toContain("upload_costly");
    expect(textOf(warned)).toContain('"estimatedTokens":342000');
    expect(JSON.parse(textOf(await send({ ...heavy, costAccepted: true })))).toMatchObject({ received: 1, parts: 300 });

    const source = (await owner.request("POST", "/api/sources", { title: "Naissance (fictif)", callNumber: "GG 9", view: "12" })).json.id as string;
    const proposal = JSON.parse(textOf(await client.callTool({ name: "propose_change", arguments: { operation: "attach_media", fields: { file: done.file, sourceId: source }, summary: "Rattacher l'image", reason: "GG 9, vue 12" } })));
    expect((await owner.request("POST", `/api/proposals/${proposal.proposal}/accept`, {})).status).toBe(200);
    expect((await owner.request("GET", `/api/sources/${source}`)).json.images).toHaveLength(1);
    await client.close();
  });

  it("refuse un dépôt avec un jeton en lecture seule, un fichier trop gros, et oublie les envois abandonnés", async () => {
    const read = await token("read");
    const r = await t.app.inject({ method: "POST", url: "/api/media/import/upload", headers: { authorization: `Bearer ${read}` }, payload: { fileName: "a.jpg", content: "AAAA", sha256: "0".repeat(64) } });
    expect(r.statusCode).toBe(403);
    const dir = t.config.importDir;
    const isImage = () => ({ ext: "jpg" });
    const part = (n: number, uploadId?: string, user = "u1", now?: number) => receivePart(dir, user, { fileName: "a.jpg", content: Buffer.alloc(600, n).toString("base64"), part: n, parts: 3, uploadId, size: 1000, sha256: "0".repeat(64) }, 5000, isImage, now) as { uploadId: string };
    const first = part(1).uploadId;
    expect(() => part(2, first, "u2")).toThrow("upload_unknown");
    expect(() => part(2, first)).toThrow("upload_size_mismatch");
    expect(() => part(2, first)).toThrow("upload_unknown");
    const late = part(1).uploadId;
    expect(() => part(2, late, "u1", Date.now() + 61 * 60 * 1000)).toThrow("upload_unknown");
  });

  it("liste les images de l'arbre et du dossier d'import, et les ouvre pour les lire", async () => {
    const width = 2400, height = 1600;
    const pixels = Buffer.alloc(width * height * 4, 255);
    const page = Buffer.from(jpeg.encode({ width, height, data: pixels }, 80).data);
    const source = (await owner.request("POST", "/api/sources", { title: "Baptême (fictif)", callNumber: "GG 9", view: "12" })).json.id as string;
    const stored = (await owner.request("POST", `/api/sources/${source}/images`, { data: `data:image/jpeg;base64,${page.toString("base64")}`, fileName: "GG9_0012.jpg" })).json;
    writeFileSync(path.join(t.config.importDir, "vue_0013.jpg"), page);
    const client = await connect(await token("read"));

    const list = JSON.parse(textOf(await client.callTool({ name: "list_media", arguments: { query: "bapteme", untranscribed: true } })));
    expect(list.total).toBe(1);
    expect(list.items[0]).toMatchObject({ id: stored.mediaId, fileName: "GG9_0012.jpg", source: { id: source } });
    expect(list.items[0].storedName).toMatch(/\.jpg$/);

    const whole = (await client.callTool({ name: "view_image", arguments: { mediaId: stored.mediaId } })) as { content: { type: string; text?: string; data?: string; mimeType?: string }[] };
    expect(whole.content[0]!.text).toContain("2400 × 1600");
    expect(whole.content[1]).toMatchObject({ type: "image", mimeType: "image/jpeg" });
    const decoded = jpeg.decode(Buffer.from(whole.content[1]!.data!, "base64"));
    expect([decoded.width, decoded.height]).toEqual([1568, 1045]);

    const part = (await client.callTool({ name: "view_image", arguments: { mediaId: stored.mediaId, region: { left: 0, top: 0.5, width: 0.5, height: 0.25 } } })) as typeof whole;
    expect(jpeg.decode(Buffer.from(part.content[1]!.data!, "base64")).width).toBe(1200);
    const imported = (await client.callTool({ name: "view_image", arguments: { importFile: "vue_0013.jpg", enhance: true } })) as typeof whole;
    expect(imported.content[1]).toMatchObject({ type: "image" });

    expect((await client.callTool({ name: "view_image", arguments: {} })).isError).toBe(true);
    expect((await client.callTool({ name: "view_image", arguments: { mediaId: "inconnue" } })).isError).toBe(true);
    await client.close();
  });

  it("n'applique jamais deux fois une proposition acceptée deux fois en même temps", async () => {
    const client = await connect(await token("propose"));
    await client.callTool({
      name: "propose_change",
      arguments: { operation: "create_person", fields: { given: "Louis", surname: "Fictif", sex: "M" }, summary: "Ajouter Louis FICTIF", reason: "Essai" },
    });
    await client.close();
    const [proposal] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    const both = await Promise.all([1, 2].map(() => owner.request("POST", `/api/proposals/${proposal!.id}/accept`, {})));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const people = (await owner.request("GET", "/api/persons")).json as { given: string }[];
    expect(people.filter((p) => p.given === "Louis")).toHaveLength(1);
  });

  it("purge l'historique des propositions décidées, sans toucher à l'arbre ni aux propositions en attente", async () => {
    const proposeToken = await token("propose");
    const client = await connect(proposeToken);
    for (const given of ["Anne", "Paul", "Rose"])
      await client.callTool({ name: "propose_change", arguments: { operation: "create_person", fields: { given, surname: "Fictif", sex: "U" }, summary: `Ajouter ${given}`, reason: "Essai" } });
    await client.close();
    const [anne, paul, rose] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string }[];
    await owner.request("POST", `/api/proposals/${anne!.id}/accept`, {});
    await owner.request("POST", `/api/proposals/${paul!.id}/reject`, {});

    // Une en attente ne se supprime pas ; un jeton ne purge pas.
    expect((await owner.request("DELETE", `/api/proposals/${rose!.id}`, {})).status).toBe(404);
    const viaToken = await t.app.inject({ method: "POST", url: "/api/proposals/purge", headers: { authorization: `Bearer ${proposeToken}`, "content-type": "application/json" }, payload: "{}" });
    expect(viaToken.statusCode).toBeGreaterThanOrEqual(400);
    expect((await owner.request("POST", "/api/proposals/purge", { statuses: ["pending"] })).status).toBe(400);

    expect((await owner.request("POST", "/api/proposals/purge", { dryRun: true })).json.count).toBe(2);
    expect((await owner.request("POST", "/api/proposals/purge", { olderThanDays: 30 })).json.count).toBe(0);
    expect((await owner.request("DELETE", `/api/proposals/${paul!.id}`, {})).status).toBe(200);
    expect((await owner.request("POST", "/api/proposals/purge", {})).json.count).toBe(1);
    expect(((await owner.request("GET", "/api/proposals")).json as { id: string }[]).map((p) => p.id)).toEqual([rose!.id]);
    // Ce que la proposition acceptée a créé reste dans l'arbre.
    expect(((await owner.request("GET", "/api/persons")).json as { given: string }[]).some((p) => p.given === "Anne")).toBe(true);
  });

  it("une proposition refusée par l'API reste à corriger ; une proposition se refuse", async () => {
    const { jean, marie } = await family();
    const client = await connect(await token("propose"));
    // Date illisible : l'API la refusera à l'acceptation.
    await client.callTool({
      name: "propose_change",
      arguments: { operation: "update_person", targetId: marie, fields: { occupation: "Tisserande" }, summary: "Métier de Marie", reason: "Recensement fictif" },
    });
    await client.callTool({
      name: "propose_change",
      arguments: { operation: "create_event", fields: { personId: jean, type: "BURI", date: "n'importe quoi" }, summary: "Inhumation", reason: "Essai" },
    });
    const missingTarget = await client.callTool({ name: "propose_change", arguments: { operation: "update_person", fields: {}, summary: "Sans cible", reason: "Essai" } });
    expect(missingTarget.isError).toBe(true);
    const [job, burial] = (await owner.request("GET", "/api/proposals?status=pending")).json as { id: string; operation: string }[];
    expect(burial!.operation).toBe("create_event");
    const failed = await owner.request("POST", `/api/proposals/${burial!.id}/accept`, {});
    expect(failed.json.error).toBe("date_unreadable");
    expect(((await owner.request("GET", "/api/proposals?status=failed")).json as unknown[]).length).toBe(1);
    expect((await owner.request("POST", `/api/proposals/${job!.id}/reject`, {})).status).toBe(200);
    expect(JSON.stringify((await owner.request("GET", `/api/persons/${marie}`)).json)).not.toContain("Tisserande");
    await client.close();
  });

  it("un jeton ne peut ni écrire directement, ni proposer hors des opérations prévues", async () => {
    const { jean } = await family();
    const propose = await token("propose");
    const read = await token("read");
    const call = (tk: string, method: "POST" | "PATCH" | "DELETE", url: string, payload: unknown) =>
      t.app.inject({ method, url, headers: { authorization: `Bearer ${tk}`, "content-type": "application/json" }, payload: JSON.stringify(payload) });
    expect((await call(propose, "PATCH", `/api/persons/${jean}`, { sex: "F" })).statusCode).toBe(403);
    expect((await call(propose, "DELETE", `/api/persons/${jean}`, {})).statusCode).toBe(403);
    expect((await call(read, "POST", "/api/proposals", {})).statusCode).toBe(403);
    const bad = (path: string, method = "POST", operation = "create_event") =>
      call(propose, "POST", "/api/proposals", { operation, method, path, body: {}, summary: "Essai", reason: "Essai" });
    expect((await bad("/api/backups/restore")).statusCode).toBe(400);
    expect((await bad("/api/accounts", "POST", "create_person")).statusCode).toBe(400);
    expect((await bad(`/api/persons/${jean}`, "DELETE", "update_person")).statusCode).toBe(400);
    expect((await bad(`/api/persons/${jean}/../../accounts`, "PATCH", "update_person")).statusCode).toBe(400);
    expect((await bad("/api/events")).statusCode).toBe(200);
    // Les propositions ne s'acceptent pas avec un jeton.
    const id = ((await owner.request("GET", "/api/proposals")).json as { id: string }[])[0]!.id;
    expect((await call(propose, "POST", `/api/proposals/${id}/accept`, {})).statusCode).toBe(403);
  });
});
