import { paintFlower } from '../data/flowers';
import { createGrid, gridToDataUrl } from './pixel';

const cache = new Map<string, string>();

/** Returns a cached, crisp pixel-art data URL for a species + colour pair. */
export function getSpriteDataUrl(speciesId: string, colorId: string): string {
  const key = `${speciesId}:${colorId}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const grid = createGrid();
  paintFlower(grid, speciesId, colorId);
  const url = gridToDataUrl(grid);
  cache.set(key, url);
  return url;
}
