import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createStarterDesign } from '../../src/data/options';
import { LocalJsonStore } from '../../server/store';
import type { SavedBouquet } from '../../src/lib/types';

const ROOT = path.resolve(__dirname, '../..');

function freePort(): Promise<number> {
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

async function waitForHealth(base: string, child: ChildProcess, logs: string[]): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (child.exitCode !== null) throw new Error(`Server exited early (${child.exitCode}): ${logs.join('')}`);
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      /* not ready yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Server did not become healthy. Logs: ${logs.join('')}`);
}

describe('BLOOM STUDIO API (real server process)', () => {
  let child: ChildProcess;
  let base: string;
  let dataFile: string;
  let dir: string;
  const logs: string[] = [];

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-api-'));
    dataFile = path.join(dir, 'bouquets.json');
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      cwd: ROOT,
      env: {
        ...process.env,
        PORT: String(port),
        DATA_FILE: dataFile,
        PUBLIC_BASE_URL: base,
        DEEPSEEK_API_KEY: '',
        SUPABASE_URL: '',
        SUPABASE_SERVICE_ROLE_KEY: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout?.on('data', (d) => logs.push(String(d)));
    child.stderr?.on('data', (d) => logs.push(String(d)));
    await waitForHealth(base, child, logs);
  }, 90000);

  afterAll(async () => {
    if (child && child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolve();
        }, 2000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('reports health and offline AI fallback', async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.storage).toBe('local-json');
    expect(body.ai).toBe('local-fallback');
  });

  it('exposes LAN URLs on the request port for phone scanning', async () => {
    const res = await fetch(`${base}/api/network`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.lanUrls)).toBe(true);
    for (const url of body.lanUrls) {
      expect(url).toMatch(/^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/);
      expect(url).toContain(`:${base.split(':').pop()}`);
    }
  });

  it('saves a complete bouquet, returns every required field and loads it independently', async () => {
    const design = createStarterDesign();
    design.paper = { type: 'kraft', color: '#C9A57C' };
    design.ribbon = { type: 'silk', color: '#D9B5E2' };
    const res = await fetch(`${base}/api/bouquets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        design,
        message: 'May your day bloom.',
        language: 'en',
        occasion: 'justbecause',
        message_provider: 'user',
      }),
    });
    expect(res.status).toBe(201);
    const { bouquet } = (await res.json()) as { bouquet: SavedBouquet };
    expect(bouquet.bouquet_id).toMatch(/^[1-9A-HJ-NP-Za-km-z]{8}$/);
    expect(bouquet.share_url).toBe(`${base}/gift/${bouquet.bouquet_id}`);
    expect(bouquet.bouquet_size).toBe('classic');
    expect(bouquet.flowers).toHaveLength(13);
    expect(Object.keys(bouquet.flower_positions)).toHaveLength(13);
    expect(Object.keys(bouquet.flower_rotations)).toHaveLength(13);
    expect(Object.keys(bouquet.flower_scales)).toHaveLength(13);
    expect(Object.keys(bouquet.flower_colors)).toHaveLength(13);
    expect(bouquet.flower_positions['starter-01']).toEqual({ x: 436, y: 736 });
    expect(bouquet.flower_rotations['starter-01']).toBe(-38);
    expect(bouquet.wrapping_paper).toEqual({ type: 'kraft', color: '#C9A57C' });
    expect(bouquet.ribbon).toEqual({ type: 'silk', color: '#D9B5E2' });
    expect(bouquet.message).toBe('May your day bloom.');
    expect(bouquet.language).toBe('en');
    expect(bouquet.occasion).toBe('justbecause');
    expect(bouquet.message_provider).toBe('user');
    expect(Number.isNaN(Date.parse(bouquet.created_at))).toBe(false);

    // Independent fetch (like a scanner opening the public URL)
    const fetched = await fetch(`${base}/api/bouquets/${bouquet.bouquet_id}`);
    expect(fetched.status).toBe(200);
    const loaded = (await fetched.json()) as { bouquet: SavedBouquet };
    expect(loaded.bouquet).toEqual(bouquet);

    // Persisted to disk in the local MVP store.
    const reloaded = new LocalJsonStore(dataFile);
    expect(await reloaded.get(bouquet.bouquet_id)).toEqual(bouquet);

    // The public gift HTML shell is served for the share URL (SPA route).
    const giftHtml = await fetch(bouquet.share_url);
    expect(giftHtml.status).toBe(200);
    expect(giftHtml.headers.get('content-type') ?? '').toContain('text/html');
  });

  it('rejects invalid bouquet payloads with helpful 400 errors', async () => {
    const res = await fetch(`${base}/api/bouquets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ design: { ...createStarterDesign(), flowers: [] }, message: 'Hi', language: 'en' }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/at least one flower/i);
  });

  it('validates bouquet ids and returns 404 for unknown ids', async () => {
    const bad = await fetch(`${base}/api/bouquets/not-valid!`);
    expect(bad.status).toBe(400);
    const missing = await fetch(`${base}/api/bouquets/AbCdEf12`);
    expect(missing.status).toBe(404);
  });

  it('generates a bilingual fallback message when no DeepSeek key is configured', async () => {
    const res = await fetch(`${base}/api/messages/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        occasion: 'birthday',
        tone: 'warm',
        language: 'zh',
        flowers: ['rose', 'peony'],
        size: 'classic',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.provider).toBe('local');
    expect(body.message.length).toBeGreaterThan(5);
    expect(body.message.length).toBeLessThanOrEqual(280);
    expect(body.message).toMatch(/玫瑰|牡丹|生日/);

    const bad = await fetch(`${base}/api/messages/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ occasion: 'birthday' }),
    });
    expect(bad.status).toBe(400);
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await fetch(`${base}/api/unknown`);
    expect(res.status).toBe(404);
    expect((await res.json()).error).toMatch(/not found/i);
  });
});
