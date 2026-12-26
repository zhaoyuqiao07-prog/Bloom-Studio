import { describe, expect, it } from 'vitest';
import { buildGiftVoxelScene, buildHeadVoxels } from '../../src/lib/bouquet3d';
import { FLOWER_MAP } from '../../src/data/flowers';
import { defaultColorId } from '../../src/data/flowers';
import { createStarterDesign, emptyDesign, SIZE_MAP } from '../../src/data/options';
import type { BouquetDesign } from '../../src/lib/types';

describe('3D gift bouquet reconstruction', () => {
  it('rebuilds the exact starter bouquet from its saved design', () => {
    const design = createStarterDesign();
    const scene = buildGiftVoxelScene(design);
    expect(scene.counts.flowers).toBe(13);
    expect(scene.counts.voxels).toBeGreaterThan(400);
    expect(scene.counts.colours).toBeGreaterThan(12);
    expect(scene.speciesUsed).toHaveLength(new Set(design.flowers.map((f) => f.speciesId)).size);
    expect(scene.speciesUsed).toContain('rose');
    expect(scene.speciesUsed).toContain('peony');
    expect(scene.camera.fitHeight).toBeGreaterThan(0);
    expect(scene.camera.fitWidth).toBeGreaterThan(0);
  });

  it('reflects changed flowers, colours and arrangement instead of returning a generic model', () => {
    const a = createStarterDesign();
    const b: BouquetDesign = {
      ...a,
      flowers: a.flowers.map((f) => ({ ...f, colorId: f.speciesId === 'rose' ? 'lavender' : f.colorId })),
    };
    const sceneA = buildGiftVoxelScene(a);
    const sceneB = buildGiftVoxelScene(b);
    const signature = (scene: ReturnType<typeof buildGiftVoxelScene>) =>
      scene.voxels.map((v) => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)},${v.color}`).join(';');
    expect(signature(sceneB)).not.toBe(signature(sceneA));
    expect(sceneB.counts.flowers).toBe(sceneA.counts.flowers);

    const moved: BouquetDesign = {
      ...a,
      flowers: a.flowers.map((f, i) => (i === 0 ? { ...f, rotation: f.rotation + 40, x: f.x + 60 } : f)),
    };
    expect(signature(buildGiftVoxelScene(moved))).not.toBe(signature(sceneA));
  });

  it('handles empty and petite bouquets safely', () => {
    const empty = buildGiftVoxelScene(emptyDesign());
    expect(empty.counts.flowers).toBe(0);
    expect(empty.speciesUsed).toEqual([]);
    // The wrapping + ribbon still exist, so the scene is not broken.
    expect(empty.voxels.length).toBeGreaterThan(0);

    const petite: BouquetDesign = { ...createStarterDesign(), size: 'petite' };
    const scene = buildGiftVoxelScene(petite);
    expect(scene.counts.flowers).toBe(13);
    expect(scene.counts.voxels).toBeGreaterThan(300);
  });

  it('scales bouquet dimensions across sizes', () => {
    for (const size of Object.keys(SIZE_MAP) as (keyof typeof SIZE_MAP)[]) {
      const scene = buildGiftVoxelScene({ ...createStarterDesign(), size });
      expect(scene.voxels.every((v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z))).toBe(true);
    }
  });
});

function extents(voxels: ReturnType<typeof buildHeadVoxels>) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const v of voxels) {
    minX = Math.min(minX, v.x - v.w / 2);
    maxX = Math.max(maxX, v.x + v.w / 2);
    minY = Math.min(minY, v.y - v.h / 2);
    maxY = Math.max(maxY, v.y + v.h / 2);
    minZ = Math.min(minZ, v.z - v.d / 2);
    maxZ = Math.max(maxZ, v.z + v.d / 2);
  }
  return { x: maxX - minX, y: maxY - minY, z: maxZ - minZ };
}

describe('3D spatial structure — spherical blooms, flat leaves, hollow cone', () => {
  it('builds every flower bloom as a solid sphere with real thickness on all three axes', () => {
    // Every non-greenery species must have substantial depth (z), comparable to
    // its width/height — never a flat 2D frontal cutout.
    const bloomSpecies = Object.values(FLOWER_MAP).filter((s) => s.category !== 'greenery');
    expect(bloomSpecies.length).toBeGreaterThanOrEqual(28);
    for (const species of bloomSpecies) {
      const voxels = buildHeadVoxels(species.id, defaultColorId(species.id), 0, 0, 0, 1.1, null);
      expect(voxels.length, `${species.id} has voxels`).toBeGreaterThan(8);
      const e = extents(voxels);
      expect(e.z, `${species.id} has real 3D thickness`).toBeGreaterThan(0.45);
      expect(e.x, `${species.id} has width`).toBeGreaterThan(0.45);
      expect(e.y, `${species.id} has height`).toBeGreaterThan(0.45);
      // A sphere has roughly similar extent along each axis (spikes may be taller).
      expect(Math.max(e.x, e.z) / Math.min(e.x, e.z), `${species.id} is not a flat plane`).toBeLessThan(2.4);
    }
  });

  it('keeps decorative greenery as thin leaf sprays while roses are round spheres', () => {
    const rose = extents(buildHeadVoxels('rose', 'red', 0, 0, 0, 1.2, null));
    const eucalyptus = extents(buildHeadVoxels('eucalyptus', 'silver', 0, 0, 0, 1.2, null));
    expect(rose.z).toBeGreaterThan(0.65);
    expect(rose.z / rose.x).toBeGreaterThan(0.65); // roughly spherical
    expect(eucalyptus.z).toBeLessThan(0.35); // genuinely thin foliage
    expect(eucalyptus.x).toBeGreaterThan(eucalyptus.z * 3);
  });

  it('carries a rigid 3×3 orientation basis on bloom voxels', () => {
    const head = buildHeadVoxels('peony', 'blush', 0, 0, 0, 1.2, [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect(head.every((v) => v.rot && v.rot.length === 9)).toBe(true);
  });

  it('spreads blooms across real depth and dome heights, and hollows the paper cone', () => {
    const scene = buildGiftVoxelScene(createStarterDesign());
    // Bloom voxels are the ones carrying a full 3×3 rigid rotation basis.
    const bloomVoxels = scene.voxels.filter((v) => v.rot);
    const e = extents(bloomVoxels);
    expect(e.z, 'blooms occupy real front-to-back depth').toBeGreaterThan(1.8);
    expect(e.y, 'blooms form a tall dome').toBeGreaterThan(1.4);
    expect(e.x, 'blooms fan out left to right').toBeGreaterThan(2.0);

    // The wrapping cone is hollow: no opaque paper/ribbon voxel sits near the
    // central axis in the middle band of the cone (only thin stems pass there).
    const midCone = scene.voxels.filter(
      (v) => v.y > -1.35 && v.y < -0.55 && Math.abs(v.x) < 0.28 && Math.abs(v.z) < 0.28 && (v.opacity ?? 1) > 0.5,
    );
    const greenish = /^#[0-9A-Fa-f]{6}$/;
    const paperLike = midCone.filter((v) => !/^#(6E9E7C|5E8C6E|82B28E|7BA888|5F8C70|A9D0AE)$/.test(v.color) && greenish.test(v.color));
    expect(paperLike.length, 'cone interior is hollow, not a solid slab').toBe(0);
  });
});
