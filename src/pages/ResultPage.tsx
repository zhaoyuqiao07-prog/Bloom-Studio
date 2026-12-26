import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import type { SavedBouquet } from '../lib/types';
import { ApiError, fetchBouquet } from '../lib/api';
import { STATIC_MODE } from '../lib/selfContained';
import { generateQrMatrix, makeFlatQrDataUrl, validateQrMatrix } from '../lib/qr';
import { useI18n } from '../i18n/I18nContext';
import { useToast } from '../components/Toast';
import { LanguageToggle, Logo } from '../components/Brand';
import { PixelIcon } from '../components/PixelIcon';
import { FloatingPetals } from '../components/FloatingPetals';
import { QrSculpture, type CameraRequest, type ZoomRequest } from '../components/three/QrSculpture';
import { copyText } from '../lib/clipboard';

type CameraMode = 'top' | '3d' | 'free';

function formatDate(iso: string, lang: 'en' | 'zh'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ResultPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { t, lang } = useI18n();
  const { toast } = useToast();
  const initial = (location.state as { bouquet?: SavedBouquet } | null)?.bouquet;
  const [bouquet, setBouquet] = useState<SavedBouquet | null>(initial && initial.bouquet_id === id ? initial : null);
  const [loading, setLoading] = useState(!(initial && initial.bouquet_id === id));
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('top');
  const [cameraRequest, setCameraRequest] = useState<CameraRequest>({ mode: 'top', nonce: 0 });
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest>({ type: 'reset', nonce: 0 });
  const [spin, setSpin] = useState(false);
  const [flatQr, setFlatQr] = useState<string>('');
  const [lanGiftUrl, setLanGiftUrl] = useState<string>('');
  const [lanFlatQr, setLanFlatQr] = useState<string>('');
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

  const matrix = useMemo(() => (bouquet ? generateQrMatrix(bouquet.share_url, 'M') : null), [bouquet]);
  const validation = useMemo(() => (matrix ? validateQrMatrix(matrix) : null), [matrix]);

  useEffect(() => {
    let alive = true;
    if (!bouquet) return;
    makeFlatQrDataUrl(bouquet.share_url, 720)
      .then((url) => {
        if (alive) setFlatQr(url);
      })
      .catch(() => {
        if (alive) setFlatQr('');
      });
    return () => {
      alive = false;
    };
  }, [bouquet]);

  // When the share URL points to localhost, offer a LAN-reachable QR so a phone
  // on the same Wi-Fi can scan it without configuring PUBLIC_BASE_URL.
  useEffect(() => {
    let alive = true;
    setLanGiftUrl('');
    setLanFlatQr('');
    if (STATIC_MODE || !bouquet || !/localhost|127\.0\.0\.1|0\.0\.0\.0/.test(bouquet.share_url)) return;
    (async () => {
      try {
        const res = await fetch('/api/network');
        if (!res.ok) return;
        const data = (await res.json()) as { lanUrls?: string[] };
        const lan = data.lanUrls?.find((u) => typeof u === 'string' && u.startsWith('http://'));
        if (!lan || !alive) return;
        const url = `${lan}/gift/${bouquet.bouquet_id}`;
        setLanGiftUrl(url);
        const qr = await makeFlatQrDataUrl(url, 360);
        if (alive) setLanFlatQr(qr);
      } catch {
        /* LAN detection is best-effort */
      }
    })();
    return () => {
      alive = false;
    };
  }, [bouquet]);

  const requestCamera = useCallback((mode: 'top' | '3d') => {
    reqCounter.current += 1;
    setCameraRequest({ mode, nonce: reqCounter.current });
    setCameraMode(mode);
    setSpin(false);
  }, []);

  const handleReset = useCallback(() => {
    reqCounter.current += 1;
    zoomCounter.current += 1;
    setCameraRequest({ mode: 'top', nonce: reqCounter.current });
    setZoomRequest({ type: 'reset', nonce: zoomCounter.current });
    setCameraMode('top');
    setSpin(false);
  }, []);

  const handleZoom = useCallback((type: 'in' | 'out') => {
    zoomCounter.current += 1;
    setZoomRequest({ type, nonce: zoomCounter.current });
  }, []);

  const handleOrbitStart = useCallback(() => {
    setCameraMode((prev) => (prev === 'top' ? 'free' : prev));
    setSpin(false);
  }, []);

  const handleCopy = async () => {
    if (!bouquet) return;
    const ok = await copyText(bouquet.share_url);
    if (ok) toast(t('result.linkCopied'), 'success');
    else toast(t('error.generic'), 'error');
  };

  const handleCopyLan = async () => {
    if (!lanGiftUrl) return;
    const ok = await copyText(lanGiftUrl);
    if (ok) toast(t('result.lanLinkCopied'), 'success');
    else toast(t('error.generic'), 'error');
  };

  if (loading && !bouquet) {
    return (
      <div className="page result-page">
        <ResultTopbar />
        <div className="center-state glass">
          <span className="spinner spinner-lg" />
          <p>{t('result.loading')}</p>
        </div>
      </div>
    );
  }

  if (notFound || (!bouquet && !loading)) {
    return (
      <div className="page result-page">
        <ResultTopbar />
        <div className="center-state glass">
          <span className="center-state-icon">
            <PixelIcon name="flower" size={34} />
          </span>
          <h1>{t('result.notFound')}</h1>
          <p>{t('result.notFoundDesc')}</p>
          <Link to="/studio" className="pixel-btn pixel-btn-primary">
            {t('result.openStudio')} <PixelIcon name="arrowRight" size={14} />
          </Link>
        </div>
      </div>
    );
  }

  if (error || !bouquet || !matrix) {
    return (
      <div className="page result-page">
        <ResultTopbar />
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

  const localUrl = !STATIC_MODE && /localhost|127\.0\.0\.1|0\.0\.0\.0/.test(bouquet.share_url);
  const modeLabel = cameraMode === 'top' ? t('result.scanBadge') : cameraMode === '3d' ? t('result.freeBadge') : `${t('studio.view.side')} · ${t('result.freeBadge')}`;

  return (
    <div className="page result-page">
      <FloatingPetals count={12} className="result-petals" />
      <ResultTopbar />

      <main className="result-layout">
        <section className={`result-viewport glass ${cameraMode === 'top' ? 'is-scan-mode' : ''}`} aria-label={t('aria.qrScene')}>
          <div className="result-canvas">
            <QrSculpture
              matrix={matrix}
              cameraRequest={cameraRequest}
              zoomRequest={zoomRequest}
              spin={spin && cameraMode !== 'top'}
              onOrbitStart={handleOrbitStart}
              scanMode={cameraMode === 'top'}
              design={{
                size: bouquet.bouquet_size,
                flowers: bouquet.flowers,
                paper: bouquet.wrapping_paper,
                ribbon: bouquet.ribbon,
                bloomsOverPaper: bouquet.blooms_over_paper === true,
              }}
            />
          </div>

          <div className="viewport-badges">
            <span className={`view-badge glass-strong ${cameraMode === 'top' ? 'is-scan' : ''}`}>
              <PixelIcon name={cameraMode === 'top' ? 'top' : 'cube'} size={14} />
              {modeLabel}
            </span>
            <span className={`verify-badge glass-strong ${validation?.valid ? 'is-ok' : 'is-bad'}`}>
              <PixelIcon name={validation?.valid ? 'check' : 'info'} size={14} />
              {validation?.valid ? t('result.verified') : t('result.invalid')}
            </span>
          </div>

          <div className="scene-controls glass-strong" role="toolbar" aria-label={t('studio.view')}>
            <button
              type="button"
              className={`scene-btn ${cameraMode === 'top' ? 'is-active' : ''}`}
              onClick={() => requestCamera('top')}
              title={t('result.viewTop')}
            >
              <PixelIcon name="top" size={15} />
              <span>{t('studio.view.top')}</span>
            </button>
            <button
              type="button"
              className={`scene-btn ${cameraMode === '3d' ? 'is-active' : ''}`}
              onClick={() => requestCamera('3d')}
              title={t('result.view3d')}
            >
              <PixelIcon name="cube" size={15} />
              <span>3D</span>
            </button>
            <button type="button" className="scene-btn" onClick={handleReset} title={t('result.resetView')}>
              <PixelIcon name="reset" size={15} />
              <span className="scene-btn-label">{t('result.resetView')}</span>
            </button>
            <span className="control-divider" aria-hidden="true" />
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => handleZoom('out')} aria-label={t('result.zoomOut')} title={t('result.zoomOut')}>
              <PixelIcon name="minus" size={14} />
            </button>
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => handleZoom('in')} aria-label={t('result.zoomIn')} title={t('result.zoomIn')}>
              <PixelIcon name="plus" size={14} />
            </button>
            <span className="control-divider" aria-hidden="true" />
            <button
              type="button"
              className={`scene-btn scene-btn-icon ${spin ? 'is-active' : ''}`}
              onClick={() => setSpin((v) => !v)}
              disabled={cameraMode === 'top'}
              title={cameraMode === 'top' ? t('result.scanHint') : t('result.dragHint')}
              aria-pressed={spin}
            >
              <PixelIcon name={spin ? 'pause' : 'play'} size={14} />
            </button>
          </div>

          <div className="viewport-hint glass-strong">
            <PixelIcon name="info" size={13} />
            <span>{t('result.scanHint')}</span>
          </div>
        </section>

        <aside className="result-side glass">
          <div className="result-head">
            <span className="section-kicker">
              <PixelIcon name="sparkle" size={13} /> {t('result.kicker')}
            </span>
            <h1>{t('result.title')}</h1>
            <p>{t('result.sub')}</p>
          </div>

          <div className={`verify-card ${validation?.valid ? 'is-ok' : 'is-bad'}`}>
            <span className="verify-card-icon">
              <PixelIcon name={validation?.valid ? 'check' : 'info'} size={18} />
            </span>
            <div>
              <strong>{validation?.valid ? t('result.verified') : t('result.invalid')}</strong>
              <span>{validation?.valid ? t('result.verifiedNote') : t('result.invalid')}</span>
              <small>{t('result.meta', { version: matrix.version, ecc: matrix.errorCorrectionLevel, size: matrix.size })}</small>
            </div>
          </div>

          <div className="side-card">
            <h2 className="side-card-title">
              <PixelIcon name="link" size={14} /> {t('result.shareTitle')}
            </h2>
            <div className="share-url-row">
              <code className="share-url" title={bouquet.share_url}>
                {bouquet.share_url}
              </code>
              <button type="button" className="icon-btn glass-chip" onClick={handleCopy} aria-label={t('result.copyLink')} title={t('result.copyLink')}>
                <PixelIcon name="copy" size={15} />
              </button>
            </div>
            {localUrl && (
              <p className="local-note">
                <PixelIcon name="info" size={13} /> {t('result.localNote')}
              </p>
            )}
            {localUrl && lanGiftUrl && (
              <div className="lan-scan-card">
                <div className="lan-scan-head">
                  <PixelIcon name="camera" size={14} />
                  <strong>{t('result.lanTitle')}</strong>
                </div>
                <p className="lan-scan-hint">{t('result.lanHint')}</p>
                <div className="lan-scan-row">
                  {lanFlatQr && <img src={lanFlatQr} alt={t('result.lanTitle')} className="lan-scan-qr" />}
                  <div className="lan-scan-link">
                    <code title={lanGiftUrl}>{lanGiftUrl}</code>
                    <button
                      type="button"
                      className="icon-btn glass-chip"
                      onClick={handleCopyLan}
                      aria-label={t('result.copyLanLink')}
                      title={t('result.copyLanLink')}
                    >
                      <PixelIcon name="copy" size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div className="share-actions">
              <Link to={`/gift/${bouquet.bouquet_id}`} target="_blank" rel="noreferrer" className="pixel-btn pixel-btn-primary">
                <PixelIcon name="gift" size={14} /> {t('result.openGift')}
              </Link>
              {flatQr && (
                <a href={flatQr} download={`bloom-studio-qr-${bouquet.bouquet_id}.png`} className="pixel-btn pixel-btn-glass">
                  <PixelIcon name="download" size={14} /> {t('result.downloadQr')}
                </a>
              )}
            </div>
          </div>

          <div className="side-card flat-qr-card">
            <h2 className="side-card-title">
              <PixelIcon name="top" size={14} /> {t('result.flatTitle')}
            </h2>
            <div className="flat-qr-row">
              {flatQr ? (
                <img src={flatQr} alt={t('result.flatTitle')} className="flat-qr-img" width={148} height={148} />
              ) : (
                <div className="flat-qr-placeholder">
                  <span className="spinner" />
                </div>
              )}
              <div className="flat-qr-text">
                <p>{t('result.flatDesc')}</p>
                <span className="flat-qr-note">
                  <PixelIcon name="check" size={12} /> {t('result.verifiedNote')}
                </span>
              </div>
            </div>
          </div>

          <div className="side-card">
            <h2 className="side-card-title">
              <PixelIcon name="flower" size={14} /> {t('result.details')}
            </h2>
            <dl className="details-grid">
              <div>
                <dt>{t('result.bouquetId')}</dt>
                <dd className="mono">{bouquet.bouquet_id}</dd>
              </div>
              <div>
                <dt>{t('result.createdAt')}</dt>
                <dd>{formatDate(bouquet.created_at, lang)}</dd>
              </div>
              <div>
                <dt>{t('result.stems')}</dt>
                <dd>{t('studio.totalFlowers', { count: bouquet.flowers.length })}</dd>
              </div>
              <div>
                <dt>{t('result.size')}</dt>
                <dd>{t(`size.${bouquet.bouquet_size}.name`)}</dd>
              </div>
              <div>
                <dt>{t('result.wrapping')}</dt>
                <dd>{t(`paper.${bouquet.wrapping_paper.type}`)}</dd>
              </div>
              <div>
                <dt>{t('result.ribbon')}</dt>
                <dd>{t(`ribbon.${bouquet.ribbon.type}`)}</dd>
              </div>
              <div>
                <dt>{t('result.messageBy')}</dt>
                <dd>
                  {bouquet.message_provider === 'deepseek'
                    ? t('message.providerDeepseek')
                    : bouquet.message_provider === 'local'
                      ? t('message.providerLocal')
                      : t('message.providerUser')}
                </dd>
              </div>
            </dl>
          </div>

          <div className="side-card construction-card">
            <h2 className="side-card-title">
              <PixelIcon name="cube" size={14} /> {t('result.construction')}
            </h2>
            <p>{t('result.constructionText')}</p>
            <div className="construction-stats">
              <span>{t('result.meta', { version: matrix.version, ecc: matrix.errorCorrectionLevel, size: matrix.size })}</span>
            </div>
          </div>

          <div className="side-footer">
            <span className="drag-hint">
              <PixelIcon name="drag" size={12} /> {t('result.dragHint')}
            </span>
            <Link to="/studio" className="text-link">
              <PixelIcon name="arrowLeft" size={13} /> {t('result.openStudio')}
            </Link>
          </div>
        </aside>
      </main>
    </div>
  );
}

function ResultTopbar() {
  const { t } = useI18n();
  return (
    <header className="subpage-topbar glass">
      <Logo />
      <div className="subpage-topbar-right">
        <span className="subpage-badge">
          <PixelIcon name="cube" size={13} /> {t('result.kicker')}
        </span>
        <LanguageToggle />
        <Link to="/studio" className="pixel-btn pixel-btn-glass pixel-btn-sm subpage-back">
          <PixelIcon name="arrowLeft" size={13} /> {t('result.backStudio')}
        </Link>
      </div>
    </header>
  );
}
