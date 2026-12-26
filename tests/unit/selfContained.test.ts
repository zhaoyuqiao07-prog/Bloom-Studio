import { describe, expect, it } from 'vitest';
import { buildStaticShareUrl, decodeBouquetToken, encodeBouquetToken } from '../../src/lib/selfContained';
import { createStarterDesign, emptyDesign } from '../../src/data/options';
import type { CreateBouquetPayload } from '../../src/lib/types';

const ORIGIN = 'https://bloom.example.netlify.app';

describe('self-contained static bouquet encoding', () => {
  it('round-trips the starter bouquet with a Chinese message and all fields', () => {
    const design = createStarterDesign();
    design.bloomsOverPaper = true;
    design.paper = { type: 'kraft', color: '#a8845e' };
    design.ribbon = { type: 'silk', color: '#f4d6a6' };
    const payload: CreateBouquetPayload = {
      design,
      message: '只为你，亲手做的一束花。愿你每天都自在盛放。',
      language: 'zh',
      occasion: 'birthday',
      message_provider: 'local',
    };
    const token = encodeBouquetToken(payload, 1_760_000_000_000);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    const decoded = decodeBouquetToken(token, ORIGIN);
    expect(decoded).not.toBeNull();
    expect(decoded!.bouquet_size).toBe(design.size);
    expect(decoded!.flowers).toHaveLength(design.flowers.length);
    expect(decoded!.message).toBe(payload.message);
    expect(decoded!.language).toBe('zh');
    expect(decoded!.occasion).toBe('birthday');
    expect(decoded!.message_provider).toBe('local');
    expect(decoded!.wrapping_paper).toEqual(design.paper);
    expect(decoded!.ribbon).toEqual(design.ribbon);
    expect(decoded!.blooms_over_paper).toBe(true);
    expect(decoded!.share_url).toBe(buildStaticShareUrl(ORIGIN, token));
    expect(decoded!.created_at).toBe(new Date(1_760_000_000_000).toISOString());

    design.flowers.forEach((f, i) => {
      const d = decoded!.flowers[i];
      expect(d.speciesId).toBe(f.speciesId);
      expect(d.colorId).toBe(f.colorId);
      expect(Math.abs(d.x - f.x)).toBeLessThan(2);
      expect(Math.abs(d.y - f.y)).toBeLessThan(2);
      expect(Math.abs(d.scale - f.scale)).toBeLessThan(0.01);
      expect(Math.abs(d.rotation - f.rotation)).toBeLessThan(1.5);
      expect(d.z).toBe(f.z);
    });
  });

  it('rejects malformed tokens and handles empty bouquets', () => {
    expect(decodeBouquetToken('not-a-valid-token', ORIGIN)).toBeNull();
    expect(decodeBouquetToken('', ORIGIN)).toBeNull();
    const payload: CreateBouquetPayload = {
      design: emptyDesign('petite'),
      message: 'Hello',
      language: 'en',
      occasion: null,
      message_provider: 'user',
    };
    const token = encodeBouquetToken(payload);
    const decoded = decodeBouquetToken(token, ORIGIN);
    expect(decoded).not.toBeNull();
    expect(decoded!.flowers).toHaveLength(0);
    expect(decoded!.message).toBe('Hello');
    expect(decoded!.language).toBe('en');
    expect(decoded!.occasion).toBeNull();
  });

  it('keeps the encoded URL short enough for a scannable QR', () => {
    const payload: CreateBouquetPayload = {
      design: createStarterDesign(),
      message: 'Someone made something beautiful just for you.',
      language: 'en',
      occasion: 'justbecause',
      message_provider: 'local',
    };
    const token = encodeBouquetToken(payload);
    const url = buildStaticShareUrl(ORIGIN, token);
    expect(url.length).toBeLessThan(360);
  });
});
