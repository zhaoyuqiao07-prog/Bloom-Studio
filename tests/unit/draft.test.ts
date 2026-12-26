import { describe, expect, it } from 'vitest';
import { sanitizeDesign } from '../../src/hooks/useBouquetStudio';
import { createStarterDesign } from '../../src/data/options';
import { defaultColorId, FLOWER_MAP } from '../../src/data/flowers';

describe('sanitizeDesign (draft & persisted design guard)', () => {
  it('accepts a valid starter design unchanged', () => {
    const starter = createStarterDesign();
    const out = sanitizeDesign(JSON.parse(JSON.stringify(starter)));
    expect(out).toEqual(starter);
  });

  it('rejects non-objects and missing required fields', () => {
    expect(sanitizeDesign(null)).toBeNull();
    expect(sanitizeDesign('text')).toBeNull();
    expect(sanitizeDesign([])).toBeNull();
    expect(sanitizeDesign({})).toBeNull();
    expect(sanitizeDesign({ size: 'classic' })).toBeNull();
    expect(sanitizeDesign({ size: 'bogus', flowers: [], paper: {}, ribbon: {} })).toBeNull();
    expect(sanitizeDesign({ size: 'classic', flowers: 'nope', paper: { type: 'blush' }, ribbon: { type: 'satin' } })).toBeNull();
    expect(sanitizeDesign({ size: 'classic', flowers: [], paper: { type: 'bogus' }, ribbon: { type: 'satin' } })).toBeNull();
    expect(sanitizeDesign({ size: 'classic', flowers: [], paper: { type: 'blush' }, ribbon: { type: 'bogus' } })).toBeNull();
  });

  it('drops unknown species, invalid numbers and duplicate-less entries while clamping coordinates', () => {
    const out = sanitizeDesign({
      size: 'grand',
      flowers: [
        null,
        { id: 'bad-species', speciesId: 'dragonfruit', colorId: 'red', x: 100, y: 100, scale: 1, rotation: 0, z: 0 },
        { id: 'nan', speciesId: 'rose', colorId: 'red', x: NaN, y: 100, scale: 1, rotation: 0, z: 0 },
        { id: 'clamp', speciesId: 'rose', colorId: 'red', x: -50, y: 9999, scale: 9, rotation: -720, z: 0 },
        { id: 'bad-color', speciesId: 'tulip', colorId: 'not-a-color', x: 400, y: 400, scale: 1, rotation: 0, z: 1 },
      ],
      paper: { type: 'kraft', color: 123 },
      ribbon: { type: 'silk' },
      bloomsOverPaper: true,
    });
    expect(out).not.toBeNull();
    expect(out!.size).toBe('grand');
    expect(out!.flowers).toHaveLength(2);
    const clamp = out!.flowers.find((f) => f.id === 'clamp')!;
    expect(clamp.x).toBe(0);
    expect(clamp.y).toBe(900);
    expect(clamp.scale).toBe(3);
    expect(clamp.rotation).toBe(-180);
    const badColor = out!.flowers.find((f) => f.id === 'bad-color')!;
    expect(badColor.colorId).toBe(defaultColorId('tulip'));
    // Non-string paper/ribbon colors fall back to the option's default.
    expect(out!.paper.color).toBeTruthy();
    expect(out!.ribbon.color).toBeTruthy();
    expect(out!.bloomsOverPaper).toBe(true);
  });

  it('caps flower count at 60 and preserves bloomsOverPaper on clearAll-style empty design', () => {
    const flowers = Array.from({ length: 80 }, (_, i) => ({
      id: `f-${i}`,
      speciesId: 'rose',
      colorId: defaultColorId('rose'),
      x: 450,
      y: 700,
      scale: 1,
      rotation: 0,
      z: i,
    }));
    const out = sanitizeDesign({
      size: 'petite',
      flowers,
      paper: { type: 'blush', color: '#EAC8D5' },
      ribbon: { type: 'satin', color: '#E7A3B5' },
      bloomsOverPaper: 'true', // non-boolean truthy must become false
    });
    expect(out!.flowers).toHaveLength(60);
    expect(out!.bloomsOverPaper).toBe(false);

    const empty = sanitizeDesign({
      size: 'deluxe',
      flowers: [],
      paper: { type: 'ivory', color: '#FFFDF9' },
      ribbon: { type: 'cotton', color: '#A8B8D7' },
      bloomsOverPaper: true,
    });
    expect(empty!.flowers).toEqual([]);
    expect(empty!.size).toBe('deluxe');
    expect(empty!.bloomsOverPaper).toBe(true);
  });

  it('every sanitized flower references a known species and a valid colour for that species', () => {
    const starter = createStarterDesign();
    starter.flowers.push({
      id: 'weird',
      speciesId: 'peony',
      colorId: 'alien',
      x: 450,
      y: 700,
      scale: 1,
      rotation: 0,
      z: 99,
    });
    const out = sanitizeDesign(starter)!;
    for (const f of out.flowers) {
      expect(FLOWER_MAP[f.speciesId]).toBeDefined();
      expect(FLOWER_MAP[f.speciesId].colors).toContain(f.colorId);
    }
  });
});
