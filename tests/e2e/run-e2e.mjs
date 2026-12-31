/**
 * BLOOM STUDIO end-to-end test (real Chrome via CDP + real jsQR decoding).
 *
 * Runs with zero Playwright/Puppeteer dependency:
 *  1. Starts the production Express server on a free port with an isolated JSON store.
 *  2. Launches headless Chrome and drives it over Chrome DevTools Protocol.
 *  3. Exercises studio → message modal → save → result → Top View QR decode → 3D orbit → Top decode → gift page.
 *  4. Verifies EN / 中文 switching and mobile (390×844) layout.
 */
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.NO_PROXY = '127.0.0.1,localhost';
process.env.no_proxy = '127.0.0.1,localhost';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function assert(cond, message) {
  if (!cond) throw new Error(`Assertion failed: ${message}`);
}

async function dismissGuideIfOpen(cdp) {
  const open = await cdp.evaluate(`!!document.querySelector('.guide-modal')`);
  if (open) {
    await cdp.evaluate(`document.querySelector('.guide-start')?.click()`);
    await sleep(320);
  }
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ];
  for (const p of candidates) if (fs.existsSync(p)) return p;
  for (const cmd of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      const p = execSync(`which ${cmd}`, { encoding: 'utf8' }).trim();
      if (p) return p;
    } catch {
      /* keep looking */
    }
  }
  throw new Error('Chrome / Chromium not found. Set CHROME_PATH to run the e2e suite.');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.pageErrors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.pageErrors.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'exception');
      } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
        // Only fail on SVG/DOM attribute errors, not transient aborted navigations or font/network noise.
        const text = msg.params.entry.text || '';
        if (/attribute|negative|not valid|invalid value/i.test(text)) this.pageErrors.push(text);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 60000);
      timer.unref();
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      const detail = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
      throw new Error(`Page evaluation error: ${detail}`);
    }
    return res.result?.value;
  }

  async waitFor(expression, timeoutMs = 40000, label = expression) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const ok = await this.evaluate(expression);
        if (ok) return true;
      } catch {
        /* navigation in progress */
      }
      await sleep(300);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  }

  async click(expression) {
    const ok = await this.evaluate(`(() => { const el = ${expression}; if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error(`Element not found for click: ${expression}`);
  }

  /** Drive a React controlled <input type="range"> through its native setter + events. */
  async setRange(expression, value) {
    const ok = await this.evaluate(`(() => {
      const el = ${expression};
      if (!el) return false;
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(${JSON.stringify(value)}));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error(`Range not found: ${expression}`);
  }

  /** Send a real key press via CDP (triggers window keydown listeners). */
  async pressKey(key, modifiers = 0) {
    const code = { ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', Delete: 'Delete', ']': 'BracketRight', '[': 'BracketLeft' }[key] || key;
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: key.charCodeAt(0), modifiers });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: key.charCodeAt(0), modifiers });
  }

  /** Click a real DOM element with CDP mouse events (fires pointerdown/up). */
  async clickElement(selector) {
    const rect = await this.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    if (!rect) throw new Error(`Element not found for click: ${selector}`);
    const cx = Math.round(rect.x + rect.w / 2);
    const cy = Math.round(rect.y + rect.h * 0.32);
    const sendMouse = (type, x, y, extra = {}) =>
      this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
    await sendMouse('mouseMoved', cx, cy);
    await sendMouse('mousePressed', cx, cy, { buttons: 1, clickCount: 1 });
    await sendMouse('mouseReleased', cx, cy, { buttons: 0, clickCount: 1 });
  }

  /** Drag a real DOM element with CDP mouse events (fires pointerdown/move/up). */
  async dragElement(selector, dx, dy) {
    const rect = await this.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    if (!rect) throw new Error(`Element not found for drag: ${selector}`);
    // Aim near the upper-middle of the flower rotor (the bloom head, above the paper rim).
    const cx = Math.round(rect.x + rect.w / 2);
    const cy = Math.round(rect.y + rect.h * 0.32);
    const sendMouse = (type, x, y, extra = {}) =>
      this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
    await sendMouse('mouseMoved', cx, cy);
    await sendMouse('mousePressed', cx, cy, { buttons: 1, clickCount: 1 });
    await sendMouse('mouseMoved', cx + dx * 0.5, cy + dy * 0.5, { buttons: 1 });
    await sleep(70);
    await sendMouse('mouseMoved', cx + dx, cy + dy, { buttons: 1 });
    await sleep(70);
    await sendMouse('mouseReleased', cx + dx, cy + dy, { buttons: 0, clickCount: 1 });
  }

  /** Drag a real DOM element with CDP touch events (fires pointerdown/move/up, pointerType: touch). */
  async touchDragElement(expression, dx, dy) {
    const rect = await this.evaluate(`(() => {
      const list = document.querySelectorAll(${JSON.stringify(expression)});
      const el = list[list.length - 1];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    })()`);
    if (!rect) throw new Error(`Element not found for touch drag: ${expression}`);
    const cx = Math.round(rect.x + rect.w / 2);
    const cy = Math.round(rect.y + rect.h * 0.32);
    const touch = (type, x, y) =>
      this.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 }],
      });
    await touch('touchStart', cx, cy);
    await touch('touchMove', Math.round(cx + dx * 0.5), Math.round(cy + dy * 0.5));
    await sleep(60);
    await touch('touchMove', cx + dx, cy + dy);
    await sleep(60);
    await touch('touchEnd', cx + dx, cy + dy);
  }

  async dragCanvas(selector, dx, dy) {
    const rect = await this.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    const cx = Math.round(rect.x + rect.w / 2);
    const cy = Math.round(rect.y + rect.h / 2);
    const sendMouse = (type, x, y, extra = {}) =>
      this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
    await sendMouse('mouseMoved', cx, cy);
    await sendMouse('mousePressed', cx, cy, { buttons: 1, clickCount: 1 });
    await sendMouse('mouseMoved', cx + dx * 0.5, cy + dy * 0.5, { buttons: 1 });
    await sleep(80);
    await sendMouse('mouseMoved', cx + dx, cy + dy, { buttons: 1 });
    await sendMouse('mouseReleased', cx + dx, cy + dy, { buttons: 0, clickCount: 1 });
  }

  async screenshotElement(selector) {
    const rect = await this.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: r.width, height: r.height, dpr: window.devicePixelRatio || 1 }; })()`,
    );
    if (!rect || rect.width < 50 || rect.height < 50) throw new Error(`Cannot screenshot missing element ${selector}`);
    // Capture the whole viewport and crop in Node using viewport coordinates.
    // CDP's clip coordinates are ambiguous when captureBeyondViewport / scrollY vary;
    // cropping from the full viewport PNG is consistent for both top-of-page and scrolled elements.
    const res = await this.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    });
    const full = PNG.sync.read(Buffer.from(res.data, 'base64'));
    const sx = Math.round(rect.x * rect.dpr);
    const sy = Math.round(rect.y * rect.dpr);
    const sw = Math.round(rect.width * rect.dpr);
    const sh = Math.round(rect.height * rect.dpr);
    const out = new PNG({ width: sw, height: sh });
    for (let y = 0; y < sh; y++) {
      const srcY = Math.min(full.height - 1, sy + y);
      for (let x = 0; x < sw; x++) {
        const srcX = Math.min(full.width - 1, sx + x);
        const si = (srcY * full.width + srcX) * 4;
        const di = (y * sw + x) * 4;
        out.data[di] = full.data[si];
        out.data[di + 1] = full.data[si + 1];
        out.data[di + 2] = full.data[si + 2];
        out.data[di + 3] = 255;
      }
    }
    return out;
  }

  close() {
    try {
      this.ws.close();
    } catch {
      /* noop */
    }
  }
}

function decodePng(png) {
  const data = new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length);
  return jsQR(data, png.width, png.height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
}

/** Fraction of pixels that differ noticeably between two same-size PNGs. */
function pngDiffRatio(a, b) {
  if (a.width !== b.width || a.height !== b.height) return 1;
  let changed = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (d > 30) changed++;
  }
  return changed / (a.width * a.height);
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-e2e-'));
  const dataFile = path.join(tmpDir, 'bouquets.json');
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const logs = [];

  console.log('▶ Starting BLOOM STUDIO production server on', base);
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_OPTIONS: '',
      PORT: String(port),
      DATA_FILE: dataFile,
      PUBLIC_BASE_URL: base,
      DEEPSEEK_API_KEY: '',
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      HTTP_PROXY: '',
      HTTPS_PROXY: '',
      http_proxy: '',
      https_proxy: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (d) => logs.push(String(d)));
  server.stderr.on('data', (d) => logs.push(String(d)));

  let chrome;
  let cdp;
  const cleanup = async () => {
    cdp?.close();
    if (chrome && chrome.exitCode === null) {
      chrome.kill('SIGKILL');
    }
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await sleep(300);
      if (server.exitCode === null) server.kill('SIGKILL');
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  };

  try {
    const start = Date.now();
    while (Date.now() - start < 90000) {
      try {
        const res = await fetch(`${base}/api/health`);
        if (res.ok) break;
      } catch {
        /* not ready */
      }
      if (server.exitCode !== null) throw new Error(`Server exited early: ${logs.join('')}`);
      await sleep(250);
    }
    console.log('✓ API health OK');

    const chromePath = findChrome();
    chrome = spawn(
      chromePath,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--no-first-run',
        '--no-default-browser-check',
        '--no-proxy-server',
        '--disable-background-networking',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--window-size=1440,960',
        '--remote-debugging-port=0',
        `--user-data-dir=${path.join(tmpDir, 'chrome-profile')}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );

    const wsBrowserUrl = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error(`Chrome DevTools endpoint timeout: ${buf}`)), 30000);
      chrome.stderr.on('data', (d) => {
        buf += String(d);
        const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
      chrome.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited early (${code}): ${buf}`));
      });
    });
    const portMatch = wsBrowserUrl.match(/127\.0\.0\.1:(\d+)/);
    const cdpPort = portMatch[1];
    let pageTarget;
    for (let i = 0; i < 40 && !pageTarget; i++) {
      const list = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
      pageTarget = list.find((t) => t.type === 'page');
      if (!pageTarget) await sleep(250);
    }
    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
    console.log('✓ Headless Chrome connected');

    // 1. Studio loads with 35 flower species and starter bouquet.
    await cdp.send('Page.navigate', { url: `${base}/studio` });
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 45000, '35 flower cards in library');

    // 1a. Overall guide auto-opens on first studio entry, dismissible and reopenable.
    await cdp.waitFor(`!!document.querySelector('.guide-modal')`, 10000, 'overall guide auto-opens');
    const guideInfo = await cdp.evaluate(`(() => {
      const m = document.querySelector('.guide-modal');
      return { sections: m.querySelectorAll('.guide-section').length, text: m.textContent };
    })()`);
    assert(guideInfo.sections >= 7, `guide should have 7+ sections, got ${guideInfo.sections}`);
    assert(guideInfo.text.includes('flowers') && guideInfo.text.includes('paper') && guideInfo.text.includes('ribbon'),
      'guide should cover flowers / paper / ribbon');
    await cdp.click(`document.querySelector('.guide-start')`);
    await cdp.waitFor(`!document.querySelector('.guide-modal')`, 6000, 'guide dismissed');
    await cdp.click(`document.querySelector('.studio-guide-btn')`);
    await cdp.waitFor(`!!document.querySelector('.guide-modal')`, 6000, 'guide reopened from top-right');
    await cdp.click(`document.querySelector('.guide-modal .modal-close')`);
    await cdp.waitFor(`!document.querySelector('.guide-modal')`, 6000, 'guide closed again');
    const viewSwitchCount = await cdp.evaluate(`document.querySelectorAll('.view-switch').length`);
    assert(viewSwitchCount === 0, `studio should not render Front / Side / Top switcher, got ${viewSwitchCount}`);
    console.log('✓ Overall guide auto-opens (7 sections), can be reopened from top-right, and view switcher is gone');

    const stemCount = await cdp.evaluate(`document.querySelectorAll('.flower-anchor').length`);
    assert(stemCount >= 7, `starter bouquet should have stems, got ${stemCount}`);
    console.log(`✓ Studio library has 35 species, starter bouquet has ${stemCount} flowers`);

    // Language switch keeps progress.
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '中文')`);
    await cdp.waitFor(`document.documentElement.lang === 'zh-CN'`);
    const afterLangCount = await cdp.evaluate(`document.querySelectorAll('.flower-anchor').length`);
    assert(afterLangCount === stemCount, 'language switch must preserve bouquet progress');
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'EN')`);
    await cdp.waitFor(`document.documentElement.lang === 'en'`);
    console.log('✓ EN / 中文 switch preserves editing progress');

    // 1b. Real interactive studio editing (proves this is not a static prototype).
    const baseCount = stemCount;
    const poseOfSelected = () => cdp.evaluate(`(() => {
      const a = document.querySelector('.flower-anchor.is-selected');
      if (!a) return null;
      return { left: parseFloat(a.style.left), top: parseFloat(a.style.top), id: a.dataset.flowerId };
    })()`);

    // (a) Add a flower by clicking a library card.
    await cdp.click(`document.querySelectorAll('.flower-card-btn')[0]`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${baseCount + 1}`, 10000, 'flower added via library click');
    await cdp.waitFor(`!!document.querySelector('.flower-anchor.is-selected') && !!document.querySelector('.inspector')`, 10000, 'added flower auto-selected with inspector');
    console.log('✓ Library click adds a flower and opens its inspector');

    // (b) Drag the selected flower with real mouse input.
    const beforeDrag = await poseOfSelected();
    await cdp.dragElement('.flower-anchor.is-selected .flower-rotor', 46, -32);
    await sleep(180);
    const afterDrag = await poseOfSelected();
    assert(afterDrag && afterDrag.id === beforeDrag.id, 'selected flower stays selected during drag');
    assert(Math.abs(afterDrag.left - beforeDrag.left) > 8 || Math.abs(afterDrag.top - beforeDrag.top) > 8,
      `drag should move the flower (${JSON.stringify(beforeDrag)} → ${JSON.stringify(afterDrag)})`);
    console.log('✓ Canvas pointer-drag repositions the selected flower');

    // (c) Keyboard arrow nudge.
    const beforeKey = await poseOfSelected();
    await cdp.pressKey('ArrowRight');
    await sleep(120);
    const afterKey = await poseOfSelected();
    assert(afterKey.left > beforeKey.left, `ArrowRight should nudge x (${beforeKey.left} → ${afterKey.left})`);
    console.log('✓ Keyboard arrow shortcut nudges the selected flower');

    // (d) Scale / rotation / depth sliders and layer ordering.
    const rangeCount = await cdp.evaluate(`document.querySelectorAll('.inspector .pixel-range').length`);
    assert(rangeCount === 3, `inspector should have 3 sliders, got ${rangeCount}`);
    await cdp.setRange(`document.querySelector('.inspector input[aria-label="Size"]')`, 1.72);
    await cdp.setRange(`document.querySelector('.inspector input[aria-label="Angle"]')`, 37);
    await sleep(120);
    const sliderOutputs = await cdp.evaluate(`Array.from(document.querySelectorAll('.inspector .control-label output')).map(o => o.textContent.trim())`);
    assert(sliderOutputs.some(s => s.includes('×1.72')) && sliderOutputs.some(s => s.includes('37°')),
      `scale/rotation outputs should reflect slider changes, got ${JSON.stringify(sliderOutputs)}`);
    await cdp.click(`document.querySelectorAll('.layer-buttons .mini-action')[0]`);
    await sleep(120);
    const depthAfter = await cdp.evaluate(`document.querySelectorAll('.inspector .control-label output')[2]?.textContent.trim()`);
    assert(depthAfter && depthAfter.includes('1 /'), `send-back should move flower to back layer, got ${depthAfter}`);
    console.log('✓ Scale, rotation and depth controls update the selected flower');

    // (e) Duplicate & remove.
    await cdp.click(`document.querySelector('.inspector-actions .pixel-btn-glass')`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${baseCount + 2}`, 10000, 'duplicate adds a flower');
    await cdp.click(`document.querySelector('.inspector-actions .pixel-btn-danger')`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${baseCount + 1}`, 10000, 'remove deletes a flower');
    console.log('✓ Duplicate and remove change flower count');

    // (f) Undo / Redo via toolbar.
    await cdp.click(`document.querySelectorAll('.history-controls .icon-btn')[0]`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${baseCount + 2}`, 10000, 'undo restores removed flower');
    await cdp.click(`document.querySelectorAll('.history-controls .icon-btn')[1]`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${baseCount + 1}`, 10000, 'redo re-applies removal');
    console.log('✓ Undo / Redo restore and re-apply edits');

    // Selecting a flower by clicking it, then remove the extra flower so the saved
    // bouquet keeps the starter stem count (Redo clears selection via removeFlower).
    await cdp.clickElement('.flower-anchor.is-interactive .flower-rotor');
    await cdp.waitFor(`!!document.querySelector('.flower-anchor.is-selected') && !!document.querySelector('.inspector')`, 8000, 'canvas click selects a flower');
    await cdp.click(`document.querySelector('.inspector-actions .pixel-btn-danger')`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${baseCount}`, 10000, 'back to starter count');
    console.log('✓ Canvas click selects a flower for editing');

    // (g) Size, wrapping paper & ribbon switching with live preview.
    await cdp.click(`document.querySelectorAll('.size-card')[2]`); // grand
    await cdp.waitFor(`document.querySelectorAll('.size-card')[2].classList.contains('is-active')`, 8000, 'grand size active');
    await cdp.click(`document.querySelectorAll('.paper-option')[1]`); // ivory
    await cdp.waitFor(`document.querySelectorAll('.paper-option')[1].classList.contains('is-active')`, 8000, 'ivory paper active');
    await cdp.click(`document.querySelectorAll('.ribbon-option')[1]`); // silk
    await cdp.waitFor(`document.querySelectorAll('.ribbon-option')[1].classList.contains('is-active')`, 8000, 'silk ribbon active');
    const wrapFrontFill = await cdp.evaluate(`Array.from(document.querySelectorAll('.wrap-layer-front rect')).map(r => r.getAttribute('fill')).filter(Boolean).join(',')`);
    assert(wrapFrontFill.length > 0, 'wrapping preview renders paper/ribbon rects');
    console.log('✓ Size, paper and ribbon switching updates live preview');

    // (h) Blooms-over-paper: once the selected flower is on the top layer,
    //     pressing bring-forward again puts flower heads in front of the paper.
    assert(!(await cdp.evaluate(`!!document.querySelector('.bloom-overlay-layer')`)), 'bloom overlay off by default');
    const standaloneBlooms = await cdp.evaluate(`document.querySelectorAll('.layer-toggle, .quick-blooms-over-paper').length`);
    assert(standaloneBlooms === 0, `standalone blooms-over-paper buttons should be removed, got ${standaloneBlooms}`);
    await cdp.clickElement('.flower-anchor.is-interactive .flower-rotor');
    await cdp.waitFor(`!!document.querySelector('.quick-bring-front')`, 8000, 'quick bring-forward available for blooms test');
    for (let i = 0; i < 2; i += 1) {
      if (await cdp.evaluate(`!!document.querySelector('.bloom-overlay-layer')`)) break;
      await cdp.click(`document.querySelector('.quick-bring-front')`);
      await sleep(150);
    }
    await cdp.waitFor(`!!document.querySelector('.bloom-overlay-layer')`, 8000, 'bloom overlay enabled by bring-forward again');
    const overlayCount = await cdp.evaluate(`document.querySelectorAll('.bloom-overlay-anchor').length`);
    assert(overlayCount === baseCount, `bloom overlay should mirror all ${baseCount} flowers, got ${overlayCount}`);
    console.log('✓ Bring-forward on the top flower toggles blooms-over-paper in front');

    // 2. Open message modal, test AI offline generation, write a personal message, and bloom (save).
    await cdp.click(`document.querySelector('.studio-finish-btn')`);
    await cdp.waitFor(`!!document.querySelector('.message-modal textarea')`, 15000, 'message modal textarea');
    await cdp.click(`document.querySelectorAll('.message-tab')[1]`);
    await cdp.waitFor(`!!document.querySelector('.generate-btn')`, 8000, 'AI tab generate button');
    await cdp.click(`document.querySelector('.generate-btn')`);
    await cdp.waitFor(`(document.querySelector('#bouquet-message')?.value || '').length > 0 && !!document.querySelector('.ai-provider-badge')`, 20000, 'offline AI message generated');
    const aiProvider = await cdp.evaluate(`document.querySelector('.ai-provider-badge')?.className || ''`);
    assert(aiProvider.includes('provider-local'), `offline fallback should be local provider, got ${aiProvider}`);
    const aiMessage = await cdp.evaluate(`document.querySelector('#bouquet-message').value`);
    assert(aiMessage.length > 5, 'AI generated a non-empty message');
    await cdp.click(`document.querySelectorAll('.message-tab')[0]`);
    console.log('✓ AI message generator produces an offline message with provider badge');

    const customMessage = 'E2E bouquet message — made with love and pixel petals.';
    await cdp.evaluate(`(() => {
      const ta = document.querySelector('.message-modal textarea');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, ${JSON.stringify(customMessage)});
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      return ta.value;
    })()`);
    await cdp.click(`document.querySelector('.modal-foot .pixel-btn-primary')`);
    await cdp.waitFor(`location.pathname.startsWith('/result/') && !!document.querySelector('.result-canvas canvas')`, 45000, 'result page navigation');
    await cdp.waitFor(`(document.querySelector('.share-url')?.textContent || '').includes('http')`, 20000, 'share URL rendered');
    const shareUrl = await cdp.evaluate(`document.querySelector('.share-url').textContent.trim()`);
    assert(shareUrl === `${base}/gift/` + shareUrl.split('/').pop(), 'share URL matches public gift route');
    console.log('✓ Bouquet saved via UI → result page:', shareUrl);

    // 3b. When a physical LAN interface exists, the phone-scan QR decodes to the LAN gift URL.
    const lanUrls = await cdp.evaluate(`fetch('/api/network').then(r => r.json()).then(d => d.lanUrls || [])`);
    if (lanUrls.length > 0) {
      await cdp.waitFor(`!!document.querySelector('.lan-scan-qr')`, 10000, 'LAN phone-scan QR');
      const lanCard = await cdp.evaluate(`({ src: document.querySelector('.lan-scan-qr')?.src || '', link: document.querySelector('.lan-scan-link code')?.textContent.trim() || '' })`);
      assert(lanCard.src.startsWith('data:image/png;base64,'), 'LAN phone QR is a PNG data URL');
      const lanDecoded = decodePng(PNG.sync.read(Buffer.from(lanCard.src.split(',')[1], 'base64')));
      assert(lanDecoded === lanCard.link, `LAN phone QR should decode to its displayed link, got ${lanDecoded}`);
      assert(lanDecoded.endsWith('/gift/' + shareUrl.split('/').pop()), `LAN phone QR should point to the same bouquet, got ${lanDecoded}`);
      console.log('✓ LAN phone-scan QR decodes via jsQR:', lanDecoded);
    }

    // 3. Top View 3D sculpture decodes with a real decoder.
    await cdp.waitFor(`document.querySelector('.view-badge')?.textContent.includes('SCAN') || document.querySelector('.view-badge')?.textContent.includes('扫码')`, 15000, 'scan badge');
    await sleep(500);
    let decoded = decodePng(await cdp.screenshotElement('.result-viewport'));
    assert(decoded === shareUrl, `Top View render should decode to share URL, got ${decoded}`);
    console.log('✓ Top View 3D voxel render decodes via jsQR:', decoded);

    // Flat QR fallback also decodes (decode the PNG data URL directly in Node).
    const flatSrc = await cdp.evaluate(`document.querySelector('.flat-qr-img')?.src || ''`);
    assert(flatSrc.startsWith('data:image/png;base64,'), 'flat QR image is a PNG data URL');
    const flatPng = PNG.sync.read(Buffer.from(flatSrc.split(',')[1], 'base64'));
    const flatResult = decodePng(flatPng);
    assert(flatResult === shareUrl, `flat QR fallback decodes to share URL, got ${flatResult}`);
    console.log('✓ Flat QR fallback decodes via jsQR');

    // 4. Switch to 3D, orbit with real mouse input, return to Top, decode again.
    await cdp.click(`Array.from(document.querySelectorAll('.scene-btn')).find(b => b.textContent.trim() === '3D')`);
    await sleep(500);
    await cdp.dragCanvas('.result-canvas canvas', 140, 60);
    await sleep(300);
    await cdp.click(`Array.from(document.querySelectorAll('.scene-btn')).find(b => b.textContent.trim() === 'Top')`);
    await sleep(700);
    decoded = decodePng(await cdp.screenshotElement('.result-viewport'));
    assert(decoded === shareUrl, `Top View after 3D orbit should decode, got ${decoded}`);
    console.log('✓ 3D orbit → Top View still decodes via jsQR');

    // 5. Public gift page loads the exact saved bouquet and message (in Chinese).
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '中文')`);
    await cdp.waitFor(`document.documentElement.lang === 'zh-CN'`);
    await cdp.send('Page.navigate', { url: shareUrl });
    await cdp.waitFor(`document.querySelector('h1')?.textContent.includes('有人为你') && !!document.querySelector('.gift-canvas canvas')`, 45000, 'gift page in Chinese');
    const giftMessage = await cdp.evaluate(`document.querySelector('.gift-message-text')?.textContent.trim()`);
    assert(giftMessage === customMessage, `gift message should match original, got ${giftMessage}`);
    const giftApi = await fetch(`${base}/api/bouquets/${shareUrl.split('/').pop()}`).then((r) => r.json());
    assert(giftApi.bouquet.flowers.length === stemCount, 'gift API flowers match original bouquet');
    assert(giftApi.bouquet.bouquet_size === 'grand', `edited size should persist, got ${giftApi.bouquet.bouquet_size}`);
    assert(giftApi.bouquet.wrapping_paper?.type === 'ivory', `edited paper should persist, got ${giftApi.bouquet.wrapping_paper?.type}`);
    assert(giftApi.bouquet.ribbon?.type === 'silk', `edited ribbon should persist, got ${giftApi.bouquet.ribbon?.type}`);
    assert(giftApi.bouquet.blooms_over_paper === true, 'blooms-over-paper layer option should persist');
    console.log('✓ Public gift page reconstructs original bouquet, colour, wrapping and exact message');

    // 6. Mobile layout + touch interaction (390×844).
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: `${base}/studio` });
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 45000, 'mobile studio');
    const overflowStudio = await cdp.evaluate(`document.documentElement.scrollWidth - window.innerWidth`);
    assert(overflowStudio <= 1, `mobile studio horizontal overflow = ${overflowStudio}px`);

    // Mobile tabs switch library / canvas / style panels.
    const tabCount = await cdp.evaluate(`document.querySelectorAll('.mobile-tab').length`);
    assert(tabCount === 3, `mobile tabs should be 3, got ${tabCount}`);
    await cdp.click(`document.querySelectorAll('.mobile-tab')[0]`);
    await cdp.waitFor(`document.querySelector('.library-col').classList.contains('is-mobile-active')`, 8000, 'mobile library tab');
    await cdp.click(`document.querySelectorAll('.mobile-tab')[2]`);
    await cdp.waitFor(`document.querySelector('.right-col').classList.contains('is-mobile-active')`, 8000, 'mobile style tab');
    await cdp.click(`document.querySelectorAll('.mobile-tab')[1]`);
    await cdp.waitFor(`document.querySelector('.canvas-col').classList.contains('is-mobile-active')`, 8000, 'mobile canvas tab');
    console.log('✓ Mobile 390×844 tabs switch library / canvas / style');

    // Touch-drag a flower on the mobile canvas (real CDP touch events → pointer events).
    const touchBefore = await cdp.evaluate(`(() => {
      const a = document.querySelector('.flower-anchor.is-selected');
      return a ? { left: parseFloat(a.style.left), top: parseFloat(a.style.top), id: a.dataset.flowerId } : null;
    })()`);
    // Ensure a flower is selected first via touch.
    await cdp.touchDragElement('.flower-anchor.is-interactive .flower-rotor', 0, 0);
    await sleep(120);
    const selectedAfterTouch = await cdp.evaluate(`(() => {
      const a = document.querySelector('.flower-anchor.is-selected');
      return a ? { left: parseFloat(a.style.left), top: parseFloat(a.style.top), id: a.dataset.flowerId } : null;
    })()`);
    assert(selectedAfterTouch, 'touch should select a flower on mobile canvas');
    await cdp.touchDragElement('.flower-anchor.is-selected .flower-rotor', 34, -24);
    await sleep(180);
    const touchAfter = await cdp.evaluate(`(() => {
      const a = document.querySelector('.flower-anchor.is-selected');
      return a ? { left: parseFloat(a.style.left), top: parseFloat(a.style.top), id: a.dataset.flowerId } : null;
    })()`);
    assert(touchAfter && touchAfter.id === selectedAfterTouch.id, 'touch drag keeps selection');
    assert(Math.abs(touchAfter.left - selectedAfterTouch.left) > 6 || Math.abs(touchAfter.top - selectedAfterTouch.top) > 6,
      `touch drag should move the flower (${JSON.stringify(selectedAfterTouch)} → ${JSON.stringify(touchAfter)})`);
    console.log('✓ Mobile touch-drag repositions a flower');

    await cdp.send('Page.navigate', { url: shareUrl });
    await cdp.waitFor(`!!document.querySelector('.gift-canvas canvas')`, 45000, 'mobile gift page');
    const overflowGift = await cdp.evaluate(`document.documentElement.scrollWidth - window.innerWidth`);
    assert(overflowGift <= 1, `mobile gift horizontal overflow = ${overflowGift}px`);
    console.log('✓ Mobile 390×844 layouts have no horizontal overflow');

    // Mobile 3D scene touch-orbit: turn off auto-rotate, drag with real CDP touch, confirm canvas changes.
    await cdp.click(`document.querySelector('.scene-controls button[aria-pressed="true"]')`);
    await sleep(500);
    const giftBeforeOrbit = await cdp.screenshotElement('.gift-canvas');
    await cdp.touchDragElement('.gift-canvas canvas', 120, -30);
    await sleep(700);
    const giftAfterOrbit = await cdp.screenshotElement('.gift-canvas');
    const orbitDiff = pngDiffRatio(giftBeforeOrbit, giftAfterOrbit);
    assert(orbitDiff > 0.008, `mobile 3D touch-orbit should rotate the bouquet (pixel diff=${orbitDiff})`);
    console.log(`✓ Mobile 3D touch-orbit rotates the gift bouquet (diff=${(orbitDiff * 100).toFixed(1)}%)`);

    // 7. Desktop regression: language persistence, search/filter, colour swatches,
    //    clear/reset, keyboard shortcuts, view switching, deep link.
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `${base}/studio` });
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 45000, 'desktop studio reload');
    await dismissGuideIfOpen(cdp);

    // Language preference persists across a full reload (localStorage).
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '中文')`);
    await cdp.waitFor(`document.documentElement.lang === 'zh-CN'`);
    await cdp.send('Page.reload', { ignoreCache: true });
    await cdp.waitFor(`document.documentElement.lang === 'zh-CN' && document.querySelectorAll('.flower-card').length === 35`, 45000, 'language preference persisted after reload');
    await dismissGuideIfOpen(cdp);
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'EN')`);
    await cdp.waitFor(`document.documentElement.lang === 'en'`);
    console.log('✓ Language preference and draft persist across full reload');

    // Search & category filtering.
    await cdp.evaluate(`(() => {
      const inp = document.querySelector('.search-box input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'rose');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(150);
    const filtered = await cdp.evaluate(`document.querySelectorAll('.flower-card').length`);
    assert(filtered > 0 && filtered < 35, `search 'rose' should narrow the library, got ${filtered}`);
    await cdp.click(`document.querySelector('.search-clear')`);
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 8000, 'clear search');
    await cdp.click(`document.querySelectorAll('.category-tab')[1]`); // focal
    await sleep(150);
    const focalCount = await cdp.evaluate(`document.querySelectorAll('.flower-card').length`);
    assert(focalCount === 12, `focal category should have 12 species, got ${focalCount}`);
    await cdp.click(`document.querySelectorAll('.category-tab')[0]`); // all
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 8000, 'all category');
    console.log('✓ Library search and category filter narrow species correctly');

    // Colour swatch changes the next added flower's colour (and selected flower colour).
    await cdp.click(`document.querySelector('.flower-card-btn')`);
    await cdp.waitFor(`!!document.querySelector('.flower-anchor.is-selected')`, 8000, 'colour test selected flower');
    const swatchCount = await cdp.evaluate(`document.querySelectorAll('.inspector-swatches .swatch-dot').length`);
    assert(swatchCount >= 2, `selected flower should have multiple colour swatches, got ${swatchCount}`);
    const activeIdx = await cdp.evaluate(`Array.from(document.querySelectorAll('.inspector-swatches .swatch-dot')).findIndex(s => s.classList.contains('is-active'))`);
    const nextIdx = (activeIdx + 1) % swatchCount;
    await cdp.click(`document.querySelectorAll('.inspector-swatches .swatch-dot')[${nextIdx}]`);
    await sleep(120);
    const afterColor = await cdp.evaluate(`Array.from(document.querySelectorAll('.inspector-swatches .swatch-dot')).findIndex(s => s.classList.contains('is-active'))`);
    assert(afterColor === nextIdx && afterColor !== activeIdx, `clicking colour swatch ${nextIdx} should switch from ${activeIdx}, got ${afterColor}`);
    console.log('✓ Colour swatch updates the selected flower');

    // Clear all → 0 stems, Reset → starter stems (draft recovery).
    await cdp.click(`document.querySelector('.comp-clear')`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === 0`, 10000, 'clear all');
    await cdp.click(`document.querySelector('.comp-actions .pixel-btn-glass')`); // reset
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${stemCount}`, 10000, 'reset to starter bouquet');
    console.log('✓ Clear All and Reset work');

    // Keyboard shortcuts: rotate [ ], scale + -, Delete, Esc, Ctrl+Z undo.
    await cdp.clickElement('.flower-anchor.is-interactive .flower-rotor');
    await cdp.waitFor(`!!document.querySelector('.flower-anchor.is-selected')`, 8000, 'keyboard test selection');
    const angleBefore = await cdp.evaluate(`document.querySelectorAll('.inspector .control-label output')[1]?.textContent.trim()`);
    await cdp.pressKey(']');
    await sleep(100);
    const angleAfter = await cdp.evaluate(`document.querySelectorAll('.inspector .control-label output')[1]?.textContent.trim()`);
    assert(angleBefore !== angleAfter, `']' should rotate flower (${angleBefore} → ${angleAfter})`);
    await cdp.pressKey('Delete');
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${stemCount - 1}`, 10000, 'Delete removes selected flower');
    await cdp.pressKey('z', 2); // Ctrl+Z
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${stemCount}`, 10000, 'Ctrl+Z undoes delete');
    await cdp.pressKey('Escape');
    await cdp.waitFor(`!document.querySelector('.flower-anchor.is-selected')`, 8000, 'Escape clears selection');
    console.log('✓ Keyboard shortcuts rotate, delete, undo and deselect');

    // Selected-flower quick controls (top-left: zoom in / zoom out / remove; top-right: rotate, layers; bring-forward again toggles blooms-over-paper).
    await cdp.clickElement('.flower-anchor.is-interactive .flower-rotor');
    await cdp.waitFor(`!!document.querySelector('.flower-anchor.is-selected') && !!document.querySelector('.flower-quick-left') && !!document.querySelector('.flower-quick-right')`, 8000, 'quick controls appear on selection');
    const quickCount = await cdp.evaluate(`document.querySelectorAll('.flower-quick-bar .icon-btn').length`);
    assert(quickCount === 7, `expected 7 quick buttons (3 left + 4 right), got ${quickCount}`);
    const noStandaloneBlooms = await cdp.evaluate(`document.querySelectorAll('.layer-toggle, .quick-blooms-over-paper').length`);
    assert(noStandaloneBlooms === 0, `standalone blooms-over-paper buttons should stay removed, got ${noStandaloneBlooms}`);
    const readScale = () => cdp.evaluate(`document.querySelectorAll('.inspector .control-label output')[0]?.textContent.trim() || ''`);
    const readAngle = () => cdp.evaluate(`document.querySelectorAll('.inspector .control-label output')[1]?.textContent.trim() || ''`);
    const readDepth = () => cdp.evaluate(`document.querySelectorAll('.inspector .control-label output')[2]?.textContent.trim() || ''`);
    const scaleBefore = await readScale();
    await cdp.click(`document.querySelector('.quick-zoom-in')`);
    await sleep(120);
    const scaleAfter = await readScale();
    assert(scaleBefore !== scaleAfter, `quick zoom-in should enlarge flower (${scaleBefore} → ${scaleAfter})`);
    await cdp.click(`document.querySelector('.quick-zoom-out')`);
    await sleep(120);
    const scaleRestored = await readScale();
    assert(scaleRestored === scaleBefore, `quick zoom-out should restore scale (${scaleAfter} → ${scaleRestored})`);
    const angle0 = await readAngle();
    await cdp.click(`document.querySelector('.quick-rotate-right')`);
    await sleep(120);
    const angle1 = await readAngle();
    assert(angle0 !== angle1, `quick rotate-right should change angle (${angle0} → ${angle1})`);
    await cdp.click(`document.querySelector('.quick-rotate-left')`);
    await sleep(120);
    const angleRestored = await readAngle();
    assert(angleRestored === angle0, `quick rotate-left should restore angle (${angle1} → ${angleRestored})`);
    await cdp.click(`document.querySelector('.quick-send-back')`);
    await sleep(120);
    const depthBack = await readDepth();
    assert(depthBack.startsWith('1 /'), `quick send-back should move flower to back layer, got ${depthBack}`);
    await cdp.click(`document.querySelector('.quick-bring-front')`);
    await sleep(120);
    const depthFront = await readDepth();
    assert(depthFront.startsWith(`${stemCount} /`), `quick bring-front should move flower to front layer, got ${depthFront}`);
    const overlayBefore = await cdp.evaluate(`!!document.querySelector('.bloom-overlay-layer')`);
    await cdp.click(`document.querySelector('.quick-bring-front')`);
    await sleep(150);
    const overlayToggled = await cdp.evaluate(`!!document.querySelector('.bloom-overlay-layer')`);
    assert(overlayToggled === !overlayBefore, 'pressing bring-forward again on the top flower should toggle blooms-over-paper');
    await cdp.click(`document.querySelector('.quick-bring-front')`);
    await sleep(150);
    const overlayRestored = await cdp.evaluate(`!!document.querySelector('.bloom-overlay-layer')`);
    assert(overlayRestored === overlayBefore, 'pressing bring-forward again should toggle blooms-over-paper back');
    await cdp.click(`document.querySelector('.quick-remove')`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor:not(.bloom-overlay-anchor)').length === ${stemCount - 1}`, 8000, 'quick remove deletes flower');
    await cdp.pressKey('z', 2);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor:not(.bloom-overlay-anchor)').length === ${stemCount}`, 8000, 'undo restores quick-removed flower');
    console.log('✓ Selected-flower quick controls zoom, rotate, reorder, toggle blooms-over-paper and remove');

    // 3D Pixel preview renders the current bouquet with the gift-page 3D sculpture.
    await cdp.click(`document.querySelector('.studio-preview-btn')`);
    await cdp.waitFor(`!!document.querySelector('.preview3d-modal canvas')`, 15000, '3D Pixel preview canvas');
    const previewControls = await cdp.evaluate(`document.querySelectorAll('.preview3d-controls button').length`);
    assert(previewControls >= 4, `3D preview should expose camera controls, got ${previewControls}`);
    await cdp.click(`document.querySelector('.preview3d-modal .modal-close')`);
    // Software WebGL in headless Chrome renders slowly, so the exit animation may need extra time.
    await cdp.waitFor(`!document.querySelector('.preview3d-modal')`, 30000, '3D preview closed');
    console.log('✓ 3D Pixel preview renders the current bouquet sculpture');

    // Canvas zoom controls still work.
    const zoomBefore = await cdp.evaluate(`document.querySelector('.zoom-value')?.textContent.trim()`);
    await cdp.click(`document.querySelectorAll('.zoom-controls .icon-btn')[1]`); // zoom in
    await sleep(100);
    const zoomAfter = await cdp.evaluate(`document.querySelector('.zoom-value')?.textContent.trim()`);
    assert(zoomBefore !== zoomAfter, `zoom in should change zoom value (${zoomBefore} → ${zoomAfter})`);
    console.log('✓ Canvas zoom works');

    // Deep link /studio?flower=rose adds that flower once.
    await cdp.send('Page.navigate', { url: `${base}/studio?flower=rose` });
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${stemCount + 1}`, 20000, 'deep link adds rose');
    await dismissGuideIfOpen(cdp);
    await cdp.waitFor(`location.pathname === '/studio'`, 8000, 'deep link query cleared');
    console.log('✓ /studio?flower=rose deep link adds a flower and cleans the URL');

    // 8. Homepage SCAN TO BLOOM pixel QR is a real, scannable QR (not decorative).
    await cdp.send('Page.navigate', { url: base });
    await cdp.waitFor(`!!document.querySelector('.qr-pixel-preview')`, 30000, 'homepage pixel QR');
    await cdp.evaluate(`document.querySelector('.scan-frame').scrollIntoView({ block: 'center' })`);
    await cdp.waitFor(`(() => { const el = document.querySelector('.scan-visual'); return el && parseFloat(getComputedStyle(el).opacity) > 0.99; })()`, 15000, 'scan visual revealed');
    await sleep(700);
    const homeQrDecoded = decodePng(await cdp.screenshotElement('.qr-pixel-preview'));
    assert(homeQrDecoded === `${base}/studio`, `homepage pixel QR should decode to studio URL, got ${homeQrDecoded}`);
    console.log('✓ Homepage SCAN TO BLOOM pixel QR decodes via jsQR:', homeQrDecoded);

    // 9. Robustness edge cases: corrupt draft, invalid deep link, empty bouquet guard.
    await cdp.evaluate(`localStorage.setItem('bloom-studio-draft-v1', '{corrupt json')`);
    await cdp.send('Page.navigate', { url: `${base}/studio` });
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 45000, 'studio recovers from corrupt draft');
    const recoveredStems = await cdp.evaluate(`document.querySelectorAll('.flower-anchor').length`);
    assert(recoveredStems === 13, `corrupt draft should fall back to starter bouquet (13), got ${recoveredStems}`);
    console.log('✓ Corrupt localStorage draft falls back to starter bouquet without crashing');

    await cdp.send('Page.navigate', { url: `${base}/studio?flower=not_a_real_species` });
    await cdp.waitFor(`location.pathname === '/studio' && !location.search`, 15000, 'invalid deep link cleans URL');
    const invalidLinkStems = await cdp.evaluate(`document.querySelectorAll('.flower-anchor').length`);
    assert(invalidLinkStems === 13, `invalid ?flower= should not add a flower, got ${invalidLinkStems}`);
    console.log('✓ Invalid ?flower= deep link is ignored and URL is cleaned');

    // Clear All then verify the finish button is disabled with a helpful hint.
    await cdp.click(`document.querySelector('.comp-clear')`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === 0`, 10000, 'clear all for empty-bouquet guard');
    const emptyState = await cdp.evaluate(`(() => { const b = document.querySelector('.studio-finish-btn'); return { count: document.querySelectorAll('.flower-anchor').length, disabled: b?.disabled, title: b?.getAttribute('title') || '' }; })()`);
    assert(emptyState.count === 0, `Clear All should leave 0 flowers, got ${emptyState.count}`);
    assert(emptyState.disabled === true && emptyState.title.length > 0, `finish button should be disabled with a hint on empty bouquet: ${JSON.stringify(emptyState)}`);
    console.log('✓ Empty bouquet disables the finish button with a bilingual hint');

    // 10. No uncaught exceptions or invalid SVG/DOM attribute errors across the whole run.
    assert(cdp.pageErrors.length === 0, `no runtime errors expected, got: ${cdp.pageErrors.join(' | ')}`);
    console.log('✓ Zero uncaught exceptions / invalid SVG attribute errors across all routes');

    console.log('\n✅ ALL E2E CHECKS PASSED');
  } catch (error) {
    console.error('\n❌ E2E FAILED:', error.message);
    if (logs.length) console.error('Server logs tail:\n', logs.slice(-12).join(''));
    await cleanup();
    process.exit(1);
  }

  await cleanup();
  process.exit(0);
}

main();
