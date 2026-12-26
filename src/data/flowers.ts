import type { ColorOption, FlowerCategory, FlowerSpecies } from '../lib/types';
import {
  STEM,
  paintCircle,
  paintEllipse,
  paintLeaf,
  paintLine,
  paintPetal,
  paintStem,
  paintStemLeaves,
  shade,
  type PixelGrid,
} from '../lib/pixel';

/* ------------------------------------------------------------------ */
/*  Colour library                                                     */
/* ------------------------------------------------------------------ */

const c = (
  id: string,
  en: string,
  zh: string,
  main: string,
  light: string,
  dark: string,
  deep: string,
  center?: string,
): ColorOption => ({ id, name: { en, zh }, main, light, dark, deep, ...(center ? { center } : {}) });

export const COLORS: Record<string, ColorOption> = {
  red: c('red', 'Ruby Red', '宝石红', '#D65A62', '#F39499', '#A83646', '#7C2434'),
  pink: c('pink', 'Blush Pink', '腮红粉', '#F0A6C0', '#FFD4E1', '#D57B9C', '#B45D7F'),
  white: c('white', 'Ivory White', '象牙白', '#FFF9F1', '#FFFFFF', '#E3D6CF', '#C4B3AC'),
  yellow: c('yellow', 'Butter Yellow', '奶油黄', '#F7D46E', '#FFF0AE', '#DEB047', '#B98A31'),
  orange: c('orange', 'Tangerine', '蜜橘橙', '#F3A15F', '#FFD0A4', '#D47C43', '#AE5D2D'),
  lavender: c('lavender', 'Lavender', '薰衣草紫', '#C4B5EA', '#E8E0FC', '#9B8BCF', '#7B6BB2'),
  peach: c('peach', 'Peach', '蜜桃', '#F8C4B0', '#FFE3D6', '#E19A82', '#C07862'),
  blush: c('blush', 'Rose Blush', '浅玫瑰', '#EAB9CC', '#FFE1EB', '#C98FA7', '#A96E87'),
  magenta: c('magenta', 'Berry', '莓果紫红', '#D67AA5', '#F5B6D2', '#B05681', '#8A3B62'),
  burgundy: c('burgundy', 'Burgundy', '酒红', '#A64B5F', '#D27E8F', '#7D3043', '#5C1F2F'),
  coral: c('coral', 'Coral', '珊瑚', '#F28B82', '#FFC2BA', '#D3655E', '#AC4742'),
  sky: c('sky', 'Sky Blue', '天空蓝', '#A5C7EA', '#D8EAFC', '#7BA4CF', '#5B83AF'),
  blue: c('blue', 'Cornflower', '矢车菊蓝', '#7F9FD8', '#BACFF3', '#5C7BB4', '#405D94'),
  purple: c('purple', 'Violet', '紫罗兰', '#A987CE', '#D6BEEF', '#8262AA', '#624586'),
  cream: c('cream', 'Cream', '奶油白', '#FBEFD8', '#FFFAEE', '#E4D0B0', '#C6AD88'),
  lime: c('lime', 'Fresh Lime', '青柠绿', '#C6DD97', '#E8F4C2', '#A0BC70', '#7D9757'),
  green: c('green', 'Leaf Green', '叶绿', '#8DBF9A', '#C0E0C7', '#659577', '#49765C'),
  sage: c('sage', 'Sage', '鼠尾草绿', '#A8C7B1', '#D3E7D8', '#81A48C', '#628470'),
  olive: c('olive', 'Olive', '橄榄绿', '#9AA980', '#C5D1AF', '#778762', '#5B6A4A'),
  silver: c('silver', 'Dusty Silver', '银灰绿', '#B5C6C1', '#E1ECE8', '#8DA09C', '#6D807C'),
  dusty: c('dusty', 'Dusty Rose', '灰粉', '#D8A5B7', '#F4CEDB', '#B67E93', '#946077'),
  apricot: c('apricot', 'Apricot', '杏色', '#F6B789', '#FFDABF', '#D69263', '#B26F43'),
  plum: c('plum', 'Plum', '梅子紫', '#8E6B9F', '#BEA2CE', '#6B4B7D', '#4E345F'),
  ivory: c('ivory', 'Warm Ivory', '暖象牙', '#FBF3E3', '#FFFFFF', '#E5D7C2', '#CAB9A1'),
  butter: c('butter', 'Lemon Butter', '柠檬奶油', '#F9E29D', '#FFF5CE', '#DFC477', '#BCA256'),
  rosewater: c('rosewater', 'Rosewater', '玫瑰水', '#F4B4C1', '#FFD9E2', '#D78C9E', '#B56B7F'),
  mint: c('mint', 'Mint', '薄荷绿', '#B5DCCB', '#E0F5EB', '#8BB9A6', '#6C9988'),
  teal: c('teal', 'Sea Teal', '海青', '#7FB7B0', '#B6DED9', '#5A938B', '#40726B'),
  indigo: c('indigo', 'Indigo', '靛蓝', '#7B85C8', '#B5BDEE', '#5A63A4', '#404883'),
};

export function getColor(colorId: string): ColorOption {
  return COLORS[colorId] ?? COLORS.pink;
}

type Pal = ColorOption;

/** A lighter companion palette for inner rings / alternate petals. */
function soft(p: Pal): Pal {
  return {
    ...p,
    main: p.light,
    light: shade(p.light, 34),
    dark: p.main,
    deep: p.dark,
  };
}

/* ------------------------------------------------------------------ */
/*  Reusable flower construction helpers                               */
/* ------------------------------------------------------------------ */

const CX = 18;

function rad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function ring(
  g: PixelGrid,
  cx: number,
  cy: number,
  count: number,
  dist: number,
  rx: number,
  ry: number,
  p: Pal,
  startDeg = -90,
  alt = false,
): void {
  for (let i = 0; i < count; i++) {
    const a = rad(startDeg + (360 / count) * i);
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist;
    paintPetal(g, x, y, rx, ry, startDeg + (360 / count) * i, alt && i % 2 === 1 ? soft(p) : p);
  }
}

function floret4(g: PixelGrid, x: number, y: number, r: number, p: Pal, centerColor?: string): void {
  for (let i = 0; i < 4; i++) {
    const a = rad(45 + i * 90);
    paintPetal(g, x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.95, r * 0.68, 45 + i * 90, p);
  }
  paintCircle(g, x, y, r * 0.42, centerColor ?? p.light);
  const dot = Math.round(r * 0.2);
  if (dot >= 1) {
    g.data[(Math.round(y) + dot) * g.w + Math.round(x)] = p.deep;
  }
}

function starFlower(g: PixelGrid, x: number, y: number, r: number, p: Pal, points = 5): void {
  for (let i = 0; i < points; i++) {
    const a = -90 + (360 / points) * i;
    paintPetal(g, x + Math.cos(rad(a)) * r * 0.55, y + Math.sin(rad(a)) * r * 0.55, r * 0.82, r * 0.48, a, i % 2 ? soft(p) : p);
  }
  paintCircle(g, x, y, r * 0.46, p.light);
  g.data[Math.round(y) * g.w + Math.round(x)] = p.deep;
}

function lobedLeaf(g: PixelGrid, cx: number, cy: number, angleDeg: number, p: Pal, s = 1): void {
  const a = rad(angleDeg);
  paintLeaf(g, cx, cy, 4.2 * s, 2.6 * s, angleDeg, p);
  for (const da of [-48, 48]) {
    const b = a + rad(da);
    paintLeaf(g, cx + Math.cos(b) * 2.6 * s, cy + Math.sin(b) * 2.6 * s, 3.0 * s, 1.9 * s, angleDeg + da, p);
  }
  // tip pixel
  const tx = Math.round(cx + Math.cos(a) * 4.6 * s);
  const ty = Math.round(cy + Math.sin(a) * 4.6 * s);
  if (tx >= 0 && ty >= 0 && tx < g.w && ty < g.h) g.data[ty * g.w + tx] = p.dark;
}

/* ------------------------------------------------------------------ */
/*  Species painters — every flower has its own silhouette             */
/* ------------------------------------------------------------------ */

function paintRose(g: PixelGrid, p: Pal): void {
  paintStem(g, 24);
  paintStemLeaves(g, [35, 41], 1);
  paintLeaf(g, 11.5, 24.5, 4.2, 1.8, 32, STEM);
  paintLeaf(g, 24.5, 24.5, 4.2, 1.8, 148, STEM);
  ring(g, CX, 15, 6, 8.4, 8.2, 6.4, p, -90, true);
  ring(g, CX, 15, 5, 5.2, 6.6, 5.2, p, -58);
  ring(g, CX, 15, 4, 2.5, 4.6, 3.8, soft(p), -30);
  paintCircle(g, CX, 15, 2.8, p.dark);
  paintCircle(g, CX, 15, 1.8, p.main);
  g.data[14 * g.w + 17] = p.light;
  g.data[16 * g.w + 19] = p.deep;
  g.data[14 * g.w + 20] = p.deep;
  g.data[17 * g.w + 17] = p.deep;
}

function paintPeony(g: PixelGrid, p: Pal): void {
  paintStem(g, 25);
  paintStemLeaves(g, [36, 42], 1);
  ring(g, CX, 15, 8, 8.2, 7.2, 6.0, p, -67.5, true);
  ring(g, CX, 15, 8, 5.2, 5.8, 4.8, p, -90);
  ring(g, CX, 15, 6, 2.9, 4.4, 3.6, soft(p), -60);
  ring(g, CX, 15, 4, 1.4, 3.0, 2.5, p, -30);
  paintCircle(g, CX, 15, 1.6, '#F6D77A');
  g.data[15 * g.w + CX] = p.deep;
  // ruffled edge sparkles
  for (const [x, y] of [[10, 9], [25, 8], [6, 16], [30, 17], [14, 23], [24, 23]]) g.data[y * g.w + x] = p.light;
}

function paintTulip(g: PixelGrid, p: Pal): void {
  paintStem(g, 28);
  paintLeaf(g, 10.5, 36, 11, 3.2, -76, STEM);
  paintLeaf(g, 25.5, 36, 11, 3.2, 256, STEM);
  paintLeaf(g, 14, 42, 8, 2.4, -70, STEM);
  paintPetal(g, 12.5, 17, 5.0, 10.0, -8, soft(p));
  paintPetal(g, 23.5, 17, 5.0, 10.0, 8, soft(p));
  paintPetal(g, 18, 16, 5.6, 11.0, 0, p);
  paintPetal(g, 18, 21, 4.0, 7.0, 0, soft(p));
  // pointed tips
  for (const [x, y] of [[13, 5], [18, 3], [23, 5]]) g.data[y * g.w + x] = p.light;
}

function paintHydrangea(g: PixelGrid, p: Pal): void {
  paintStem(g, 27);
  paintStemLeaves(g, [37, 42], 1.05);
  const florets: [number, number, number, boolean][] = [
    [18, 7, 3.5, false],
    [11, 10, 3.2, true],
    [25, 10, 3.2, true],
    [7, 16, 3.2, true],
    [15, 15, 3.7, false],
    [22, 15, 3.7, true],
    [29, 16, 3.2, false],
    [11, 21, 3.3, false],
    [25, 21, 3.3, true],
    [18, 23, 3.1, false],
  ];
  florets.forEach(([x, y, r, light]) => floret4(g, x, y, r, light ? soft(p) : p, p.light));
}

function paintDahlia(g: PixelGrid, p: Pal): void {
  paintStem(g, 27);
  paintStemLeaves(g, [36, 42], 0.95);
  ring(g, CX, 15, 12, 9.6, 6.4, 2.8, p, -90, true);
  ring(g, CX, 15, 10, 6.8, 5.2, 2.5, p, -72);
  ring(g, CX, 15, 8, 4.2, 3.9, 2.1, soft(p), -45);
  ring(g, CX, 15, 5, 1.7, 2.5, 1.8, p, -90);
  paintCircle(g, CX, 15, 1.8, p.deep);
  g.data[15 * g.w + CX] = p.light;
}

function paintSunflower(g: PixelGrid, p: Pal): void {
  paintStem(g, 28);
  paintStemLeaves(g, [35, 42], 1.15);
  ring(g, CX, 15.5, 14, 9.3, 5.8, 3.0, p, -90, true);
  ring(g, CX, 15.5, 12, 7.2, 4.8, 2.6, p, -75);
  paintCircle(g, CX, 15.5, 6.2, '#5A3D33');
  paintCircle(g, CX, 15.5, 5.0, p.center ?? '#8A5E3F');
  paintCircle(g, CX, 15.5, 3.3, '#6B4735');
  for (const [x, y] of [[17, 13], [20, 14], [16, 17], [20, 18], [18, 15], [22, 16], [15, 14]]) {
    g.data[y * g.w + x] = '#C99A63';
  }
}

function paintLily(g: PixelGrid, p: Pal): void {
  paintStem(g, 25);
  paintStemLeaves(g, [35, 41], 0.9);
  const angles = [-90, -30, 30, 90, 150, 210];
  // back petals
  [30, 150, 270].forEach((a) => {
    paintPetal(g, CX + Math.cos(rad(a)) * 5.0, 15 + Math.sin(rad(a)) * 5.0, 9.6, 4.3, a, soft(p));
  });
  // front petals
  [-90, -30, 90, 210].forEach((a) => {
    paintPetal(g, CX + Math.cos(rad(a)) * 5.2, 15 + Math.sin(rad(a)) * 5.2, 9.6, 4.3, a, p);
    paintLine(g, CX + Math.cos(rad(a)) * 3, 15 + Math.sin(rad(a)) * 3, CX + Math.cos(rad(a)) * 11, 15 + Math.sin(rad(a)) * 11, p.light, 1);
  });
  // throat + stamens
  paintCircle(g, CX, 15, 3.0, '#CBD99C');
  paintCircle(g, CX, 15, 1.7, p.deep);
  const tips: [number, number][] = [[18, 6], [12, 8], [24, 8], [15, 23], [21, 23]];
  tips.forEach(([x, y]) => {
    paintLine(g, CX, 15, x, y, '#D98B4A', 1);
    paintCircle(g, x, y, 1.2, '#B86A2E');
  });
  void angles;
}

function paintGerbera(g: PixelGrid, p: Pal): void {
  paintStem(g, 26);
  paintStemLeaves(g, [36, 42], 1);
  ring(g, CX, 15, 18, 9.4, 5.6, 1.9, p, -90, true);
  ring(g, CX, 15, 14, 7.0, 4.4, 1.8, p, -77);
  paintCircle(g, CX, 15, 5.2, p.center ?? '#6B4A3A');
  paintCircle(g, CX, 15, 3.6, p.deep);
  for (const [x, y] of [[17, 14], [19, 16], [20, 13], [16, 16], [18, 15]]) g.data[y * g.w + x] = p.light;
}

function paintLisianthus(g: PixelGrid, p: Pal): void {
  paintStem(g, 25, { bend: 1 });
  paintStemLeaves(g, [35, 41], 0.85);
  ring(g, CX, 15, 5, 6.6, 8.4, 6.0, p, -90, true);
  ring(g, CX, 15, 4, 3.0, 6.2, 4.8, p, -45);
  paintCircle(g, CX, 15, 3.0, p.dark);
  paintCircle(g, CX, 15, 2.1, p.main);
  for (const [x, y] of [[16, 14], [20, 16], [19, 13], [17, 17]]) g.data[y * g.w + x] = '#F3D27A';
  for (const [x, y] of [[9, 9], [26, 8], [7, 17], [29, 18]]) g.data[y * g.w + x] = p.light;
}

function paintRanunculus(g: PixelGrid, p: Pal): void {
  paintStem(g, 26);
  paintStemLeaves(g, [36, 42], 0.9);
  ring(g, CX, 15, 9, 9.0, 5.2, 3.5, p, -90, true);
  ring(g, CX, 15, 8, 6.0, 4.3, 3.1, p, -67);
  ring(g, CX, 15, 7, 3.5, 3.3, 2.5, soft(p), -50);
  ring(g, CX, 15, 5, 1.5, 2.3, 1.9, p, -90);
  paintCircle(g, CX, 15, 1.5, p.deep);
  g.data[14 * g.w + CX] = p.light;
}

function paintCalla(g: PixelGrid, p: Pal): void {
  paintStem(g, 27, { bend: 2 });
  paintLeaf(g, 10.5, 38, 11, 3.1, -74, STEM);
  paintLeaf(g, 25.5, 38, 10, 2.9, 254, STEM);
  paintEllipse(g, 18, 16, 9.0, 12.0, p.dark, 18);
  paintEllipse(g, 18, 16, 8.0, 11.0, p.main, 18);
  paintEllipse(g, 16.6, 15.6, 4.6, 9.2, p.light, 18);
  paintEllipse(g, 18.6, 14.4, 2.8, 7.0, p.deep, 18);
  paintEllipse(g, 18.6, 14.4, 2.0, 5.8, p.dark, 18);
  paintLine(g, 18, 15, 21.5, 6, '#E8C36A', 2);
  g.data[5 * g.w + 22] = '#C99A3E';
  g.data[4 * g.w + 22] = '#F2D27A';
  paintEllipse(g, 24.5, 4.5, 3.0, 2.0, p.light, 35);
}

function paintOrchid(g: PixelGrid, p: Pal): void {
  paintStem(g, 25, { bend: 2 });
  paintStemLeaves(g, [38, 43], 0.7);
  paintPetal(g, 11.2, 10.5, 6.6, 4.1, 205, p);
  paintPetal(g, 24.8, 10.5, 6.6, 4.1, -25, p);
  paintPetal(g, 9.6, 16, 6.0, 3.5, 180, soft(p));
  paintPetal(g, 26.4, 16, 6.0, 3.5, 0, soft(p));
  paintEllipse(g, CX, 21.5, 4.6, 6.0, p.light, 90);
  paintEllipse(g, CX, 23.6, 3.2, 4.0, p.deep, 90);
  paintEllipse(g, CX, 24.2, 1.8, 2.1, p.light);
  paintCircle(g, CX, 15.5, 3.0, '#F3D27A');
  paintCircle(g, CX, 15.5, 1.6, p.deep);
  g.data[14 * g.w + CX] = '#FFF3C4';
  g.data[19 * g.w + 16] = p.deep;
  g.data[20 * g.w + 20] = p.deep;
}

function paintDelphinium(g: PixelGrid, p: Pal): void {
  paintStem(g, 4, { thickness: 2 });
  paintStemLeaves(g, [37, 42], 0.85);
  for (let i = 0; i < 9; i++) {
    const y = 6 + i * 2.5;
    const side = i % 2 === 0 ? -1 : 1;
    const x = CX + side * 3.6;
    const r = i < 2 ? 2.0 : 2.9;
    // little spur
    paintLine(g, x + side * 2, y, x + side * 5, y - 1, p.deep, 1);
    floret4(g, x, y, r, i % 2 === 0 ? soft(p) : p, p.light);
  }
  paintCircle(g, CX, 3.6, 1.9, p.dark);
  paintCircle(g, CX, 3.6, 1.2, p.main);
}

function paintSnapdragon(g: PixelGrid, p: Pal): void {
  paintStem(g, 6, { thickness: 2 });
  paintStemLeaves(g, [36, 42], 0.8);
  for (let i = 0; i < 8; i++) {
    const y = 8 + i * 2.6;
    const side = i % 2 === 0 ? 1 : -1;
    const x = CX + side * 3.0;
    const ang = side * 18;
    paintEllipse(g, x, y, 4.4, 3.0, p.dark, ang);
    paintEllipse(g, x, y, 3.8, 2.5, p.main, ang);
    paintEllipse(g, x - 0.6, y - 0.6, 2.2, 1.4, p.light, ang);
    paintEllipse(g, x + side * 1.2, y + 1.2, 1.8, 1.0, p.deep, ang);
  }
  paintCircle(g, CX, 5, 2.2, p.dark);
  paintCircle(g, CX, 5, 1.6, p.main);
  g.data[4 * g.w + (CX - 1)] = p.light;
}

function paintIris(g: PixelGrid, p: Pal): void {
  paintStem(g, 26);
  paintLeaf(g, 12, 38, 12, 2.5, -82, STEM);
  paintLeaf(g, 24, 38, 12, 2.5, 262, STEM);
  // falls
  paintPetal(g, 11, 20, 7.0, 3.9, 145, soft(p));
  paintPetal(g, 25, 20, 7.0, 3.9, 35, soft(p));
  paintPetal(g, CX, 21.5, 4.2, 5.2, 90, p);
  // standards
  paintPetal(g, 12, 11, 3.9, 6.4, 245, p);
  paintPetal(g, 24, 11, 3.9, 6.4, 295, p);
  paintPetal(g, CX, 8.8, 4.8, 7.6, 90, p);
  // throat markings
  paintCircle(g, CX, 16, 2.6, '#F3D27A');
  g.data[16 * g.w + CX] = p.deep;
  paintLine(g, CX, 17, CX, 23, '#F3D27A', 1);
  g.data[13 * g.w + CX] = p.light;
}

function paintStock(g: PixelGrid, p: Pal): void {
  paintStem(g, 6, { thickness: 2 });
  paintStemLeaves(g, [38, 43], 0.8);
  for (let row = 0; row < 7; row++) {
    const y = 6.5 + row * 3.2;
    const offsets = row % 2 === 0 ? [-5, 0, 5] : [-2.6, 2.6];
    offsets.forEach((dx, j) => {
      floret4(g, CX + dx, y, 2.5, (row + j) % 2 === 0 ? p : soft(p), p.light);
    });
  }
  paintCircle(g, CX, 3.8, 1.8, p.dark);
  paintCircle(g, CX, 3.8, 1.2, p.main);
}

function paintFreesia(g: PixelGrid, p: Pal): void {
  paintStem(g, 5, { thickness: 1, bend: 3 });
  paintStemLeaves(g, [36, 41], 0.7);
  for (let i = 0; i < 7; i++) {
    const y = 7.5 + i * 2.8;
    const t = (y - 5) / 41;
    const curve = Math.sin(t * Math.PI) * 3;
    const x = CX + curve + 4.0;
    const pal = i % 2 === 0 ? p : soft(p);
    paintEllipse(g, x, y, 4.2, 3.0, pal.dark, 25);
    paintEllipse(g, x, y, 3.6, 2.4, pal.main, 25);
    paintEllipse(g, x - 0.7, y - 0.6, 2.0, 1.2, pal.light, 25);
    g.data[Math.round(y + 1) * g.w + Math.round(x + 1.4)] = p.deep;
  }
  paintCircle(g, CX + 0.5, 4.5, 2.0, p.dark);
  paintCircle(g, CX + 0.5, 4.5, 1.4, p.main);
  g.data[3 * g.w + CX] = p.light;
}

function paintGladiolus(g: PixelGrid, p: Pal): void {
  paintStem(g, 5, { thickness: 3 });
  paintLeaf(g, 11.5, 38, 12, 2.5, -80, STEM);
  paintLeaf(g, 24.5, 38, 12, 2.5, 260, STEM);
  for (let i = 0; i < 8; i++) {
    const y = 7 + i * 2.7;
    const side = i % 2 === 0 ? 1 : -1;
    const x = CX + side * 4.3;
    const pal = i % 2 === 0 ? p : soft(p);
    ring(g, x, y, 5, 1.8, 2.8, 1.9, pal, -90, true);
    paintCircle(g, x, y, 1.3, p.deep);
    g.data[Math.round(y) * g.w + Math.round(x) - 1] = p.light;
  }
  paintCircle(g, CX, 4.2, 2.3, p.dark);
  paintCircle(g, CX, 4.2, 1.7, p.main);
}

function paintSweetPea(g: PixelGrid, p: Pal): void {
  paintStem(g, 22, { bend: 1 });
  paintStemLeaves(g, [34, 40], 0.8);
  // curly tendril
  paintLine(g, 24, 22, 29, 16, STEM.dark, 1);
  paintLine(g, 29, 16, 32, 17, STEM.dark, 1);
  paintLine(g, 32, 17, 31, 20, STEM.dark, 1);
  paintLine(g, 31, 20, 29, 19, STEM.main, 1);
  const blossoms: [number, number, number][] = [
    [18, 7.5, 4.4],
    [11, 12.5, 4.8],
    [25, 12.5, 4.8],
    [13, 18.5, 4.5],
    [23, 18.5, 4.5],
    [18, 22, 3.8],
  ];
  blossoms.forEach(([x, y, r], i) => {
    const pal = i % 2 === 0 ? p : soft(p);
    paintEllipse(g, x, y, r + 0.8, r * 0.8 + 0.8, pal.dark);
    paintEllipse(g, x, y, r, r * 0.8, pal.main);
    paintEllipse(g, x - 0.8, y - 0.9, r * 0.62, r * 0.45, pal.light);
    paintEllipse(g, x + 0.5, y + r * 0.65, r * 0.62, r * 0.36, pal.dark, 0);
    paintEllipse(g, x + 0.5, y + r * 0.55, r * 0.5, r * 0.26, pal.light, 0);
    g.data[Math.round(y + 1) * g.w + Math.round(x)] = p.deep;
  });
}

function paintLiatris(g: PixelGrid, p: Pal): void {
  paintStem(g, 4, { thickness: 2 });
  paintLeaf(g, 12.5, 38, 11, 2.2, -80, STEM);
  paintLeaf(g, 23.5, 38, 11, 2.2, 260, STEM);
  for (let i = 0; i < 11; i++) {
    const y = 5.5 + i * 2.1;
    const spread = Math.sin(((i + 1) / 12) * Math.PI) * 4.4;
    for (const side of [-1, 1]) {
      const x = CX + side * spread;
      const r = 1.4 + Math.sin((i / 11) * Math.PI) * 1.1;
      paintCircle(g, x, y, r + 0.8, p.dark);
      paintCircle(g, x, y, r, p.main);
      g.data[Math.round(y - 0.5) * g.w + Math.round(x - 0.5)] = p.light;
      g.data[Math.round(y + 0.5) * g.w + Math.round(x + 0.5)] = p.deep;
    }
  }
  paintCircle(g, CX, 3.6, 1.9, p.dark);
  paintCircle(g, CX, 3.6, 1.3, p.light);
}

function tinyBlossom(g: PixelGrid, x: number, y: number, r: number, p: Pal): void {
  paintCircle(g, x, y, r + 0.8, p.dark);
  paintCircle(g, x, y, r, p.main);
  paintCircle(g, x - 0.5, y - 0.5, r * 0.5, p.light);
  g.data[Math.round(y + 0.4) * g.w + Math.round(x + 0.4)] = p.deep;
}

function paintBabysBreath(g: PixelGrid, p: Pal): void {
  paintStem(g, 28, { thickness: 1 });
  paintStemLeaves(g, [37, 42], 0.55);
  const ends: [number, number][] = [
    [6, 10], [10, 5], [18, 4], [25, 6], [30, 11], [8, 18], [13, 14], [23, 14], [28, 19], [15, 21], [22, 21],
  ];
  ends.forEach(([ex, ey], i) => {
    paintLine(g, CX, 28, ex, ey, STEM.dark, 1);
    tinyBlossom(g, ex, ey, i % 3 === 0 ? 2.2 : 1.8, i % 2 === 0 ? p : soft(p));
    const mx = Math.round((CX + ex) / 2) + (i % 2 === 0 ? 1 : -1);
    const my = Math.round((28 + ey) / 2);
    tinyBlossom(g, mx, my, 1.5, soft(p));
  });
  tinyBlossom(g, CX, 27, 1.6, p);
}

function paintStatice(g: PixelGrid, p: Pal): void {
  paintStem(g, 29, { thickness: 1 });
  paintStemLeaves(g, [39, 43], 0.7);
  const ends: [number, number][] = [[6, 10], [12, 5], [18, 4], [24, 5], [30, 10], [9, 19], [27, 19], [18, 12]];
  ends.forEach(([ex, ey], i) => {
    paintLine(g, CX, 29, ex, ey, STEM.main, 1);
    const pal = i % 2 === 0 ? p : soft(p);
    tinyBlossom(g, ex, ey, 2.1, pal);
    tinyBlossom(g, ex + (i % 2 === 0 ? -2.4 : 2.4), ey + 1.8, 1.8, i % 2 === 0 ? soft(p) : p);
    tinyBlossom(g, ex + (i % 2 === 0 ? 2.0 : -2.0), ey - 1.2, 1.6, p);
  });
}

function paintWaxflower(g: PixelGrid, p: Pal): void {
  paintStem(g, 30, { thickness: 1 });
  paintStemLeaves(g, [37, 42], 0.5);
  const ends: [number, number][] = [[7, 10], [15, 5], [22, 6], [29, 11], [11, 19], [25, 19]];
  ends.forEach(([ex, ey], i) => {
    paintLine(g, CX, 30, ex, ey, STEM.dark, 1);
    starFlower(g, ex, ey, i < 4 ? 3.4 : 3.0, i % 2 === 0 ? p : soft(p));
    // buds
    tinyBlossom(g, ex + (i % 2 === 0 ? 3.2 : -3.2), ey + 2.4, 1.2, soft(p));
    const mx = Math.round((CX + ex) / 2);
    const my = Math.round((30 + ey) / 2);
    tinyBlossom(g, mx + (i % 2 === 0 ? 2 : -2), my, 1.4, p);
  });
}

function paintAster(g: PixelGrid, p: Pal): void {
  paintStem(g, 25);
  paintStemLeaves(g, [36, 42], 0.85);
  ring(g, CX, 15, 20, 8.4, 4.8, 1.7, p, -90, true);
  ring(g, CX, 15, 16, 6.0, 3.8, 1.5, soft(p), -79);
  const center = p.center ?? '#F2C94C';
  paintCircle(g, CX, 15, 4.2, shade(center, -22));
  paintCircle(g, CX, 15, 3.4, center);
  paintCircle(g, CX, 15, 2.0, shade(center, 22));
  for (const [x, y] of [[17, 14], [19, 16], [20, 13], [16, 16]]) g.data[y * g.w + x] = p.deep;
}

function paintAlstroemeria(g: PixelGrid, p: Pal): void {
  paintStem(g, 25, { bend: 1 });
  paintStemLeaves(g, [35, 41], 0.8);
  const angles = [-90, -30, 30, 90, 150, 210];
  angles.forEach((a, i) => {
    paintPetal(g, CX + Math.cos(rad(a)) * 5.0, 15 + Math.sin(rad(a)) * 5.0, 8.2, 4.2, a, i % 2 === 0 ? soft(p) : p);
  });
  [-90, 30, 150].forEach((a) => {
    paintPetal(g, CX + Math.cos(rad(a)) * 2.6, 15 + Math.sin(rad(a)) * 2.6, 6.0, 3.2, a, p);
  });
  // characteristic streaks
  paintLine(g, CX, 14, CX, 8, p.deep, 1);
  paintLine(g, 15, 11, 12, 8, p.deep, 1);
  paintLine(g, 21, 11, 24, 8, p.deep, 1);
  paintCircle(g, CX, 15, 2.2, p.center ?? p.light);
  g.data[15 * g.w + CX] = p.deep;
}

function paintYarrow(g: PixelGrid, p: Pal): void {
  paintStem(g, 24, { thickness: 2 });
  paintStemLeaves(g, [36, 42], 0.95);
  const rows: [number, number[]][] = [
    [7.5, [11, 14, 17, 20, 23, 26]],
    [10.5, [8, 11, 14, 17, 20, 23, 26, 29]],
    [13.5, [6, 9, 12, 15, 18, 21, 24, 27, 30]],
    [16.5, [7, 10, 13, 16, 19, 22, 25, 28]],
    [19.5, [9, 12, 15, 18, 21, 24, 27]],
    [22.5, [12, 15, 18, 21, 24]],
  ];
  rows.forEach(([y, xs], ri) => {
    xs.forEach((x, xi) => {
      const pal = (ri + xi) % 2 === 0 ? p : soft(p);
      paintCircle(g, x, y, 2.7, pal.dark);
      paintCircle(g, x, y, 2.2, pal.main);
      paintCircle(g, x - 0.5, y - 0.5, 1.1, pal.light);
      g.data[Math.round(y + 0.8) * g.w + Math.round(x + 0.8)] = p.deep;
    });
  });
}

function paintAstrantia(g: PixelGrid, p: Pal): void {
  paintStem(g, 25);
  paintStemLeaves(g, [36, 41], 0.85);
  ring(g, CX, 15, 11, 8.8, 5.8, 2.2, p, -90, true);
  ring(g, CX, 15, 9, 6.0, 3.4, 1.7, soft(p), -70);
  paintCircle(g, CX, 15, 3.4, p.deep);
  paintCircle(g, CX, 15, 2.5, p.light);
  for (const [x, y] of [[17, 14], [19, 15], [18, 16], [20, 13], [16, 16], [18, 15]]) g.data[y * g.w + x] = p.deep;
}

function paintAnemone(g: PixelGrid, p: Pal): void {
  paintStem(g, 26);
  paintStemLeaves(g, [36, 42], 0.95);
  ring(g, CX, 15, 7, 6.0, 8.0, 5.8, p, -90, true);
  ring(g, CX, 15, 5, 3.1, 5.4, 4.2, soft(p), -54);
  paintCircle(g, CX, 15, 4.4, '#3E323D');
  paintCircle(g, CX, 15, 3.2, '#4E3D4B');
  for (let i = 0; i < 12; i++) {
    const a = rad(i * 30);
    g.data[Math.round(15 + Math.sin(a) * 5.2) * g.w + Math.round(CX + Math.cos(a) * 5.2)] = p.light;
  }
  g.data[14 * g.w + 17] = '#8E7688';
  g.data[16 * g.w + 19] = '#2C232D';
}

function paintEucalyptus(g: PixelGrid, p: Pal): void {
  paintStem(g, 5, { thickness: 1, bend: 1 });
  const pal: Pal = { ...p, deep: p.dark };
  for (let i = 0; i < 9; i++) {
    const y = 8 + i * 4.2;
    const side = i % 2 === 0 ? 1 : -1;
    const r = 3.6 - i * 0.1;
    const curve = Math.sin(((y - 5) / 41) * Math.PI) * 1;
    paintLeaf(g, CX + curve + side * (r * 0.72 + 0.9), y, r * 1.05, r * 0.95, side * 18, pal);
  }
  paintLeaf(g, CX, 5, 2.8, 3.1, 90, pal);
}

function paintRuscus(g: PixelGrid, p: Pal): void {
  paintStem(g, 4, { thickness: 2 });
  for (let i = 0; i < 9; i++) {
    const y = 8.5 + i * 4.2;
    const side = i % 2 === 0 ? 1 : -1;
    const rx = 5.4 - i * 0.14;
    const ry = 2.1 - i * 0.04;
    paintLeaf(g, CX + side * (rx * 0.82 + 0.9), y, rx, ry, side > 0 ? -32 : 212, p);
  }
  paintLeaf(g, CX, 5.5, 4.4, 1.8, -90, p);
}

function paintFern(g: PixelGrid, p: Pal): void {
  paintStem(g, 4, { thickness: 1, bend: 2 });
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const y = 7.5 + t * 37;
    const curve = Math.sin(((y - 4) / 43) * Math.PI) * 2;
    const len = 3.0 + 6.6 * Math.sin(Math.pow(t, 0.8) * Math.PI);
    for (const side of [-1, 1]) {
      paintLeaf(g, CX + curve + side * (len * 0.82 + 0.7), y, len, 1.6, side > 0 ? -12 : 192, p);
    }
  }
}

function paintDustyMiller(g: PixelGrid, p: Pal): void {
  paintStem(g, 6, { thickness: 2 });
  const ys = [8.5, 15.5, 22.5, 29.5, 36.5, 42.5];
  ys.forEach((y, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const s = 1.02 - i * 0.04;
    const cx = CX + side * (3.4 * s + 2.2);
    lobedLeaf(g, cx, y, side > 0 ? -28 : 208, p, s);
    // lacy texture pixels
    g.data[Math.round(y - 2) * g.w + Math.round(cx)] = p.light;
    g.data[Math.round(y + 2) * g.w + Math.round(cx + side)] = p.dark;
  });
  lobedLeaf(g, CX, 6, -90, p, 0.8);
}

function paintIvy(g: PixelGrid, p: Pal): void {
  paintStem(g, 6, { thickness: 2, bend: 5 });
  const ys = [40, 33, 26, 19, 13];
  ys.forEach((y, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const t = (y - 6) / 40;
    const curve = Math.sin(t * Math.PI) * 5;
    lobedLeaf(g, CX + curve + side * 4.2, y, side > 0 ? -35 : 215, p, 0.98 - i * 0.04);
  });
  paintLeaf(g, CX, 6, 3.8, 2.4, -90, p);
}

function paintOlive(g: PixelGrid, p: Pal): void {
  paintStem(g, 5, { thickness: 1, bend: 2 });
  for (let i = 0; i < 10; i++) {
    const y = 8.5 + i * 3.75;
    const side = i % 2 === 0 ? 1 : -1;
    const rx = 4.6 - i * 0.12;
    const curve = Math.sin(((y - 5) / 41) * Math.PI) * 2;
    paintLeaf(g, CX + curve + side * (rx * 0.82 + 0.9), y, rx, 1.5, side > 0 ? -38 : 218, p);
  }
  paintLeaf(g, CX, 5.2, 4.0, 1.4, -90, p);
  // olives
  for (const [x, y] of [[13, 24], [23, 30], [14, 35]]) {
    paintEllipse(g, x, y, 2.5, 2.1, '#6E6046');
    paintEllipse(g, x, y, 2.0, 1.7, '#8E7D58');
    g.data[Math.round(y - 0.6) * g.w + Math.round(x - 0.6)] = '#C2B185';
  }
}

function paintDecorativeGreenery(g: PixelGrid, p: Pal): void {
  paintStem(g, 5, { thickness: 2, bend: 2 });
  paintLine(g, 19, 28, 10, 17, STEM.dark, 1);
  paintLine(g, 19, 22, 27, 13, STEM.dark, 1);
  const round = (x: number, y: number, r: number, ang: number, pal: Pal) => paintLeaf(g, x, y, r, r * 0.9, ang, pal);
  round(19, 7, 3.4, 20, p);
  round(13, 14, 3.6, -35, soft(p));
  round(25, 15, 3.3, 35, p);
  round(9, 18, 3.4, -25, p);
  round(27, 22, 3.2, 25, soft(p));
  round(13, 25, 3.3, -30, p);
  // pointed sprigs
  paintLeaf(g, 15, 33, 4.8, 1.8, 212, p);
  paintLeaf(g, 23, 35, 4.8, 1.8, -32, soft(p));
  paintLeaf(g, 22, 42, 4.2, 1.6, -35, p);
  // berries
  for (const [x, y] of [[29, 10], [9, 12], [28, 28]]) {
    paintCircle(g, x, y, 1.8, p.deep);
    g.data[Math.round(y - 0.5) * g.w + Math.round(x - 0.5)] = p.light;
  }
}

/* ------------------------------------------------------------------ */
/*  The 35-variety library                                             */
/* ------------------------------------------------------------------ */

interface SpeciesSeed {
  id: string;
  en: string;
  zh: string;
  category: FlowerCategory;
  colors: string[];
  size: number;
  stemLength: number;
  defaultScale: number;
  descEn: string;
  descZh: string;
  paint: (g: PixelGrid, p: Pal) => void;
}

const SEEDS: SpeciesSeed[] = [
  {
    id: 'rose', en: 'Rose', zh: '玫瑰', category: 'focal', colors: ['red', 'pink', 'white', 'yellow', 'orange', 'lavender', 'peach'],
    size: 1.0, stemLength: 0.82, defaultScale: 1.16,
    descEn: 'The timeless romantic — layered spiral petals with a soft velvet glow.',
    descZh: '经典而浪漫的螺旋花瓣，带着柔和的天鹅绒光泽。',
    paint: paintRose,
  },
  {
    id: 'peony', en: 'Peony', zh: '牡丹', category: 'focal', colors: ['pink', 'blush', 'white', 'coral', 'magenta', 'lavender'],
    size: 1.12, stemLength: 0.8, defaultScale: 1.2,
    descEn: 'A lush, ruffled showstopper that anchors any bouquet with abundance.',
    descZh: '层层叠叠的蓬松花球，为花束带来丰盈的主角气场。',
    paint: paintPeony,
  },
  {
    id: 'tulip', en: 'Tulip', zh: '郁金香', category: 'focal', colors: ['red', 'yellow', 'pink', 'white', 'orange', 'lavender', 'peach'],
    size: 0.95, stemLength: 0.86, defaultScale: 1.12,
    descEn: 'A sculpted cup of petals with clean, graphic charm.',
    descZh: '杯状花瓣轮廓利落，自带简洁的图形美感。',
    paint: paintTulip,
  },
  {
    id: 'hydrangea', en: 'Hydrangea', zh: '绣球', category: 'focal', colors: ['sky', 'lavender', 'pink', 'white', 'blue', 'mint'],
    size: 1.15, stemLength: 0.78, defaultScale: 1.2,
    descEn: 'A cloud of tiny four-petal florets — dreamy, round and generous.',
    descZh: '由四瓣小花聚成的云朵花球，圆润梦幻又饱满。',
    paint: paintHydrangea,
  },
  {
    id: 'dahlia', en: 'Dahlia', zh: '大丽花', category: 'focal', colors: ['magenta', 'coral', 'yellow', 'white', 'burgundy', 'lavender', 'orange'],
    size: 1.1, stemLength: 0.8, defaultScale: 1.18,
    descEn: 'Geometric rings of pointed petals that feel almost kaleidoscopic.',
    descZh: '几何感十足的尖瓣层层排列，像一枚绽放的万花筒。',
    paint: paintDahlia,
  },
  {
    id: 'sunflower', en: 'Sunflower', zh: '向日葵', category: 'focal', colors: ['yellow', 'butter', 'orange', 'apricot'],
    size: 1.14, stemLength: 0.84, defaultScale: 1.2,
    descEn: 'Radiant petals around a warm seed-studded heart. Pure sunshine.',
    descZh: '明亮花瓣环绕温暖花心，像一束摘下来的阳光。',
    paint: paintSunflower,
  },
  {
    id: 'lily', en: 'Lily', zh: '百合', category: 'focal', colors: ['white', 'pink', 'peach', 'yellow', 'coral', 'lavender'],
    size: 1.08, stemLength: 0.82, defaultScale: 1.18,
    descEn: 'Six elegant star petals with a delicate cluster of golden stamens.',
    descZh: '六片优雅星形花瓣，金色花蕊轻轻点缀。',
    paint: paintLily,
  },
  {
    id: 'gerbera', en: 'Gerbera Daisy', zh: '非洲菊', category: 'focal', colors: ['coral', 'pink', 'yellow', 'orange', 'red', 'white', 'magenta'],
    size: 1.0, stemLength: 0.82, defaultScale: 1.14,
    descEn: 'Cheerful, graphic and bold — a ring of slender petals around a dark eye.',
    descZh: '细长花瓣围成明快的圆盘，热情又上镜。',
    paint: paintGerbera,
  },
  {
    id: 'lisianthus', en: 'Lisianthus', zh: '洋桔梗', category: 'focal', colors: ['white', 'lavender', 'pink', 'blush', 'peach', 'purple'],
    size: 0.95, stemLength: 0.84, defaultScale: 1.12,
    descEn: 'Soft ruffled cups that look like a rose with a gentler, airier soul.',
    descZh: '柔和的褶皱花杯，像玫瑰般优雅，却更轻盈。',
    paint: paintLisianthus,
  },
  {
    id: 'ranunculus', en: 'Ranunculus', zh: '洋牡丹', category: 'focal', colors: ['peach', 'pink', 'white', 'yellow', 'orange', 'red', 'blush'],
    size: 0.95, stemLength: 0.82, defaultScale: 1.12,
    descEn: 'Tightly whorled petals like tissue paper folded into a jewel.',
    descZh: '细密卷叠的花瓣，像被折成宝石的薄纸。',
    paint: paintRanunculus,
  },
  {
    id: 'calla', en: 'Calla Lily', zh: '马蹄莲', category: 'focal', colors: ['white', 'cream', 'yellow', 'peach', 'lavender', 'coral'],
    size: 0.96, stemLength: 0.86, defaultScale: 1.16,
    descEn: 'A sleek sculptural trumpet curled around a golden spadix.',
    descZh: '线条流畅的喇叭形佛焰苞，卷拥着金色花穗。',
    paint: paintCalla,
  },
  {
    id: 'orchid', en: 'Orchid', zh: '兰花', category: 'focal', colors: ['lavender', 'white', 'pink', 'magenta', 'yellow', 'purple'],
    size: 0.98, stemLength: 0.8, defaultScale: 1.14,
    descEn: 'Exotic winged petals with a jewelled lip — quietly dramatic.',
    descZh: '舒展如蝶翼的花瓣与精致唇瓣，安静却夺目。',
    paint: paintOrchid,
  },
  {
    id: 'delphinium', en: 'Delphinium', zh: '飞燕草', category: 'line', colors: ['blue', 'lavender', 'sky', 'white', 'pink', 'indigo'],
    size: 0.78, stemLength: 0.95, defaultScale: 1.22,
    descEn: 'Tall spires of little winged blossoms that add airy height.',
    descZh: '高挑花穗上缀满小飞燕般的花朵，为花束增加轻盈高度。',
    paint: paintDelphinium,
  },
  {
    id: 'snapdragon', en: 'Snapdragon', zh: '金鱼草', category: 'line', colors: ['coral', 'yellow', 'pink', 'white', 'orange', 'magenta', 'peach'],
    size: 0.8, stemLength: 0.9, defaultScale: 1.2,
    descEn: 'Playful stacked blossoms that look like tiny singing lips.',
    descZh: '一串串叠起的小花，像正在张嘴歌唱的金鱼。',
    paint: paintSnapdragon,
  },
  {
    id: 'iris', en: 'Iris', zh: '鸢尾', category: 'line', colors: ['purple', 'lavender', 'blue', 'indigo', 'yellow', 'white'],
    size: 0.95, stemLength: 0.84, defaultScale: 1.16,
    descEn: 'Three upright standards and three cascading falls — a fleur-de-lis in bloom.',
    descZh: '三片直立旗瓣与三片下垂垂瓣，宛如盛开的鸢尾徽记。',
    paint: paintIris,
  },
  {
    id: 'stock', en: 'Stock', zh: '紫罗兰', category: 'line', colors: ['lavender', 'white', 'pink', 'purple', 'blush', 'cream'],
    size: 0.78, stemLength: 0.92, defaultScale: 1.2,
    descEn: 'A dense column of clove-scented ruffles in soft vintage shades.',
    descZh: '密密匝匝的褶皱花柱，带着复古柔和的色彩。',
    paint: paintStock,
  },
  {
    id: 'freesia', en: 'Freesia', zh: '小苍兰', category: 'line', colors: ['yellow', 'white', 'pink', 'lavender', 'coral', 'peach'],
    size: 0.74, stemLength: 0.9, defaultScale: 1.2,
    descEn: 'An arched row of fragrant bells that dances to one side.',
    descZh: '沿弧线排开的铃铛小花，带着清甜香气轻轻摇曳。',
    paint: paintFreesia,
  },
  {
    id: 'gladiolus', en: 'Gladiolus', zh: '唐菖蒲', category: 'line', colors: ['coral', 'pink', 'red', 'white', 'lavender', 'peach', 'burgundy'],
    size: 0.86, stemLength: 0.96, defaultScale: 1.24,
    descEn: 'A dramatic sword-spike studded with ruffled summer blooms.',
    descZh: '剑形花穗上盛开着大朵褶皱花，气势十足。',
    paint: paintGladiolus,
  },
  {
    id: 'sweetpea', en: 'Sweet Pea', zh: '香豌豆', category: 'line', colors: ['pink', 'lavender', 'white', 'blush', 'coral', 'peach'],
    size: 0.82, stemLength: 0.84, defaultScale: 1.16,
    descEn: 'Clusters of dainty butterfly blossoms with a curly tendril.',
    descZh: '簇拥的蝶形小花，还带着一根卷卷的须蔓。',
    paint: paintSweetPea,
  },
  {
    id: 'liatris', en: 'Liatris', zh: '蛇鞭菊', category: 'line', colors: ['purple', 'lavender', 'magenta', 'white', 'pink'],
    size: 0.72, stemLength: 0.95, defaultScale: 1.22,
    descEn: 'A fuzzy torch of tiny buttons that brings soft vertical rhythm.',
    descZh: '毛茸茸的火把状花穗，为花束带来柔和的纵向节奏。',
    paint: paintLiatris,
  },
  {
    id: 'babysbreath', en: "Baby's Breath", zh: '满天星', category: 'filler', colors: ['white', 'pink', 'blush', 'cream', 'lavender'],
    size: 0.5, stemLength: 0.86, defaultScale: 0.95,
    descEn: 'A mist of tiny blossoms that makes every bouquet feel lighter.',
    descZh: '云雾般的细碎小花，让整束花都轻盈起来。',
    paint: paintBabysBreath,
  },
  {
    id: 'statice', en: 'Statice', zh: '补血草', category: 'filler', colors: ['lavender', 'purple', 'pink', 'yellow', 'white', 'blue'],
    size: 0.56, stemLength: 0.86, defaultScale: 1.0,
    descEn: 'Papery clusters that hold their colour long after the party.',
    descZh: '纸质感的小花簇，颜色持久，像被时光珍藏。',
    paint: paintStatice,
  },
  {
    id: 'waxflower', en: 'Waxflower', zh: '蜡花', category: 'filler', colors: ['pink', 'white', 'blush', 'magenta', 'purple'],
    size: 0.52, stemLength: 0.84, defaultScale: 0.98,
    descEn: 'Waxy little star blossoms with a subtle, sweet fragrance.',
    descZh: '蜡质感的星形小花，带着若有似无的甜香。',
    paint: paintWaxflower,
  },
  {
    id: 'aster', en: 'Aster', zh: '紫菀', category: 'filler', colors: ['lavender', 'purple', 'pink', 'blue', 'white', 'magenta'],
    size: 0.7, stemLength: 0.82, defaultScale: 1.04,
    descEn: 'Dense, narrow petals around a golden center — a little burst of joy.',
    descZh: '细密花瓣围着金色花心，是一小簇雀跃的快乐。',
    paint: paintAster,
  },
  {
    id: 'alstroemeria', en: 'Alstroemeria', zh: '六出花', category: 'filler', colors: ['pink', 'peach', 'white', 'lavender', 'coral', 'red', 'yellow'],
    size: 0.72, stemLength: 0.84, defaultScale: 1.04,
    descEn: 'Six-petal stars painted with delicate inner streaks.',
    descZh: '六片星形花瓣上绘着细腻的纹理，像小小的调色盘。',
    paint: paintAlstroemeria,
  },
  {
    id: 'yarrow', en: 'Yarrow', zh: '蓍草', category: 'filler', colors: ['yellow', 'pink', 'white', 'coral', 'peach', 'red'],
    size: 0.62, stemLength: 0.82, defaultScale: 1.0,
    descEn: 'Flat golden umbels that gather light like tiny landing pads.',
    descZh: '平顶伞状的小花簇，像为光线准备的迷你停机坪。',
    paint: paintYarrow,
  },
  {
    id: 'astrantia', en: 'Astrantia', zh: '星芹', category: 'filler', colors: ['pink', 'white', 'blush', 'burgundy', 'lavender', 'green'],
    size: 0.66, stemLength: 0.82, defaultScale: 1.0,
    descEn: 'A star-shaped pincushion with papery bracts and a dotted heart.',
    descZh: '星形纸质感苞片围成针垫，花心像缀满小珍珠。',
    paint: paintAstrantia,
  },
  {
    id: 'anemone', en: 'Anemone', zh: '银莲花', category: 'filler', colors: ['white', 'pink', 'red', 'purple', 'blue', 'magenta', 'blush'],
    size: 0.78, stemLength: 0.82, defaultScale: 1.06,
    descEn: 'Broad silky petals around a striking dark button center.',
    descZh: '宽大丝滑的花瓣，衬托一枚醒目的深色花心。',
    paint: paintAnemone,
  },
  {
    id: 'eucalyptus', en: 'Eucalyptus', zh: '尤加利叶', category: 'greenery', colors: ['silver', 'sage', 'green', 'mint', 'olive'],
    size: 0.7, stemLength: 0.92, defaultScale: 1.1,
    descEn: 'Round silvery leaves that soften every edge with calm texture.',
    descZh: '圆润的银绿色叶片，为花束边缘添上温柔质感。',
    paint: paintEucalyptus,
  },
  {
    id: 'ruscus', en: 'Italian Ruscus', zh: '意大利鲁斯库斯', category: 'greenery', colors: ['green', 'olive', 'sage', 'mint'],
    size: 0.72, stemLength: 0.94, defaultScale: 1.12,
    descEn: 'Glossy pointed leaves that fan out with elegant architecture.',
    descZh: '光泽感尖叶沿茎舒展，勾勒出优雅的结构线条。',
    paint: paintRuscus,
  },
  {
    id: 'fern', en: 'Fern', zh: '蕨叶', category: 'greenery', colors: ['green', 'sage', 'olive', 'mint', 'lime'],
    size: 0.74, stemLength: 0.95, defaultScale: 1.1,
    descEn: 'Feathery fronds that add movement and woodland softness.',
    descZh: '羽毛般的蕨叶，为花束带来灵动与林间的柔软。',
    paint: paintFern,
  },
  {
    id: 'dustymiller', en: 'Dusty Miller', zh: '银叶菊', category: 'greenery', colors: ['silver', 'mint', 'sage'],
    size: 0.7, stemLength: 0.9, defaultScale: 1.06,
    descEn: 'Lacy felted silver leaves — a frosted accent with vintage charm.',
    descZh: '蕾丝般的银白绒叶，像撒了一层薄霜，复古又别致。',
    paint: paintDustyMiller,
  },
  {
    id: 'ivy', en: 'Ivy', zh: '常春藤', category: 'greenery', colors: ['green', 'olive', 'sage', 'mint'],
    size: 0.7, stemLength: 0.92, defaultScale: 1.06,
    descEn: 'Trailing three-lobed leaves that make arrangements feel wilder.',
    descZh: '垂曳的三裂叶片，让花束多一点自在的野趣。',
    paint: paintIvy,
  },
  {
    id: 'olive', en: 'Olive Branch', zh: '橄榄枝', category: 'greenery', colors: ['olive', 'sage', 'silver', 'green'],
    size: 0.7, stemLength: 0.94, defaultScale: 1.12,
    descEn: 'Slender leaves and little olives — a symbol of peace and constancy.',
    descZh: '修长叶片间藏着几颗小橄榄，象征平和与长久。',
    paint: paintOlive,
  },
  {
    id: 'decorative', en: 'Decorative Greenery', zh: '装饰性绿叶', category: 'greenery', colors: ['green', 'sage', 'olive', 'silver', 'mint'],
    size: 0.72, stemLength: 0.92, defaultScale: 1.08,
    descEn: 'A playful mix of round leaves, sprigs and berries for a natural finish.',
    descZh: '圆叶、尖叶与小浆果的俏皮混搭，收束出自然感。',
    paint: paintDecorativeGreenery,
  },
];

export const FLOWERS: FlowerSpecies[] = SEEDS.map((s) => ({
  id: s.id,
  name: { en: s.en, zh: s.zh },
  category: s.category,
  colors: s.colors,
  size: s.size,
  stemLength: s.stemLength,
  defaultScale: s.defaultScale,
  desc: { en: s.descEn, zh: s.descZh },
}));

const PAINTERS: Record<string, (g: PixelGrid, p: Pal) => void> = Object.fromEntries(
  SEEDS.map((s) => [s.id, s.paint]),
);

export const FLOWER_MAP: Record<string, FlowerSpecies> = Object.fromEntries(FLOWERS.map((f) => [f.id, f]));

export const CATEGORIES: FlowerCategory[] = ['focal', 'line', 'filler', 'greenery'];

export function paintFlower(g: PixelGrid, speciesId: string, colorId: string): void {
  const painter = PAINTERS[speciesId];
  const pal = getColor(colorId);
  if (painter) painter(g, pal);
}

export function isKnownColor(speciesId: string, colorId: string): boolean {
  return FLOWER_MAP[speciesId]?.colors.includes(colorId) ?? false;
}

/** Default colour for a species (first in its palette list). */
export function defaultColorId(speciesId: string): string {
  return FLOWER_MAP[speciesId]?.colors[0] ?? 'pink';
}
