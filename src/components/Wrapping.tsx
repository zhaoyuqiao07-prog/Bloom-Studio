import { useMemo } from 'react';
import type { PaperType, RibbonType } from '../lib/types';
import { shade } from '../lib/pixel';
import { STAGE } from '../data/options';

const STEP = 10;
const TOP_HALF = 270;
const BOTTOM_HALF = 78;
const ROW_COUNT = Math.floor((STAGE.wrapBottom - STAGE.wrapTop) / STEP);

function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 10000) / 10000;
}

function halfAt(y: number): number {
  const t = Math.max(0, Math.min(1, (y - STAGE.wrapTop) / (STAGE.wrapBottom - STAGE.wrapTop)));
  return TOP_HALF + (BOTTOM_HALF - TOP_HALF) * t;
}

function snappedHalf(yMid: number): number {
  return Math.max(STEP, Math.round(halfAt(yMid) / STEP) * STEP);
}

interface PaperProps {
  type: PaperType;
  color: string;
}

/** Pixel-stepped wrapping paper cone, rendered behind the flowers. */
export function WrappingBack({ paper }: { paper: PaperProps }) {
  const blocks = useMemo(() => {
    const { type, color } = paper;
    const base = color;
    const light = shade(base, 18);
    const dark = shade(base, -15);
    const deep = shade(base, -28);
    const transparent = type === 'transparent';
    const items: { x: number; y: number; w: number; h: number; fill: string; opacity?: number }[] = [];
    const opacity = transparent ? 0.34 : 1;

    for (let i = 0; i < ROW_COUNT; i++) {
      const y = STAGE.wrapTop + i * STEP;
      const half = snappedHalf(y + STEP / 2);
      const x0 = STAGE.centerX - half;
      const w = half * 2;

      // base row
      items.push({ x: x0, y, w, h: STEP, fill: base, opacity });
      // left light edge and right shadow edge (pixel shading)
      items.push({ x: x0, y, w: STEP * 2, h: STEP, fill: light, opacity: transparent ? 0.22 : 0.8 });
      items.push({ x: x0 + w - STEP * 4, y, w: STEP * 4, h: STEP, fill: dark, opacity: transparent ? 0.24 : 0.72 });
      items.push({ x: x0 + w - STEP, y, w: STEP, h: STEP, fill: deep, opacity: transparent ? 0.28 : 0.65 });
      // subtle fold highlight down the middle-left
      if (i % 3 === 0 && w > 180) {
        items.push({ x: STAGE.centerX - half * 0.34, y, w: STEP, h: STEP, fill: light, opacity: transparent ? 0.18 : 0.28 });
      }

      // paper-specific texture
      for (let x = x0 + STEP * 2; x <= x0 + w - STEP * 5; x += STEP) {
        const col = Math.round((x - STAGE.centerX) / STEP);
        const r = hash(i, col);
        if (type === 'kraft') {
          if (r < 0.16) items.push({ x, y: y + 3, w: STEP, h: 3, fill: r < 0.08 ? light : deep, opacity: 0.45 });
        } else if (type === 'blush') {
          if (r < 0.11) items.push({ x: x + 2, y: y + 2, w: 6, h: 6, fill: light, opacity: 0.6 });
        } else if (type === 'ivory') {
          if (r < 0.1) items.push({ x: x + 3, y: y + 1, w: 4, h: 8, fill: deep, opacity: 0.18 });
        } else if (type === 'white') {
          if (r < 0.06) items.push({ x: x + 3, y: y + 3, w: 4, h: 4, fill: '#DCE8EC', opacity: 0.5 });
        } else if (type === 'newspaper') {
          if (r < 0.5) {
            const dash = r < 0.25 ? 10 : 6;
            items.push({ x, y: y + 4, w: dash, h: 3, fill: '#6F6668', opacity: 0.34 });
          }
          if (i % 6 === 2 && r > 0.7) {
            items.push({ x: x - 4, y: y + 1, w: 28, h: 7, fill: '#5C5355', opacity: 0.38 });
          }
          if (col % 9 === 0) items.push({ x, y, w: 2, h: STEP, fill: deep, opacity: 0.25 });
        } else if (type === 'transparent') {
          if ((i + col) % 7 === 0) items.push({ x, y, w: STEP, h: STEP, fill: '#FFFFFF', opacity: 0.42 });
        }
      }
    }
    return items;
  }, [paper]);

  const { type, color } = paper;
  const light = shade(color, 22);
  const deep = shade(color, -25);

  return (
    <svg className="wrap-svg" viewBox="0 0 900 900" aria-hidden="true" shapeRendering="crispEdges">
      {blocks.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill={b.fill} opacity={b.opacity ?? 1} />
      ))}
      {type === 'transparent' && (
        <>
          <path
            d="M180 486 H720 V496 H700 V506 H680 V516 H670 V526 H660 V536 H640 V546 H630 V556 H620 V566 H600 V576 H590 V586 H580 V596 H570 V606 H560 V616 H540 V626 H530 V636 H520 V646 H510 V656 H500 V666 H490 V676 H480 V686 H470 V696 H460 V706 H450 V716 H440 V706 H430 V696 H420 V686 H410 V676 H400 V666 H390 V656 H380 V646 H370 V636 H360 V626 H350 V616 H330 V606 H320 V596 H310 V586 H300 V576 H290 V566 H280 V556 H270 V546 H260 V536 H250 V526 H240 V516 H230 V506 H210 V496 H180 Z"
            fill="none"
            stroke={light}
            strokeWidth="6"
            opacity="0.75"
          />
          <path d="M210 500 L260 500 L210 550 Z M270 520 L310 520 L250 580 Z" fill="#FFFFFF" opacity="0.35" />
        </>
      )}
      {type !== 'transparent' && (
        <path
          d="M180 486 H720 V496 H700 V506 H680 V516 H670 V526 H660 V536 H640 V546 H630 V556 H620 V566 H600 V576 H590 V586 H580 V596 H570 V606 H560 V616 H540 V626 H530 V636 H520 V646 H510 V656 H500 V666 H490 V676 H480 V686 H470 V696 H460 V706 H450 V716 H440 V706 H430 V696 H420 V686 H410 V676 H400 V666 H390 V656 H380 V646 H370 V636 H360 V626 H350 V616 H330 V606 H320 V596 H310 V586 H300 V576 H290 V566 H280 V556 H270 V546 H260 V536 H250 V526 H240 V516 H230 V506 H210 V496 H180 Z"
          fill="none"
          stroke={deep}
          strokeWidth="4"
          opacity="0.35"
        />
      )}
    </svg>
  );
}

interface RibbonProps {
  type: RibbonType;
  color: string;
}

/** Pixel ribbon band + bow rendered in front of the stems. */
export function WrappingFront({ paper, ribbon }: { paper: PaperProps; ribbon: RibbonProps }) {
  const blocks = useMemo(() => {
    const type = ribbon.type;
    if (type === 'none') return [];
    const base = ribbon.color;
    const light = shade(base, 24);
    const dark = shade(base, -16);
    const deep = shade(base, -30);
    const white = '#FFFDF9';
    const items: { x: number; y: number; w: number; h: number; fill: string; opacity?: number }[] = [];

    // horizontal band around the cone
    const bandY = 678;
    const bandH = 26;
    const half = Math.round(halfAt(bandY + bandH / 2) / STEP) * STEP;
    items.push({ x: 450 - half, y: bandY, w: half * 2, h: bandH, fill: base });
    items.push({ x: 450 - half, y: bandY, w: half * 2, h: 6, fill: light, opacity: type === 'cotton' ? 0.55 : 0.9 });
    items.push({ x: 450 - half, y: bandY + bandH - 6, w: half * 2, h: 6, fill: dark, opacity: 0.9 });
    for (let x = 450 - half; x < 450 + half; x += 16) {
      if (type === 'satin' && (x / 16) % 3 === 0) items.push({ x: x + 4, y: bandY + 8, w: 8, h: 3, fill: white, opacity: 0.55 });
      if (type === 'silk' && (x / 16) % 2 === 0) items.push({ x: x + 2, y: bandY + 11, w: 10, h: 3, fill: light, opacity: 0.85 });
      if (type === 'cotton') items.push({ x: x + 6, y: bandY + 10, w: 4, h: 4, fill: deep, opacity: 0.35 });
    }

    // tails (drawn first so the knot sits on top)
    for (let row = 0; row < 10; row++) {
      const y = 692 + row * 8;
      const shift = (row + 1) * 2.6;
      for (const side of [-1, 1]) {
        const cx = 450 + side * shift;
        const w = 24;
        const x0 = Math.round(cx - w / 2);
        items.push({ x: x0, y, w, h: 8, fill: base });
        items.push({ x: x0, y, w: 5, h: 8, fill: side < 0 ? light : base, opacity: side < 0 ? 0.85 : 1 });
        items.push({ x: x0 + w - 5, y, w: 5, h: 8, fill: side < 0 ? dark : deep, opacity: 0.85 });
        if (row === 9) {
          // swallow-tail notch
          items.push({ x: x0 + 8, y: y + 4, w: 8, h: 4, fill: '#00000000' as string, opacity: 0 });
        }
        if (type === 'cotton' && row % 2 === 0) items.push({ x: x0 + 6, y: y + 3, w: 4, h: 3, fill: deep, opacity: 0.3 });
        if (type === 'satin' && row % 3 === 1) items.push({ x: x0 + 4, y: y + 2, w: 6, h: 3, fill: white, opacity: 0.5 });
      }
    }

    // bow loops built from 8px cells
    const cell = 8;
    for (let gy = 626; gy < 690; gy += cell) {
      for (let gx = 336; gx < 564; gx += cell) {
        const cx = gx + cell / 2;
        const cy = gy + cell / 2;
        let loop: -1 | 0 | 1 = 0;
        for (const side of [-1, 1] as const) {
          const ox = 450 + side * 52;
          const oy = 660;
          const outer = ((cx - ox) / 48) ** 2 + ((cy - oy) / 26) ** 2 <= 1;
          const inner = ((cx - ox - side * 4) / 22) ** 2 + ((cy - oy - 2) / 10) ** 2 <= 1;
          if (outer && !inner) loop = side;
        }
        if (!loop) continue;
        const ox = 450 + loop * 52;
        const localY = cy - 660;
        const localX = (cx - ox) * loop;
        let fill = base;
        if (localY < -8 || localX > 24) fill = light;
        if (localY > 9) fill = dark;
        if (Math.abs(localY) > 22) fill = deep;
        items.push({ x: gx, y: gy, w: cell, h: cell, fill });
        if (type === 'satin' && localY < -12 && localX > 2 && localX < 26) {
          items.push({ x: gx + 1, y: gy + 2, w: 4, h: 3, fill: white, opacity: 0.55 });
        }
        if (type === 'silk' && localY > -4 && localY < 6 && localX > 4) {
          items.push({ x: gx, y: gy + 2, w: cell, h: 2, fill: light, opacity: 0.8 });
        }
        if (type === 'cotton' && (Math.round(cx) + Math.round(cy)) % 3 === 0) {
          items.push({ x: gx + 2, y: gy + 2, w: 4, h: 4, fill: deep, opacity: 0.28 });
        }
      }
    }

    // knot
    items.push({ x: 434, y: 668, w: 32, h: 30, fill: base });
    items.push({ x: 434, y: 668, w: 32, h: 7, fill: light, opacity: 0.85 });
    items.push({ x: 434, y: 691, w: 32, h: 7, fill: deep, opacity: 0.7 });
    items.push({ x: 438, y: 674, w: 8, h: 6, fill: white, opacity: type === 'cotton' ? 0.25 : 0.55 });
    if (type === 'cotton') {
      for (let i = 0; i < 6; i++) items.push({ x: 438 + i * 4, y: 680 + (i % 2) * 4, w: 3, h: 3, fill: deep, opacity: 0.3 });
    }

    return items.filter((b) => b.opacity !== 0);
  }, [ribbon]);

  /**
   * Front paper cone. Its rim sits just below the blooms so the flowers show
   * above the paper while leaves and stems are wrapped inside. The ribbon band
   * and bow are drawn on top of the paper.
   */
  const frontPaper = useMemo(() => {
    const { type, color } = paper;
    const base = color;
    const light = shade(base, 18);
    const dark = shade(base, -15);
    const deep = shade(base, -28);
    const transparent = type === 'transparent';
    const opacity = transparent ? 0.34 : 1;
    const items: { x: number; y: number; w: number; h: number; fill: string; opacity?: number }[] = [];

    for (let i = 0; i < ROW_COUNT; i++) {
      const y = STAGE.wrapTop + i * STEP;
      // The front rim sits at y = 616, just below the blooms; leaves and stems
      // are tucked inside the paper. Ribbon and bow sit on top of the paper.
      if (y < 616) continue;
      const half = snappedHalf(y + STEP / 2);
      const x0 = STAGE.centerX - half;
      const w = half * 2;
      items.push({ x: x0, y, w, h: STEP, fill: base, opacity });
      items.push({ x: x0, y, w: STEP * 2, h: STEP, fill: light, opacity: transparent ? 0.22 : 0.8 });
      items.push({ x: x0 + w - STEP * 4, y, w: STEP * 4, h: STEP, fill: dark, opacity: transparent ? 0.24 : 0.72 });
      items.push({ x: x0 + w - STEP, y, w: STEP, h: STEP, fill: deep, opacity: transparent ? 0.28 : 0.65 });
      if (i % 3 === 0 && w > 180) {
        items.push({ x: STAGE.centerX - half * 0.34, y, w: STEP, h: STEP, fill: light, opacity: transparent ? 0.18 : 0.28 });
      }
    }
    return items;
  }, [paper]);

  return (
    <svg className="wrap-svg wrap-front" viewBox="0 0 900 900" aria-hidden="true" shapeRendering="crispEdges">
      {frontPaper.map((b, i) => (
        <rect key={`front-paper-${i}`} x={b.x} y={b.y} width={b.w} height={b.h} fill={b.fill} opacity={b.opacity ?? 1} />
      ))}
      {blocks.map((b, i) => (
        <rect key={`rib-${i}`} x={b.x} y={b.y} width={b.w} height={b.h} fill={b.fill} opacity={b.opacity ?? 1} />
      ))}
    </svg>
  );
}
