import fs from 'node:fs';
import path from 'node:path';
import type { SavedBouquet } from '../src/lib/types';

export interface BouquetStore {
  kind: 'local-json' | 'supabase';
  save(bouquet: SavedBouquet): Promise<void>;
  get(id: string): Promise<SavedBouquet | null>;
}

/** File-backed persistent store — the zero-config MVP persistence layer. */
export class LocalJsonStore implements BouquetStore {
  readonly kind = 'local-json' as const;
  private readonly file: string;
  private readonly data = new Map<string, SavedBouquet>();
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(file: string) {
    this.file = path.resolve(file);
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.file)) return;
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Record<string, SavedBouquet>;
      for (const [id, bouquet] of Object.entries(raw)) {
        if (bouquet && typeof bouquet === 'object') this.data.set(id, bouquet);
      }
    } catch (error) {
      console.error('[store] Could not read local bouquet store, starting empty:', error);
    }
  }

  private persist(): Promise<void> {
    // Serialise writes so concurrent requests never clobber the JSON file.
    this.writeQueue = this.writeQueue.then(async () => {
      const dir = path.dirname(this.file);
      await fs.promises.mkdir(dir, { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      const obj = Object.fromEntries(this.data.entries());
      await fs.promises.writeFile(tmp, JSON.stringify(obj, null, 2), 'utf8');
      await fs.promises.rename(tmp, this.file);
    });
    return this.writeQueue.catch((error) => {
      console.error('[store] Failed to persist bouquets:', error);
      throw error;
    });
  }

  async save(bouquet: SavedBouquet): Promise<void> {
    this.data.set(bouquet.bouquet_id, bouquet);
    await this.persist();
  }

  async get(id: string): Promise<SavedBouquet | null> {
    return this.data.get(id) ?? null;
  }
}

/**
 * Optional Supabase persistence through the REST API (service-role key).
 * Table schema lives in supabase/schema.sql.
 */
export class SupabaseStore implements BouquetStore {
  readonly kind = 'supabase' as const;
  private readonly url: string;
  private readonly key: string;

  constructor(url: string, key: string) {
    this.url = url.replace(/\/$/, '');
    this.key = key;
  }

  private headers(): Record<string, string> {
    return {
      apikey: this.key,
      Authorization: `Bearer ${this.key}`,
      'Content-Type': 'application/json',
    };
  }

  async save(bouquet: SavedBouquet): Promise<void> {
    const res = await fetch(`${this.url}/rest/v1/bouquets`, {
      method: 'POST',
      headers: { ...this.headers(), Prefer: 'return=minimal' },
      body: JSON.stringify({ id: bouquet.bouquet_id, created_at: bouquet.created_at, data: bouquet }),
    });
    if (!res.ok) {
      throw new Error(`Supabase insert failed (${res.status}): ${await res.text()}`);
    }
  }

  async get(id: string): Promise<SavedBouquet | null> {
    const res = await fetch(`${this.url}/rest/v1/bouquets?id=eq.${encodeURIComponent(id)}&select=data`, {
      headers: this.headers(),
    });
    if (!res.ok) {
      throw new Error(`Supabase select failed (${res.status}): ${await res.text()}`);
    }
    const rows = (await res.json()) as { data: SavedBouquet }[];
    return rows[0]?.data ?? null;
  }
}

export function createStoreFromEnv(): BouquetStore {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (supabaseUrl && supabaseKey) {
    console.log('[store] Using Supabase persistence');
    return new SupabaseStore(supabaseUrl, supabaseKey);
  }
  const file = process.env.DATA_FILE?.trim() || path.join('server', 'data', 'bouquets.json');
  console.log(`[store] Using local JSON persistence → ${path.resolve(file)}`);
  return new LocalJsonStore(file);
}
