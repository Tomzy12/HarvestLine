import React, { useMemo, useState } from 'react';
import {
  X,
  Printer,
  FileDown,
  RotateCcw,
  Send,
  AlertTriangle,
  FileText,
  CheckSquare,
  Square,
  Lock,
  LogIn,
} from 'lucide-react';
import type {
  ClaimResolution,
  OrderReturnClaim,
  ProduceOrder,
  RejectReason,
} from '../types/marketplace';
import { BLUEPRINT_LIMITS } from '../types/marketplace';
import { BrandLogo } from './BrandLogo';
import { SITE_CONTACT } from '../config/siteContact';
import {
  CLAIM_RESOLUTIONS,
  CLAIM_RESOLUTION_MAP,
  REJECT_REASONS,
  getAgreementCode,
  getInspectionWindowForItems,
} from '../utils/tradeAgreement';
import { VEHICLE_LABEL_MAP } from '../utils/riderMatching';
import { buildReturnFormPdfBlob, triggerBlobDownload } from '../utils/receiptPdf';

export const RETURN_INSPECTION_CHECKLIST = [
  { key: 'broken_seal', label: 'Tamper seal broken or missing' },
  { key: 'wrong_variety', label: 'Wrong variety / fish species delivered' },
  { key: 'stale_unchilled', label: 'Stale, bruised, or unchilled on arrival' },
  { key: 'short_weight', label: 'Short weight / fewer units than billed' },
  { key: 'hidden_spoilage', label: 'Hidden spoiled layer or filler suspected' },
  { key: 'damaged_crate', label: 'Crushed crate, torn sack, or leaked liner' },
] as const;

export interface ReturnProductsFormModalProps {
  open: boolean;
  isAuthenticated?: boolean;
  onRequireSignIn?: () => void;
  order?: ProduceOrder | null;
  existingClaim?: OrderReturnClaim | null;
  canSubmitOnline?: boolean;
  onSubmitOnline?: (
    order: ProduceOrder,
    payload: {
      reason: RejectReason;
      requestedResolution: ClaimResolution;
      affectedItemTitle: string;
      affectedQty: number;
      description: string;
      evidenceNote?: string;
    }
  ) => Promise<void>;
  onClose: () => void;
}

function todayFormatted(): string {
  return new Date().toISOString().slice(0, 10);
}

export const ReturnProductsFormModal: React.FC<ReturnProductsFormModalProps> = ({
  open,
  isAuthenticated = false,
  onRequireSignIn,
  order = null,
  existingClaim = null,
  canSubmitOnline = false,
  onSubmitOnline,
  onClose,
}) => {
  const initialWindow = useMemo(
    () =>
      order
        ? getInspectionWindowForItems(order.items).label
        : 'On arrival (2h fish / 4h fresh / 24h dry)',
    [order]
  );

  const initialDelivery = order
    ? [
        order.deliveryMode,
        order.aggregationHubName || order.deliveryLandmark,
      ]
        .filter(Boolean)
        .join(' - ')
    : '';

  const initialRider = order
    ? [
        order.assignedRiderName || '',
        order.assignedRiderVehiclePlate ? `(${order.assignedRiderVehiclePlate})` : '',
        order.deliveryVehicle ? VEHICLE_LABEL_MAP[order.deliveryVehicle] || order.deliveryVehicle : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  const [orderCode, setOrderCode] = useState(order?.orderCode || '');
  const [agreementCode, setAgreementCode] = useState(
    order?.orderCode ? getAgreementCode(order.orderCode) : ''
  );
  const [farmName, setFarmName] = useState(order?.farmName || '');
  const [buyerName, setBuyerName] = useState(order?.buyerName || '');
  const [buyerPhone, setBuyerPhone] = useState(order?.payerHint || '');
  const [deliveryPoint, setDeliveryPoint] = useState(initialDelivery);
  const [riderInfo, setRiderInfo] = useState(initialRider);
  const [affectedItemTitle, setAffectedItemTitle] = useState(
    existingClaim?.affectedItemTitle || order?.items[0]?.title || ''
  );
  const [orderedQtyLabel, setOrderedQtyLabel] = useState(
    order?.items[0] ? `${order.items[0].quantity} ${order.items[0].unit}` : ''
  );
  const [affectedQty, setAffectedQty] = useState(
    String(existingClaim?.affectedQty || 1)
  );
  const [affectedUnit, setAffectedUnit] = useState<string>(order?.items[0]?.unit || 'crate');
  const [reason, setReason] = useState<RejectReason>(
    existingClaim?.reason || 'stale_or_spoiled'
  );
  const [resolution, setResolution] = useState<ClaimResolution>(
    existingClaim?.requestedResolution || 'full_refund'
  );
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [description, setDescription] = useState(existingClaim?.description || '');
  const [evidenceNote, setEvidenceNote] = useState(existingClaim?.evidenceNote || '');
  const [buyerSignatureName, setBuyerSignatureName] = useState(order?.buyerName || '');
  const [claimDate, setClaimDate] = useState(
    existingClaim?.createdAtMs
      ? new Date(existingClaim.createdAtMs).toISOString().slice(0, 10)
      : todayFormatted()
  );
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [isErrorNotice, setIsErrorNotice] = useState(false);

  if (!open) return null;

  const isReadOnlyClaim = Boolean(existingClaim);
  const formRef = order?.orderCode ? `HL-RET-${order.orderCode}` : 'HL-RET-FORM';

  const toggleCheck = (key: string) => {
    if (isReadOnlyClaim) return;
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleItemSelect = (title: string) => {
    setAffectedItemTitle(title);
    const match = order?.items.find((i) => i.title === title);
    if (match) {
      setOrderedQtyLabel(`${match.quantity} ${match.unit}`);
      setAffectedUnit(match.unit);
      setAffectedQty(String(match.quantity));
    }
  };

  const buildPdfPayload = (isBlank: boolean) => ({
    isBlank,
    formRef: isBlank ? 'HL-RET-FORM' : formRef,
    claimDate: isBlank ? undefined : claimDate,
    orderCode: isBlank ? undefined : orderCode || undefined,
    agreementCode: isBlank ? undefined : agreementCode || undefined,
    farmName: isBlank ? undefined : farmName || undefined,
    buyerName: isBlank ? undefined : buyerName || undefined,
    buyerPhone: isBlank ? undefined : buyerPhone || undefined,
    deliveryPoint: isBlank ? undefined : deliveryPoint || undefined,
    riderInfo: isBlank ? undefined : riderInfo || undefined,
    affectedItemTitle: isBlank ? undefined : affectedItemTitle || undefined,
    orderedQtyLabel: isBlank ? undefined : orderedQtyLabel || undefined,
    affectedQtyLabel: isBlank
      ? undefined
      : affectedQty
        ? `${affectedQty} ${affectedUnit}`.trim()
        : undefined,
    inspectionWindowLabel: isBlank ? undefined : initialWindow,
    selectedReasonId: isBlank ? undefined : reason,
    reasonOptions: REJECT_REASONS.map((r) => ({ id: r.id, shortLabel: r.shortLabel })),
    selectedResolutionId: isBlank ? undefined : resolution,
    resolutionOptions: CLAIM_RESOLUTIONS.map((res) => ({ id: res.id, label: res.label })),
    checklist: RETURN_INSPECTION_CHECKLIST.map((item) => ({
      key: item.key,
      label: item.label,
      checked: isBlank ? false : Boolean(checkedItems[item.key]),
    })),
    description: isBlank ? undefined : description || undefined,
    evidenceNote: isBlank ? undefined : evidenceNote || undefined,
    buyerSignatureName: isBlank ? undefined : buyerSignatureName || buyerName || undefined,
    buyerSignedDate: isBlank ? undefined : claimDate,
    sellerResponse: existingClaim?.sellerResponse || undefined,
    claimStatusLabel: existingClaim?.status
      ? existingClaim.status.replace('_', ' ').toUpperCase()
      : undefined,
    supportPhone: SITE_CONTACT.supportPhone,
  });

  const handleDownloadPdf = (isBlank: boolean) => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    setNotice('');
    setIsErrorNotice(false);
    try {
      const blob = buildReturnFormPdfBlob(buildPdfPayload(isBlank));
      const filename = isBlank
        ? 'HarvestLine-Return-Reject-Form-Blank.pdf'
        : `${formRef}.pdf`;
      triggerBlobDownload(blob, filename);
      setNotice(`Saved ${filename} to your device.`);
    } catch (err) {
      console.error('Return form PDF generation failed:', err);
      setIsErrorNotice(true);
      const reasonMsg = err instanceof Error ? err.message : 'Unexpected error';
      setNotice(`Could not generate PDF (${reasonMsg}). Use Print instead.`);
    }
  };

  const handlePrint = () => {
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    try {
      window.print();
      setIsErrorNotice(false);
      setNotice('If printing is blocked in an embedded preview, tap Filled PDF or Blank PDF.');
    } catch {
      setIsErrorNotice(true);
      setNotice('Print dialog is unavailable here. Use Filled PDF or Blank PDF to download.');
    }
  };

  const handleSubmitOnline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireSignIn?.();
      return;
    }
    if (!order || !onSubmitOnline || isReadOnlyClaim) return;
    if (description.trim().length < 5) {
      setIsErrorNotice(true);
      setNotice('Please describe the issue (at least 5 characters) before submitting online.');
      return;
    }

    const checkedLabels = RETURN_INSPECTION_CHECKLIST.filter((c) => checkedItems[c.key]).map(
      (c) => c.label
    );
    const mergedEvidence = [
      checkedLabels.length > 0 ? `Checks: ${checkedLabels.join(', ')}` : '',
      evidenceNote.trim(),
    ]
      .filter(Boolean)
      .join(' | ')
      .slice(0, BLUEPRINT_LIMITS.maxClaimEvidenceLength);

    setSubmitting(true);
    setNotice('');
    setIsErrorNotice(false);
    try {
      await onSubmitOnline(order, {
        reason,
        requestedResolution: resolution,
        affectedItemTitle: (
          affectedItemTitle.trim() ||
          order.items[0]?.title ||
          order.summaryText
        ).slice(0, 80),
        affectedQty: Math.max(1, Number(affectedQty) || 1),
        description: description.trim().slice(0, BLUEPRINT_LIMITS.maxClaimDescriptionLength),
        evidenceNote: mergedEvidence || undefined,
      });
      setNotice(
        'Claim submitted online to the seller. You can still save the filled PDF or print a copy below.'
      );
    } catch (err) {
      console.error('Online return claim submission failed:', err);
      setIsErrorNotice(true);
      setNotice('Could not submit claim online. You can still save this filled PDF.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClear = () => {
    if (isReadOnlyClaim) return;
    setAffectedQty('1');
    setCheckedItems({});
    setDescription('');
    setEvidenceNote('');
    setNotice('');
    setIsErrorNotice(false);
  };

  if (!isAuthenticated) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14281D]/60 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Sign in required for return form"
      >
        <div className="bg-white border border-[#DCE3DA] rounded-2xl max-w-md w-full p-6 space-y-4 text-center">
          <div className="w-11 h-11 rounded-full bg-[#FEF7EC] border border-[#F5D0A9] text-[#7A4100] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-[#14281D]">
              Account Required
            </h2>
            <p className="text-xs text-[#526058] leading-relaxed">
              The fillable Return / Reject Products form and downloadable PDF copies are available to signed-in HarvestLine account holders only.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onRequireSignIn?.()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#14281D]/60 backdrop-blur-xs overflow-y-auto print:static print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-form-modal-title"
    >
      <div className="bg-white border border-[#DCE3DA] rounded-2xl max-w-3xl w-full overflow-hidden my-auto max-h-[94vh] flex flex-col print:max-h-none print:border-0 print:rounded-none print:max-w-none">
        {/* Top Modal Bar */}
        <div className="px-5 py-3.5 bg-[#FEF7EC] border-b border-[#F5D0A9] flex items-center justify-between gap-3 shrink-0 no-print">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#7A4100]">
            <RotateCcw className="w-4 h-4" />
            <span>
              {isReadOnlyClaim
                ? 'Printable Return / Reject Claim Record'
                : 'Fillable Return / Reject Products Form'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close return form"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#F5D0A9] bg-white inline-flex items-center justify-center text-[#14281D] hover:bg-[#FCEAD0]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable / Printable Sheet */}
        <form
          onSubmit={(e) => void handleSubmitOnline(e)}
          className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5 text-xs print:overflow-visible print:p-4"
        >
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E4EAE2] pb-4">
            <div>
              <h2 id="return-form-modal-title">
                <BrandLogo
                  size="sm"
                  showWordmark
                  wordmarkClassName="font-display text-xl font-bold text-[#14281D]"
                />
              </h2>
              <p className="text-sm font-semibold text-[#7A4100] mt-1">
                Return / Reject Products Claim Form
              </p>
              <p className="text-[11px] text-[#526058]">
                Fill online to submit or download/print a blank or completed PDF copy.
              </p>
            </div>
            <div className="sm:text-right space-y-0.5 font-mono">
              <p className="font-bold text-[#14281D]">{formRef}</p>
              <p className="text-[11px] text-[#526058]">Date: {claimDate}</p>
              <p className="text-[11px] text-[#526058]">{initialWindow}</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#FEF7EC] border border-[#F5D0A9] p-3 flex items-start gap-2 text-[#7A4100]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-snug">
              Withhold your <strong>4-digit Handover PIN</strong> if produce or fish arrives wrong, stale, unchilled, short-weighted, or tampered with.
            </p>
          </div>

          {/* 1. Order & Parties */}
          <div className="space-y-2.5">
            <p className="font-semibold text-[#14281D] uppercase tracking-wide text-[11px]">
              1. Order, Parties &amp; Delivery Details
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Order Code
                </label>
                <input
                  type="text"
                  value={orderCode}
                  readOnly={isReadOnlyClaim || Boolean(order)}
                  onChange={(e) => {
                    setOrderCode(e.target.value);
                    if (!agreementCode || agreementCode.startsWith('AGR-')) {
                      setAgreementCode(e.target.value ? getAgreementCode(e.target.value) : '');
                    }
                  }}
                  placeholder="e.g., HL-4821"
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-[#F8FAF7] border border-[#DCE3DA] rounded-lg text-[#14281D] print:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Agreement Ref
                </label>
                <input
                  type="text"
                  value={agreementCode}
                  readOnly={isReadOnlyClaim || Boolean(order)}
                  onChange={(e) => setAgreementCode(e.target.value)}
                  placeholder="e.g., AGR-HL-4821"
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-[#F8FAF7] border border-[#DCE3DA] rounded-lg text-[#14281D] print:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={claimDate}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setClaimDate(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Buyer Phone
                </label>
                <input
                  type="text"
                  value={buyerPhone}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Seller / Farm / Cooperative
                </label>
                <input
                  type="text"
                  value={farmName}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder="Farm or aggregation supplier name"
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Buyer Name
                </label>
                <input
                  type="text"
                  value={buyerName}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => {
                    setBuyerName(e.target.value);
                    if (!buyerSignatureName) setBuyerSignatureName(e.target.value);
                  }}
                  placeholder="Full name or business name"
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Delivery Point / Aggregation Hub
                </label>
                <input
                  type="text"
                  value={deliveryPoint}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setDeliveryPoint(e.target.value)}
                  placeholder="Town, market stage, or hub bay"
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Rider Name &amp; Vehicle Plate
                </label>
                <input
                  type="text"
                  value={riderInfo}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setRiderInfo(e.target.value)}
                  placeholder="e.g., Peter Kamau (KDG 412B)"
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
            </div>
          </div>

          {/* 2. Affected Item */}
          <div className="space-y-2.5">
            <p className="font-semibold text-[#14281D] uppercase tracking-wide text-[11px]">
              2. Affected Produce / Fish Item
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Item / Variety / Grade
                </label>
                {order && order.items.length > 0 && !isReadOnlyClaim ? (
                  <select
                    value={affectedItemTitle}
                    onChange={(e) => handleItemSelect(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                  >
                    {order.items.map((it, idx) => (
                      <option key={`${it.listingId}_${idx}`} value={it.title}>
                        {it.title} ({it.quantity} {it.unit})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={affectedItemTitle}
                    readOnly={isReadOnlyClaim}
                    onChange={(e) => setAffectedItemTitle(e.target.value)}
                    placeholder="e.g., Hass Unripe Avocados (Grade A)"
                    className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                  />
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Ordered Qty
                </label>
                <input
                  type="text"
                  value={orderedQtyLabel}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setOrderedQtyLabel(e.target.value)}
                  placeholder="e.g., 5 crate"
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Reject Qty
                </label>
                <input
                  type="number"
                  min="1"
                  max="10000"
                  value={affectedQty}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setAffectedQty(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                  Unit
                </label>
                <input
                  type="text"
                  value={affectedUnit}
                  readOnly={isReadOnlyClaim}
                  onChange={(e) => setAffectedUnit(e.target.value)}
                  placeholder="crate / kg"
                  className="w-full min-h-[38px] px-2.5 py-1.5 font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                />
              </div>
            </div>
          </div>

          {/* 3. Reason & Remedy */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="font-semibold text-[#14281D] uppercase tracking-wide text-[11px]">
                3. Primary Reason
              </p>
              <select
                value={reason}
                disabled={isReadOnlyClaim}
                onChange={(e) => {
                  const next = e.target.value as RejectReason;
                  setReason(next);
                  const match = REJECT_REASONS.find((r) => r.id === next);
                  if (match) setResolution(match.recommendedResolution);
                }}
                className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
              >
                {REJECT_REASONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-[#14281D] uppercase tracking-wide text-[11px]">
                4. Requested Remedy
              </p>
              <select
                value={resolution}
                disabled={isReadOnlyClaim}
                onChange={(e) => setResolution(e.target.value as ClaimResolution)}
                className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
              >
                {CLAIM_RESOLUTIONS.map((res) => (
                  <option key={res.id} value={res.id}>
                    {res.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 5. Inspection Checklist */}
          <div className="space-y-2">
            <p className="font-semibold text-[#14281D] uppercase tracking-wide text-[11px]">
              5. Condition &amp; Anti-Manipulation Checklist
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {RETURN_INSPECTION_CHECKLIST.map((item) => {
                const checked = Boolean(checkedItems[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={isReadOnlyClaim}
                    onClick={() => toggleCheck(item.key)}
                    className={`min-h-[38px] px-3 py-2 rounded-lg border text-left inline-flex items-center gap-2 transition-colors ${
                      checked
                        ? 'bg-[#EDF5F0] border-[#1B6B3A] text-[#14532D] font-semibold'
                        : 'bg-white border-[#DCE3DA] text-[#35473D] hover:bg-[#F8FAF7]'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-[#1B6B3A] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[#8B9890] shrink-0" />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6. Description & Evidence */}
          <div className="space-y-2.5">
            <p className="font-semibold text-[#14281D] uppercase tracking-wide text-[11px]">
              6. Issue Description &amp; Evidence Notes
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                What happened?
              </label>
              <textarea
                rows={3}
                readOnly={isReadOnlyClaim}
                maxLength={BLUEPRINT_LIMITS.maxClaimDescriptionLength}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe variety mismatch, spoiled or unchilled condition, short weight, or hidden tampering."
                className="w-full px-3 py-2 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                Evidence Notes (scale reading, seal code, photo count, witness)
              </label>
              <input
                type="text"
                readOnly={isReadOnlyClaim}
                maxLength={BLUEPRINT_LIMITS.maxClaimEvidenceLength}
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="e.g., Weighed 19 kg instead of 22 kg at gate with hub clerk"
                className="w-full min-h-[38px] px-3 py-1.5 font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
              />
            </div>
          </div>

          {/* Existing seller response when viewing a saved claim */}
          {existingClaim?.sellerResponse && (
            <div className="rounded-xl bg-[#EDF5F0] border border-[#C7DEC9] p-3 space-y-1">
              <p className="font-semibold text-[#14532D]">
                Seller Response ({existingClaim.status.replace('_', ' ').toUpperCase()})
              </p>
              <p className="text-[#14281D]">{existingClaim.sellerResponse}</p>
            </div>
          )}

          {/* 7. Signature */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-[#526058] mb-1">
                Buyer Signature / Full Name
              </label>
              <input
                type="text"
                readOnly={isReadOnlyClaim}
                value={buyerSignatureName}
                onChange={(e) => setBuyerSignatureName(e.target.value)}
                placeholder="Type full name for digital copy"
                className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
              />
            </div>
            <div className="rounded-lg border border-dashed border-[#DCE3DA] bg-[#F8FAF7] px-3 py-2 flex flex-col justify-center">
              <span className="text-[10px] font-semibold text-[#526058] uppercase">
                Requested Remedy Summary
              </span>
              <span className="text-[#14281D] font-semibold">
                {CLAIM_RESOLUTION_MAP[resolution]}
              </span>
            </div>
          </div>

          {notice && (
            <div
              className={`p-3 rounded-xl border text-xs no-print ${
                isErrorNotice
                  ? 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                  : 'bg-[#EDF5F0] border-[#C7DEC9] text-[#14532D]'
              }`}
            >
              {notice}
            </div>
          )}

          {/* Footer Action Bar */}
          <div className="pt-3 border-t border-[#E4EAE2] flex flex-wrap items-center justify-between gap-2.5 no-print">
            <div className="flex flex-wrap items-center gap-2">
              {canSubmitOnline && order && onSubmitOnline && !isReadOnlyClaim && (
                <button
                  type="submit"
                  disabled={submitting || description.trim().length < 5}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#7A4100] text-white text-xs font-semibold hover:bg-[#5E3200] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit Claim Online'}</span>
                </button>
              )}
              {!isReadOnlyClaim && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#526058] hover:bg-[#F8FAF7]"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadPdf(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-4 h-4 text-[#1B6B3A]" />
                <span>Blank PDF</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                <span>{isReadOnlyClaim ? 'Save PDF' : 'Save Filled PDF'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-[#1B6B3A]" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
