import type { QrMatrix, QrTile } from './qr';
import { buildQrTilePlan } from './qr';
import type { BouquetDesign, PaperType, RibbonType } from './types';
import { getColor } from '../data/flowers';

export interface Voxel {
  /** Centre position in world units. */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  /** Optional rotation around the vertical axis, in radians. */
  ry?: number;
  /**
   * Optional rigid 3×3 rotation matrix (row-major) applied around the voxel's
   * own centre before scaling. Used to orient whole flower heads / paper panels
   * in 3D space rather than keeping them axis-aligned to the front plane.
   */
  rot?: readonly [number, number, number, number, number, number, number, number, number];
  /** Optional transparency (0-1), used for transparent wrapping paper. */
  opacity?: number;
}

export const QR_MODULE = 0.32;
/** Full-footprint base of every dark module. */
export const QR_BASE_COLOR = '#3A2F3D';
/** Opaque dark cap that guarantees every dark module reads dark from above. */
export const QR_CENTER_COLOR = '#2B2230';

const BASE_TOP = 0.06;
const CAP_HEIGHT = 0.05;

const PETAL_A = ['#D96486', '#A88BE0', '#6E9CE8', '#C96EB5', '#E57A70', '#5BB5A8'];
const PETAL_B = ['#7FBF95', '#F0B36A', '#B784D8', '#F08CB0', '#9CCB6E', '#86C5E8'];
const FINDER_OUTER = ['#C94F6D', '#A46BD1', '#6BB08A', '#D45E96'];
const FINDER_INNER = ['#9B6BD6', '#E87A9B', '#6EC49A', '#B678E3'];

/** Dark relief shades for the pixel flower carved on top of every dark cap. */
const RELIEF_COLORS = ['#3A2D40', '#34283A', '#2C2233', '#1E1722'];
const RELIEF_HEIGHTS = [0.012, 0.022, 0.034, 0.05];
const RELIEF_TINTS: Record<number, string> = {
  0: '#3B2936', // deep rose
  1: '#2E3040', // deep indigo
  2: '#3A2D40', // deep plum
  3: '#293631', // deep sage
  4: '#2E3040', // deep indigo
};

/**
 * 5 × 5 pixel-flower height maps. Every cell is filled, so the top view of a
 * dark module is a solid dark square; the flower only changes relief height
 * and dark hue, which keeps the QR matrix intact while still reading as a
 * voxel blossom in 3D.
 */
const FLOWER_PATTERNS: number[][][] = [
  // 0 · rose — concentric petals
  [
    [0, 1, 2, 1, 0],
    [1, 1, 2, 1, 1],
    [2, 2, 3, 2, 2],
    [1, 1, 2, 1, 1],
    [0, 1, 2, 1, 0],
  ],
  // 1 · daisy — eight-petal star
  [
    [0, 2, 1, 2, 0],
    [2, 1, 2, 1, 2],
    [1, 2, 3, 2, 1],
    [2, 1, 2, 1, 2],
    [0, 2, 1, 2, 0],
  ],
  // 2 · tulip — upright cup
  [
    [1, 2, 1, 2, 1],
    [1, 2, 2, 2, 1],
    [0, 1, 3, 1, 0],
    [0, 1, 2, 1, 0],
    [0, 1, 1, 1, 0],
  ],
  // 3 · leaf sprig — central vein
  [
    [0, 1, 2, 1, 0],
    [1, 2, 1, 2, 1],
    [2, 1, 3, 1, 2],
    [1, 2, 1, 2, 1],
    [0, 1, 2, 1, 0],
  ],
  // 4 · blossom — four corner buds
  [
    [2, 1, 1, 1, 2],
    [1, 2, 1, 2, 1],
    [1, 1, 3, 1, 1],
    [1, 2, 1, 2, 1],
    [2, 1, 1, 1, 2],
  ],
];

function pick<T>(arr: T[], row: number, col: number, salt = 0): T {
  return arr[(row * 7 + col * 13 + salt) % arr.length];
}

function hashCell(row: number, col: number, salt = 0): number {
  const x = Math.sin(row * 91.7 + col * 47.3 + salt * 13.9) * 43758.5453;
  return x - Math.floor(x);
}

function patternIndexFor(tile: QrTile): number {
  if (tile.kind === 'finder') return 0;
  if (tile.kind === 'timing') return 3;
  return (tile.variant - 2 + 5) % 5;
}

export interface QrVoxelScene {
  voxels: Voxel[];
  board: {
    topColor: string;
    frameColor: string;
    baseColor: string;
    paperColor: string;
    ribbonColor: string;
    width: number;
    contentWidth: number;
    module: number;
    extent: number;
  };
  tiles: QrTile[];
  counts: { darkModules: number; finderTiles: number; timingTiles: number; dataTiles: number };
}

const STEM_GREENS = ['#6E9C7B', '#5A8A6C', '#7FB08A', '#4F7D66'];
const LEAF_GREENS = ['#7FBF95', '#9CCB6E', '#5BB5A8'];
/** Warm deep-plum flower centre — rich in 3D without reading as black dots. */
const HEART = '#6E3E56';

/** Palette of bloom colours drawn from the saved bouquet's own flowers. */
function designPalette(design?: BouquetDesign): { petalsA: string[]; petalsB: string[] } {
  if (!design || design.flowers.length === 0) {
    return { petalsA: PETAL_A, petalsB: PETAL_B };
  }
  const colors = Array.from(new Set(design.flowers.map((f) => getColor(f.colorId).main)));
  if (colors.length === 0) return { petalsA: PETAL_A, petalsB: PETAL_B };
  return {
    petalsA: colors,
    petalsB: [...colors.slice(1), ...colors].length ? [...colors.slice(1), colors[0]] : PETAL_B,
  };
}

/**
 * Convert a valid QR matrix into a genuine 3D voxel flower-bouquet sculpture.
 *
 * Every dark module grows a vertical stem topped by a volumetric pixel bloom;
 * stem heights follow a bouquet dome (tall in the middle, shorter toward the
 * edges) so from the side / 3D view the sculpture reads as a real 3D bouquet
 * rather than a flat decorated tile.
 *
 * Two modes share the exact same 3D flower geometry:
 *  - `scanCaps: false` (3D / free view): only the coloured stems, leaves and
 *    blooms are shown — a lush, tall, rotatable flower sculpture.
 *  - `scanCaps: true` (Top scan view): an opaque full-footprint dark cap is
 *    placed strictly ABOVE that module's tallest voxel, with a 5 × 5 dark
 *    pixel-flower relief on top. Because an orthographic top-down projection
 *    ignores height and only sees x/z, every dark module reads as a solid dark
 *    square while light modules and the 4-module quiet zone stay open.
 *
 * Scanning reliability is preserved by construction:
 *  - no voxel ever leaves its own dark module footprint;
 *  - the cap of each dark module sits above every coloured voxel in that module;
 *  - all cap + relief colours are dark, giving stable QR binarisation.
 */
export function buildQrVoxelScene(
  matrix: QrMatrix,
  options: { scanCaps?: boolean; design?: BouquetDesign } = {},
): QrVoxelScene {
  const scanCaps = options.scanCaps !== false;
  const m = QR_MODULE;
  const size = matrix.size;
  const quiet = 4;
  const contentWidth = (size + quiet * 2) * m;
  const frame = 0.36;
  const boardW = contentWidth + frame * 2;
  const voxels: Voxel[] = [];
  const { petalsA, petalsB } = designPalette(options.design);
  const paper = options.design?.paper;
  const ribbon = options.design?.ribbon;

  const add = (cx: number, bottomY: number, cz: number, w: number, h: number, d: number, color: string) => {
    voxels.push({ x: cx, y: bottomY + h / 2, z: cz, w, h, d, color });
  };

  const tiles = buildQrTilePlan(matrix);
  const baseH = BASE_TOP;
  const baseY = 0.0;
  const hOuter = 0.09;
  const hInner = 0.13;
  const hHeart = 0.17;
  const center = (size - 1) / 2;
  const maxR = Math.max(1, Math.hypot(center, center));

  for (const tile of tiles) {
    const { row, col, kind, variant } = tile;
    const x = (col - center) * m;
    const z = (row - center) * m;

    // 1. Full dark footprint base — the actual QR module.
    add(x, baseY, z, m, baseH, m, QR_BASE_COLOR);

    // 2. Bouquet dome: stems grow taller toward the centre, with gentle variation.
    const r = Math.hypot(col - center, row - center) / maxR;
    const dome = Math.max(0, 1 - r * r);
    const jitter = hashCell(row, col, 31) * 0.34;
    const stemH = 0.12 + dome * 1.28 + jitter * (0.55 + dome * 0.75);
    const stemBottom = baseH;
    const stemColor = pick(STEM_GREENS, row, col, 9);
    const stemW = m * 0.13;

    // 3. Stem + a small leaf halfway up (kept strictly within the footprint).
    add(x, stemBottom, z, stemW, stemH, stemW, stemColor);
    if (hashCell(row, col, 43) > 0.45) {
      const leafY = stemBottom + stemH * (0.38 + hashCell(row, col, 47) * 0.26);
      const side = hashCell(row, col, 53) > 0.5 ? 1 : -1;
      add(
        x + side * m * 0.22,
        leafY,
        z,
        m * 0.34,
        0.07,
        m * 0.14,
        pick(LEAF_GREENS, row, col, 11),
      );
    }

    // 4. Volumetric pixel bloom at the top of the stem.
    const top = stemBottom + stemH;
    if (kind === 'finder') {
      const outer = pick(FINDER_OUTER, row, col, 1);
      const inner = pick(FINDER_INNER, row, col, 2);
      const off = m * 0.27;
      const ps = m * 0.42;
      for (const [dx, dz] of [[off, 0], [-off, 0], [0, off], [0, -off]]) {
        add(x + dx, top, z + dz, ps, hOuter, ps, outer);
      }
      const offD = m * 0.235;
      const pd = m * 0.27;
      for (const [dx, dz] of [[offD, offD], [-offD, offD], [offD, -offD], [-offD, -offD]]) {
        add(x + dx, top + hOuter, z + dz, pd, hInner, pd, inner);
      }
      add(x, top + hOuter + hInner, z, m * 0.3, hHeart, m * 0.3, HEART);
    } else if (kind === 'timing') {
      const horizontal = row === 6;
      const a = '#4F7D66';
      const b = '#3F6B55';
      if (horizontal) {
        add(x - m * 0.15, top, z, m * 0.46, hOuter, m * 0.26, a);
        add(x + m * 0.15, top + hOuter, z, m * 0.46, hInner, m * 0.22, b);
      } else {
        add(x, top, z - m * 0.15, m * 0.26, hOuter, m * 0.46, a);
        add(x, top + hOuter, z + m * 0.15, m * 0.22, hInner, m * 0.46, b);
      }
      add(x, top + hOuter + hInner, z, m * 0.26, hHeart * 0.85, m * 0.26, HEART);
    } else {
      const colA = pick(petalsA, row, col, 3);
      const colB = pick(petalsB, row, col, 5);
      const colC = pick(petalsA, row, col, 7);

      switch (variant) {
        case 2: {
          // Pixel rose — cardinal petals + diagonal buds + raised heart
          const off = m * 0.25;
          const ps = m * 0.36;
          for (const [dx, dz] of [[off, 0], [-off, 0], [0, off], [0, -off]]) {
            add(x + dx, top, z + dz, ps, hOuter, ps, colA);
          }
          const od = m * 0.23;
          const pd = m * 0.22;
          for (const [dx, dz] of [[od, od], [-od, od], [od, -od], [-od, -od]]) {
            add(x + dx, top + hOuter, z + dz, pd, hInner, pd, colB);
          }
          add(x, top + hOuter + hInner, z, m * 0.28, hHeart, m * 0.28, HEART);
          break;
        }
        case 3: {
          // Pixel tulip — three upright petals + heart
          add(x - m * 0.23, top, z, m * 0.27, hOuter, m * 0.38, colB);
          add(x + m * 0.23, top, z, m * 0.27, hOuter, m * 0.38, colB);
          add(x, top, z, m * 0.28, hInner, m * 0.42, colA);
          add(x, top + hInner, z, m * 0.2, hHeart, m * 0.3, HEART);
          break;
        }
        case 4: {
          // Pixel daisy — eight petals in two rings
          const off = m * 0.26;
          const ps = m * 0.30;
          for (const [dx, dz] of [[off, 0], [-off, 0], [0, off], [0, -off]]) {
            add(x + dx, top, z + dz, ps, hOuter, ps, colA);
          }
          const od = m * 0.20;
          const pd = m * 0.24;
          for (const [dx, dz] of [[od, od], [-od, od], [od, -od], [-od, -od]]) {
            add(x + dx, top + hOuter, z + dz, pd, hInner, pd, colB);
          }
          add(x, top + hOuter + hInner, z, m * 0.3, hHeart, m * 0.3, HEART);
          break;
        }
        case 5: {
          // Pixel leaf sprig — two leaves + a little bud
          add(x - m * 0.12, top, z, m * 0.62, hOuter, m * 0.26, colB);
          add(x + m * 0.14, top, z, m * 0.52, hInner, m * 0.23, '#4F7D66');
          add(x, top, z - m * 0.25, m * 0.24, hInner, m * 0.24, colA);
          add(x, top + hInner, z, m * 0.26, hHeart, m * 0.26, HEART);
          break;
        }
        default: {
          // Pixel blossom — corner buds + edge buds + heart
          for (const [dx, dz] of [[0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]]) {
            add(x + dx * m, top, z + dz * m, m * 0.26, hOuter, m * 0.26, colA);
          }
          add(x, top + hOuter, z - m * 0.25, m * 0.2, hInner, m * 0.2, colB);
          add(x, top + hOuter, z + m * 0.25, m * 0.2, hInner, m * 0.2, colC);
          add(x, top + hOuter + hInner, z, m * 0.3, hHeart, m * 0.3, HEART);
          break;
        }
      }
    }

    if (scanCaps) {
      // 5. Opaque dark cap placed strictly above this module's tallest voxel,
      //    so the top-down view is always a clean dark QR module.
      const capBottom = top + hOuter + hInner + hHeart + 0.005;
      add(x, capBottom, z, m, CAP_HEIGHT, m, QR_CENTER_COLOR);

      // 6. Dark pixel-flower relief on top of the cap.
      const pattern = FLOWER_PATTERNS[patternIndexFor(tile)];
      const tint = RELIEF_TINTS[patternIndexFor(tile)];
      const cell = m / 5;
      const reliefBase = capBottom + CAP_HEIGHT;
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          const level = pattern[i][j];
          const h = RELIEF_HEIGHTS[level];
          const baseColor = RELIEF_COLORS[level];
          const useTint = level <= 1 && hashCell(row + i, col + j, variant) > 0.56;
          const color = useTint ? tint : baseColor;
          add(
            x + (i - 2) * cell,
            reliefBase,
            z + (j - 2) * cell,
            cell * 0.94,
            h,
            cell * 0.94,
            color,
          );
        }
      }
    }
  }

  const finderTiles = tiles.filter((t) => t.kind === 'finder').length;
  const timingTiles = tiles.filter((t) => t.kind === 'timing').length;

  return {
    voxels,
    board: {
      topColor: '#FFF9F1',
      frameColor: paper?.color ?? '#EAC8D5',
      baseColor: ribbon?.type === 'none' ? (paper?.color ?? '#C8BCEB') : (ribbon?.color ?? '#C8BCEB'),
      paperColor: paper?.color ?? '#EAC8D5',
      ribbonColor: ribbon?.type === 'none' ? '' : (ribbon?.color ?? '#E7A3B5'),
      width: boardW,
      contentWidth,
      module: m,
      extent: boardW + 1.75,
    },
    tiles,
    counts: {
      darkModules: tiles.length,
      finderTiles,
      timingTiles,
      dataTiles: tiles.length - finderTiles - timingTiles,
    },
  };
}

/** Structural check: every dark module must be covered by a full dark base voxel. */
export function verifyQrVoxelCoverage(matrix: QrMatrix, scene: QrVoxelScene): boolean {
  const m = scene.board.module;
  const size = matrix.size;
  const bases = new Map<string, Voxel>();
  for (const v of scene.voxels) {
    if (v.color === QR_BASE_COLOR && Math.abs(v.w - m) < 1e-6 && Math.abs(v.d - m) < 1e-6) {
      const col = Math.round(v.x / m + (size - 1) / 2);
      const row = Math.round(v.z / m + (size - 1) / 2);
      bases.set(`${row},${col}`, v);
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const hasBase = bases.has(`${r},${c}`);
      if (hasBase !== matrix.modules[r][c]) return false;
    }
  }
  return true;
}

/**
 * Top-view structural check: every dark module must have an opaque dark cap
 * covering its full footprint, and no voxel may intrude into a light module.
 */
export function verifyQrTopView(matrix: QrMatrix, scene: QrVoxelScene): boolean {
  const m = scene.board.module;
  const size = matrix.size;
  const caps = new Map<string, Voxel>();
  for (const v of scene.voxels) {
    if (v.color === QR_CENTER_COLOR && Math.abs(v.w - m) < 1e-6 && Math.abs(v.d - m) < 1e-6) {
      const col = Math.round(v.x / m + (size - 1) / 2);
      const row = Math.round(v.z / m + (size - 1) / 2);
      caps.set(`${row},${col}`, v);
    }
    // No voxel may leave its own module cell (which would corrupt neighbours).
    const half = m / 2 + 1e-6;
    if (Math.abs(v.x) + v.w / 2 > ((size + 8) / 2) * m + 1e-6) return false;
    if (Math.abs(v.z) + v.d / 2 > ((size + 8) / 2) * m + 1e-6) return false;
    const colF = v.x / m + (size - 1) / 2;
    const rowF = v.z / m + (size - 1) / 2;
    const col = Math.round(colF);
    const row = Math.round(rowF);
    if (Math.abs(v.x - (col - (size - 1) / 2) * m) + v.w / 2 > half) return false;
    if (Math.abs(v.z - (row - (size - 1) / 2) * m) + v.d / 2 > half) return false;
    if (row >= 0 && row < size && col >= 0 && col < size) {
      if (!matrix.modules[row][col]) return false;
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const hasCap = caps.has(`${r},${c}`);
      if (hasCap !== matrix.modules[r][c]) return false;
    }
  }
  return true;
}
