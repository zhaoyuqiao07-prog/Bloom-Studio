import { describe, expect, it } from 'vitest';
import { createStarterDesign, emptyDesign, MESSAGE_MAX, PAPERS, RIBBONS } from '../../src/data/options';
import { defaultColorId } from '../../src/data/flowers';
import { validateBouquetPayload, validateMessagePayload } from '../../server/validate';

function validBody() {
  return {
    design: createStarterDesign(),
    message: '  For you, with all my love.  ',
    language: 'en',
    occasion: 'birthday',
    message_provider: 'user',
  };
}

describe('bouquet payload validation', () => {
  it('accepts the starter bouquet and trims the message', () => {
    const res = validateBouquetPayload(validBody());
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.message).toBe('For you, with all my love.');
      expect(res.value.design.flowers).toHaveLength(13);
      expect(res.value.design.size).toBe('classic');
      expect(res.value.occasion).toBe('birthday');
    }
  });

  it('rejects malformed bodies, missing flowers, long messages and unknown enums', () => {
    expect(validateBouquetPayload(null).ok).toBe(false);
    expect(validateBouquetPayload('nope').ok).toBe(false);

    const empty = { ...validBody(), design: emptyDesign() };
    expect(validateBouquetPayload(empty).ok).toBe(false);

    const long = { ...validBody(), message: 'a'.repeat(MESSAGE_MAX + 1) };
    expect(validateBouquetPayload(long).ok).toBe(false);

    expect(validateBouquetPayload({ ...validBody(), language: 'fr' }).ok).toBe(false);
    expect(validateBouquetPayload({ ...validBody(), occasion: 'party' }).ok).toBe(false);
    expect(validateBouquetPayload({ ...validBody(), message_provider: 'magic' }).ok).toBe(false);

    const badSize = validBody();
    badSize.design.size = 'giant' as never;
    expect(validateBouquetPayload(badSize).ok).toBe(false);
  });

  it('rejects unknown species, disallowed colours, duplicate ids and bad wrapping', () => {
    const unknown = validBody();
    unknown.design.flowers[0].speciesId = 'dragonfruit';
    expect(validateBouquetPayload(unknown).ok).toBe(false);

    const badColour = validBody();
    badColour.design.flowers[0].speciesId = 'rose';
    badColour.design.flowers[0].colorId = 'sky'; // not in rose palette
    expect(validateBouquetPayload(badColour).ok).toBe(false);

    const duplicate = validBody();
    duplicate.design.flowers[1].id = duplicate.design.flowers[0].id;
    expect(validateBouquetPayload(duplicate).ok).toBe(false);

    const badPaper = validBody();
    badPaper.design.paper.type = 'plastic' as never;
    expect(validateBouquetPayload(badPaper).ok).toBe(false);

    const badRibbon = validBody();
    badRibbon.design.ribbon.type = 'wire' as never;
    expect(validateBouquetPayload(badRibbon).ok).toBe(false);
  });

  it('clamps out-of-range transforms and falls back to safe hex colours', () => {
    const body = validBody();
    body.design.flowers[0].x = 99999;
    body.design.flowers[0].y = -500;
    body.design.flowers[0].scale = 99;
    body.design.flowers[0].rotation = -999;
    body.design.paper.color = 'red';
    body.design.ribbon.color = '#12';
    const res = validateBouquetPayload(body);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const f = res.value.design.flowers[0];
      expect(f.x).toBe(900);
      expect(f.y).toBe(0);
      expect(f.scale).toBe(3);
      expect(f.rotation).toBe(-180);
      expect(res.value.design.paper.color).toBe('#EAC8D5');
      expect(res.value.design.ribbon.color).toBe('#E7A3B5');
    }
  });

  it('accepts all six papers and four ribbons', () => {
    for (const p of PAPERS) {
      for (const r of RIBBONS) {
        const body = validBody();
        body.design.paper.type = p.id;
        body.design.ribbon.type = r.id;
        expect(validateBouquetPayload(body).ok, `${p.id}/${r.id}`).toBe(true);
      }
    }
  });
});

describe('message generation payload validation', () => {
  it('accepts a valid request and filters unknown flower ids', () => {
    const res = validateMessagePayload({
      occasion: 'thankyou',
      tone: 'warm',
      language: 'zh',
      flowers: ['rose', 'not-a-flower', 'peony', 42],
      size: 'grand',
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.flowers).toEqual(['rose', 'peony']);
      expect(res.value.language).toBe('zh');
    }
  });

  it('rejects invalid enums and missing flowers array', () => {
    expect(validateMessagePayload({ occasion: 'x', tone: 'warm', language: 'en', flowers: [], size: 'classic' }).ok).toBe(false);
    expect(validateMessagePayload({ occasion: 'birthday', tone: 'x', language: 'en', flowers: [], size: 'classic' }).ok).toBe(false);
    expect(validateMessagePayload({ occasion: 'birthday', tone: 'warm', language: 'en', flowers: 'rose', size: 'classic' }).ok).toBe(false);
    expect(validateMessagePayload({ occasion: 'birthday', tone: 'warm', language: 'en', flowers: [], size: 'mega' }).ok).toBe(false);
  });
});

describe('flower default colours', () => {
  it('returns a palette colour for every species', () => {
    expect(defaultColorId('rose')).toBe('red');
    expect(defaultColorId('tulip')).toBe('red');
    expect(defaultColorId('eucalyptus')).toBe('silver');
    expect(defaultColorId('unknown')).toBe('pink');
  });
});
