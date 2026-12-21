import type {
  CartEntry,
  DeliveryVehicleType,
  ProduceUnit,
  RiderProfile,
} from '../types/marketplace';

interface Coordinates {
  lat: number;
  lng: number;
}

export const UNIT_WEIGHT_KG: Record<ProduceUnit, number> = {
  kg: 1,
  bunch: 1.2,
  liter: 1.03,
  crate: 22,
  sack: 90,
  piece: 0.65,
};

const LOCATION_COORDS: Record<string, Coordinates> = {
  // Hubs & farm origin districts
  'central consolidated hub': { lat: -1.2921, lng: 36.8219 },
  nairobi: { lat: -1.2921, lng: 36.8219 },
  'nakuru north': { lat: -0.3031, lng: 36.08 },
  nakuru: { lat: -0.3031, lng: 36.08 },
  'eldoret west': { lat: 0.5143, lng: 35.2698 },
  eldoret: { lat: 0.5143, lng: 35.2698 },
  'muranga hills': { lat: -0.7839, lng: 37.004 },
  muranga: { lat: -0.7839, lng: 37.004 },
  'kisii central': { lat: -0.6817, lng: 34.7667 },
  kisii: { lat: -0.6817, lng: 34.7667 },
  'nyeri south': { lat: -0.4197, lng: 36.9553 },
  nyeri: { lat: -0.4197, lng: 36.9553 },
  limuru: { lat: -1.1072, lng: 36.6421 },
  'kisumu dunga beach': { lat: -0.1419, lng: 34.7364 },
  'homa bay': { lat: -0.5273, lng: 34.4571 },
  naivasha: { lat: -0.7172, lng: 36.431 },
  // Urban delivery destinations
  'nairobi cbd / westlands': { lat: -1.2641, lng: 36.8048 },
  'kilimani / kileleshwa': { lat: -1.2896, lng: 36.7831 },
  'kasarani / thika rd': { lat: -1.2219, lng: 36.8961 },
  'mombasa nyali': { lat: -4.0273, lng: 39.7134 },
  mombasa: { lat: -4.0273, lng: 39.7134 },
  'kisumu milimani': { lat: -0.1022, lng: 34.7617 },
  kisumu: { lat: -0.1022, lng: 34.7617 },
};

function findCoords(label: string): Coordinates | null {
  const clean = label.trim().toLowerCase();
  if (!clean) return null;
  if (LOCATION_COORDS[clean]) return LOCATION_COORDS[clean];
  for (const [key, coords] of Object.entries(LOCATION_COORDS)) {
    if (clean.includes(key) || key.includes(clean)) {
      return coords;
    }
  }
  return null;
}

function haversineKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return r * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function estimateRouteDistanceKm(
  originDistrict: string,
  destinationZone: string
): number {
  const origin = findCoords(originDistrict);
  const dest = findCoords(destinationZone);
  if (!origin || !dest) return 18;
  const straight = haversineKm(origin, dest);
  if (straight < 0.8) return 3.5;
  // Road winding factor ~1.28 over straight-line distance
  return Math.max(2, Number((straight * 1.28).toFixed(1)));
}

export function calculateCartWeightKg(cart: CartEntry[]): number {
  const total = cart.reduce((sum, entry) => {
    const unitKg = UNIT_WEIGHT_KG[entry.listing.unit] ?? 1;
    return sum + unitKg * entry.quantity;
  }, 0);
  return Math.max(0, Number(total.toFixed(1)));
}

export interface VehicleTierSpec {
  id: DeliveryVehicleType;
  label: string;
  shortLabel: string;
  capacityLabel: string;
  maxWeightKg: number;
  maxRecommendedKm: number;
  baseFeeUsd: number;
  perKmFeeUsd: number;
  minFeeUsd: number;
  description: string;
}

export const VEHICLE_TIERS: VehicleTierSpec[] = [
  {
    id: 'motorcycle',
    label: 'Motorcycle (Boda)',
    shortLabel: 'Motorcycle',
    capacityLabel: 'Up to 45 kg',
    maxWeightKg: 45,
    maxRecommendedKm: 40,
    baseFeeUsd: 1.55,
    perKmFeeUsd: 0.11,
    minFeeUsd: 1.55,
    description: 'Fast urban courier for small packs, variety baskets & single crates.',
  },
  {
    id: 'pickup',
    label: 'Pickup / Canter Van',
    shortLabel: 'Pickup',
    capacityLabel: 'Up to 450 kg',
    maxWeightKg: 450,
    maxRecommendedKm: 160,
    baseFeeUsd: 6.2,
    perKmFeeUsd: 0.27,
    minFeeUsd: 7.75,
    description: 'Covered farm pickup for multiple crates, 1–5 sacks & shop restocks.',
  },
  {
    id: 'lorry',
    label: 'Cargo Lorry (3–5 Ton)',
    shortLabel: 'Lorry',
    capacityLabel: '450 kg – 5,000 kg',
    maxWeightKg: 5000,
    maxRecommendedKm: 1000,
    baseFeeUsd: 15.5,
    perKmFeeUsd: 0.46,
    minFeeUsd: 19.38,
    description: 'Heavy-duty freight lorry for bulk grain sacks & inter-county hauls.',
  },
];

export const VEHICLE_LABEL_MAP: Record<DeliveryVehicleType, string> = {
  motorcycle: 'Motorcycle (Boda)',
  pickup: 'Pickup / Canter Van',
  lorry: 'Cargo Lorry (3–5 Ton)',
};

export interface VehicleOptionQuote extends VehicleTierSpec {
  estimatedFeeUsd: number;
  eligible: boolean;
  ineligibleReason?: string;
  etaLabel: string;
  isRecommended: boolean;
}

export function estimateVehicleFeeUsd(
  tier: VehicleTierSpec,
  distanceKm: number
): number {
  const safeKm = Math.max(1, distanceKm);
  const raw = tier.baseFeeUsd + safeKm * tier.perKmFeeUsd;
  return Number(Math.max(tier.minFeeUsd, raw).toFixed(2));
}

function estimateEtaLabel(
  vehicleType: DeliveryVehicleType,
  distanceKm: number
): string {
  const avgKmh =
    vehicleType === 'motorcycle' ? 32 : vehicleType === 'pickup' ? 42 : 36;
  const dispatchMins =
    vehicleType === 'motorcycle' ? 15 : vehicleType === 'pickup' ? 35 : 60;
  const totalMins = Math.round((distanceKm / avgKmh) * 60 + dispatchMins);
  if (totalMins < 60) return `${totalMins}–${totalMins + 15} mins`;
  const hrs = (totalMins / 60).toFixed(1).replace(/\.0$/, '');
  if (totalMins >= 360) {
    const minH = Math.floor(totalMins / 60);
    return `${minH}–${minH + 2} hrs freight`;
  }
  return `~${hrs} hrs`;
}

export function recommendVehicles(
  weightKg: number,
  distanceKm: number
): {
  recommendedType: DeliveryVehicleType;
  reason: string;
  options: VehicleOptionQuote[];
} {
  let recommendedType: DeliveryVehicleType = 'motorcycle';
  let reason = `Best match for ${weightKg} kg over ${distanceKm} km.`;

  if (weightKg > 450 || distanceKm > 160) {
    recommendedType = 'lorry';
    reason =
      weightKg > 450
        ? `Heavy load (${weightKg} kg) requires a Cargo Lorry.`
        : `Long inter-county route (${distanceKm} km) best suits a Cargo Lorry.`;
  } else if (weightKg > 45 || distanceKm > 40) {
    recommendedType = 'pickup';
    reason =
      weightKg > 45
        ? `Medium load (${weightKg} kg) exceeds motorcycle capacity — Pickup recommended.`
        : `Regional distance (${distanceKm} km) is safer and faster by Pickup.`;
  } else {
    recommendedType = 'motorcycle';
    reason = `Light load (${weightKg} kg) over ${distanceKm} km — fast Motorcycle delivery.`;
  }

  const options: VehicleOptionQuote[] = VEHICLE_TIERS.map((tier) => {
    const overweight = weightKg > tier.maxWeightKg;
    const tooFarForBike = tier.id === 'motorcycle' && distanceKm > 65;
    const eligible = !overweight && !tooFarForBike;
    const ineligibleReason = overweight
      ? `Exceeds ${tier.maxWeightKg} kg limit`
      : tooFarForBike
        ? 'Distance over 65 km — choose Pickup or Lorry'
        : undefined;

    return {
      ...tier,
      estimatedFeeUsd: estimateVehicleFeeUsd(tier, distanceKm),
      eligible,
      ineligibleReason,
      etaLabel: estimateEtaLabel(tier.id, distanceKm),
      isRecommended: tier.id === recommendedType,
    };
  });

  return { recommendedType, reason, options };
}

export const PARTNER_RIDERS: RiderProfile[] = [
  {
    id: 'rider_boda_nbo_1',
    name: 'Brian Otieno',
    vehicleType: 'motorcycle',
    vehicleLabel: 'Boxer 150cc Cargo Bike',
    plate: 'KMFC 482J',
    phone: '+254 712 418 209',
    hubZone: 'Nairobi / Central Hub',
    maxWeightKg: 45,
    completedTrips: 412,
    etaNote: '10 mins from Central Hub',
  },
  {
    id: 'rider_boda_nbo_2',
    name: 'Faith Njeri',
    vehicleType: 'motorcycle',
    vehicleLabel: 'Honda Ace Insulated Box',
    plate: 'KMGK 109B',
    phone: '+254 720 683 514',
    hubZone: 'Kilimani / Westlands',
    maxWeightKg: 45,
    completedTrips: 298,
    etaNote: '12 mins from Westlands',
  },
  {
    id: 'rider_boda_nkr_1',
    name: 'Dennis Kibet',
    vehicleType: 'motorcycle',
    vehicleLabel: 'TVS HLX Farm Carrier',
    plate: 'KMEU 774P',
    phone: '+254 701 924 118',
    hubZone: 'Nakuru / Limuru Corridor',
    maxWeightKg: 45,
    completedTrips: 245,
    etaNote: 'Near Nakuru North Stage',
  },
  {
    id: 'rider_pickup_nbo_1',
    name: 'Joseph Mwangi',
    vehicleType: 'pickup',
    vehicleLabel: 'Isuzu D-Max Single Cab',
    plate: 'KDJ 319M',
    phone: '+254 722 504 881',
    hubZone: 'Central Hub / Muranga / Nyeri',
    maxWeightKg: 450,
    completedTrips: 186,
    etaNote: 'Dispatches from Agro-Hub Lane',
  },
  {
    id: 'rider_pickup_nkr_1',
    name: 'Pauline Chebet',
    vehicleType: 'pickup',
    vehicleLabel: 'Toyota Hilux Covered Bed',
    plate: 'KDM 842X',
    phone: '+254 714 291 660',
    hubZone: 'Nakuru / Eldoret / Kisumu',
    maxWeightKg: 450,
    completedTrips: 154,
    etaNote: 'Rift Valley Highway Hub',
  },
  {
    id: 'rider_lorry_1',
    name: 'Hassan Abdallah',
    vehicleType: 'lorry',
    vehicleLabel: 'Isuzu FRR 5-Ton Tarpaulin',
    plate: 'KDG 605T',
    phone: '+254 733 740 129',
    hubZone: 'Nairobi / Mombasa / Nakuru',
    maxWeightKg: 5000,
    completedTrips: 94,
    etaNote: 'Inter-county dispatch bay',
  },
  {
    id: 'rider_lorry_2',
    name: 'Stephen Mutua',
    vehicleType: 'lorry',
    vehicleLabel: 'Mitsubishi Canter 3.5-Ton',
    plate: 'KDL 228K',
    phone: '+254 725 811 430',
    hubZone: 'Eldoret / Kisii / Kisumu / Central Hub',
    maxWeightKg: 3500,
    completedTrips: 121,
    etaNote: 'Wholesale grain & produce freight',
  },
];

export function getMatchingRiders(
  vehicleType: DeliveryVehicleType,
  originDistrict: string,
  destinationZone: string
): RiderProfile[] {
  const haystack = `${originDistrict} ${destinationZone}`.toLowerCase();
  const matching = PARTNER_RIDERS.filter((r) => r.vehicleType === vehicleType);

  return [...matching].sort((a, b) => {
    const score = (r: RiderProfile) => {
      const zoneTokens = r.hubZone.toLowerCase().split(/[\s/]+/).filter(Boolean);
      let s = 0;
      for (const tok of zoneTokens) {
        if (tok.length >= 4 && haystack.includes(tok)) s += 2;
      }
      return s;
    };
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return b.completedTrips - a.completedTrips;
  });
}
