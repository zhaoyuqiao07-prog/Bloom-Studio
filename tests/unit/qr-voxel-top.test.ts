import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { generateQrMatrix, type QrMatrix } from '../../src/lib/qr';
import { buildQrVoxelScene, verifyQrTopView, verifyQrVoxelCoverage, type QrVoxelScene } from '../../src/lib/voxel';
import { getColor } from '../../src/data/flowers';

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Orthographic top-down rasterisation of the voxel sculpture (no lighting). */
function renderTopView(scene: QrVoxelScene, width: number, height: number): Uint8ClampedArray {
  const pxPerUnit = Math.min(width, height) / scene.board.extent;
  const data = new Uint8ClampedArray(width * height * 4);
  const bg = [255, 249, 241];
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = bg[0];
    data[i * 4 + 1] = bg[1];
    data[i * 4 + 2] = bg[2];
    data[i * 4 + 3] = 255;
  }
  const sorted = [...scene.voxels].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  for (const v of sorted) {
    const [r, g, b] = hexToRgb(v.color);
    const x0 = Math.round(width / 2 + (v.x - v.w / 2) * pxPerUnit);
    const x1 = Math.round(width / 2 + (v.x + v.w / 2) * pxPerUnit);
    const y0 = Math.round(height / 2 + (v.z - v.d / 2) * pxPerUnit);
    const y1 = Math.round(height / 2 + (v.z + v.d / 2) * pxPerUnit);
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
        const idx = (y * width + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
      }
    }
  }
  return data;
}

describe('3D voxel QR Top View scannability', () => {
  const cases: [string, number, number][] = [
    ['http://localhost:8787/gift/AbCdEf12', 896, 850],
    ['https://bloom.example.com/gift/7kQm2XpA?src=qr', 1200, 900],
    ['https://studio.example.org/gift/9zYxWvUt', 640, 640],
  ];

  it.each(cases)('decodes the full 3D voxel sculpture from above for %s', (url, w, h) => {
    const matrix: QrMatrix = generateQrMatrix(url, 'M');
    const scene = buildQrVoxelScene(matrix);
    expect(verifyQrVoxelCoverage(matrix, scene)).toBe(true);
    expect(verifyQrTopView(matrix, scene)).toBe(true);

    const data = renderTopView(scene, w, h);
    const decoded = jsQR(data, w, h, { inversionAttempts: 'attemptBoth' });
    expect(decoded?.data).toBe(url);
  });

  it('builds a genuinely tall 3D bouquet dome with stems and creator colours', () => {
    const matrix = generateQrMatrix('https://bloom.example.com/gift/bouquetDome', 'M');
    const design = {
      size: 'classic' as const,
      flowers: [
        { id: 'a', speciesId: 'rose', colorId: 'red', x: 450, y: 710, scale: 1, rotation: 0, z: 0 },
        { id: 'b', speciesId: 'tulip', colorId: 'yellow', x: 460, y: 710, scale: 1, rotation: 0, z: 1 },
      ],
      paper: { type: 'blush' as const, color: '#EAC8D5' },
      ribbon: { type: 'silk' as const, color: '#D9B5E2' },
      bloomsOverPaper: true,
    };
    const scene = buildQrVoxelScene(matrix, { scanCaps: false, design });
    const tallest = Math.max(...scene.voxels.map((v) => v.y + v.h / 2));
    // Stems make the sculpture a real 3D volume, not a flat decorated tile.
    expect(tallest).toBeGreaterThan(1.0);
    const stems = scene.voxels.filter((v) => v.h > 0.4 && v.w < scene.board.module * 0.2);
    expect(stems.length).toBeGreaterThan(100);
    // Creator's flower colours and wrapping feed the sculpture.
    expect(scene.voxels.some((v) => v.color === getColor('red').main || v.color === getColor('yellow').main)).toBe(true);
    expect(scene.board.paperColor).toBe('#EAC8D5');
    expect(scene.board.ribbonColor).toBe('#D9B5E2');
    // All voxels stay inside their own dark module footprint.
    const m = scene.board.module;
    const size = matrix.size;
    for (const v of scene.voxels) {
      const col = Math.round(v.x / m + (size - 1) / 2);
      const row = Math.round(v.z / m + (size - 1) / 2);
      expect(matrix.modules[row][col]).toBe(true);
      expect(Math.abs(v.x - (col - (size - 1) / 2) * m) + v.w / 2).toBeLessThanOrEqual(m / 2 + 1e-6);
    }
    // With scan caps on, the top projection still decodes to the exact URL.
    const scanScene = buildQrVoxelScene(matrix, { scanCaps: true, design });
    expect(verifyQrTopView(matrix, scanScene)).toBe(true);
    const data = renderTopView(scanScene, 896, 850);
    expect(jsQR(data, 896, 850, { inversionAttempts: 'attemptBoth' })?.data).toBe('https://bloom.example.com/gift/bouquetDome');
  });

  it('keeps coloured petals for the 3D view and hides nothing from light modules', () => {
    const matrix = generateQrMatrix('https://bloom.example.com/gift/colorful', 'M');
    const colorScene = buildQrVoxelScene(matrix, { scanCaps: false });
    const scanScene = buildQrVoxelScene(matrix, { scanCaps: true });
    // 3D view has rich coloured petals and no full-footprint dark caps.
    expect(colorScene.voxels.length).toBeLessThan(scanScene.voxels.length);
    expect(colorScene.voxels.some((v) => v.color === '#D96486' || v.color === '#A88BE0' || v.color === '#6E9CE8')).toBe(true);
    // Every coloured voxel stays inside its own dark module cell.
    const m = colorScene.board.module;
    const size = matrix.size;
    for (const v of colorScene.voxels) {
      const col = Math.round(v.x / m + (size - 1) / 2);
      const row = Math.round(v.z / m + (size - 1) / 2);
      expect(matrix.modules[row][col]).toBe(true);
      expect(Math.abs(v.x - (col - (size - 1) / 2) * m) + v.w / 2).toBeLessThanOrEqual(m / 2 + 1e-6);
    }
  });
});
