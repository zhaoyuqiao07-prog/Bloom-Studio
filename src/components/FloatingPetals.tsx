import { useMemo } from 'react';

interface FloatingPetalsProps {
  count?: number;
  className?: string;
}

const COLORS = ['#EAC8D5', '#C8BCEB', '#B7D3C0', '#F4C9D6', '#D9CFF2', '#F7D9C4', '#FFFDF9'];

/** Soft drifting pixel petals. Purely decorative and pointer-events: none. */
export function FloatingPetals({ count = 14, className = '' }: FloatingPetalsProps) {
  const petals = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37 + 9) % 100}%`,
        top: `${(i * 53 + 7) % 100}%`,
        size: 6 + ((i * 5) % 4) * 2,
        color: COLORS[i % COLORS.length],
        delay: -(i * 1.7),
        duration: 11 + (i % 5) * 2.4,
        drift: (i % 2 === 0 ? 1 : -1) * (30 + (i % 4) * 18),
      })),
    [count],
  );

  return (
    <div className={`floating-petals ${className}`} aria-hidden="true">
      {petals.map((p, i) => (
        <span
          key={i}
          className="floating-petal"
          style={
            {
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              background: p.color,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              '--drift': `${p.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
