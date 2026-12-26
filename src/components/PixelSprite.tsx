import { useMemo, type CSSProperties } from 'react';
import { getSpriteDataUrl } from '../lib/sprites';

interface PixelSpriteProps {
  speciesId: string;
  colorId: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  draggable?: boolean;
}

/** Crisp nearest-neighbour pixel-art sprite. Never apply blur filters to this element. */
export function PixelSprite({ speciesId, colorId, alt = '', className, style, draggable = false }: PixelSpriteProps) {
  const src = useMemo(() => getSpriteDataUrl(speciesId, colorId), [speciesId, colorId]);
  return (
    <img
      src={src}
      alt={alt}
      draggable={draggable}
      className={className}
      style={{
        imageRendering: 'pixelated',
        display: 'block',
        userSelect: 'none',
        ...style,
      }}
    />
  );
}
