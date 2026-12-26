import { describe, expect, it } from 'vitest';
import { buildQrTilePlan, generateQrMatrix, isFinderCell, validateQrMatrix } from '../../src/lib/qr';
import { QR_BASE_COLOR, buildQrVoxelScene, verifyQrVoxelCoverage } from '../../src/lib/voxel';

const URLS = [
  'http://localhost:8787/gift/AbCdEf12',
  'https://bloom.example.com/gift/7kQm2XpA',
  'https://studio.example.org/gift/9zYxWvUt?ref=qr',
];

describe('real QR generation and decoding', () => {
  it.each(URLS)('round-trips %s through jsQR', (url) => {
    const matrix = generateQrMatrix(url, 'M');
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect(matrix.modules).toHaveLength(matrix.size);
    expect(matrix.modules.every((row) => row.length === matrix.size)).toBe(true);
    const result = validateQrMatrix(matrix);
    expect(result.valid).toBe(true);
    expect(result.decoded).toBe(url);
  });

  it('supports every error-correction level', () => {
    for (const ecc of ['L', 'M', 'Q', 'H'] as const) {
      const matrix = generateQrMatrix(`https://bloom.example.com/gift/ecc-${ecc}`, ecc);
      expect(matrix.errorCorrectionLevel).toBe(ecc);
      expect(validateQrMatrix(matrix).valid).toBe(true);
    }
  });

  it('keeps the three 7×7 finder regions in the matrix plan', () => {
    const matrix = generateQrMatrix(URLS[1], 'M');
    const plan = buildQrTilePlan(matrix);
    const darkCount = matrix.modules.flat().filter(Boolean).length;
    expect(plan).toHaveLength(darkCount);
    expect(plan.filter((t) => t.kind === 'finder')).toHaveLength(99);
    expect(plan.filter((t) => t.kind === 'timing').length).toBeGreaterThan(10);
    expect(plan.some((t) => t.kind === 'data')).toBe(true);
    for (const tile of plan) {
      expect(matrix.modules[tile.row][tile.col]).toBe(true);
    }
    expect(isFinderCell(0, 0, matrix.size)).toBe(true);
    expect(isFinderCell(0, matrix.size - 1, matrix.size)).toBe(true);
    expect(isFinderCell(matrix.size - 1, 0, matrix.size)).toBe(true);
    expect(isFinderCell(matrix.size - 1, matrix.size - 1, matrix.size)).toBe(false);
  });
});

describe('QR → 3D voxel flower mapping', () => {
  it('covers every dark module with a full dark base and never covers light modules', () => {
    const matrix = generateQrMatrix(URLS[0], 'M');
    const scene = buildQrVoxelScene(matrix);
    expect(verifyQrVoxelCoverage(matrix, scene)).toBe(true);
    expect(scene.counts.darkModules).toBe(matrix.modules.flat().filter(Boolean).length);
    expect(scene.counts.finderTiles).toBe(99);
    expect(scene.counts.timingTiles).toBeGreaterThan(10);
    expect(scene.counts.dataTiles).toBe(
      scene.counts.darkModules - scene.counts.finderTiles - scene.counts.timingTiles,
    );
    expect(scene.voxels.length).toBeGreaterThan(scene.counts.darkModules * 2);
  });

  it('places each base at the exact top-view module coordinate', () => {
    const matrix = generateQrMatrix(URLS[2], 'M');
    const scene = buildQrVoxelScene(matrix);
    const m = scene.board.module;
    const bases = scene.voxels.filter(
      (v) => v.color === QR_BASE_COLOR && Math.abs(v.w - m) < 1e-9 && Math.abs(v.d - m) < 1e-9,
    );
    expect(bases).toHaveLength(scene.counts.darkModules);
    for (const b of bases) {
      const col = Math.round(b.x / m + (matrix.size - 1) / 2);
      const row = Math.round(b.z / m + (matrix.size - 1) / 2);
      expect(matrix.modules[row][col]).toBe(true);
      // The top surface is flat, so an orthographic top camera sees a clean square module.
      expect(b.y + b.h / 2).toBeCloseTo(0.06, 9);
    }
    // The board includes the 4-module quiet zone on every side.
    expect(scene.board.contentWidth).toBeCloseTo((matrix.size + 8) * m, 9);
    expect(scene.board.width).toBeGreaterThan(scene.board.contentWidth);
  });

  it('raises decorative petals but keeps a dark centre cap on every dark module', () => {
    const matrix = generateQrMatrix(URLS[1], 'M');
    const scene = buildQrVoxelScene(matrix);
    const darkTop = QR_BASE_COLOR;
    const caps = scene.voxels.filter((v) => v.color === '#2B2230' && v.y > 0.1);
    expect(caps.length).toBe(scene.counts.darkModules);
    expect(scene.voxels.some((v) => v.color !== darkTop && v.y > 0.05)).toBe(true);
  });
});
