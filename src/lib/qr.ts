import QRCode from 'qrcode';
import jsQR from 'jsqr';

export type QrEcc = 'L' | 'M' | 'Q' | 'H';

export interface QrMatrix {
  text: string;
  size: number;
  modules: boolean[][];
  version: number;
  errorCorrectionLevel: QrEcc;
}

/** Build a real, standards-compliant QR matrix. `true` = dark module. */
export function generateQrMatrix(text: string, errorCorrectionLevel: QrEcc = 'M'): QrMatrix {
  // qrcode's `create` is synchronous and works in both browser and Node.
  const qr = (QRCode as unknown as { create: (t: string, o: { errorCorrectionLevel: QrEcc }) => any }).create(text, {
    errorCorrectionLevel,
  });
  const size: number = qr.modules.size;
  const data: Uint8Array = qr.modules.data;
  const modules: boolean[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => Boolean(data[r * size + c])),
  );
  return {
    text,
    size,
    modules,
    version: qr.version,
    errorCorrectionLevel,
  };
}

export function padModules(modules: boolean[][], quiet = 4): boolean[][] {
  const size = modules.length;
  const full = size + quiet * 2;
  const out: boolean[][] = Array.from({ length: full }, () => new Array(full).fill(false));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) out[r + quiet][c + quiet] = modules[r][c];
  }
  return out;
}

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Rasterise a padded module matrix into crisp RGBA pixels for validation. */
export function rasterizeModules(
  padded: boolean[][],
  scale = 8,
  dark: [number, number, number] = [58, 47, 61],
  light: [number, number, number] = [255, 253, 249],
): RgbaImage {
  const modules = padded.length;
  const width = modules * scale;
  const height = width;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = padded[Math.floor(y / scale)];
    for (let x = 0; x < width; x++) {
      const isDark = row[Math.floor(x / scale)];
      const [r, g, b] = isDark ? dark : light;
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/** Decode an RGBA image with jsQR. */
export function decodeRgba(image: RgbaImage): string | null {
  const result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
  return result?.data ?? null;
}

/** Encode → rasterise → decode round trip used by the UI badge and tests. */
export function validateQrMatrix(matrix: QrMatrix, quiet = 4): { valid: boolean; decoded: string | null } {
  const padded = padModules(matrix.modules, quiet);
  const image = rasterizeModules(padded, 8);
  const decoded = decodeRgba(image);
  return { valid: decoded === matrix.text, decoded };
}

/** Flat, print-ready fallback QR (browser only). */
export async function makeFlatQrDataUrl(text: string, width = 720): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: 'M',
    margin: 4,
    width,
    color: { dark: '#3A2F3DFF', light: '#FFFDF9FF' },
  });
}

/* ------------------------------------------------------------------ */
/*  QR → 3D voxel flower plan                                          */
/* ------------------------------------------------------------------ */

export type QrTileKind = 'finder' | 'timing' | 'data';

export interface QrTile {
  row: number;
  col: number;
  kind: QrTileKind;
  /** 0 = rose finder, 1 = leaf timing, 2..6 = flower variations. */
  variant: number;
}

export function isFinderCell(row: number, col: number, size: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= size - 7;
  const inBottomLeft = row >= size - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function hashCell(row: number, col: number): number {
  let h = (row * 73856093) ^ (col * 19349663) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = h ^ (h >>> 13);
  return (h >>> 0) % 1000;
}

/**
 * Map every dark module of the QR matrix to a 3D tile.
 * Light modules are intentionally left empty (the cream board shows through),
 * which preserves the exact QR structure and the quiet zone.
 */
export function buildQrTilePlan(matrix: QrMatrix): QrTile[] {
  const tiles: QrTile[] = [];
  const { size, modules } = matrix;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!modules[r][c]) continue;
      if (isFinderCell(r, c, size)) {
        tiles.push({ row: r, col: c, kind: 'finder', variant: 0 });
      } else if (r === 6 || c === 6) {
        tiles.push({ row: r, col: c, kind: 'timing', variant: 1 });
      } else {
        tiles.push({ row: r, col: c, kind: 'data', variant: 2 + (hashCell(r, c) % 5) });
      }
    }
  }
  return tiles;
}
