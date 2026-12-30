import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { BouquetDesign } from '../../lib/types';
import { useI18n } from '../../i18n/I18nContext';
import { PixelIcon } from '../PixelIcon';
import { GiftBouquet3D, type GiftCameraRequest } from '../three/GiftBouquet3D';
import type { ZoomRequest } from '../three/QrSculpture';

interface Preview3DModalProps {
  open: boolean;
  design: BouquetDesign;
  onClose: () => void;
}

type CameraMode = 'home' | 'front' | 'top';

export function Preview3DModal({ open, design, onClose }: Preview3DModalProps) {
  const { t } = useI18n();
  const [cameraMode, setCameraMode] = useState<CameraMode>('home');
  const [cameraRequest, setCameraRequest] = useState<GiftCameraRequest>({ mode: 'home', nonce: 0 });
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest>({ type: 'reset', nonce: 0 });
  const [autoRotate, setAutoRotate] = useState(true);
  const reqCounter = useRef(0);
  const zoomCounter = useRef(0);

  const requestCamera = useCallback((mode: CameraMode) => {
    setCameraMode(mode);
    setCameraRequest({ mode, nonce: ++reqCounter.current });
    setAutoRotate(false);
  }, []);

  const handleZoom = useCallback((type: ZoomRequest['type']) => {
    setZoomRequest({ type, nonce: ++zoomCounter.current });
  }, []);

  const handleReset = useCallback(() => {
    setCameraMode('home');
    setCameraRequest({ mode: 'home', nonce: ++reqCounter.current });
    setZoomRequest({ type: 'reset', nonce: ++zoomCounter.current });
    setAutoRotate(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop guide-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={onClose}
        >
          <motion.div
            className="preview3d-modal glass-strong"
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview3d-modal-title"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header className="modal-head preview3d-head">
              <div>
                <span className="section-kicker">
                  <PixelIcon name="cube" size={13} /> {t('studio.preview3d')}
                </span>
                <h2 id="preview3d-modal-title">{t('studio.preview3dTitle')}</h2>
                <p>{t('studio.preview3dSub')}</p>
              </div>
              <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label={t('common.close')}>
                <PixelIcon name="close" size={18} />
              </button>
            </header>

            <div className="preview3d-stage">
              {design.flowers.length > 0 ? (
                <GiftBouquet3D
                  design={design}
                  cameraRequest={cameraRequest}
                  zoomRequest={zoomRequest}
                  autoRotate={autoRotate}
                  onOrbitStart={() => setAutoRotate(false)}
                />
              ) : (
                <div className="preview3d-empty">
                  <PixelIcon name="flower" size={28} />
                  <p>{t('studio.needFlower')}</p>
                </div>
              )}
              <div className="preview3d-controls glass-strong" role="toolbar" aria-label={t('studio.preview3d')}>
                <button
                  type="button"
                  className={`scene-btn ${cameraMode === 'home' || cameraMode === 'front' ? 'is-active' : ''}`}
                  onClick={() => requestCamera('front')}
                >
                  <PixelIcon name="camera" size={14} />
                  <span>{t('studio.preview3dDefault')}</span>
                </button>
                <button
                  type="button"
                  className={`scene-btn ${cameraMode === 'top' ? 'is-active' : ''}`}
                  onClick={() => requestCamera('top')}
                >
                  <PixelIcon name="top" size={14} />
                  <span>{t('studio.preview3dTop')}</span>
                </button>
                <span className="control-divider" aria-hidden="true" />
                <button type="button" className="icon-btn icon-btn-sm" onClick={() => handleZoom('out')} aria-label={t('studio.zoomOut')} title={t('studio.zoomOut')}>
                  <PixelIcon name="minus" size={14} />
                </button>
                <button type="button" className="icon-btn icon-btn-sm" onClick={() => handleZoom('in')} aria-label={t('studio.zoomIn')} title={t('studio.zoomIn')}>
                  <PixelIcon name="plus" size={14} />
                </button>
                <button type="button" className="scene-btn" onClick={handleReset} title={t('studio.preview3dReset')}>
                  <PixelIcon name="reset" size={14} />
                  <span>{t('studio.preview3dReset')}</span>
                </button>
                <span className="control-divider" aria-hidden="true" />
                <button
                  type="button"
                  className={`scene-btn ${autoRotate ? 'is-active' : ''}`}
                  onClick={() => setAutoRotate((v) => !v)}
                  aria-pressed={autoRotate}
                  title={t('studio.preview3dAutoRotate')}
                >
                  <PixelIcon name={autoRotate ? 'pause' : 'play'} size={14} />
                  <span>{t('studio.preview3dAutoRotate')}</span>
                </button>
              </div>
              <div className="preview3d-hint glass-strong">
                <PixelIcon name="drag" size={12} /> {t('studio.preview3dHint')}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
