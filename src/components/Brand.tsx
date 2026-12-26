import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" shapeRendering="crispEdges" className="logo-mark">
      <rect x="6" y="1" width="4" height="4" fill="#EAC8D5" />
      <rect x="1" y="6" width="4" height="4" fill="#C8BCEB" />
      <rect x="11" y="6" width="4" height="4" fill="#C8BCEB" />
      <rect x="6" y="11" width="4" height="4" fill="#EAC8D5" />
      <rect x="5" y="5" width="6" height="6" fill="#FFFDF9" />
      <rect x="7" y="7" width="2" height="2" fill="#F7D46E" />
      <rect x="6" y="5" width="4" height="1" fill="#F0A6C0" />
      <rect x="6" y="10" width="4" height="1" fill="#E7A3B5" />
      <rect x="5" y="6" width="1" height="4" fill="#B7D3C0" />
      <rect x="10" y="6" width="1" height="4" fill="#A8B8D7" />
      <rect x="12" y="12" width="2" height="2" fill="#B7D3C0" />
      <rect x="13" y="13" width="2" height="2" fill="#7BA888" />
    </svg>
  );
}

export function Logo({ onClick }: { onClick?: () => void }) {
  const { t } = useI18n();
  return (
    <Link to="/" className="brand-logo" aria-label={t('aria.logo')} onClick={onClick}>
      <span className="brand-logo-mark">
        <LogoMark />
      </span>
      <span className="brand-logo-text">
        <span className="brand-logo-name">BLOOM</span>
        <span className="brand-logo-sub">STUDIO</span>
      </span>
    </Link>
  );
}

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={`lang-toggle ${className}`} role="group" aria-label={t('aria.language')}>
      <button
        type="button"
        className={`lang-btn ${lang === 'en' ? 'is-active' : ''}`}
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
      >
        EN
      </button>
      <span className="lang-divider" aria-hidden="true" />
      <button
        type="button"
        className={`lang-btn ${lang === 'zh' ? 'is-active' : ''}`}
        onClick={() => setLang('zh')}
        aria-pressed={lang === 'zh'}
      >
        中文
      </button>
    </div>
  );
}
