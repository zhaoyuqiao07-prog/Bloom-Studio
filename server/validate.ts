import type {
  BouquetDesign,
  CreateBouquetPayload,
  FlowerInstance,
  GenerateMessagePayload,
  Language,
  OccasionId,
  PaperType,
  RibbonType,
  SizeId,
  ToneId,
} from '../src/lib/types';
import { FLOWER_MAP, isKnownColor } from '../src/data/flowers';
import { MESSAGE_MAX, OCCASIONS, PAPERS, RIBBONS, SIZES, TONES } from '../src/data/options';

const SIZE_IDS = new Set<string>(SIZES.map((s) => s.id));
const PAPER_IDS = new Set<string>(PAPERS.map((p) => p.id));
const RIBBON_IDS = new Set<string>(RIBBONS.map((r) => r.id));
const OCCASION_IDS = new Set<string>(OCCASIONS);
const TONE_IDS = new Set<string>(TONES);
const HEX = /^#[0-9a-fA-F]{6}$/;
const MAX_FLOWERS = 60;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

export function validateBouquetPayload(body: unknown): ValidationResult<CreateBouquetPayload> {
  if (!isRecord(body)) return { ok: false, error: 'Request body must be a JSON object.' };
  const { design, message, language, occasion, message_provider } = body;
  if (!isRecord(design)) return { ok: false, error: 'Missing bouquet design.' };
  if (typeof message !== 'string') return { ok: false, error: 'Missing message.' };
  const trimmed = message.trim();
  if (trimmed.length === 0) return { ok: false, error: 'Message cannot be empty.' };
  if (trimmed.length > MESSAGE_MAX) return { ok: false, error: `Message must be ${MESSAGE_MAX} characters or fewer.` };
  if (language !== 'en' && language !== 'zh') return { ok: false, error: 'Unsupported language.' };
  if (occasion != null && (typeof occasion !== 'string' || !OCCASION_IDS.has(occasion))) {
    return { ok: false, error: 'Unsupported occasion.' };
  }
  if (message_provider != null && !['deepseek', 'local', 'user'].includes(String(message_provider))) {
    return { ok: false, error: 'Unsupported message provider.' };
  }

  const size = design.size;
  if (typeof size !== 'string' || !SIZE_IDS.has(size)) return { ok: false, error: 'Unsupported bouquet size.' };

  if (!Array.isArray(design.flowers) || design.flowers.length === 0) {
    return { ok: false, error: 'A bouquet needs at least one flower.' };
  }
  if (design.flowers.length > MAX_FLOWERS) return { ok: false, error: `A bouquet can hold at most ${MAX_FLOWERS} flowers.` };

  const flowers: FlowerInstance[] = [];
  const ids = new Set<string>();
  for (const raw of design.flowers) {
    if (!isRecord(raw)) return { ok: false, error: 'Invalid flower entry.' };
    const { id, speciesId, colorId } = raw;
    if (typeof id !== 'string' || !id || id.length > 80 || ids.has(id)) {
      return { ok: false, error: 'Invalid or duplicate flower id.' };
    }
    ids.add(id);
    if (typeof speciesId !== 'string' || !FLOWER_MAP[speciesId]) {
      return { ok: false, error: `Unknown flower species: ${String(speciesId)}` };
    }
    if (typeof colorId !== 'string' || !isKnownColor(speciesId, colorId)) {
      return { ok: false, error: `Unknown colour "${String(colorId)}" for ${speciesId}.` };
    }
    flowers.push({
      id,
      speciesId,
      colorId,
      x: clampNum(raw.x, 0, 900, 450),
      y: clampNum(raw.y, 0, 900, 788),
      scale: clampNum(raw.scale, 0.3, 3, 1),
      rotation: clampNum(raw.rotation, -180, 180, 0),
      z: clampNum(raw.z, -1000, 1000, 0),
    });
  }

  const paper = design.paper;
  const ribbon = design.ribbon;
  if (!isRecord(paper) || typeof paper.type !== 'string' || !PAPER_IDS.has(paper.type)) {
    return { ok: false, error: 'Unsupported wrapping paper.' };
  }
  if (!isRecord(ribbon) || typeof ribbon.type !== 'string' || !RIBBON_IDS.has(ribbon.type)) {
    return { ok: false, error: 'Unsupported ribbon.' };
  }
  const paperColor = typeof paper.color === 'string' && HEX.test(paper.color) ? paper.color : '#EAC8D5';
  const ribbonColor = typeof ribbon.color === 'string' && HEX.test(ribbon.color) ? ribbon.color : '#E7A3B5';

  const sanitizedDesign: BouquetDesign = {
    size: size as SizeId,
    flowers,
    paper: { type: paper.type as PaperType, color: paperColor },
    ribbon: { type: ribbon.type as RibbonType, color: ribbonColor },
    bloomsOverPaper: design.bloomsOverPaper === true,
  };

  return {
    ok: true,
    value: {
      design: sanitizedDesign,
      message: trimmed,
      language: language as Language,
      occasion: (occasion ?? null) as OccasionId | null,
      message_provider: (message_provider ?? 'user') as 'deepseek' | 'local' | 'user',
    },
  };
}

export function validateMessagePayload(body: unknown): ValidationResult<GenerateMessagePayload> {
  if (!isRecord(body)) return { ok: false, error: 'Request body must be a JSON object.' };
  const { occasion, tone, language, flowers, size } = body;
  if (typeof occasion !== 'string' || !OCCASION_IDS.has(occasion)) return { ok: false, error: 'Unsupported occasion.' };
  if (typeof tone !== 'string' || !TONE_IDS.has(tone)) return { ok: false, error: 'Unsupported tone.' };
  if (language !== 'en' && language !== 'zh') return { ok: false, error: 'Unsupported language.' };
  if (typeof size !== 'string' || !SIZE_IDS.has(size)) return { ok: false, error: 'Unsupported bouquet size.' };
  if (!Array.isArray(flowers)) return { ok: false, error: 'flowers must be an array.' };
  const cleanFlowers = flowers
    .filter((f): f is string => typeof f === 'string' && !!FLOWER_MAP[f])
    .slice(0, 10);
  return {
    ok: true,
    value: {
      occasion: occasion as OccasionId,
      tone: tone as ToneId,
      language,
      flowers: cleanFlowers,
      size: size as SizeId,
    },
  };
}
