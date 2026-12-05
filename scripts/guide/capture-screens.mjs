// Captures the screenshots for the user guide (docs/guide) by driving headless Chrome through the
// full demo flow over the DevTools protocol. No extra packages: Node's built-in WebSocket + fetch.
//
//   node scripts/guide/capture-screens.mjs [baseUrl]      (default http://localhost:4000)
//
// Then crops the desktop shots and prints docs/guide/guide.html to docs/CareHandover-Guide.pdf.
//
// Run `npm run seed -- --reset` first; it uploads visit 6, creates a share and a request.
// Use a production server (`npm run build && npm start`) so dev-only overlays don't appear.

import { execFileSync, spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:4000";
const OUT = resolve("docs/guide/img");
const PHOTO = resolve("seed/documents/v6-prescription.jpg");
const PORT = 9333;
const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);

const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };
const DESK = { width: 900, height: 760, deviceScaleFactor: 2, mobile: false };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Tab {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
    };
  }
  ready() {
    return new Promise((r) => (this.ws.onopen = r));
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expr) {
    const r = await this.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  async viewport(v) {
    await this.send("Emulation.setDeviceMetricsOverride", v);
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  }
  async goto(path, waitText) {
    await this.send("Page.navigate", { url: BASE + path });
    await sleep(600);
    if (waitText) await this.waitText(waitText);
  }
  async waitText(text, timeoutMs = 90_000) {
    await this.eval(`(async () => {
      const end = Date.now() + ${timeoutMs};
      while (!document.body || !document.body.innerText.includes(${JSON.stringify(text)})) {
        if (Date.now() > end) throw new Error("timeout waiting for: " + ${JSON.stringify(text)});
        await new Promise(r => setTimeout(r, 300));
      }
    })()`);
    await sleep(400);
  }
  async click(selector, text) {
    await this.eval(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.includes(${JSON.stringify(text)}));
      if (!el) throw new Error("not found: " + ${JSON.stringify(text)});
      el.click();
    })()`);
    await sleep(300);
  }
  /** Scroll so the element containing `text` sits `offset` px below the top. */
  async scrollTo(text, offset = 12) {
    await this.eval(`(() => {
      const els = [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 || e.tagName === 'P');
      const el = els.find(e => e.textContent.includes(${JSON.stringify(text)}));
      if (!el) throw new Error("not found: " + ${JSON.stringify(text)});
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - ${offset});
    })()`);
    await sleep(400);
  }
  async top() {
    await this.eval("window.scrollTo(0, 0)");
    await sleep(200);
  }
  async shot(name) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(data, "base64"));
    console.log(`  ${name}.png`);
  }
}

async function newTab() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" });
  const { webSocketDebuggerUrl } = await res.json();
  const tab = new Tab(webSocketDebuggerUrl);
  await tab.ready();
  await tab.send("Page.enable");
  return tab;
}

async function main() {
  if (!CHROME) throw new Error("Chrome or Edge not found");
  mkdirSync(OUT, { recursive: true });
  const profile = join(tmpdir(), `guide-chrome-${process.pid}`);
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });

  try {
    for (let i = 0; ; i++) {
      try {
        await fetch(`http://127.0.0.1:${PORT}/json/version`);
        break;
      } catch {
        if (i > 50) throw new Error("Chrome did not start");
        await sleep(200);
      }
    }

    const care = await newTab();
    await care.viewport(PHONE);
    const doc = await newTab();
    await doc.viewport(DESK);

    console.log("Caregiver");
    await care.goto("/app", "Rajan K.");
    await care.shot("01-home");

    await care.goto("/app/upload", "Take a photo");
    await care.shot("02-add-record");

    // Feed the visit 6 photo to the file picker (a phone would use the camera here).
    const b64 = readFileSync(PHOTO).toString("base64");
    await care.eval(`(async () => {
      const bytes = Uint8Array.from(atob(${JSON.stringify(b64)}), c => c.charCodeAt(0));
      const file = new File([bytes], "prescription.jpg", { type: "image/jpeg" });
      const input = document.querySelectorAll('input[type=file]')[1];
      const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await care.waitText("Reading your record");
    await care.waitText("matched to the page", 120_000);
    await care.top();
    await care.shot("04-what-was-read");

    await care.goto("/app", "Rajan K.");
    await care.scrollTo("28 Nov 2026", 140);
    await care.shot("05-filed-under-visit");

    await care.goto("/app/handover", "Prepare handover");
    await care.click("button", "Prepare handover");
    await care.waitText("Create QR code", 90_000);
    await care.top();
    await care.shot("06-choose-what-to-share");
    await care.click("button", "Create QR code");
    await care.waitText("Who has looked");
    await sleep(800);
    await care.top();
    await care.shot("07-qr-code");
    const shareUrl = await care.eval(`[...document.querySelectorAll('a')].find(a => a.textContent.includes('Open as doctor')).getAttribute('href')`);
    const sharePath = new URL(shareUrl).pathname;

    console.log("Doctor");
    await doc.goto(sharePath, "Overview");
    await doc.shot("08-doctor-handover");
    await doc.scrollTo("Allergy:", 16);
    await doc.shot("09-alerts-and-medicines");
    await doc.scrollTo("Lab results & vitals", 16);
    await doc.shot("10-trends");

    await doc.top();
    // Open the 28 Nov prescription behind glimepiride (second chip in the glimepiride alert).
    await doc.eval(`(() => {
      const alert = [...document.querySelectorAll('div')].find(d => d.textContent.startsWith('Records disagree: Glimepiride'));
      const chip = [...alert.querySelectorAll('button')].find(b => b.textContent.includes('28 Nov'));
      chip.click();
    })()`);
    await doc.eval(`(async () => {
      for (let i = 0; i < 60; i++) {
        const img = document.querySelector('[role=dialog] img');
        if (img && img.complete && img.naturalWidth) return;
        await new Promise(r => setTimeout(r, 300));
      }
      throw new Error('source image did not load');
    })()`);
    await sleep(500);
    await doc.shot("11-check-the-original");

    await doc.goto(sharePath, "Overview");
    await doc.scrollTo("Ask Meena for something missing", 16);
    await doc.click("button", "record from the 5 Sep");
    await doc.click("button", "Send to Meena");
    await doc.waitText("✓ Sent");
    await doc.scrollTo("Ask Meena for something missing", 16);
    await doc.shot("12-ask-for-missing");

    console.log("Back to the caregiver");
    await care.waitText("Add the record", 30_000);
    await care.scrollTo("Who has looked", 260);
    await care.shot("13-who-looked");

    await care.click("button", "Withdraw");
    await care.waitText("Link withdrawn");
    await doc.goto(sharePath, "withdrawn this link");
    await doc.shot("14-link-withdrawn");

    await care.goto("/app", "Add the record");
    await care.top();
    await care.shot("15-request-on-home");
  } finally {
    chrome.kill();
    await sleep(500);
    rmSync(profile, { recursive: true, force: true });
  }

  console.log("Cropping desktop shots and printing the PDF");
  for (const name of ["08-doctor-handover", "09-alerts-and-medicines", "10-trends", "11-check-the-original", "12-ask-for-missing", "14-link-withdrawn"]) {
    const src = join(OUT, `${name}.png`);
    const { height } = await sharp(src).metadata();
    await sharp(src).extract({ left: 200, top: 0, width: 1370, height }).toFile(join(OUT, `${name}-c.png`));
    rmSync(src);
  }
  const pdfProfile = join(tmpdir(), `guide-pdf-${process.pid}`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--user-data-dir=${pdfProfile}`,
    `--print-to-pdf=${resolve("docs/CareHandover-Guide.pdf")}`, pathToFileURL(resolve("docs/guide/guide.html")).href], { stdio: "ignore" });
  rmSync(pdfProfile, { recursive: true, force: true });
  console.log("  docs/CareHandover-Guide.pdf");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
