import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getCategoryLabel,
  getOrderStatusLabel,
  getStockBadgeLabel,
  readSavedLanguage,
  saveLanguage,
  TRANSLATIONS,
  type LanguageCode,
  type TranslationKey,
} from '../utils/i18n';

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (next: LanguageCode) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey) => string;
  categoryLabel: (category: string) => string;
  orderStatusLabel: (status: string) => string;
  stockLabel: (state: 'in_stock' | 'low_stock' | 'out_of_stock') => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key) => TRANSLATIONS.en[key],
  categoryLabel: (cat) => getCategoryLabel(cat, 'en'),
  orderStatusLabel: (st) => getOrderStatusLabel(st, 'en'),
  stockLabel: (st) => getStockBadgeLabel(st, 'en'),
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<LanguageCode>(() =>
    readSavedLanguage()
  );

  useEffect(() => {
    document.documentElement.lang = language === 'sw' ? 'sw' : 'en';
  }, [language]);

  const setLanguage = useCallback((next: LanguageCode) => {
    setLanguageState(next);
    saveLanguage(next);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const next: LanguageCode = prev === 'en' ? 'sw' : 'en';
      saveLanguage(next);
      return next;
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t: (key: TranslationKey) => TRANSLATIONS[language][key] || TRANSLATIONS.en[key],
      categoryLabel: (cat: string) => getCategoryLabel(cat, language),
      orderStatusLabel: (st: string) => getOrderStatusLabel(st, language),
      stockLabel: (st: 'in_stock' | 'low_stock' | 'out_of_stock') =>
        getStockBadgeLabel(st, language),
    }),
    [language, setLanguage, toggleLanguage]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
