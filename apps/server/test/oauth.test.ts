// Connexion d'un connecteur par OAuth (routes/oauth.ts), jouée avec le client
// MCP officiel : il découvre le serveur, s'inscrit, obtient l'accord du
// propriétaire, puis utilise et renouvelle ses jetons. Arbre fictif.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  UnauthorizedError,
  refreshAuthorization,
  type OAuthClientProvider,
} from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { createHash } from "node:crypto";
import { browser, testServer } from "./helpers.ts";

const OWNER = {
  username: "proprietaire",
  displayName: "Propriétaire",
  password: "cheval agrafe batterie",
};
const SITE = "https://stemma84.example";
const CALLBACK = "https://assistant.example/callback";

let t: Awaited<ReturnType<typeof testServer>>;
let owner: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer({ STEMMA_PUBLIC_URL: SITE, STEMMA_REQUIRE_2FA: "false" });
  owner = browser(t.app);
  await owner.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => {
  await t.close();
});

/** fetch qui passe par app.inject (sans réseau). */
const fetchLike = async (url: string | URL, init?: RequestInit) => {
  const u = new URL(String(url));
  const headers: Record<string, string> = {};
  new Headers(init?.headers).forEach((value, key) => (headers[key] = value));
  const body =
    init?.body === undefined || init.body === null
      ? undefined
      : String(init.body);
  const response = await t.app.inject({
    method: (init?.method ?? "GET") as "POST",
    url: u.pathname + u.search,
    headers,
    payload: body,
  });
  const out = new Headers();
  for (const [k, v] of Object.entries(response.headers))
    if (v !== undefined) out.set(k, String(v));
  const empty = [202, 204, 301, 302].includes(response.statusCode);
  return new Response(empty ? null : response.body, {
    status: response.statusCode,
    headers: out,
  });
};

/** Ce que garde un connecteur : son inscription, ses jetons, la preuve PKCE. */
function memoryProvider() {
  const state: {
    client?: OAuthClientInformationMixed;
    tokens?: OAuthTokens;
    verifier?: string;
    authorizationUrl?: URL;
  } = {};
  const provider: OAuthClientProvider = {
    get redirectUrl() {
      return CALLBACK;
    },
    get clientMetadata() {
      return {
        client_name: "Assistant d'essai",
        redirect_uris: [CALLBACK],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      };
    },
    clientInformation: () => state.client,
    saveClientInformation: (info) => void (state.client = info),
    tokens: () => state.tokens,
    saveTokens: (tokens) => void (state.tokens = tokens),
    redirectToAuthorization: (url) => void (state.authorizationUrl = url),
    saveCodeVerifier: (v) => void (state.verifier = v),
    codeVerifier: () => state.verifier!,
  };
  return { provider, state };
}

const mcpClient = async (provider: OAuthClientProvider) => {
  const transport = new StreamableHTTPClientTransport(
    new URL(`${SITE}/api/mcp`),
    { fetch: fetchLike as typeof fetch, authProvider: provider },
  );
  const client = new Client({ name: "essai", version: "1.0.0" });
  await client.connect(transport);
  return { client, transport };
};

/** Le navigateur du propriétaire suit l'adresse d'autorisation, puis accepte ou refuse. */
async function approve(
  authorizationUrl: URL,
  decision: { allow: boolean; scope?: "read" | "propose" },
) {
  const start = await t.app.inject({
    method: "GET",
    url: authorizationUrl.pathname + authorizationUrl.search,
  });
  expect(start.statusCode).toBe(302);
  const id = /^\/#\/autoriser\/([A-Za-z0-9_-]+)$/.exec(
    String(start.headers.location),
  )![1]!;
  const info = await owner.request("GET", `/api/oauth/requests/${id}`);
  expect(info.json).toEqual({
    clientName: "Assistant d'essai",
    redirectHost: "assistant.example",
  });
  const done = await owner.request(
    "POST",
    `/api/oauth/requests/${id}`,
    decision,
  );
  expect(done.status).toBe(200);
  return new URL(done.json.redirect as string);
}

describe("connecteur OAuth", () => {
  it("découvre le serveur, s'inscrit, obtient l'accord, lit l'arbre et renouvelle son jeton", async () => {
    await owner.request("POST", "/api/persons", {
      given: "Jean",
      surname: "Fictif",
      sex: "M",
    });
    const { provider, state } = memoryProvider();

    // Sans jeton : le client suit le 401, s'inscrit et prépare l'autorisation.
    await expect(mcpClient(provider)).rejects.toBeInstanceOf(UnauthorizedError);
    expect(state.client?.client_id).toBeTruthy();
    expect(
      state.authorizationUrl!.origin + state.authorizationUrl!.pathname,
    ).toBe(`${SITE}/oauth/authorize`);

    const back = await approve(state.authorizationUrl!, {
      allow: true,
      scope: "read",
    });
    expect(back.origin + back.pathname).toBe(CALLBACK);
    expect(back.searchParams.get("iss")).toBe(SITE);
    const code = back.searchParams.get("code")!;

    // Le connecteur échange le code, puis travaille avec son jeton.
    const first = new StreamableHTTPClientTransport(
      new URL(`${SITE}/api/mcp`),
      { fetch: fetchLike as typeof fetch, authProvider: provider },
    );
    await first.finishAuth(code);
    expect(state.tokens).toMatchObject({
      token_type: "Bearer",
      expires_in: 3600,
      scope: "read",
    });
    const { client } = await mcpClient(provider);
    const tools = (await client.listTools()).tools.map((x) => x.name);
    expect(tools).toContain("search_persons");
    expect(tools).not.toContain("propose_change"); // lecture seule, comme choisi
    await client.close();

    // Le code ne sert qu'une fois.
    await expect(first.finishAuth(code)).rejects.toThrow();

    // Renouvellement : nouveau jeton, l'ancien jeton de renouvellement ne marche plus.
    const oldRefresh = state.tokens!.refresh_token!;
    const metadata = (
      await t.app.inject({
        method: "GET",
        url: "/.well-known/oauth-authorization-server",
      })
    ).json();
    const renewed = await refreshAuthorization(SITE, {
      metadata,
      clientInformation: state.client!,
      refreshToken: oldRefresh,
      fetchFn: fetchLike,
    });
    expect(renewed.access_token).not.toBe(state.tokens!.access_token);
    await expect(
      refreshAuthorization(SITE, {
        metadata,
        clientInformation: state.client!,
        refreshToken: oldRefresh,
        fetchFn: fetchLike,
      }),
    ).rejects.toThrow();

    // Réglages : l'accès est listé (pas parmi les jetons faits à la main), et se retire.
    const listed = await owner.request("GET", "/api/oauth/grants");
    expect(listed.json.mcpUrl).toBe(`${SITE}/api/mcp`);
    expect(listed.json.grants).toEqual([
      expect.objectContaining({
        clientName: "Assistant d'essai",
        site: "assistant.example",
        scope: "read",
      }),
    ]);
    expect((await owner.request("GET", "/api/tokens")).json).toEqual([]);
    expect(
      (
        await owner.request(
          "DELETE",
          `/api/oauth/grants/${listed.json.grants[0].id}`,
        )
      ).status,
    ).toBe(200);
    const after = await t.app.inject({
      method: "GET",
      url: "/api/persons",
      headers: { authorization: `Bearer ${renewed.access_token}` },
    });
    expect(after.statusCode).toBe(401);
    await expect(
      refreshAuthorization(SITE, {
        metadata,
        clientInformation: state.client!,
        refreshToken: renewed.refresh_token!,
        fetchFn: fetchLike,
      }),
    ).rejects.toThrow();
    const activity = (await owner.request("GET", "/api/auth/activity"))
      .json as { action: string }[];
    expect(activity.map((a) => a.action)).toEqual(
      expect.arrayContaining(["oauth_authorized", "oauth_revoked"]),
    );
  });

  it("avec les propositions, le connecteur peut proposer, jamais modifier ni toucher aux comptes", async () => {
    const { provider, state } = memoryProvider();
    await expect(mcpClient(provider)).rejects.toBeInstanceOf(UnauthorizedError);
    const back = await approve(state.authorizationUrl!, {
      allow: true,
      scope: "propose",
    });
    await new StreamableHTTPClientTransport(new URL(`${SITE}/api/mcp`), {
      fetch: fetchLike as typeof fetch,
      authProvider: provider,
    }).finishAuth(back.searchParams.get("code")!);
    const { client } = await mcpClient(provider);
    expect((await client.listTools()).tools.map((x) => x.name)).toContain(
      "propose_change",
    );
    await client.close();
    const bearer = { authorization: `Bearer ${state.tokens!.access_token}` };
    const write = await t.app.inject({
      method: "POST",
      url: "/api/persons",
      headers: { ...bearer, "content-type": "application/json" },
      payload: "{}",
    });
    expect(write.statusCode).toBe(403);
    for (const url of [
      "/api/accounts",
      "/api/tokens",
      "/api/oauth/grants",
      "/api/backups",
    ]) {
      expect(
        (await t.app.inject({ method: "GET", url, headers: bearer }))
          .statusCode,
        url,
      ).toBe(403);
    }
  });

  it("un refus renvoie l'erreur au connecteur, sans code", async () => {
    const { provider, state } = memoryProvider();
    await expect(mcpClient(provider)).rejects.toBeInstanceOf(UnauthorizedError);
    const back = await approve(state.authorizationUrl!, { allow: false });
    expect(back.searchParams.get("error")).toBe("access_denied");
    expect(back.searchParams.get("code")).toBeNull();
    expect(
      (await owner.request("GET", "/api/oauth/grants")).json.grants,
    ).toEqual([]);
  });

  it("refuse ce qui sort des règles", async () => {
    // Inscription : adresse de retour en http hors de l'ordinateur lui-même.
    const bad = await t.app.inject({
      method: "POST",
      url: "/oauth/register",
      payload: { redirect_uris: ["http://pirate.example/cb"] },
    });
    expect(bad.statusCode).toBe(400);
    const local = await t.app.inject({
      method: "POST",
      url: "/oauth/register",
      payload: { redirect_uris: ["http://127.0.0.1:33418/callback"] },
    });
    expect(local.statusCode).toBe(201);
    const reg = await t.app.inject({
      method: "POST",
      url: "/oauth/register",
      payload: { client_name: "Essai", redirect_uris: [CALLBACK] },
    });
    const clientId = reg.json().client_id as string;

    // Autorisation : client inconnu ou adresse de retour différente -> page d'erreur, pas de redirection.
    const unknown = await t.app.inject({
      method: "GET",
      url: `/oauth/authorize?client_id=inconnu&redirect_uri=${encodeURIComponent(CALLBACK)}`,
    });
    expect(unknown.statusCode).toBe(400);
    expect(unknown.headers["content-type"]).toContain("text/html");
    const other = await t.app.inject({
      method: "GET",
      url: `/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent("https://pirate.example/cb")}`,
    });
    expect(other.statusCode).toBe(400);
    // Sans PKCE : l'erreur repart vers le connecteur.
    const noPkce = await t.app.inject({
      method: "GET",
      url: `/oauth/authorize?client_id=${clientId}&response_type=code&state=s1`,
    });
    expect(noPkce.statusCode).toBe(302);
    expect(
      new URL(String(noPkce.headers.location)).searchParams.get("error"),
    ).toBe("invalid_request");

    // Mauvaise preuve PKCE au moment d'échanger le code.
    const verifier = "v".repeat(50);
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const start = await t.app.inject({
      method: "GET",
      url: `/oauth/authorize?client_id=${clientId}&response_type=code&code_challenge=${challenge}&code_challenge_method=S256&state=s2`,
    });
    const id = String(start.headers.location).split("/").pop()!;
    const code = new URL(
      (
        await owner.request("POST", `/api/oauth/requests/${id}`, {
          allow: true,
        })
      ).json.redirect,
    ).searchParams.get("code")!;
    const form = (verifierSent: string) => ({
      method: "POST" as const,
      url: "/oauth/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifierSent,
        client_id: clientId,
        redirect_uri: CALLBACK,
      }).toString(),
    });
    const wrong = await t.app.inject(form("w".repeat(50)));
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error).toBe("invalid_grant");
    const right = await t.app.inject(form(verifier));
    expect(right.statusCode).toBe(200);
    expect(right.headers["cache-control"]).toBe("no-store");

    // Une demande expirée ou inconnue.
    expect(
      (await owner.request("GET", "/api/oauth/requests/inconnue")).status,
    ).toBe(404);
  });

  it("annonce son adresse publique, déduite de la requête quand elle n'est pas réglée", async () => {
    const plain = await testServer();
    try {
      const meta = await plain.app.inject({
        method: "GET",
        url: "/.well-known/oauth-protected-resource/api/mcp",
        headers: { host: "arbre.example:8484" },
      });
      expect(meta.json()).toMatchObject({
        resource: "http://arbre.example:8484/api/mcp",
        authorization_servers: ["http://arbre.example:8484"],
      });
      const challenge = await plain.app.inject({
        method: "POST",
        url: "/api/mcp",
        headers: {
          host: "arbre.example:8484",
          "content-type": "application/json",
        },
        payload: "{}",
      });
      expect(challenge.statusCode).toBe(401);
      expect(challenge.headers["www-authenticate"]).toBe(
        'Bearer resource_metadata="http://arbre.example:8484/.well-known/oauth-protected-resource/api/mcp"',
      );
    } finally {
      await plain.close();
    }
    const as = await t.app.inject({
      method: "GET",
      url: "/.well-known/oauth-authorization-server",
    });
    expect(as.json()).toMatchObject({
      issuer: SITE,
      token_endpoint: `${SITE}/oauth/token`,
      code_challenge_methods_supported: ["S256"],
    });
  });
});
