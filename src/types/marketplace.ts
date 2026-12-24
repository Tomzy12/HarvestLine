import type { Timestamp } from 'firebase/firestore';

export type ProduceCategory =
  | 'Vegetables'
  | 'Grains'
  | 'Fruits'
  | 'Tubers'
  | 'Legumes'
  | 'Dairy & Eggs'
  | 'Fish & Seafood';

export type ProduceUnit = 'kg' | 'crate' | 'sack' | 'liter' | 'bunch' | 'piece';

export type DeliveryMode =
  | 'Doorstep Delivery'
  | 'Market Hub Drop-off'
  | 'Regional Courier'
  | 'Farm Pickup';

export type PaymentMethod =
  | 'M-Pesa'
  | 'Airtel Money'
  | 'Cash on Delivery'
  | 'Mobile Money';

export type PaymentStatus =
  | 'awaiting_payment'
  | 'receipt_submitted'
  | 'escrow_held'
  | 'paid'
  | 'cod_due';

export type EscrowStatus =
  | 'none'
  | 'held'
  | 'released'
  | 'refund_pending'
  | 'refunded';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'in_transit'
  | 'delivered'
  | 'disputed'
  | 'cancelled';

export type OrderChannel = 'web' | 'sms' | 'offline_sync';

export type UserRole = 'buyer' | 'farmer' | 'both';

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  shortcodePattern: /^[A-Z0-9]{3,10}$/,
  orderCodePattern: /^[A-Z0-9-]+$/,
  phonePattern: /^[+0-9\s\-()]{7,24}$/,
  checkoutRequestIdPattern: /^[a-zA-Z0-9_-]+$/,
  maxNameLength: 80,
  maxFarmNameLength: 100,
  maxDistrictLength: 80,
  maxTitleLength: 80,
  maxDescriptionLength: 400,
  maxLandmarkLength: 160,
  maxDeliveryModesLength: 120,
  maxHarvestLabelLength: 40,
  maxSummaryLength: 180,
  maxMessageLength: 320,
  maxSmsLength: 160,
  maxPaymentRefLength: 64,
  maxCheckoutRequestIdLength: 80,
  maxPayerHintLength: 24,
  maxOrderItems: 10,
  maxContactChannelLength: 80,
  maxInquiryMessageLength: 600,
  maxClaimDescriptionLength: 400,
  maxClaimEvidenceLength: 180,
  maxSellerResponseLength: 320,
  maxHubIdLength: 64,
  maxHubNameLength: 100,
  maxPickupPointNoteLength: 120,
} as const;

export const SUPPORT_TOPICS = [
  'Order & Delivery',
  'M-Pesa / Airtel Payment',
  'Farmer Onboarding',
  'SMS Gateway',
  'General Inquiry',
] as const;

export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export interface SupportInquiry {
  id: string;
  userId: string;
  senderName: string;
  contactChannel: string;
  topic: SupportTopic;
  orderCode?: string;
  message: string;
  status: 'open' | 'in_review' | 'resolved';
  createdAtMs?: number;
  isLocalOnly?: boolean;
}

export const PRODUCE_CATEGORIES: ProduceCategory[] = [
  'Vegetables',
  'Grains',
  'Fruits',
  'Tubers',
  'Legumes',
  'Dairy & Eggs',
  'Fish & Seafood',
];

export const PRODUCE_UNITS: ProduceUnit[] = [
  'kg',
  'crate',
  'sack',
  'liter',
  'bunch',
  'piece',
];

export const DELIVERY_MODES: DeliveryMode[] = [
  'Doorstep Delivery',
  'Market Hub Drop-off',
  'Regional Courier',
  'Farm Pickup',
];

export const URBAN_DELIVERY_AREAS = [
  'Nairobi CBD / Westlands',
  'Kilimani / Kileleshwa',
  'Kasarani / Thika Rd',
  'Mombasa Nyali',
  'Kisumu Milimani',
] as const;

export const DELIVERY_WINDOWS = [
  'Same-Day Express (1–2 hrs)',
  'Evening Doorstep (5–8 PM)',
  'Next Morning (7–10 AM)',
] as const;

export const MOBILE_MONEY_CHANNELS = {
  mpesa: {
    label: 'M-Pesa',
    paybill: '522522',
    tillName: 'HARVESTLINE AGRO',
    ussd: '*334#',
  },
  airtel: {
    label: 'Airtel Money',
    merchantCode: 'HARVESTKE',
    ussd: '*185#',
  },
} as const;

export type StockBadgeState = 'in_stock' | 'low_stock' | 'out_of_stock';

export function getStockState(availableQty: number, minOrderQty: number): {
  state: StockBadgeState;
  label: string;
} {
  if (availableQty <= 0 || availableQty < minOrderQty) {
    return { state: 'out_of_stock', label: 'Out of Stock' };
  }
  if (availableQty <= minOrderQty * 3) {
    return { state: 'low_stock', label: 'Low Stock' };
  }
  return { state: 'in_stock', label: 'In Stock' };
}

export function maskPhoneNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\s+/g, '');
  if (digits.length <= 4) return digits;
  return `***${digits.slice(-4)}`;
}

export const CENTRAL_HUB_ID = 'harvestline_central_hub';
export const CENTRAL_HUB_NAME = 'HarvestLine Central Hub';

export type PackSizeFilter = 'all' | 'small_pack' | 'bulk';

export function isSmallPackListing(listing: ProduceListing): boolean {
  if (listing.farmerId === CENTRAL_HUB_ID) return true;
  if (
    (listing.unit === 'kg' ||
      listing.unit === 'bunch' ||
      listing.unit === 'liter' ||
      listing.unit === 'piece') &&
    listing.minOrderQty <= 3
  ) {
    return true;
  }
  return false;
}

export interface VarietyBasketPreset {
  id: string;
  shortcode: string;
  title: string;
  audienceLabel: string;
  summary: string;
  imageKey: string;
  items: Array<{ listingId: string; quantity: number }>;
}

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  farmName?: string;
  district: string;
  role: UserRole;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}

export interface UserPrivateContact {
  uid: string;
  phone: string;
  defaultLandmark: string;
  smsOptIn: boolean;
  updatedAt?: Timestamp | number;
}

export interface ProduceListing {
  id: string;
  farmerId: string;
  farmerName: string;
  farmName: string;
  district: string;
  shortcode: string;
  title: string;
  description: string;
  category: ProduceCategory;
  unit: ProduceUnit;
  pricePerUnit: number;
  availableQty: number;
  minOrderQty: number;
  harvestLabel: string;
  deliveryModes: string;
  aggregationHubId?: string;
  aggregationHubName?: string;
  pickupPointNote?: string;
  imageKey: string;
  status: 'active' | 'paused';
  isStarterFallback?: boolean;
  createdAtMs?: number;
}

export interface OrderItem {
  listingId: string;
  title: string;
  unit: ProduceUnit;
  quantity: number;
  unitPrice: number;
}

export type DeliveryVehicleType = 'motorcycle' | 'pickup' | 'lorry';

export interface RiderProfile {
  id: string;
  name: string;
  vehicleType: DeliveryVehicleType;
  vehicleLabel: string;
  plate: string;
  phone: string;
  hubZone: string;
  maxWeightKg: number;
  completedTrips: number;
  etaNote: string;
}

export type TradeAgreementTier = 'standard' | 'bulk_binding';

export type RejectReason =
  | 'wrong_item'
  | 'stale_or_spoiled'
  | 'underweight_short'
  | 'damaged_packaging'
  | 'quality_mismatch'
  | 'suspected_tampering';

export type ClaimResolution =
  | 'full_refund'
  | 'partial_refund'
  | 'replacement'
  | 'return_to_seller';

export type ClaimStatus =
  | 'open'
  | 'seller_accepted'
  | 'seller_countered'
  | 'resolved';

export interface OrderReturnClaim {
  id: string;
  orderCode: string;
  buyerId: string;
  farmerId: string;
  reason: RejectReason;
  requestedResolution: ClaimResolution;
  affectedItemTitle: string;
  affectedQty: number;
  description: string;
  evidenceNote?: string;
  sellerResponse?: string;
  status: ClaimStatus;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface ProduceOrder {
  id: string;
  orderCode: string;
  buyerId: string;
  buyerName: string;
  farmerId: string;
  farmName: string;
  items: OrderItem[];
  summaryText: string;
  totalAmount: number;
  deliveryMode: DeliveryMode;
  deliveryLandmark: string;
  aggregationHubId?: string;
  aggregationHubName?: string;
  pickupPointNote?: string;
  deliveryVehicle?: DeliveryVehicleType;
  deliveryDistanceKm?: number;
  deliveryWeightKg?: number;
  deliveryFee?: number;
  assignedRiderName?: string;
  assignedRiderVehiclePlate?: string;
  assignedRiderPhone?: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  escrowStatus?: EscrowStatus;
  mpesaCheckoutRequestId?: string;
  paymentReference?: string;
  payerHint?: string;
  channel: OrderChannel;
  status: OrderStatus;
  deliveryNote?: string;
  handoverPinHash?: string;
  handoverPinSubmitted?: string;
  agreementTier?: TradeAgreementTier;
  agreementVersion?: string;
  buyerAgreementAccepted?: boolean;
  sellerAgreementAccepted?: boolean;
  createdAtMs?: number;
  updatedAtMs?: number;
  isOfflineQueued?: boolean;
}

export interface OrderMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'buyer' | 'farmer';
  text: string;
  channel: 'web' | 'sms';
  createdAtMs?: number;
}

export interface SmsLogEntry {
  id: string;
  userId: string;
  rawCommand: string;
  replyText: string;
  intent: 'ORDER' | 'PRICE' | 'STATUS' | 'SELL' | 'HELP' | 'INVALID';
  orderCode?: string;
  createdAtMs?: number;
}

export interface CartEntry {
  listing: ProduceListing;
  quantity: number;
}

export interface QueuedOfflineOrder {
  localId: string;
  createdAtMs: number;
  channel: 'sms' | 'offline_sync';
  rawSmsCommand?: string;
  listingId: string;
  farmerId: string;
  farmName: string;
  items: OrderItem[];
  summaryText: string;
  totalAmount: number;
  deliveryMode: DeliveryMode;
  deliveryLandmark: string;
  aggregationHubId?: string;
  aggregationHubName?: string;
  pickupPointNote?: string;
  deliveryVehicle?: DeliveryVehicleType;
  deliveryDistanceKm?: number;
  deliveryWeightKg?: number;
  deliveryFee?: number;
  assignedRiderName?: string;
  assignedRiderVehiclePlate?: string;
  assignedRiderPhone?: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  escrowStatus?: EscrowStatus;
  mpesaCheckoutRequestId?: string;
  paymentReference?: string;
  payerHint?: string;
  buyerName: string;
  handoverPin?: string;
  agreementTier?: TradeAgreementTier;
  agreementVersion?: string;
  buyerAgreementAccepted?: boolean;
}

// --- Feature 3: Recurring Baskets & Harvest Pre-Orders ---

export type SubscriptionAudience = 'household' | 'restaurant_hotel' | 'office';
export type SubscriptionFrequency = 'weekly' | 'biweekly' | 'monthly';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

export interface BasketSubscription {
  id: string;
  buyerId: string;
  buyerName: string;
  basketId: string;
  basketTitle: string;
  summaryText: string;
  audienceType: SubscriptionAudience;
  frequency: SubscriptionFrequency;
  deliveryDay: string;
  deliveryWindow: string;
  deliveryMode: DeliveryMode;
  deliveryLandmark: string;
  pricePerCycle: number;
  status: SubscriptionStatus;
  nextDeliveryDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  createdAtMs?: number;
  updatedAtMs?: number;
  isStarterSample?: boolean;
}

export type PreOrderStatus =
  | 'reserved'
  | 'confirmed_by_farmer'
  | 'ready_for_pickup'
  | 'converted'
  | 'cancelled';

export interface HarvestPreOrder {
  id: string;
  reservationCode: string;
  buyerId: string;
  buyerName: string;
  farmerId: string;
  farmName: string;
  listingId: string;
  produceTitle: string;
  unit: ProduceUnit;
  reservedQty: number;
  unitPrice: number;
  totalAmount: number;
  targetHarvestDate: string; // YYYY-MM-DD
  deliveryMode: DeliveryMode;
  deliveryLandmark: string;
  depositPct: 10 | 20 | 30;
  depositAmount: number;
  status: PreOrderStatus;
  notes?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

// --- Feature 4: Group Buying & Shared Freight Pooling ---

export type PoolVehicleType = 'pickup' | 'lorry';
export type PoolMemberBusinessType = 'household' | 'restaurant' | 'retailer' | 'kiosk';
export type FreightPoolStatus = 'open' | 'locked' | 'dispatched' | 'completed' | 'cancelled';

export interface FreightPool {
  id: string;
  poolCode: string;
  creatorId: string;
  creatorName: string;
  originHubId: string;
  originHubName: string;
  destinationZone: string;
  vehicleType: PoolVehicleType;
  departureDate: string; // YYYY-MM-DD
  departureWindow: string;
  capacityKg: number;
  totalFreightCost: number; // USD base
  reservedWeightKg: number;
  memberCount: number;
  maxMembers: number;
  status: FreightPoolStatus;
  createdAtMs?: number;
  updatedAtMs?: number;
  isStarterSample?: boolean;
}

export interface FreightPoolMember {
  id: string;
  poolId: string;
  memberId: string;
  memberName: string;
  businessType: PoolMemberBusinessType;
  dropoffLandmark: string;
  pledgedWeightKg: number;
  produceSummary: string;
  estimatedShare: number; // USD base
  createdAtMs?: number;
}

// --- Feature 5: Farmer & Rider Trust Profiles ---

export type TrustVerificationLevel = 'hub_verified' | 'partner_active' | 'new_account';

export interface TrustProfileMetrics {
  id: string;
  name: string;
  role: 'seller' | 'rider';
  subtitle: string;
  zone: string;
  completedDeliveries: number;
  onTimeRatePct: number;
  returnClaimRatePct: number;
  verificationLevel: TrustVerificationLevel;
  verificationLabel: string;
  responseHint: string;
  memberSince: string;
  specialties: string[];
  liveOrdersCount: number;
  liveDeliveredCount: number;
  liveDisputedCount: number;
}

// --- Feature 6: Simple Farm Ledger & Co-op / SACCO Statements ---

export type LedgerEntryType = 'input_cost' | 'harvest_log' | 'payout' | 'other_income';

export interface FarmLedgerEntry {
  id: string;
  farmerId: string;
  entryType: LedgerEntryType;
  category: string;
  description: string;
  entryDate: string; // YYYY-MM-DD
  amountUsd: number;
  weightKg?: number;
  cropName?: string;
  orderCode?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

// --- Feature 7: Daily Price Alerts & Verified Hub Morning Feeds ---

export type FeedHubKey = 'nairobi' | 'nakuru' | 'mombasa' | 'kisumu' | 'eldoret' | 'kisii';
export type AlertHubKey = 'all' | FeedHubKey;
export type PriceAlertDirection = 'above' | 'below';
export type PriceAlertChannel = 'in_app' | 'sms';
export type PriceAlertStatus = 'active' | 'triggered' | 'paused';
export type HubSupplyLevel = 'Tight' | 'Moderate' | 'Abundant';

export interface PriceAlert {
  id: string;
  userId: string;
  commodityId: string;
  commodityName: string;
  hubKey: AlertHubKey;
  unit: ProduceUnit;
  direction: PriceAlertDirection;
  targetPriceUsd: number;
  channel: PriceAlertChannel;
  status: PriceAlertStatus;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface HubPriceFeed {
  id: string;
  hubKey: FeedHubKey;
  hubName: string;
  commodityId: string;
  commodityName: string;
  unit: ProduceUnit;
  priceDate: string; // YYYY-MM-DD
  morningLowUsd: number;
  morningMidUsd: number;
  morningHighUsd: number;
  supplyLevel: HubSupplyLevel;
  clerkId: string;
  clerkName: string;
  verified: boolean;
  notes?: string;
  status: 'active' | 'archived';
  createdAtMs?: number;
  updatedAtMs?: number;
  isStarterSample?: boolean;
}
