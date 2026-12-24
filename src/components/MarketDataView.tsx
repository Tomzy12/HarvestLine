import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Lock,
  LogIn,
  MessageSquare,
  Minus,
  Printer,
  Search,
  Sprout,
  Store,
} from 'lucide-react';
import {
  PRODUCE_CATEGORIES,
  type AlertHubKey,
  type FeedHubKey,
  type HubPriceFeed,
  type HubSupplyLevel,
  type PriceAlert,
  type PriceAlertChannel,
  type PriceAlertDirection,
  type ProduceCategory,
  type ProduceListing,
} from '../types/marketplace';
import {
  buildMarketDataCsv,
  computeCommodityMarketRows,
  MARKET_HUBS,
  TREND_PERIOD_LABELS,
  type ComputedCommodityMarketRow,
  type MarketHubKey,
} from '../data/marketBenchmarks';
import { getLatestFeedForCommodityHub } from '../data/hubMorningFeeds';
import { PriceAlertsAndFeedsPanel } from './PriceAlertsAndFeedsPanel';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { convertUsdToCurrency, USD_TO_KES_RATE } from '../utils/currency';
import { triggerBlobDownload } from '../utils/receiptPdf';

interface MarketDataViewProps {
  catalog: ProduceListing[];
  lowBandwidth: boolean;
  isAuthenticated: boolean;
  isOnline?: boolean;
  hubPriceFeeds?: HubPriceFeed[];
  priceAlerts?: PriceAlert[];
  onSignInRequest: () => void;
  onSelectListing: (listing: ProduceListing) => void;
  onOpenMarketplaceFiltered: (searchTerm: string, category: 'All' | ProduceCategory) => void;
  onOpenSmsPrice: (shortcode: string) => void;
  onOpenSellDesk: () => void;
  onCreatePriceAlert?: (payload: {
    commodityId: string;
    commodityName: string;
    hubKey: AlertHubKey;
    unit: PriceAlert['unit'];
    direction: PriceAlertDirection;
    targetPriceUsd: number;
    channel: PriceAlertChannel;
  }) => Promise<void>;
  onTogglePriceAlert?: (alert: PriceAlert, nextStatus: 'active' | 'paused') => Promise<void>;
  onDeletePriceAlert?: (alertId: string) => Promise<void>;
  onPostHubPriceFeed?: (payload: {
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

type SortKey = 'name' | 'live_price' | 'week_change' | 'spread' | 'stock';

function formatSignedPct(value: number): string {
  const abs = Math.abs(value);
  if (abs < 0.05) return '0.0%';
  return `${value > 0 ? '+' : '-'}${abs.toFixed(1)}%`;
}

function TrendIndicator({ pct, suffix = '' }: { pct: number; suffix?: string }) {
  if (pct > 0.05) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums text-[#1B6B3A] whitespace-nowrap">
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        <span>
          +{pct.toFixed(1)}%{suffix}
        </span>
      </span>
    );
  }
  if (pct < -0.05) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums text-[#B42318] whitespace-nowrap">
        <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
        <span>
          {pct.toFixed(1)}%{suffix}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums text-[#526058] whitespace-nowrap">
      <Minus className="w-3.5 h-3.5 shrink-0" />
      <span>0.0%{suffix}</span>
    </span>
  );
}

interface PriceTrendSvgProps {
  row: ComputedCommodityMarketRow;
  activeWeekIndex: number;
  onSelectWeek: (idx: number) => void;
}

const PriceTrendChart: React.FC<PriceTrendSvgProps> = ({
  row,
  activeWeekIndex,
  onSelectWeek,
}) => {
  const { currency, formatPrice } = useCurrency();
  const series = row.seriesUsd;
  const liveAvg = row.liveAvgUsd;

  const allValues = liveAvg !== null ? [...series, liveAvg] : [...series];
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const pad = Math.max((rawMax - rawMin) * 0.25, rawMin * 0.05, 0.05);
  const minVal = Math.max(0, rawMin - pad);
  const maxVal = rawMax + pad;
  const span = Math.max(maxVal - minVal, 0.01);

  const width = 640;
  const height = 240;
  const padLeft = 72;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (idx: number) =>
    padLeft + (idx / Math.max(1, series.length - 1)) * plotW;
  const yFor = (val: number) =>
    padTop + plotH - ((val - minVal) / span) * plotH;

  const points = series.map((val, idx) => ({
    x: xFor(idx),
    y: yFor(val),
    val,
    label: TREND_PERIOD_LABELS[idx] || `W${idx + 1}`,
  }));

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const gridTicks = [0, 0.33, 0.67, 1].map((t) => minVal + t * span);
  const liveAvgY = liveAvg !== null ? yFor(liveAvg) : null;
  const activePt = points[activeWeekIndex] || points[points.length - 1];
  const pctFromFirst =
    series[0] > 0 ? ((activePt.val - series[0]) / series[0]) * 100 : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-semibold text-[#14281D]">{activePt.label}</span>
          <span className="font-mono text-base font-bold tabular-nums text-[#14281D]">
            {formatPrice(activePt.val)}
          </span>
          <span className="text-[#526058]">/ {row.benchmark.unit}</span>
          <span aria-hidden="true" className="text-[#A3B0A7]">
            ·
          </span>
          <TrendIndicator pct={pctFromFirst} suffix=" vs Nov W1" />
        </div>
        <div className="flex items-center gap-4 text-[11px] text-[#526058]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-[#1B6B3A]" aria-hidden="true" />
            <span>Wholesale Benchmark</span>
          </span>
          {liveAvg !== null && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-3 border-t-2 border-dashed border-[#7A4100]"
                aria-hidden="true"
              />
              <span>HarvestLine Avg</span>
            </span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`8-week wholesale price trend for ${row.benchmark.name} in ${currency}`}
          className="w-full min-w-[440px] h-auto select-none"
        >
          <defs>
            <linearGradient id="hlMarketAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1B6B3A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#1B6B3A" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {gridTicks.map((tick, i) => {
            const y = yFor(tick);
            const displayVal = convertUsdToCurrency(tick, currency);
            const label =
              currency === 'KES'
                ? `${displayVal.toLocaleString('en-KE')}`
                : `$${displayVal.toFixed(2)}`;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E4EAE2"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="#526058"
                  fontSize="11"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {currency === 'KES' ? `KSh ${label}` : label}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#hlMarketAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            stroke="#1B6B3A"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {liveAvgY !== null && (
            <line
              x1={padLeft}
              y1={liveAvgY}
              x2={width - padRight}
              y2={liveAvgY}
              stroke="#7A4100"
              strokeWidth="1.75"
              strokeDasharray="6 4"
            />
          )}

          {/* Selected week vertical hairline */}
          <line
            x1={activePt.x}
            y1={padTop}
            x2={activePt.x}
            y2={padTop + plotH}
            stroke="#14281D"
            strokeOpacity="0.18"
            strokeWidth="1"
          />

          {points.map((pt, idx) => {
            const isSelected = idx === activeWeekIndex;
            return (
              <g
                key={pt.label}
                className="cursor-pointer"
                onMouseEnter={() => onSelectWeek(idx)}
                onClick={() => onSelectWeek(idx)}
              >
                {/* Wider hit area for comfortable touch selection */}
                <rect
                  x={pt.x - plotW / 16}
                  y={padTop}
                  width={plotW / 8}
                  height={plotH + 28}
                  fill="transparent"
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 6 : 3.5}
                  fill={isSelected ? '#14281D' : '#FFFFFF'}
                  stroke="#1B6B3A"
                  strokeWidth={isSelected ? 2.5 : 2}
                />
                <text
                  x={pt.x}
                  y={height - 12}
                  textAnchor="middle"
                  fill={isSelected ? '#14281D' : '#526058'}
                  fontWeight={isSelected ? '700' : '500'}
                  fontSize="11"
                  fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Accessible week selector buttons */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {TREND_PERIOD_LABELS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => onSelectWeek(idx)}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-mono whitespace-nowrap shrink-0 transition-colors ${
              idx === activeWeekIndex
                ? 'bg-[#14281D] text-white font-semibold'
                : 'bg-[#EDF2EC] text-[#4B5B51] hover:text-[#14281D]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

export const MarketDataView: React.FC<MarketDataViewProps> = ({
  catalog,
  lowBandwidth,
  isAuthenticated,
  isOnline = true,
  hubPriceFeeds = [],
  priceAlerts = [],
  onSignInRequest,
  onSelectListing,
  onOpenMarketplaceFiltered,
  onOpenSmsPrice,
  onOpenSellDesk,
  onCreatePriceAlert,
  onTogglePriceAlert,
  onDeletePriceAlert,
  onPostHubPriceFeed,
}) => {
  const { currency, formatPrice, formatAltPrice } = useCurrency();
  const { t, categoryLabel } = useLanguage();

  const [selectedHub, setSelectedHub] = useState<MarketHubKey>('all');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProduceCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('week_change');
  const [selectedCommodityId, setSelectedCommodityId] = useState<string>('tomatoes_crate');
  const [activeWeekIndex, setActiveWeekIndex] = useState<number>(TREND_PERIOD_LABELS.length - 1);
  const [calcQty, setCalcQty] = useState<string>('10');
  const [exportNotice, setExportNotice] = useState<string>('');

  const allRows = useMemo(
    () => computeCommodityMarketRows(catalog, selectedHub),
    [catalog, selectedHub]
  );

  const selectedHubInfo =
    MARKET_HUBS.find((h) => h.key === selectedHub) || MARKET_HUBS[0];

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const next = allRows.filter((row) => {
      if (selectedCategory !== 'All' && row.benchmark.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        row.benchmark.name.toLowerCase().includes(q) ||
        row.benchmark.category.toLowerCase().includes(q) ||
        row.benchmark.shortcodeHint.toLowerCase().includes(q) ||
        row.benchmark.unit.toLowerCase().includes(q)
      );
    });

    return [...next].sort((a, b) => {
      if (sortKey === 'name') {
        return a.benchmark.name.localeCompare(b.benchmark.name);
      }
      if (sortKey === 'live_price') {
        return (b.liveAvgUsd ?? -1) - (a.liveAvgUsd ?? -1);
      }
      if (sortKey === 'spread') {
        return (a.spreadVsBenchmarkPct ?? 999) - (b.spreadVsBenchmarkPct ?? 999);
      }
      if (sortKey === 'stock') {
        return b.liveTotalQty - a.liveTotalQty;
      }
      return b.weekChangePct - a.weekChangePct;
    });
  }, [allRows, selectedCategory, searchQuery, sortKey]);

  const spotlightRow = useMemo(() => {
    return (
      allRows.find((r) => r.benchmark.id === selectedCommodityId) ||
      filteredRows[0] ||
      allRows[0]
    );
  }, [allRows, filteredRows, selectedCommodityId]);

  const summaryStats = useMemo(() => {
    const totalLiveLots = allRows.reduce((sum, r) => sum + r.liveLotCount, 0);
    const withSpread = allRows.filter((r) => r.spreadVsBenchmarkPct !== null);
    const avgSpread =
      withSpread.length > 0
        ? withSpread.reduce((s, r) => s + (r.spreadVsBenchmarkPct || 0), 0) /
          withSpread.length
        : 0;
    const topMover = [...allRows].sort(
      (a, b) => Math.abs(b.weekChangePct) - Math.abs(a.weekChangePct)
    )[0];
    return { totalLiveLots, avgSpread, topMover };
  }, [allRows]);

  const regionalMatrix = useMemo(() => {
    const bm = spotlightRow.benchmark;
    const entries = MARKET_HUBS.filter(
      (h): h is typeof h & { key: Exclude<MarketHubKey, 'all'> } => h.key !== 'all'
    ).map((hub) => {
      const mult = bm.marketMultipliers[hub.key];
      const midUsd = Number((bm.wholesaleMidUsd * mult).toFixed(2));
      const lowUsd = Number((bm.wholesaleLowUsd * mult).toFixed(2));
      const highUsd = Number((bm.wholesaleHighUsd * mult).toFixed(2));
      const vsNatPct = (mult - 1) * 100;
      return { hub, midUsd, lowUsd, highUsd, vsNatPct };
    });
    const minMid = Math.min(...entries.map((e) => e.midUsd));
    const maxMid = Math.max(...entries.map((e) => e.midUsd));
    return { entries, minMid, maxMid, spreadUsd: maxMid - minMid };
  }, [spotlightRow]);

  const handleExportCsv = () => {
    if (!isAuthenticated) {
      onSignInRequest();
      return;
    }
    const csv = buildMarketDataCsv(filteredRows, currency, selectedHubInfo.label);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const safeHub = selectedHub.toLowerCase();
    const dateSlug = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(blob, `harvestline-market-prices-${safeHub}-${dateSlug}.csv`);
    setExportNotice(
      `Exported ${filteredRows.length} market benchmarks (${currency}) for ${selectedHubInfo.shortLabel}.`
    );
    window.setTimeout(() => setExportNotice(''), 4000);
  };

  const handlePrintSheet = () => {
    if (!isAuthenticated) {
      onSignInRequest();
      return;
    }
    window.print();
  };

  const parsedCalcQty = Math.max(1, Math.min(100000, Number(calcQty) || 1));
  const estLiveUsd =
    spotlightRow.liveAvgUsd !== null
      ? spotlightRow.liveAvgUsd * parsedCalcQty
      : null;
  const estMidUsd = spotlightRow.benchmarkMidUsd * parsedCalcQty;
  const estLowUsd = spotlightRow.benchmarkLowUsd * parsedCalcQty;
  const estHighUsd = spotlightRow.benchmarkHighUsd * parsedCalcQty;

  return (
    <div id="printable-receipt-root" className="space-y-8">
      {/* Page Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-[#1B6B3A]">
            {t('pricesKicker')}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#14281D] leading-tight tracking-tight text-balance">
            {t('pricesTitle')}
          </h1>
          <p className="text-sm sm:text-base text-[#4B5B51] leading-relaxed">
            {t('pricesSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print shrink-0">
          {isAuthenticated ? (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs sm:text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Export CSV ({currency})</span>
              </button>
              <button
                type="button"
                onClick={handlePrintSheet}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs sm:text-sm font-semibold hover:bg-[#F1F5EF] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0 text-[#1B6B3A]" />
                <span>Print Sheet</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignInRequest}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs sm:text-sm font-semibold hover:bg-[#EDF5F0] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Lock className="w-4 h-4 shrink-0 text-[#1B6B3A]" />
              <span>Sign In to Export CSV</span>
              <LogIn className="w-3.5 h-3.5 shrink-0 text-[#526058]" />
            </button>
          )}
        </div>
      </section>

      {exportNotice && (
        <div
          role="status"
          className="text-xs font-medium text-[#14532D] bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-4 py-3 no-print"
        >
          {exportNotice}
        </div>
      )}

      {/* 4-Column Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-5 border-y border-[#DCE3DA] py-5">
        <div>
          <p className="text-xs text-[#526058]">Commodities Tracked</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {allRows.length} Items
          </p>
          <p className="text-[11px] text-[#526058] mt-0.5">
            6 wholesale hubs · FX {USD_TO_KES_RATE} KES/$
          </p>
        </div>
        <div>
          <p className="text-xs text-[#526058]">Active HarvestLine Lots</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {summaryStats.totalLiveLots} Matched
          </p>
          <p className="text-[11px] text-[#526058] mt-0.5">
            Updated live from catalog
          </p>
        </div>
        <div>
          <p className="text-xs text-[#526058]">Platform vs. {selectedHubInfo.shortLabel}</p>
          <p
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              summaryStats.avgSpread <= 0 ? 'text-[#1B6B3A]' : 'text-[#7A4100]'
            }`}
          >
            {formatSignedPct(summaryStats.avgSpread)}
          </p>
          <p className="text-[11px] text-[#526058] mt-0.5">
            {summaryStats.avgSpread <= 0 ? 'Below wholesale mid' : 'Above wholesale mid'}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#526058]">Top Weekly Mover</p>
          <p className="mt-1 text-base sm:text-lg font-bold text-[#14281D] truncate">
            {summaryStats.topMover.benchmark.name}
          </p>
          <div className="mt-0.5 text-xs">
            <TrendIndicator pct={summaryStats.topMover.weekChangePct} suffix=" (7d)" />
          </div>
        </div>
      </section>

      {/* Hub Filter & Spotlight Analytics */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
          <div
            role="group"
            aria-label="Filter wholesale benchmark by Kenya hub"
            className="flex items-center gap-1 overflow-x-auto pb-1 p-1 bg-[#EDF2EC] rounded-xl"
          >
            {MARKET_HUBS.map((hub) => (
              <button
                key={hub.key}
                type="button"
                onClick={() => setSelectedHub(hub.key)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedHub === hub.key
                    ? 'bg-white text-[#14281D] shadow-xs'
                    : 'text-[#4B5B51] hover:text-[#14281D]'
                }`}
              >
                {hub.shortLabel}
              </button>
            ))}
          </div>

          <p className="text-xs text-[#526058]">
            Benchmark scope: <strong className="text-[#14281D]">{selectedHubInfo.label}</strong>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>Illustrative weekly reference</span>
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Chart Panel */}
          <div className="lg:col-span-7 bg-white border border-[#DCE3DA] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#526058]">
                  <span>{spotlightRow.benchmark.category}</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>{spotlightRow.benchmark.packContext}</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className="font-mono font-semibold text-[#1B6B3A]">
                    SMS {spotlightRow.benchmark.shortcodeHint}
                  </span>
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#14281D]">
                  {spotlightRow.benchmark.name}
                </h2>
              </div>

              <div className="text-right">
                <p className="text-[11px] text-[#526058]">8-Week Change</p>
                <div className="mt-0.5 text-sm">
                  <TrendIndicator pct={spotlightRow.eightWeekChangePct} />
                </div>
              </div>
            </div>

            {lowBandwidth ? (
              <div className="border-y border-[#E4EAE2] py-4 space-y-2">
                <p className="text-xs font-semibold text-[#14281D]">
                  Lite Mode Weekly Table (Chart SVG Hidden)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {TREND_PERIOD_LABELS.map((lbl, idx) => (
                    <div key={lbl} className="flex items-center justify-between gap-2 border-b border-[#F0F4EE] pb-1">
                      <span className="text-[#526058]">{lbl}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#14281D]">
                        {formatPrice(spotlightRow.seriesUsd[idx])}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <PriceTrendChart
                row={spotlightRow}
                activeWeekIndex={activeWeekIndex}
                onSelectWeek={setActiveWeekIndex}
              />
            )}

            <div className="pt-4 border-t border-[#E4EAE2] grid grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-[#526058]">Wholesale Low</span>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#14281D]">
                  {formatPrice(spotlightRow.benchmarkLowUsd)}
                </p>
              </div>
              <div>
                <span className="text-[#526058]">Wholesale Mid</span>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#14281D]">
                  {formatPrice(spotlightRow.benchmarkMidUsd)}
                </p>
              </div>
              <div>
                <span className="text-[#526058]">Wholesale High</span>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#14281D]">
                  {formatPrice(spotlightRow.benchmarkHighUsd)}
                </p>
              </div>
            </div>

            {(() => {
              const latestFeed = getLatestFeedForCommodityHub(
                hubPriceFeeds,
                spotlightRow.benchmark.id,
                selectedHub
              );
              if (!latestFeed) return null;
              return (
                <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#14532D] font-semibold">
                    Latest Morning Hub Report ({latestFeed.hubName.split(' ')[0]} · {latestFeed.priceDate})
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#14281D]">
                    {formatPrice(latestFeed.morningMidUsd)}/{latestFeed.unit}{' '}
                    <span className="font-normal text-[#35473D]">
                      ({formatPrice(latestFeed.morningLowUsd)}–{formatPrice(latestFeed.morningHighUsd)})
                    </span>
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Insights & Actions Panel */}
          <div className="lg:col-span-5 bg-white border border-[#DCE3DA] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="pb-4 border-b border-[#E4EAE2]">
                <p className="text-xs text-[#526058]">
                  Live HarvestLine Asking Price ({spotlightRow.liveLotCount}{' '}
                  {spotlightRow.liveLotCount === 1 ? 'lot' : 'lots'})
                </p>
                {spotlightRow.liveAvgUsd !== null ? (
                  <div className="mt-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-2xl font-bold tabular-nums text-[#14281D]">
                        {formatPrice(spotlightRow.liveAvgUsd)}
                      </span>
                      <span className="text-xs text-[#526058]">
                        / {spotlightRow.benchmark.unit} avg
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#526058] tabular-nums">
                      ≈ {formatAltPrice(spotlightRow.liveAvgUsd)} · Spread vs{' '}
                      {selectedHubInfo.shortLabel}:{' '}
                      <strong
                        className={
                          (spotlightRow.spreadVsBenchmarkPct ?? 0) <= 0
                            ? 'text-[#1B6B3A]'
                            : 'text-[#7A4100]'
                        }
                      >
                        {formatSignedPct(spotlightRow.spreadVsBenchmarkPct ?? 0)}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-sm font-semibold text-[#7A4100]">
                    No live listings matched yet — farmers can list right at{' '}
                    {formatPrice(spotlightRow.benchmarkMidUsd)}/{spotlightRow.benchmark.unit}.
                  </p>
                )}
              </div>

              <div className="space-y-2.5 text-sm">
                <div>
                  <p className="text-xs font-semibold text-[#14281D]">
                    Seasonal Market Outlook · {spotlightRow.benchmark.seasonLabel}
                  </p>
                  <p className="mt-1 text-xs text-[#4B5B51] leading-relaxed">
                    {spotlightRow.benchmark.outlookNote}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#14281D]">
                    Farmer Pricing Tip
                  </p>
                  <p className="mt-1 text-xs text-[#4B5B51] leading-relaxed">
                    {spotlightRow.benchmark.farmerTip}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E4EAE2] grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#526058]">Lowest Origin Hub</span>
                  <p className="mt-0.5 font-semibold text-[#1B6B3A]">
                    {MARKET_HUBS.find((h) => h.key === spotlightRow.lowestHubKey)?.shortLabel}
                  </p>
                  <p className="font-mono text-[#14281D] tabular-nums">
                    {formatPrice(regionalMatrix.minMid)}/{spotlightRow.benchmark.unit}
                  </p>
                </div>
                <div>
                  <span className="text-[#526058]">Highest Demand Hub</span>
                  <p className="mt-0.5 font-semibold text-[#7A4100]">
                    {MARKET_HUBS.find((h) => h.key === spotlightRow.highestHubKey)?.shortLabel}
                  </p>
                  <p className="font-mono text-[#14281D] tabular-nums">
                    {formatPrice(regionalMatrix.maxMid)}/{spotlightRow.benchmark.unit}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 no-print">
              {spotlightRow.bestListing && (
                <button
                  type="button"
                  onClick={() => onSelectListing(spotlightRow.bestListing!)}
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Store className="w-3.5 h-3.5 shrink-0" />
                  <span>Best Lot</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenSmsPrice(spotlightRow.benchmark.shortcodeHint)}
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F1F5EF] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0 text-[#1B6B3A]" />
                <span>SMS Price</span>
              </button>
              <button
                type="button"
                onClick={onOpenSellDesk}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F1F5EF] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Sprout className="w-3.5 h-3.5 shrink-0 text-[#1B6B3A]" />
                <span>List Lot</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Daily Morning Hub Price Feeds & Target Price Alerts */}
      {onCreatePriceAlert && onTogglePriceAlert && onDeletePriceAlert && onPostHubPriceFeed && (
        <PriceAlertsAndFeedsPanel
          selectedHub={selectedHub}
          marketRows={allRows}
          hubFeeds={hubPriceFeeds}
          priceAlerts={priceAlerts}
          isAuthenticated={isAuthenticated}
          isOnline={isOnline}
          onSignInRequest={onSignInRequest}
          onCreatePriceAlert={onCreatePriceAlert}
          onTogglePriceAlert={onTogglePriceAlert}
          onDeletePriceAlert={onDeletePriceAlert}
          onPostHubPriceFeed={onPostHubPriceFeed}
        />
      )}

      {/* Regional Hub Price Matrix for Selected Commodity */}
      <section className="bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4EAE2] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#14281D]">
              Regional Wholesale Comparison — {spotlightRow.benchmark.name}
            </h3>
            <p className="text-xs text-[#526058]">
              Price spread between lowest and highest market:{' '}
              <span className="font-mono font-semibold tabular-nums text-[#14281D]">
                {formatPrice(regionalMatrix.spreadUsd)}/{spotlightRow.benchmark.unit}
              </span>
            </p>
          </div>
          <span className="text-xs text-[#526058]">
            Click any hub to switch active benchmark
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead>
              <tr className="border-b border-[#E4EAE2] text-[11px] font-semibold text-[#526058]">
                <th className="py-2.5 px-5">Wholesale Hub</th>
                <th className="py-2.5 px-4">Region</th>
                <th className="py-2.5 px-4 text-right">Low</th>
                <th className="py-2.5 px-4 text-right">Mid</th>
                <th className="py-2.5 px-4 text-right">High</th>
                <th className="py-2.5 px-5 text-right">vs. National Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4EE] text-xs">
              {regionalMatrix.entries.map((entry) => {
                const isLowest = entry.midUsd === regionalMatrix.minMid;
                const isHighest = entry.midUsd === regionalMatrix.maxMid;
                const isSelected = selectedHub === entry.hub.key;
                return (
                  <tr
                    key={entry.hub.key}
                    onClick={() => setSelectedHub(entry.hub.key)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#EDF5F0]' : 'hover:bg-[#F8FAF7]'
                    }`}
                  >
                    <td className="py-3 px-5 font-semibold text-[#14281D]">
                      {entry.hub.label}
                      {isLowest && (
                        <span className="ml-2 text-[11px] font-semibold text-[#1B6B3A]">
                          (Lowest)
                        </span>
                      )}
                      {isHighest && (
                        <span className="ml-2 text-[11px] font-semibold text-[#7A4100]">
                          (Highest)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[#526058]">{entry.hub.region}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#4B5B51]">
                      {formatPrice(entry.lowUsd)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#14281D]">
                      {formatPrice(entry.midUsd)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#4B5B51]">
                      {formatPrice(entry.highUsd)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold">
                      <span
                        className={
                          entry.vsNatPct < -0.5
                            ? 'text-[#1B6B3A]'
                            : entry.vsNatPct > 0.5
                              ? 'text-[#7A4100]'
                              : 'text-[#526058]'
                        }
                      >
                        {formatSignedPct(entry.vsNatPct)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Full Commodity Comparison Data Grid */}
      <section className="space-y-4">
        <div className="space-y-3 no-print">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search commodity, unit, or SMS shortcode..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="market-sort-select" className="text-[#526058] whitespace-nowrap">
                Sort by
              </label>
              <select
                id="market-sort-select"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              >
                <option value="week_change">7-Day Price Change</option>
                <option value="spread">Best Savings vs. Benchmark</option>
                <option value="live_price">Highest Live Price</option>
                <option value="stock">Most Available Stock</option>
                <option value="name">Commodity Name (A–Z)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['All', ...PRODUCE_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#14281D] text-white'
                    : 'bg-white border border-[#DCE3DA] text-[#35473D] hover:bg-[#F1F5EF]'
                }`}
              >
                {categoryLabel(cat)}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden">
          {filteredRows.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#14281D]">
                No commodities match your current filter
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#1B6B3A] hover:bg-[#F8FAF7]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Data Grid */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4EAE2] text-[11px] font-semibold text-[#526058]">
                      <th className="py-3 px-5">Commodity</th>
                      <th className="py-3 px-3 text-right">HarvestLine Avg</th>
                      <th className="py-3 px-3 text-right">
                        {selectedHubInfo.shortLabel} Band
                      </th>
                      <th className="py-3 px-3 text-right">Spread</th>
                      <th className="py-3 px-3 text-right">7-Day</th>
                      <th className="py-3 px-3 text-right">Supply</th>
                      <th className="py-3 px-5 text-right no-print">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F4EE] text-xs">
                    {filteredRows.map((row) => {
                      const isActive = row.benchmark.id === spotlightRow.benchmark.id;
                      return (
                        <tr
                          key={row.benchmark.id}
                          onClick={() => {
                            setSelectedCommodityId(row.benchmark.id);
                            setActiveWeekIndex(TREND_PERIOD_LABELS.length - 1);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isActive ? 'bg-[#EDF5F0]' : 'hover:bg-[#F8FAF7]'
                          }`}
                        >
                          <td className="py-3 px-5">
                            <p className="font-semibold text-[#14281D]">
                              {row.benchmark.name}
                            </p>
                            <p className="text-[11px] text-[#526058]">
                              {row.benchmark.category}
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              per {row.benchmark.unit}
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span className="font-mono text-[#1B6B3A]">
                                {row.benchmark.shortcodeHint}
                              </span>
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#14281D] whitespace-nowrap">
                            {row.liveAvgUsd !== null
                              ? formatPrice(row.liveAvgUsd)
                              : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B5B51] whitespace-nowrap">
                            {formatPrice(row.benchmarkLowUsd)} –{' '}
                            {formatPrice(row.benchmarkHighUsd)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                            {row.spreadVsBenchmarkPct !== null ? (
                              <span
                                className={
                                  row.spreadVsBenchmarkPct <= 0
                                    ? 'text-[#1B6B3A]'
                                    : 'text-[#7A4100]'
                                }
                              >
                                {formatSignedPct(row.spreadVsBenchmarkPct)}
                              </span>
                            ) : (
                              <span className="text-[#6A786E]">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <TrendIndicator pct={row.weekChangePct} />
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                row.supplyStatus === 'High Supply'
                                  ? 'text-[#1B6B3A]'
                                  : row.supplyStatus === 'Moderate'
                                    ? 'text-[#7A4100]'
                                    : 'text-[#B42318]'
                              }`}
                            >
                              {row.supplyStatus}
                            </span>
                            <span className="block font-mono text-[10px] text-[#526058] tabular-nums">
                              {row.liveTotalQty.toLocaleString('en-KE')} {row.benchmark.unit}
                            </span>
                          </td>
                          <td className="py-3 px-5 text-right no-print">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenMarketplaceFiltered(
                                  row.benchmark.matchKeywords[0],
                                  row.benchmark.category
                                );
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#EDF5F0] whitespace-nowrap"
                            >
                              View Lots
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Cards */}
              <div className="md:hidden divide-y divide-[#E4EAE2]">
                {filteredRows.map((row) => {
                  const isActive = row.benchmark.id === spotlightRow.benchmark.id;
                  return (
                    <div
                      key={row.benchmark.id}
                      onClick={() => {
                        setSelectedCommodityId(row.benchmark.id);
                        setActiveWeekIndex(TREND_PERIOD_LABELS.length - 1);
                      }}
                      className={`p-4 space-y-2.5 cursor-pointer ${
                        isActive ? 'bg-[#EDF5F0]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#14281D]">
                            {row.benchmark.name}
                          </p>
                          <p className="text-[11px] text-[#526058]">
                            {row.benchmark.category} · {row.supplyStatus} ·{' '}
                            <span className="font-mono text-[#1B6B3A]">
                              {row.benchmark.shortcodeHint}
                            </span>
                          </p>
                        </div>
                        <TrendIndicator pct={row.weekChangePct} />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[#526058]">HarvestLine Avg</span>
                          <p className="font-mono font-bold tabular-nums text-[#14281D]">
                            {row.liveAvgUsd !== null
                              ? `${formatPrice(row.liveAvgUsd)}/${row.benchmark.unit}`
                              : 'No live lots'}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-[#526058]">
                            {selectedHubInfo.shortLabel} Mid
                          </span>
                          <p className="font-mono font-semibold tabular-nums text-[#4B5B51]">
                            {formatPrice(row.benchmarkMidUsd)}/{row.benchmark.unit}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Farmer Harvest Value Estimator */}
      <section className="bg-white border border-[#DCE3DA] rounded-2xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center no-print">
        <div className="lg:col-span-4 space-y-1">
          <h3 className="font-display text-xl font-bold text-[#14281D]">
            Harvest Value Estimator
          </h3>
          <p className="text-xs text-[#4B5B51] leading-relaxed">
            Estimate expected lot payout before publishing to HarvestLine using live asking averages or {selectedHubInfo.label} wholesale bands.
          </p>
        </div>

        <div className="lg:col-span-3 space-y-1">
          <label
            htmlFor="calc-qty-input"
            className="text-xs font-semibold text-[#14281D] block"
          >
            Quantity ({spotlightRow.benchmark.unit}s of{' '}
            {spotlightRow.benchmark.name.split(' (')[0]})
          </label>
          <input
            id="calc-qty-input"
            type="number"
            min={1}
            max={100000}
            value={calcQty}
            onChange={(e) => setCalcQty(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-sm font-bold tabular-nums text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
          />
        </div>

        <div className="lg:col-span-3 grid grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-[#526058]">At Live Avg</span>
            <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#1B6B3A]">
              {estLiveUsd !== null ? formatPrice(estLiveUsd) : formatPrice(estMidUsd)}
            </p>
          </div>
          <div>
            <span className="text-[#526058]">Wholesale Range</span>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#14281D]">
              {formatPrice(estLowUsd)} – {formatPrice(estHighUsd)}
            </p>
          </div>
        </div>

        <div className="lg:col-span-2 flex lg:justify-end">
          <button
            type="button"
            onClick={onOpenSellDesk}
            className="w-full lg:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] transition-colors whitespace-nowrap"
          >
            List Harvest
          </button>
        </div>
      </section>

      <p className="text-[11px] text-[#526058] leading-relaxed">
        Methodology note: HarvestLine averages, stock counts, and supply statuses are computed live from active platform listings. Regional wholesale bands and 8-week curves represent curated weekly Kenya reference benchmarks for comparison across Nairobi, Nakuru, Mombasa, Kisumu, Eldoret, and Kisii hubs (FX reference {USD_TO_KES_RATE} KES per USD).
      </p>
    </div>
  );
};
