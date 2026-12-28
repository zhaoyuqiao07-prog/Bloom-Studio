import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Language, LocalizedText } from '../lib/types';
import { dictionaries } from './translations';

const STORAGE_KEY = 'bloom-studio-lang';

interface I18nValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  has: (key: string) => boolean;
  tx: (text: LocalizedText) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function readStoredLang(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'zh' || stored === 'en') return stored;
  } catch {
    /* ignore */
  }
  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => readStoredLang());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  const setLang = useCallback((next: Language) => setLangState(next), []);
  const toggleLang = useCallback(() => setLangState((prev) => (prev === 'en' ? 'zh' : 'en')), []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let template = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          template = template.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return template;
    },
    [lang],
  );

  const tx = useCallback((text: LocalizedText) => text[lang] ?? text.en, [lang]);

  const has = useCallback((key: string) => Boolean(dictionaries[lang][key]), [lang]);

  const value = useMemo<I18nValue>(() => ({ lang, setLang, toggleLang, t, has, tx }), [lang, setLang, toggleLang, t, has, tx]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
