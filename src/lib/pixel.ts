/**
 * Tiny procedural pixel-art toolkit.
 * Everything is painted cell-by-cell on a low-resolution grid (36 × 48) and
 * upscaled with nearest-neighbour rendering, so every flower stays crisp.
 */

export const SPRITE_W = 36;
export const SPRITE_H = 48;
/** Logical display size of one sprite at scale 1 in the 900 × 900 bouquet stage. */
export const SPRITE_DISPLAY_SCALE = 6.2;

export interface PixelGrid {
  w: number;
  h: number;
  data: (string | null)[];
}

export interface StemPalette {
  main: string;
  light: string;
  dark: string;
}

export const STEM: StemPalette = {
  main: '#7BA888',
  light: '#A9D0AE',
  dark: '#4E765F',
};

export function createGrid(w = SPRITE_W, h = SPRITE_H): PixelGrid {
  return { w, h, data: new Array(w * h).fill(null) };
}

export function setPx(g: PixelGrid, x: number, y: number, color: string): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= g.w || iy >= g.h) return;
  g.data[iy * g.w + ix] = color;
}

export function getPx(g: PixelGrid, x: number, y: number): string | null {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return null;
  return g.data[y * g.w + x];
}

export function paintRect(
  g: PixelGrid,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  for (let iy = y; iy < y + h; iy++) {
    for (let ix = x; ix < x + w; ix++) setPx(g, ix, iy, color);
  }
}

export function paintEllipse(
  g: PixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  angleDeg = 0,
): void {
  if (rx <= 0 || ry <= 0) return;
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const bound = Math.ceil(Math.max(rx, ry)) + 1;
  for (let y = Math.floor(cy - bound); y <= Math.ceil(cy + bound); y++) {
    for (let x = Math.floor(cx - bound); x <= Math.ceil(cx + bound); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1) setPx(g, x, y, color);
    }
  }
}

export function paintCircle(g: PixelGrid, cx: number, cy: number, r: number, color: string): void {
  paintEllipse(g, cx, cy, r, r, color);
}

export function paintLine(
  g: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  thickness = 1,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const t = Math.max(1, Math.round(thickness));
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    if (t <= 1) setPx(g, x, y, color);
    else {
      const off = Math.floor((t - 1) / 2);
      paintRect(g, x - off, y - off, t, t, color);
    }
  }
}

/** A shaded pixel leaf with a soft highlight and midrib. */
export function paintLeaf(
  g: PixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angleDeg: number,
  pal: { main: string; light: string; dark: string },
): void {
  paintEllipse(g, cx, cy, rx + 1, ry + 1, pal.dark, angleDeg);
  paintEllipse(g, cx, cy, rx, ry, pal.main, angleDeg);
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  // highlight toward the light (top-left)
  paintEllipse(g, cx - cos * rx * 0.18 - sin * ry * 0.25, cy - sin * rx * 0.18 + cos * ry * 0.25, rx * 0.55, ry * 0.4, pal.light, angleDeg);
  // midrib
  paintLine(
    g,
    cx - cos * rx * 0.75,
    cy - sin * rx * 0.75,
    cx + cos * rx * 0.75,
    cy + sin * rx * 0.75,
    pal.light,
    1,
  );
}

/** A shaded petal drawn as a rotated ellipse, used by most flower heads. */
export function paintPetal(
  g: PixelGrid,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angleDeg: number,
  p: { main: string; light: string; dark: string },
): void {
  paintEllipse(g, cx, cy, rx + 0.9, ry + 0.9, p.dark, angleDeg);
  paintEllipse(g, cx, cy, rx, ry, p.main, angleDeg);
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  // highlight closer to the petal tip, nudged to the light side
  const hx = cx + cos * rx * 0.12 - sin * ry * 0.18;
  const hy = cy + sin * rx * 0.12 + cos * ry * 0.18;
  paintEllipse(g, hx, hy, Math.max(0.8, rx * 0.52), Math.max(0.8, ry * 0.46), p.light, angleDeg);
}

/** Draw the standard curved stem from a flower head down to the sprite base. */
export function paintStem(
  g: PixelGrid,
  topY: number,
  opts: { bottomY?: number; thickness?: number; bend?: number; pal?: StemPalette } = {},
): void {
  const { bottomY = SPRITE_H - 1, thickness = 2, bend = 0, pal = STEM } = opts;
  const cx = SPRITE_W / 2;
  for (let y = Math.round(topY); y <= bottomY; y++) {
    const t = (y - topY) / Math.max(1, bottomY - topY);
    const curve = Math.sin(t * Math.PI) * bend;
    const x = Math.round(cx + curve - (thickness - 1) / 2);
    for (let i = 0; i < thickness; i++) {
      setPx(g, x + i, y, i === 0 && thickness > 1 ? pal.dark : i === thickness - 1 && thickness > 1 ? pal.light : pal.main);
    }
  }
  // little calyx where the stem meets the bloom
  if (thickness >= 2) {
    paintRect(g, cx - 2, Math.round(topY), 4, 2, pal.dark);
    setPx(g, cx - 1, Math.round(topY), pal.main);
  }
}

/** Pairs of leaves growing low on the stem so bouquet wrapping can hide them. */
export function paintStemLeaves(
  g: PixelGrid,
  ys: number[],
  size = 1,
  pal: StemPalette = STEM,
  bend = 0,
): void {
  ys.forEach((y, i) => {
    const ly = ys.length === 2 ? 40 + i * 4 : Math.min(44, y + 5);
    const t = (ly - 24) / 23;
    const cx = SPRITE_W / 2 + Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * bend;
    const dir = i % 2 === 0 ? 1 : -1;
    const rx = 4.2 * size;
    const ry = 1.8 * size;
    const angle = dir === 1 ? -28 : 208;
    paintLeaf(g, cx + dir * (rx * 0.85 + 0.6), ly, rx, ry, angle, pal);
  });
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Lighten (positive) or darken (negative) a hex colour by percent. */
export function shade(hex: string, percent: number): string {
  const [r, g, b] = hexToRgb(hex);
  if (percent >= 0) {
    return rgbToHex(r + (255 - r) * (percent / 100), g + (255 - g) * (percent / 100), b + (255 - b) * (percent / 100));
  }
  const k = 1 + percent / 100;
  return rgbToHex(r * k, g * k, b * k);
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Convert a pixel grid to a crisp data URL (1 canvas pixel = 1 art pixel). */
export function gridToDataUrl(g: PixelGrid): string {
  const canvas = document.createElement('canvas');
  canvas.width = g.w;
  canvas.height = g.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const c = g.data[y * g.w + x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas.toDataURL('image/png');
}
