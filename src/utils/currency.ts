export type CurrencyCode = 'KES' | 'USD';

/**
 * Reference exchange rate used to convert base catalog amounts into Kenyan Shillings (KES).
 * Update this single value to adjust displayed KES/USD conversions across the entire platform.
 */
export const USD_TO_KES_RATE = 129;

export const CURRENCY_STORAGE_KEY = 'harvestline_currency_v1';

export function readSavedCurrency(): CurrencyCode {
  try {
    const raw = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    return raw === 'USD' ? 'USD' : 'KES';
  } catch {
    return 'KES';
  }
}

export function saveCurrency(currency: CurrencyCode): void {
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
  } catch {
    // ignore storage quota errors
  }
}

export function convertUsdToCurrency(
  usdAmount: number,
  currency: CurrencyCode
): number {
  const safe = Number.isFinite(usdAmount) ? usdAmount : 0;
  return currency === 'KES' ? Math.round(safe * USD_TO_KES_RATE) : Number(safe.toFixed(2));
}

export function convertCurrencyToUsd(
  enteredAmount: number,
  currency: CurrencyCode
): number {
  const safe = Number.isFinite(enteredAmount) ? enteredAmount : 0;
  if (currency === 'KES') {
    return Number((safe / USD_TO_KES_RATE).toFixed(4));
  }
  return Number(safe.toFixed(2));
}

export function formatMoney(
  usdAmount: number,
  currency: CurrencyCode = 'KES'
): string {
  const safe = Number.isFinite(usdAmount) ? usdAmount : 0;
  if (currency === 'KES') {
    const kes = Math.round(safe * USD_TO_KES_RATE);
    return `KES ${kes.toLocaleString('en-KE')}`;
  }
  return `$${safe.toFixed(2)}`;
}

export function formatSecondaryMoney(
  usdAmount: number,
  primaryCurrency: CurrencyCode = 'KES'
): string {
  const other: CurrencyCode = primaryCurrency === 'KES' ? 'USD' : 'KES';
  return formatMoney(usdAmount, other);
}

export function formatDualMoney(
  usdAmount: number,
  primaryCurrency: CurrencyCode = 'KES'
): string {
  return `${formatMoney(usdAmount, primaryCurrency)} (≈ ${formatSecondaryMoney(
    usdAmount,
    primaryCurrency
  )})`;
}
