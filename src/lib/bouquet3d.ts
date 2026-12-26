import type { BouquetDesign, FlowerInstance } from './types';
import type { Voxel } from './voxel';
import { FLOWER_MAP, getColor } from '../data/flowers';
import { SIZE_MAP } from '../data/options';
import { shade } from './pixel';

const U = 0.145; // voxel edge used by flower heads
const PX_TO_WORLD = 130;

type Vec3 = [number, number, number];
/** Row-major 3×3 rotation matrix: world = rot · local. */
type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

function vAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function vScale(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}
function vDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function vCross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function vLen(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}
function vNorm(v: Vec3): Vec3 {
  const l = vLen(v);
  return l > 1e-6 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
}

/**
 * Build a right-handed 3×3 basis whose local +Z axis points along `forward`
 * and whose local +Y axis stays as close to `upHint` as possible.
 * A bloom's +Z "face" (and raised centre) therefore points outward/upward.
 */
function basisFromForward(forward: Vec3, upHint: Vec3 = [0, 1, 0]): Mat3 {
  const n = vNorm(forward);
  let up = vAdd(upHint, vScale(n, -vDot(upHint, n)));
  if (vLen(up) < 1e-4) up = vCross(n, [1, 0, 0]);
  up = vNorm(up);
  const right = vNorm(vCross(up, n));
  return [
    right[0], up[0], n[0],
    right[1], up[1], n[1],
    right[2], up[2], n[2],
  ];
}

/** Rotation about world Y by `angle` radians (local +Z -> (sin a, 0, cos a)). */
function yawMat(angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

function rotateVec(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) ^ 0x45d9f3b;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = h ^ (h >>> 12);
  return (h >>> 0) % 1000;
}

interface HeadContext {
  voxels: Voxel[];
  cx: number;
  cy: number;
  cz: number;
  u: number;
  /** Add an axis-aligned voxel cube on the voxel grid (ix, iy, iz in grid units). */
  cube: (ix: number, iy: number, iz: number, color: string, size?: number) => void;
  /** Add a custom box centred at (ix, iy, iz) grid units. */
  box: (ix: number, iy: number, iz: number, w: number, h: number, d: number, color: string) => void;
}

function makeCtx(voxels: Voxel[], cx: number, cy: number, cz: number, rot: Mat3 | null = null): HeadContext {
  const place = (ix: number, iy: number, iz: number, w: number, h: number, d: number, color: string) => {
    const local: Vec3 = [ix * U, iy * U, iz * U];
    const offset = rot ? rotateVec(rot, local) : local;
    voxels.push({
      x: cx + offset[0],
      y: cy + offset[1],
      z: cz + offset[2],
      w,
      h,
      d,
      color,
      ...(rot ? { rot } : {}),
    });
  };
  return {
    voxels,
    cx,
    cy,
    cz,
    u: U,
    cube(ix, iy, iz, color, size = 0.94) {
      place(ix, iy, iz, U * size, U * size, U * size, color);
    },
    box(ix, iy, iz, w, h, d, color) {
      place(ix, iy, iz, w, h, d, color);
    },
  };
}

/**
 * Solid voxel sphere on the head's local grid. Filled (not a hollow front disc)
 * so every flower bloom has real, rounded thickness from every viewing angle.
 */
function sphereCells(R: number, squashZ = 1): [number, number, number][] {
  const cells: [number, number, number][] = [];
  const n = Math.ceil(R);
  for (let iz = -n; iz <= n; iz++) {
    for (let iy = -n; iy <= n; iy++) {
      for (let ix = -n; ix <= n; ix++) {
        if (Math.hypot(ix, iy, iz / squashZ) <= R + 0.2) cells.push([ix, iy, iz]);
      }
    }
  }
  return cells;
}

/**
 * Rose / peony / dahlia / ranunculus / lisianthus: a solid spherical bloom with
 * a spiralling petal shell and a raised centre facing outward (+Z).
 */
function layeredBloomSphere(ctx: HeadContext, R: number, colors: string[], ruffled = false): void {
  const rr = Math.max(1, R);
  for (const [ix, iy, iz] of sphereCells(R)) {
    const d = Math.hypot(ix, iy, iz) / rr;
    const angle = Math.atan2(iy, ix) + d * 3.4;
    const petal = Math.sin(angle * 5);
    let c: string;
    if (d < 0.34) c = colors[3] ?? colors[2];
    else if (d < 0.62) c = petal > 0 ? colors[2] : colors[1];
    else if (d < 0.84) c = petal > 0 ? colors[0] : colors[1];
    else c = (ix + iy + iz) % 3 === 0 ? colors[1] : colors[0];
    ctx.cube(ix, iy, iz, c);
  }
  // Raised core on the outward face.
  ctx.cube(0, 0, Math.round(R) + 1, colors[3] ?? colors[2], 1.12);
  ctx.cube(-1, 0, Math.round(R), colors[2]);
  ctx.cube(0, 1, Math.round(R), colors[2]);
  if (ruffled) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.cube(Math.round(Math.cos(a) * (R + 1)), Math.round(Math.sin(a) * (R + 1)), (i % 3) - 1, colors[1], 0.82);
    }
  }
}

/**
 * Sunflower / gerbera / aster / anemone / alstroemeria: a solid spherical bloom
 * with a dark disc floret on its outward face and radial petal stripes around it.
 */
function radialBloomSphere(ctx: HeadContext, R: number, petal: string, petalAlt: string, centerColors: string[]): void {
  const rr = Math.max(1, R);
  for (const [ix, iy, iz] of sphereCells(R)) {
    const faceR = Math.hypot(ix, iy) / rr;
    const d = Math.hypot(ix, iy, iz) / rr;
    if (iz > 0 && faceR < 0.5) {
      ctx.cube(ix, iy, iz, centerColors[Math.abs(ix + iy) % centerColors.length]);
    } else {
      const stripe = Math.sin(Math.atan2(iy, ix) * 8) > 0;
      ctx.cube(ix, iy, iz, d > 0.78 ? (stripe ? petalAlt : petal) : (stripe ? petal : petalAlt));
    }
  }
  ctx.cube(0, 0, Math.round(R) + 1, centerColors[centerColors.length - 1], 1.15);
}

/**
 * Lily / orchid / iris: a solid central sphere with thick, three-dimensional
 * radiating petals (several voxels deep), not a flat star cutout.
 */
function starBloomSphere(ctx: HeadContext, R: number, colors: string[], arms: number, centerColors: string[]): void {
  const coreR = Math.max(2, R - 1);
  for (const [ix, iy, iz] of sphereCells(coreR)) {
    const d = Math.hypot(ix, iy, iz) / coreR;
    ctx.cube(ix, iy, iz, d < 0.5 ? centerColors[centerColors.length - 1] : (colors[2] ?? colors[0]));
  }
  for (let i = 0; i < arms; i++) {
    const a = -Math.PI / 2 + (Math.PI * 2 * i) / arms;
    for (let d = 1; d <= R + 1; d++) {
      const ix = Math.round(Math.cos(a) * d);
      const iy = Math.round(Math.sin(a) * d);
      const c = d >= R ? colors[1] : d % 2 === 0 ? colors[0] : colors[1];
      ctx.cube(ix, iy, 0, c);
      ctx.cube(ix, iy, 1, colors[0], 0.86);
      if (d <= R) ctx.cube(ix, iy, -1, colors[2] ?? colors[0], 0.82);
    }
  }
  ctx.cube(0, 0, Math.round(coreR) + 1, centerColors[centerColors.length - 1], 1.12);
}

/**
 * Tulip / calla: a plump ellipsoid cup with a recessed floret on the outward
 * face — rounded thickness from the side, distinct from the flat sprite.
 */
function cupBloomSphere(ctx: HeadContext, R: number, colors: string[], center: string): void {
  for (const [ix, iy, iz] of sphereCells(R, 1.35)) {
    const faceR = Math.hypot(ix, iy) / Math.max(1, R);
    const inMouth = iz >= Math.round(R * 0.7) && faceR < 0.55;
    const c = inMouth ? center : ix < 0 ? colors[1] : ix > 0 ? colors[0] : colors[2] ?? colors[0];
    ctx.cube(ix, iy, iz, c);
  }
  ctx.cube(0, 0, Math.round(R * 1.35) + 1, shade(center, 12), 0.95);
}

/**
 * Delphinium / liatris / stock / sweetpea: a vertical 3D spike built from
 * stacked small solid spheres (flower buds), never a flat zigzag.
 */
function spikeBloomSphere(ctx: HeadContext, R: number, colors: string[], style: 'spike' | 'cluster' | 'fluffy'): void {
  const height = R + (style === 'spike' ? 4 : 3);
  for (let iy = 0; iy <= height; iy++) {
    const t = iy / height;
    const budR = Math.max(1.5, (style === 'fluffy' ? 2.2 : 1.9) * (1 - t * 0.35));
    const side = iy % 2 === 0 ? 1 : -1;
    const bx = side * (style === 'spike' ? 0.9 : 0.7);
    for (const [dx, dy, dz] of sphereCells(budR)) {
      const c = colors[(iy + Math.abs(dx) + Math.abs(dz)) % colors.length] ?? colors[0];
      ctx.cube(bx + dx, iy + dy, dz, c, 0.9);
    }
  }
}

/**
 * Filler blossoms: either a spherical cloud of tiny 3D buds (baby's breath) or
 * a compact solid sphere speckled with florets — always with real depth.
 */
function fillerBloomSphere(ctx: HeadContext, R: number, colors: string[], variant: number): void {
  if (variant === 0) {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.3999632297;
      const bx = Math.round(Math.cos(theta) * rad * R);
      const by = Math.round(y * R);
      const bz = Math.round(Math.sin(theta) * rad * R);
      for (const [dx, dy, dz] of sphereCells(1.2)) {
        ctx.cube(bx + dx, by + dy, bz + dz, colors[(i + Math.abs(dx)) % colors.length], 0.72);
      }
    }
    for (const [dx, dy, dz] of sphereCells(1.2)) ctx.cube(dx, dy, dz, colors[0], 0.78);
    return;
  }
  for (const [ix, iy, iz] of sphereCells(Math.max(2, R))) {
    const d = Math.hypot(ix, iy, iz) / Math.max(1, R);
    const c = d < 0.42 ? colors[colors.length - 1] : colors[Math.abs(ix + iy + iz) % colors.length];
    ctx.cube(ix, iy, iz, c, 0.9);
  }
}

/**
 * Greenery / decorative foliage stays a thin leaf spray — the user explicitly
 * wants leaves and grass to read as flat leaves while blooms are solid spheres.
 */
function greenerySpray(ctx: HeadContext, R: number, colors: string[], speciesId: string): void {
  const round = speciesId === 'eucalyptus' || speciesId === 'decorative';
  const fine = speciesId === 'fern' || speciesId === 'dustymiller';
  const count = R + 6;
  for (let i = 0; i < count; i++) {
    const iy = -Math.floor(count / 2) + i;
    const side = i % 2 === 0 ? 1 : -1;
    const taper = 1 - (i / count) * 0.35;
    const len = (round ? R * 1.15 : fine ? R + 1.4 : R + 0.9) * taper;
    const c = i % 3 === 0 ? colors[1] : colors[0];
    const dz = ((i % 3) - 1) * 0.2;
    if (round) {
      const leafW = len * U;
      ctx.box(side * (len / 2), iy, 0.1 + dz, leafW + 0.03, U * 0.95, U * 0.95, c);
    } else {
      ctx.box(side * (len / 2), iy, dz, Math.max(1, len) * U, U * 0.52, U * 0.85, c);
      ctx.box(side * len, iy - 0.25, 0.15 + dz, U * 0.9, U * 0.5, U * 0.7, i % 2 ? colors[1] : colors[0]);
    }
  }
  for (let iy = -Math.floor(count / 2) - 1; iy <= Math.floor(count / 2); iy++) {
    ctx.box(0, iy, -0.1, U * 0.45, U * 1.05, U * 0.45, colors[2] ?? colors[0]);
  }
  if (speciesId === 'decorative') {
    ctx.cube(R * 0.6, 2, 1.5, colors[2] ?? colors[0], 0.8);
    ctx.cube(-R * 0.6, -2, 1.5, colors[1], 0.8);
  }
}

export function buildHeadVoxels(
  speciesId: string,
  colorId: string,
  cx: number,
  cy: number,
  cz: number,
  scaleFactor: number,
  rot: Mat3 | null = null,
): Voxel[] {
  const species = FLOWER_MAP[speciesId];
  if (!species) return [];
  const color = getColor(colorId);
  const voxels: Voxel[] = [];
  const ctx = makeCtx(voxels, cx, cy, cz, rot);
  const palette = [color.main, color.light, color.dark, color.deep];
  const R = Math.max(2, Math.min(5, Math.round((0.46 * species.size * scaleFactor) / U)));

  if (species.category === 'greenery') {
    greenerySpray(ctx, Math.max(2, R), [color.main, color.light, color.dark, color.deep], speciesId);
    return voxels;
  }

  if (species.category === 'line') {
    switch (speciesId) {
      case 'iris':
        starBloomSphere(ctx, Math.max(2, R), palette, 6, [color.light, color.deep]);
        break;
      case 'sweetpea':
        fillerBloomSphere(ctx, Math.max(2, R), [color.main, color.light], 2);
        break;
      case 'liatris':
        spikeBloomSphere(ctx, Math.max(2, R), [color.main, color.light, color.dark], 'fluffy');
        break;
      case 'stock':
        spikeBloomSphere(ctx, Math.max(2, R), [color.main, color.light, color.dark], 'cluster');
        break;
      default:
        spikeBloomSphere(ctx, Math.max(2, R), [color.main, color.light, color.dark], 'spike');
        break;
    }
    return voxels;
  }

  if (species.category === 'filler') {
    switch (speciesId) {
      case 'babysbreath':
        fillerBloomSphere(ctx, Math.max(2, R), [color.main, color.light, color.main], 0);
        break;
      case 'yarrow':
        fillerBloomSphere(ctx, Math.max(2, R), [color.main, color.light, color.dark], 1);
        break;
      case 'statice':
      case 'waxflower':
      case 'astrantia':
        fillerBloomSphere(ctx, Math.max(2, R), [color.main, color.light, color.dark], 2);
        break;
      case 'anemone':
        radialBloomSphere(ctx, Math.max(2, R), color.main, color.light, ['#3E323D', '#55414F', '#2E2631']);
        break;
      case 'aster':
      case 'alstroemeria':
        radialBloomSphere(ctx, Math.max(2, R), color.main, color.light, [color.center ?? '#F2C94C', shade(color.center ?? '#F2C94C', -15), color.deep]);
        break;
      default:
        layeredBloomSphere(ctx, Math.max(2, R), palette);
        break;
    }
    return voxels;
  }

  // focal flowers — all solid, spherical blooms with thickness
  switch (speciesId) {
    case 'sunflower':
      radialBloomSphere(ctx, R, color.main, color.light, ['#5A3D33', color.center ?? '#8A5E3F', '#6B4735']);
      break;
    case 'gerbera':
      radialBloomSphere(ctx, R, color.main, color.light, [color.center ?? '#6B4A3A', color.deep, '#4A332D']);
      break;
    case 'lily':
      starBloomSphere(ctx, Math.max(3, R), [color.main, color.light, color.dark], 6, ['#CBD99C', '#E8C36A', color.deep]);
      break;
    case 'orchid':
      starBloomSphere(ctx, Math.max(2, R), [color.main, color.light, color.dark], 5, ['#F3D27A', color.deep]);
      break;
    case 'tulip':
      cupBloomSphere(ctx, Math.max(2, R), palette, '#E8C36A');
      break;
    case 'calla':
      cupBloomSphere(ctx, Math.max(2, R), palette, '#E8C36A');
      break;
    case 'peony':
      layeredBloomSphere(ctx, R, palette, true);
      break;
    case 'dahlia':
      layeredBloomSphere(ctx, R, [color.main, color.light, color.dark, color.deep], false);
      break;
    case 'rose':
    case 'lisianthus':
    case 'ranunculus':
    default:
      layeredBloomSphere(ctx, R, palette);
      break;
  }
  return voxels;
}

export interface GiftVoxelScene {
  voxels: Voxel[];
  counts: { flowers: number; voxels: number; colours: number };
  camera: { target: [number, number, number]; fitHeight: number; fitWidth: number };
  speciesUsed: string[];
}

/**
 * Reassemble the saved 2D bouquet into a genuine 3D spatial arrangement.
 *
 * The 2D editor stores stems as (x, y) anchors with a rotation, scale and a
 * front-to-back z layer. Here those are lifted into real 3D space:
 *  - horizontal fan (x) and layer order (z) become an elliptical footprint;
 *  - bloom heights follow a dome profile (tall centre, lower outer rim);
 *  - every bloom is a solid 3D voxel sphere oriented outward/upward, so the
 *    bouquet has true volume and thickness from any angle (leaves stay flat);
 *  - the wrapping paper is a hollow, multi-panel tapered cone with an open
 *    mouth; stems converge inside the cone and emerge through the opening;
 *  - the ribbon is a 3D band wrapped around that cone with a front bow.
 *
 * Species, colours, counts, left/right + front/back ordering, scale, wrapping
 * paper and ribbon all come directly from the saved design.
 */
export function buildGiftVoxelScene(design: BouquetDesign): GiftVoxelScene {
  const voxels: Voxel[] = [];
  const size = SIZE_MAP[design.size];
  const sizeScale = size.scale;
  const spread = size.spread;
  const flowers = design.flowers;
  const count = flowers.length;
  const avgZ = count ? flowers.reduce((s, f) => s + f.z, 0) / count : 0;
  const zValues = flowers.map((f) => f.z);
  const zSpan = count > 1 ? Math.max(1, Math.max(...zValues) - Math.min(...zValues)) : 1;

  const add = (
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    color: string,
    opacity?: number,
    rot?: Mat3,
  ) => {
    voxels.push({
      x, y, z, w, h, d, color,
      ...(opacity !== undefined ? { opacity } : {}),
      ...(rot ? { rot } : {}),
    });
  };

  // ---- hollow tapered wrapping-paper cone (open cup mouth) ----
  const paper = design.paper;
  const pBase = paper.color;
  const pLight = shade(pBase, 18);
  const pDark = shade(pBase, -16);
  const pDeep = shade(pBase, -28);
  const transparent = paper.type === 'transparent';

  const coneBottomY = -1.72;
  // Raise the cup mouth so the paper wraps around the lower stems and hides
  // the leaf tufts, leaving only short flower necks above the rim.
  const coneTopY = 0.26;
  const coneBottomR = 0.20 * spread;
  const coneTopR = 1.24 * spread;
  const radiusAt = (t: number) => coneBottomR + (coneTopR - coneBottomR) * t;
  const bindY = coneBottomY + 0.42;

  const panelCount = 12;
  const verticalSegments = 5;
  const panelArc = (Math.PI * 2) / panelCount;
  for (let p = 0; p < panelCount; p++) {
    const theta = (p + 0.5) * panelArc;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta); // +1 = front (+z), -1 = back (-z)
    const topY = coneTopY - sinT * 0.20 + (p % 2 === 0 ? 0.035 : -0.025);
    const span = topY - coneBottomY;
    const rot = yawMat(Math.PI / 2 - theta); // local +Z faces radially outward
    const tone = cosT > 0.35 ? pDark : cosT < -0.35 ? pLight : (p % 2 === 0 ? pBase : pLight);
    const opacity = transparent ? 0.34 : 1;

    for (let s = 0; s < verticalSegments; s++) {
      const t = (s + 0.5) / verticalSegments;
      const r = radiusAt(t);
      const y = coneBottomY + span * t;
      const segH = span / verticalSegments + 0.035;
      const segW = 2 * r * Math.sin((panelArc * 1.14) / 2);
      const thick = transparent ? 0.055 : 0.075;
      add(r * cosT, y, r * sinT, segW, segH, thick, tone, opacity, rot);

      if (!transparent) {
        add(
          (r + 0.01) * cosT + sinT * segW * 0.36,
          y,
          (r + 0.01) * sinT - cosT * segW * 0.36,
          0.09,
          segH,
          0.035,
          sinT > 0.1 ? pLight : pDeep,
          1,
          rot,
        );
      }
    }

    if (!transparent && sinT > 0.15) {
      for (let s = 1; s < verticalSegments; s++) {
        const t = (s + 0.5) / verticalSegments;
        const r = radiusAt(t) + 0.055;
        const y = coneBottomY + span * t;
        const segW = 2 * r * Math.sin((panelArc * 1.05) / 2);
        if (paper.type === 'newspaper') {
          add(r * cosT, y + 0.02, r * sinT, segW * 0.7, 0.045, 0.025, '#5C5355', 0.6, rot);
        } else if (paper.type === 'blush' && s % 2 === 1) {
          add(r * cosT, y, r * sinT, 0.1, 0.06, 0.025, pLight, 1, rot);
        } else if (paper.type === 'kraft' && s % 2 === 0) {
          add(r * cosT, y + 0.02, r * sinT, segW * 0.6, 0.035, 0.025, pDeep, 0.45, rot);
        }
      }
    }
  }

  // Pixel plinth under the cone tip.
  add(0, coneBottomY - 0.09, 0, 0.92, 0.13, 0.92, '#C8BCEB');
  add(0, coneBottomY - 0.19, 0, 1.12, 0.08, 1.12, '#B7D3C0');

  // ---- 3D ribbon band wrapped around the cone + front bow ----
  if (design.ribbon.type !== 'none') {
    const rBase = design.ribbon.color;
    const rLight = shade(rBase, 24);
    const rDark = shade(rBase, -16);
    const rDeep = shade(rBase, -30);
    const rt = 0.40;
    const bandY = coneBottomY + (coneTopY - coneBottomY) * rt;
    const bandR = radiusAt(rt) + 0.045;
    const bandArc = (Math.PI * 2) / panelCount;
    const bandW = 2 * bandR * Math.sin((bandArc * 1.2) / 2);
    for (let p = 0; p < panelCount; p++) {
      const theta = (p + 0.5) * bandArc;
      const rot = yawMat(Math.PI / 2 - theta);
      add(bandR * Math.cos(theta), bandY, bandR * Math.sin(theta), bandW, 0.18, 0.07, rBase, 1, rot);
      add(bandR * Math.cos(theta), bandY + 0.075, bandR * Math.sin(theta), bandW, 0.035, 0.085, rLight, 1, rot);
      add(bandR * Math.cos(theta), bandY - 0.075, bandR * Math.sin(theta), bandW, 0.035, 0.085, rDark, 1, rot);
    }
    const zf = bandR + 0.11;
    for (const side of [-1, 1] as const) {
      for (let k = 0; k < 4; k++) {
        const t = k / 3;
        add(side * (0.14 + t * 0.08), bandY - 0.12 - t * 0.42, zf - t * 0.06, 0.13, 0.13, 0.07, k === 3 ? rDeep : side < 0 ? rBase : rDark);
      }
      const lx = side * 0.31;
      add(lx, bandY + 0.10, zf + 0.02, 0.36, 0.09, 0.14, rLight);
      add(lx, bandY - 0.08, zf + 0.02, 0.36, 0.09, 0.14, rDark);
      add(side * 0.49, bandY + 0.01, zf + 0.03, 0.11, 0.25, 0.14, rBase);
      add(side * 0.19, bandY + 0.01, zf, 0.10, 0.19, 0.11, rDeep);
    }
    add(0, bandY, zf + 0.09, 0.22, 0.25, 0.18, rBase);
    add(-0.04, bandY + 0.07, zf + 0.19, 0.09, 0.06, 0.03, rLight);
    add(0.05, bandY - 0.08, zf + 0.19, 0.09, 0.05, 0.03, rDeep);
  }

  // ---- flowers, stems and leaves in 3D space ----
  const stemColors = ['#6E9E7C', '#5E8C6E', '#82B28E'];
  const leafColors = ['#7BA888', '#5F8C70', '#A9D0AE'];

  flowers.forEach((f: FlowerInstance, index) => {
    const rotRad = (f.rotation * Math.PI) / 180;
    const Hpx = 33 * 6.2 * sizeScale * f.scale;
    const headPxX = f.x + Math.sin(rotRad) * Hpx;
    const headPxY = f.y - Math.cos(rotRad) * Hpx;

    const x3 = ((headPxX - 450) / PX_TO_WORLD) * 0.84;
    const depthRank = count > 1 ? (f.z - avgZ) / (zSpan / 2) : 0;
    const golden = index * 2.3999632297;
    const z3 = depthRank * 0.74 * spread + Math.sin(golden) * 0.14;

    const radial = Math.hypot(x3 / (1.55 * spread), z3 / (1.0 * spread));
    const dome = Math.max(0, 1 - Math.min(1, radial) ** 2);
    const yVar = (740 - f.y) / 520;
    const y3 = 0.30 + dome * 0.96 * sizeScale + yVar * 0.16 + (hash(index, 7) / 1000 - 0.5) * 0.08;
    const scaleFactor = f.scale * sizeScale;
    const species = FLOWER_MAP[f.speciesId];
    if (!species) return;

    const forward: Vec3 = [x3 * 0.52, 0.72 + dome * 0.5, z3 * 0.58 + 0.18];
    const headBasis = basisFromForward(forward);

    const headBase: Vec3 = [x3, y3 - 0.12, z3];
    const bind: Vec3 = [x3 * 0.06, bindY, z3 * 0.06];
    const mid: Vec3 = [x3 * 0.8, (y3 + bindY) * 0.5, z3 * 0.8];
    const steps = 14;
    const segH = (y3 - 0.12 - bindY) / steps + 0.035;
    const thick = species.category === 'line' || species.category === 'greenery' ? 0.055 : 0.072;
    let prev = headBase;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const it = 1 - t;
      const cur: Vec3 = [
        it * it * headBase[0] + 2 * it * t * mid[0] + t * t * bind[0],
        it * it * headBase[1] + 2 * it * t * mid[1] + t * t * bind[1],
        it * it * headBase[2] + 2 * it * t * mid[2] + t * t * bind[2],
      ];
      const c = stemColors[(s + index) % stemColors.length];
      add(cur[0], (cur[1] + prev[1]) * 0.5, cur[2], thick, segH, thick, c);
      prev = cur;
    }

    if (species.category !== 'greenery' && species.category !== 'line') {
      for (const [k, t] of [0.40, 0.54].entries()) {
        const it = 1 - t;
        const lx = it * it * headBase[0] + 2 * it * t * mid[0] + t * t * bind[0];
        const ly = it * it * headBase[1] + 2 * it * t * mid[1] + t * t * bind[1];
        const lz = it * it * headBase[2] + 2 * it * t * mid[2] + t * t * bind[2];
        const side = (index + k) % 2 === 0 ? 1 : -1;
        const c = leafColors[(index + k) % leafColors.length];
        const leafBasis = basisFromForward(vNorm([side * 0.78, 0.36, z3 * 0.18 + side * 0.12]));
        add(lx + side * 0.08, ly, lz + 0.02, 0.11, 0.045, 0.22, c, undefined, leafBasis);
        add(lx + side * 0.18, ly - 0.06, lz + 0.03, 0.08, 0.04, 0.14, leafColors[(index + k + 1) % leafColors.length], undefined, leafBasis);
      }
    }

    const headVoxels = buildHeadVoxels(f.speciesId, f.colorId, x3, y3, z3, scaleFactor, headBasis);
    voxels.push(...headVoxels);
  });

  const colors = new Set(voxels.map((v) => v.color));
  const speciesUsed = Array.from(new Set(flowers.map((f) => f.speciesId)));

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const v of voxels) {
    if (v.opacity !== undefined && v.opacity < 0.5) continue;
    minX = Math.min(minX, v.x - v.w / 2);
    maxX = Math.max(maxX, v.x + v.w / 2);
    minY = Math.min(minY, v.y - v.h / 2);
    maxY = Math.max(maxY, v.y + v.h / 2);
  }
  const centerY = Number.isFinite(minY) ? (minY + maxY) / 2 : 0.08;
  const fitHeight = Number.isFinite(minY) ? Math.max(4.4, (maxY - minY) * 1.24) : 5.3;
  const fitWidth = Number.isFinite(minX) ? Math.max(4.2, (maxX - minX) * 1.22) : 4.7;

  return {
    voxels,
    counts: { flowers: count, voxels: voxels.length, colours: colors.size },
    camera: { target: [0, Number(centerY.toFixed(3)), 0], fitHeight: Number(fitHeight.toFixed(3)), fitWidth: Number(fitWidth.toFixed(3)) },
    speciesUsed,
  };
}
