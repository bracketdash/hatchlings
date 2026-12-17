// Run the browser suites (apps/<name>/tests/run.html) in headless Chrome and print each result.
//
//   node tools/suites.mjs              every app
//   node tools/suites.mjs boggle quarto  just these
//
// Serves the repo over http itself (python -m http.server), since the suites can't run from file://.
// Needs Node 22+ (for WebSocket), Python, and Chrome at the path below, as tools/thumbnails.mjs does.
// Exits with code 1 if any check fails or a suite doesn't finish.
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.HL_PORT || 8765), CDP = PORT + 1;
const ONLY = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const apps = readdirSync(join(ROOT, "apps")).filter((a) => existsSync(join(ROOT, "apps", a, "tests", "run.html")) && (!ONLY.length || ONLY.includes(a)));
if (!apps.length) {
  console.log("No browser suites match " + ONLY.join(" "));
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), "hl-suites-"));
const server = spawn("python", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1", "--directory", ROOT], { stdio: "ignore" });
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: "ignore" });

const failed = [];
const started = Date.now();
try {
  let url;
  for (let i = 0; i < 50 && !url; i++) {
    try { url = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl; } catch {}
    if (!url) await sleep(200);
  }
  if (!url) throw new Error("Chrome didn't start: is it at " + CHROME + "?");
  const ws = new WebSocket(url);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  // Wide enough for the suites' big-screen checks; each app itself runs in a 375px frame.
  await send("Emulation.setDeviceMetricsOverride", { width: 1900, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(1000);

  for (const app of apps) {
    const t0 = Date.now();
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/apps/${app}/tests/run.html?t=${t0}` });
    let r = null;
    for (let i = 0; i < 600 && !r; i++) { // up to 5 minutes a suite
      await sleep(500);
      r = await evaluate("JSON.stringify(window.testResults || null)").then((v) => v && JSON.parse(v)).catch(() => null);
    }
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    if (!r) {
      failed.push(app);
      console.log(`TIME ${app} (${secs}s): didn't finish`);
    } else {
      if (r.failed) failed.push(app);
      console.log(`${r.failed ? "FAIL" : "ok  "} ${app} (${secs}s): ${r.passed} passed, ${r.failed} failed${r.failed ? "\n     " + r.failures.join("\n     ") : ""}`);
    }
  }
} finally {
  chrome.kill();
  server.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}

const total = ((Date.now() - started) / 1000).toFixed(0);
console.log(`\n${apps.length - failed.length} of ${apps.length} browser suites passed in ${total}s.`);
if (failed.length) {
  console.log("Failed: " + failed.join(", "));
  process.exitCode = 1;
}
