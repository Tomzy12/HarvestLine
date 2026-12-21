import {
  BLUEPRINT_LIMITS,
  type DeliveryMode,
  type ProduceListing,
  type ProduceOrder,
  type ProduceUnit,
} from '../types/marketplace';
import { SITE_CONTACT } from '../config/siteContact';
import { formatMoney, type CurrencyCode } from './currency';

export type SmsParsedResult =
  | {
      intent: 'ORDER';
      listing: ProduceListing;
      quantity: number;
      deliveryMode: DeliveryMode;
      landmark: string;
      totalAmount: number;
      replyPreview: string;
    }
  | {
      intent: 'PRICE';
      listing: ProduceListing;
      replyText: string;
    }
  | {
      intent: 'STATUS';
      orderCode: string;
      matchedOrder?: ProduceOrder;
      replyText: string;
    }
  | {
      intent: 'SELL';
      title: string;
      quantity: number;
      unit: ProduceUnit;
      pricePerUnit: number;
      district: string;
      shortcode: string;
      replyText: string;
    }
  | {
      intent: 'HELP';
      replyText: string;
    }
  | {
      intent: 'INVALID';
      replyText: string;
    };

export const HARVESTLINE_SMS_GATEWAY_NUMBER = SITE_CONTACT.smsGateway.replace(/\s+/g, '');

export function clampSms(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= BLUEPRINT_LIMITS.maxSmsLength) return clean;
  return `${clean.slice(0, BLUEPRINT_LIMITS.maxSmsLength - 3)}...`;
}

export function buildNativeSmsLink(body: string, phoneNumber = HARVESTLINE_SMS_GATEWAY_NUMBER): string {
  const encoded = encodeURIComponent(body.trim());
  return `sms:${phoneNumber}?body=${encoded}`;
}

export function generateOrderCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const suffix = chars[Math.floor(Math.random() * chars.length)];
  return `HL-${num}${suffix}`;
}

function findListingByToken(token: string, listings: ProduceListing[]): ProduceListing | undefined {
  const upper = token.toUpperCase().trim();
  const exactCode = listings.find((l) => l.shortcode.toUpperCase() === upper);
  if (exactCode) return exactCode;
  const lower = token.toLowerCase().trim();
  return listings.find(
    (l) =>
      l.title.toLowerCase().includes(lower) ||
      l.category.toLowerCase().includes(lower)
  );
}

function parseQtyAndUnit(token: string): { qty: number; unitHint?: ProduceUnit } | null {
  const match = token.trim().match(/^(\d+(?:\.\d+)?)(KG|CRATE|CRATES|SACK|SACKS|LITER|LITERS|L|BUNCH|BUNCHES|PIECE|PIECES|PC|PCS)?$/i);
  if (!match) return null;
  const qty = Number(match[1]);
  if (!Number.isFinite(qty) || qty <= 0) return null;
  const rawUnit = match[2]?.toUpperCase();
  let unitHint: ProduceUnit | undefined;
  if (rawUnit === 'KG') unitHint = 'kg';
  else if (rawUnit === 'CRATE' || rawUnit === 'CRATES') unitHint = 'crate';
  else if (rawUnit === 'SACK' || rawUnit === 'SACKS') unitHint = 'sack';
  else if (rawUnit === 'LITER' || rawUnit === 'LITERS' || rawUnit === 'L') unitHint = 'liter';
  else if (rawUnit === 'BUNCH' || rawUnit === 'BUNCHES') unitHint = 'bunch';
  else if (rawUnit === 'PIECE' || rawUnit === 'PIECES' || rawUnit === 'PC' || rawUnit === 'PCS') unitHint = 'piece';
  return { qty, unitHint };
}

export function parseSmsCommand(
  rawInput: string,
  listings: ProduceListing[],
  orders: ProduceOrder[],
  currency: CurrencyCode = 'KES'
): SmsParsedResult {
  const normalized = rawInput.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return {
      intent: 'HELP',
      replyText: clampSms(
        'HarvestLine SMS: ORD <QTY> <CODE> <LANDMARK> | PRICE <CODE> | STATUS <HL-CODE> | SELL <QTY><UNIT> <CROP> <PRICE> <DISTRICT>'
      ),
    };
  }

  const tokens = normalized.split(' ');
  const keyword = tokens[0].toUpperCase();

  if (keyword === 'HELP' || keyword === 'MENU' || keyword === 'INFO') {
    const codes = listings
      .slice(0, 4)
      .map((l) => `${l.shortcode}:${l.title.split(' ').slice(-1)[0]}`)
      .join(' ');
    return {
      intent: 'HELP',
      replyText: clampSms(
        `Codes: ${codes}. Text PACKS for 1kg small packs & BSK1 basket, ORD 2 PTOM DOOR HOME, or STATUS HL-1042.`
      ),
    };
  }

  if (keyword === 'PACKS' || keyword === 'SMALL' || keyword === 'BASKET' || keyword === 'BASKETS') {
    const smallItems = listings
      .filter(
        (l) =>
          l.minOrderQty <= 3 &&
          (l.unit === 'kg' || l.unit === 'bunch' || l.unit === 'liter' || l.unit === 'piece')
      )
      .slice(0, 5)
      .map((l) => `${l.shortcode}:${formatMoney(l.pricePerUnit, currency)}/${l.unit}`)
      .join(' ');
    return {
      intent: 'HELP',
      replyText: clampSms(
        smallItems
          ? `Hub Small Packs: ${smallItems}. Text ORD 1 PTOM DOOR <ESTATE> or FISH for fresh catch.`
          : 'No small packs listed yet. Text HELP for farm codes.'
      ),
    };
  }

  if (keyword === 'FISH' || keyword === 'TILAPIA') {
    const fishItems = listings
      .filter((l) => l.category === 'Fish & Seafood')
      .slice(0, 5)
      .map((l) => `${l.shortcode}:${formatMoney(l.pricePerUnit, currency)}/${l.unit}`)
      .join(' ');
    return {
      intent: 'HELP',
      replyText: clampSms(
        fishItems
          ? `Fresh Fish: ${fishItems}. Text ORD 2 PFSP DOOR <ESTATE> (pieces) or ORD 1 FSH1 <TOWN> (bulk).`
          : 'No fish lots available right now. Text HELP for active codes.'
      ),
    };
  }

  if (
    keyword === 'POLICY' ||
    keyword === 'RETURN' ||
    keyword === 'REJECT' ||
    keyword === 'AGREE'
  ) {
    const code = (tokens[1] || '').toUpperCase();
    return {
      intent: 'HELP',
      replyText: clampSms(
        code && code.startsWith('HL-')
          ? `To reject ${code}: hold your 4-digit PIN, keep sealed items, open Orders > Reject/Return or call ${SITE_CONTACT.supportPhone}.`
          : 'Reject Policy: Fish 2h, Produce 4h, Grains 24h. Hold PIN if wrong, stale, short, or tampered. Open Orders > Reject/Return.'
      ),
    };
  }

  if (keyword === 'RIDER' || keyword === 'DELIVERY' || keyword === 'TRUCK') {
    const kgRaw = Number((tokens[1] || '10').replace(/[^0-9.]/g, ''));
    const kmRaw = Number((tokens[2] || '12').replace(/[^0-9.]/g, ''));
    const kg = Number.isFinite(kgRaw) && kgRaw > 0 ? kgRaw : 10;
    const km = Number.isFinite(kmRaw) && kmRaw > 0 ? kmRaw : 12;
    let vehicle = 'Motorcycle';
    let estUsd = Math.max(1.55, 1.55 + km * 0.11);
    if (kg > 450 || km > 160) {
      vehicle = 'Cargo Lorry';
      estUsd = Math.max(19.38, 15.5 + km * 0.46);
    } else if (kg > 45 || km > 40) {
      vehicle = 'Pickup Van';
      estUsd = Math.max(7.75, 6.2 + km * 0.27);
    }
    return {
      intent: 'HELP',
      replyText: clampSms(
        `Rider Match (${kg}kg, ${km}km): ${vehicle} ~${formatMoney(estUsd, currency)}. Add DOOR to ORD command or pick a rider online.`
      ),
    };
  }

  if (keyword === 'PRICE' || keyword === 'P') {
    const queryToken = tokens[1] || '';
    const listing = findListingByToken(queryToken, listings);
    if (!listing) {
      return {
        intent: 'INVALID',
        replyText: clampSms(
          `Crop "${queryToken || '?'}" not found. Text HELP for active farm shortcodes.`
        ),
      };
    }
    return {
      intent: 'PRICE',
      listing,
      replyText: clampSms(
        `${listing.shortcode} ${listing.title}: ${formatMoney(listing.pricePerUnit, currency)}/${listing.unit}. Stock: ${listing.availableQty}. Min: ${listing.minOrderQty}. Farm: ${listing.district}.`
      ),
    };
  }

  if (keyword === 'STATUS' || keyword === 'TRACK' || keyword === 'S') {
    const rawCode = (tokens[1] || '')
      .toUpperCase()
      .replace(/^#/, '')
      .replace(/^HL-RCP-/, '');
    if (!rawCode) {
      return {
        intent: 'INVALID',
        replyText: clampSms('Missing order code. Example: TRACK HL-4821K'),
      };
    }
    const found = orders.find((o) => o.orderCode.toUpperCase() === rawCode);
    if (!found) {
      return {
        intent: 'STATUS',
        orderCode: rawCode,
        replyText: clampSms(
          `Order ${rawCode} not found in synced ledger. Check code or sync queued offline orders.`
        ),
      };
    }
    const notePart = found.deliveryNote ? ` Note: ${found.deliveryNote}` : '';
    return {
      intent: 'STATUS',
      orderCode: found.orderCode,
      matchedOrder: found,
      replyText: clampSms(
        `${found.orderCode}: ${found.status.toUpperCase()} (${found.deliveryMode} -> ${found.deliveryLandmark}). Total ${formatMoney(found.totalAmount, currency)}.${notePart}`
      ),
    };
  }

  if (keyword === 'ORD' || keyword === 'ORDER' || keyword === 'BUY') {
    if (tokens.length < 3) {
      return {
        intent: 'INVALID',
        replyText: clampSms(
          'Format: ORD <QTY> <CODE> <LANDMARK>. Example: ORD 3 TOM1 NAKURU STAGE'
        ),
      };
    }

    const parsedQty = parseQtyAndUnit(tokens[1]);
    if (!parsedQty) {
      return {
        intent: 'INVALID',
        replyText: clampSms(
          `Invalid quantity "${tokens[1]}". Example: ORD 5 TOM1 KISII JUNCTION`
        ),
      };
    }

    const listing = findListingByToken(tokens[2], listings);
    if (!listing) {
      return {
        intent: 'INVALID',
        replyText: clampSms(
          `Unknown code "${tokens[2]}". Text HELP for active farm codes.`
        ),
      };
    }

    if (listing.availableQty <= 0 || listing.availableQty < listing.minOrderQty) {
      return {
        intent: 'INVALID',
        replyText: clampSms(
          `${listing.shortcode} ${listing.title} is currently OUT OF STOCK. Text HELP for active farm codes.`
        ),
      };
    }

    const qty = Math.min(
      listing.availableQty,
      Math.max(listing.minOrderQty, Math.round(parsedQty.qty))
    );
    const rest = tokens.slice(3).join(' ').trim();
    let deliveryMode: DeliveryMode = 'Market Hub Drop-off';
    let landmark = rest || `${listing.district} Town Stage`;

    if (rest.toUpperCase().includes('PICKUP')) {
      deliveryMode = 'Farm Pickup';
      landmark = rest.replace(/pickup/i, '').trim() || `${listing.farmName} Gate`;
    } else if (rest.toUpperCase().includes('COURIER')) {
      deliveryMode = 'Regional Courier';
      landmark = rest.replace(/courier/i, '').trim() || `${listing.district} Main Road`;
    } else if (
      rest.toUpperCase().includes('DOOR') ||
      rest.toUpperCase().includes('HOME')
    ) {
      deliveryMode = 'Doorstep Delivery';
      landmark =
        rest.replace(/doorstep|door|home/gi, '').trim() || 'City Doorstep Address';
    }

    const totalAmount = Number((qty * listing.pricePerUnit).toFixed(2));
    return {
      intent: 'ORDER',
      listing,
      quantity: qty,
      deliveryMode,
      landmark: landmark.slice(0, BLUEPRINT_LIMITS.maxLandmarkLength),
      totalAmount,
      replyPreview: clampSms(
        `Queued ${qty} ${listing.unit} ${listing.title} (${formatMoney(totalAmount, currency)}) via ${deliveryMode} to ${landmark}.`
      ),
    };
  }

  if (keyword === 'SELL' || keyword === 'LIST') {
    if (tokens.length < 4) {
      return {
        intent: 'INVALID',
        replyText: clampSms(
          'Format: SELL <QTY><UNIT> <CROP> <PRICE> [DISTRICT]. Example: SELL 40KG KALE 1.80 NAKURU'
        ),
      };
    }
    const parsedQty = parseQtyAndUnit(tokens[1]);
    const rawPrice = Number(tokens[3].replace(/[^0-9.]/g, ''));
    if (!parsedQty || !Number.isFinite(rawPrice) || rawPrice <= 0) {
      return {
        intent: 'INVALID',
        replyText: clampSms(
          'Invalid qty or price. Example: SELL 40KG KALE 1.80 NAKURU'
        ),
      };
    }
    const cropName = tokens[2].slice(0, 40);
    const title = cropName.charAt(0).toUpperCase() + cropName.slice(1).toLowerCase();
    const district = (tokens.slice(4).join(' ') || 'Rural Co-op Zone').slice(0, 60);
    const unit: ProduceUnit = parsedQty.unitHint || 'kg';
    const shortcode = `${cropName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3)}${Math.floor(1 + Math.random() * 9)}`;
    return {
      intent: 'SELL',
      title,
      quantity: Math.round(parsedQty.qty),
      unit,
      pricePerUnit: Number(rawPrice.toFixed(2)),
      district,
      shortcode: shortcode.length >= 3 ? shortcode : `${shortcode}FM`.slice(0, 4),
      replyText: clampSms(
        `Harvest listed: ${Math.round(parsedQty.qty)} ${unit} ${title} at ${formatMoney(rawPrice, currency)}/${unit} (${district}). Code: ${shortcode}.`
      ),
    };
  }

  return {
    intent: 'INVALID',
    replyText: clampSms(
      'Unrecognized SMS. Try: ORD 2 TOM1 TOWN STAGE, PRICE MAI2, STATUS HL-1042, or HELP.'
    ),
  };
}
