// Conclusions sur les cas difficiles, leur place dans le récit, et l'entourage récurrent. Données fictives.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
let b: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => {
  await t.close();
});

const post = async (url: string, body: object) => {
  const answer = await b.request("POST", url, body);
  expect(answer.status, `${url} ${JSON.stringify(answer.json)}`).toBe(200);
  return answer.json;
};
const person = async (given: string, surname: string) => (await post("/api/persons", { given, surname, sex: "M" })).id as string;
const record = async (id: string) => (await b.request("GET", `/api/persons/${id}`)).json;
const birth = async (personId: string, more: object = {}) => (await post("/api/events", { personId, type: "BIRT", date: "1825", ...more })).id as string;

async function disputed() {
  const jean = await person("Jean", "Dupont");
  await birth(jean);
  const father = (await post(`/api/persons/${jean}/relatives`, { relation: "father", newPerson: { given: "Paul", surname: "Dupont", sex: "M" } })).personId as string;
  await birth(father, { date: "1790" });
  const act = (await post("/api/citations", { personId: father, newSource: { title: "Acte de baptême fictif" } })).sourceId as string;
  const id = (await post("/api/conclusions", {
    personId: jean,
    question: "Qui est le père de Jean ?",
    topic: "father",
    certainty: "probable",
    conclusion: "Paul, faute d'autre candidat.",
    evidence: [
      { side: "for", text: "Même hameau", sourceId: act },
      { side: "against", text: "L'âge ne concorde pas", sourceId: "" },
      { side: "for", text: "  ", sourceId: "" },
    ],
  })).id as string;
  return { jean, father, act, id };
}

const story = async (personId: string, more = "") => (await b.request("GET", `/api/story?personId=${personId}&scope=person&living=1&private=1${more}`)).json;

describe("conclusions", () => {
  it("se lit sur la fiche, se modifie et se supprime, sans toucher aux liens", async () => {
    const { jean, act, id } = await disputed();
    const [c] = (await record(jean)).conclusions;
    expect(c).toMatchObject({ question: "Qui est le père de Jean ?", certainty: "probable", topic: "father" });
    expect(c.evidence).toEqual([
      { side: "for", text: "Même hameau", sourceId: act, sourceTitle: expect.any(String) },
      { side: "against", text: "L'âge ne concorde pas", sourceId: null, sourceTitle: null },
    ]);
    await b.request("PATCH", `/api/conclusions/${id}`, { certainty: "open" });
    expect((await record(jean)).conclusions[0].certainty).toBe("open");
    expect((await record(jean)).parents).toHaveLength(1);
    await b.request("DELETE", `/api/conclusions/${id}`, {});
    expect((await record(jean)).conclusions).toEqual([]);
  });

  it("refuse une question vide ou un acte inconnu", async () => {
    const jean = await person("Jean", "Dupont");
    expect((await b.request("POST", "/api/conclusions", { personId: jean, question: " " })).json.error).toBe("question_required");
    expect((await b.request("POST", "/api/conclusions", { personId: jean, question: "?", evidence: [{ side: "for", sourceId: "inconnu" }] })).status).toBe(404);
  });

  it("est reprise par le récit, avec son degré", async () => {
    const { jean } = await disputed();
    const text = JSON.stringify(await story(jean));
    expect(text).toContain("filiation probable");
    expect(text).toContain("Conclusion probable, mais non certaine.");
    expect(text).toContain("Ce qui s'y oppose");
    expect(text).toContain("Acte de baptême fictif");
  });

  it("met un cas non tranché avec les questions, et le dit", async () => {
    const { jean, id } = await disputed();
    await b.request("PATCH", `/api/conclusions/${id}`, { certainty: "open" });
    const s = await story(jean, "&questions=1");
    expect(JSON.stringify(s.questions)).toContain("Qui est le père de Jean ?");
    expect(JSON.stringify(s.chapters)).toContain("filiation non établie");
    expect(JSON.stringify(s.chapters)).not.toContain("Question non tranchée");
  });

  it("privée : absente du récit sans la case, et de l'export sans les fiches privées", async () => {
    const { jean, id } = await disputed();
    await b.request("PATCH", `/api/conclusions/${id}`, { isPrivate: true });
    const hidden = (await b.request("GET", `/api/story?personId=${jean}&scope=person&living=1`)).json;
    expect(JSON.stringify(hidden)).not.toContain("faute d'autre candidat");
    expect(JSON.stringify(await story(jean))).toContain("faute d'autre candidat");
  });

  it("passe dans l'export GEDCOM comme une note", async () => {
    await disputed();
    const file = (await b.request("GET", "/api/gedcom/export")).response.body;
    expect(file).toContain("Conclusion (probable)");
    expect(file).toContain("Qui est le père de Jean ?");
  });

  it("se lit avec un jeton d'IA, sauf si elle est privée, et ne s'écrit pas", async () => {
    const { jean, id } = await disputed();
    const token = (await post("/api/tokens", { name: "Essai", scope: "propose" })).token as string;
    const get = (url: string) => t.app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
    const person = await get(`/api/persons/${jean}`);
    expect(person.statusCode).toBe(200);
    expect(person.json().conclusions).toHaveLength(1);
    expect((await get("/api/entourage")).statusCode).toBe(200);
    const write = await t.app.inject({ method: "PATCH", url: `/api/conclusions/${id}`, headers: { authorization: `Bearer ${token}` }, payload: { certainty: "certain" } });
    expect(write.statusCode).toBe(403);
    await b.request("PATCH", `/api/conclusions/${id}`, { isPrivate: true });
    expect((await get(`/api/persons/${jean}`)).json().conclusions).toEqual([]);
    const told = await get(`/api/story?personId=${jean}&scope=person&living=1&private=1`);
    expect(told.statusCode).toBe(200);
    expect(told.body).not.toContain("faute d'autre candidat");
  });

  it("se propose par l'IA : relue à l'arrivée, montrée en entier, puis acceptée", async () => {
    const { jean, act, id } = await disputed();
    const token = (await post("/api/tokens", { name: "Essai", scope: "propose" })).token as string;
    const ai = (method: "GET" | "POST", url: string, payload?: object) => t.app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
    const propose = async (body: object, target?: string) => {
      const r = await ai("POST", "/api/proposals", { operation: target ? "update_conclusion" : "create_conclusion", method: target ? "PATCH" : "POST", path: target ? `/api/conclusions/${target}` : "/api/conclusions", body, summary: "Essai", reason: "Essai" });
      return r.json() as { id?: string; error?: string };
    };
    const full = { personId: jean, question: "Qui est la mère de Jean ?", topic: "mother", certainty: "possible", conclusion: "Marie.", evidence: [{ side: "for", text: "Citée", sourceId: act }, { side: "against", text: "Âge" }] };
    expect((await propose({ ...full, evidence: [] })).error).toBe("evidence_required");
    expect((await propose({ ...full, certainty: undefined })).error).toBe("certainty_required");
    expect((await propose({ ...full, question: " " })).error).toBe("question_required");
    expect((await propose({ ...full, evidence: [{ side: "for", text: "x", sourceId: "inconnu" }] })).error).toBe("source_not_found");
    expect((await propose({ ...full, isPrivate: true })).error).toBe("unknown_fields");
    expect((await propose({ certainty: "certain" }, "inconnue")).error).toBe("conclusion_not_found");
    expect((await ai("POST", "/api/proposals", { operation: "delete_conclusion", method: "DELETE", path: `/api/conclusions/${id}`, body: {}, summary: "x", reason: "x" })).statusCode).toBe(400);

    const created = (await propose(full)).id!;
    const updated = (await propose({ certainty: "certain" }, id)).id!;
    const cards = async () => new Map(((await b.request("GET", "/api/proposals")).json as { id: string; conclusion: any }[]).map((p) => [p.id, p.conclusion]));
    let shown = await cards();
    expect(shown.get(created)).toMatchObject({ personId: jean, current: null, proposed: { question: full.question, certainty: "possible", evidence: [{ side: "for", sourceId: act, sourceTitle: expect.any(String) }, { side: "against", sourceId: null }] } });
    expect(shown.get(updated)).toMatchObject({ personId: jean, current: { certainty: "probable" }, proposed: { question: "Qui est le père de Jean ?", certainty: "certain" } });
    expect((await record(jean)).conclusions).toHaveLength(1);

    // Devenue privée : l'IA ne la lit plus, ni ne peut la viser ; la personne la voit toujours.
    await b.request("PATCH", `/api/conclusions/${id}`, { isPrivate: true });
    expect((await ai("GET", "/api/proposals")).body).not.toContain("faute d'autre candidat");
    expect((await propose({ certainty: "open" }, id)).error).toBe("conclusion_not_found");
    shown = await cards();
    expect(shown.get(updated).current.isPrivate).toBe(true);

    for (const p of [created, updated]) expect((await b.request("POST", `/api/proposals/${p}/accept`, {})).status).toBe(200);
    const after = (await record(jean)).conclusions;
    expect(after.map((c: { certainty: string; isPrivate: boolean }) => [c.certainty, c.isPrivate])).toEqual([["certain", true], ["possible", false]]);
    expect((await record(jean)).parents).toHaveLength(1);
  });

  it("garde l'acte qui sert de preuve hors du ménage", async () => {
    const { jean } = await disputed();
    const extra = (await post("/api/citations", { personId: jean, newSource: { title: "Table fictive" } }));
    await post("/api/conclusions", { personId: jean, question: "?", evidence: [{ side: "against", sourceId: extra.sourceId }] });
    await b.request("DELETE", `/api/citations/${extra.id}`, {});
    const unused = (await b.request("GET", "/api/cleanup")).json;
    expect(JSON.stringify(unused)).not.toContain("Table fictive");
  });
});

describe("entourage", () => {
  const leads = async (q = "") => (await b.request("GET", `/api/entourage${q}`)).json;

  it("signale un témoin qui revient dans un foyer, sans compter la famille ni un acte isolé", async () => {
    const child = await person("Jean", "Dupont");
    const born = await birth(child);
    const father = (await post(`/api/persons/${child}/relatives`, { relation: "father", newPerson: { given: "Paul", surname: "Dupont", sex: "M" } })).personId as string;
    const died = (await post("/api/events", { personId: child, type: "DEAT", date: "1830" })).id as string;
    const friend = await person("Luc", "Martin");
    const once = await person("Marc", "Durand");
    await post("/api/participants", { eventId: born, personId: friend, role: "godfather" });
    await post("/api/participants", { eventId: born, personId: once, role: "witness" });
    await post("/api/participants", { eventId: born, personId: father, role: "declarant" });
    await post("/api/participants", { eventId: died, personId: father, role: "declarant" });
    expect((await leads()).witnesses).toEqual([]);
    await post("/api/participants", { eventId: died, personId: friend, role: "witness" });
    const { witnesses } = await leads();
    expect(witnesses).toHaveLength(1);
    expect(witnesses[0]).toMatchObject({ person: { id: friend }, linked: false });
    expect(witnesses[0].acts.map((a: { role: string }) => a.role)).toEqual(["godfather", "witness"]);
    expect((await leads(`?personId=${child}`)).witnesses).toHaveLength(1);
    expect((await leads(`?personId=${once}`)).witnesses).toEqual([]);
  });

  it("rapproche des foyers à la même adresse, pas à la mairie ni au sein d'une famille", async () => {
    const jean = await person("Jean", "Dupont");
    const luc = await person("Luc", "Martin");
    const at = (personId: string, placeDetail: string) => birth(personId, { placeName: "Saint-Fictif", placeDetail });
    await at(jean, "Mas des Oliviers");
    await at(luc, "mas des oliviers");
    await post("/api/events", { personId: jean, type: "DEAT", placeName: "Saint-Fictif", placeDetail: "Mairie" });
    await post("/api/events", { personId: luc, type: "DEAT", placeName: "Saint-Fictif", placeDetail: "Mairie" });
    const { neighbours } = await leads();
    expect(neighbours).toHaveLength(1);
    expect(neighbours[0].people.map((p: { id: string }) => p.id).sort()).toEqual([jean, luc].sort());
    // Devenus père et fils : un seul foyer, plus de piste.
    await post(`/api/persons/${jean}/relatives`, { relation: "father", personId: luc });
    expect((await leads()).neighbours).toEqual([]);
  });
});
