import type {
  BouquetDesign,
  CreateBouquetPayload,
  Language,
  OccasionId,
  PaperType,
  RibbonType,
  SavedBouquet,
  SizeId,
} from './types';
import { COLORS, FLOWERS } from '../data/flowers';
import { OCCASIONS, PAPERS, RIBBONS, SIZES } from '../data/options';

/**
 * Self-contained bouquet encoding for the static single-file build (Netlify).
 *
 * Everything needed to reconstruct the original bouquet — species, colours,
 * positions, rotation, scale, depth, wrapping paper, ribbon, blooms-in-front
 * flag, message, language, occasion, provider and creation time — is packed
 * into a compact bitstream and encoded as base64url. The token becomes the
 * bouquet id and is embedded in the share URL / QR code itself, so scanning the
 * QR opens a gift page that rebuilds the exact bouquet with NO backend at all.
 */

const MAGIC = 0x42; // 'B'
const VERSION = 1;
const SPECIES_IDS = FLOWERS.map((f) => f.id);
const COLOR_IDS = Object.keys(COLORS);
const SIZE_IDS = SIZES.map((s) => s.id);
const PAPER_IDS = PAPERS.map((p) => p.id);
const RIBBON_IDS = RIBBONS.map((r) => r.id);
const PROVIDERS = ['deepseek', 'local', 'user'] as const;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    if (b1 === undefined) break;
    out += B64[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
    if (b2 === undefined) break;
    out += B64[b2 & 63];
  }
  return out;
}

function base64UrlToBytes(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i += 4) {
    const c0 = B64.indexOf(str[i]);
    const c1 = B64.indexOf(str[i + 1]);
    const c2 = str[i + 2] !== undefined ? B64.indexOf(str[i + 2]) : -1;
    const c3 = str[i + 3] !== undefined ? B64.indexOf(str[i + 3]) : -1;
    if (c0 < 0 || c1 < 0) break;
    out.push((c0 << 2) | (c1 >> 4));
    if (c2 >= 0) out.push(((c1 & 15) << 4) | (c2 >> 2));
    if (c3 >= 0) out.push(((c2 & 3) << 6) | c3);
  }
  return new Uint8Array(out);
}

/** Bit I/O using arithmetic (not 32-bit bitwise shifts) so 32-bit fields are safe. */
class BitWriter {
  private bytes: number[] = [];
  private acc = 0;
  private bits = 0;
  write(value: number, width: number): void {
    const max = Math.pow(2, width) - 1;
    const v = Math.max(0, Math.min(Math.round(value), max));
    this.acc = this.acc * Math.pow(2, width) + v;
    this.bits += width;
    while (this.bits >= 8) {
      this.bits -= 8;
      const pow = Math.pow(2, this.bits);
      this.bytes.push(Math.floor(this.acc / pow) & 0xff);
      this.acc = this.acc % pow;
    }
  }
  finish(): Uint8Array {
    if (this.bits > 0) this.bytes.push((this.acc * Math.pow(2, 8 - this.bits)) & 0xff);
    return new Uint8Array(this.bytes);
  }
}

class BitReader {
  private pos = 0;
  private acc = 0;
  private bits = 0;
  constructor(private bytes: Uint8Array) {}
  read(width: number): number {
    while (this.bits < width) {
      if (this.pos >= this.bytes.length) throw new Error('truncated');
      this.acc = this.acc * 256 + this.bytes[this.pos++];
      this.bits += 8;
    }
    this.bits -= width;
    const pow = Math.pow(2, this.bits);
    const v = Math.floor(this.acc / pow) % Math.pow(2, width);
    this.acc = this.acc % pow;
    return v;
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [234, 200, 213];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function idxOr(list: string[], value: string): number {
  const i = list.indexOf(value);
  return i < 0 ? 0 : i;
}

function encodeUtf8(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
  // Node fallback
  return Uint8Array.from(Buffer.from(text, 'utf8'));
}

function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
  return Buffer.from(bytes).toString('utf8');
}

export function encodeBouquetToken(
  payload: CreateBouquetPayload,
  createdAtMs: number = Date.now(),
): string {
  const w = new BitWriter();
  w.write(MAGIC, 8);
  w.write(VERSION, 8);
  w.write(idxOr(SIZE_IDS, payload.design.size), 2);
  w.write(idxOr(PAPER_IDS, payload.design.paper.type), 3);
  w.write(idxOr(RIBBON_IDS, payload.design.ribbon.type), 2);
  w.write(payload.design.bloomsOverPaper === true ? 1 : 0, 1);
  w.write(payload.language === 'zh' ? 1 : 0, 1);
  w.write(payload.occasion ? OCCASIONS.indexOf(payload.occasion) + 1 : 0, 5);
  w.write(Math.max(0, PROVIDERS.indexOf(payload.message_provider ?? 'user')), 2);

  const [pr, pg, pb] = hexToRgb(payload.design.paper.color);
  w.write(pr, 8);
  w.write(pg, 8);
  w.write(pb, 8);
  const [rr, rg, rb] = hexToRgb(payload.design.ribbon.color);
  w.write(rr, 8);
  w.write(rg, 8);
  w.write(rb, 8);

  // Unix seconds (32 bit), enough for dates through 2106.
  w.write(Math.floor(createdAtMs / 1000), 32);

  const flowers = payload.design.flowers.slice(0, 60);
  w.write(flowers.length, 6);
  for (const f of flowers) {
    w.write(idxOr(SPECIES_IDS, f.speciesId), 6);
    w.write(idxOr(COLOR_IDS, f.colorId), 5);
    w.write(Math.round(Math.max(0, Math.min(900, f.x)) / 900 * 511), 9);
    w.write(Math.round(Math.max(0, Math.min(900, f.y)) / 900 * 511), 9);
    const clampedScale = Math.max(0.5, Math.min(2, f.scale));
    w.write(Math.round(((clampedScale - 0.5) / 1.5) * 255), 8);
    w.write(Math.round((Math.max(-180, Math.min(180, f.rotation)) + 180) / 360 * 255), 8);
    w.write(Math.round(Math.max(0, Math.min(63, f.z))), 6);
  }

  const msg = encodeUtf8(payload.message.slice(0, 280));
  w.write(msg.length, 10);
  for (let i = 0; i < msg.length; i++) w.write(msg[i], 8);
  return bytesToBase64Url(w.finish());
}

export function decodeBouquetToken(token: string, origin: string): SavedBouquet | null {
  if (!/^[A-Za-z0-9_-]{16,}$/.test(token)) return null;
  try {
    const bytes = base64UrlToBytes(token);
    const r = new BitReader(bytes);
    if (r.read(8) !== MAGIC || r.read(8) !== VERSION) return null;
    const size = SIZE_IDS[r.read(2)] as SizeId;
    const paperType = PAPER_IDS[r.read(3)] as PaperType;
    const ribbonType = RIBBON_IDS[r.read(2)] as RibbonType;
    const bloomsOverPaper = r.read(1) === 1;
    const language: Language = r.read(1) === 1 ? 'zh' : 'en';
    const occIdx = r.read(5);
    const occasion: OccasionId | null = occIdx > 0 && occIdx <= OCCASIONS.length ? OCCASIONS[occIdx - 1] : null;
    const providerIdx = r.read(2);
    const message_provider = PROVIDERS[providerIdx] ?? 'user';
    const paperColor = rgbToHex(r.read(8), r.read(8), r.read(8));
    const ribbonColor = rgbToHex(r.read(8), r.read(8), r.read(8));
    const createdAtMs = r.read(32) * 1000;
    const flowerCount = r.read(6);
    if (flowerCount > 60) return null;

    const flowers = [];
    for (let i = 0; i < flowerCount; i++) {
      const speciesId = SPECIES_IDS[r.read(6)];
      const colorId = COLOR_IDS[r.read(5)];
      const x = r.read(9) / 511 * 900;
      const y = r.read(9) / 511 * 900;
      const scale = 0.5 + r.read(8) / 255 * 1.5;
      const rotation = r.read(8) / 255 * 360 - 180;
      const z = r.read(6);
      if (!speciesId || !colorId) return null;
      flowers.push({ id: `s${i}`, speciesId, colorId, x, y, scale, rotation, z });
    }

    const msgLen = r.read(10);
    if (msgLen > 280 * 4) return null;
    const msgBytes = new Uint8Array(msgLen);
    for (let i = 0; i < msgLen; i++) msgBytes[i] = r.read(8);
    const message = decodeUtf8(msgBytes);

    const design: BouquetDesign = {
      size,
      flowers,
      paper: { type: paperType, color: paperColor },
      ribbon: { type: ribbonType, color: ribbonColor },
      bloomsOverPaper,
    };
    const share_url = buildStaticShareUrl(origin, token);
    return {
      bouquet_id: token,
      created_at: new Date(createdAtMs).toISOString(),
      bouquet_size: size,
      flowers,
      flower_positions: Object.fromEntries(flowers.map((f) => [f.id, { x: f.x, y: f.y }])),
      flower_rotations: Object.fromEntries(flowers.map((f) => [f.id, f.rotation])),
      flower_scales: Object.fromEntries(flowers.map((f) => [f.id, f.scale])),
      flower_colors: Object.fromEntries(flowers.map((f) => [f.id, f.colorId])),
      wrapping_paper: design.paper,
      ribbon: design.ribbon,
      blooms_over_paper: bloomsOverPaper,
      message,
      language,
      share_url,
      occasion,
      message_provider,
    };
  } catch {
    return null;
  }
}

/** Static share URL: hash-based so a single HTML file needs no server rewrites. */
export function buildStaticShareUrl(origin: string, token: string): string {
  const clean = origin.replace(/\/+$/, '');
  return `${clean}/#/gift/${token}`;
}

/** True only in the static single-file build. */
export const STATIC_MODE = import.meta.env.VITE_STATIC_BUILD === '1';
