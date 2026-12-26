import { useMemo } from 'react';
import { generateQrMatrix, isFinderCell } from '../lib/qr';
import { useI18n } from '../i18n/I18nContext';

/**
 * QR-safe dark hues. Every tone stays far below the decoder's binarisation
 * threshold against the cream quiet zone, while carrying distinct plum, indigo,
 * pine and berry hues so the matrix still reads as a pixel-flower mosaic.
 */
const DATA_DARKS = ['#3C2840', '#2C2E48', '#263A32', '#4A2A3B', '#2A3550', '#3A3048'];
const FINDER_DARKS = ['#4A2436', '#342848', '#243B30'];
const PETAL_LIGHT = '#5A425C'; // still dark — never approaches the light board
const PETAL_DEEP = '#1E1722';
const TIMING_DARK = '#243A30';

/** 5 × 5 dark pixel-flower relief drawn inside each dark module. */
const RELIEF = [
  [0, 1, 2, 1, 0],
  [1, 2, 3, 2, 1],
  [2, 3, 4, 3, 2],
  [1, 2, 3, 2, 1],
  [0, 1, 2, 1, 0],
];

function tonesFor(row: number, col: number, size: number): { base: string; accent: string } {
  if (isFinderCell(row, col, size)) {
    return { base: FINDER_DARKS[(row + col) % FINDER_DARKS.length], accent: PETAL_DEEP };
  }
  if (row === 6 || col === 6) return { base: TIMING_DARK, accent: PETAL_DEEP };
  return {
    base: DATA_DARKS[(row * 7 + col * 13) % DATA_DARKS.length],
    accent: (row + col) % 2 === 0 ? PETAL_DEEP : PETAL_LIGHT,
  };
}

/**
 * A real, scannable QR matrix (encoding this site's studio page) drawn as a
 * top-down pixel-flower mosaic for the homepage's SCAN TO BLOOM showcase.
 *
 * Every dark module is a solid dark square with a dark pixel-flower relief
 * strictly inside its 1 × 1 footprint; light modules and the 5-module quiet
 * zone stay completely open so a real QR decoder reads the exact payload.
 */
export function QrPixelPreview({ payload }: { payload: string }) {
  const { t } = useI18n();
  const { matrix, total, offset } = useMemo(() => {
    const m = generateQrMatrix(payload, 'M');
    return { matrix: m, total: m.size + 10, offset: 5 };
  }, [payload]);

  const cells: { x: number; y: number; base: string; accent: string; key: string }[] = [];
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (!matrix.modules[r][c]) continue;
      const { base, accent } = tonesFor(r, c, matrix.size);
      cells.push({ x: offset + c, y: offset + r, base, accent, key: `${r}-${c}` });
    }
  }

  const cell = 0.2;
  return (
    <svg viewBox={`0 0 ${total} ${total}`} className="qr-pixel-preview" role="img" aria-label={t('aria.qrPreview')} shapeRendering="crispEdges">
      <rect x="0" y="0" width={total} height={total} rx="1.2" fill="#EAC8D5" />
      <rect x="0.55" y="0.55" width={total - 1.1} height={total - 1.1} rx="0.9" fill="#FFF9F1" />
      {cells.map((c) => (
        <g key={c.key}>
          {/* Solid dark module footprint — the QR bit itself. */}
          <rect x={c.x} y={c.y} width="1" height="1" fill={c.base} />
          {/* Dark pixel-flower relief carved inside the module (never leaves footprint). */}
          {RELIEF.map((row, i) =>
            row.map((level, j) => {
              if (level < 2) return null;
              return (
                <rect
                  key={`${i}-${j}`}
                  x={c.x + j * cell}
                  y={c.y + i * cell}
                  width={cell}
                  height={cell}
                  fill={level === 4 ? c.accent : c.base}
                />
              );
            }),
          )}
        </g>
      ))}
    </svg>
  );
}
