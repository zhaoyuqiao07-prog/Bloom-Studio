import { useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { FlowerInstance, ViewMode } from '../../lib/types';
import { useI18n } from '../../i18n/I18nContext';
import type { BouquetStudioApi } from '../../hooks/useBouquetStudio';
import { BouquetArtwork } from '../BouquetArtwork';
import { StudioBackdrop } from '../StudioBackdrop';
import { PixelIcon } from '../PixelIcon';

interface StudioCanvasProps {
  api: BouquetStudioApi;
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  draggingSpecies: string | null;
  onDropSpecies: (speciesId: string, logicalX: number, logicalY: number) => void;
}

const VIEW_TRANSFORM: Record<ViewMode, string> = {
  front: 'rotateX(0deg) rotateY(0deg) scale(1)',
  side: 'perspective(1400px) rotateY(-24deg) rotateX(5deg) scale(0.95)',
  top: 'perspective(1500px) rotateX(46deg) rotateZ(0deg) scale(0.95) translateY(18px)',
};

const ZOOM_MIN = 0.7;
const ZOOM_MAX = 1.8;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function StudioCanvas({ api, view, onViewChange, zoom, onZoomChange, draggingSpecies, onDropSpecies }: StudioCanvasProps) {
  const { t } = useI18n();
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  const [fit, setFit] = useState(0.7);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    kx: number;
    ky: number;
  } | null>(null);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const size = Math.min(w, h);
      if (size > 0) setFit(size / 900);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleFlowerPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>, flower: FlowerInstance) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    apiRef.current.setSelectedId(flower.id);
    dragRef.current = {
      id: flower.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origX: flower.x,
      origY: flower.y,
      kx: 900 / rect.width,
      ky: 900 / rect.height,
    };
    apiRef.current.beginTransaction();
    setDraggingId(flower.id);
  }, []);

  useEffect(() => {
    if (!draggingId) return;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      e.preventDefault();
      const nx = clamp(d.origX + (e.clientX - d.startX) * d.kx, 16, 884);
      const ny = clamp(d.origY + (e.clientY - d.startY) * d.ky, 80, 884);
      apiRef.current.updateFlowerLive(d.id, { x: nx, y: ny });
    };
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      apiRef.current.endTransaction();
      dragRef.current = null;
      setDraggingId(null);
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingId]);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('text/bloom-flower') && !e.dataTransfer.types.includes('text/plain')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const speciesId = e.dataTransfer.getData('text/bloom-flower') || e.dataTransfer.getData('text/plain');
    if (!speciesId) return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const lx = clamp(((e.clientX - rect.left) / rect.width) * 900, 0, 900);
    const ly = clamp(((e.clientY - rect.top) / rect.height) * 900, 0, 900);
    onDropSpecies(speciesId, lx, ly);
  };

  const zoomBy = (delta: number) => onZoomChange(clamp(Number((zoom + delta).toFixed(2)), ZOOM_MIN, ZOOM_MAX));

  return (
    <section className="canvas-column" aria-label={t('aria.flowerCanvas')}>
      <div
        ref={frameRef}
        className={`studio-canvas-frame glass ${dragOver ? 'is-dragover' : ''} ${draggingId ? 'is-dragging' : ''} ${view !== 'front' ? 'is-tilted' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="studio-canvas-bg" aria-hidden="true">
          <StudioBackdrop />
        </div>

        <div
          className="studio-stage-scaler"
          style={{ width: 900, height: 900, transform: `translate(-50%, -50%) scale(${fit})` }}
        >
          <div
            ref={stageRef}
            className={`studio-view view-${view}`}
            style={{ transform: `scale(${zoom}) ${VIEW_TRANSFORM[view]}` }}
          >
            <BouquetArtwork
              design={api.design}
              selectedId={api.selectedId}
              interactive
              onFlowerPointerDown={handleFlowerPointerDown}
              onBackgroundPointerDown={() => api.setSelectedId(null)}
            />
          </div>
        </div>

        {/* view + zoom controls */}
        <div className="canvas-controls glass-strong" onPointerDown={(e) => e.stopPropagation()}>
          <div className="view-switch" role="group" aria-label={t('studio.view')}>
            {(['front', 'side', 'top'] as ViewMode[]).map((v) => (
              <button
                key={v}
                type="button"
                className={`view-btn ${view === v ? 'is-active' : ''}`}
                onClick={() => onViewChange(v)}
                aria-pressed={view === v}
              >
                {v === 'top' && <PixelIcon name="top" size={12} />}
                {t(`studio.view.${v}`)}
              </button>
            ))}
          </div>
          <span className="control-divider" aria-hidden="true" />
          <div className="zoom-controls">
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => zoomBy(-0.1)} aria-label={t('studio.zoomOut')} title={t('studio.zoomOut')}>
              <PixelIcon name="minus" size={13} />
            </button>
            <button type="button" className="zoom-value" onClick={() => onZoomChange(1)} title={t('studio.zoomReset')}>
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => zoomBy(0.1)} aria-label={t('studio.zoomIn')} title={t('studio.zoomIn')}>
              <PixelIcon name="plus" size={13} />
            </button>
          </div>
        </div>

        {/* status chip */}
        <div className="canvas-status glass-strong">
          <span className="status-dot" />
          {view === 'front' && t(`size.${api.design.size}.name`)}
          {view === 'side' && `${t('studio.view.side')} · ${t(`size.${api.design.size}.name`)}`}
          {view === 'top' && `${t('studio.view.top')} · ${t(`size.${api.design.size}.name`)}`}
          <span className="status-sep">·</span>
          {api.design.flowers.length === 0 ? t('studio.noFlowers') : t('studio.totalFlowers', { count: api.design.flowers.length })}
        </div>

        {/* hint */}
        <div className="canvas-hint glass-strong">
          <PixelIcon name="drag" size={12} /> {t('studio.canvasHint')}
        </div>

        {dragOver && (
          <div className="drop-overlay">
            <span className="drop-icon">
              <PixelIcon name="plus" size={26} />
            </span>
            <strong>{t('studio.dragFromLibrary')}</strong>
            {draggingSpecies && <small>{draggingSpecies}</small>}
          </div>
        )}
      </div>
    </section>
  );
}
