import type {
  CartEntry,
  ClaimResolution,
  ProduceOrder,
  RejectReason,
  TradeAgreementTier,
} from '../types/marketplace';
import { UNIT_WEIGHT_KG } from './riderMatching';

export const AGREEMENT_VERSION = '2026.1';
export const BULK_THRESHOLD_WEIGHT_KG = 45;
export const BULK_THRESHOLD_USD = 60;

export const REJECT_REASONS: Array<{
  id: RejectReason;
  label: string;
  shortLabel: string;
  description: string;
  recommendedResolution: ClaimResolution;
}> = [
  {
    id: 'wrong_item',
    label: 'Wrong item or variety delivered',
    shortLabel: 'Wrong Item',
    description:
      'Delivered produce, fish species, or pack grade does not match what was ordered.',
    recommendedResolution: 'replacement',
  },
  {
    id: 'stale_or_spoiled',
    label: 'Stale, spoiled, or bad condition',
    shortLabel: 'Stale / Spoiled',
    description:
      'Produce is wilted, rotten, bruised, unchilled, or fish fails freshness checks.',
    recommendedResolution: 'full_refund',
  },
  {
    id: 'underweight_short',
    label: 'Underweight or short quantity',
    shortLabel: 'Short Weight',
    description:
      'Fewer crates, sacks, kg, or pieces arrived than billed on the order sheet.',
    recommendedResolution: 'partial_refund',
  },
  {
    id: 'damaged_packaging',
    label: 'Damaged crates or broken cold-chain seal',
    shortLabel: 'Damaged / Unsealed',
    description:
      'Crushed packaging, torn sacks, leaked ice liners, or broken tamper seal on arrival.',
    recommendedResolution: 'partial_refund',
  },
  {
    id: 'quality_mismatch',
    label: 'Quality below listing description',
    shortLabel: 'Quality Mismatch',
    description:
      'Excess defects, moisture, mixed sizes, or unripe/overripe items hidden below top layer.',
    recommendedResolution: 'partial_refund',
  },
  {
    id: 'suspected_tampering',
    label: 'Suspected manipulation or substitution',
    shortLabel: 'Tampering / Swap',
    description:
      'Evidence of repacking, stones/debris filler, or concealed spoiled stock inside bulk lots.',
    recommendedResolution: 'return_to_seller',
  },
];

export const REJECT_REASON_MAP: Record<RejectReason, string> = REJECT_REASONS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<RejectReason, string>
);

export const CLAIM_RESOLUTIONS: Array<{
  id: ClaimResolution;
  label: string;
  description: string;
}> = [
  {
    id: 'full_refund',
    label: 'Full Refund',
    description: 'Return rejected items and refund full value of the affected line.',
  },
  {
    id: 'partial_refund',
    label: 'Partial Refund / Price Adjustment',
    description: 'Keep usable portion and refund the shorted or damaged difference.',
  },
  {
    id: 'replacement',
    label: 'Replacement Batch',
    description: 'Seller dispatches matching fresh replacement items at seller cost.',
  },
  {
    id: 'return_to_seller',
    label: 'Reject & Return to Seller',
    description: 'Decline delivery on arrival with rider return and no buyer charge.',
  },
];

export const CLAIM_RESOLUTION_MAP: Record<ClaimResolution, string> =
  CLAIM_RESOLUTIONS.reduce(
    (acc, item) => {
      acc[item.id] = item.label;
      return acc;
    },
    {} as Record<ClaimResolution, string>
  );

export interface InspectionWindowSpec {
  label: string;
  hours: number;
  categoryNote: string;
}

function hasKeyword(text: string, words: string[]): boolean {
  const lower = text.toLowerCase();
  return words.some((w) => lower.includes(w));
}

export function getInspectionWindowForItems(
  items: Array<{ title: string; unit?: string; category?: string }>
): InspectionWindowSpec {
  const hasFish = items.some(
    (i) =>
      i.category === 'Fish & Seafood' ||
      hasKeyword(i.title, ['tilapia', 'fish', 'perch', 'fillet', 'seafood'])
  );
  if (hasFish) {
    return {
      label: 'On arrival or within 2 hours',
      hours: 2,
      categoryNote: 'Cold-chain fresh fish & seafood',
    };
  }

  const hasPerishable = items.some(
    (i) =>
      i.category === 'Vegetables' ||
      i.category === 'Fruits' ||
      i.category === 'Dairy & Eggs' ||
      hasKeyword(i.title, ['tomato', 'kale', 'sukuma', 'avocado', 'milk', 'fresh'])
  );
  if (hasPerishable) {
    return {
      label: 'On arrival or within 4 hours',
      hours: 4,
      categoryNote: 'Perishable fresh produce & dairy',
    };
  }

  return {
    label: 'On arrival or within 24 hours',
    hours: 24,
    categoryNote: 'Dry grains, legumes & cured tubers',
  };
}

export function isBulkCart(cart: CartEntry[]): boolean {
  if (cart.length === 0) return false;
  const totalWeight = cart.reduce(
    (sum, c) => sum + (UNIT_WEIGHT_KG[c.listing.unit] ?? 1) * c.quantity,
    0
  );
  const subtotalUsd = cart.reduce(
    (sum, c) => sum + c.listing.pricePerUnit * c.quantity,
    0
  );
  const hasBulkContainer = cart.some(
    (c) =>
      c.listing.unit === 'crate' ||
      c.listing.unit === 'sack' ||
      c.listing.minOrderQty >= 10 ||
      c.quantity >= 10
  );
  return (
    totalWeight >= BULK_THRESHOLD_WEIGHT_KG ||
    subtotalUsd >= BULK_THRESHOLD_USD ||
    hasBulkContainer
  );
}

export function isBulkOrder(order: ProduceOrder): boolean {
  if (order.agreementTier === 'bulk_binding') return true;
  if (order.agreementTier === 'standard') return false;
  const totalWeight = order.items.reduce(
    (sum, i) => sum + (UNIT_WEIGHT_KG[i.unit] ?? 1) * i.quantity,
    0
  );
  const hasBulkContainer = order.items.some(
    (i) => i.unit === 'crate' || i.unit === 'sack' || i.quantity >= 10
  );
  return (
    totalWeight >= BULK_THRESHOLD_WEIGHT_KG ||
    order.totalAmount >= BULK_THRESHOLD_USD ||
    hasBulkContainer
  );
}

export function getAgreementTierForCart(cart: CartEntry[]): TradeAgreementTier {
  return isBulkCart(cart) ? 'bulk_binding' : 'standard';
}

export function getAgreementCode(orderCode: string): string {
  return `AGR-${orderCode}`;
}

export function getAgreementClauses(tier: TradeAgreementTier, windowLabel: string): Array<{
  number: string;
  title: string;
  body: string;
}> {
  const base = [
    {
      number: '1',
      title: 'Exact Item, Species & Grade Match',
      body: 'The seller commits to dispatching the exact produce variety, fish species, grade, and unit count stated on this order. Unapproved substitutions are prohibited and qualify for immediate rejection or replacement.',
    },
    {
      number: '2',
      title: 'Freshness, Cold-Chain & Wholesome Condition',
      body: 'All perishables must leave the farm or cold room clean, undamaged, and safe for consumption. Fish and dairy must remain chilled on ice or in insulated containers until handover.',
    },
    {
      number: '3',
      title: 'Anti-Manipulation & Honest Weight Guarantee',
      body: 'Sacks, crates, and boxes must contain uniform quality top-to-bottom with zero filler, rocks, hidden spoiled layers, or short-weighting. Buyers may weigh or spot-check sacks and crates before giving the 4-digit Handover PIN.',
    },
    {
      number: '4',
      title: `Return / Reject Window (${windowLabel})`,
      body: 'If items are wrong, stale, short-weighted, or tampered with, the buyer must withhold the 4-digit Handover PIN and file a Return/Reject Claim inside Orders within the inspection window to preserve full refund, partial refund, replacement, or return-to-seller rights.',
    },
  ];

  if (tier === 'bulk_binding') {
    base.push({
      number: '5',
      title: 'Bulk Order Co-Signature & Rider Verification',
      body: 'For bulk crate, sack, or wholesale lots, both buyer and seller affirm this agreement. Sellers co-sign before dispatch; buyers and assigned riders confirm crate/sack counts and seal integrity at pickup and drop-off.',
    });
  }

  return base;
}

export function buildAgreementPlainText(
  order: ProduceOrder,
  formatPrice: (usd: number) => string
): string {
  const tier: TradeAgreementTier = isBulkOrder(order) ? 'bulk_binding' : 'standard';
  const windowSpec = getInspectionWindowForItems(order.items);
  const clauses = getAgreementClauses(tier, windowSpec.label);
  const agreementCode = getAgreementCode(order.orderCode);

  const lines = [
    `HARVESTLINE SELLER-BUYER TRADE AGREEMENT (${agreementCode})`,
    `Tier: ${tier === 'bulk_binding' ? 'Bulk Supply Binding Agreement' : 'Standard Produce Protection'} | Version: ${order.agreementVersion || AGREEMENT_VERSION}`,
    `Order Code: ${order.orderCode} | Status: ${order.status.toUpperCase()}`,
    `Seller / Farm: ${order.farmName}`,
    `Buyer: ${order.buyerName}`,
    `Delivery: ${order.deliveryMode} -> ${order.deliveryLandmark}`,
    `Inspection Window: ${windowSpec.label} (${windowSpec.categoryNote})`,
    '',
    'CONTRACTED ITEMS:',
    ...order.items.map(
      (i) => `- ${i.quantity} ${i.unit} ${i.title} @ ${formatPrice(i.unitPrice)} = ${formatPrice(i.quantity * i.unitPrice)}`
    ),
    ...(typeof order.deliveryFee === 'number' && order.deliveryFee > 0
      ? [`- Delivery Rider Fee: ${formatPrice(order.deliveryFee)}`]
      : []),
    `TOTAL VALUE: ${formatPrice(order.totalAmount)}`,
    '',
    'SIGNATURES:',
    `- Buyer Accepted: ${order.buyerAgreementAccepted !== false ? 'YES (Accepted at checkout)' : 'Pending'}`,
    `- Seller Co-Signed: ${order.sellerAgreementAccepted ? 'YES (Co-signed by seller)' : 'Pending Seller Co-Signature'}`,
    '',
    'AGREEMENT CLAUSES & RETURN / REJECT POLICY:',
    ...clauses.map((c) => `${c.number}. ${c.title}\n   ${c.body}`),
    '',
    'Note: Operational marketplace template. Consult legal counsel for formal commercial arbitration clauses.',
  ];

  return lines.join('\n');
}
