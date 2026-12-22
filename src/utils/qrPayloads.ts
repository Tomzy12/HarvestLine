import QRCode from 'qrcode';
import type { ProduceListing, ProduceOrder } from '../types/marketplace';
import { findHubById } from '../data/aggregationHubs';

export function computeShortChecksum(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

export function buildReceiptCheckCode(order: ProduceOrder): string {
  const seed = `${order.orderCode}|${order.totalAmount.toFixed(2)}|${order.farmName}|${order.buyerName}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(0, 7);
}

function sanitizeField(val: string, maxLen = 28): string {
  return val
    .replace(/[|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Handover QR displayed on the buyer's phone and scanned by the rider/farmer
 * to verify delivery and auto-fill the 4-digit Handover PIN.
 */
export function buildHandoverQrPayload(orderCode: string, pin: string): string {
  const code = sanitizeField(orderCode.toUpperCase(), 24);
  const cleanPin = pin.replace(/\D/g, '').slice(0, 4);
  const check = computeShortChecksum(`HANDOVER:${code}:${cleanPin}`);
  return `HL1|HANDOVER|${code}|${cleanPin}|${check}`;
}

/**
 * Receipt verification QR embedded on screen, HTML export, and PDF receipts.
 */
export function buildReceiptQrPayload(order: ProduceOrder): string {
  const code = sanitizeField(order.orderCode.toUpperCase(), 24);
  const checkCode = buildReceiptCheckCode(order);
  const total = order.totalAmount.toFixed(2);
  const agr = `AGR-${code}`;
  return `HL1|RECEIPT|${code}|${checkCode}|${total}|${agr}`;
}

/**
 * Sealed crate / bulk sack tag QR linked to a placed order, origin hub dock,
 * item count, and trade agreement.
 */
export function buildSealedCrateQrPayload(
  order: ProduceOrder,
  crateIndex: number,
  totalCrates: number
): string {
  const code = sanitizeField(order.orderCode.toUpperCase(), 24);
  const hub = findHubById(order.aggregationHubId);
  const hubDock = sanitizeField(
    hub?.dockCode || order.aggregationHubName || order.farmName,
    18
  );
  const check = computeShortChecksum(
    `CRATE:${code}:${crateIndex}/${totalCrates}:${order.totalAmount.toFixed(2)}:${hubDock}`
  );
  return `HL1|CRATE|${code}|${crateIndex}/${totalCrates}|${hubDock}|AGR-${code}|${check}`;
}

/**
 * Produce lot QR sticker for farmer/hub crates before or during sale.
 */
export function buildLotQrPayload(listing: ProduceListing): string {
  const sc = sanitizeField(listing.shortcode.toUpperCase(), 10);
  const hub = findHubById(listing.aggregationHubId);
  const origin = sanitizeField(hub?.dockCode || listing.district, 18);
  const harvest = sanitizeField(listing.harvestLabel, 20);
  const check = computeShortChecksum(
    `LOT:${sc}:${origin}:${listing.unit}:${listing.minOrderQty}`
  );
  return `HL1|LOT|${sc}|${origin}|${listing.unit}|${listing.minOrderQty}|${harvest}|${check}`;
}

export type ParsedQrResult =
  | {
      kind: 'handover';
      raw: string;
      orderCode: string;
      pin: string;
      checksumValid: boolean;
    }
  | {
      kind: 'receipt';
      raw: string;
      orderCode: string;
      verifyCode: string;
      totalUsd: number;
      agreementRef: string;
    }
  | {
      kind: 'crate';
      raw: string;
      orderCode: string;
      crateLabel: string;
      hubDock: string;
      agreementRef: string;
    }
  | {
      kind: 'lot';
      raw: string;
      shortcode: string;
      origin: string;
      unit: string;
      minQty: number;
      harvestLabel: string;
      checksumValid: boolean;
    }
  | {
      kind: 'unknown';
      raw: string;
    };

export function parseHarvestLineQr(rawInput: string): ParsedQrResult {
  const raw = rawInput.trim();
  const parts = raw.split('|');

  if (parts[0] === 'HL1' && parts[1] === 'HANDOVER' && parts.length >= 5) {
    const orderCode = parts[2].toUpperCase();
    const pin = parts[3];
    const check = parts[4];
    const expected = computeShortChecksum(`HANDOVER:${orderCode}:${pin}`);
    return {
      kind: 'handover',
      raw,
      orderCode,
      pin,
      checksumValid: check === expected && /^[0-9]{4}$/.test(pin),
    };
  }

  if (parts[0] === 'HL1' && parts[1] === 'RECEIPT' && parts.length >= 6) {
    return {
      kind: 'receipt',
      raw,
      orderCode: parts[2].toUpperCase(),
      verifyCode: parts[3],
      totalUsd: Number(parts[4]) || 0,
      agreementRef: parts[5],
    };
  }

  if (parts[0] === 'HL1' && parts[1] === 'CRATE' && parts.length >= 7) {
    return {
      kind: 'crate',
      raw,
      orderCode: parts[2].toUpperCase(),
      crateLabel: parts[3],
      hubDock: parts[4],
      agreementRef: parts[5],
    };
  }

  if (parts[0] === 'HL1' && parts[1] === 'LOT' && parts.length >= 8) {
    const shortcode = parts[2].toUpperCase();
    const origin = parts[3];
    const unit = parts[4];
    const minQty = Number(parts[5]) || 1;
    const harvestLabel = parts[6];
    const check = parts[7];
    const expected = computeShortChecksum(
      `LOT:${shortcode}:${origin}:${unit}:${minQty}`
    );
    return {
      kind: 'lot',
      raw,
      shortcode,
      origin,
      unit,
      minQty,
      harvestLabel,
      checksumValid: check === expected,
    };
  }

  return { kind: 'unknown', raw };
}

export async function generateQrDataUrl(
  text: string,
  size = 240
): Promise<string> {
  return QRCode.toDataURL(text, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#14281D',
      light: '#FFFFFF',
    },
  });
}

/**
 * Returns the raw QR bit matrix so PDFs can draw lossless vector rectangles
 * directly without relying on PNG encoding/decoding.
 */
export function generateQrMatrix(text: string): {
  size: number;
  isDark: (row: number, col: number) => boolean;
} {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const { modules } = qr;
  return {
    size: modules.size,
    isDark: (row: number, col: number) => Boolean(modules.get(row, col)),
  };
}

/**
 * Generates a crisp printable sticker/label PNG combining the QR code
 * with human-readable title, origin/hub dock, and verification code.
 */
export async function downloadQrLabelPng(opts: {
  filename: string;
  heading: string;
  title: string;
  metaLines: string[];
  payload: string;
  footerNote: string;
}): Promise<void> {
  const qrDataUrl = await generateQrDataUrl(opts.payload, 360);
  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => reject(new Error('Could not render QR image'));
    qrImg.src = qrDataUrl;
  });

  const width = 640;
  const height = 840;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Outer border
  ctx.strokeStyle = '#1B6B3A';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  // Top brand band
  ctx.fillStyle = '#1B6B3A';
  ctx.fillRect(20, 20, width - 40, 86);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('HARVESTLINE', 48, 66);
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#DCEBDD';
  ctx.fillText(opts.heading.toUpperCase(), 48, 92);

  // Title
  ctx.fillStyle = '#14281D';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(opts.title.slice(0, 34), 48, 152);

  // QR image centered
  const qrSize = 360;
  const qrX = (width - qrSize) / 2;
  const qrY = 184;
  ctx.fillStyle = '#F8FAF7';
  ctx.fillRect(qrX - 14, qrY - 14, qrSize + 28, qrSize + 28);
  ctx.strokeStyle = '#DCE3DA';
  ctx.lineWidth = 2;
  ctx.strokeRect(qrX - 14, qrY - 14, qrSize + 28, qrSize + 28);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Metadata lines
  ctx.fillStyle = '#35473D';
  ctx.font = '600 20px monospace';
  let y = 600;
  for (const line of opts.metaLines.slice(0, 4)) {
    ctx.fillText(line.slice(0, 42), 48, y);
    y += 34;
  }

  // Footer divider & note
  ctx.strokeStyle = '#DCE3DA';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 742);
  ctx.lineTo(width - 48, 742);
  ctx.stroke();

  ctx.fillStyle = '#526058';
  ctx.font = '500 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(opts.footerNote.slice(0, 62), 48, 778);

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `${opts.filename.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
  link.click();
}
