/**
 * BLOOM STUDIO static single-file HTML end-to-end test (real Chrome via CDP + real jsQR).
 *
 * Serves ONLY outputs/bloom-studio-netlify.html (no backend, no /api routes) and
 * exercises the complete self-contained chain:
 *   studio edit → AI offline message → save (token) → Top View QR decode →
 *   gift URL → 3D spherical flower reconstruction → EN / 中文 → mobile.
 */
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HTML_FILE = path.join(ROOT, 'outputs/bloom-studio-netlify.html');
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
  throw new Error('Chrome / Chromium not found. Set CHROME_PATH.');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.pageErrors = [];
    this.apiRequests = [];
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
        const text = msg.params.entry.text || '';
        if (/attribute|negative|not valid|invalid value/i.test(text)) this.pageErrors.push(text);
      } else if (msg.method === 'Network.requestWillBeSent') {
        const url = msg.params?.request?.url || '';
        if (url.includes('/api/')) this.apiRequests.push(url);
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
        if (await this.evaluate(expression)) return true;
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
  async clickElement(selector) {
    const rect = await this.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    if (!rect) throw new Error(`Element not found for click: ${selector}`);
    const cx = Math.round(rect.x + rect.w / 2);
    const cy = Math.round(rect.y + rect.h * 0.32);
    const sendMouse = (type, x, y, extra = {}) => this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
    await sendMouse('mouseMoved', cx, cy);
    await sendMouse('mousePressed', cx, cy, { buttons: 1, clickCount: 1 });
    await sendMouse('mouseReleased', cx, cy, { buttons: 0, clickCount: 1 });
  }
  async dragCanvas(selector, dx, dy) {
    const rect = await this.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    const cx = Math.round(rect.x + rect.w / 2);
    const cy = Math.round(rect.y + rect.h / 2);
    const sendMouse = (type, x, y, extra = {}) => this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
    await sendMouse('mouseMoved', cx, cy);
    await sendMouse('mousePressed', cx, cy, { buttons: 1, clickCount: 1 });
    await sendMouse('mouseMoved', cx + dx * 0.5, cy + dy * 0.5, { buttons: 1 });
    await sleep(80);
    await sendMouse('mouseMoved', cx + dx, cy + dy, { buttons: 1 });
    await sendMouse('mouseReleased', cx + dx, cy + dy, { buttons: 0, clickCount: 1 });
  }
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
  async touch(type, points) {
    await this.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 6, radiusY: 6, force: 1 })),
    });
  }
  async screenshotElement(selector) {
    const rect = await this.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: r.width, height: r.height, dpr: window.devicePixelRatio || 1 }; })()`,
    );
    if (!rect || rect.width < 50 || rect.height < 50) throw new Error(`Cannot screenshot missing element ${selector}`);
    const res = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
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
async function decodeUntil(cdp, selector, expected, attempts = 6) {
  for (let i = 0; i < attempts; i++) {
    const got = decodePng(await cdp.screenshotElement(selector));
    if (got) return got;
    await sleep(450);
  }
  return null;
}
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
  if (!fs.existsSync(HTML_FILE)) throw new Error(`Missing ${HTML_FILE}; build static HTML first.`);
  const html = fs.readFileSync(HTML_FILE);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-static-e2e-'));

  // Pure static server: no /api, no rewrites — exactly what Netlify serves.
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  console.log('▶ Serving single static HTML on', base, `(${(html.length / 1024 / 1024).toFixed(2)} MB)`);

  let chrome;
  let cdp;
  const cleanup = async () => {
    cdp?.close();
    if (chrome && chrome.exitCode === null) chrome.kill('SIGKILL');
    await new Promise((r) => server.close(r));
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  };

  try {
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
    const cdpPort = wsBrowserUrl.match(/127\.0\.0\.1:(\d+)/)[1];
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
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
    console.log('✓ Headless Chrome connected');

    // 1. Home page + hash router + scannable homepage QR.
    await cdp.send('Page.navigate', { url: `${base}/` });
    await cdp.waitFor(`!!document.querySelector('.qr-pixel-preview')`, 30000, 'homepage pixel QR');
    await cdp.evaluate(`document.querySelector('.scan-frame').scrollIntoView({ block: 'center' })`);
    await cdp.waitFor(`(() => { const el = document.querySelector('.scan-visual'); return el && parseFloat(getComputedStyle(el).opacity) > 0.99; })()`, 15000, 'scan visual revealed');
    await sleep(700);
    const homeQr = await decodeUntil(cdp, '.qr-pixel-preview', `${base}/#/studio`);
    assert(homeQr === `${base}/#/studio`, `homepage QR should decode to hash studio URL, got ${homeQr}`);
    console.log('✓ Homepage SCAN TO BLOOM QR decodes:', homeQr);

    // The broken "See how it works" hero button must be removed (no #how anchor in hero).
    const heroHow = await cdp.evaluate(`document.querySelectorAll('.hero-actions a[href="#how"]').length`);
    assert(heroHow === 0, 'hero should not contain the removed #how button');
    console.log('✓ Homepage hero has no broken "See how it works" button');

    // Homepage copy: no "100% scannable" stat, no dark-module caption, updated hero sub.
    const homeCopy = await cdp.evaluate(`(() => {
      const stats = Array.from(document.querySelectorAll('.hero-stat')).map((el) => el.textContent.trim());
      return {
        stats,
        caption: document.querySelector('.scan-caption')?.textContent || '',
        sub: document.querySelector('.hero-sub')?.textContent || '',
      };
    })()`);
    assert(!homeCopy.stats.some((s) => /100%|scannable/i.test(s)), `homepage should not show a 100% scannable stat: ${JSON.stringify(homeCopy.stats)}`);
    assert(!/dark module|深色模块/i.test(homeCopy.caption), `homepage QR caption should be removed: ${JSON.stringify(homeCopy.caption)}`);
    assert(/becomes a QR code/i.test(homeCopy.sub) && /3D pixel bouquet/i.test(homeCopy.sub), `homepage hero sub should use the new copy: ${homeCopy.sub}`);
    console.log('✓ Homepage copy updated (no 100% stat, no QR caption, new hero sub)');

    // 2. Studio loads with 35 species and starter bouquet.
    await cdp.send('Page.navigate', { url: `${base}/#/studio` });
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 45000, '35 flower cards');

    // 2a. Overall guide auto-opens on first studio entry, bilingual, dismissible, reopenable.
    await cdp.waitFor(`!!document.querySelector('.guide-modal')`, 10000, 'overall guide modal auto-opens');
    const guideInfo = await cdp.evaluate(`(() => {
      const m = document.querySelector('.guide-modal');
      return { sections: m.querySelectorAll('.guide-section').length, text: m.textContent };
    })()`);
    assert(guideInfo.sections >= 7, `guide should have 7+ sections, got ${guideInfo.sections}`);
    assert(
      /change flowers/i.test(guideInfo.text) && /wrapping paper/i.test(guideInfo.text) && /ribbon/i.test(guideInfo.text),
      'en guide should cover flowers / paper / ribbon',
    );
    assert(
      /rotate the selected flower left or right/i.test(guideInfo.text) &&
        /send the flower back one layer or bring it forward/i.test(guideInfo.text) &&
        /top layer/i.test(guideInfo.text) &&
        /flower heads float in front of the wrapping paper/i.test(guideInfo.text),
      'en guide should describe rotate, layer and bring-forward-again blooms-in-front behaviour',
    );
    await cdp.click(`document.querySelector('.guide-start')`);
    await cdp.waitFor(`!document.querySelector('.guide-modal')`, 6000, 'guide dismissed');
    // Top-right guide button reopens it; close again.
    await cdp.click(`document.querySelector('.studio-guide-btn')`);
    await cdp.waitFor(`!!document.querySelector('.guide-modal')`, 6000, 'guide reopened from top-right');
    await cdp.click(`document.querySelector('.guide-modal .modal-close')`);
    await cdp.waitFor(`!document.querySelector('.guide-modal')`, 6000, 'guide closed again');
    // The same guide is bilingual: switching to 中文 shows the Chinese copy.
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '中文')`);
    await cdp.waitFor(`document.documentElement.lang === 'zh-CN'`, 5000, 'zh language for guide');
    await cdp.click(`document.querySelector('.studio-guide-btn')`);
    await cdp.waitFor(`!!document.querySelector('.guide-modal')`, 6000, 'guide reopened in zh');
    const zhGuideText = await cdp.evaluate(`document.querySelector('.guide-modal')?.textContent || ''`);
    assert(zhGuideText.includes('换花') && zhGuideText.includes('换包装纸') && zhGuideText.includes('换丝带'), 'zh guide should cover 换花 / 换包装纸 / 换丝带');
    assert(
      zhGuideText.includes('向左旋转') &&
        zhGuideText.includes('向右旋转') &&
        zhGuideText.includes('后移一层') &&
        zhGuideText.includes('前移一层') &&
        zhGuideText.includes('最上层') &&
        zhGuideText.includes('花头') &&
        zhGuideText.includes('包装纸前面'),
      'zh guide should describe rotate, layer and bring-forward-again blooms-in-front behaviour',
    );
    await cdp.click(`document.querySelector('.guide-modal .modal-close')`);
    await cdp.waitFor(`!document.querySelector('.guide-modal')`, 6000, 'zh guide closed');
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'EN')`);
    await cdp.waitFor(`document.documentElement.lang === 'en'`, 5000, 'back to EN after guide check');
    console.log('✓ Overall guide auto-opens, is bilingual with 7 sections, and can be dismissed / reopened');

    // 2b. Front / Side / Top view switcher is removed from studio canvas.
    const viewSwitchCount = await cdp.evaluate(`document.querySelectorAll('.view-switch').length`);
    assert(viewSwitchCount === 0, `studio should not render view switcher, got ${viewSwitchCount}`);
    console.log('✓ Studio canvas has no Front / Side / Top view switcher');

    const stemCount = await cdp.evaluate(`document.querySelectorAll('.flower-anchor').length`);
    assert(stemCount >= 7, `starter bouquet should have stems, got ${stemCount}`);
    console.log(`✓ Studio has 35 species, starter bouquet has ${stemCount} flowers`);

    // Edit: add a flower, change size / paper / ribbon.
    await cdp.click(`document.querySelectorAll('.flower-card-btn')[0]`);
    await cdp.waitFor(`document.querySelectorAll('.flower-anchor').length === ${stemCount + 1}`, 10000, 'flower added');
    await cdp.click(`document.querySelectorAll('.size-card')[2]`); // grand
    await cdp.waitFor(`document.querySelectorAll('.size-card')[2].classList.contains('is-active')`, 8000, 'grand size');
    await cdp.click(`document.querySelectorAll('.paper-option')[1]`); // ivory
    await cdp.waitFor(`document.querySelectorAll('.paper-option')[1].classList.contains('is-active')`, 8000, 'ivory paper');
    await cdp.click(`document.querySelectorAll('.ribbon-option')[1]`); // silk
    await cdp.waitFor(`document.querySelectorAll('.ribbon-option')[1].classList.contains('is-active')`, 8000, 'silk ribbon');
    const standaloneBloomsButtons = await cdp.evaluate(
      `document.querySelectorAll('.layer-toggle, .quick-blooms-over-paper').length`,
    );
    assert(standaloneBloomsButtons === 0, `standalone blooms-over-paper buttons should be removed, got ${standaloneBloomsButtons}`);
    console.log('✓ Studio edits applied (add flower, grand/ivory/silk)');

    // 2c. Selected-flower quick controls appear at the canvas corners without opening another panel.
    const quickInfo = await cdp.evaluate(`(() => {
      const left = document.querySelector('.flower-quick-left');
      const right = document.querySelector('.flower-quick-right');
      return {
        left: left ? left.querySelectorAll('.icon-btn').length : 0,
        right: right ? right.querySelectorAll('.icon-btn').length : 0,
        total: document.querySelectorAll('.flower-quick-bar .icon-btn').length,
      };
    })()`);
    assert(quickInfo.left === 3 && quickInfo.right === 4, `quick controls should be 3 left + 4 right, got ${JSON.stringify(quickInfo)}`);
    const readQuickState = () =>
      cdp.evaluate(`(() => {
        const outs = Array.from(document.querySelectorAll('.inspector .control-label output')).map((o) => o.textContent.trim());
        return { scale: outs[0] || '', angle: outs[1] || '', depth: outs[2] || '' };
      })()`);
    const q0 = await readQuickState();
    await cdp.click(`document.querySelector('.quick-zoom-in')`);
    await sleep(120);
    const q1 = await readQuickState();
    assert(q1.scale !== q0.scale, `quick zoom-in should enlarge flower (${q0.scale} → ${q1.scale})`);
    await cdp.click(`document.querySelector('.quick-zoom-out')`);
    await sleep(120);
    const q2 = await readQuickState();
    assert(q2.scale === q0.scale, `quick zoom-out should restore scale (${q1.scale} → ${q2.scale})`);
    await cdp.click(`document.querySelector('.quick-rotate-right')`);
    await sleep(120);
    const q3 = await readQuickState();
    assert(q3.angle !== q0.angle, `quick rotate-right should change angle (${q0.angle} → ${q3.angle})`);
    await cdp.click(`document.querySelector('.quick-rotate-left')`);
    await sleep(120);
    const q4 = await readQuickState();
    assert(q4.angle === q0.angle, `quick rotate-left should restore angle (${q3.angle} → ${q4.angle})`);
    await cdp.click(`document.querySelector('.quick-send-back')`);
    await sleep(120);
    const q5 = await readQuickState();
    assert(q5.depth.startsWith('1 /'), `quick send-back should move flower to back layer, got ${q5.depth}`);
    await cdp.click(`document.querySelector('.quick-bring-front')`);
    await sleep(120);
    const q6 = await readQuickState();
    assert(q6.depth.startsWith(`${stemCount + 1} /`), `quick bring-front should move flower to front layer, got ${q6.depth}`);
    // Already on the top layer: pressing bring-forward once more toggles "blooms in front of paper".
    await cdp.click(`document.querySelector('.quick-bring-front')`);
    await cdp.waitFor(
      `!!document.querySelector('.bloom-overlay-layer') && document.querySelector('.quick-bring-front')?.getAttribute('aria-pressed') === 'true'`,
      8000,
      'bring-forward again enables blooms-over-paper',
    );
    await cdp.click(`document.querySelector('.quick-bring-front')`);
    await cdp.waitFor(
      `!document.querySelector('.bloom-overlay-layer') && document.querySelector('.quick-bring-front')?.getAttribute('aria-pressed') === 'false'`,
      8000,
      'bring-forward again disables blooms-over-paper',
    );
    console.log('✓ Selected-flower quick controls zoom, rotate, reorder and toggle blooms-over-paper via bring-forward');

    // Desktop trackpad two-finger horizontal swipe (wheel deltaX) rotates the selected flower.
    const readDesktopRotation = () =>
      cdp.evaluate(`(() => {
        const out = document.querySelectorAll('.inspector .control-label output')[1];
        return out ? parseInt(out.textContent.replace(/[^0-9-]/g, ''), 10) : null;
      })()`);
    const rot0 = await readDesktopRotation();
    assert(Number.isFinite(rot0), 'selected flower rotation should be readable on desktop');
    await cdp.evaluate(`(() => {
      const target = document.querySelector('.flower-anchor.is-selected') || document.querySelector('.flower-anchor');
      target.dispatchEvent(new WheelEvent('wheel', { deltaX: 40, deltaY: 0, bubbles: true, cancelable: true }));
    })()`);
    await sleep(120);
    const rot1 = await readDesktopRotation();
    const trackpadBadge = await cdp.evaluate(`!!document.querySelector('.gesture-badge')`);
    assert(Math.abs(rot1 - rot0) >= 6 && Math.abs(rot1 - rot0) <= 9, `trackpad horizontal swipe should rotate selected flower ~8° (${rot0}° → ${rot1}°)`);
    assert(trackpadBadge, 'live scale/rotation badge should appear during trackpad adjust');
    await sleep(450);
    const trackpadBadgeAfter = await cdp.evaluate(`!!document.querySelector('.gesture-badge')`);
    assert(!trackpadBadgeAfter, 'trackpad badge should disappear after wheel idle');
    await cdp.click(`document.querySelector('.history-controls .icon-btn')`);
    await sleep(150);
    const rot2 = await readDesktopRotation();
    assert(rot2 === rot0, `one undo should revert trackpad rotation (${rot1}° → ${rot2}°, expected ${rot0}°)`);
    console.log(`✓ Desktop trackpad horizontal swipe rotates selected flower (${rot0}°→${rot1}°) and undoes in one step`);

    // Quick remove button deletes the selected flower and can be undone in one step.
    const stemSelector = `.flower-anchor:not(.bloom-overlay-anchor)`;
    const quickRemoveInfo = await cdp.evaluate(`(() => {
      const btn = document.querySelector('.quick-remove');
      return { hasBtn: !!btn, disabled: btn?.disabled, selected: !!document.querySelector('.flower-anchor.is-selected'), count: document.querySelectorAll('${stemSelector}').length };
    })()`);
    await cdp.click(`document.querySelector('.quick-remove')`);
    await sleep(500);
    const afterQuickRemove = await cdp.evaluate(`document.querySelectorAll('${stemSelector}').length`);
    assert(
      afterQuickRemove === stemCount,
      `quick remove should delete selected flower (before=${JSON.stringify(quickRemoveInfo)}, after=${afterQuickRemove}, expected=${stemCount})`,
    );
    await cdp.click(`document.querySelector('.history-controls .icon-btn')`);
    await cdp.waitFor(`document.querySelectorAll('${stemSelector}').length === ${stemCount + 1}`, 8000, 'undo restores quick-removed flower');
    console.log('✓ Quick remove button deletes the selected flower (one-step undo restores it)');

    // 2d. 3D Pixel button previews the current bouquet as the gift-page 3D sculpture.
    await cdp.click(`document.querySelector('.studio-preview-btn')`);
    await cdp.waitFor(`!!document.querySelector('.preview3d-modal canvas')`, 15000, '3D Pixel preview canvas');
    const previewInfo = await cdp.evaluate(`(() => {
      const m = document.querySelector('.preview3d-modal');
      return {
        controls: m.querySelectorAll('.preview3d-controls button').length,
        title: m.querySelector('h2')?.textContent || '',
      };
    })()`);
    assert(previewInfo.controls >= 4 && previewInfo.title.length > 0, `3D Pixel preview should render controls and title, got ${JSON.stringify(previewInfo)}`);
    await cdp.click(`document.querySelector('.preview3d-modal .modal-close')`);
    let previewStillOpen = true;
    for (let i = 0; i < 100 && previewStillOpen; i++) {
      await sleep(250);
      previewStillOpen = await cdp.evaluate(`!!document.querySelector('.preview3d-modal')`);
    }
    assert(!previewStillOpen, '3D Pixel preview should close after clicking its close button');
    console.log(`✓ 3D Pixel preview renders the live bouquet sculpture ("${previewInfo.title}")`);

    // 3. Message modal: offline AI generation + custom Chinese message + save.
    await cdp.click(`document.querySelector('.studio-finish-btn')`);
    await cdp.waitFor(`!!document.querySelector('.message-modal textarea')`, 15000, 'message modal');
    await cdp.click(`document.querySelectorAll('.message-tab')[1]`);
    await cdp.waitFor(`!!document.querySelector('.generate-btn')`, 8000, 'generate button');
    await cdp.click(`document.querySelector('.generate-btn')`);
    await cdp.waitFor(`(document.querySelector('#bouquet-message')?.value || '').length > 0 && !!document.querySelector('.ai-provider-badge')`, 15000, 'offline AI message');
    const aiProvider = await cdp.evaluate(`document.querySelector('.ai-provider-badge')?.className || ''`);
    assert(aiProvider.includes('provider-local'), `offline AI should be local provider, got ${aiProvider}`);
    console.log('✓ Offline AI message generator works without backend');

    const customMessage = '静态单文件也能盛放：这一束花，只为你而开。';
    await cdp.evaluate(`(() => {
      const ta = document.querySelector('.message-modal textarea');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, ${JSON.stringify(customMessage)});
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await cdp.click(`document.querySelector('.modal-foot .pixel-btn-primary')`);
    await cdp.waitFor(`location.hash.startsWith('#/result/') && !!document.querySelector('.result-canvas canvas')`, 45000, 'result page');
    await cdp.waitFor(`(document.querySelector('.share-url')?.textContent || '').includes('#/gift/')`, 20000, 'hash share URL');
    const shareUrl = await cdp.evaluate(`document.querySelector('.share-url').textContent.trim()`);
    assert(shareUrl.startsWith(`${base}/#/gift/`), `share URL should be hash gift URL, got ${shareUrl}`);
    const token = shareUrl.split('/').pop();
    console.log('✓ Bouquet saved to self-contained token →', shareUrl);

    // 4. Top View 3D sculpture QR decodes via jsQR to the exact share URL.
    await cdp.waitFor(`document.querySelector('.view-badge')?.textContent.includes('SCAN') || document.querySelector('.view-badge')?.textContent.includes('扫码')`, 15000, 'scan badge');
    await sleep(600);
    let decoded = decodePng(await cdp.screenshotElement('.result-viewport'));
    assert(decoded === shareUrl, `Top View 3D render should decode to share URL, got ${decoded}`);
    console.log('✓ Top View 3D voxel sculpture decodes via jsQR:', decoded);

    const flatSrc = await cdp.evaluate(`document.querySelector('.flat-qr-img')?.src || ''`);
    assert(flatSrc.startsWith('data:image/png;base64,'), 'flat QR fallback is PNG');
    const flatDecoded = decodePng(PNG.sync.read(Buffer.from(flatSrc.split(',')[1], 'base64')));
    assert(flatDecoded === shareUrl, `flat QR fallback should decode, got ${flatDecoded}`);
    console.log('✓ Flat QR fallback decodes via jsQR');

    // 3D orbit → Top View still decodes.
    await cdp.click(`Array.from(document.querySelectorAll('.scene-btn')).find(b => b.textContent.trim() === '3D')`);
    await sleep(500);
    await cdp.dragCanvas('.result-canvas canvas', 140, 60);
    await sleep(300);
    await cdp.click(`Array.from(document.querySelectorAll('.scene-btn')).find(b => b.textContent.trim() === 'Top')`);
    await sleep(700);
    decoded = decodePng(await cdp.screenshotElement('.result-viewport'));
    assert(decoded === shareUrl, `Top View after 3D orbit should decode, got ${decoded}`);
    console.log('✓ 3D orbit → Top View still decodes via jsQR');

    // 4b. Mobile 390x844 result page: long token must not blow out the layout;
    //     the QR viewport must fit the screen and remain scannable.
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(1200);
    const mobileResult = await cdp.evaluate(`(() => {
      const vp = document.querySelector('.result-viewport').getBoundingClientRect();
      return { vpWidth: vp.width, innerWidth: window.innerWidth, overflow: document.documentElement.scrollWidth - window.innerWidth };
    })()`);
    assert(mobileResult.vpWidth <= mobileResult.innerWidth, `mobile QR viewport must fit screen, got ${mobileResult.vpWidth}px > ${mobileResult.innerWidth}px`);
    assert(mobileResult.overflow <= 1, `mobile result horizontal overflow = ${mobileResult.overflow}px`);
    const mobileDecoded = await decodeUntil(cdp, '.result-viewport', shareUrl);
    assert(mobileDecoded === shareUrl, `mobile Top View QR should decode, got ${mobileDecoded}`);
    console.log('✓ Mobile 390×844 result QR viewport fits screen and decodes via jsQR');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
    await sleep(400);

    // 5. Open the decoded URL (simulating a phone scan) → gift page reconstructs original bouquet.
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '中文')`);
    await cdp.waitFor(`document.documentElement.lang === 'zh-CN'`);
    await cdp.send('Page.navigate', { url: decoded });
    await cdp.waitFor(`document.querySelector('h1')?.textContent.includes('有人为你') && !!document.querySelector('.gift-canvas canvas')`, 45000, 'gift page in Chinese');
    const giftMessage = await cdp.evaluate(`document.querySelector('.gift-message-text')?.textContent.trim()`);
    assert(giftMessage === customMessage, `gift message should match original, got ${giftMessage}`);
    const giftDetails = await cdp.evaluate(`document.querySelector('.gift-details')?.textContent || ''`);
    assert(giftDetails.includes('Grand') || giftDetails.includes('盛大') || giftDetails.includes('大束'), `gift size should be grand, got ${giftDetails.slice(0, 200)}`);
    assert(giftDetails.includes('象牙') || giftDetails.includes('Ivory'), `gift paper should be ivory, got ${giftDetails.slice(0, 200)}`);
    assert(giftDetails.includes('丝带') || giftDetails.includes('Silk'), `gift ribbon should be silk, got ${giftDetails.slice(0, 200)}`);
    const chips = await cdp.evaluate(`document.querySelectorAll('.gift-flower-chip').length`);
    assert(chips > 0, 'gift flower list should be rendered');
    console.log('✓ Gift page reconstructs original message, size, wrapping, ribbon and flower list from token');

    // Gift 3D canvas is genuinely interactive (touch orbit changes rendered pixels).
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(800);
    const overflowGift = await cdp.evaluate(`document.documentElement.scrollWidth - window.innerWidth`);
    assert(overflowGift <= 1, `mobile gift horizontal overflow = ${overflowGift}px`);
    const autoRotateBtn = await cdp.evaluate(`document.querySelector('.scene-controls button[aria-pressed="true"]')?.textContent.trim() || ''`);
    if (autoRotateBtn) await cdp.click(`document.querySelector('.scene-controls button[aria-pressed="true"]')`);
    await sleep(500);
    const beforeOrbit = await cdp.screenshotElement('.gift-canvas');
    await cdp.touchDragElement('.gift-canvas canvas', 120, -30);
    await sleep(700);
    const afterOrbit = await cdp.screenshotElement('.gift-canvas');
    const orbitDiff = pngDiffRatio(beforeOrbit, afterOrbit);
    assert(orbitDiff > 0.008, `mobile 3D touch-orbit should rotate bouquet (diff=${orbitDiff})`);
    console.log(`✓ Mobile 390×844 gift 3D touch-orbit works (diff=${(orbitDiff * 100).toFixed(1)}%)`);

    // EN / 中文 switch on gift page.
    await cdp.click(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'EN')`);
    await cdp.waitFor(`document.documentElement.lang === 'en'`);
    console.log('✓ EN / 中文 switching works on gift page');

    // 5b. Mobile studio: edit one flower directly on the canvas with two fingers
    //     (pinch = scale, twist = rotate), plus single-finger drag and one-step undo.
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await cdp.send('Page.navigate', { url: `${base}/#/studio` });
    await cdp.waitFor(`document.querySelectorAll('.flower-card').length === 35`, 45000, 'mobile studio');
    await dismissGuideIfOpen(cdp);
    await sleep(600);

    // Bottom blank row reserved for Netlify's "Powered by Netlify" badge on phone screens.
    const mobileReserve = await cdp.evaluate(`(() => {
      const bodyPad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
      const page = document.querySelector('.studio-page')?.getBoundingClientRect();
      return { bodyPad, pageBottom: page ? page.bottom : null, innerHeight: window.innerHeight };
    })()`);
    assert(
      mobileReserve.bodyPad >= 50 && mobileReserve.pageBottom !== null && mobileReserve.pageBottom <= mobileReserve.innerHeight - 50,
      `mobile layout should reserve a bottom row for the Netlify badge: ${JSON.stringify(mobileReserve)}`,
    );
    console.log(`✓ Mobile layout reserves ${mobileReserve.bodyPad}px at the bottom for the Netlify badge`);

    // Mobile top bar shows the compact finish label so it never truncates on a phone.
    const mobileFinish = await cdp.evaluate(`(() => {
      const btn = document.querySelector('.studio-finish-btn');
      const full = btn?.querySelector('.finish-label-full');
      const short = btn?.querySelector('.finish-label-short');
      if (!btn || !full || !short) return null;
      const visible = (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
      const r = btn.getBoundingClientRect();
      return { full: visible(full), short: visible(short), text: short.textContent.trim(), right: r.right, vw: window.innerWidth };
    })()`);
    assert(
      mobileFinish && mobileFinish.short && !mobileFinish.full && mobileFinish.text.length > 0 && !mobileFinish.text.includes('&') && mobileFinish.right <= mobileFinish.vw + 1,
      `mobile finish button should show only the short label and fit the viewport: ${JSON.stringify(mobileFinish)}`,
    );
    console.log(`✓ Mobile finish button shows compact label "${mobileFinish.text}" without clipping`);
    const stemsBefore = await cdp.evaluate(`document.querySelectorAll('.flower-anchor.is-interactive').length`);
    await cdp.click(`document.querySelectorAll('.flower-card-btn')[0]`);
    await cdp.waitFor(
      `document.querySelectorAll('.flower-anchor.is-interactive').length === ${stemsBefore + 1} && !!document.querySelector('.flower-anchor.is-selected')`,
      10000,
      'selected flower added on mobile',
    );
    await sleep(500);

    const mobileQuick = await cdp.evaluate(`(() => {
      const bars = Array.from(document.querySelectorAll('.flower-quick-bar'));
      if (bars.length < 2) return { count: bars.length };
      return {
        count: bars.length,
        buttons: document.querySelectorAll('.flower-quick-bar .icon-btn').length,
        inViewport: bars.every((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1; }),
      };
    })()`);
    assert(
      mobileQuick.count === 2 && mobileQuick.buttons === 7 && mobileQuick.inViewport,
      `mobile quick controls should appear on the canvas within the viewport: ${JSON.stringify(mobileQuick)}`,
    );
    console.log('✓ Mobile selected-flower quick controls appear on the canvas without switching panels');

    const readSelected = () =>
      cdp.evaluate(`(() => {
        const outs = Array.from(document.querySelectorAll('.inspector .control-label output')).map((o) => o.textContent);
        const rotor = document.querySelector('.flower-anchor.is-selected .flower-rotor');
        const anchor = document.querySelector('.flower-anchor.is-selected');
        if (!rotor || !anchor) return null;
        const r = rotor.getBoundingClientRect();
        return {
          scale: parseFloat((outs[0] || '').replace(/[^0-9.]/g, '')),
          rotation: parseInt((outs[1] || '').replace(/[^0-9-]/g, ''), 10),
          x: parseFloat(anchor.style.left),
          y: parseFloat(anchor.style.top),
          rect: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height },
        };
      })()`);

    // Two fingers on the bloom: spread 1.5× and twist 30° clockwise.
    const g0 = await readSelected();
    assert(!!g0 && Number.isFinite(g0.scale) && Number.isFinite(g0.rotation), 'selected flower state should be readable');
    const half = Math.min(16, g0.rect.w * 0.22);
    const p1 = { x: Math.round(g0.rect.cx - half), y: Math.round(g0.rect.cy), id: 1 };
    const p2 = { x: Math.round(g0.rect.cx + half), y: Math.round(g0.rect.cy), id: 2 };
    await cdp.touch('touchStart', [p1]);
    await sleep(50);
    await cdp.touch('touchStart', [p1, p2]);
    await sleep(60);
    const badgeDuring = await cdp.evaluate(`!!document.querySelector('.gesture-badge')`);
    assert(badgeDuring, 'live scale/rotation badge should appear during a two-finger gesture');
    const spread = 1.5;
    const twist = (30 * Math.PI) / 180;
    const moved = (p) => {
      const dx = (p.x - g0.rect.cx) * spread;
      const dy = (p.y - g0.rect.cy) * spread;
      return {
        id: p.id,
        x: Math.round(g0.rect.cx + dx * Math.cos(twist) - dy * Math.sin(twist)),
        y: Math.round(g0.rect.cy + dx * Math.sin(twist) + dy * Math.cos(twist)),
      };
    };
    await cdp.touch('touchMove', [moved(p1), moved(p2)]);
    await sleep(100);
    const g1 = await readSelected();
    await cdp.touch('touchEnd', []);
    await sleep(150);
    const badgeAfter = await cdp.evaluate(`!!document.querySelector('.gesture-badge')`);
    assert(!badgeAfter, 'gesture badge should disappear after fingers lift');
    assert(
      g1.scale > g0.scale * 1.35 && g1.scale < g0.scale * 1.65,
      `two-finger spread should scale flower ~1.5× (${g0.scale} → ${g1.scale})`,
    );
    assert(
      Math.abs(g1.rotation - g0.rotation - 30) <= 2,
      `two-finger twist should rotate flower ~+30° (${g0.rotation}° → ${g1.rotation}°)`,
    );
    console.log(
      `✓ Mobile studio two-finger pinch + twist edits flower in place (scale ${g0.scale}→${g1.scale}, rotation ${g0.rotation}°→${g1.rotation}°)`,
    );

    // One undo reverts scale and rotation together (single gesture transaction).
    await cdp.click(`document.querySelector('.history-controls .icon-btn')`);
    await sleep(200);
    const g2 = await readSelected();
    assert(
      Math.abs(g2.scale - g0.scale) < 0.011 && Math.abs(g2.rotation - g0.rotation) <= 1,
      `one undo should revert pinch scale + rotation together (got ${g2.scale}, ${g2.rotation})`,
    );
    console.log('✓ One undo reverts the whole two-finger gesture');

    // Single-finger drag still moves the flower without touching scale/rotation.
    const d0 = await readSelected();
    const dp = { x: Math.round(d0.rect.cx), y: Math.round(d0.rect.cy), id: 11 };
    await cdp.touch('touchStart', [dp]);
    await sleep(40);
    await cdp.touch('touchMove', [{ x: dp.x + 24, y: dp.y - 12, id: 11 }]);
    await sleep(80);
    const d1 = await readSelected();
    await cdp.touch('touchEnd', []);
    await sleep(120);
    assert(Math.abs(d1.x - d0.x) > 15 && Math.abs(d1.y - d0.y) > 8, `single-finger drag should move flower (${d0.x},${d0.y} → ${d1.x},${d1.y})`);
    assert(Math.abs(d1.scale - d0.scale) < 0.001 && d1.rotation === d0.rotation, 'single-finger drag must not change scale or rotation');
    await cdp.click(`document.querySelector('.history-controls .icon-btn')`);
    await sleep(200);
    const d2 = await readSelected();
    assert(Math.abs(d2.x - d0.x) < 1 && Math.abs(d2.y - d0.y) < 1, 'undo should restore the dragged position');
    console.log('✓ Single-finger drag still moves the flower; undo restores it');

    // First finger on the flower, second finger outside it: still pinches that flower.
    const b0 = await readSelected();
    const f1 = { x: Math.round(b0.rect.cx), y: Math.round(b0.rect.cy), id: 31 };
    const f2 = { x: f1.x, y: Math.round(f1.y - b0.rect.h * 0.75), id: 32 };
    await cdp.touch('touchStart', [f1]);
    await sleep(40);
    await cdp.touch('touchStart', [f1, f2]);
    await sleep(60);
    const f3 = { x: f1.x, y: Math.round(f1.y - (f1.y - f2.y) * 1.25), id: 32 };
    await cdp.touch('touchMove', [f1, f3]);
    await sleep(100);
    const b1 = await readSelected();
    await cdp.touch('touchEnd', []);
    await sleep(120);
    assert(
      b1.scale > b0.scale * 1.15 && b1.scale < b0.scale * 1.35,
      `second finger outside the flower should still scale the active flower (${b0.scale} → ${b1.scale})`,
    );
    console.log('✓ Second finger may land outside the flower and still pinch it');

    // Page must not zoom or scroll while pinching; background tap clears selection.
    const viewportScale = await cdp.evaluate(`window.visualViewport ? window.visualViewport.scale : 1`);
    assert(Math.abs(viewportScale - 1) < 0.01, `two-finger pinch must not zoom the page (scale=${viewportScale})`);
    const stageBox = await cdp.evaluate(`(() => { const r = document.querySelector('.studio-view').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    const bg = { x: Math.round(stageBox.x + stageBox.w * 0.12), y: Math.round(stageBox.y + stageBox.h * 0.15), id: 41 };
    await cdp.touch('touchStart', [bg]);
    await cdp.touch('touchEnd', []);
    await sleep(120);
    const stillSelected = await cdp.evaluate(`!!document.querySelector('.flower-anchor.is-selected')`);
    assert(!stillSelected, 'tapping the empty canvas should clear the selection');
    console.log('✓ Pinch does not zoom the page; tapping the canvas background clears selection');

    // 6. Zero /api requests and zero runtime errors (true static single file).
    assert(cdp.apiRequests.length === 0, `static HTML must not call /api, got: ${cdp.apiRequests.join(', ')}`);
    assert(cdp.pageErrors.length === 0, `no runtime errors expected, got: ${cdp.pageErrors.join(' | ')}`);
    console.log('✓ Zero /api requests and zero runtime errors');

    console.log('\n✅ ALL STATIC SINGLE-FILE E2E CHECKS PASSED');
  } catch (error) {
    console.error('\n❌ STATIC E2E FAILED:', error.message);
    await cleanup();
    process.exit(1);
  }
  await cleanup();
  process.exit(0);
}

main();
