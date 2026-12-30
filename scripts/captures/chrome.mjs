/**
 * Pilote un Chrome (ou Edge) sans fenêtre par son protocole de débogage, sans
 * dépendance : Node 24 a déjà WebSocket. Sert à dessiner les faux actes
 * (pictures.mjs) et à prendre les captures (run.mjs).
 * STEMMA_CHROME désigne le navigateur s'il n'est pas à un endroit habituel.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BROWSERS = [
  process.env.STEMMA_CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function openChrome() {
  const exe = BROWSERS.find((b) => b && existsSync(b));
  if (!exe) throw new Error("Chrome introuvable : donner son chemin dans STEMMA_CHROME");
  const profile = mkdtempSync(path.join(tmpdir(), "stemma84-chrome-"));
  const child = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  await sleep(200);
  const port = readFileSync(portFile, "utf8").split("\n")[0];

  /** Un onglet : `send` parle le protocole, `run` exécute du code dans la page. */
  async function newPage() {
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => ((socket.onopen = done), (socket.onerror = fail)));
    let last = 0;
    const waiting = new Map();
    const errors = [];
    socket.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        const { done, fail } = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.error) fail(new Error(m.error.message));
        else done(m.result);
      } else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    };
    const send = (method, params = {}) =>
      new Promise((done, fail) => {
        waiting.set(++last, { done, fail });
        socket.send(JSON.stringify({ id: last, method, params }));
      });
    await send("Page.enable");
    await send("Runtime.enable");
    const run = async (expression) => {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}\n${expression.slice(0, 200)}`);
      return r.result.value;
    };
    const size = (width, height, scale = 1, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
    const shot = async (format, quality, clip) => Buffer.from((await send("Page.captureScreenshot", { format, ...(quality ? { quality } : {}), ...(clip ? { clip: { scale: 1, ...clip } } : {}) })).data, "base64");
    const click = async (x, y, count = 1) => {
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: count });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: count });
    };
    return { send, run, size, shot, click, errors };
  }
  return { newPage, close: () => child.kill() };
}
