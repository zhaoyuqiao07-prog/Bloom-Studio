import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { LanguageToggle, Logo } from './Brand';
import { PixelIcon } from './PixelIcon';

/** Section links work identically under BrowserRouter (/#how) and HashRouter (#/#how). */
const HOW = { pathname: '/', hash: '#how' };
const SCAN = { pathname: '/', hash: '#scan' };

export function SiteHeader() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.hash]);

  return (
    <header className="site-header">
      <div className="site-header-inner glass">
        <Logo />
        <nav className="site-nav" aria-label={t('aria.mainNav')}>
          <Link to="/studio" className={`site-nav-link ${location.pathname === '/studio' ? 'is-active' : ''}`}>
            {t('nav.studio')}
          </Link>
          <Link to={HOW} className="site-nav-link">
            {t('nav.how')}
          </Link>
          <Link to={SCAN} className="site-nav-link">
            {t('nav.scan')}
          </Link>
        </nav>
        <div className="site-header-actions">
          <LanguageToggle />
          <Link to="/studio" className="pixel-btn pixel-btn-primary site-header-cta">
            {t('nav.start')}
            <PixelIcon name="arrowRight" size={14} />
          </Link>
          <button
            type="button"
            className="icon-btn site-menu-btn"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? t('aria.closeMenu') : t('aria.openMenu')}
            aria-expanded={open}
          >
            <PixelIcon name={open ? 'close' : 'menu'} size={20} />
          </button>
        </div>
      </div>
      {open && (
        <div className="mobile-menu glass">
          <Link to="/studio" className="mobile-menu-link" onClick={() => setOpen(false)}>
            <PixelIcon name="flower" size={16} /> {t('nav.studio')}
          </Link>
          <Link to={HOW} className="mobile-menu-link" onClick={() => setOpen(false)}>
            <PixelIcon name="sparkle" size={16} /> {t('nav.how')}
          </Link>
          <Link to={SCAN} className="mobile-menu-link" onClick={() => setOpen(false)}>
            <PixelIcon name="cube" size={16} /> {t('nav.scan')}
          </Link>
          <Link to="/studio" className="pixel-btn pixel-btn-primary mobile-menu-cta" onClick={() => setOpen(false)}>
            {t('nav.start')} <PixelIcon name="arrowRight" size={14} />
          </Link>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <div className="site-footer-inner glass">
        <div className="site-footer-brand">
          <Logo />
          <p>{t('home.footerNote')}</p>
        </div>
        <div className="site-footer-links">
          <Link to="/studio">{t('nav.studio')}</Link>
          <Link to={HOW}>{t('nav.how')}</Link>
          <Link to={SCAN}>{t('nav.scan')}</Link>
        </div>
        <p className="site-footer-copy">{t('home.footerRights')}</p>
      </div>
    </footer>
  );
}
