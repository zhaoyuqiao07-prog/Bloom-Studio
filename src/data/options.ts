import type {
  BouquetDesign,
  FlowerCategory,
  FlowerInstance,
  OccasionId,
  PaperType,
  RibbonType,
  SizeId,
  ToneId,
} from '../lib/types';
import { defaultColorId, FLOWER_MAP } from './flowers';

export interface SizeOption {
  id: SizeId;
  minStems: number;
  maxStems: number;
  scale: number;
  /** How strongly the wrapping cone opens up for this size. */
  spread: number;
}

export const SIZES: SizeOption[] = [
  { id: 'petite', minStems: 3, maxStems: 5, scale: 0.9, spread: 0.82 },
  { id: 'classic', minStems: 7, maxStems: 13, scale: 1.0, spread: 1.0 },
  { id: 'grand', minStems: 13, maxStems: 18, scale: 1.08, spread: 1.08 },
  { id: 'deluxe', minStems: 19, maxStems: 26, scale: 1.15, spread: 1.16 },
];

export const SIZE_MAP: Record<SizeId, SizeOption> = Object.fromEntries(SIZES.map((s) => [s.id, s])) as Record<SizeId, SizeOption>;

export interface PaperOption {
  id: PaperType;
  defaultColor: string;
  swatches: string[];
}

export const PAPERS: PaperOption[] = [
  { id: 'kraft', defaultColor: '#C9A57C', swatches: ['#C9A57C', '#B98F63', '#D8BC96', '#A8845E'] },
  { id: 'ivory', defaultColor: '#F2E5CE', swatches: ['#F2E5CE', '#EAD9BC', '#F7EEDD', '#E4D2B4'] },
  { id: 'blush', defaultColor: '#EAC8D5', swatches: ['#EAC8D5', '#F3D6DF', '#DFB4C5', '#E9BFC4'] },
  { id: 'white', defaultColor: '#FFFDF9', swatches: ['#FFFDF9', '#F7F3EC', '#EEF4F6', '#FFF6E8'] },
  { id: 'newspaper', defaultColor: '#EDE6D8', swatches: ['#EDE6D8', '#E5DCCB', '#F2ECE0', '#DED5C4'] },
  { id: 'transparent', defaultColor: '#E4F0F3', swatches: ['#E4F0F3', '#F3E8F1', '#EAF2E8', '#F7EEE2'] },
];

export const PAPER_MAP: Record<PaperType, PaperOption> = Object.fromEntries(PAPERS.map((p) => [p.id, p])) as Record<PaperType, PaperOption>;

export interface RibbonOption {
  id: RibbonType;
  defaultColor: string;
  swatches: string[];
}

export const RIBBONS: RibbonOption[] = [
  { id: 'satin', defaultColor: '#E7A3B5', swatches: ['#E7A3B5', '#C9B6E8', '#A9C7B2', '#F0C987', '#A8B8D7', '#D9A0A0'] },
  { id: 'silk', defaultColor: '#D9B5E2', swatches: ['#D9B5E2', '#F3B7C8', '#F4D6A6', '#B8D5E8', '#C7DFC4', '#E8C6B0'] },
  { id: 'cotton', defaultColor: '#C9B79C', swatches: ['#C9B79C', '#B7C9B9', '#D8C3B2', '#B9BED6', '#E1C7CE', '#9FB0A0'] },
  { id: 'none', defaultColor: '#EAC8D5', swatches: [] },
];

export const RIBBON_MAP: Record<RibbonType, RibbonOption> = Object.fromEntries(RIBBONS.map((r) => [r.id, r])) as Record<RibbonType, RibbonOption>;

export const OCCASIONS: OccasionId[] = [
  'birthday',
  'thankyou',
  'congratulations',
  'getwell',
  'anniversary',
  'graduation',
  'justbecause',
  'encouragement',
  'friendship',
];

export const TONES: ToneId[] = ['warm', 'romantic', 'minimal', 'playful', 'poetic', 'elegant'];

export const CATEGORY_ORDER: FlowerCategory[] = ['focal', 'line', 'filler', 'greenery'];

export const MESSAGE_MAX = 280;

/** Logical stage geometry shared by the editor, wrapping, and 3D reconstruction. */
export const STAGE = {
  width: 900,
  height: 900,
  centerX: 450,
  /** Top edge of the wrapping paper cone. */
  wrapTop: 486,
  /** Bottom tip of the wrapping paper cone. */
  wrapBottom: 872,
  /** Stem bases cluster around this point. */
  baseY: 788,
  baseX: 450,
};

function flower(
  id: string,
  speciesId: string,
  colorId: string | undefined,
  x: number,
  y: number,
  scale: number,
  rotation: number,
  z: number,
): FlowerInstance {
  return {
    id,
    speciesId,
    colorId: colorId ?? defaultColorId(speciesId),
    x,
    y,
    scale,
    rotation,
    z,
  };
}

/**
 * The curated starter bouquet shown when entering the studio.
 * Users can rearrange, delete, duplicate or reset it at any time.
 */
export function createStarterDesign(): BouquetDesign {
  const f = flower;
  const flowers: FlowerInstance[] = [
    // airy back layer
    f('starter-01', 'eucalyptus', 'silver', 436, 736, 1.16, -38, 0),
    f('starter-02', 'ruscus', 'green', 470, 736, 1.14, 34, 1),
    f('starter-03', 'fern', 'sage', 414, 732, 1.02, -48, 2),
    f('starter-04', 'decorative', 'green', 492, 732, 1.04, 44, 3),
    // tall line flower
    f('starter-05', 'delphinium', 'blue', 462, 722, 1.2, 0, 4),
    // focal blooms
    f('starter-06', 'rose', 'red', 426, 711, 1.24, -14, 5),
    f('starter-07', 'peony', 'blush', 468, 726, 1.26, 3, 6),
    f('starter-08', 'tulip', 'yellow', 398, 735, 1.12, 0, 7),
    f('starter-09', 'lisianthus', 'white', 504, 710, 1.12, 16, 8),
    f('starter-10', 'ranunculus', 'peach', 452, 712, 1.1, 0, 9),
    // fillers
    f('starter-11', 'iris', 'lavender', 388, 735, 1.02, -5, 10),
    f('starter-12', 'aster', 'lavender', 424, 717, 1.04, -14, 11),
    f('starter-13', 'babysbreath', 'white', 480, 703, 1.0, 14, 12),
  ];
  return {
    size: 'classic',
    flowers,
    paper: { type: 'blush', color: PAPER_MAP.blush.defaultColor },
    ribbon: { type: 'satin', color: RIBBON_MAP.satin.defaultColor },
    bloomsOverPaper: false,
  };
}

export function emptyDesign(size: SizeId = 'classic'): BouquetDesign {
  return {
    size,
    flowers: [],
    paper: { type: 'blush', color: PAPER_MAP.blush.defaultColor },
    ribbon: { type: 'satin', color: RIBBON_MAP.satin.defaultColor },
    bloomsOverPaper: false,
  };
}

export function normalizeColor(speciesId: string, colorId: string): string {
  const species = FLOWER_MAP[speciesId];
  if (!species) return colorId;
  return species.colors.includes(colorId) ? colorId : species.colors[0];
}
