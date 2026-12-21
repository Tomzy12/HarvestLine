import React, { useState } from 'react';
import {
  X,
  FileCheck2,
  ShieldCheck,
  Copy,
  CheckCircle2,
  FileDown,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import type { ProduceOrder } from '../types/marketplace';
import { BrandLogo } from './BrandLogo';
import { useCurrency } from '../context/CurrencyContext';
import {
  AGREEMENT_VERSION,
  buildAgreementPlainText,
  getAgreementClauses,
  getAgreementCode,
  getInspectionWindowForItems,
  isBulkOrder,
} from '../utils/tradeAgreement';

interface TradeAgreementModalProps {
  order: ProduceOrder | null;
  isFarmerView?: boolean;
  onClose: () => void;
  onCoSign?: (order: ProduceOrder) => Promise<void>;
  onOpenPolicy?: () => void;
}

export const TradeAgreementModal: React.FC<TradeAgreementModalProps> = ({
  order,
  isFarmerView = false,
  onClose,
  onCoSign,
  onOpenPolicy,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [coSigning, setCoSigning] = useState(false);

  if (!order) return null;

  const tier = isBulkOrder(order) ? 'bulk_binding' : 'standard';
  const agreementCode = getAgreementCode(order.orderCode);
  const windowSpec = getInspectionWindowForItems(order.items);
  const clauses = getAgreementClauses(tier, windowSpec.label);
  const buyerSigned = order.buyerAgreementAccepted !== false;
  const sellerSigned = Boolean(order.sellerAgreementAccepted);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildAgreementPlainText(order, formatPrice));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleSavePdf = async () => {
    setDownloadingPdf(true);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 44;
      const contentWidth = pageWidth - margin * 2;
      let y = 48;

      doc.setFillColor(20, 40, 29);
      doc.rect(margin, y - 14, contentWidth, 56, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('HarvestLine Trade Agreement', margin + 16, y + 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(
        tier === 'bulk_binding'
          ? 'Bulk Supply Binding Agreement & Return/Reject Terms'
          : 'Standard Produce Protection & Return/Reject Terms',
        margin + 16,
        y + 25
      );
      doc.setFont('courier', 'bold');
      doc.setFontSize(11);
      doc.text(agreementCode, pageWidth - margin - 16, y + 8, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`v${order.agreementVersion || AGREEMENT_VERSION}`, pageWidth - margin - 16, y + 24, {
        align: 'right',
      });

      y += 62;
      doc.setDrawColor(220, 227, 218);
      doc.setFillColor(248, 250, 247);
      doc.roundedRect(margin, y, contentWidth, 72, 6, 6, 'FD');

      doc.setTextColor(82, 96, 88);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('SELLER / SUPPLIER', margin + 14, y + 18);
      doc.text('BUYER & DELIVERY POINT', margin + contentWidth / 2 + 8, y + 18);

      doc.setTextColor(20, 40, 29);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(order.farmName, margin + 14, y + 34);
      doc.text(order.buyerName, margin + contentWidth / 2 + 8, y + 34);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(75, 91, 81);
      doc.text(`Order: ${order.orderCode}`, margin + 14, y + 50);
      doc.text(
        `Inspection: ${windowSpec.label}`,
        margin + contentWidth / 2 + 8,
        y + 50
      );

      y += 94;
      doc.setTextColor(20, 40, 29);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Contracted Items & Quantities', margin, y);
      y += 14;
      doc.setDrawColor(220, 227, 218);
      doc.line(margin, y, pageWidth - margin, y);
      y += 14;

      order.items.forEach((item) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.text(`${item.quantity} ${item.unit}  ${item.title}`, margin, y);
        doc.setFont('courier', 'bold');
        doc.text(formatPrice(item.quantity * item.unitPrice), pageWidth - margin, y, {
          align: 'right',
        });
        y += 16;
      });

      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.text('TOTAL ORDER VALUE', margin, y);
      doc.setFont('courier', 'bold');
      doc.text(`${formatPrice(order.totalAmount)} (≈ ${formatAltPrice(order.totalAmount)})`, pageWidth - margin, y, {
        align: 'right',
      });

      y += 28;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Terms & Anti-Manipulation Clauses', margin, y);
      y += 16;

      clauses.forEach((c) => {
        if (y > 720) {
          doc.addPage();
          y = 52;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(20, 40, 29);
        doc.text(`${c.number}. ${c.title}`, margin, y);
        y += 13;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(75, 91, 81);
        const lines = doc.splitTextToSize(c.body, contentWidth) as string[];
        doc.text(lines, margin, y);
        y += lines.length * 12 + 10;
      });

      y += 12;
      doc.setDrawColor(200, 214, 202);
      doc.roundedRect(margin, y, contentWidth, 56, 6, 6, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(20, 40, 29);
      doc.text(
        `Buyer Accepted: ${buyerSigned ? 'YES (Signed at Checkout)' : 'Pending'}`,
        margin + 14,
        y + 22
      );
      doc.text(
        `Seller Co-Signed: ${sellerSigned ? 'YES (Co-signed by Supplier)' : 'Pending Seller Co-Signature'}`,
        margin + contentWidth / 2 + 8,
        y + 22
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(82, 96, 88);
      doc.text(
        'Withhold your 4-digit Handover PIN if items are wrong, stale, short-weighted, or tampered with.',
        margin + 14,
        y + 42
      );

      doc.save(`${agreementCode}.pdf`);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Seller-Buyer Trade Agreement"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#DCE3DA] overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4EAE2] bg-[#F8FAF7]">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" showWordmark={false} />
            <div className="min-w-0">
              <p className="font-display text-base sm:text-lg font-bold text-[#14281D] truncate">
                {tier === 'bulk_binding'
                  ? 'Bulk Supply Trade Agreement'
                  : 'Order Protection Agreement'}
              </p>
              <p className="font-mono text-[11px] text-[#526058]">
                {agreementCode} · v{order.agreementVersion || AGREEMENT_VERSION}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close agreement"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[#35473D] hover:bg-[#EDF2EC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs">
          {/* Parties & Signatures Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold text-[#526058]">Seller / Supplier</p>
              <p className="text-sm font-bold text-[#14281D]">{order.farmName}</p>
              <p
                className={`inline-flex items-center gap-1 font-semibold pt-1 ${
                  sellerSigned ? 'text-[#1B6B3A]' : 'text-[#7A4100]'
                }`}
              >
                {sellerSigned ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
                <span>
                  {sellerSigned ? 'Seller Co-Signed' : 'Awaiting Seller Co-Signature'}
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] p-3.5 space-y-1">
              <p className="text-[11px] font-semibold text-[#526058]">Buyer</p>
              <p className="text-sm font-bold text-[#14281D]">{order.buyerName}</p>
              <p
                className={`inline-flex items-center gap-1 font-semibold pt-1 ${
                  buyerSigned ? 'text-[#1B6B3A]' : 'text-[#7A4100]'
                }`}
              >
                {buyerSigned ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
                <span>{buyerSigned ? 'Accepted at Checkout' : 'Pending'}</span>
              </p>
            </div>
          </div>

          {/* Inspection Window Banner */}
          <div className="rounded-xl border border-[#C7DEC9] bg-[#EDF5F0] p-3.5 flex items-start gap-2.5 text-[#14532D]">
            <ShieldCheck className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#14281D]">
                Inspection &amp; Reject Window: {windowSpec.label}
              </p>
              <p className="mt-0.5 text-[#35473D]">
                Applies to: {windowSpec.categoryNote}. Always keep your 4-digit Handover PIN until you verify item type, weight, freshness, and seals.
              </p>
            </div>
          </div>

          {/* Contracted Items */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#14281D]">
              Contracted Items ({order.items.length})
            </h3>
            <div className="border border-[#E4EAE2] rounded-xl divide-y divide-[#E4EAE2]">
              {order.items.map((item, idx) => (
                <div
                  key={`${item.listingId}_${idx}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[#14281D] font-medium">
                    <span className="font-mono font-semibold">
                      {item.quantity} {item.unit}
                    </span>{' '}
                    · {item.title}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#14281D] shrink-0">
                    {formatPrice(item.quantity * item.unitPrice)}
                  </span>
                </div>
              ))}
              <div className="px-3.5 py-2.5 bg-[#F8FAF7] flex items-center justify-between font-bold text-[#14281D] rounded-b-xl">
                <span>Total Contract Value</span>
                <span className="font-mono tabular-nums">{formatPrice(order.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Clauses */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#14281D]">
              Anti-Manipulation &amp; Quality Clauses
            </h3>
            {clauses.map((c) => (
              <div
                key={c.number}
                className="p-3.5 rounded-xl border border-[#E4EAE2] space-y-1"
              >
                <p className="font-semibold text-[#14281D]">
                  <span className="font-mono text-[#1B6B3A] mr-1.5">{c.number}.</span>
                  {c.title}
                </p>
                <p className="text-[#4B5B51] leading-relaxed">{c.body}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-[#FEF7EC] border border-[#F5D0A9] p-3 flex items-start gap-2 text-[#7A4100]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              This operational template documents mutual trade expectations on HarvestLine. It is not formal legal advice; large commercial contracts may attach additional signed purchase orders.
            </p>
          </div>
        </div>

        <div className="border-t border-[#E4EAE2] bg-[#F8FAF7] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleSavePdf()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4" />
              <span>{downloadingPdf ? 'Saving...' : 'Save PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5"
            >
              {copied ? (
                <CheckCircle2 className="w-4 h-4 text-[#1B6B3A]" />
              ) : (
                <Copy className="w-4 h-4 text-[#1B6B3A]" />
              )}
              <span>{copied ? 'Copied' : 'Copy Text'}</span>
            </button>
            {onOpenPolicy && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPolicy();
                }}
                className="min-h-[42px] px-3 py-2 text-xs font-semibold text-[#1B6B3A] hover:underline"
              >
                Full Return Policy
              </button>
            )}
          </div>

          {isFarmerView &&
            !sellerSigned &&
            onCoSign &&
            order.status !== 'cancelled' &&
            order.status !== 'delivered' && (
            <button
              type="button"
              disabled={coSigning}
              onClick={async () => {
                setCoSigning(true);
                try {
                  await onCoSign(order);
                } finally {
                  setCoSigning(false);
                }
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>{coSigning ? 'Co-Signing...' : 'Co-Sign Agreement'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
