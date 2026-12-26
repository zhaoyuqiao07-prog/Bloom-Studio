import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { SavedBouquet } from '../lib/types';
import { ApiError, fetchBouquet } from '../lib/api';
import { FLOWER_MAP, getColor } from '../data/flowers';
import { useI18n } from '../i18n/I18nContext';
import { LanguageToggle, Logo } from '../components/Brand';
import { PixelIcon } from '../components/PixelIcon';
import { FloatingPetals } from '../components/FloatingPetals';
import { PixelSprite } from '../components/PixelSprite';
import { GiftBouquet3D, type GiftCameraRequest } from '../components/three/GiftBouquet3D';
import type { ZoomRequest } from '../components/three/QrSculpture';

type GiftViewMode = 'home' | 'front' | 'top' | 'free';

function formatDate(iso: string, lang: 'en' | 'zh'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export function GiftPage() {
  const { id } = useParams<{ id: string }>();
  const { t, tx, lang } = useI18n();
  const [bouquet, setBouquet] = useState<SavedBouquet | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);
  const [cameraMode, setCameraMode] = useState<GiftViewMode>('home');
  const [cameraRequest, setCameraRequest] = useState<GiftCameraRequest>({ mode: 'home', nonce: 0 });
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest>({ type: 'reset', nonce: 0 });
  const [autoRotate, setAutoRotate] = useState(true);
  const reqCounter = useRef(0);
  const zoomCounter = useRef(0);

  const load = useCallback(async () => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    setNotFound(false);
    try {
      const data = await fetchBouquet(id);
      setBouquet(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const design = useMemo(
    () =>
      bouquet
        ? {
            size: bouquet.bouquet_size,
            flowers: bouquet.flowers,
            paper: bouquet.wrapping_paper,
            ribbon: bouquet.ribbon,
            bloomsOverPaper: bouquet.blooms_over_paper === true,
          }
        : null,
    [bouquet],
  );

  const flowerSummary = useMemo(() => {
    if (!bouquet) return [];
    const map = new Map<string, { speciesId: string; colorId: string; count: number }>();
    for (const f of bouquet.flowers) {
      const key = `${f.speciesId}:${f.colorId}`;
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { speciesId: f.speciesId, colorId: f.colorId, count: 1 });
    }
    return Array.from(map.values());
  }, [bouquet]);

  const requestCamera = useCallback((mode: 'home' | 'front' | 'top') => {
    reqCounter.current += 1;
    setCameraRequest({ mode, nonce: reqCounter.current });
    setCameraMode(mode);
  }, []);

  const handleReset = useCallback(() => {
    reqCounter.current += 1;
    zoomCounter.current += 1;
    setCameraRequest({ mode: 'home', nonce: reqCounter.current });
    setZoomRequest({ type: 'reset', nonce: zoomCounter.current });
    setCameraMode('home');
    setAutoRotate(true);
  }, []);

  const handleZoom = useCallback((type: 'in' | 'out') => {
    zoomCounter.current += 1;
    setZoomRequest({ type, nonce: zoomCounter.current });
  }, []);

  const handleOrbitStart = useCallback(() => {
    setCameraMode((prev) => (prev === 'home' || prev === 'front' || prev === 'top' ? 'free' : prev));
    setAutoRotate(false);
  }, []);

  if (loading) {
    return (
      <div className="page gift-page">
        <FloatingPetals count={14} className="page-petals" />
        <GiftTopbar />
        <div className="center-state glass">
          <span className="spinner spinner-lg" />
          <p>{t('gift.loading')}</p>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="page gift-page">
        <FloatingPetals count={14} className="page-petals" />
        <GiftTopbar />
        <div className="center-state glass">
          <span className="center-state-icon">
            <PixelIcon name="flower" size={34} />
          </span>
          <h1>{t('gift.notFoundTitle')}</h1>
          <p>{t('gift.notFoundDesc')}</p>
          <Link to="/studio" className="pixel-btn pixel-btn-primary">
            {t('gift.makeOwn')} <PixelIcon name="arrowRight" size={14} />
          </Link>
        </div>
      </div>
    );
  }

  if (error || !bouquet || !design) {
    return (
      <div className="page gift-page">
        <FloatingPetals count={14} className="page-petals" />
        <GiftTopbar />
        <div className="center-state glass">
          <span className="center-state-icon">
            <PixelIcon name="info" size={32} />
          </span>
          <h1>{t('error.network')}</h1>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={() => void load()}>
            <PixelIcon name="reset" size={14} /> {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  const occasionLabel = bouquet.occasion ? t(`occasion.${bouquet.occasion}`) : null;

  return (
    <div className="page gift-page">
      <FloatingPetals count={16} className="page-petals" />
      <GiftTopbar />

      <main className="gift-layout">
        <section className="gift-main">
          <div className="gift-hero">
            <span className="section-kicker">
              <PixelIcon name="gift" size={14} /> {t('gift.kicker')}
            </span>
            <h1>{t('gift.title')}</h1>
            <p>{t('gift.sub')}</p>
          </div>

          <div className="gift-viewport glass" aria-label={t('aria.giftScene')}>
            <div className="gift-canvas">
              <GiftBouquet3D
                design={design}
                cameraRequest={cameraRequest}
                zoomRequest={zoomRequest}
                autoRotate={autoRotate}
                onOrbitStart={handleOrbitStart}
              />
            </div>

            <div className="viewport-badges">
              <span className="view-badge glass-strong is-scan">
                <PixelIcon name="cube" size={14} /> {t('gift.scanBadge')}
              </span>
              <span className="view-badge glass-strong">
                <PixelIcon name="flower" size={14} /> {t(`size.${bouquet.bouquet_size}.name`)} · {t('studio.totalFlowers', { count: bouquet.flowers.length })}
              </span>
            </div>

            <div className="scene-controls glass-strong" role="toolbar" aria-label={t('studio.view')}>
              <button
                type="button"
                className={`scene-btn ${cameraMode === 'front' || cameraMode === 'home' ? 'is-active' : ''}`}
                onClick={() => requestCamera('front')}
              >
                <PixelIcon name="camera" size={15} />
                <span>{t('gift.viewDefault')}</span>
              </button>
              <button
                type="button"
                className={`scene-btn ${cameraMode === 'top' ? 'is-active' : ''}`}
                onClick={() => requestCamera('top')}
              >
                <PixelIcon name="top" size={15} />
                <span>{t('gift.viewTop')}</span>
              </button>
              <button type="button" className="scene-btn" onClick={handleReset} title={t('gift.resetView')}>
                <PixelIcon name="reset" size={15} />
                <span className="scene-btn-label">{t('gift.resetView')}</span>
              </button>
              <span className="control-divider" aria-hidden="true" />
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => handleZoom('out')} aria-label={t('gift.zoomOut')} title={t('gift.zoomOut')}>
                <PixelIcon name="minus" size={14} />
              </button>
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => handleZoom('in')} aria-label={t('gift.zoomIn')} title={t('gift.zoomIn')}>
                <PixelIcon name="plus" size={14} />
              </button>
              <span className="control-divider" aria-hidden="true" />
              <button
                type="button"
                className={`scene-btn ${autoRotate ? 'is-active' : ''}`}
                onClick={() => setAutoRotate((v) => !v)}
                aria-pressed={autoRotate}
                title={t('gift.autoRotate')}
              >
                <PixelIcon name={autoRotate ? 'pause' : 'play'} size={14} />
                <span className="scene-btn-label">{t('gift.autoRotate')}</span>
              </button>
            </div>

            <div className="viewport-hint glass-strong">
              <PixelIcon name="drag" size={13} />
              <span>{t('gift.hint')}</span>
            </div>
          </div>
        </section>

        <aside className="gift-side">
          <div className="gift-message-card glass-strong">
            <span className="message-pin" aria-hidden="true">
              <PixelIcon name="heart" size={16} />
            </span>
            <span className="message-kicker">
              <PixelIcon name="sparkle" size={13} /> {t('gift.messageTitle')}
            </span>
            <p className="gift-message-text">{bouquet.message || t('gift.defaultMessage')}</p>
            <div className="gift-message-meta">
              {occasionLabel && <span className="occasion-chip">{occasionLabel}</span>}
              <span className="gift-signed">{t('gift.signed')}</span>
            </div>
            <div className="message-card-deco" aria-hidden="true">
              <PixelSprite speciesId="peony" colorId="blush" style={{ width: 58, height: 77 }} />
              <PixelSprite speciesId="rose" colorId="red" style={{ width: 46, height: 61 }} />
              <PixelSprite speciesId="eucalyptus" colorId="silver" style={{ width: 46, height: 61 }} />
            </div>
          </div>

          <div className="gift-details glass">
            <h2>
              <PixelIcon name="flower" size={15} /> {t('gift.detailsTitle')}
            </h2>
            <dl className="gift-meta-grid">
              <div>
                <dt>{t('gift.size')}</dt>
                <dd>{t(`size.${bouquet.bouquet_size}.name`)}</dd>
              </div>
              <div>
                <dt>{t('gift.wrapping')}</dt>
                <dd>{t(`paper.${bouquet.wrapping_paper.type}`)}</dd>
              </div>
              <div>
                <dt>{t('gift.ribbon')}</dt>
                <dd>{t(`ribbon.${bouquet.ribbon.type}`)}</dd>
              </div>
              <div>
                <dt>{t('gift.created')}</dt>
                <dd>{formatDate(bouquet.created_at, lang)}</dd>
              </div>
            </dl>
            <div className="gift-flower-list">
              <h3>{t('gift.flowerList')}</h3>
              <div className="gift-flower-chips">
                {flowerSummary.map((item) => {
                  const flower = FLOWER_MAP[item.speciesId];
                  if (!flower) return null;
                  const color = getColor(item.colorId);
                  return (
                    <span key={`${item.speciesId}-${item.colorId}`} className="gift-flower-chip">
                      <i style={{ background: color.main }} />
                      {tx(flower.name)}
                      <b>×{item.count}</b>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <Link to="/studio" className="pixel-btn pixel-btn-primary pixel-btn-lg gift-cta">
            {t('gift.makeOwn')} <PixelIcon name="arrowRight" size={16} />
          </Link>
        </aside>
      </main>

      <footer className="gift-footer">
        <Logo />
        <span>{t('gift.backHome')}</span>
      </footer>
    </div>
  );
}

function GiftTopbar() {
  const { t } = useI18n();
  return (
    <header className="subpage-topbar glass">
      <Logo />
      <div className="subpage-topbar-right">
        <span className="subpage-badge gift-badge">
          <PixelIcon name="gift" size={13} /> {t('gift.kicker')}
        </span>
        <LanguageToggle />
        <Link to="/studio" className="pixel-btn pixel-btn-glass pixel-btn-sm subpage-back">
          <PixelIcon name="flower" size={13} /> {t('nav.start')}
        </Link>
      </div>
    </header>
  );
}
