import { useEffect } from 'react';
import { BrowserRouter, HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { STATIC_MODE } from './lib/selfContained';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { ToastProvider } from './components/Toast';
import { PixelIcon } from './components/PixelIcon';
import { HomePage } from './pages/HomePage';
import { StudioPage } from './pages/StudioPage';
import { ResultPage } from './pages/ResultPage';
import { GiftPage } from './pages/GiftPage';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const id = hash.slice(1);
      const timer = window.setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, hash]);
  return null;
}

function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="page notfound-page">
      <div className="center-state glass">
        <span className="center-state-icon">
          <PixelIcon name="flower" size={36} />
        </span>
        <span className="section-kicker">404</span>
        <h1>{t('notfound.title')}</h1>
        <p>{t('notfound.desc')}</p>
        <Link to="/" className="pixel-btn pixel-btn-primary">
          {t('notfound.cta')} <PixelIcon name="arrowRight" size={14} />
        </Link>
      </div>
    </div>
  );
}

const Router = STATIC_MODE ? HashRouter : BrowserRouter;

export default function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <Router>
          <ScrollManager />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/studio" element={<StudioPage />} />
            <Route path="/result/:id" element={<ResultPage />} />
            <Route path="/gift/:id" element={<GiftPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Router>
      </ToastProvider>
    </I18nProvider>
  );
}
