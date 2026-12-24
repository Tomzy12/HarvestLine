import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  ClipboardCheck,
  X,
  Lock,
} from 'lucide-react';
import { formatFriendlyErrorMessage } from '../firebase';
import type {
  AlertHubKey,
  FeedHubKey,
  HubPriceFeed,
  HubSupplyLevel,
  PriceAlert,
  PriceAlertChannel,
  PriceAlertDirection,
} from '../types/marketplace';
import {
  COMMODITY_BENCHMARKS,
  MARKET_HUBS,
  type ComputedCommodityMarketRow,
  type MarketHubKey,
} from '../data/marketBenchmarks';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { convertCurrencyToUsd } from '../utils/currency';

interface PriceAlertsAndFeedsPanelProps {
  selectedHub: MarketHubKey;
  marketRows: ComputedCommodityMarketRow[];
  hubFeeds: HubPriceFeed[];
  priceAlerts: PriceAlert[];
  isAuthenticated: boolean;
  isOnline: boolean;
  onSignInRequest: () => void;
  onCreatePriceAlert: (payload: {
    commodityId: string;
    commodityName: string;
    hubKey: AlertHubKey;
    unit: PriceAlert['unit'];
    direction: PriceAlertDirection;
    targetPriceUsd: number;
    channel: PriceAlertChannel;
  }) => Promise<void>;
  onTogglePriceAlert: (alert: PriceAlert, nextStatus: 'active' | 'paused') => Promise<void>;
  onDeletePriceAlert: (alertId: string) => Promise<void>;
  onPostHubPriceFeed: (payload: {
    hubKey: FeedHubKey;
    hubName: string;
    commodityId: string;
    commodityName: string;
    unit: HubPriceFeed['unit'];
    morningLowUsd: number;
    morningMidUsd: number;
    morningHighUsd: number;
    supplyLevel: HubSupplyLevel;
    notes?: string;
  }) => Promise<void>;
}

const FEED_HUB_OPTIONS = MARKET_HUBS.filter(
  (h): h is typeof h & { key: FeedHubKey } => h.key !== 'all'
);

export const PriceAlertsAndFeedsPanel: React.FC<PriceAlertsAndFeedsPanelProps> = ({
  selectedHub,
  marketRows,
  hubFeeds,
  priceAlerts,
  isAuthenticated,
  isOnline,
  onSignInRequest,
  onCreatePriceAlert,
  onTogglePriceAlert,
  onDeletePriceAlert,
  onPostHubPriceFeed,
}) => {
  const { currency, formatPrice } = useCurrency();
  const { t } = useLanguage();

  // Alert creation form state
  const [alertCommodityId, setAlertCommodityId] = useState(COMMODITY_BENCHMARKS[0].id);
  const [alertHubKey, setAlertHubKey] = useState<AlertHubKey>(selectedHub);
  const [alertDir, setAlertDir] = useState<PriceAlertDirection>('above');
  const [alertTargetInput, setAlertTargetInput] = useState('');
  const [alertChannel, setAlertChannel] = useState<PriceAlertChannel>('in_app');
  const [savingAlert, setSavingAlert] = useState(false);

  // Morning Hub Price Clerk modal
  const [showFeedModal, setShowFeedModal] = useState(false);
  const [feedHubKey, setFeedHubKey] = useState<FeedHubKey>(
    selectedHub === 'all' ? 'nairobi' : selectedHub
  );
  const [feedCommodityId, setFeedCommodityId] = useState(COMMODITY_BENCHMARKS[0].id);
  const [feedLowInput, setFeedLowInput] = useState('');
  const [feedMidInput, setFeedMidInput] = useState('');
  const [feedHighInput, setFeedHighInput] = useState('');
  const [feedSupply, setFeedSupply] = useState<HubSupplyLevel>('Moderate');
  const [feedNotes, setFeedNotes] = useState('');
  const [postingFeed, setPostingFeed] = useState(false);

  const [notice, setNotice] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const visibleFeeds = useMemo(() => {
    const active = hubFeeds.filter((f) => f.status === 'active');
    const filtered =
      selectedHub === 'all' ? active : active.filter((f) => f.hubKey === selectedHub);
    return [...filtered].sort((a, b) => {
      const dateCmp = b.priceDate.localeCompare(a.priceDate);
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });
  }, [hubFeeds, selectedHub]);

  // Evaluate each alert against the latest morning hub price, live average, or benchmark mid
  const evaluatedAlerts = useMemo(() => {
    return priceAlerts.map((alert) => {
      const row = marketRows.find((r) => r.benchmark.id === alert.commodityId);
      const matchingFeed = hubFeeds.find(
        (f) =>
          f.status === 'active' &&
          f.commodityId === alert.commodityId &&
          (alert.hubKey === 'all' || f.hubKey === alert.hubKey)
      );
      const referenceUsd =
        matchingFeed?.morningMidUsd ??
        row?.liveAvgUsd ??
        row?.benchmarkMidUsd ??
        null;
      const sourceLabel = matchingFeed
        ? `${matchingFeed.hubName.split(' ')[0]} Morning`
        : row?.liveAvgUsd !== null && row?.liveAvgUsd !== undefined
          ? 'Live Avg'
          : 'Weekly Mid';

      const isTriggered =
        alert.status !== 'paused' &&
        referenceUsd !== null &&
        (alert.direction === 'above'
          ? referenceUsd >= alert.targetPriceUsd
          : referenceUsd <= alert.targetPriceUsd);

      return { alert, referenceUsd, sourceLabel, isTriggered };
    });
  }, [priceAlerts, marketRows, hubFeeds]);

  const triggeredCount = evaluatedAlerts.filter((a) => a.isTriggered).length;

  const handleAddAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setNotice('');
    if (!isAuthenticated) {
      onSignInRequest();
      return;
    }
    const bm = COMMODITY_BENCHMARKS.find((b) => b.id === alertCommodityId);
    const val = Number(alertTargetInput);
    if (!bm || !Number.isFinite(val) || val <= 0) {
      setErrMsg('Enter a valid target price greater than 0.');
      return;
    }
    setSavingAlert(true);
    try {
      await onCreatePriceAlert({
        commodityId: bm.id,
        commodityName: bm.name,
        hubKey: alertHubKey,
        unit: bm.unit,
        direction: alertDir,
        targetPriceUsd: Number(convertCurrencyToUsd(val, currency).toFixed(2)),
        channel: alertChannel,
      });
      setAlertTargetInput('');
      setNotice(`Price alert created for ${bm.name}.`);
      window.setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      setErrMsg(formatFriendlyErrorMessage(err, 'Unable to save price alert.'));
    } finally {
      setSavingAlert(false);
    }
  };

  const handlePostFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setNotice('');
    if (!isAuthenticated) {
      onSignInRequest();
      return;
    }
    const bm = COMMODITY_BENCHMARKS.find((b) => b.id === feedCommodityId);
    const hub = FEED_HUB_OPTIONS.find((h) => h.key === feedHubKey);
    const low = Number(feedLowInput);
    const mid = Number(feedMidInput);
    const high = Number(feedHighInput);
    if (!bm || !hub || !Number.isFinite(low) || !Number.isFinite(mid) || !Number.isFinite(high)) {
      setErrMsg('Enter valid Low, Mid, and High morning prices.');
      return;
    }
    if (low <= 0 || mid < low || high < mid) {
      setErrMsg('Ensure 0 < Low ≤ Mid ≤ High for morning hub prices.');
      return;
    }
    setPostingFeed(true);
    try {
      await onPostHubPriceFeed({
        hubKey: hub.key,
        hubName: hub.label,
        commodityId: bm.id,
        commodityName: bm.name,
        unit: bm.unit,
        morningLowUsd: Number(convertCurrencyToUsd(low, currency).toFixed(2)),
        morningMidUsd: Number(convertCurrencyToUsd(mid, currency).toFixed(2)),
        morningHighUsd: Number(convertCurrencyToUsd(high, currency).toFixed(2)),
        supplyLevel: feedSupply,
        notes: feedNotes.trim() ? feedNotes.trim().slice(0, 180) : undefined,
      });
      setFeedLowInput('');
      setFeedMidInput('');
      setFeedHighInput('');
      setFeedNotes('');
      setShowFeedModal(false);
      setNotice(`Morning price report posted for ${hub.shortLabel} (${bm.name}).`);
      window.setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      setErrMsg(formatFriendlyErrorMessage(err, 'Unable to post morning hub price.'));
    } finally {
      setPostingFeed(false);
    }
  };

  return (
    <section className="space-y-6 no-print">
      {notice && (
        <div
          role="status"
          className="text-xs font-medium text-[#14532D] bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-4 py-2.5 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errMsg && (
        <div
          role="alert"
          className="text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-4 py-2.5"
        >
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Morning Hub Price Feeds */}
        <div className="lg:col-span-7 bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4EAE2] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#14281D] inline-flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-[#1B6B3A]" />
                <span>{t('morningFeedTitle')}</span>
              </h2>
              <p className="text-xs text-[#526058] mt-0.5">
                Latest morning weighbridge &amp; auction ranges submitted by aggregation hub desks
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  onSignInRequest();
                  return;
                }
                setShowFeedModal(true);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('postMorningPrice')}</span>
            </button>
          </div>

          {visibleFeeds.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#526058]">
              No morning hub quotes posted for this hub yet. Clerks can post today&apos;s first quote above.
            </div>
          ) : (
            <div className="divide-y divide-[#F0F4EE]">
              {visibleFeeds.slice(0, 6).map((feed) => (
                <div key={feed.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#14281D]">
                        {feed.commodityName}
                      </span>
                      <span className="text-[11px] font-semibold text-[#526058]">
                        · {feed.hubName.split(' ')[0]}
                      </span>
                      {feed.verified ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#14532D] bg-[#EDF5F0] border border-[#C7DEC9] px-1.5 py-0.5 rounded">
                          <ShieldCheck className="w-3 h-3 text-[#1B6B3A]" />
                          <span>Verified Desk</span>
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-[#7A4100] bg-[#FEF6EC] border border-[#F0D5B2] px-1.5 py-0.5 rounded">
                          Clerk Report
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#526058]">
                      {feed.priceDate} · {feed.clerkName} · Supply:{' '}
                      <strong
                        className={
                          feed.supplyLevel === 'Abundant'
                            ? 'text-[#1B6B3A]'
                            : feed.supplyLevel === 'Tight'
                              ? 'text-[#B42318]'
                              : 'text-[#7A4100]'
                        }
                      >
                        {feed.supplyLevel}
                      </strong>
                    </p>
                    {feed.notes && (
                      <p className="text-[11px] text-[#4B5B51] line-clamp-2">{feed.notes}</p>
                    )}
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p className="font-mono text-sm font-bold tabular-nums text-[#14281D] whitespace-nowrap">
                      {formatPrice(feed.morningMidUsd)}{' '}
                      <span className="text-[10px] font-normal text-[#526058]">/{feed.unit}</span>
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-[#526058] whitespace-nowrap">
                      Band {formatPrice(feed.morningLowUsd)} – {formatPrice(feed.morningHighUsd)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* My Target Price Alerts */}
        <div className="lg:col-span-5 bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-[#14281D] inline-flex items-center gap-2">
                {triggeredCount > 0 ? (
                  <BellRing className="w-5 h-5 text-[#1B6B3A]" />
                ) : (
                  <Bell className="w-5 h-5 text-[#1B6B3A]" />
                )}
                <span>{t('priceAlertsTitle')}</span>
              </h2>
              <p className="text-xs text-[#526058] mt-0.5">
                Get flagged when live or morning prices cross your target
              </p>
            </div>
            {triggeredCount > 0 && (
              <span className="text-[11px] font-mono font-bold text-[#14532D] bg-[#EDF5F0] border border-[#C7DEC9] px-2 py-0.5 rounded-lg whitespace-nowrap">
                {triggeredCount} HIT
              </span>
            )}
          </div>

          {!isAuthenticated ? (
            <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-4 text-center space-y-2.5">
              <Lock className="w-5 h-5 text-[#1B6B3A] mx-auto" />
              <p className="text-xs text-[#4B5B51]">
                Sign in to save personal target price alerts (in-app or SMS fallback) for your crops.
              </p>
              <button
                type="button"
                onClick={onSignInRequest}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D]"
              >
                Sign In to Set Alerts
              </button>
            </div>
          ) : (
            <>
              <form onSubmit={handleAddAlert} className="space-y-2.5 bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={alertCommodityId}
                    onChange={(e) => setAlertCommodityId(e.target.value)}
                    aria-label="Commodity"
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-xs text-[#14281D]"
                  >
                    {COMMODITY_BENCHMARKS.map((bm) => (
                      <option key={bm.id} value={bm.id}>
                        {bm.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={alertHubKey}
                    onChange={(e) => setAlertHubKey(e.target.value as AlertHubKey)}
                    aria-label="Target hub"
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-xs text-[#14281D]"
                  >
                    {MARKET_HUBS.map((h) => (
                      <option key={h.key} value={h.key}>
                        {h.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={alertDir}
                    onChange={(e) => setAlertDir(e.target.value as PriceAlertDirection)}
                    aria-label="Direction"
                    className="min-h-[38px] px-2 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-xs text-[#14281D]"
                  >
                    <option value="above">≥ Above</option>
                    <option value="below">≤ Below</option>
                  </select>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step={currency === 'KES' ? '1' : '0.05'}
                    value={alertTargetInput}
                    onChange={(e) => setAlertTargetInput(e.target.value)}
                    placeholder={`Target (${currency})`}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-white font-mono text-xs tabular-nums text-[#14281D]"
                  />
                  <select
                    value={alertChannel}
                    onChange={(e) => setAlertChannel(e.target.value as PriceAlertChannel)}
                    aria-label="Alert channel"
                    className="min-h-[38px] px-2 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-xs text-[#14281D]"
                  >
                    <option value="in_app">In-App</option>
                    <option value="sms">SMS</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={savingAlert || !isOnline}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{savingAlert ? 'Saving...' : t('createAlertBtn')}</span>
                </button>
              </form>

              {evaluatedAlerts.length === 0 ? (
                <p className="text-xs text-[#526058] text-center py-2">
                  No price alerts yet. Set a target above to watch market dips or spikes.
                </p>
              ) : (
                <ul className="divide-y divide-[#F0F4EE]">
                  {evaluatedAlerts.map(({ alert, referenceUsd, sourceLabel, isTriggered }) => (
                    <li key={alert.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#14281D] truncate">
                            {alert.commodityName}
                          </span>
                          {isTriggered && (
                            <span className="text-[10px] font-bold text-[#14532D] bg-[#DCEBDD] px-1.5 py-0.5 rounded">
                              TRIGGERED
                            </span>
                          )}
                          {alert.status === 'paused' && (
                            <span className="text-[10px] font-semibold text-[#526058] bg-[#EDF2EC] px-1.5 py-0.5 rounded">
                              Paused
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#526058] font-mono tabular-nums mt-0.5">
                          {alert.direction === 'above' ? '≥' : '≤'} {formatPrice(alert.targetPriceUsd)}/{alert.unit} · {alert.hubKey.toUpperCase()} · {alert.channel.toUpperCase()}
                          {referenceUsd !== null ? ` · Now ${formatPrice(referenceUsd)} (${sourceLabel})` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void onTogglePriceAlert(
                              alert,
                              alert.status === 'paused' ? 'active' : 'paused'
                            )
                          }
                          aria-label={alert.status === 'paused' ? 'Resume alert' : 'Pause alert'}
                          className="p-1.5 rounded-lg border border-[#DCE3DA] text-[#35473D] hover:bg-[#F1F5EF]"
                        >
                          {alert.status === 'paused' ? (
                            <Play className="w-3.5 h-3.5" />
                          ) : (
                            <Pause className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeletePriceAlert(alert.id)}
                          aria-label="Delete alert"
                          className="p-1.5 rounded-lg border border-[#FECDCA] text-[#B42318] hover:bg-[#FEF3F2]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modal: Post Morning Hub Price */}
      {showFeedModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('postMorningPrice')}
        >
          <form
            onSubmit={handlePostFeed}
            className="w-full max-w-md bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden shadow-xl"
          >
            <div className="px-5 py-4 border-b border-[#E4EAE2] flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#14281D]">
                  {t('postMorningPrice')}
                </h3>
                <p className="text-[11px] text-[#526058]">
                  Published directly to Market Prices ({currency})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFeedModal(false)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-[#526058] hover:bg-[#F1F5EF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                    Aggregation Hub
                  </label>
                  <select
                    value={feedHubKey}
                    onChange={(e) => setFeedHubKey(e.target.value as FeedHubKey)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] text-xs"
                  >
                    {FEED_HUB_OPTIONS.map((h) => (
                      <option key={h.key} value={h.key}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                    Supply Volume
                  </label>
                  <select
                    value={feedSupply}
                    onChange={(e) => setFeedSupply(e.target.value as HubSupplyLevel)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] text-xs"
                  >
                    <option value="Tight">Tight</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Abundant">Abundant</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                  Commodity
                </label>
                <select
                  value={feedCommodityId}
                  onChange={(e) => setFeedCommodityId(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] text-xs"
                >
                  {COMMODITY_BENCHMARKS.map((bm) => (
                    <option key={bm.id} value={bm.id}>
                      {bm.name} ({bm.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                    Low ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step={currency === 'KES' ? '1' : '0.05'}
                    value={feedLowInput}
                    onChange={(e) => setFeedLowInput(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                    Mid ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step={currency === 'KES' ? '1' : '0.05'}
                    value={feedMidInput}
                    onChange={(e) => setFeedMidInput(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                    High ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step={currency === 'KES' ? '1' : '0.05'}
                    value={feedHighInput}
                    onChange={(e) => setFeedHighInput(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                  Morning Market Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={feedNotes}
                  onChange={(e) => setFeedNotes(e.target.value)}
                  placeholder="e.g., Grade 1 lorries arrived at 05:45; brisk demand"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7] text-xs"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowFeedModal(false)}
                  className="flex-1 min-h-[42px] rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#35473D] hover:bg-[#F1F5EF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={postingFeed || !isOnline}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50"
                >
                  {postingFeed ? 'Posting...' : 'Publish Morning Feed'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
