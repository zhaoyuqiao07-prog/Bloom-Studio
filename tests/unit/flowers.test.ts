import { describe, expect, it } from 'vitest';
import { CATEGORIES, COLORS, FLOWERS, FLOWER_MAP, isKnownColor, paintFlower } from '../../src/data/flowers';
import { SPRITE_H, SPRITE_W, createGrid } from '../../src/lib/pixel';

function gridSignature(speciesId: string, colorId: string): string {
  const grid = createGrid();
  paintFlower(grid, speciesId, colorId);
  return grid.data.join('|');
}

describe('pixel flower library', () => {
  it('contains all 35 required species with the exact category split', () => {
    expect(FLOWERS).toHaveLength(35);
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, FLOWERS.filter((f) => f.category === c).length]));
    expect(counts).toEqual({ focal: 12, line: 8, filler: 8, greenery: 7 });
  });

  it('gives every species a unique id, bilingual names, descriptions and metadata', () => {
    const ids = new Set(FLOWERS.map((f) => f.id));
    expect(ids.size).toBe(FLOWERS.length);
    for (const f of FLOWERS) {
      expect(f.name.en.trim().length).toBeGreaterThan(0);
      expect(f.name.zh.trim().length).toBeGreaterThan(0);
      expect(f.desc.en.trim().length).toBeGreaterThan(10);
      expect(f.desc.zh.trim().length).toBeGreaterThan(5);
      expect(f.colors.length).toBeGreaterThanOrEqual(3);
      expect(new Set(f.colors).size).toBe(f.colors.length);
      expect(f.size).toBeGreaterThan(0);
      expect(f.stemLength).toBeGreaterThan(0);
      expect(f.defaultScale).toBeGreaterThan(0);
      expect(FLOWER_MAP[f.id]).toBe(f);
    }
  });

  it('only references real colour ids and validates allowed colours per species', () => {
    for (const f of FLOWERS) {
      for (const c of f.colors) {
        expect(COLORS[c], `${f.id} -> ${c}`).toBeTruthy();
      }
      expect(isKnownColor(f.id, f.colors[0])).toBe(true);
      expect(isKnownColor(f.id, '__not_a_colour__')).toBe(false);
    }
  });

  it('paints a distinct, non-empty 36 × 48 pixel sprite for every species', () => {
    const signatures = new Set<string>();
    for (const f of FLOWERS) {
      const grid = createGrid();
      paintFlower(grid, f.id, f.colors[0]);
      expect(grid.w).toBe(SPRITE_W);
      expect(grid.h).toBe(SPRITE_H);
      const filled = grid.data.filter(Boolean).length;
      expect(filled, `${f.id} should have visible pixels`).toBeGreaterThan(140);
      const uniqueColours = new Set(grid.data.filter(Boolean));
      expect(uniqueColours.size, `${f.id} should be shaded, not a flat silhouette`).toBeGreaterThanOrEqual(3);
      signatures.add(grid.data.join('|'));
    }
    // No placeholder sprite: all 35 species render differently.
    expect(signatures.size).toBe(FLOWERS.length);
  });

  it('renders real colour variations for the same species', () => {
    for (const f of FLOWERS) {
      const first = gridSignature(f.id, f.colors[0]);
      const second = gridSignature(f.id, f.colors[1]);
      expect(second, `${f.id} should change with colour`).not.toBe(first);
    }
  });
});
