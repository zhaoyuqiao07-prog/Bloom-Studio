import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useI18n } from '../i18n/I18nContext';
import { SiteFooter, SiteHeader } from '../components/SiteHeader';
import { FloatingPetals } from '../components/FloatingPetals';
import { PixelIcon, type IconName } from '../components/PixelIcon';
import { ScaledStage } from '../components/ScaledStage';
import { BouquetArtwork } from '../components/BouquetArtwork';
import { PixelSprite } from '../components/PixelSprite';
import { QrPixelPreview } from '../components/QrPixelPreview';
import { createStarterDesign } from '../data/options';
import { FLOWER_MAP } from '../data/flowers';
import { defaultColorId } from '../data/flowers';
import { STATIC_MODE } from '../lib/selfContained';

const GALLERY_IDS = ['rose', 'peony', 'tulip', 'sunflower', 'hydrangea', 'dahlia', 'orchid', 'delphinium', 'anemone', 'babysbreath', 'eucalyptus', 'fern'];

export function HomePage() {
  const { t, tx, lang } = useI18n();
  const starter = useMemo(() => createStarterDesign(), []);
  const qrPayload = useMemo(
    () => (STATIC_MODE ? `${window.location.origin}/#/studio` : `${window.location.origin}/studio`),
    [],
  );

  const features: { icon: IconName; title: string; desc: string; tone: string }[] = [
    { icon: 'flower', title: t('home.feature1Title'), desc: t('home.feature1Desc'), tone: 'blush' },
    { icon: 'gift', title: t('home.feature2Title'), desc: t('home.feature2Desc'), tone: 'sage' },
    { icon: 'cube', title: t('home.feature3Title'), desc: t('home.feature3Desc'), tone: 'lavender' },
  ];

  const steps: { n: string; icon: IconName; title: string; desc: string }[] = [
    { n: '01', icon: 'flower', title: t('home.step1Title'), desc: t('home.step1Desc') },
    { n: '02', icon: 'gift', title: t('home.step2Title'), desc: t('home.step2Desc') },
    { n: '03', icon: 'cube', title: t('home.step3Title'), desc: t('home.step3Desc') },
  ];

  return (
    <div className="page home-page">
      <FloatingPetals count={18} className="page-petals" />
      <SiteHeader />

      <main className="home-main">
        {/* ---------------- HERO ---------------- */}
        <section className="hero">
          <div className="hero-copy">
            <motion.div
              className="eyebrow glass-chip"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
            >
              <span className="eyebrow-icon">
                <PixelIcon name="flower" size={14} />
              </span>
              {t('home.badge')}
            </motion.div>
            <motion.h1
              className="hero-title"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06 }}
            >
              <span className="hero-title-line">{t('home.titleA')}</span>
              <span className="hero-title-line hero-title-accent">
                {t('home.titleB')}
                <span className="title-underline" aria-hidden="true" />
              </span>
            </motion.h1>
            <motion.p
              className="hero-sub"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.14 }}
            >
              {t('home.sub')}
            </motion.p>
            <motion.div
              className="hero-actions"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
            >
              <Link to="/studio" className="pixel-btn pixel-btn-primary pixel-btn-lg">
                {t('home.ctaPrimary')}
                <PixelIcon name="arrowRight" size={16} />
              </Link>
              <a href="#how" className="pixel-btn pixel-btn-glass pixel-btn-lg">
                {t('home.ctaSecondary')}
              </a>
            </motion.div>
            <motion.div
              className="hero-stats"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.32 }}
            >
              {[t('home.stat1'), t('home.stat2'), t('home.stat3')].map((stat, i) => (
                <span key={stat} className="hero-stat">
                  <span className={`stat-dot dot-${i}`} aria-hidden="true" />
                  {stat}
                </span>
              ))}
            </motion.div>
          </div>

          <motion.div
            className="hero-visual"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="hero-blob hero-blob-a" aria-hidden="true" />
            <div className="hero-blob hero-blob-b" aria-hidden="true" />
            <div className="hero-card glass">
              <div className="hero-card-head">
                <span className="live-pill">
                  <span className="live-dot" />
                  {t('home.heroCardLabel')}
                </span>
                <span className="pixel-window-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
              <div className="hero-stage-wrap">
                <ScaledStage className="hero-stage">
                  <BouquetArtwork design={starter} sizeScaleOverride={1.0} />
                </ScaledStage>
                <span className="hero-sparkle sp-1" aria-hidden="true" />
                <span className="hero-sparkle sp-2" aria-hidden="true" />
                <span className="hero-sparkle sp-3" aria-hidden="true" />
              </div>
              <div className="hero-tag glass-strong">
                <span className="hero-tag-icon">
                  <PixelIcon name="cube" size={20} />
                </span>
                <span className="hero-tag-text">
                  <strong>{t('home.heroScan')}</strong>
                  <small>{t('home.heroCaption')}</small>
                </span>
              </div>
            </div>
          </motion.div>
        </section>

        {/* ---------------- FEATURES ---------------- */}
        <section className="home-section features-section">
          <div className="section-head">
            <span className="section-kicker">
              <PixelIcon name="sparkle" size={14} /> {t('home.featuresKicker')}
            </span>
            <h2 className="section-title">{t('home.featuresTitle')}</h2>
            <p className="section-sub">{t('home.featuresSub')}</p>
          </div>
          <div className="features-grid">
            {features.map((f, i) => (
              <motion.article
                key={f.title}
                className="feature-card glass"
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-80px' }}
                transition={{ duration: 0.5, delay: i * 0.08 }}
              >
                <div className={`feature-icon tone-${f.tone}`}>
                  <PixelIcon name={f.icon} size={26} />
                </div>
                <span className="feature-num" aria-hidden="true">
                  0{i + 1}
                </span>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
                <span className={`feature-pixels tone-${f.tone}`} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </motion.article>
            ))}
          </div>
        </section>

        {/* ---------------- HOW IT WORKS ---------------- */}
        <section className="home-section how-section" id="how">
          <div className="section-head">
            <span className="section-kicker">
              <PixelIcon name="heart" size={14} /> {t('home.howKicker')}
            </span>
            <h2 className="section-title">{t('home.howTitle')}</h2>
          </div>
          <div className="steps-grid">
            {steps.map((s, i) => (
              <motion.div
                key={s.n}
                className="step-card glass"
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
              >
                <div className="step-top">
                  <span className="step-number">{s.n}</span>
                  <span className="step-icon">
                    <PixelIcon name={s.icon} size={24} />
                  </span>
                </div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ---------------- SCAN TO BLOOM ---------------- */}
        <section className="home-section scan-section" id="scan">
          <motion.div
            className="scan-copy"
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6 }}
          >
            <span className="section-kicker">
              <PixelIcon name="cube" size={14} /> {t('home.qrKicker')}
            </span>
            <h2 className="section-title">{t('home.qrTitle')}</h2>
            <p className="section-sub">{t('home.qrDesc')}</p>
            <ul className="scan-points">
              {[t('home.qrPoint1'), t('home.qrPoint2'), t('home.qrPoint3')].map((point) => (
                <li key={point}>
                  <span className="check-chip">
                    <PixelIcon name="check" size={13} />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
            <Link to="/studio" className="pixel-btn pixel-btn-primary pixel-btn-lg">
              {t('home.qrCta')}
              <PixelIcon name="arrowRight" size={16} />
            </Link>
          </motion.div>

          <motion.div
            className="scan-visual"
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, delay: 0.08 }}
          >
            <div className="scan-card glass">
              <div className="scan-card-head">
                <span className="live-pill">
                  <span className="live-dot" />
                  {t('home.qrDemo')}
                </span>
                <span className="scan-badge">
                  <PixelIcon name="cube" size={13} /> SCAN TO BLOOM
                </span>
              </div>
              <div className="scan-frame">
                <span className="scan-corner tl" aria-hidden="true" />
                <span className="scan-corner tr" aria-hidden="true" />
                <span className="scan-corner bl" aria-hidden="true" />
                <span className="scan-corner br" aria-hidden="true" />
                <span className="scan-beam" aria-hidden="true" />
                <QrPixelPreview payload={qrPayload} />
              </div>
              <div className="scan-caption">
                <PixelSprite speciesId="rose" colorId="red" style={{ width: 34, height: 45 }} />
                <PixelSprite speciesId="tulip" colorId="yellow" style={{ width: 34, height: 45 }} />
                <PixelSprite speciesId="eucalyptus" colorId="silver" style={{ width: 34, height: 45 }} />
                <span>{lang === 'zh' ? '深色模块 = 体素花砖，浅色模块 = 留白' : 'Dark modules = voxel flowers · light modules = open air'}</span>
              </div>
            </div>
            <div className="scan-float-tag glass-strong">
              <span className="scan-float-icon">
                <PixelIcon name="camera" size={18} />
              </span>
              <span>
                <strong>{t('result.verified')}</strong>
                <small>{t('result.verifiedNote')}</small>
              </span>
            </div>
          </motion.div>
        </section>

        {/* ---------------- FLOWER GALLERY ---------------- */}
        <section className="home-section gallery-section">
          <div className="section-head">
            <span className="section-kicker">
              <PixelIcon name="flower" size={14} /> {t('home.galleryKicker')}
            </span>
            <h2 className="section-title">{t('home.galleryTitle')}</h2>
            <p className="section-sub">{t('home.gallerySub')}</p>
          </div>
          <div className="gallery-grid">
            {GALLERY_IDS.map((id, i) => {
              const flower = FLOWER_MAP[id];
              if (!flower) return null;
              return (
                <motion.div
                  key={id}
                  className="gallery-card glass"
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.4, delay: (i % 6) * 0.05 }}
                >
                  <div className={`gallery-sprite g-${flower.category}`}>
                    <PixelSprite speciesId={id} colorId={defaultColorId(id)} alt={tx(flower.name)} style={{ width: 86, height: 114 }} />
                  </div>
                  <strong>{tx(flower.name)}</strong>
                  <span>{t(`studio.category.${flower.category}`)}</span>
                </motion.div>
              );
            })}
          </div>
          <div className="gallery-cta">
            <Link to="/studio" className="text-link">
              {t('home.ctaPrimary')} <PixelIcon name="arrowRight" size={14} />
            </Link>
          </div>
        </section>

        {/* ---------------- FINAL CTA ---------------- */}
        <section className="final-cta glass">
          <FloatingPetals count={8} className="final-petals" />
          <div className="final-cta-sprites" aria-hidden="true">
            <PixelSprite speciesId="peony" colorId="blush" style={{ width: 104, height: 138 }} />
            <PixelSprite speciesId="rose" colorId="red" style={{ width: 92, height: 122 }} />
            <PixelSprite speciesId="delphinium" colorId="blue" style={{ width: 92, height: 122 }} />
          </div>
          <div className="final-cta-copy">
            <span className="section-kicker">
              <PixelIcon name="sparkle" size={14} /> {t('home.brand.tagline')}
            </span>
            <h2 className="section-title">{lang === 'zh' ? '准备好送出一份会绽放的心意了吗？' : 'Ready to send something that blooms?'}</h2>
            <p className="section-sub">{t('home.heroCaption')}</p>
            <Link to="/studio" className="pixel-btn pixel-btn-primary pixel-btn-lg">
              {t('home.ctaPrimary')} <PixelIcon name="arrowRight" size={16} />
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
