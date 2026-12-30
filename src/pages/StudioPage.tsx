import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { SavedBouquet } from '../lib/types';
import { FLOWER_MAP, defaultColorId } from '../data/flowers';
import { SIZE_MAP } from '../data/options';
import { useI18n } from '../i18n/I18nContext';
import { useToast } from '../components/Toast';
import { useBouquetStudio } from '../hooks/useBouquetStudio';
import { LanguageToggle, Logo } from '../components/Brand';
import { PixelIcon } from '../components/PixelIcon';
import { FloatingPetals } from '../components/FloatingPetals';
import { FlowerLibrary } from '../components/studio/FlowerLibrary';
import { StudioCanvas } from '../components/studio/StudioCanvas';
import { RightPanel } from '../components/studio/RightPanel';
import { MessageModal } from '../components/studio/MessageModal';
import { GuideModal } from '../components/studio/GuideModal';
import { Preview3DModal } from '../components/studio/Preview3DModal';

type MobileTab = 'library' | 'canvas' | 'style';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function StudioPage() {
  const { t, tx } = useI18n();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const api = useBouquetStudio();
  const [zoom, setZoom] = useState(1);
  const [mobileTab, setMobileTab] = useState<MobileTab>('canvas');
  const [messageOpen, setMessageOpen] = useState(false);
  const [preview3dOpen, setPreview3dOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(() => {
    try {
      return sessionStorage.getItem('bloom-studio-guide-v1') !== '1';
    } catch {
      return true;
    }
  });
  const [chosenColors, setChosenColors] = useState<Record<string, string>>({});
  const [draggingSpecies, setDraggingSpecies] = useState<string | null>(null);
  const restoredToastShown = useRef(false);
  const queryHandled = useRef(false);

  // Restore-draft notice
  useEffect(() => {
    if (api.restoredDraft && !restoredToastShown.current) {
      restoredToastShown.current = true;
      toast(t('studio.toast.draftRestored'), 'info');
    }
  }, [api.restoredDraft, toast, t]);

  // Optional deep link: /studio?flower=rose adds that flower once.
  useEffect(() => {
    if (queryHandled.current) return;
    const flowerId = searchParams.get('flower');
    if (!flowerId) return;
    queryHandled.current = true;
    if (FLOWER_MAP[flowerId]) {
      const color = chosenColors[flowerId] ?? defaultColorId(flowerId);
      api.addFlower(flowerId, color);
      toast(t('studio.toast.added', { flower: tx(FLOWER_MAP[flowerId].name) }), 'success');
      setMobileTab('canvas');
    }
    navigate('/studio', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAdd = useCallback(
    (speciesId: string, colorId: string) => {
      const id = api.addFlower(speciesId, colorId);
      const flower = FLOWER_MAP[speciesId];
      if (id && flower) {
        toast(t('studio.toast.added', { flower: tx(flower.name) }), 'success');
      } else if (!id) {
        toast(t('studio.toast.maxLayers'), 'info');
      }
    },
    [api, toast, t, tx],
  );

  const handleChooseColor = useCallback((speciesId: string, colorId: string) => {
    setChosenColors((prev) => ({ ...prev, [speciesId]: colorId }));
  }, []);

  const handleDropSpecies = useCallback(
    (speciesId: string, logicalX: number, logicalY: number) => {
      const flower = FLOWER_MAP[speciesId];
      if (!flower) return;
      const dx = logicalX - 450;
      const baseX = clamp(450 + dx * 0.3, 365, 535);
      const rotation = clamp(dx / 9, -46, 46);
      const baseY = clamp(logicalY + 150, 650, 760);
      const color = chosenColors[speciesId] ?? defaultColorId(speciesId);
      const id = api.addFlower(speciesId, color, { x: baseX, y: baseY, rotation, scale: flower.defaultScale });
      setDraggingSpecies(null);
      if (id) toast(t('studio.toast.added', { flower: tx(flower.name) }), 'success');
      else toast(t('studio.toast.maxLayers'), 'info');
    },
    [api, chosenColors, toast, t, tx],
  );

  const handleUndo = useCallback(() => {
    if (!api.canUndo) return;
    api.undo();
    toast(t('studio.toast.undo'), 'info');
  }, [api, toast, t]);

  const handleRedo = useCallback(() => {
    if (!api.canRedo) return;
    api.redo();
    toast(t('studio.toast.redo'), 'info');
  }, [api, toast, t]);

  // Keyboard shortcuts for the studio
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (messageOpen || guideOpen || preview3dOpen) return;
      const target = e.target as HTMLElement | null;
      const typing =
        !!target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
      if (typing) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      const selected = api.selectedFlower;
      if (!selected) return;
      const step = e.shiftKey ? 24 : 8;
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          api.updateFlower(selected.id, { x: clamp(selected.x - step, 16, 884) });
          break;
        case 'ArrowRight':
          e.preventDefault();
          api.updateFlower(selected.id, { x: clamp(selected.x + step, 16, 884) });
          break;
        case 'ArrowUp':
          e.preventDefault();
          api.updateFlower(selected.id, { y: clamp(selected.y - step, 80, 884) });
          break;
        case 'ArrowDown':
          e.preventDefault();
          api.updateFlower(selected.id, { y: clamp(selected.y + step, 80, 884) });
          break;
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          api.removeFlower(selected.id);
          toast(t('studio.toast.removed'), 'info');
          break;
        case '[':
          api.updateFlower(selected.id, { rotation: clamp(selected.rotation - 5, -90, 90) });
          break;
        case ']':
          api.updateFlower(selected.id, { rotation: clamp(selected.rotation + 5, -90, 90) });
          break;
        case '+':
        case '=':
          api.updateFlower(selected.id, { scale: clamp(Number((selected.scale + 0.06).toFixed(2)), 0.5, 2.4) });
          break;
        case '-':
        case '_':
          api.updateFlower(selected.id, { scale: clamp(Number((selected.scale - 0.06).toFixed(2)), 0.5, 2.4) });
          break;
        case 'Escape':
          api.setSelectedId(null);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [api, messageOpen, guideOpen, preview3dOpen, handleUndo, handleRedo, toast, t]);

  const handleSaved = useCallback(
    (bouquet: SavedBouquet) => {
      setMessageOpen(false);
      navigate(`/result/${bouquet.bouquet_id}`, { state: { bouquet } });
    },
    [navigate],
  );

  const closeGuide = useCallback(() => {
    setGuideOpen(false);
    try {
      sessionStorage.setItem('bloom-studio-guide-v1', '1');
    } catch {
      /* ignore */
    }
  }, []);

  const count = api.design.flowers.length;
  const sizeName = t(`size.${api.design.size}.name`);
  const canBloom = count > 0;

  return (
    <div className="page studio-page">
      <FloatingPetals count={10} className="studio-petals" />

      <header className="studio-topbar glass">
        <div className="studio-topbar-left">
          <Logo />
          <span className="topbar-divider" aria-hidden="true" />
          <div className="studio-heading">
            <strong>{t('studio.title')}</strong>
            <span>{t('studio.subtitle')}</span>
          </div>
        </div>

        <div className="studio-topbar-center">
          <span className="topbar-pill">
            <PixelIcon name="flower" size={13} /> {sizeName}
          </span>
          <span className={`topbar-pill ${count === 0 ? 'is-empty' : ''}`}>
            {count === 0 ? t('studio.noFlowers') : t('studio.totalFlowers', { count })}
          </span>
        </div>

        <div className="studio-topbar-actions">
          <div className="history-controls">
            <button
              type="button"
              className="icon-btn glass-chip"
              onClick={handleUndo}
              disabled={!api.canUndo}
              aria-label={t('studio.undo')}
              title={`${t('studio.undo')} (⌘/Ctrl+Z)`}
            >
              <PixelIcon name="undo" size={17} />
            </button>
            <button
              type="button"
              className="icon-btn glass-chip"
              onClick={handleRedo}
              disabled={!api.canRedo}
              aria-label={t('studio.redo')}
              title={`${t('studio.redo')} (⇧⌘/Ctrl+Shift+Z)`}
            >
              <PixelIcon name="redo" size={17} />
            </button>
          </div>
          <button
            type="button"
            className="glass-chip studio-tool-btn studio-preview-btn"
            onClick={() => setPreview3dOpen(true)}
            aria-label={t('studio.preview3d')}
            title={t('studio.preview3d')}
          >
            <PixelIcon name="cube" size={16} />
            <span className="studio-tool-label">{t('studio.preview3d')}</span>
          </button>
          <button
            type="button"
            className="glass-chip studio-tool-btn studio-guide-btn"
            onClick={() => setGuideOpen(true)}
            aria-label={t('studio.guide')}
            title={t('studio.guide')}
          >
            <PixelIcon name="help" size={16} />
            <span className="studio-tool-label">{t('studio.guide')}</span>
          </button>
          <LanguageToggle />
          <button
            type="button"
            className="pixel-btn pixel-btn-primary studio-finish-btn"
            onClick={() => setMessageOpen(true)}
            disabled={!canBloom}
            title={canBloom ? t('studio.finishHint') : t('studio.needFlower')}
          >
            <span className="finish-label finish-label-full">{t('studio.finish')}</span>
            <span className="finish-label finish-label-short">{t('studio.finishShort')}</span>
            <PixelIcon name="arrowRight" size={15} />
          </button>
        </div>
      </header>

      <div className="mobile-tabs glass" role="tablist" aria-label={t('studio.title')}>
        {(['library', 'canvas', 'style'] as MobileTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab}
            className={`mobile-tab ${mobileTab === tab ? 'is-active' : ''}`}
            onClick={() => setMobileTab(tab)}
          >
            <PixelIcon name={tab === 'library' ? 'flower' : tab === 'canvas' ? 'heart' : 'gift'} size={14} />
            {t(`studio.mobile.${tab}`)}
            {tab === 'style' && <span className="mobile-tab-count">{count}</span>}
          </button>
        ))}
      </div>

      <main className="studio-grid">
        <div className={`studio-col library-col ${mobileTab === 'library' ? 'is-mobile-active' : ''}`}>
          <FlowerLibrary
            chosenColors={chosenColors}
            onChooseColor={handleChooseColor}
            onAdd={handleAdd}
            onDragStartSpecies={(id) => setDraggingSpecies(id)}
            onDragEndSpecies={() => setDraggingSpecies(null)}
          />
        </div>

        <div className={`studio-col canvas-col ${mobileTab === 'canvas' ? 'is-mobile-active' : ''}`}>
          <StudioCanvas
            api={api}
            zoom={zoom}
            onZoomChange={setZoom}
            draggingSpecies={draggingSpecies ? tx(FLOWER_MAP[draggingSpecies]?.name ?? { en: draggingSpecies, zh: draggingSpecies }) : null}
            onDropSpecies={handleDropSpecies}
          />
        </div>

        <div className={`studio-col right-col ${mobileTab === 'style' ? 'is-mobile-active' : ''}`}>
          <RightPanel api={api} />
        </div>
      </main>

      <MessageModal open={messageOpen} design={api.design} onClose={() => setMessageOpen(false)} onSaved={handleSaved} />
      <Preview3DModal open={preview3dOpen} design={api.design} onClose={() => setPreview3dOpen(false)} />
      <GuideModal open={guideOpen} onClose={closeGuide} />
    </div>
  );
}
