import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { APIProvider } from '@vis.gl/react-google-maps';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CurrencyProvider } from './context/CurrencyContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import {
  GOOGLE_MAPS_API_KEY,
  HAS_GOOGLE_MAPS_KEY,
  dispatchGmpQuotaExceeded,
} from './utils/mapsQuota.ts';
import './index.css';

// Tier 1 Google Maps Platform quota & auth failure safeguards
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  dispatchGmpQuotaExceeded();
};
const origError = console.error;
console.error = (...args: unknown[]) => {
  origError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    dispatchGmpQuotaExceeded();
  }
};

const appTree = (
  <ErrorBoundary>
    <LanguageProvider>
      <CurrencyProvider>
        <App />
      </CurrencyProvider>
    </LanguageProvider>
  </ErrorBoundary>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {HAS_GOOGLE_MAPS_KEY ? (
      <APIProvider
        apiKey={GOOGLE_MAPS_API_KEY}
        language="en"
        region="KE"
      >
        {appTree}
      </APIProvider>
    ) : (
      appTree
    )}
  </StrictMode>
);
