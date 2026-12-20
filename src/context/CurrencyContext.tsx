import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  USD_TO_KES_RATE,
  formatDualMoney,
  formatMoney,
  formatSecondaryMoney,
  readSavedCurrency,
  saveCurrency,
  type CurrencyCode,
} from '../utils/currency';

interface CurrencyContextValue {
  currency: CurrencyCode;
  rate: number;
  setCurrency: (next: CurrencyCode) => void;
  toggleCurrency: () => void;
  formatPrice: (usdAmount: number) => string;
  formatAltPrice: (usdAmount: number) => string;
  formatDualPrice: (usdAmount: number) => string;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: 'KES',
  rate: USD_TO_KES_RATE,
  setCurrency: () => {},
  toggleCurrency: () => {},
  formatPrice: (amt) => formatMoney(amt, 'KES'),
  formatAltPrice: (amt) => formatSecondaryMoney(amt, 'KES'),
  formatDualPrice: (amt) => formatDualMoney(amt, 'KES'),
});

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [currency, setCurrencyState] = useState<CurrencyCode>(() =>
    readSavedCurrency()
  );

  const setCurrency = useCallback((next: CurrencyCode) => {
    setCurrencyState(next);
    saveCurrency(next);
  }, []);

  const toggleCurrency = useCallback(() => {
    setCurrencyState((prev) => {
      const next: CurrencyCode = prev === 'KES' ? 'USD' : 'KES';
      saveCurrency(next);
      return next;
    });
  }, []);

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency,
      rate: USD_TO_KES_RATE,
      setCurrency,
      toggleCurrency,
      formatPrice: (amt: number) => formatMoney(amt, currency),
      formatAltPrice: (amt: number) => formatSecondaryMoney(amt, currency),
      formatDualPrice: (amt: number) => formatDualMoney(amt, currency),
    }),
    [currency, setCurrency, toggleCurrency]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
};

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}
