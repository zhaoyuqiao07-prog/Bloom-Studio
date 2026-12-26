import { describe, expect, it } from 'vitest';
import { dictionaries, en, zh } from '../../src/i18n/translations';

describe('bilingual dictionary completeness', () => {
  it('has identical key sets in English and Chinese', () => {
    const enKeys = Object.keys(en).sort();
    const zhKeys = Object.keys(zh).sort();
    const missingInZh = enKeys.filter((k) => !(k in zh));
    const missingInEn = zhKeys.filter((k) => !(k in en));
    expect(missingInZh, `missing zh keys: ${missingInZh.join(', ')}`).toEqual([]);
    expect(missingInEn, `missing en keys: ${missingInEn.join(', ')}`).toEqual([]);
    expect(enKeys).toEqual(zhKeys);
  });

  it('has no empty translations', () => {
    for (const [lang, dict] of Object.entries(dictionaries)) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim().length, `${lang}:${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps matching {placeholder} variables across both languages', () => {
    for (const key of Object.keys(en)) {
      const vars = (s: string) => Array.from(s.matchAll(/\{(\w+)\}/g), (m) => m[1]).sort();
      expect(vars(zh[key]), key).toEqual(vars(en[key]));
    }
  });

  it('actually translates interface copy, not just the homepage', () => {
    expect(en['studio.finish']).not.toBe(zh['studio.finish']);
    expect(en['message.title']).not.toBe(zh['message.title']);
    expect(en['result.verified']).not.toBe(zh['result.verified']);
    expect(en['gift.title']).not.toBe(zh['gift.title']);
    expect(zh['gift.title']).toContain('有人');
    expect(zh['home.titleA'].length).toBeGreaterThan(2);
  });
});
