import { useEffect, useRef, useState, type ReactNode } from 'react';

interface ScaledStageProps {
  children: ReactNode;
  className?: string;
  /** Logical size of the child scene. Defaults to 900 (the bouquet stage). */
  logicalSize?: number;
}

/**
 * Responsive wrapper for the fixed 900 × 900 logical bouquet scene.
 * Scales uniformly with CSS transform so every pixel stays aligned and crisp.
 */
export function ScaledStage({ children, className = '', logicalSize = 900 }: ScaledStageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / logicalSize);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [logicalSize]);

  return (
    <div ref={ref} className={`scaled-stage ${className}`}>
      <div
        className="scaled-stage-inner"
        style={{ width: logicalSize, height: logicalSize, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}
