import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { BouquetDesign, OccasionId, SavedBouquet, ToneId } from '../../lib/types';
import { MESSAGE_MAX, OCCASIONS, TONES } from '../../data/options';
import { useI18n } from '../../i18n/I18nContext';
import { createBouquet, generateMessageApi, ApiError } from '../../lib/api';
import { ScaledStage } from '../ScaledStage';
import { BouquetArtwork } from '../BouquetArtwork';
import { PixelIcon } from '../PixelIcon';

interface MessageModalProps {
  open: boolean;
  design: BouquetDesign;
  onClose: () => void;
  onSaved: (bouquet: SavedBouquet) => void;
}

type Tab = 'own' | 'ai';

export function MessageModal({ open, design, onClose, onSaved }: MessageModalProps) {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Tab>('own');
  const [message, setMessage] = useState('');
  const [occasion, setOccasion] = useState<OccasionId>('justbecause');
  const [tone, setTone] = useState<ToneId>('warm');
  const [provider, setProvider] = useState<'user' | 'deepseek' | 'local'>('user');
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const flowerSpecies = useMemo(() => Array.from(new Set(design.flowers.map((f) => f.speciesId))), [design.flowers]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => textareaRef.current?.focus(), 260);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      window.clearTimeout(timer);
    };
  }, [open, submitting, onClose]);

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await generateMessageApi({
        occasion,
        tone,
        language: lang,
        flowers: flowerSpecies,
        size: design.size,
      });
      setMessage(res.message.slice(0, MESSAGE_MAX));
      setProvider(res.provider);
    } catch {
      setError(t('message.aiError'));
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (design.flowers.length === 0) {
      setError(t('message.noFlowersError'));
      return;
    }
    const trimmed = message.trim();
    if (!trimmed) {
      setError(t('message.messageRequired'));
      return;
    }
    if (trimmed.length > MESSAGE_MAX) {
      setError(t('message.tooLong', { max: MESSAGE_MAX }));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await createBouquet({
        design,
        message: trimmed,
        language: lang,
        occasion,
        message_provider: provider,
      });
      onSaved(res.bouquet);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setError(err.message || t('message.bloomError'));
      } else {
        setError(t('message.bloomError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const count = design.flowers.length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onMouseDown={() => {
            if (!submitting) onClose();
          }}
        >
          <motion.div
            className="message-modal glass-strong"
            role="dialog"
            aria-modal="true"
            aria-labelledby="message-modal-title"
            initial={{ opacity: 0, y: 26, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header className="modal-head">
              <div>
                <span className="section-kicker">
                  <PixelIcon name="heart" size={13} /> {t('message.kicker')}
                </span>
                <h2 id="message-modal-title">{t('message.title')}</h2>
                <p>{t('message.sub')}</p>
              </div>
              <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label={t('aria.closeModal')} disabled={submitting}>
                <PixelIcon name="close" size={18} />
              </button>
            </header>

            <div className="modal-steps" aria-hidden="true">
              <span className="mstep is-done">
                <i><PixelIcon name="check" size={10} /></i> {t('message.stepArrange')}
              </span>
              <span className="mstep-line is-done" />
              <span className="mstep is-active">
                <i>2</i> {t('message.stepMessage')}
              </span>
              <span className="mstep-line" />
              <span className="mstep">
                <i>3</i> {t('message.stepBloom')}
              </span>
            </div>

            <div className="modal-body">
              <div className="modal-form">
                <div className="message-tabs" role="tablist" aria-label={t('message.label')}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'own'}
                    className={`message-tab ${tab === 'own' ? 'is-active' : ''}`}
                    onClick={() => {
                      setTab('own');
                      setError(null);
                    }}
                  >
                    <PixelIcon name="heart" size={14} /> {t('message.ownTab')}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'ai'}
                    className={`message-tab ${tab === 'ai' ? 'is-active' : ''}`}
                    onClick={() => {
                      setTab('ai');
                      setError(null);
                    }}
                  >
                    <PixelIcon name="sparkle" size={14} /> {t('message.aiTab')}
                  </button>
                </div>

                {tab === 'ai' && (
                  <div className="ai-panel">
                    <p className="field-note">{t('message.aiHint')}</p>
                    <div className="sub-label">{t('message.tone')}</div>
                    <div className="chip-grid tone-chips">
                      {TONES.map((tn) => (
                        <button
                          key={tn}
                          type="button"
                          className={`pick-chip ${tone === tn ? 'is-active' : ''}`}
                          onClick={() => setTone(tn)}
                          aria-pressed={tone === tn}
                        >
                          {t(`tone.${tn}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="sub-label">
                  {t('message.occasion')}
                  {tab === 'own' && <small> · {t('common.optional')}</small>}
                </div>
                <div className="chip-grid occasion-chips">
                  {OCCASIONS.map((oc) => (
                    <button
                      key={oc}
                      type="button"
                      className={`pick-chip ${occasion === oc ? 'is-active' : ''}`}
                      onClick={() => setOccasion(oc)}
                      aria-pressed={occasion === oc}
                    >
                      {t(`occasion.${oc}`)}
                    </button>
                  ))}
                </div>

                {tab === 'ai' && (
                  <div className="generate-row">
                    <button type="button" className="pixel-btn pixel-btn-secondary generate-btn" onClick={handleGenerate} disabled={generating || submitting}>
                      {generating ? (
                        <>
                          <span className="spinner" /> {t('message.generating')}
                        </>
                      ) : (
                        <>
                          <PixelIcon name="sparkle" size={15} /> {message && provider !== 'user' ? t('message.regenerate') : t('message.generate')}
                        </>
                      )}
                    </button>
                    {provider !== 'user' && !generating && (
                      <span className={`ai-provider-badge provider-${provider}`}>
                        {provider === 'deepseek' ? t('message.providerDeepseek') : t('message.providerLocal')}
                      </span>
                    )}
                  </div>
                )}

                {tab === 'ai' && provider !== 'user' && !generating && (
                  <div className={`ai-note ${provider === 'local' ? 'is-local' : ''}`}>
                    <PixelIcon name={provider === 'deepseek' ? 'check' : 'info'} size={13} />
                    <span>{provider === 'deepseek' ? t('message.aiNoteDeepseek') : t('message.aiNoteLocal')}</span>
                  </div>
                )}

                <div className="textarea-block">
                  <div className="control-label">
                    <label htmlFor="bouquet-message">{t('message.label')}</label>
                    <span className={`char-count ${message.length >= MESSAGE_MAX ? 'is-over' : ''}`}>
                      {t('message.charCount', { count: message.length, max: MESSAGE_MAX })}
                    </span>
                  </div>
                  <textarea
                    id="bouquet-message"
                    ref={textareaRef}
                    value={message}
                    maxLength={MESSAGE_MAX}
                    rows={5}
                    placeholder={t('message.placeholder')}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (error) setError(null);
                    }}
                  />
                </div>

                {error && (
                  <div className="form-error" role="alert">
                    <PixelIcon name="info" size={14} /> <span>{error}</span>
                  </div>
                )}
              </div>

              <div className="modal-preview">
                <div className="preview-head">
                  <span className="live-pill">
                    <span className="live-dot" /> {t('message.preview')}
                  </span>
                  <span className="preview-meta">
                    {t(`size.${design.size}.name`)} · {t('studio.totalFlowers', { count })}
                  </span>
                </div>
                <div className="preview-art glass">
                  <ScaledStage className="preview-stage">
                    <BouquetArtwork design={design} sizeScaleOverride={1.0} />
                  </ScaledStage>
                </div>
                <div className="preview-card glass-strong">
                  <span className="preview-card-occasion">{t(`occasion.${occasion}`)}</span>
                  <p className={`preview-card-message ${message.trim() ? '' : 'is-placeholder'}`}>
                    {message.trim() || t('message.placeholder')}
                  </p>
                  <span className="preview-card-sign">{t('message.previewSign')}</span>
                </div>
                <div className="preview-summary">
                  <span>{t(`paper.${design.paper.type}`)}</span>
                  {design.ribbon.type !== 'none' && (
                    <>
                      <span>·</span>
                      <span>{t(`ribbon.${design.ribbon.type}`)}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <footer className="modal-foot">
              <button type="button" className="pixel-btn pixel-btn-glass" onClick={onClose} disabled={submitting}>
                <PixelIcon name="arrowLeft" size={14} /> {t('message.backToStudio')}
              </button>
              <div className="modal-foot-right">
                <span className="foot-note">{t('message.stepBloom')} · {t('home.heroScan')}</span>
                <button type="button" className="pixel-btn pixel-btn-primary pixel-btn-lg" onClick={handleSubmit} disabled={submitting || generating}>
                  {submitting ? (
                    <>
                      <span className="spinner" /> {t('message.blooming')}
                    </>
                  ) : (
                    <>
                      {t('message.bloom')} <PixelIcon name="sparkle" size={16} />
                    </>
                  )}
                </button>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
