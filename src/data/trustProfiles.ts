import type {
  ProduceOrder,
  RiderProfile,
  TrustProfileMetrics,
  TrustVerificationLevel,
} from '../types/marketplace';
import { PARTNER_RIDERS } from '../utils/riderMatching';

interface BaselineTrustRecord {
  completedDeliveries: number;
  onTimeRatePct: number;
  returnClaimRatePct: number;
  verificationLevel: TrustVerificationLevel;
  verificationLabel: string;
  responseHint: string;
  memberSince: string;
  zone: string;
  specialties: string[];
}

const SELLER_BASELINES: Record<string, BaselineTrustRecord> = {
  starter_farm_nakuru: {
    completedDeliveries: 248,
    onTimeRatePct: 96.4,
    returnClaimRatePct: 1.6,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Farm',
    responseHint: 'Replies in ~20 mins',
    memberSince: 'Mar 2024',
    zone: 'Nakuru North / Wakulima Hub',
    specialties: ['Graded Roma Tomatoes', 'Shaded Sukuma Wiki', 'Same-day crates'],
  },
  starter_farm_eldoret: {
    completedDeliveries: 192,
    onTimeRatePct: 97.9,
    returnClaimRatePct: 0.9,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Co-op',
    responseHint: 'Replies in ~30 mins',
    memberSince: 'Jan 2024',
    zone: 'Eldoret West / Grain Silo',
    specialties: ['Moisture-tested maize ≤13%', 'Bulk 90 kg sacks', 'Aflatoxin-screened'],
  },
  starter_farm_muranga: {
    completedDeliveries: 164,
    onTimeRatePct: 95.1,
    returnClaimRatePct: 2.1,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Orchard',
    responseHint: 'Replies in ~25 mins',
    memberSince: 'May 2024',
    zone: 'Murang’a Hills / Kandara',
    specialties: ['Clipped Hass Avocados', 'Export-grade sorting', 'Stem-intact crates'],
  },
  starter_farm_kisii: {
    completedDeliveries: 138,
    onTimeRatePct: 94.2,
    returnClaimRatePct: 1.8,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Smallholders',
    responseHint: 'Replies in ~35 mins',
    memberSince: 'Jun 2024',
    zone: 'Kisii Central / Daraja Mbili',
    specialties: ['Winnowed Rosecoco beans', 'Stone-free grading', 'Cured tubers'],
  },
  starter_farm_nyeri: {
    completedDeliveries: 215,
    onTimeRatePct: 98.1,
    returnClaimRatePct: 1.2,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Cold-Chain Verified',
    responseHint: 'Replies in ~15 mins',
    memberSince: 'Feb 2024',
    zone: 'Nyeri South / Highland Dairy',
    specialties: ['4°C chilled raw milk', 'Morning sealed cans', 'Cooperative tested'],
  },
  starter_farm_kisumu_fish: {
    completedDeliveries: 309,
    onTimeRatePct: 96.8,
    returnClaimRatePct: 1.4,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Cold-Chain Verified Co-op',
    responseHint: 'Replies in ~15 mins',
    memberSince: 'Dec 2023',
    zone: 'Kisumu Dunga Beach Landing',
    specialties: ['Iced Nile Tilapia crates', 'Blast-chilled fillets', 'QR ice-seal tags'],
  },
  central_hub_packed: {
    completedDeliveries: 540,
    onTimeRatePct: 97.6,
    returnClaimRatePct: 1.1,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Central Hub Desk',
    responseHint: 'Dispatches daily 06:00–19:00',
    memberSince: 'Oct 2023',
    zone: 'Nairobi Central Consolidated Hub',
    specialties: ['Small household packs', 'Multi-farm variety boxes', 'Same-day urban boda'],
  },
};

const RIDER_BASELINES: Record<string, BaselineTrustRecord> = {
  rider_boda_nbo_1: {
    completedDeliveries: 412,
    onTimeRatePct: 97.1,
    returnClaimRatePct: 0.7,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Rider',
    responseHint: 'Picks up within 12 mins',
    memberSince: 'Nov 2023',
    zone: 'Nairobi / Central Hub',
    specialties: ['Fragile tomato crates', 'Insulated small packs', 'PIN handover trained'],
  },
  rider_boda_nbo_2: {
    completedDeliveries: 298,
    onTimeRatePct: 98.3,
    returnClaimRatePct: 0.5,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Cold-Box Verified Rider',
    responseHint: 'Picks up within 10 mins',
    memberSince: 'Feb 2024',
    zone: 'Kilimani / Westlands',
    specialties: ['Insulated fish & dairy box', 'Apartment drop-offs', 'Zero tamper history'],
  },
  rider_boda_nkr_1: {
    completedDeliveries: 245,
    onTimeRatePct: 95.8,
    returnClaimRatePct: 1.1,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Rider',
    responseHint: 'Picks up within 18 mins',
    memberSince: 'Apr 2024',
    zone: 'Nakuru / Limuru Corridor',
    specialties: ['Dawn farm-gate runs', 'Highland road reliable', 'SMS status updates'],
  },
  rider_pickup_nbo_1: {
    completedDeliveries: 186,
    onTimeRatePct: 96.2,
    returnClaimRatePct: 1.0,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Driver',
    responseHint: 'Confirms slots in ~20 mins',
    memberSince: 'Jan 2024',
    zone: 'Central Hub / Murang’a / Nyeri',
    specialties: ['Multi-crate hotel restocks', 'Covered weatherproof bed', 'Weighbridge verified'],
  },
  rider_pickup_nkr_1: {
    completedDeliveries: 154,
    onTimeRatePct: 94.9,
    returnClaimRatePct: 1.3,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Hub Verified Driver',
    responseHint: 'Confirms slots in ~25 mins',
    memberSince: 'May 2024',
    zone: 'Nakuru / Eldoret / Kisumu',
    specialties: ['Rift Valley corridor pools', 'Shared freight manifests', 'Produce crate straps'],
  },
  rider_lorry_1: {
    completedDeliveries: 94,
    onTimeRatePct: 96.0,
    returnClaimRatePct: 0.9,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Bulk Freight Verified',
    responseHint: 'Schedules 24h ahead',
    memberSince: 'Mar 2024',
    zone: 'Nairobi / Mombasa / Nakuru',
    specialties: ['5-ton tarpaulin freight', 'Inter-county bulk haul', 'Sealed waybill handover'],
  },
  rider_lorry_2: {
    completedDeliveries: 121,
    onTimeRatePct: 97.4,
    returnClaimRatePct: 0.8,
    verificationLevel: 'hub_verified',
    verificationLabel: 'Bulk Freight Verified',
    responseHint: 'Schedules same-day / 24h',
    memberSince: 'Dec 2023',
    zone: 'Eldoret / Kisii / Kisumu / Central Hub',
    specialties: ['90 kg grain sack stacks', 'Moisture-protected tarp', 'Co-op bulk drops'],
  },
};

export function computeSellerTrustProfile(
  farmerId: string,
  farmName: string,
  farmerName: string,
  district: string,
  orders: ProduceOrder[]
): TrustProfileMetrics {
  const baseline = SELLER_BASELINES[farmerId];
  const relevant = orders.filter((o) => o.farmerId === farmerId);
  const liveDelivered = relevant.filter((o) => o.status === 'delivered').length;
  const liveDisputed = relevant.filter((o) => o.status === 'disputed').length;

  if (baseline) {
    const totalDeliveries = baseline.completedDeliveries + liveDelivered;
    const estDisputes =
      Math.round((baseline.completedDeliveries * baseline.returnClaimRatePct) / 100) +
      liveDisputed;
    const claimRate =
      totalDeliveries + liveDisputed > 0
        ? Number(((estDisputes / (totalDeliveries + liveDisputed)) * 100).toFixed(1))
        : baseline.returnClaimRatePct;
    const onTimeAdj =
      liveDisputed > 0
        ? Math.max(80, Number((baseline.onTimeRatePct - liveDisputed * 0.6).toFixed(1)))
        : baseline.onTimeRatePct;

    return {
      id: farmerId,
      name: farmName || farmerName || 'Partner Farm',
      role: 'seller',
      subtitle: `Managed by ${farmerName || 'Grower Desk'}`,
      zone: baseline.zone || district,
      completedDeliveries: totalDeliveries,
      onTimeRatePct: onTimeAdj,
      returnClaimRatePct: claimRate,
      verificationLevel: baseline.verificationLevel,
      verificationLabel: baseline.verificationLabel,
      responseHint: baseline.responseHint,
      memberSince: baseline.memberSince,
      specialties: baseline.specialties,
      liveOrdersCount: relevant.length,
      liveDeliveredCount: liveDelivered,
      liveDisputedCount: liveDisputed,
    };
  }

  // Dynamic account profile derived from real live completed orders
  const finishedOrDisputed = liveDelivered + liveDisputed;
  const claimRate =
    finishedOrDisputed > 0
      ? Number(((liveDisputed / finishedOrDisputed) * 100).toFixed(1))
      : 0;
  const onTimeRate =
    liveDelivered > 0
      ? Number((Math.max(85, 100 - claimRate * 0.8)).toFixed(1))
      : 100;
  const level: TrustVerificationLevel =
    liveDelivered >= 5 ? 'partner_active' : 'new_account';

  return {
    id: farmerId,
    name: farmName || farmerName || 'Registered Seller',
    role: 'seller',
    subtitle: `Account seller · ${farmerName || 'HarvestLine Member'}`,
    zone: district || 'Kenya Marketplace',
    completedDeliveries: liveDelivered,
    onTimeRatePct: liveDelivered > 0 ? onTimeRate : 0,
    returnClaimRatePct: claimRate,
    verificationLevel: level,
    verificationLabel: liveDelivered >= 5 ? 'Active Track Record' : 'Registered Account',
    responseHint: 'Live platform history',
    memberSince: 'Active member',
    specialties: ['Escrow-eligible orders', 'PIN handover verified'],
    liveOrdersCount: relevant.length,
    liveDeliveredCount: liveDelivered,
    liveDisputedCount: liveDisputed,
  };
}

export function computeRiderTrustProfile(
  rider: RiderProfile,
  orders: ProduceOrder[]
): TrustProfileMetrics {
  const baseline = RIDER_BASELINES[rider.id];
  const matchedOrders = orders.filter(
    (o) =>
      (o.assignedRiderVehiclePlate &&
        o.assignedRiderVehiclePlate.toUpperCase() === rider.plate.toUpperCase()) ||
      (o.assignedRiderName && o.assignedRiderName.toLowerCase() === rider.name.toLowerCase())
  );
  const liveDelivered = matchedOrders.filter((o) => o.status === 'delivered').length;
  const liveDisputed = matchedOrders.filter((o) => o.status === 'disputed').length;

  const baseTrips = baseline ? baseline.completedDeliveries : rider.completedTrips;
  const totalDeliveries = baseTrips + liveDelivered;
  const baseClaimPct = baseline ? baseline.returnClaimRatePct : 1.0;
  const estDisputes = Math.round((baseTrips * baseClaimPct) / 100) + liveDisputed;
  const claimRate =
    totalDeliveries + liveDisputed > 0
      ? Number(((estDisputes / (totalDeliveries + liveDisputed)) * 100).toFixed(1))
      : baseClaimPct;

  return {
    id: rider.id,
    name: rider.name,
    role: 'rider',
    subtitle: `${rider.vehicleLabel} · ${rider.plate}`,
    zone: baseline?.zone || rider.hubZone,
    completedDeliveries: totalDeliveries,
    onTimeRatePct: baseline?.onTimeRatePct ?? 95.5,
    returnClaimRatePct: claimRate,
    verificationLevel: baseline?.verificationLevel ?? 'hub_verified',
    verificationLabel: baseline?.verificationLabel ?? 'Hub Verified Courier',
    responseHint: baseline?.responseHint || rider.etaNote,
    memberSince: baseline?.memberSince || '2024',
    specialties: baseline?.specialties || [`Up to ${rider.maxWeightKg} kg payload`, 'Direct phone dispatch'],
    liveOrdersCount: matchedOrders.length,
    liveDeliveredCount: liveDelivered,
    liveDisputedCount: liveDisputed,
  };
}

export function findRiderProfileByNameOrPlate(
  name?: string,
  plate?: string
): RiderProfile | null {
  if (!name && !plate) return null;
  const normPlate = plate?.trim().toUpperCase();
  const normName = name?.trim().toLowerCase();
  return (
    PARTNER_RIDERS.find(
      (r) =>
        (normPlate && r.plate.toUpperCase() === normPlate) ||
        (normName && r.name.toLowerCase() === normName)
    ) || null
  );
}
