import {
  type ProduceCategory,
  type ProduceListing,
  type ProduceUnit,
} from '../types/marketplace';
import {
  convertUsdToCurrency,
  USD_TO_KES_RATE,
  type CurrencyCode,
} from '../utils/currency';

export type MarketHubKey =
  | 'all'
  | 'nairobi'
  | 'nakuru'
  | 'mombasa'
  | 'kisumu'
  | 'eldoret'
  | 'kisii';

export interface MarketHubInfo {
  key: MarketHubKey;
  label: string;
  shortLabel: string;
  region: string;
  aggregationHubId?: string;
}

export const MARKET_HUBS: MarketHubInfo[] = [
  { key: 'all', label: 'All Kenya Hubs (Avg)', shortLabel: 'All Hubs', region: 'National' },
  {
    key: 'nairobi',
    label: 'Nairobi Wakulima',
    shortLabel: 'Nairobi',
    region: 'Nairobi Metro',
    aggregationHubId: 'hub_nairobi_wakulima',
  },
  {
    key: 'nakuru',
    label: 'Nakuru Wakulima',
    shortLabel: 'Nakuru',
    region: 'Rift Valley',
    aggregationHubId: 'hub_nakuru_wakulima',
  },
  {
    key: 'mombasa',
    label: 'Mombasa Kongowea',
    shortLabel: 'Mombasa',
    region: 'Coast',
    aggregationHubId: 'hub_mombasa_kongowea',
  },
  {
    key: 'kisumu',
    label: 'Kisumu Dunga / Kibuye',
    shortLabel: 'Kisumu',
    region: 'Lake Victoria',
    aggregationHubId: 'hub_kisumu_dunga',
  },
  {
    key: 'eldoret',
    label: 'Eldoret Main & Silo',
    shortLabel: 'Eldoret',
    region: 'North Rift',
    aggregationHubId: 'hub_eldoret_grain',
  },
  {
    key: 'kisii',
    label: 'Kisii Daraja Mbili',
    shortLabel: 'Kisii',
    region: 'Nyanza Highlands',
    aggregationHubId: 'hub_kisii_daraja',
  },
];

export const TREND_PERIOD_LABELS = [
  'Nov W1',
  'Nov W2',
  'Nov W3',
  'Nov W4',
  'Dec W1',
  'Dec W2',
  'Dec W3',
  'This Wk',
] as const;

export interface CommodityBenchmark {
  id: string;
  name: string;
  category: ProduceCategory;
  unit: ProduceUnit;
  packContext: string;
  shortcodeHint: string;
  matchKeywords: string[];
  wholesaleLowUsd: number;
  wholesaleMidUsd: number;
  wholesaleHighUsd: number;
  marketMultipliers: Record<Exclude<MarketHubKey, 'all'>, number>;
  weeklySeriesUsd: [number, number, number, number, number, number, number, number];
  seasonLabel: 'Peak Supply' | 'Steady Supply' | 'Tightening' | 'High Demand';
  outlookNote: string;
  farmerTip: string;
}

export const COMMODITY_BENCHMARKS: CommodityBenchmark[] = [
  {
    id: 'tomatoes_crate',
    name: 'Roma Tomatoes (Crate)',
    category: 'Vegetables',
    unit: 'crate',
    packContext: 'Approx. 22 kg wooden crate',
    shortcodeHint: 'TOM1',
    matchKeywords: ['tomato', 'roma'],
    wholesaleLowUsd: 21.0,
    wholesaleMidUsd: 24.8,
    wholesaleHighUsd: 28.5,
    marketMultipliers: {
      nairobi: 1.05,
      nakuru: 0.91,
      mombasa: 1.16,
      kisumu: 1.04,
      eldoret: 0.95,
      kisii: 1.02,
    },
    weeklySeriesUsd: [21.6, 22.4, 23.1, 22.8, 23.9, 24.5, 24.1, 24.8],
    seasonLabel: 'High Demand',
    outlookNote:
      'Festive urban kitchen demand is lifting Grade 1 crate bids in Nairobi and Mombasa while Rift Valley harvests stay steady.',
    farmerTip:
      'Firm, stem-free graded crates command 8–12% premiums at Nairobi Wakulima and Mombasa Kongowea.',
  },
  {
    id: 'tomatoes_kg',
    name: 'Roma Tomatoes (Small Pack)',
    category: 'Vegetables',
    unit: 'kg',
    packContext: '1 kg retail/household pack',
    shortcodeHint: 'PTOM',
    matchKeywords: ['tomato', 'roma'],
    wholesaleLowUsd: 1.25,
    wholesaleMidUsd: 1.55,
    wholesaleHighUsd: 1.85,
    marketMultipliers: {
      nairobi: 1.06,
      nakuru: 0.92,
      mombasa: 1.14,
      kisumu: 1.02,
      eldoret: 0.94,
      kisii: 0.98,
    },
    weeklySeriesUsd: [1.32, 1.38, 1.4, 1.44, 1.48, 1.52, 1.5, 1.55],
    seasonLabel: 'High Demand',
    outlookNote:
      'Household 1 kg packs track wholesale crate movements closely with minimal spread when packed at the central hub.',
    farmerTip:
      'Consolidating loose tomatoes into uniform 1 kg packs unlocks faster urban doorstep turnover.',
  },
  {
    id: 'kale_bunch',
    name: 'Sukuma Wiki (Kale)',
    category: 'Vegetables',
    unit: 'bunch',
    packContext: 'Fresh tied morning bunch',
    shortcodeHint: 'PKAL',
    matchKeywords: ['sukuma', 'kale', 'greens'],
    wholesaleLowUsd: 0.55,
    wholesaleMidUsd: 0.72,
    wholesaleHighUsd: 0.9,
    marketMultipliers: {
      nairobi: 1.04,
      nakuru: 0.89,
      mombasa: 1.18,
      kisumu: 0.96,
      eldoret: 0.9,
      kisii: 0.92,
    },
    weeklySeriesUsd: [0.68, 0.7, 0.74, 0.72, 0.71, 0.73, 0.72, 0.72],
    seasonLabel: 'Steady Supply',
    outlookNote:
      'Consistent morning supply from Limuru, Nakuru, and highland smallholders keeps urban bunch prices balanced.',
    farmerTip:
      'Early dawn cutting and shaded transport preserve crispness and cut rejection rates below 3%.',
  },
  {
    id: 'maize_sack',
    name: 'Dry Yellow Maize (90 kg Sack)',
    category: 'Grains',
    unit: 'sack',
    packContext: '90 kg woven sack · ≤13% moisture',
    shortcodeHint: 'MAI2',
    matchKeywords: ['maize', 'corn'],
    wholesaleLowUsd: 34.5,
    wholesaleMidUsd: 39.2,
    wholesaleHighUsd: 43.8,
    marketMultipliers: {
      nairobi: 1.06,
      nakuru: 0.96,
      mombasa: 1.12,
      kisumu: 1.03,
      eldoret: 0.88,
      kisii: 1.0,
    },
    weeklySeriesUsd: [41.5, 41.0, 40.4, 39.8, 39.5, 39.0, 39.3, 39.2],
    seasonLabel: 'Peak Supply',
    outlookNote:
      'North Rift post-harvest shelling keeps Eldoret and Nakuru well stocked, softening bulk sack prices 5.5% since November.',
    farmerTip:
      'Moisture-tested (≤13%) aflatoxin-free lots hold stronger prices for millers and poultry cooperatives.',
  },
  {
    id: 'maize_kg',
    name: 'Dry Yellow Maize (Small Pack)',
    category: 'Grains',
    unit: 'kg',
    packContext: 'Per kg clean shelled grain',
    shortcodeHint: 'PMAI',
    matchKeywords: ['maize', 'corn'],
    wholesaleLowUsd: 0.92,
    wholesaleMidUsd: 1.14,
    wholesaleHighUsd: 1.32,
    marketMultipliers: {
      nairobi: 1.05,
      nakuru: 0.94,
      mombasa: 1.13,
      kisumu: 1.02,
      eldoret: 0.89,
      kisii: 0.98,
    },
    weeklySeriesUsd: [1.22, 1.2, 1.18, 1.16, 1.15, 1.15, 1.13, 1.14],
    seasonLabel: 'Peak Supply',
    outlookNote:
      'Household small bags remain competitively priced as clean dry grain arrives from Uasin Gishu depots.',
    farmerTip:
      'Re-bagging tested bulk grain into 2 kg pouches captures higher per-kg margins in urban estates.',
  },
  {
    id: 'avocados_crate',
    name: 'Hass Avocados (Crate)',
    category: 'Fruits',
    unit: 'crate',
    packContext: 'Clipped export-grade crate',
    shortcodeHint: 'AVO3',
    matchKeywords: ['avocado', 'hass'],
    wholesaleLowUsd: 25.0,
    wholesaleMidUsd: 29.8,
    wholesaleHighUsd: 34.0,
    marketMultipliers: {
      nairobi: 1.04,
      nakuru: 0.96,
      mombasa: 1.15,
      kisumu: 1.05,
      eldoret: 1.02,
      kisii: 0.92,
    },
    weeklySeriesUsd: [26.2, 26.8, 27.5, 28.0, 28.4, 28.9, 29.4, 29.8],
    seasonLabel: 'Tightening',
    outlookNote:
      'Off-season tapering in Murang’a and Kisii orchards is tightening crate volumes, driving a 13.7% climb over 8 weeks.',
    farmerTip:
      'Clipped fruits with intact stems earn top export-adjacent bids; keep unripe lots clearly labeled in title.',
  },
  {
    id: 'avocados_kg',
    name: 'Hass Avocados (Small Pack)',
    category: 'Fruits',
    unit: 'kg',
    packContext: '3–4 avocados (approx. 1 kg)',
    shortcodeHint: 'PAVO',
    matchKeywords: ['avocado', 'hass'],
    wholesaleLowUsd: 1.6,
    wholesaleMidUsd: 1.98,
    wholesaleHighUsd: 2.35,
    marketMultipliers: {
      nairobi: 1.05,
      nakuru: 0.95,
      mombasa: 1.14,
      kisumu: 1.04,
      eldoret: 1.01,
      kisii: 0.91,
    },
    weeklySeriesUsd: [1.72, 1.78, 1.82, 1.85, 1.88, 1.92, 1.95, 1.98],
    seasonLabel: 'Tightening',
    outlookNote:
      'Steady urban demand for mixed-ripeness 1 kg packs supports gradual upward firmness through late December.',
    farmerTip:
      'Sorting lots into ripe-today and firm/unripe grades cuts buyer returns and speeds dispatch.',
  },
  {
    id: 'onions_tubers_kg',
    name: 'Red Onions & Sweet Potatoes',
    category: 'Tubers',
    unit: 'kg',
    packContext: 'Cured per kg wholesale/pack',
    shortcodeHint: 'SWT4',
    matchKeywords: ['onion', 'potato', 'tuber', 'sweet'],
    wholesaleLowUsd: 1.85,
    wholesaleMidUsd: 2.28,
    wholesaleHighUsd: 2.68,
    marketMultipliers: {
      nairobi: 1.06,
      nakuru: 0.93,
      mombasa: 1.15,
      kisumu: 1.01,
      eldoret: 0.95,
      kisii: 0.97,
    },
    weeklySeriesUsd: [2.12, 2.15, 2.2, 2.24, 2.22, 2.25, 2.26, 2.28],
    seasonLabel: 'Steady Supply',
    outlookNote:
      'Well-cured Red Creole onions store cleanly, keeping regional spreads narrow outside coastal haulage.',
    farmerTip:
      'Curing onions 48 hours before bagging reduces transit weight loss and moisture claims.',
  },
  {
    id: 'beans_kg',
    name: 'Rosecoco Dry Beans',
    category: 'Legumes',
    unit: 'kg',
    packContext: 'Winnowed dry beans per kg',
    shortcodeHint: 'BEA5',
    matchKeywords: ['bean', 'rosecoco', 'legume'],
    wholesaleLowUsd: 2.45,
    wholesaleMidUsd: 2.92,
    wholesaleHighUsd: 3.35,
    marketMultipliers: {
      nairobi: 1.05,
      nakuru: 0.97,
      mombasa: 1.13,
      kisumu: 0.98,
      eldoret: 0.95,
      kisii: 0.89,
    },
    weeklySeriesUsd: [2.85, 2.86, 2.9, 2.88, 2.92, 2.94, 2.9, 2.92],
    seasonLabel: 'Steady Supply',
    outlookNote:
      'Kisii highland lots remain the most price-competitive source ahead of Q1 planting demand.',
    farmerTip:
      'Clean, stone-free winnowed beans command a 10% retail premium over unsorted bags.',
  },
  {
    id: 'milk_liter',
    name: 'Chilled Raw Milk',
    category: 'Dairy & Eggs',
    unit: 'liter',
    packContext: '4°C chilled whole milk per liter',
    shortcodeHint: 'MLK6',
    matchKeywords: ['milk', 'dairy'],
    wholesaleLowUsd: 1.15,
    wholesaleMidUsd: 1.48,
    wholesaleHighUsd: 1.75,
    marketMultipliers: {
      nairobi: 1.07,
      nakuru: 0.92,
      mombasa: 1.18,
      kisumu: 1.03,
      eldoret: 0.88,
      kisii: 0.96,
    },
    weeklySeriesUsd: [1.4, 1.41, 1.42, 1.45, 1.44, 1.46, 1.47, 1.48],
    seasonLabel: 'Tightening',
    outlookNote:
      'Cooler highland grazing output is keeping morning chilled milk cans firm across Nyeri and Nakuru hubs.',
    farmerTip:
      'Chilling to 4°C within 2 hours of milking qualifies lots for sealed morning urban routes.',
  },
  {
    id: 'tilapia_crate',
    name: 'Whole Nile Tilapia (Bulk Crate)',
    category: 'Fish & Seafood',
    unit: 'crate',
    packContext: '22 kg iced insulated crate',
    shortcodeHint: 'FSH1',
    matchKeywords: ['tilapia', 'fish'],
    wholesaleLowUsd: 52.0,
    wholesaleMidUsd: 60.5,
    wholesaleHighUsd: 68.0,
    marketMultipliers: {
      nairobi: 1.12,
      nakuru: 1.04,
      mombasa: 1.18,
      kisumu: 0.88,
      eldoret: 1.0,
      kisii: 0.94,
    },
    weeklySeriesUsd: [56.8, 57.5, 58.2, 58.9, 59.4, 60.0, 59.8, 60.5],
    seasonLabel: 'High Demand',
    outlookNote:
      'Kisumu Dunga Beach remains the lowest-cost landing hub; crushed-ice cold chain adds haulage value into Nairobi.',
    farmerTip:
      'Include ice-seal timestamps and QR lot tags so hotel and bulk buyers verify freshness on arrival.',
  },
  {
    id: 'tilapia_kg',
    name: 'Fresh Lake Tilapia (Cleaned)',
    category: 'Fish & Seafood',
    unit: 'kg',
    packContext: 'Per kg gutted & iced',
    shortcodeHint: 'PFSK',
    matchKeywords: ['tilapia'],
    wholesaleLowUsd: 4.1,
    wholesaleMidUsd: 4.75,
    wholesaleHighUsd: 5.45,
    marketMultipliers: {
      nairobi: 1.08,
      nakuru: 1.02,
      mombasa: 1.16,
      kisumu: 0.86,
      eldoret: 0.98,
      kisii: 0.93,
    },
    weeklySeriesUsd: [4.42, 4.48, 4.55, 4.6, 4.62, 4.68, 4.7, 4.75],
    seasonLabel: 'High Demand',
    outlookNote:
      'Pre-cleaned chilled tilapia orders climb sharply on weekends and holiday weeks across urban estates.',
    farmerTip:
      'Offering cleaned 1 kg packs alongside whole pieces lifts average order value with zero extra spoilage.',
  },
  {
    id: 'perch_kg',
    name: 'Nile Perch Fillets',
    category: 'Fish & Seafood',
    unit: 'kg',
    packContext: 'Boneless blast-chilled fillet',
    shortcodeHint: 'FSH2',
    matchKeywords: ['perch', 'fillet'],
    wholesaleLowUsd: 5.6,
    wholesaleMidUsd: 6.45,
    wholesaleHighUsd: 7.3,
    marketMultipliers: {
      nairobi: 1.1,
      nakuru: 1.03,
      mombasa: 1.15,
      kisumu: 0.87,
      eldoret: 0.99,
      kisii: 0.94,
    },
    weeklySeriesUsd: [6.05, 6.12, 6.18, 6.22, 6.3, 6.35, 6.4, 6.45],
    seasonLabel: 'Tightening',
    outlookNote:
      'Hospitality restocking supports steady upward pricing on trimmed boneless Lake Victoria fillets.',
    farmerTip:
      'Food-grade insulated liners and 2-hour rejection windows protect cold-chain seller payouts.',
  },
];

export interface ComputedCommodityMarketRow {
  benchmark: CommodityBenchmark;
  activeLots: ProduceListing[];
  liveLotCount: number;
  liveTotalQty: number;
  liveAvgUsd: number | null;
  liveMinUsd: number | null;
  liveMaxUsd: number | null;
  bestListing: ProduceListing | null;
  benchmarkLowUsd: number;
  benchmarkMidUsd: number;
  benchmarkHighUsd: number;
  seriesUsd: number[];
  weekChangePct: number;
  eightWeekChangePct: number;
  spreadVsBenchmarkPct: number | null;
  supplyStatus: 'High Supply' | 'Moderate' | 'Tight Supply' | 'No Live Lots';
  lowestHubKey: Exclude<MarketHubKey, 'all'>;
  highestHubKey: Exclude<MarketHubKey, 'all'>;
}

function doesListingMatchBenchmark(
  listing: ProduceListing,
  benchmark: CommodityBenchmark
): boolean {
  if (listing.unit !== benchmark.unit) return false;
  if (listing.category !== benchmark.category) return false;
  const haystack = `${listing.title} ${listing.shortcode} ${listing.description}`.toLowerCase();
  if (benchmark.matchKeywords.some((kw) => haystack.includes(kw))) {
    return true;
  }
  return false;
}

export function computeCommodityMarketRows(
  listings: ProduceListing[],
  selectedHub: MarketHubKey
): ComputedCommodityMarketRow[] {
  const activeOnly = listings.filter((l) => l.status === 'active');

  return COMMODITY_BENCHMARKS.map((benchmark) => {
    const matched = activeOnly.filter((l) => doesListingMatchBenchmark(l, benchmark));
    const inStockMatched = matched.filter(
      (l) => l.availableQty > 0 && l.availableQty >= l.minOrderQty
    );
    const pool = inStockMatched.length > 0 ? inStockMatched : matched;

    const liveLotCount = matched.length;
    const liveTotalQty = matched.reduce((sum, l) => sum + Math.max(0, l.availableQty), 0);
    const liveAvgUsd =
      pool.length > 0
        ? pool.reduce((sum, l) => sum + l.pricePerUnit, 0) / pool.length
        : null;
    const liveMinUsd =
      pool.length > 0 ? Math.min(...pool.map((l) => l.pricePerUnit)) : null;
    const liveMaxUsd =
      pool.length > 0 ? Math.max(...pool.map((l) => l.pricePerUnit)) : null;
    const bestListing =
      inStockMatched.length > 0
        ? [...inStockMatched].sort((a, b) => a.pricePerUnit - b.pricePerUnit)[0]
        : matched[0] || null;

    const hubMult =
      selectedHub === 'all' ? 1 : benchmark.marketMultipliers[selectedHub];
    const benchmarkLowUsd = Number((benchmark.wholesaleLowUsd * hubMult).toFixed(2));
    const benchmarkMidUsd = Number((benchmark.wholesaleMidUsd * hubMult).toFixed(2));
    const benchmarkHighUsd = Number((benchmark.wholesaleHighUsd * hubMult).toFixed(2));
    const seriesUsd = benchmark.weeklySeriesUsd.map((pt) =>
      Number((pt * hubMult).toFixed(2))
    );

    const prevWk = seriesUsd[seriesUsd.length - 2];
    const curWk = seriesUsd[seriesUsd.length - 1];
    const firstWk = seriesUsd[0];
    const weekChangePct = prevWk > 0 ? ((curWk - prevWk) / prevWk) * 100 : 0;
    const eightWeekChangePct = firstWk > 0 ? ((curWk - firstWk) / firstWk) * 100 : 0;
    const spreadVsBenchmarkPct =
      liveAvgUsd !== null && benchmarkMidUsd > 0
        ? ((liveAvgUsd - benchmarkMidUsd) / benchmarkMidUsd) * 100
        : null;

    let supplyStatus: ComputedCommodityMarketRow['supplyStatus'] = 'No Live Lots';
    if (liveLotCount > 0) {
      if (liveTotalQty <= 0) {
        supplyStatus = 'Tight Supply';
      } else if (
        benchmark.unit === 'crate' || benchmark.unit === 'sack'
          ? liveTotalQty >= 35
          : liveTotalQty >= 120
      ) {
        supplyStatus = 'High Supply';
      } else if (
        benchmark.unit === 'crate' || benchmark.unit === 'sack'
          ? liveTotalQty >= 12
          : liveTotalQty >= 40
      ) {
        supplyStatus = 'Moderate';
      } else {
        supplyStatus = 'Tight Supply';
      }
    }

    const hubEntries = (
      Object.entries(benchmark.marketMultipliers) as Array<
        [Exclude<MarketHubKey, 'all'>, number]
      >
    ).sort((a, b) => a[1] - b[1]);

    return {
      benchmark,
      activeLots: matched,
      liveLotCount,
      liveTotalQty,
      liveAvgUsd,
      liveMinUsd,
      liveMaxUsd,
      bestListing,
      benchmarkLowUsd,
      benchmarkMidUsd,
      benchmarkHighUsd,
      seriesUsd,
      weekChangePct,
      eightWeekChangePct,
      spreadVsBenchmarkPct,
      supplyStatus,
      lowestHubKey: hubEntries[0][0],
      highestHubKey: hubEntries[hubEntries.length - 1][0],
    };
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildMarketDataCsv(
  rows: ComputedCommodityMarketRow[],
  currency: CurrencyCode,
  hubLabel: string
): string {
  const headers = [
    'Commodity',
    'Category',
    'Unit',
    'Market Hub',
    `Live HarvestLine Avg (${currency})`,
    `Wholesale Low (${currency})`,
    `Wholesale Mid (${currency})`,
    `Wholesale High (${currency})`,
    'Spread vs Benchmark (%)',
    '7-Day Trend (%)',
    '8-Week Trend (%)',
    'Live Stock Qty',
    'Active Lots',
    'Supply Status',
    'Season Note',
    'Reference FX (KES/USD)',
  ];

  const lines = rows.map((r) => [
    r.benchmark.name,
    r.benchmark.category,
    r.benchmark.unit,
    hubLabel,
    r.liveAvgUsd !== null ? convertUsdToCurrency(r.liveAvgUsd, currency) : 'N/A',
    convertUsdToCurrency(r.benchmarkLowUsd, currency),
    convertUsdToCurrency(r.benchmarkMidUsd, currency),
    convertUsdToCurrency(r.benchmarkHighUsd, currency),
    r.spreadVsBenchmarkPct !== null ? r.spreadVsBenchmarkPct.toFixed(1) : 'N/A',
    r.weekChangePct.toFixed(1),
    r.eightWeekChangePct.toFixed(1),
    r.liveTotalQty,
    r.liveLotCount,
    r.supplyStatus,
    r.benchmark.seasonLabel,
    USD_TO_KES_RATE,
  ]);

  return [
    headers.map(escapeCsvCell).join(','),
    ...lines.map((line) => line.map(escapeCsvCell).join(',')),
  ].join('\r\n');
}
