import { generateQrMatrix } from '../src/lib/qr.ts';
import { buildQrVoxelScene, QR_BASE_COLOR, QR_CENTER_COLOR } from '../src/lib/voxel.ts';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import fs from 'node:fs';

const text = process.argv[2] || 'http://127.0.0.1:8787/gift/jYwuqpBZ';
const W = Number(process.argv[3] || 896);
const H = Number(process.argv[4] || 850);
const matrix = generateQrMatrix(text, 'M');
const scene = buildQrVoxelScene(matrix);
const { board } = scene;
const zoom = Math.min(W, H) / board.extent;
const pxPerUnit = zoom;

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function render(voxels, { background = [255, 249, 241], scale = 1 } = {}) {
  const png = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      png.data[i] = background[0]; png.data[i + 1] = background[1]; png.data[i + 2] = background[2]; png.data[i + 3] = 255;
    }
  }
  // painter's algorithm sorted by top height (y + h/2), low first
  const sorted = [...voxels].sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
  for (const v of sorted) {
    const [r, g, b] = hexToRgb(v.color);
    const x0 = Math.round(W / 2 + (v.x - v.w / 2) * pxPerUnit);
    const x1 = Math.round(W / 2 + (v.x + v.w / 2) * pxPerUnit);
    const y0 = Math.round(H / 2 + (v.z - v.d / 2) * pxPerUnit);
    const y1 = Math.round(H / 2 + (v.z + v.d / 2) * pxPerUnit);
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
        const i = (y * W + x) * 4;
        png.data[i] = r; png.data[i + 1] = g; png.data[i + 2] = b; png.data[i + 3] = 255;
      }
    }
  }
  return png;
}

function decode(png) {
  const r = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length), png.width, png.height, { inversionAttempts: 'attemptBoth' });
  return r && r.data;
}

function test(label, voxels, opts) {
  const png = render(voxels, opts);
  const decoded = decode(png);
  console.log(label.padEnd(28), 'voxels', String(voxels.length).padStart(5), 'decoded:', decoded === text ? 'OK' : String(decoded));
  return png;
}

console.log('size', matrix.size, 'version', matrix.version, 'board', board.width.toFixed(2), 'zoom', zoom.toFixed(2), 'px/module', (pxPerUnit * board.module).toFixed(2), 'dark', scene.counts.darkModules);
fs.mkdirSync('tests/screenshots', { recursive: true });
const pngAll = test('full voxel scene (flat)', scene.voxels);
fs.writeFileSync('tests/screenshots/qr-projection-full.png', PNG.sync.write(pngAll));
const bases = scene.voxels.filter(v => v.color === QR_BASE_COLOR);
test('bases only', bases);
const basesHearts = scene.voxels.filter(v => v.color === QR_BASE_COLOR || v.color === QR_CENTER_COLOR);
test('bases + hearts', basesHearts);
const basePlusTall = scene.voxels.filter(v => v.color === QR_BASE_COLOR || (v.y + v.h / 2) > 0.1);
test('bases + top layer', basePlusTall);
