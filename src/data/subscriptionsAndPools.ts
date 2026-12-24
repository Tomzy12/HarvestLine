import type {
  FreightPool,
  PoolVehicleType,
  ProduceCategory,
  ProduceUnit,
  SubscriptionAudience,
} from '../types/marketplace';
import { AGGREGATION_HUBS } from './aggregationHubs';

export interface SubscriptionPlanTemplate {
  id: string;
  shortcode: string;
  title: string;
  category: ProduceCategory;
  audienceType: SubscriptionAudience;
  audienceLabel: string;
  summaryText: string;
  itemsHighlight: string[];
  pricePerCycleUsd: number; // Base USD (converted cleanly via useCurrency)
  savingsPct: number;
  imageKey: string;
  recommendedFrequency: 'weekly' | 'biweekly' | 'monthly';
}

export interface HarvestPreOrderOffer {
  id: string;
  listingId: string;
  farmerId: string;
  farmName: string;
  farmerName: string;
  hubId: string;
  hubName: string;
  district: string;
  produceTitle: string;
  category: string;
  unit: ProduceUnit;
  unitPriceUsd: number;
  estimatedHarvestDate: string; // computed relative to today (YYYY-MM-DD)
  harvestLeadDays: number;
  availableToReserve: number;
  minReserveQty: number;
  alreadyReservedQty: number;
  depositOptions: Array<10 | 20 | 30>;
  imageKey: string;
  note: string;
}

export const DELIVERY_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export const POOL_DESTINATION_ZONES = [
  'Nairobi CBD / Westlands',
  'Kilimani / Kileleshwa',
  'Kasarani / Thika Rd',
  'Mombasa Nyali',
  'Kisumu Milimani',
  'Nakuru Town CBD',
] as const;

export const POOL_VEHICLE_SPECS: Record<
  PoolVehicleType,
  {
    label: string;
    labelSw: string;
    capacityKg: number;
    maxMembers: number;
    soloEstimateUsd: number;
    examplePlate: string;
  }
> = {
  pickup: {
    label: '1.2T Shared Pickup',
    labelSw: 'Pickup ya Pamoja (1.2T)',
    capacityKg: 1200,
    maxMembers: 10,
    soloEstimateUsd: 42,
    examplePlate: 'KDG 418M',
  },
  lorry: {
    label: '5T Consolidation Lorry',
    labelSw: 'Lori la Pamoja (5T)',
    capacityKg: 5000,
    maxMembers: 20,
    soloEstimateUsd: 118,
    examplePlate: 'KDC 892P',
  },
};

export function addDaysIso(daysFromNow: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysFromNow);
  return dt.toISOString().slice(0, 10);
}

export function getNextWeekdayIso(weekdayName: string): string {
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const target = Math.max(0, names.indexOf(weekdayName));
  const now = new Date();
  const current = now.getDay();
  let diff = target - current;
  if (diff <= 0) diff += 7;
  return addDaysIso(diff);
}

export function generateShortCode(prefix: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tail = '';
  for (let i = 0; i < 5; i++) {
    tail += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${prefix}-${tail}`;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanTemplate[] = [
  {
    id: 'sub_daily_essentials',
    shortcode: 'SUB1',
    title: 'Weekly Kitchen Essentials Basket',
    category: 'Vegetables',
    audienceType: 'household',
    audienceLabel: 'Household (2–4 people)',
    summaryText: '2 kg Roma tomatoes, 2 bunches sukuma wiki, 1 kg onions, 1 kg sweet potatoes, 1 kg Rosecoco beans & 2 L milk.',
    itemsHighlight: [
      '2 kg Grade-1 Roma Tomatoes',
      '2 bunches Fresh Sukuma Wiki',
      '1 kg Red Creole Onions & Sweet Potatoes',
      '1 kg Sorted Rosecoco Beans + 2 L Milk',
    ],
    pricePerCycleUsd: 9.8,
    savingsPct: 12,
    imageKey: 'mixed_basket',
    recommendedFrequency: 'weekly',
  },
  {
    id: 'sub_fish_and_greens',
    shortcode: 'SUB2',
    title: 'Lake Victoria Fish & Greens Box',
    category: 'Fish & Seafood',
    audienceType: 'household',
    audienceLabel: 'Family Cold-Chain Box',
    summaryText: '2 kg cleaned iced Nile tilapia, 2 bunches sukuma wiki, 1 kg Hass avocados, 1 kg tomatoes & lemons.',
    itemsHighlight: [
      '2 kg Cleaned Whole Nile Tilapia (iced)',
      '2 bunches Sukuma Wiki & Coriander',
      '1 kg Stem-Clipped Hass Avocados',
      '1 kg Roma Tomatoes',
    ],
    pricePerCycleUsd: 14.5,
    savingsPct: 10,
    imageKey: 'fresh_tilapia',
    recommendedFrequency: 'weekly',
  },
  {
    id: 'sub_hotel_kitchen',
    shortcode: 'SUB3',
    title: 'Hotel & Restaurant Wholesale Crate Plan',
    category: 'Vegetables',
    audienceType: 'restaurant_hotel',
    audienceLabel: 'Hospitality & Caterers',
    summaryText: '1 crate Roma tomatoes (22 kg), 10 kg onions & tubers, 10 kg Rosecoco beans & 10 kg iced Nile perch fillets.',
    itemsHighlight: [
      '1 Crate (22 kg) Firm Roma Tomatoes',
      '10 kg Cured Red Onions & Potatoes',
      '10 kg Sorted Dry Rosecoco Beans',
      '10 kg Cold-Chain Nile Perch Fillets',
    ],
    pricePerCycleUsd: 112,
    savingsPct: 15,
    imageKey: 'bulk_fish_crate',
    recommendedFrequency: 'weekly',
  },
  {
    id: 'sub_office_fruit',
    shortcode: 'SUB4',
    title: 'Office Pantry Fruit & Avocado Crate',
    category: 'Fruits',
    audienceType: 'office',
    audienceLabel: 'Teams (15–40 staff)',
    summaryText: '1 crate ripe Hass avocados (~18 kg) with mixed seasonal farm fruit delivered every Monday morning.',
    itemsHighlight: [
      '1 Crate Export-Grade Hass Avocados',
      'Mixed seasonal farm-picked fruit add-on',
      'Invoice receipt & escrow billing option',
    ],
    pricePerCycleUsd: 26.5,
    savingsPct: 11,
    imageKey: 'avocados',
    recommendedFrequency: 'biweekly',
  },
];

export const HARVEST_PREORDER_OFFERS: HarvestPreOrderOffer[] = [
  {
    id: 'pre_offer_avo_mky',
    listingId: 'starter_avo3',
    farmerId: 'starter_farm_muranga',
    farmName: 'Kandara Terrace Orchards',
    farmerName: 'Peter Mwangi',
    hubId: 'hub_muranga_makuyu',
    hubName: 'Makuyu Market Aggregation Depot',
    district: "Murang'a Hills",
    produceTitle: 'Upcoming Hass Avocado Harvest (Export Lot)',
    category: 'Fruits',
    unit: 'crate',
    unitPriceUsd: 26.5,
    estimatedHarvestDate: addDaysIso(10),
    harvestLeadDays: 10,
    availableToReserve: 40,
    minReserveQty: 1,
    alreadyReservedQty: 14,
    depositOptions: [10, 20, 30],
    imageKey: 'avocados',
    note: 'Guaranteed 22% oil-content picking. Lock price today before peak export demand raises rates.',
  },
  {
    id: 'pre_offer_fish_ksm',
    listingId: 'starter_fsh_bulk',
    farmerId: 'starter_farm_kisumu_fish',
    farmName: 'Lake Victoria Cold-Chain Co-op',
    farmerName: 'Beatrice Achieng',
    hubId: 'hub_kisumu_dunga',
    hubName: 'Kisumu Dunga Cold-Chain Fish Hub',
    district: 'Kisumu Dunga Beach',
    produceTitle: 'Dawn-Catch Iced Nile Tilapia (22 kg Crate)',
    category: 'Fish & Seafood',
    unit: 'crate',
    unitPriceUsd: 54,
    estimatedHarvestDate: addDaysIso(4),
    harvestLeadDays: 4,
    availableToReserve: 30,
    minReserveQty: 1,
    alreadyReservedQty: 11,
    depositOptions: [10, 20, 30],
    imageKey: 'bulk_fish_crate',
    note: 'Pre-book morning boat landings for weekend hotel menus and fishmonger stalls. Packed on crushed ice at 2°C.',
  },
  {
    id: 'pre_offer_tom_nkr',
    listingId: 'starter_tom1',
    farmerId: 'starter_farm_nakuru',
    farmName: 'Rift Valley Ridge Farm',
    farmerName: 'Grace Wanjiku',
    hubId: 'hub_nakuru_wakulima',
    hubName: 'Nakuru Wakulima Aggregation Hub',
    district: 'Nakuru North',
    produceTitle: 'Greenhouse Roma Tomatoes (Next Pick)',
    category: 'Vegetables',
    unit: 'crate',
    unitPriceUsd: 21.5,
    estimatedHarvestDate: addDaysIso(7),
    harvestLeadDays: 7,
    availableToReserve: 60,
    minReserveQty: 1,
    alreadyReservedQty: 26,
    depositOptions: [10, 20, 30],
    imageKey: 'tomatoes',
    note: 'Pre-order price locked 10% below spot wholesale for guaranteed kitchen & retail supply.',
  },
  {
    id: 'pre_offer_mai_eld',
    listingId: 'starter_mai2',
    farmerId: 'starter_farm_eldoret',
    farmName: 'Highland Grain Co-op',
    farmerName: 'Samuel Kiprop',
    hubId: 'hub_eldoret_grain',
    hubName: 'Eldoret Grain & Silo Aggregation Depot',
    district: 'Eldoret West',
    produceTitle: 'New-Season Yellow Maize (90 kg Sack)',
    category: 'Grains',
    unit: 'sack',
    unitPriceUsd: 35,
    estimatedHarvestDate: addDaysIso(18),
    harvestLeadDays: 18,
    availableToReserve: 120,
    minReserveQty: 2,
    alreadyReservedQty: 42,
    depositOptions: [10, 20, 30],
    imageKey: 'maize',
    note: 'Solar-dried to 13% moisture and aflatoxin-tested prior to hub dispatch.',
  },
];

export const STARTER_FREIGHT_POOLS: FreightPool[] = [
  {
    id: 'sample_pool_nkr_nbi',
    poolCode: 'POOL-NKR1',
    creatorId: 'starter_farm_nakuru',
    creatorName: 'Rift Valley Buyers Co-op',
    originHubId: 'hub_nakuru_wakulima',
    originHubName: 'Nakuru Wakulima Aggregation Hub',
    destinationZone: 'Nairobi CBD / Westlands',
    vehicleType: 'lorry',
    departureDate: addDaysIso(3),
    departureWindow: 'Early Morning (5:00 AM – 8:30 AM)',
    capacityKg: 5000,
    totalFreightCost: 112,
    reservedWeightKg: 2850,
    memberCount: 7,
    maxMembers: 16,
    status: 'open',
    isStarterSample: true,
    createdAtMs: Date.now() - 1000 * 60 * 60 * 8,
  },
  {
    id: 'sample_pool_ksm_kil',
    poolCode: 'POOL-KSM2',
    creatorId: 'starter_farm_kisumu_fish',
    creatorName: 'Kilimani Seafood Collective',
    originHubId: 'hub_kisumu_dunga',
    originHubName: 'Kisumu Dunga Cold-Chain Fish Hub',
    destinationZone: 'Kilimani / Kileleshwa',
    vehicleType: 'pickup',
    departureDate: addDaysIso(2),
    departureWindow: 'Dawn Cold Run (4:30 AM – 9:30 AM)',
    capacityKg: 1200,
    totalFreightCost: 68,
    reservedWeightKg: 760,
    memberCount: 5,
    maxMembers: 10,
    status: 'open',
    isStarterSample: true,
    createdAtMs: Date.now() - 1000 * 60 * 60 * 5,
  },
  {
    id: 'sample_pool_mky_nbi',
    poolCode: 'POOL-MKY3',
    creatorId: 'starter_farm_muranga',
    creatorName: 'Kasarani Green Grocers Group',
    originHubId: 'hub_muranga_makuyu',
    originHubName: 'Makuyu Market Aggregation Depot',
    destinationZone: 'Kasarani / Thika Rd',
    vehicleType: 'pickup',
    departureDate: addDaysIso(4),
    departureWindow: 'Morning Dispatch (6:00 AM – 8:30 AM)',
    capacityKg: 1200,
    totalFreightCost: 34,
    reservedWeightKg: 620,
    memberCount: 4,
    maxMembers: 10,
    status: 'open',
    isStarterSample: true,
    createdAtMs: Date.now() - 1000 * 60 * 60 * 12,
  },
  {
    id: 'sample_pool_eld_mba',
    poolCode: 'POOL-ELD4',
    creatorId: 'starter_farm_eldoret',
    creatorName: 'Coast Millers & Hotels Pool',
    originHubId: 'hub_eldoret_grain',
    originHubName: 'Eldoret Grain & Silo Aggregation Depot',
    destinationZone: 'Mombasa Nyali',
    vehicleType: 'lorry',
    departureDate: addDaysIso(6),
    departureWindow: 'Overnight Lorry (7:00 PM Departure)',
    capacityKg: 5000,
    totalFreightCost: 195,
    reservedWeightKg: 3400,
    memberCount: 6,
    maxMembers: 14,
    status: 'open',
    isStarterSample: true,
    createdAtMs: Date.now() - 1000 * 60 * 60 * 18,
  },
];

export interface PoolSplitEstimate {
  yourWeightKg: number;
  projectedTotalWeightKg: number;
  projectedMembers: number;
  proportionalShareUsd: number;
  equalShareUsd: number;
  costPerKgUsd: number;
  soloCostEstimateUsd: number;
  savingsUsd: number;
  savingsPct: number;
}

export function computePoolSplit(
  pool: Pick<
    FreightPool,
    'totalFreightCost' | 'reservedWeightKg' | 'memberCount' | 'vehicleType'
  >,
  pledgedWeightKg: number
): PoolSplitEstimate {
  const safeWeight = Math.max(5, Math.round(pledgedWeightKg));
  const projectedTotalWeightKg = Math.max(safeWeight, pool.reservedWeightKg + safeWeight);
  const projectedMembers = Math.max(1, pool.memberCount + 1);
  const proportionalShareUsd = Number(
    ((pool.totalFreightCost * safeWeight) / projectedTotalWeightKg).toFixed(2)
  );
  const equalShareUsd = Number((pool.totalFreightCost / projectedMembers).toFixed(2));
  const costPerKgUsd = Number((pool.totalFreightCost / projectedTotalWeightKg).toFixed(4));
  const soloCostEstimateUsd = Math.max(
    POOL_VEHICLE_SPECS[pool.vehicleType].soloEstimateUsd,
    Math.round(pool.totalFreightCost * 0.65)
  );
  const savingsUsd = Number(Math.max(0, soloCostEstimateUsd - proportionalShareUsd).toFixed(2));
  const savingsPct = Math.round(
    soloCostEstimateUsd > 0 ? (savingsUsd / soloCostEstimateUsd) * 100 : 0
  );
  return {
    yourWeightKg: safeWeight,
    projectedTotalWeightKg,
    projectedMembers,
    proportionalShareUsd,
    equalShareUsd,
    costPerKgUsd,
    soloCostEstimateUsd,
    savingsUsd,
    savingsPct,
  };
}

export function estimateFreightCostUsd(
  originHubId: string,
  destinationZone: string,
  vehicleType: PoolVehicleType
): number {
  const hub = AGGREGATION_HUBS.find((h) => h.id === originHubId);
  const base = vehicleType === 'lorry' ? 95 : 32;
  if (!hub) return base;
  const destLower = destinationZone.toLowerCase();
  if (destLower.includes('mombasa') && !hub.region.toLowerCase().includes('coast')) {
    return vehicleType === 'lorry' ? 195 : 92;
  }
  if (destLower.includes('kisumu') && !hub.region.toLowerCase().includes('lake')) {
    return vehicleType === 'lorry' ? 145 : 68;
  }
  if (hub.id === 'hub_kisumu_dunga' && destLower.includes('nairobi')) {
    return vehicleType === 'lorry' ? 138 : 66;
  }
  if (hub.id === 'hub_eldoret_grain' && destLower.includes('nairobi')) {
    return vehicleType === 'lorry' ? 132 : 62;
  }
  if (hub.id === 'hub_muranga_makuyu' && destLower.includes('nairobi')) {
    return vehicleType === 'lorry' ? 78 : 32;
  }
  return base;
}
