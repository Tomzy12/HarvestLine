import React, { useState } from 'react';
import {
  X,
  Printer,
  Download,
  Copy,
  CheckCircle2,
  Truck,
  FileCheck2,
  FileDown,
  Lock,
  LogIn,
} from 'lucide-react';
import type { ProduceOrder } from '../types/marketplace';
import { BrandLogo } from './BrandLogo';
import { useCurrency } from '../context/CurrencyContext';
import { VEHICLE_LABEL_MAP } from '../utils/riderMatching';
import {
  buildReceiptCheckCode,
  buildReceiptQrPayload,
  generateQrDataUrl,
  generateQrMatrix,
} from '../utils/qrPayloads';
import { buildReceiptPdfBlob, pdfSafeText } from '../utils/receiptPdf';
import { QrCodeImage } from './QrCodeImage';

interface DeliveryReceiptModalProps {
  order: ProduceOrder | null;
  isAuthenticated?: boolean;
  onRequireSignIn?: () => void;
  onClose: () => void;
}

function formatPaymentStatusLabel(order: ProduceOrder): string {
  if (order.paymentStatus === 'paid') return 'Paid & Confirmed';
  if (order.paymentStatus === 'receipt_submitted') return 'Receipt Submitted';
  if (order.paymentMethod === 'Cash on Delivery' || order.paymentStatus === 'cod_due') {
    return order.status === 'delivered' ? 'Settled on Delivery' : 'Cash Due on Delivery';
  }
  return 'Awaiting Payment';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const DeliveryReceiptModal: React.FC<DeliveryReceiptModalProps> = ({
  order,
  isAuthenticated = false,
  onRequireSignIn,
  onClose,
}) => {
  const { formatPrice, formatAltPrice, currency, rate } = useCurrency();
  const [copied, setCopied] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [actionNotice, setActionNotice] = useState('');

  if (!order) return null;

  const receiptNumber = `HL-RCP-${order.orderCode}`;
  const checkCode = buildReceiptCheckCode(order);
  const receiptQrPayload = buildReceiptQrPayload(order);
  const issuedAt = new Date(order.updatedAtMs || order.createdAtMs || Date.now());
  const formattedDate = issuedAt.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const isConfirmedDelivered = order.status === 'delivered';
  const paymentStatusLabel = formatPaymentStatusLabel(order);

  const plainTextReceipt = [
    `HARVESTLINE ${isConfirmedDelivered ? 'OFFICIAL DELIVERY RECEIPT' : 'DISPATCH RECEIPT'}`,
    `Receipt No: ${receiptNumber} (Verify: ${checkCode})`,
    `Order Code: ${order.orderCode} | Date: ${formattedDate}`,
    `Farm: ${order.farmName} -> Buyer: ${order.buyerName}`,
    `Delivery: ${order.deliveryMode} (${order.deliveryLandmark})`,
    ...(order.deliveryVehicle || order.assignedRiderName
      ? [
          `Rider & Vehicle: ${order.assignedRiderName || 'Assigned'}${
            order.assignedRiderVehiclePlate ? ` (${order.assignedRiderVehiclePlate})` : ''
          } | ${
            order.deliveryVehicle ? VEHICLE_LABEL_MAP[order.deliveryVehicle] : 'Courier'
          }${
            typeof order.deliveryDistanceKm === 'number' ? ` · ${order.deliveryDistanceKm} km` : ''
          }${typeof order.deliveryFee === 'number' && order.deliveryFee > 0 ? ` | Fee: ${formatPrice(order.deliveryFee)}` : ''}`,
        ]
      : []),
    ...order.items.map(
      (item) =>
        `- ${item.quantity} ${item.unit} ${item.title} @ ${formatPrice(item.unitPrice)} = ${formatPrice(
          item.quantity * item.unitPrice
        )}`
    ),
    ...(typeof order.deliveryFee === 'number' && order.deliveryFee > 0
      ? [`- Rider Delivery Fee = ${formatPrice(order.deliveryFee)}`]
      : []),
    `TOTAL: ${formatPrice(order.totalAmount)} (≈ ${formatAltPrice(order.totalAmount)} | 1 USD = ${rate} KES)`,
    `Payment: ${order.paymentMethod} (${paymentStatusLabel})${
      order.paymentReference ? ` | Ref: ${order.paymentReference}` : ''
    }`,
    `Status: ${isConfirmedDelivered ? 'Delivered & Confirmed' : 'Sent Out / In Transit'}`,
    `Agreement: AGR-${order.orderCode} (${order.agreementTier === 'bulk_binding' ? 'Bulk Supply Agreement' : 'Standard Return Protection'})`,
  ].join('\n');

  const handleCopyText = async () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    try {
      await navigator.clipboard.writeText(plainTextReceipt);
      setCopied(true);
      setActionNotice('');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
      setActionNotice('Clipboard access was blocked. Use Save PDF or Download HTML instead.');
    }
  };

  const handleDownloadPdf = () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    setGeneratingPdf(true);
    setActionNotice('');
    try {
      const safeOrderCode = pdfSafeText(order.orderCode || 'ORDER');
      const safeReceiptNumber = pdfSafeText(receiptNumber);
      const vehicleLabel = order.deliveryVehicle
        ? pdfSafeText(VEHICLE_LABEL_MAP[order.deliveryVehicle] || order.deliveryVehicle)
        : 'Courier';
      const items = Array.isArray(order.items) ? order.items : [];
      const deliveryFee =
        typeof order.deliveryFee === 'number' && Number.isFinite(order.deliveryFee)
          ? order.deliveryFee
          : 0;

      let qrMatrix: ReturnType<typeof generateQrMatrix> | null = null;
      try {
        qrMatrix = generateQrMatrix(receiptQrPayload);
      } catch (qrErr) {
        console.warn('Could not build QR matrix for PDF receipt:', qrErr);
      }

      const riderLine =
        order.deliveryVehicle || order.assignedRiderName
          ? `Rider: ${pdfSafeText(order.assignedRiderName || 'Assigned')}${
              order.assignedRiderVehiclePlate
                ? ` (${pdfSafeText(order.assignedRiderVehiclePlate)})`
                : ''
            } - ${vehicleLabel}`
          : undefined;

      const pdfBlob = buildReceiptPdfBlob({
        receiptNumber: safeReceiptNumber,
        checkCode,
        orderCode: safeOrderCode,
        formattedDate,
        isConfirmedDelivered,
        farmName: order.farmName || 'HarvestLine Partner Farm',
        buyerName: order.buyerName || 'Buyer',
        channelLabel: order.channel === 'sms' ? 'SMS Gateway' : 'Online Web',
        deliveryMode: order.deliveryMode || 'Delivery',
        deliveryLandmark: order.deliveryLandmark || '-',
        riderLine,
        deliveryNote: order.deliveryNote || undefined,
        items: items.map((item) => {
          const qty = Number.isFinite(item.quantity) ? item.quantity : 0;
          const unitPrice = Number.isFinite(item.unitPrice) ? item.unitPrice : 0;
          return {
            title: item.title || 'Produce item',
            quantity: qty,
            unit: item.unit || 'unit',
            unitPriceLabel: formatPrice(unitPrice),
            lineTotalLabel: formatPrice(qty * unitPrice),
          };
        }),
        deliveryFeeLine:
          deliveryFee > 0
            ? {
                label: `Rider Delivery Fee (${vehicleLabel})`,
                distanceLabel:
                  typeof order.deliveryDistanceKm === 'number'
                    ? `${order.deliveryDistanceKm} km`
                    : '-',
                amountLabel: formatPrice(deliveryFee),
              }
            : undefined,
        paymentMethod: order.paymentMethod || 'Pending',
        paymentStatusLabel,
        paymentReference: order.paymentReference || undefined,
        payerHint: order.payerHint || undefined,
        totalLabel: formatPrice(order.totalAmount),
        altTotalLabel: formatAltPrice(order.totalAmount),
        rateLabel: `Ref: 1 USD = ${rate} KES`,
        agreementCode: `AGR-${safeOrderCode}`,
        qrMatrix,
      });

      const safeFilename = `${safeReceiptNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      const blobUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = safeFilename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);

      setActionNotice(`Saved ${safeFilename} to your device.`);
    } catch (err) {
      console.error('Receipt PDF generation failed:', err);
      const reason =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : 'Unexpected download error';
      setActionNotice(
        `Could not generate PDF file (${reason || 'unknown error'}). Try Download HTML or Copy Text Receipt.`
      );
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePrint = () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    const inEmbeddedIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    try {
      window.print();
      if (inEmbeddedIframe) {
        setActionNotice(
          'If your browser preview blocks the print dialog inside an embedded frame, tap Save PDF above to download the formatted PDF directly.'
        );
      } else {
        setActionNotice('');
      }
    } catch {
      setActionNotice('Print dialog is unavailable here. Use Save PDF to download your receipt.');
    }
  };

  const handleDownloadHtmlReceipt = async () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    const qrDataUrl = await generateQrDataUrl(receiptQrPayload, 200);
    const itemRows = order.items
      .map(
        (item) => `
          <tr>
            <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;">${escapeHtml(item.title)}</td>
            <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;font-family:monospace;">${item.quantity} ${escapeHtml(item.unit)}</td>
            <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;text-align:right;font-family:monospace;">${escapeHtml(formatPrice(item.unitPrice))}</td>
            <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;text-align:right;font-family:monospace;font-weight:600;">${escapeHtml(formatPrice(item.quantity * item.unitPrice))}</td>
          </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(receiptNumber)} — HarvestLine Delivery Receipt</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#F8FAF7;color:#14281D;padding:32px;margin:0;">
  <div style="max-width:680px;margin:0 auto;background:#FFFFFF;border:1px solid #DCE3DA;border-radius:16px;padding:28px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #E4EAE2;padding-bottom:16px;">
      <div>
        <div style="font-size:22px;font-weight:700;">HarvestLine</div>
        <div style="font-size:13px;color:#4B5B51;margin-top:4px;">${
          isConfirmedDelivered ? 'Official Delivery & Payment Receipt' : 'Dispatched Delivery Note'
        }</div>
      </div>
      <div style="text-align:right;font-size:12px;">
        <div style="font-family:monospace;font-weight:700;font-size:14px;">${escapeHtml(receiptNumber)}</div>
        <div style="color:#4B5B51;margin-top:2px;">Verify Code: ${escapeHtml(checkCode)}</div>
        <div style="color:#4B5B51;margin-top:2px;">${escapeHtml(formattedDate)}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:16px 0;border-bottom:1px solid #E4EAE2;font-size:13px;">
      <div>
        <div style="color:#526058;font-size:11px;">SELLER / FARM</div>
        <div style="font-weight:600;margin-top:2px;">${escapeHtml(order.farmName)}</div>
        <div style="color:#4B5B51;margin-top:6px;font-size:11px;">DISPATCH CHANNEL</div>
        <div style="margin-top:2px;">${escapeHtml(order.channel === 'sms' ? 'Offline SMS Order' : 'Online Order')} (${escapeHtml(order.orderCode)})</div>
      </div>
      <div>
        <div style="color:#526058;font-size:11px;">BUYER &amp; DROP-OFF</div>
        <div style="font-weight:600;margin-top:2px;">${escapeHtml(order.buyerName)}</div>
        <div style="color:#4B5B51;margin-top:2px;">${escapeHtml(order.deliveryMode)} — ${escapeHtml(order.deliveryLandmark)}</div>
        ${
          order.deliveryVehicle || order.assignedRiderName
            ? `<div style="color:#4B5B51;margin-top:4px;">Rider: ${escapeHtml(
                order.assignedRiderName || 'Assigned'
              )}${order.assignedRiderVehiclePlate ? ` (${escapeHtml(order.assignedRiderVehiclePlate)})` : ''} · ${escapeHtml(
                order.deliveryVehicle ? VEHICLE_LABEL_MAP[order.deliveryVehicle] : 'Courier'
              )}</div>`
            : ''
        }
        ${
          order.deliveryNote
            ? `<div style="color:#4B5B51;margin-top:4px;">Note: ${escapeHtml(order.deliveryNote)}</div>`
            : ''
        }
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:14px;">
      <thead>
        <tr style="text-align:left;color:#526058;font-size:11px;border-bottom:1px solid #DCE3DA;">
          <th style="padding:8px;">Produce Item</th>
          <th style="padding:8px;">Quantity</th>
          <th style="padding:8px;text-align:right;">Unit Price</th>
          <th style="padding:8px;text-align:right;">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
        ${
          typeof order.deliveryFee === 'number' && order.deliveryFee > 0
            ? `<tr>
                <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;">Rider Delivery Fee (${escapeHtml(
                  order.deliveryVehicle ? VEHICLE_LABEL_MAP[order.deliveryVehicle] : 'Courier'
                )})</td>
                <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;font-family:monospace;">${
                  typeof order.deliveryDistanceKm === 'number' ? `${order.deliveryDistanceKm} km` : '—'
                }</td>
                <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;text-align:right;font-family:monospace;">${escapeHtml(formatPrice(order.deliveryFee))}</td>
                <td style="padding:10px 8px;border-bottom:1px solid #E4EAE2;text-align:right;font-family:monospace;font-weight:600;">${escapeHtml(formatPrice(order.deliveryFee))}</td>
              </tr>`
            : ''
        }
      </tbody>
    </table>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px;padding-top:14px;border-top:1px solid #DCE3DA;">
      <div style="font-size:13px;">
        <div><strong>Payment:</strong> ${escapeHtml(order.paymentMethod)} (${escapeHtml(paymentStatusLabel)})</div>
        ${
          order.paymentReference
            ? `<div style="font-family:monospace;margin-top:2px;">Reference: ${escapeHtml(order.paymentReference)}</div>`
            : ''
        }
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;color:#526058;">TOTAL AMOUNT (${escapeHtml(currency)})</div>
        <div style="font-family:monospace;font-size:22px;font-weight:700;">${escapeHtml(formatPrice(order.totalAmount))}</div>
        <div style="font-size:11px;color:#526058;margin-top:2px;">≈ ${escapeHtml(formatAltPrice(order.totalAmount))} · Ref: 1 USD = ${rate} KES</div>
      </div>
    </div>
    <div style="margin-top:18px;padding:12px;background:#F8FAF7;border:1px solid #E4EAE2;border-radius:10px;font-size:12px;color:#35473D;display:flex;align-items:center;gap:14px;">
      <img src="${qrDataUrl}" width="84" height="84" alt="Receipt verification QR" style="border-radius:8px;border:1px solid #DCE3DA;background:#FFFFFF;padding:4px;flex-shrink:0;" />
      <div>
        <div>Fulfillment Status: <strong>${
          isConfirmedDelivered ? 'Delivered & Confirmed' : 'Sent Out (In Transit)'
        }</strong></div>
        <div style="margin-top:4px;font-family:monospace;font-size:11px;color:#14532D;">Scan QR to verify ${escapeHtml(receiptNumber)} · Check: ${escapeHtml(checkCode)} · AGR-${escapeHtml(order.orderCode)}</div>
        <div style="margin-top:2px;font-size:11px;color:#526058;">Generated via HarvestLine Direct Farm Marketplace.</div>
      </div>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${receiptNumber}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setActionNotice(`Downloaded ${receiptNumber}.html.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14281D]/60 backdrop-blur-xs overflow-y-auto print:static print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div
        id="printable-receipt-root"
        className="bg-white border border-[#DCE3DA] rounded-2xl max-w-2xl w-full overflow-hidden my-auto print:border-0 print:rounded-none print:max-w-none"
      >
        {/* Top Modal Action Bar (hidden when printing) */}
        <div className="px-5 py-3.5 bg-[#F8FAF7] border-b border-[#DCE3DA] flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#14281D]">
            {isConfirmedDelivered ? (
              <FileCheck2 className="w-4 h-4 text-[#1B6B3A]" />
            ) : (
              <Truck className="w-4 h-4 text-[#0F5257]" />
            )}
            <span>
              {isConfirmedDelivered
                ? 'Official Delivery Receipt'
                : 'In-Transit Dispatch Receipt'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#DCE3DA] bg-white inline-flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E4EAE2] pb-5">
            <div>
              <h2 id="receipt-modal-title">
                <BrandLogo
                  size="md"
                  showWordmark
                  wordmarkClassName="font-display text-2xl font-bold text-[#14281D]"
                />
              </h2>
              <p className="text-xs text-[#4B5B51] mt-1.5">
                {isConfirmedDelivered
                  ? 'Confirmed Farm Produce Delivery & Payment Receipt'
                  : 'Dispatched Produce Delivery Note'}
              </p>
            </div>
            <div className="sm:text-right text-xs space-y-0.5">
              <p className="font-mono text-sm font-bold text-[#14281D] tabular-nums">
                {receiptNumber}
              </p>
              <p className="text-[#526058] font-mono tabular-nums">
                Verification: {checkCode}
              </p>
              <p className="text-[#526058]">{formattedDate}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#F8FAF7] border border-[#E4EAE2] rounded-xl p-4">
            <div className="space-y-1">
              <p className="text-[#526058] font-semibold">Supplier / Farm</p>
              <p className="text-sm font-semibold text-[#14281D]">{order.farmName}</p>
              <p className="text-[#4B5B51]">
                Order Code: <span className="font-mono font-semibold">{order.orderCode}</span> ·{' '}
                {order.channel === 'sms' ? 'SMS Gateway' : 'Online Web'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[#526058] font-semibold">Buyer &amp; Delivery Point</p>
              <p className="text-sm font-semibold text-[#14281D]">{order.buyerName}</p>
              <p className="text-[#4B5B51]">
                {order.deliveryMode} — {order.deliveryLandmark}
              </p>
              {(order.deliveryVehicle || order.assignedRiderName) && (
                <p className="text-[#4B5B51]">
                  Rider: <span className="font-semibold text-[#14281D]">{order.assignedRiderName || 'Assigned'}</span>
                  {order.assignedRiderVehiclePlate ? ` (${order.assignedRiderVehiclePlate})` : ''} ·{' '}
                  {order.deliveryVehicle ? VEHICLE_LABEL_MAP[order.deliveryVehicle] : 'Courier'}
                </p>
              )}
              {order.deliveryNote && (
                <p className="text-[#4B5B51]">Rider / Dispatch Note: {order.deliveryNote}</p>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCE3DA] text-[#526058]">
                  <th className="py-2 pr-3 font-semibold">Produce Item</th>
                  <th className="py-2 px-3 font-semibold">Qty</th>
                  <th className="py-2 px-3 text-right font-semibold">Unit Price</th>
                  <th className="py-2 pl-3 text-right font-semibold">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EC]">
                {order.items.map((item, idx) => (
                  <tr key={`${item.listingId}_${idx}`}>
                    <td className="py-2.5 pr-3 font-medium text-[#14281D]">
                      {item.title}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#35473D]">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#35473D]">
                      {formatPrice(item.unitPrice)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums text-[#14281D]">
                      {formatPrice(item.quantity * item.unitPrice)}
                    </td>
                  </tr>
                ))}
                {typeof order.deliveryFee === 'number' && order.deliveryFee > 0 && (
                  <tr>
                    <td className="py-2.5 pr-3 font-medium text-[#14281D]">
                      Rider Delivery Fee ({order.deliveryVehicle ? VEHICLE_LABEL_MAP[order.deliveryVehicle] : 'Courier'})
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#35473D]">
                      {typeof order.deliveryDistanceKm === 'number' ? `${order.deliveryDistanceKm} km` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#35473D]">
                      {formatPrice(order.deliveryFee)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums text-[#14281D]">
                      {formatPrice(order.deliveryFee)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#DCE3DA] pt-4">
            <div className="space-y-1 text-xs">
              <p className="text-[#35473D]">
                <span className="font-semibold text-[#14281D]">Payment Method:</span>{' '}
                {order.paymentMethod} ({paymentStatusLabel})
              </p>
              {order.paymentReference && (
                <p className="font-mono text-[#1B6B3A] font-semibold">
                  Transaction Ref: {order.paymentReference}
                </p>
              )}
              {order.payerHint && (
                <p className="text-[#526058]">Payer Phone: {order.payerHint}</p>
              )}
              <p className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] pt-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6B3A]" />
                <span>
                  {isConfirmedDelivered
                    ? 'Delivery Sent Out & Confirmed'
                    : 'Delivery Dispatched (In Transit)'}
                </span>
              </p>
            </div>

            <div className="sm:text-right">
              <p className="text-xs text-[#526058]">Total Settled ({currency})</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#14281D]">
                {formatPrice(order.totalAmount)}
              </p>
              <p className="text-[11px] font-mono text-[#526058] mt-0.5">
                ≈ {formatAltPrice(order.totalAmount)} · Ref: 1 USD = {rate} KES
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl bg-[#F8FAF7] border border-[#DCE3DA] p-3.5">
            <QrCodeImage
              value={receiptQrPayload}
              size={84}
              alt={`Receipt verification QR for ${receiptNumber}`}
              className="shrink-0"
            />
            <div className="text-xs space-y-0.5 min-w-0">
              <p className="font-semibold text-[#14281D]">
                Scannable Receipt Verification QR
              </p>
              <p className="text-[#4B5B51] leading-snug">
                Scan offline to confirm receipt authenticity, total settled, hub dock, and linked agreement{' '}
                <span className="font-mono font-semibold text-[#14532D]">AGR-{order.orderCode}</span>.
              </p>
              <p className="font-mono text-[11px] text-[#526058]">
                {receiptNumber} · Verify {checkCode}
              </p>
            </div>
          </div>

          {actionNotice && (
            <div className="p-3 rounded-xl bg-[#EDF5F0] border border-[#C7DEC9] text-xs text-[#14532D] no-print">
              {actionNotice}
            </div>
          )}

          {/* Receipt Export Actions (hidden on print) */}
          <div className="pt-2 border-t border-[#E4EAE2] flex flex-wrap items-center justify-end gap-2.5 no-print">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Copy className="w-4 h-4 text-[#1B6B3A]" />
                  <span>{copied ? 'Copied Text' : 'Copy Text'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadHtmlReceipt()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#1B6B3A]" />
                  <span>HTML</span>
                </button>
                <button
                  type="button"
                  disabled={generatingPdf}
                  onClick={() => void handleDownloadPdf()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{generatingPdf ? 'Building PDF...' : 'Save PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 text-[#1B6B3A]" />
                  <span>Print</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Lock className="w-4 h-4" />
                <span>Sign In to Export / Print Receipt</span>
                <LogIn className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
