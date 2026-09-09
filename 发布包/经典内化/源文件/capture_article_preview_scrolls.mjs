import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const source = path.resolve("发布包/经典内化/公众号文章/经典内化_微信编辑预览.html");
const outDir = path.resolve("发布包/经典内化/公众号文章/预览截图");
const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jingdian-article-"));
const port = 10333 + Math.floor(Math.random() * 500);

await fs.mkdir(outDir, { recursive: true });

const chrome = spawn(chromePath, [
  "--headless=new",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDataDir}`,
  "--hide-scrollbars",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--window-size=1500,1400",
  "about:blank"
], { stdio: "ignore" });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve(JSON.parse(body)));
    }).on("error", reject);
  });
}

async function waitForWsUrl() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const targets = await getJson(`http://127.0.0.1:${port}/json/list`);
      const page = targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome DevTools endpoint did not become ready.");
}

const ws = new WebSocket(await waitForWsUrl());
let seq = 0;
const pending = new Map();

ws.addEventListener("message", (event) => {
  const payload = JSON.parse(event.data);
  if (!payload.id) return;
  const entry = pending.get(payload.id);
  if (!entry) return;
  pending.delete(payload.id);
  payload.error ? entry.reject(new Error(payload.error.message)) : entry.resolve(payload.result);
});

await new Promise((resolve) => ws.addEventListener("open", resolve, { once: true }));

function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression) {
  return send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
}

async function screenshot(name) {
  const result = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false
  });
  await fs.writeFile(path.join(outDir, name), Buffer.from(result.data, "base64"));
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: pathToFileURL(source).href });
  await sleep(1400);
  await screenshot("01-top.png");
  await evaluate("document.querySelector('.preview-panel')?.scrollTo(0, 2600)");
  await sleep(600);
  await screenshot("02-middle.png");
  await evaluate("(() => { const panel = document.querySelector('.preview-panel'); panel?.scrollTo(0, panel.scrollHeight); })()");
  await sleep(600);
  await screenshot("03-end.png");
  console.log(`captured article previews to ${outDir}`);
} finally {
  ws.close();
  chrome.kill("SIGTERM");
  await sleep(1000);
  await fs.rm(userDataDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }).catch(() => {});
}
