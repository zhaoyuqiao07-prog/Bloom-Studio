import type { PointerEvent as ReactPointerEvent } from 'react';
import type { BouquetDesign, FlowerInstance } from '../lib/types';
import { FLOWER_MAP } from '../data/flowers';
import { SIZE_MAP } from '../data/options';
import { SPRITE_DISPLAY_SCALE, SPRITE_H, SPRITE_W } from '../lib/pixel';
import { useI18n } from '../i18n/I18nContext';
import { PixelSprite } from './PixelSprite';
import { WrappingBack, WrappingFront } from './Wrapping';
import { StudioBackdrop } from './StudioBackdrop';

interface BouquetArtworkProps {
  design: BouquetDesign;
  selectedId?: string | null;
  interactive?: boolean;
  showBackdrop?: boolean;
  sizeScaleOverride?: number;
  onFlowerPointerDown?: (event: ReactPointerEvent<HTMLDivElement>, flower: FlowerInstance) => void;
  onBackgroundPointerDown?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  className?: string;
}

/**
 * The 900 × 900 logical bouquet scene: wrapping paper, independent flower
 * objects sorted by depth, and the optional pixel studio backdrop.
 * Studio editing and thumbnails both reuse this single renderer.
 */
export function BouquetArtwork({
  design,
  selectedId = null,
  interactive = false,
  showBackdrop = false,
  sizeScaleOverride,
  onFlowerPointerDown,
  onBackgroundPointerDown,
  className = '',
}: BouquetArtworkProps) {
  const { tx } = useI18n();
  const size = SIZE_MAP[design.size];
  const scale = sizeScaleOverride ?? size.scale;
  const ordered = design.flowers
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f.z - b.f.z || a.i - b.i);

  return (
    <div className={`bouquet-artwork ${className}`} onPointerDown={onBackgroundPointerDown}>
      {showBackdrop && <StudioBackdrop />}

      <div
        className="wrap-layer wrap-layer-back"
        style={{ transform: `scale(${size.spread})`, transformOrigin: '450px 850px' }}
      >
        <WrappingBack paper={design.paper} />
      </div>

      <div className="flowers-layer">
        {ordered.map(({ f }) => {
          const species = FLOWER_MAP[f.speciesId];
          const w = SPRITE_W * SPRITE_DISPLAY_SCALE * scale * f.scale;
          const h = SPRITE_H * SPRITE_DISPLAY_SCALE * scale * f.scale;
          const selected = interactive && selectedId === f.id;
          return (
            <div
              key={f.id}
              className={`flower-anchor ${selected ? 'is-selected' : ''} ${interactive ? 'is-interactive' : ''}`}
              style={{ left: f.x, top: f.y, zIndex: 10 + Math.round(f.z * 4) }}
              data-flower-id={f.id}
            >
              <div
                className="flower-rotor"
                style={{ width: w, height: h, left: -w / 2, top: -h, transform: `rotate(${f.rotation}deg)` }}
                onPointerDown={(event) => {
                  if (!interactive) return;
                  event.stopPropagation();
                  onFlowerPointerDown?.(event, f);
                }}
              >
                <PixelSprite
                  speciesId={f.speciesId}
                  colorId={f.colorId}
                  alt={species ? tx(species.name) : f.speciesId}
                  className={`flower-sprite ${selected ? 'is-selected' : ''}`}
                  style={{ width: w, height: h }}
                />
                {selected && (
                  <div className="flower-select-ring" aria-hidden="true">
                    <span className="ring-corner tl" />
                    <span className="ring-corner tr" />
                    <span className="ring-corner bl" />
                    <span className="ring-corner br" />
                  </div>
                )}
                {selected && (
                  <span className="selected-tag" aria-hidden="true">
                    <PixelSprite speciesId={f.speciesId} colorId={f.colorId} alt="" style={{ width: 22, height: 30 }} />
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="wrap-layer wrap-layer-front"
        style={{ transform: `scale(${size.spread})`, transformOrigin: '450px 850px' }}
      >
        <WrappingFront paper={design.paper} ribbon={design.ribbon} />
      </div>

      {/* Optional bloom-head layer in front of the paper + ribbon, so the flower
          heads sit one layer closer to the viewer while stems/leaves stay wrapped. */}
      {design.bloomsOverPaper && (
        <div className="bloom-overlay-layer" aria-hidden="true">
          {ordered.map(({ f }) => {
            const w = SPRITE_W * SPRITE_DISPLAY_SCALE * scale * f.scale;
            const h = SPRITE_H * SPRITE_DISPLAY_SCALE * scale * f.scale;
            return (
              <div
                key={`bloom-${f.id}`}
                className="flower-anchor bloom-overlay-anchor"
                style={{ left: f.x, top: f.y, zIndex: 10 + Math.round(f.z * 4) }}
              >
                <div
                  className="bloom-overlay-clip"
                  style={{
                    width: w,
                    height: h,
                    left: -w / 2,
                    top: -h,
                    transform: `rotate(${f.rotation}deg)`,
                    clipPath: 'inset(0 0 36% 0)',
                  }}
                >
                  <PixelSprite
                    speciesId={f.speciesId}
                    colorId={f.colorId}
                    alt=""
                    style={{ width: w, height: h }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {interactive && (
        <div
          className="flower-hitlayer"
          style={{ display: 'none' }}
          aria-hidden="true"
          onPointerDown={(e) => onBackgroundPointerDown?.(e)}
        />
      )}
    </div>
  );
}

/** Hook a flower anchor's pointer-down through the artwork component. */
export function bindFlowerDrag(
  onFlowerPointerDown: BouquetArtworkProps['onFlowerPointerDown'],
  interactive: boolean,
): BouquetArtworkProps['onFlowerPointerDown'] {
  if (!interactive) return undefined;
  return (event, _flower) => {
    // The anchor itself is the event target so the rotor rotation is respected.
    const anchor = (event.target as HTMLElement).closest('.flower-anchor') as HTMLElement | null;
    if (!anchor) return;
    const id = anchor.dataset.flowerId;
    if (!id) return;
    onFlowerPointerDown?.(event, { ..._flower, id });
  };
}
