export type Language = 'en' | 'zh';

export interface LocalizedText {
  en: string;
  zh: string;
}

export type FlowerCategory = 'focal' | 'line' | 'filler' | 'greenery';

export interface ColorOption {
  id: string;
  name: LocalizedText;
  main: string;
  light: string;
  dark: string;
  deep: string;
  /** Optional separate center colour for flowers like sunflowers / anemones. */
  center?: string;
}

export interface FlowerSpecies {
  id: string;
  name: LocalizedText;
  category: FlowerCategory;
  colors: string[];
  /** Relative bloom size: 1 = standard focal bloom. */
  size: number;
  /** Visual stem length in the sprite (0-1), purely descriptive. */
  stemLength: number;
  defaultScale: number;
  desc: LocalizedText;
}

export interface FlowerInstance {
  id: string;
  speciesId: string;
  colorId: string;
  /** Stem-base anchor in 900 × 900 logical stage coordinates. */
  x: number;
  y: number;
  scale: number;
  /** Degrees, around the stem base. */
  rotation: number;
  /** Higher = closer to the viewer. */
  z: number;
}

export type SizeId = 'petite' | 'classic' | 'grand' | 'deluxe';
export type PaperType = 'kraft' | 'ivory' | 'blush' | 'white' | 'newspaper' | 'transparent';
export type RibbonType = 'satin' | 'silk' | 'cotton' | 'none';
export type ViewMode = 'front' | 'side' | 'top';

export interface BouquetDesign {
  size: SizeId;
  flowers: FlowerInstance[];
  paper: { type: PaperType; color: string };
  ribbon: { type: RibbonType; color: string };
  /** When true, bloom heads are rendered one layer in front of the wrapping paper and ribbon. */
  bloomsOverPaper?: boolean;
}

export type OccasionId =
  | 'birthday'
  | 'thankyou'
  | 'congratulations'
  | 'getwell'
  | 'anniversary'
  | 'graduation'
  | 'justbecause'
  | 'encouragement'
  | 'friendship';

export type ToneId = 'warm' | 'romantic' | 'minimal' | 'playful' | 'poetic' | 'elegant';

export interface SavedBouquet {
  bouquet_id: string;
  created_at: string;
  bouquet_size: SizeId;
  flowers: FlowerInstance[];
  flower_positions: Record<string, { x: number; y: number }>;
  flower_rotations: Record<string, number>;
  flower_scales: Record<string, number>;
  flower_colors: Record<string, string>;
  wrapping_paper: { type: PaperType; color: string };
  ribbon: { type: RibbonType; color: string };
  blooms_over_paper?: boolean;
  message: string;
  language: Language;
  share_url: string;
  occasion?: OccasionId | null;
  message_provider?: 'deepseek' | 'local' | 'user';
}

export interface CreateBouquetPayload {
  design: BouquetDesign;
  message: string;
  language: Language;
  occasion?: OccasionId | null;
  message_provider?: 'deepseek' | 'local' | 'user';
}

export interface CreateBouquetResponse {
  bouquet: SavedBouquet;
}

export interface GenerateMessagePayload {
  occasion: OccasionId;
  tone: ToneId;
  language: Language;
  flowers: string[];
  size: SizeId;
}

export interface GenerateMessageResponse {
  message: string;
  provider: 'deepseek' | 'local';
  note?: string;
}
