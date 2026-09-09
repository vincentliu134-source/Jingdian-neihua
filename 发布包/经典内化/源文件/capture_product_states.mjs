import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const targetUrl = process.env.TARGET_URL ?? "http://localhost:3001";
const outDir = path.resolve("发布包/经典内化/视频关键帧");
const articleDir = path.resolve("发布包/经典内化/文章图片");
const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jingdian-capture-"));
const port = 9333 + Math.floor(Math.random() * 500);

await fs.mkdir(outDir, { recursive: true });
await fs.mkdir(articleDir, { recursive: true });

const chrome = spawn(chromePath, [
  "--headless=new",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDataDir}`,
  "--hide-scrollbars",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--window-size=430,932",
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

async function evaluate(expression) {
  return send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
}

async function clickText(text) {
  const escaped = JSON.stringify(text);
  await evaluate(`(() => {
    const wanted = ${escaped};
    const nodes = [...document.querySelectorAll('button, a')];
    const node = nodes.find((item) => (item.innerText || item.getAttribute('aria-label') || '').includes(wanted));
    if (!node) throw new Error('Cannot find clickable text: ' + wanted);
    node.click();
  })()`);
  await sleep(900);
}

async function clickAria(label) {
  const escaped = JSON.stringify(label);
  await evaluate(`(() => {
    const node = document.querySelector('[aria-label=' + CSS.escape(${escaped}) + ']');
    if (!node) throw new Error('Cannot find aria label: ' + ${escaped});
    node.click();
  })()`);
  await sleep(900);
}

async function screenshot(name) {
  await evaluate(`(() => {
    let style = document.getElementById('capture-cleanup-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'capture-cleanup-style';
      style.textContent = 'nextjs-portal,[data-nextjs-toast],[data-nextjs-dialog-overlay],[data-nextjs-dialog]{display:none!important}';
      document.head.appendChild(style);
    }
  })()`);
  await sleep(500);
  const result = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false
  });
  const file = path.join(outDir, name);
  await fs.writeFile(file, Buffer.from(result.data, "base64"));
  await fs.copyFile(file, path.join(articleDir, name));
}

let mainError = null;
try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 430,
    height: 932,
    deviceScaleFactor: 2,
    mobile: true,
    screenWidth: 430,
    screenHeight: 932
  });
  await send("Emulation.setUserAgentOverride", {
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
  });
  await send("Page.navigate", { url: targetUrl });
  await sleep(2500);
  await evaluate("localStorage.clear(); location.reload();");
  await sleep(2200);

  await screenshot("01-今日诵读-首页.png");
  await clickText("经典");
  await screenshot("02-经典库-选择经典.png");
  await clickText("继续诵读");
  await screenshot("03-沉浸朗读-拼音正文.png");
  await clickAria("文字设置");
  await screenshot("04-朗读设置-拼音字号行距.png");
  await clickAria("文字设置");
  await clickText("跟读");
  await screenshot("05-跟读模式-语速录音.png");
  await clickText("退出");
  await clickText("旅程");
  await screenshot("06-诵读旅程-进度记录.png");
  await clickText("我的");
  await screenshot("07-我的-设置反馈.png");

  console.log(`captured to ${outDir}`);
} catch (error) {
  mainError = error;
  console.error(error);
} finally {
  try {
    ws.close();
  } catch {}
  chrome.kill("SIGTERM");
  await sleep(1000);
  try {
    await fs.rm(userDataDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  } catch {}
  if (mainError) process.exitCode = 1;
}
