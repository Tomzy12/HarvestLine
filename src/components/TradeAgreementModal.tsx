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
  Printer,
  FileText,
  Lock,
  LogIn,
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
import {
  buildAgreementPdfBlob,
  buildBlankAgreementPdfBlob,
  triggerBlobDownload,
} from '../utils/receiptPdf';
import { SITE_CONTACT } from '../config/siteContact';

interface TradeAgreementModalProps {
  order: ProduceOrder | null;
  isAuthenticated?: boolean;
  onRequireSignIn?: () => void;
  isFarmerView?: boolean;
  onClose: () => void;
  onCoSign?: (order: ProduceOrder) => Promise<void>;
  onOpenPolicy?: () => void;
}

export const TradeAgreementModal: React.FC<TradeAgreementModalProps> = ({
  order,
  isAuthenticated = false,
  onRequireSignIn,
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
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    try {
      await navigator.clipboard.writeText(buildAgreementPlainText(order, formatPrice));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleSavePdf = () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    setDownloadingPdf(true);
    try {
      const pdfBlob = buildAgreementPdfBlob({
        agreementCode,
        version: order.agreementVersion || AGREEMENT_VERSION,
        isBulkBinding: tier === 'bulk_binding',
        farmName: order.farmName || 'HarvestLine Partner Farm',
        buyerName: order.buyerName || 'Buyer',
        orderCode: order.orderCode || 'ORDER',
        inspectionLabel: windowSpec.label,
        items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
          quantity: Number.isFinite(item.quantity) ? item.quantity : 0,
          unit: item.unit || 'unit',
          title: item.title || 'Produce item',
          lineTotalLabel: formatPrice((Number.isFinite(item.quantity) ? item.quantity : 0) * (Number.isFinite(item.unitPrice) ? item.unitPrice : 0)),
        })),
        totalLabel: `${formatPrice(order.totalAmount)} (~ ${formatAltPrice(order.totalAmount)})`,
        clauses: clauses.map((c) => ({
          number: c.number,
          title: c.title,
          body: c.body,
        })),
        buyerSigned,
        sellerSigned,
      });
      triggerBlobDownload(pdfBlob, `${agreementCode}.pdf`);
    } catch (err) {
      console.error('Agreement PDF generation failed:', err);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSaveBlankFormPdf = () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    try {
      const blob = buildBlankAgreementPdfBlob({
        version: order.agreementVersion || AGREEMENT_VERSION,
        clauses: getAgreementClauses('bulk_binding', 'On arrival (2h fish / 4h fresh / 24h dry)'),
        supportPhone: SITE_CONTACT.supportPhone,
      });
      triggerBlobDownload(blob, 'HarvestLine-Trade-Agreement-Blank-Form.pdf');
    } catch (err) {
      console.error('Blank agreement PDF generation failed:', err);
    }
  };

  const handlePrint = () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    window.print();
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

        <div className="border-t border-[#E4EAE2] bg-[#F8FAF7] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleSavePdf}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{downloadingPdf ? 'Saving...' : 'Save PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveBlankFormPdf}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-[#1B6B3A]" />
                  <span>Blank Form PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 text-[#1B6B3A]" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copied ? (
                    <CheckCircle2 className="w-4 h-4 text-[#1B6B3A]" />
                  ) : (
                    <Copy className="w-4 h-4 text-[#1B6B3A]" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy Text'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-4 h-4" />
                <span>Sign In to Download / Print</span>
                <LogIn className="w-3.5 h-3.5" />
              </button>
            )}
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
