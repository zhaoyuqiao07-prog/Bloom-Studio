import { useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { ViewMode } from '../../lib/types';
import { useI18n } from '../../i18n/I18nContext';
import type { BouquetStudioApi } from '../../hooks/useBouquetStudio';
import {
  applyWheelRotation,
  computePinchTransform,
  computeTrackpadTransform,
  measureTwoPointers,
  GESTURE_SCALE_MAX,
  GESTURE_SCALE_MIN,
} from '../../lib/gesture';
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

interface TrackedPointer {
  x: number;
  y: number;
  flowerId: string | null;
}

interface DragGesture {
  mode: 'drag';
  flowerId: string;
  pointerId: number;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  kx: number;
  ky: number;
}

interface PinchGesture {
  mode: 'pinch';
  flowerId: string;
  p1: number;
  p2: number;
  startDist: number;
  startAngle: number;
  origScale: number;
  origRotation: number;
}

type Gesture = DragGesture | PinchGesture;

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
  const [gestureUi, setGestureUi] = useState<{ id: string; mode: 'drag' | 'pinch' } | null>(null);
  const [adjustUi, setAdjustUi] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const pointersRef = useRef<Map<number, TrackedPointer>>(new Map());
  const gestureRef = useRef<Gesture | null>(null);
  const txActiveRef = useRef(false);
  const wheelRef = useRef<{ id: string; scale: number; rotation: number; timer: number } | null>(null);
  const trackpadRef = useRef<{ id: string; origScale: number; origRotation: number } | null>(null);

  const draggingId = gestureUi?.id ?? null;
  const pinching = gestureUi?.mode === 'pinch';
  const showAdjustBadge = pinching || adjustUi !== null;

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

  /** Close the debounced wheel transaction (Ctrl+wheel scale or two-finger swipe rotate). */
  const endWheel = useCallback(() => {
    const w = wheelRef.current;
    if (!w) return;
    window.clearTimeout(w.timer);
    wheelRef.current = null;
    setAdjustUi(null);
    if (txActiveRef.current && !gestureRef.current && !trackpadRef.current) {
      txActiveRef.current = false;
      apiRef.current.endTransaction();
    }
  }, []);

  /** Close a Safari trackpad pinch/twist gesture transaction. */
  const endTrackpad = useCallback(() => {
    if (!trackpadRef.current) return;
    trackpadRef.current = null;
    setAdjustUi(null);
    if (txActiveRef.current && !gestureRef.current && !wheelRef.current) {
      txActiveRef.current = false;
      apiRef.current.endTransaction();
    }
  }, []);

  /** Finish any pointer gesture as one undoable transaction and release all tracked fingers. */
  const finishGesture = useCallback(() => {
    gestureRef.current = null;
    pointersRef.current.clear();
    if (txActiveRef.current) {
      txActiveRef.current = false;
      apiRef.current.endTransaction();
    }
    setGestureUi(null);
  }, []);

  /** Promote a second finger into a pinch + twist gesture on the target flower. */
  const startPinch = useCallback((p1: number, p2: number, flowerId: string) => {
    const a = pointersRef.current.get(p1);
    const b = pointersRef.current.get(p2);
    if (!a || !b) return;
    const flower = apiRef.current.design.flowers.find((f) => f.id === flowerId);
    if (!flower) return;
    const { dist, angle } = measureTwoPointers(a, b);
    if (!txActiveRef.current) {
      apiRef.current.beginTransaction();
      txActiveRef.current = true;
    }
    gestureRef.current = {
      mode: 'pinch',
      flowerId,
      p1,
      p2,
      startDist: Math.max(dist, 10),
      startAngle: angle,
      origScale: flower.scale,
      origRotation: flower.rotation,
    };
    setGestureUi({ id: flowerId, mode: 'pinch' });
  }, []);

  /**
   * Capture every pointer that lands on the 900×900 stage, so the gesture state
   * machine sees the first finger, the second finger, and background taps in one place.
   * - First finger on a flower: select + drag (existing behaviour).
   * - Second finger anywhere: pinch to scale and twist to rotate the active flower.
   * - Background tap: selection clears on pointer-up, unless a pinch took over.
   */
  const handleStagePointerDownCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const pointers = pointersRef.current;
      const target = event.target as Element | null;
      const anchor = target?.closest?.('.flower-anchor') as HTMLElement | null;
      const flowerId = anchor?.dataset.flowerId ?? null;

      // A third finger is ignored so the active pinch stays stable.
      if (pointers.size >= 2) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      if (pointers.size === 0) {
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, flowerId });
        endWheel();
        endTrackpad();
        if (!flowerId) return; // background: keep the event passive; deselect on tap-up
        const flower = apiRef.current.design.flowers.find((f) => f.id === flowerId);
        if (!flower) {
          pointers.clear();
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        apiRef.current.setSelectedId(flowerId);
        apiRef.current.beginTransaction();
        txActiveRef.current = true;
        gestureRef.current = {
          mode: 'drag',
          flowerId,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          origX: flower.x,
          origY: flower.y,
          kx: 900 / rect.width,
          ky: 900 / rect.height,
        };
        setGestureUi({ id: flowerId, mode: 'drag' });
        return;
      }

      // Second finger: promote the active flower (or the flower under the new finger)
      // into a two-finger pinch/rotate gesture. The first finger may be on background.
      const firstEntry = pointers.entries().next().value as [number, TrackedPointer] | undefined;
      if (!firstEntry) return;
      const [firstId, firstPointer] = firstEntry;
      const activeGesture = gestureRef.current;
      const targetFlower =
        activeGesture?.mode === 'drag' ? activeGesture.flowerId : firstPointer.flowerId ?? flowerId;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, flowerId });
      if (!targetFlower) return; // both fingers on background
      event.preventDefault();
      event.stopPropagation();
      endWheel();
      endTrackpad();
      apiRef.current.setSelectedId(targetFlower);
      startPinch(firstId, event.pointerId, targetFlower);
    },
    [endTrackpad, endWheel, startPinch],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pointers = pointersRef.current;
      const p = pointers.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      const g = gestureRef.current;
      if (!g) return;

      if (g.mode === 'drag') {
        if (e.pointerId !== g.pointerId) return;
        e.preventDefault();
        const nx = clamp(g.origX + (e.clientX - g.startX) * g.kx, 16, 884);
        const ny = clamp(g.origY + (e.clientY - g.startY) * g.ky, 80, 884);
        apiRef.current.updateFlowerLive(g.flowerId, { x: nx, y: ny });
        return;
      }

      if (e.pointerId !== g.p1 && e.pointerId !== g.p2) return;
      const a = pointers.get(g.p1);
      const b = pointers.get(g.p2);
      if (!a || !b) return;
      e.preventDefault();
      const next = computePinchTransform({
        startDist: g.startDist,
        startAngle: g.startAngle,
        origScale: g.origScale,
        origRotation: g.origRotation,
        a,
        b,
      });
      apiRef.current.updateFlowerLive(g.flowerId, { scale: next.scale, rotation: next.rotation });
    };

    const onUp = (e: PointerEvent) => {
      const pointers = pointersRef.current;
      const p = pointers.get(e.pointerId);
      if (!p) return;
      pointers.delete(e.pointerId);
      const g = gestureRef.current;
      if (!g) {
        // A clean background tap clears the selection (deferred so a second finger can pinch first).
        if (p.flowerId === null) apiRef.current.setSelectedId(null);
        return;
      }
      if (g.mode === 'drag') {
        if (e.pointerId === g.pointerId) finishGesture();
        return;
      }
      if (e.pointerId === g.p1 || e.pointerId === g.p2) finishGesture();
    };

    const onCancel = (e: PointerEvent) => {
      const pointers = pointersRef.current;
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (gestureRef.current) finishGesture();
    };

    const onBlur = () => {
      if (gestureRef.current) finishGesture();
      else pointersRef.current.clear();
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onBlur);
    };
  }, [finishGesture]);

  // Desktop trackpad gestures:
  // - Ctrl + wheel (pinch) scales the flower under the cursor or the selected one.
  // - Two-finger horizontal swipe (wheel deltaX) rotates it on Chrome / Edge / Firefox.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (gestureRef.current || trackpadRef.current) return;
      const pinch = e.ctrlKey && !e.metaKey;
      const horizontal = !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 0.01;
      if (!pinch && !horizontal) return;
      const target = e.target as Element | null;
      if (target?.closest?.('.canvas-controls')) return;
      const anchor = target?.closest?.('.flower-anchor') as HTMLElement | null;
      const flowerId = anchor?.dataset.flowerId ?? apiRef.current.selectedId;
      if (!flowerId) return;
      const flower = apiRef.current.design.flowers.find((f) => f.id === flowerId);
      if (!flower) return;
      e.preventDefault();
      apiRef.current.setSelectedId(flowerId);
      let w = wheelRef.current;
      if (!w || w.id !== flowerId) {
        if (w) endWheel();
        apiRef.current.beginTransaction();
        txActiveRef.current = true;
        w = { id: flowerId, scale: flower.scale, rotation: flower.rotation, timer: 0 };
        wheelRef.current = w;
        setAdjustUi(flowerId);
      }
      if (pinch) {
        const factor = clamp(Math.exp(-e.deltaY * 0.0015), 0.8, 1.25);
        w.scale = clamp(Number((w.scale * factor).toFixed(2)), GESTURE_SCALE_MIN, GESTURE_SCALE_MAX);
        apiRef.current.updateFlowerLive(flowerId, { scale: w.scale });
      } else {
        w.rotation = applyWheelRotation(w.rotation, e.deltaX);
        apiRef.current.updateFlowerLive(flowerId, { rotation: Math.round(w.rotation) });
      }
      window.clearTimeout(w.timer);
      w.timer = window.setTimeout(() => endWheel(), 260);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      endWheel();
    };
  }, [endWheel]);

  // Safari desktop trackpad pinch + twist fires GestureEvents with cumulative scale / rotation.
  // Touchscreens are handled by pointer events above, so only fine-pointer (desktop) devices use this.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const isDesktopPointer = () =>
      typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const onGestureStart = (raw: Event) => {
      if (!isDesktopPointer() || gestureRef.current || trackpadRef.current) return;
      const target = raw.target as Element | null;
      if (target?.closest?.('.canvas-controls')) return;
      const anchor = target?.closest?.('.flower-anchor') as HTMLElement | null;
      const flowerId = anchor?.dataset.flowerId ?? apiRef.current.selectedId;
      if (!flowerId) return;
      const flower = apiRef.current.design.flowers.find((f) => f.id === flowerId);
      if (!flower) return;
      raw.preventDefault();
      endWheel();
      apiRef.current.setSelectedId(flowerId);
      apiRef.current.beginTransaction();
      txActiveRef.current = true;
      trackpadRef.current = { id: flowerId, origScale: flower.scale, origRotation: flower.rotation };
      setAdjustUi(flowerId);
    };
    const onGestureChange = (raw: Event) => {
      const state = trackpadRef.current;
      if (!state) return;
      raw.preventDefault();
      const e = raw as Event & { scale?: number; rotation?: number };
      const next = computeTrackpadTransform({
        origScale: state.origScale,
        origRotation: state.origRotation,
        gestureScale: typeof e.scale === 'number' ? e.scale : 1,
        gestureRotation: typeof e.rotation === 'number' ? e.rotation : 0,
      });
      apiRef.current.updateFlowerLive(state.id, next);
    };
    const onGestureEnd = (raw: Event) => {
      if (!trackpadRef.current) return;
      raw.preventDefault();
      endTrackpad();
    };
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });
    el.addEventListener('gestureend', onGestureEnd, { passive: false });
    return () => {
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
      endTrackpad();
    };
  }, [endTrackpad, endWheel]);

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
        className={`studio-canvas-frame glass ${dragOver ? 'is-dragover' : ''} ${draggingId ? 'is-dragging' : ''} ${pinching ? 'is-pinching' : ''} ${view !== 'front' ? 'is-tilted' : ''}`}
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
            onPointerDownCapture={handleStagePointerDownCapture}
          >
            <BouquetArtwork design={api.design} selectedId={api.selectedId} interactive />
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

        {/* live feedback while two fingers or the trackpad scale & rotate the selected flower */}
        {showAdjustBadge && api.selectedFlower && (
          <div className="gesture-badge glass-strong" role="status" aria-live="polite">
            <PixelIcon name="zoomIn" size={12} />
            <span>×{api.selectedFlower.scale.toFixed(2)}</span>
            <span className="status-sep">·</span>
            <PixelIcon name="rotate" size={12} />
            <span>{Math.round(api.selectedFlower.rotation)}°</span>
          </div>
        )}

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
