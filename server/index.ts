import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { CreateBouquetPayload, SavedBouquet } from '../src/lib/types';
import { createStoreFromEnv, type BouquetStore } from './store';
import { validateBouquetPayload, validateMessagePayload } from './validate';
import { generateMessage } from './messages';
import { lanIpv4Addresses } from './network';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv(): void {
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return;
  try {
    // Node 20.12+ built-in .env loader — no dotenv dependency required.
    (process as unknown as { loadEnvFile: (p: string) => void }).loadEnvFile(envFile);
  } catch (error) {
    console.warn('[env] Could not load .env:', error);
  }
}

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function makeBouquetId(): string {
  const bytes = crypto.randomBytes(8);
  let id = '';
  for (let i = 0; i < 8; i++) id += BASE58[bytes[i] % BASE58.length];
  return id;
}

function resolveBaseUrl(req: Request): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const forwardedProto = req.headers['x-forwarded-proto'];
  const forwardedHost = req.headers['x-forwarded-host'];
  const proto = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(',')[0]?.trim() || req.protocol;
  const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(',')[0]?.trim() || req.get('host');
  return `${proto}://${host}`;
}

export function createApp(store: BouquetStore = createStoreFromEnv()): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storage: store.kind,
      ai: process.env.DEEPSEEK_API_KEY?.trim() ? 'deepseek' : 'local-fallback',
      time: new Date().toISOString(),
    });
  });

  // Expose LAN URLs so a phone on the same Wi-Fi can scan without PUBLIC_BASE_URL.
  app.get('/api/network', (req: Request, res: Response) => {
    const host = req.get('host') || '';
    const port = host.match(/:(\d+)$/)?.[1] || process.env.PORT || '8787';
    const lanUrls = lanIpv4Addresses().map((ip) => `http://${ip}:${port}`);
    res.json({ lanUrls });
  });

  app.post('/api/bouquets', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = validateBouquetPayload(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const payload: CreateBouquetPayload = parsed.value;
      let id = '';
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = makeBouquetId();
        if (!(await store.get(candidate))) {
          id = candidate;
          break;
        }
      }
      if (!id) {
        res.status(503).json({ error: 'Could not allocate a bouquet id, please retry.' });
        return;
      }
      const createdAt = new Date().toISOString();
      const base = resolveBaseUrl(req);
      const flowers = payload.design.flowers;
      const bouquet: SavedBouquet = {
        bouquet_id: id,
        created_at: createdAt,
        bouquet_size: payload.design.size,
        flowers,
        flower_positions: Object.fromEntries(flowers.map((f) => [f.id, { x: f.x, y: f.y }])),
        flower_rotations: Object.fromEntries(flowers.map((f) => [f.id, f.rotation])),
        flower_scales: Object.fromEntries(flowers.map((f) => [f.id, f.scale])),
        flower_colors: Object.fromEntries(flowers.map((f) => [f.id, f.colorId])),
        wrapping_paper: payload.design.paper,
        ribbon: payload.design.ribbon,
        blooms_over_paper: payload.design.bloomsOverPaper === true,
        message: payload.message,
        language: payload.language,
        share_url: `${base}/gift/${id}`,
        occasion: payload.occasion ?? null,
        message_provider: payload.message_provider ?? 'user',
      };
      await store.save(bouquet);
      res.status(201).json({ bouquet });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/bouquets/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!id || !/^[1-9A-HJ-NP-Za-km-z]{6,16}$/.test(id)) {
        res.status(400).json({ error: 'Invalid bouquet id.' });
        return;
      }
      const bouquet = await store.get(id);
      if (!bouquet) {
        res.status(404).json({ error: 'Bouquet not found.' });
        return;
      }
      res.json({ bouquet });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/messages/generate', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = validateMessagePayload(req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const result = await generateMessage(parsed.value);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Serve the built SPA when available (production / `npm start`).
  const distDir = path.join(ROOT, 'dist');
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === 'GET' && req.accepts('html')) {
        res.sendFile(indexHtml);
      } else {
        next();
      }
    });
  }

  app.use((req: Request, res: Response) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ error: 'Not found.' });
    } else {
      res.status(404).type('text/plain').send('BLOOM STUDIO — run `npm run build` first, or use the Vite dev server.');
    }
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[api] Unhandled error:', error);
    if (res.headersSent) return;
    res.status(500).json({ error: 'Something went wrong on the studio server.' });
  });

  return app;
}

function start(): void {
  loadEnv();
  const dataFile = process.env.DATA_FILE?.trim();
  if (!dataFile) process.env.DATA_FILE = path.join(ROOT, 'server', 'data', 'bouquets.json');
  else if (!path.isAbsolute(dataFile)) process.env.DATA_FILE = path.resolve(ROOT, dataFile);

  const app = createApp();
  const port = Number(process.env.PORT) || 8787;
  app.listen(port, '0.0.0.0', () => {
    console.log(`\n  BLOOM STUDIO server ready`);
    console.log(`  → http://localhost:${port}`);
    console.log(`  AI messages: ${process.env.DEEPSEEK_API_KEY?.trim() ? 'DeepSeek' : 'offline inspiration fallback (set DEEPSEEK_API_KEY for DeepSeek)'}`);
    console.log(`  Public base URL: ${process.env.PUBLIC_BASE_URL?.trim() || 'auto (request origin)'}\n`);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) start();
