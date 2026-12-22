import React, { useMemo, useState } from 'react';
import { X, Download, Printer, QrCode, ShieldCheck, Copy } from 'lucide-react';
import type { ProduceListing, ProduceOrder } from '../types/marketplace';
import { findHubById } from '../data/aggregationHubs';
import {
  buildLotQrPayload,
  buildSealedCrateQrPayload,
  downloadQrLabelPng,
} from '../utils/qrPayloads';
import { QrCodeImage } from './QrCodeImage';

interface SealedCrateTagsModalProps {
  isOpen: boolean;
  onClose: () => void;
  order?: ProduceOrder | null;
  listing?: ProduceListing | null;
}

export const SealedCrateTagsModal: React.FC<SealedCrateTagsModalProps> = ({
  isOpen,
  onClose,
  order = null,
  listing = null,
}) => {
  const [crateCount, setCrateCount] = useState(1);
  const [copiedKey, setCopiedKey] = useState('');
  const [downloadingKey, setDownloadingKey] = useState('');

  const defaultCrateCount = useMemo(() => {
    if (!order) return 1;
    const totalUnits = order.items.reduce((s, item) => s + Math.max(1, Math.round(item.quantity)), 0);
    return Math.min(12, Math.max(1, totalUnits));
  }, [order]);

  React.useEffect(() => {
    if (isOpen && order) {
      setCrateCount(defaultCrateCount);
    }
  }, [isOpen, order?.id, defaultCrateCount]);

  if (!isOpen || (!order && !listing)) return null;

  const handleCopyPayload = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2000);
    } catch {
      setCopiedKey('');
    }
  };

  const hubForOrder = order ? findHubById(order.aggregationHubId) : undefined;
  const hubForListing = listing ? findHubById(listing.aggregationHubId) : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sealed Crate & Lot QR Tags"
    >
      <div className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#DCE3DA] overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4EAE2]">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#14281D] inline-flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#1B6B3A]" />
              <span>
                {order ? 'Sealed Crate & Bulk Lot QR Tags' : 'Produce Lot QR Sticker'}
              </span>
            </h2>
            <p className="text-xs text-[#526058] mt-0.5">
              {order
                ? 'Attach to each crate, sack, or iced fish box to verify count, hub dock, and trade agreement.'
                : 'Label crates or sacks at farm gate or aggregation hub for fast, tamper-checked dispatch.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR tags modal"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#35473D] hover:bg-[#F1F5EF]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {order && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-4 py-3 text-xs text-[#14532D]">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#1B6B3A] shrink-0" />
                  <span>
                    Linked to <strong className="font-mono">AGR-{order.orderCode}</strong>
                    {hubForOrder ? ` · Hub ${hubForOrder.dockCode}` : ''}
                  </span>
                </span>
                <label className="inline-flex items-center gap-2 font-semibold">
                  <span>Crates / Sacks:</span>
                  <select
                    value={crateCount}
                    onChange={(e) => setCrateCount(Number(e.target.value))}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#C7DEC9] font-mono text-[#14281D]"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Tag' : 'Tags'}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {Array.from({ length: crateCount }, (_, idx) => {
                  const crateNo = idx + 1;
                  const payload = buildSealedCrateQrPayload(order, crateNo, crateCount);
                  const tagKey = `${order.orderCode}_${crateNo}`;
                  const hubLabel = hubForOrder
                    ? `${hubForOrder.name} (${hubForOrder.dockCode})`
                    : order.aggregationHubName || order.farmName;
                  return (
                    <div
                      key={tagKey}
                      className="rounded-2xl border border-[#DCE3DA] bg-[#F8FAF7] p-4 flex flex-col items-center text-center gap-3"
                    >
                      <div className="w-full flex items-center justify-between text-[11px] font-mono font-semibold text-[#1B6B3A]">
                        <span>SEALED LOT</span>
                        <span>
                          TAG {crateNo}/{crateCount}
                        </span>
                      </div>
                      <QrCodeImage
                        value={payload}
                        size={148}
                        alt={`Sealed crate QR tag ${crateNo} of ${crateCount} for ${order.orderCode}`}
                      />
                      <div className="space-y-0.5 text-xs w-full">
                        <p className="font-mono font-bold text-[#14281D]">
                          {order.orderCode} · AGR-{order.orderCode}
                        </p>
                        <p className="text-[#35473D] line-clamp-1">{order.summaryText}</p>
                        <p className="text-[11px] text-[#526058] line-clamp-1">{hubLabel}</p>
                      </div>
                      <div className="w-full flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyPayload(tagKey, payload)}
                          className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[11px] font-semibold text-[#14281D] inline-flex items-center justify-center gap-1 hover:bg-[#EDF5F0]"
                        >
                          <Copy className="w-3.5 h-3.5 text-[#1B6B3A]" />
                          <span>{copiedKey === tagKey ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={downloadingKey === tagKey}
                          onClick={async () => {
                            setDownloadingKey(tagKey);
                            try {
                              await downloadQrLabelPng({
                                filename: `HarvestLine_Crate_${order.orderCode}_${crateNo}of${crateCount}`,
                                heading: `Sealed Crate Tag ${crateNo}/${crateCount}`,
                                title: order.items[0]?.title || order.farmName,
                                metaLines: [
                                  `ORDER: ${order.orderCode}`,
                                  `AGR:   AGR-${order.orderCode}`,
                                  `HUB:   ${hubForOrder?.dockCode || order.farmName}`,
                                  `BUYER: ${order.buyerName}`,
                                ],
                                payload,
                                footerNote: 'Scan before breaking seal · Protected by HarvestLine Return Policy',
                              });
                            } finally {
                              setDownloadingKey('');
                            }
                          }}
                          className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#14532D] disabled:opacity-60"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{downloadingKey === tagKey ? 'Saving...' : 'PNG'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {!order && listing && (() => {
            const payload = buildLotQrPayload(listing);
            const tagKey = `lot_${listing.id}`;
            return (
              <div className="rounded-2xl border border-[#DCE3DA] bg-[#F8FAF7] p-5 flex flex-col items-center text-center gap-3.5 max-w-sm mx-auto">
                <div className="w-full flex items-center justify-between text-[11px] font-mono font-semibold text-[#1B6B3A]">
                  <span>PRODUCE LOT TAG</span>
                  <span>SMS {listing.shortcode}</span>
                </div>
                <QrCodeImage
                  value={payload}
                  size={196}
                  alt={`Lot QR sticker for ${listing.title}`}
                />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-sm text-[#14281D]">{listing.title}</p>
                  <p className="text-[#4B5B51]">
                    {listing.farmName} · {listing.district}
                  </p>
                  <p className="text-[11px] font-mono text-[#526058]">
                    {hubForListing
                      ? `Hub: ${hubForListing.name} (${hubForListing.dockCode})`
                      : 'Direct Farm-Gate Lot'}{' '}
                    · Min {listing.minOrderQty} {listing.unit}
                  </p>
                  <p className="text-[11px] text-[#1B6B3A] font-medium">
                    {listing.harvestLabel}
                  </p>
                </div>
                <div className="w-full flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyPayload(tagKey, payload)}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] inline-flex items-center justify-center gap-1.5 hover:bg-[#EDF5F0]"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#1B6B3A]" />
                    <span>{copiedKey === tagKey ? 'Copied Code' : 'Copy Code'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey === tagKey}
                    onClick={async () => {
                      setDownloadingKey(tagKey);
                      try {
                        await downloadQrLabelPng({
                          filename: `HarvestLine_Lot_${listing.shortcode}`,
                          heading: `Produce Lot Sticker · ${listing.shortcode}`,
                          title: listing.title,
                          metaLines: [
                            `CODE:  ${listing.shortcode}`,
                            `HUB:   ${hubForListing?.dockCode || listing.district}`,
                            `UNIT:  ${listing.unit} (Min ${listing.minOrderQty})`,
                            `FRESH: ${listing.harvestLabel}`,
                          ],
                          payload,
                          footerNote: `Direct from ${listing.farmName} · Scan with HarvestLine`,
                        });
                      } finally {
                        setDownloadingKey('');
                      }
                    }}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#14532D] disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadingKey === tagKey ? 'Saving...' : 'Download PNG'}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="pt-2 border-t border-[#E4EAE2] flex justify-end gap-2 no-print">
            <button
              type="button"
              onClick={() => {
                try {
                  window.print();
                } catch {
                  // Ignore if blocked in embedded preview
                }
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-[#1B6B3A]" />
              <span>Print Tags</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
