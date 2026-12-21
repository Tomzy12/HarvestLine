import type { ProduceCategory } from '../types/marketplace';

export interface AggregationHub {
  id: string;
  dockCode: string;
  name: string;
  town: string;
  region: string;
  addressHint: string;
  lat: number;
  lng: number;
  operatingHours: string;
  facilities: string[];
  matchKeywords: string[];
  preferredCategories?: ProduceCategory[];
}

export const AGGREGATION_HUBS: AggregationHub[] = [
  {
    id: 'hub_nakuru_wakulima',
    dockCode: 'NKR-01',
    name: 'Nakuru Wakulima Aggregation Hub',
    town: 'Nakuru',
    region: 'Rift Valley',
    addressHint: 'Off Geoffrey Kamau Ave, Gate B Weighbridge',
    lat: -0.2833,
    lng: 36.0667,
    operatingHours: '5:30 AM – 6:30 PM',
    facilities: ['Weighbridge', 'Crate Bay', 'Lorry Dock'],
    matchKeywords: ['nakuru', 'naivasha', 'gilgil', 'molo', 'njoro', 'rift valley'],
    preferredCategories: ['Vegetables', 'Tubers'],
  },
  {
    id: 'hub_eldoret_grain',
    dockCode: 'ELD-01',
    name: 'Eldoret Grain & Silo Aggregation Depot',
    town: 'Eldoret',
    region: 'North Rift',
    addressHint: 'Uganda Rd Industrial Spur, Silo Bay 3',
    lat: 0.5143,
    lng: 35.2698,
    operatingHours: '6:00 AM – 6:00 PM',
    facilities: ['Moisture Lab', 'Weighbridge', 'Sack Stacking Bay'],
    matchKeywords: ['eldoret', 'kitale', 'kapsabet', 'iten', 'uasin gishu', 'north rift'],
    preferredCategories: ['Grains', 'Legumes'],
  },
  {
    id: 'hub_muranga_makuyu',
    dockCode: 'MKY-01',
    name: 'Makuyu Market Aggregation Depot',
    town: 'Makuyu',
    region: "Murang'a Corridor",
    addressHint: 'Kenol–Makuyu Highway, Cooperative Packhouse Shed 2',
    lat: -0.9035,
    lng: 37.1856,
    operatingHours: '5:30 AM – 6:00 PM',
    facilities: ['Avocado Grading', 'Crate Bay', 'Pickup Loading'],
    matchKeywords: ['makuyu', 'muranga', "murang'a", 'kandara', 'maragua', 'kenol', 'thika'],
    preferredCategories: ['Fruits', 'Vegetables'],
  },
  {
    id: 'hub_muranga_town',
    dockCode: 'MRG-02',
    name: "Murang'a Town Wholesale Consolidation Hub",
    town: "Murang'a",
    region: "Murang'a Corridor",
    addressHint: "Murang'a Municipal Market, North Gate Bay 1",
    lat: -0.721,
    lng: 37.1526,
    operatingHours: '6:00 AM – 6:00 PM',
    facilities: ['Weighbridge', 'Shaded Stall Bay', 'Pickup Dock'],
    matchKeywords: ["murang'a", 'muranga', 'kangema', 'kahuro', 'mathioya'],
  },
  {
    id: 'hub_kisii_daraja',
    dockCode: 'KSI-01',
    name: 'Kisii Daraja Mbili Consolidation Depot',
    town: 'Kisii',
    region: 'Nyanza Highlands',
    addressHint: 'Kisii–Kisumu Rd, Wholesale Produce Yard C',
    lat: -0.6817,
    lng: 34.7667,
    operatingHours: '5:30 AM – 6:30 PM',
    facilities: ['Dry Sack Store', 'Weighbridge', 'Lorry Dock'],
    matchKeywords: ['kisii', 'nyamira', 'ogembo', 'suneka', 'daraja mbili'],
    preferredCategories: ['Legumes', 'Tubers', 'Fruits'],
  },
  {
    id: 'hub_keumbu_market',
    dockCode: 'KMB-01',
    name: 'Keumbu Market Collection Center',
    town: 'Keumbu',
    region: 'Kisii / Keroka Corridor',
    addressHint: 'Keumbu–Keroka Highway, Farmers Shed A',
    lat: -0.7478,
    lng: 34.855,
    operatingHours: '6:00 AM – 5:30 PM',
    facilities: ['Sorting Shed', 'Crate Bay', 'Pickup Point'],
    matchKeywords: ['keumbu', 'keroka', 'birongo', 'nyaribari'],
  },
  {
    id: 'hub_keroka_hub',
    dockCode: 'KRK-02',
    name: 'Keroka Highway Aggregation Hub',
    town: 'Keroka',
    region: 'Kisii / Keroka Corridor',
    addressHint: 'Keroka Main Stage Annex, Bay 4',
    lat: -0.777,
    lng: 34.9467,
    operatingHours: '6:00 AM – 6:00 PM',
    facilities: ['Weighbridge', 'Cross-Dock Bay', 'Lorry Access'],
    matchKeywords: ['keroka', 'keumbu', 'sotik', 'borabu', 'nyamira'],
  },
  {
    id: 'hub_kisumu_dunga',
    dockCode: 'KSM-01',
    name: 'Kisumu Dunga Cold-Chain Fish Hub',
    town: 'Kisumu',
    region: 'Lake Victoria',
    addressHint: 'Dunga Beach Landing, Iced Fillet Cold Room 1',
    lat: -0.1419,
    lng: 34.7366,
    operatingHours: '4:30 AM – 5:30 PM',
    facilities: ['Cold Room (2°C)', 'Crushed Ice Station', 'Seal Bay'],
    matchKeywords: ['kisumu', 'dunga', 'lake victoria', 'homabay', 'homa bay', 'siaya', 'kondele'],
    preferredCategories: ['Fish & Seafood'],
  },
  {
    id: 'hub_nyeri_karatina',
    dockCode: 'NYR-01',
    name: 'Nyeri–Karatina Farmers Aggregation Hub',
    town: 'Karatina',
    region: 'Mt. Kenya',
    addressHint: 'Karatina Open-Air Market, Chilled Milk & Veg Bay',
    lat: -0.4833,
    lng: 37.1333,
    operatingHours: '5:00 AM – 6:00 PM',
    facilities: ['Milk Chiller (4°C)', 'Crate Bay', 'Weighbridge'],
    matchKeywords: ['nyeri', 'karatina', 'othaya', 'nanyuki', 'kutus', 'kirinyaga'],
    preferredCategories: ['Dairy & Eggs', 'Vegetables'],
  },
  {
    id: 'hub_nairobi_wakulima',
    dockCode: 'NBI-01',
    name: 'Nairobi Central Consolidated Hub (Wakulima)',
    town: 'Nairobi',
    region: 'Nairobi Metro',
    addressHint: 'Haile Selassie Ave, Bulk Cross-Dock Gate 3',
    lat: -1.2884,
    lng: 36.8347,
    operatingHours: '4:30 AM – 7:30 PM',
    facilities: ['Cross-Dock Consolidation', 'Cold Store', 'Weighbridge', '24/7 Security'],
    matchKeywords: ['nairobi', 'westlands', 'kilimani', 'kasarani', 'wakulima', 'marikiti', 'kiambu', 'central'],
  },
  {
    id: 'hub_mombasa_kongowea',
    dockCode: 'MBA-01',
    name: 'Mombasa Kongowea Bulk Aggregation Hub',
    town: 'Mombasa',
    region: 'Coast',
    addressHint: 'Kongowea Wholesale Market, Gate 5 Loading Dock',
    lat: -4.0341,
    lng: 39.6836,
    operatingHours: '5:00 AM – 7:00 PM',
    facilities: ['Cold Room', 'Bulk Lorry Bay', 'Weighbridge'],
    matchKeywords: ['mombasa', 'nyali', 'kongowea', 'kilifi', 'malindi', 'coast'],
  },
];

export function findHubById(hubId?: string | null): AggregationHub | undefined {
  if (!hubId) return undefined;
  return AGGREGATION_HUBS.find((h) => h.id === hubId);
}

export function findHubByText(text?: string | null): AggregationHub | undefined {
  if (!text) return undefined;
  const lower = text.trim().toLowerCase();
  if (!lower) return undefined;
  return (
    AGGREGATION_HUBS.find(
      (h) =>
        h.id === lower ||
        h.name.toLowerCase() === lower ||
        h.dockCode.toLowerCase() === lower
    ) ||
    AGGREGATION_HUBS.find((h) =>
      h.matchKeywords.some((kw) => lower.includes(kw))
    )
  );
}

export function getRecommendedHubs(
  originTexts: string[],
  categories: ProduceCategory[] = []
): AggregationHub[] {
  const combined = originTexts.join(' ').toLowerCase();
  const catSet = new Set(categories);

  const scored = AGGREGATION_HUBS.map((hub) => {
    let score = 0;
    if (hub.matchKeywords.some((kw) => combined.includes(kw))) {
      score += 5;
    }
    if (hub.preferredCategories?.some((c) => catSet.has(c))) {
      score += 2;
    }
    if (hub.id === 'hub_nairobi_wakulima') {
      score += 0.5;
    }
    return { hub, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.hub);
}

export function formatHubOptionLabel(hub: AggregationHub): string {
  return `${hub.name} (${hub.dockCode})`;
}
