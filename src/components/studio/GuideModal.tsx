import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useI18n } from '../../i18n/I18nContext';
import { PixelIcon } from '../PixelIcon';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

interface GuideSection {
  title: string;
  icon: 'flower' | 'sparkle' | 'drag' | 'gift' | 'cube';
  lines: string[];
}

export function GuideModal({ open, onClose }: GuideModalProps) {
  const { t } = useI18n();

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

  const sections: GuideSection[] = [
    {
      title: t('studio.guide.sectionControls'),
      icon: 'flower',
      lines: [
        t('studio.guide.controlsIntro'),
        t('studio.guide.quickTopLeft'),
        t('studio.guide.quickRotate'),
        t('studio.guide.quickLayers'),
        t('studio.guide.quickBlooms'),
      ],
    },
    {
      title: t('studio.guide.sectionDesktop'),
      icon: 'sparkle',
      lines: [t('studio.guide.desktopMove'), t('studio.guide.desktopScale'), t('studio.guide.desktopRotate')],
    },
    {
      title: t('studio.guide.sectionTouch'),
      icon: 'drag',
      lines: [t('studio.guide.touchMove'), t('studio.guide.touchPinch')],
    },
    {
      title: t('studio.guide.sectionFlowers'),
      icon: 'flower',
      lines: [t('studio.guide.flowersBody')],
    },
    {
      title: t('studio.guide.sectionPaper'),
      icon: 'gift',
      lines: [t('studio.guide.paperBody')],
    },
    {
      title: t('studio.guide.sectionRibbon'),
      icon: 'gift',
      lines: [t('studio.guide.ribbonBody')],
    },
    {
      title: t('studio.guide.sectionPreview'),
      icon: 'cube',
      lines: [t('studio.guide.previewBody')],
    },
  ];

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
            className="guide-modal glass-strong"
            role="dialog"
            aria-modal="true"
            aria-labelledby="guide-modal-title"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header className="modal-head">
              <div>
                <span className="section-kicker">
                  <PixelIcon name="help" size={13} /> {t('studio.guide')}
                </span>
                <h2 id="guide-modal-title">{t('studio.guideTitle')}</h2>
                <p>{t('studio.guideSub')}</p>
              </div>
              <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label={t('common.close')}>
                <PixelIcon name="close" size={18} />
              </button>
            </header>

            <div className="guide-body">
              <div className="guide-sections">
                {sections.map((section, i) => (
                  <section className="guide-section" key={section.title}>
                    <h3 className="guide-section-title">
                      <span className="guide-section-icon">
                        <PixelIcon name={section.icon} size={14} />
                      </span>
                      {section.title}
                    </h3>
                    <ul className="guide-lines">
                      {section.lines.map((line, j) => (
                        <li key={j}>{line}</li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </div>

            <footer className="guide-foot">
              <span className="guide-foot-note">
                <PixelIcon name="info" size={13} /> {t('studio.guide.reopen')}
              </span>
              <button type="button" className="pixel-btn pixel-btn-primary pixel-btn-lg guide-start" onClick={onClose}>
                {t('studio.guideStart')} <PixelIcon name="arrowRight" size={15} />
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
