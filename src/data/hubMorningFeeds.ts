import type { HubPriceFeed } from '../types/marketplace';
import { COMMODITY_BENCHMARKS, MARKET_HUBS } from './marketBenchmarks';

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Curated morning market desk quotes matching real Kenya aggregation hubs and
 * COMMODITY_BENCHMARKS IDs so Market Prices immediately shows live morning
 * reports alongside weekly reference bands.
 */
export function buildStarterHubMorningFeeds(): HubPriceFeed[] {
  const today = getTodayIso();
  const baseMs = Date.now() - 1000 * 60 * 95;

  const findBm = (id: string) => COMMODITY_BENCHMARKS.find((b) => b.id === id);
  const findHub = (key: string) => MARKET_HUBS.find((h) => h.key === key);

  const specs: Array<{
    id: string;
    hubKey: HubPriceFeed['hubKey'];
    commodityId: string;
    lowAdj: number;
    midAdj: number;
    highAdj: number;
    supplyLevel: HubPriceFeed['supplyLevel'];
    clerkName: string;
    notes: string;
    minsAgo: number;
  }> = [
    {
      id: 'feed_nbo_tom_crate',
      hubKey: 'nairobi',
      commodityId: 'tomatoes_crate',
      lowAdj: 1.04,
      midAdj: 1.07,
      highAdj: 1.09,
      supplyLevel: 'Moderate',
      clerkName: 'Wakulima Morning Desk',
      notes: 'Early Lorries arrived 05:30 from Kirinyaga & Loitoktok; firm Grade 1 crates brisk.',
      minsAgo: 55,
    },
    {
      id: 'feed_nkr_tom_crate',
      hubKey: 'nakuru',
      commodityId: 'tomatoes_crate',
      lowAdj: 0.9,
      midAdj: 0.92,
      highAdj: 0.95,
      supplyLevel: 'Abundant',
      clerkName: 'Nakuru Hub Clerk',
      notes: 'Strong Subukia & Rongai morning volumes pushing crate bids slightly below weekly mid.',
      minsAgo: 80,
    },
    {
      id: 'feed_eld_maize_sack',
      hubKey: 'eldoret',
      commodityId: 'maize_sack',
      lowAdj: 0.87,
      midAdj: 0.89,
      highAdj: 0.92,
      supplyLevel: 'Abundant',
      clerkName: 'Eldoret Grain Desk',
      notes: 'Moisture-tested ≤13% yellow maize steady at gate weighing bridge.',
      minsAgo: 110,
    },
    {
      id: 'feed_ksm_tilapia_crate',
      hubKey: 'kisumu',
      commodityId: 'tilapia_crate',
      lowAdj: 0.86,
      midAdj: 0.89,
      highAdj: 0.92,
      supplyLevel: 'Moderate',
      clerkName: 'Dunga Beach Landing Desk',
      notes: 'Fresh lake landings iced at 06:00; insulated crates ready for Nairobi haulage.',
      minsAgo: 68,
    },
    {
      id: 'feed_mba_avo_crate',
      hubKey: 'mombasa',
      commodityId: 'avocados_crate',
      lowAdj: 1.14,
      midAdj: 1.18,
      highAdj: 1.21,
      supplyLevel: 'Tight',
      clerkName: 'Kongowea Clerk Office',
      notes: 'Limited coastal arrivals this morning; export-grade Hass crates clearing quickly.',
      minsAgo: 42,
    },
    {
      id: 'feed_ksi_beans_kg',
      hubKey: 'kisii',
      commodityId: 'beans_kg',
      lowAdj: 0.88,
      midAdj: 0.9,
      highAdj: 0.94,
      supplyLevel: 'Abundant',
      clerkName: 'Daraja Mbili Clerk',
      notes: 'Clean winnowed Rosecoco lots plentiful from highland cooperative deliveries.',
      minsAgo: 125,
    },
  ];

  const out: HubPriceFeed[] = [];
  for (const s of specs) {
    const bm = findBm(s.commodityId);
    const hub = findHub(s.hubKey);
    if (!bm || !hub) continue;
    out.push({
      id: s.id,
      hubKey: s.hubKey,
      hubName: hub.label,
      commodityId: bm.id,
      commodityName: bm.name,
      unit: bm.unit,
      priceDate: today,
      morningLowUsd: Number((bm.wholesaleLowUsd * s.lowAdj).toFixed(2)),
      morningMidUsd: Number((bm.wholesaleMidUsd * s.midAdj).toFixed(2)),
      morningHighUsd: Number((bm.wholesaleHighUsd * s.highAdj).toFixed(2)),
      supplyLevel: s.supplyLevel,
      clerkId: 'starter_hub_desk',
      clerkName: s.clerkName,
      verified: true,
      notes: s.notes,
      status: 'active',
      createdAtMs: baseMs - s.minsAgo * 60 * 1000,
      updatedAtMs: baseMs - s.minsAgo * 60 * 1000,
      isStarterSample: true,
    });
  }
  return out;
}

export function getLatestFeedForCommodityHub(
  feeds: HubPriceFeed[],
  commodityId: string,
  hubKey: string
): HubPriceFeed | null {
  const active = feeds.filter((f) => f.status === 'active' && f.commodityId === commodityId);
  const matchingHub = hubKey === 'all' ? active : active.filter((f) => f.hubKey === hubKey);
  if (matchingHub.length === 0) return null;
  return [...matchingHub].sort((a, b) => {
    const dateCmp = b.priceDate.localeCompare(a.priceDate);
    if (dateCmp !== 0) return dateCmp;
    return (b.createdAtMs || 0) - (a.createdAtMs || 0);
  })[0];
}
