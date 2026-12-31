/**
 * Refait toutes les captures de la documentation, en français et en anglais :
 *
 *   npm run build --workspace @stemma84/web
 *   node scripts/captures/run.mjs            toutes
 *   node scripts/captures/run.mjs arbre lieu celles dont le nom contient un de ces mots
 *
 * Un serveur neuf démarre dans un dossier temporaire, reçoit l'arbre fictif de
 * family.mjs, puis chaque écran de shots.mjs est photographié dans docs/images/fr
 * et docs/images/en. Ne touche à aucune donnée existante. Il faut Internet pour
 * les fonds de carte.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openChrome, sleep } from "./chrome.mjs";
import { complete, gedcom } from "./family.mjs";
import { SHOTS } from "./shots.mjs";

const ROOT = path.join(import.meta.dirname, "../..");
const PORT = Number(process.env.STEMMA_PORT ?? 8599);
const BASE = `http://127.0.0.1:${PORT}`;
const wanted = process.argv.slice(2);
const data = mkdtempSync(path.join(tmpdir(), "stemma84-captures-"));
const server = spawn(process.execPath, ["apps/server/src/index.ts"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, STEMMA_PORT: String(PORT), STEMMA_DATA_DIR: data, STEMMA_WEB_DIR: path.join(ROOT, "apps/web/dist"), STEMMA_PUBLIC_URL: "https://genealogie.example.org", STEMMA_REQUIRE_2FA: "false", TZ: "Europe/Paris" } });
const HIDE_LOCAL = `(()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n;(n=w.nextNode());)n.data=n.data.replace(/\\S*stemma84-captures-[^\\\\/\\s]*[\\\\/]/g,"/data/").replace(/https?:\\/\\/127\\.0\\.0\\.1:\\d+/g,"https://genealogie.example.org").replace(/\\b127\\.0\\.0\\.1\\b/g,"192.0.2.10")})()`;
const chrome = await openChrome();
let failed = 0;
try {
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${BASE}/api/health`).then((r) => r.ok, () => false)) break;
    await sleep(200);
  }
  // Mot de passe tiré au hasard : le serveur ne vit que le temps des captures.
  const password = `${randomBytes(18).toString("base64url")}-Aa1`;
  const setup = await fetch(`${BASE}/api/auth/setup`, { method: "POST", headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0" }, body: JSON.stringify({ username: "claire", displayName: "Claire Dupont", password }) });
  if (!setup.ok) throw new Error(`création du compte : ${await setup.text()}`);
  const { csrfToken } = await setup.json();
  const cookie = setup.headers.getSetCookie()[0].split(";")[0];
  const call = async (method, url, body) => {
    const r = await fetch(BASE + url, { method, headers: { cookie, "x-csrf-token": csrfToken, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(`${method} ${url} : ${r.status} ${(await r.text()).slice(0, 300)}`);
    return r.headers.get("content-type")?.includes("json") ? r.json() : null;
  };
  const text = gedcom();
  const { report } = await call("POST", "/api/gedcom/import", { content: text, fileName: "famille-exemple.ged" });
  console.log("arbre :", JSON.stringify(report.counts));
  const ids = await complete(call, chrome, BASE);

  const [name, value] = cookie.split("=");
  /** Un navigateur par file : ses réglages (langue, thème) ne se mélangent pas à ceux des autres. */
  const take = async (lang, queue) => {
    const own = await openChrome();
    try {
      const page = await own.newPage();
      await page.send("Network.setCookie", { name, value, url: BASE });
      const out = path.join(ROOT, "docs/images", lang);
      mkdirSync(out, { recursive: true });
      for (let shot = queue.shift(); shot; shot = queue.shift()) {
        try {
          const [width, height] = shot.size ?? [1280, 800];
          await page.size(width, height, shot.scale ?? 1.5, Boolean(shot.mobile));
          await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: shot.dark ? "dark" : "light" }] });
          await page.send("Page.navigate", { url: `${BASE}/api/health` });
          await sleep(150);
          const store = { "stemma84.language": lang, "stemma84.nav.open": JSON.stringify(shot.group ? [shot.group] : []), "stemma84.resetKeyLater": String(Date.now()), ...shot.store };
          await page.run(`localStorage.clear();sessionStorage.clear();for(const [k,v] of Object.entries(${JSON.stringify(store)}))localStorage.setItem(k,v);1`);
          await page.send("Page.navigate", { url: `${BASE}/` });
          await sleep(500);
          if (shot.view) {
            // L'arbre ouvert sur une personne part en affichage complet, sauf si l'historique retient une autre vue.
            const state = { stemma: shot.view(ids), index: 0, treeMode: shot.store?.["stemma84.tree.mode"] };
            await page.run(`history.replaceState(${JSON.stringify(state)},"");location.reload();1`);
            await sleep(300);
          }
          // Serveur occupé par les autres files : la page peut retomber sur l'écran de connexion.
          for (let i = 0; i < 4 && !(await page.run(`Boolean(document.querySelector(".layout"))`)); i++) {
            if (i > 1) await page.send("Page.reload");
            await sleep(1000);
          }
          await sleep(shot.wait ?? 1300);
          if (!(await page.run(`Boolean(document.querySelector(".layout"))`))) throw new Error("écran de connexion");
          await page.run(`scrollTo({top:0,behavior:"instant"});1`);
          if (shot.act) await shot.act({ page, sleep, lang, ids });
          await page.run(`document.activeElement?.blur?.();1`);
          // Rien de l'ordinateur qui prend les captures : son dossier temporaire devient celui d'un conteneur.
          await page.run(HIDE_LOCAL);
          writeFileSync(path.join(out, `${shot.name}.webp`), await page.shot("webp", 84, shot.clip));
        } catch (error) {
          failed++;
          console.error(`${lang} ${shot.name} : ${error.message}`);
        }
        if (page.errors.length) console.error(`${lang} ${shot.name}, erreurs de la page : ${page.errors.splice(0).join("\n")}`);
      }
    } finally {
      own.close();
    }
  };
  const shots = SHOTS.filter((s) => !wanted.length || wanted.some((w) => s.name.includes(w)));
  await Promise.all(
    ["fr", "en"].flatMap((lang) => {
      const queue = [...shots];
      return [1, 2, 3].slice(0, shots.length).map(() => take(lang, queue));
    }),
  );
  console.log(`${shots.length} captures par langue`);
} finally {
  chrome.close();
  server.kill();
  await sleep(800);
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
