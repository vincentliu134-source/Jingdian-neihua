import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const source = path.resolve("发布包/经典内化/源文件/video_scene.html");
const outDir = path.resolve("发布包/经典内化/视频工程/scene-frames");
const coverOut = path.resolve("发布包/经典内化/视频成片/经典内化_视频封面.png");
const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jingdian-scene-"));
const port = 9833 + Math.floor(Math.random() * 500);

await fs.mkdir(outDir, { recursive: true });
await fs.mkdir(path.dirname(coverOut), { recursive: true });

const chrome = spawn(chromePath, [
  "--headless=new",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDataDir}`,
  "--hide-scrollbars",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--window-size=1920,1080",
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
      res.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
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
  if (payload.error) entry.reject(new Error(payload.error.message));
  else entry.resolve(payload.result);
});

await new Promise((resolve) => ws.addEventListener("open", resolve, { once: true }));

function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

try {
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1920,
    height: 1080,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: 1920,
    screenHeight: 1080
  });

  for (let scene = 0; scene < 8; scene += 1) {
    const url = `${pathToFileURL(source).href}?scene=${scene}`;
    await send("Page.navigate", { url });
    await sleep(1400);
    const result = await send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false
    });
    await fs.writeFile(path.join(outDir, `scene-${String(scene).padStart(2, "0")}.png`), Buffer.from(result.data, "base64"));
  }

  await fs.copyFile(path.join(outDir, "scene-00.png"), coverOut);
  console.log(`rendered scene frames to ${outDir}`);
} finally {
  ws.close();
  chrome.kill("SIGTERM");
  await sleep(1000);
  await fs.rm(userDataDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }).catch(() => {});
}
