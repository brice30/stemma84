/** Creates a server on a temporary folder, for tests. Nothing touches real data. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildApp } from "../src/app.ts";
import { BackupService } from "../src/backup/service.ts";
import { loadConfig } from "../src/config.ts";
import { Store } from "../src/db/store.ts";

export async function testServer(env: Record<string, string> = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "stemma84-test-"));
  const config = loadConfig({ STEMMA_DATA_DIR: dir, ...env });
  const store = new Store(path.join(dir, "stemma84.db"));
  const backups = new BackupService(store, config);
  const app = await buildApp({ config, store, backups });
  return {
    dir,
    config,
    store,
    backups,
    app,
    async close() {
      await app.close();
      await backups.stop();
      store.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Keeps the session cookie and CSRF token between requests, like a browser. */
export function browser(app: Awaited<ReturnType<typeof testServer>>["app"]) {
  let cookie = "";
  let csrf = "";
  return {
    async request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown, via: { headers?: Record<string, string>; remoteAddress?: string } = {}) {
      const headers: Record<string, string> = { ...via.headers };
      if (cookie) headers.cookie = cookie;
      if (csrf && method !== "GET") headers["x-csrf-token"] = csrf;
      if (body !== undefined) headers["content-type"] = "application/json";
      const response = await app.inject({ method, url, headers, remoteAddress: via.remoteAddress, payload: body === undefined ? undefined : JSON.stringify(body) });
      const setCookie = response.headers["set-cookie"];
      if (typeof setCookie === "string") cookie = setCookie.split(";")[0]!.endsWith("=") ? "" : setCookie.split(";")[0]!;
      const json = response.headers["content-type"]?.toString().includes("json") ? response.json() : null;
      if (json && typeof json === "object" && "csrfToken" in json && json.csrfToken) csrf = json.csrfToken as string;
      return { status: response.statusCode, json, response };
    },
    /** Envoie un fichier brut (application/octet-stream), comme l'import d'une archive. */
    async upload(url: string, data: Buffer) {
      const headers: Record<string, string> = { "content-type": "application/octet-stream" };
      if (cookie) headers.cookie = cookie;
      if (csrf) headers["x-csrf-token"] = csrf;
      const response = await app.inject({ method: "POST", url, headers, payload: data });
      return { status: response.statusCode, json: response.headers["content-type"]?.toString().includes("json") ? response.json() : null };
    },
    forgetCsrf() {
      csrf = "";
    },
  };
}
