import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Truck,
  MessageSquare,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Warehouse,
  QrCode,
} from 'lucide-react';
import { getStockState, type ProduceListing, type ProduceOrder } from '../types/marketplace';
import { findHubById } from '../data/aggregationHubs';
import { computeSellerTrustProfile } from '../data/trustProfiles';
import { TrustProfileBadge } from './TrustProfileBadge';
import { ProduceVisual } from './ProduceVisual';
import { SealedCrateTagsModal } from './SealedCrateTagsModal';
import { useCurrency } from '../context/CurrencyContext';

interface ProductDetailModalProps {
  listing: ProduceListing | null;
  lowBandwidth: boolean;
  orders?: ProduceOrder[];
  onClose: () => void;
  onAddToCart: (listing: ProduceListing, quantity: number) => void;
  onOrderNow: (listing: ProduceListing, quantity: number) => void;
  onOrderViaSms: (command: string) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  listing,
  lowBandwidth,
  orders = [],
  onClose,
  onAddToCart,
  onOrderNow,
  onOrderViaSms,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();
  const [quantity, setQuantity] = useState(listing?.minOrderQty ?? 1);
  const [showLotQr, setShowLotQr] = useState(false);

  useEffect(() => {
    if (listing) {
      setQuantity(listing.minOrderQty);
      setShowLotQr(false);
    }
  }, [listing?.id]);

  if (!listing) return null;

  const stock = getStockState(listing.availableQty, listing.minOrderQty);
  const isOutOfStock = stock.state === 'out_of_stock';
  const currentQty = isOutOfStock
    ? 0
    : Math.max(listing.minOrderQty, Math.min(listing.availableQty, quantity));
  const smsCommand = `ORD ${Math.max(listing.minOrderQty, currentQty)} ${listing.shortcode} ${listing.district.toUpperCase()} STAGE`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-xs md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={listing.title}
    >
      <div className="w-full md:max-w-3xl bg-white rounded-t-3xl md:rounded-2xl border border-[#DCE3DA] overflow-hidden max-h-[92vh] flex flex-col">
        <div className="md:hidden w-10 h-1.5 bg-[#CFD8CD] rounded-full mx-auto my-3 shrink-0" />

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E4EAE2] shrink-0 gap-2">
          <div className="text-xs text-[#526058] truncate">
            <span>{listing.category}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="font-mono font-medium text-[#14281D]">SMS {listing.shortcode}</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowLotQr(true)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#C7DEC9] bg-[#EDF5F0] text-[#14532D] text-[11px] font-semibold hover:bg-[#DCEBDD] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-[#1B6B3A]" />
              <span>Lot QR Tag</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close produce details"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#35473D] hover:bg-[#F1F5EF]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 md:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div className="rounded-xl overflow-hidden border border-[#E4EAE2]">
            <ProduceVisual
              imageKey={listing.imageKey}
              title={listing.title}
              category={listing.category}
              shortcode={listing.shortcode}
              lowBandwidth={lowBandwidth}
              aspectClass="aspect-[4/3]"
            />
          </div>

          <div className="flex flex-col justify-between space-y-4">
            <div>
              <div className="mb-1.5">
                {stock.state === 'in_stock' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B6B3A]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>In Stock · {listing.availableQty} {listing.unit} available</span>
                  </span>
                )}
                {stock.state === 'low_stock' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A4100]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Low Stock · Only {listing.availableQty} {listing.unit} left</span>
                  </span>
                )}
                {stock.state === 'out_of_stock' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318]">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Out of Stock · Restocking soon</span>
                  </span>
                )}
              </div>

              <h2 className="font-display text-2xl font-bold text-[#14281D] leading-tight">
                {listing.title}
              </h2>
              <p className="mt-1 text-sm text-[#4B5B51]">
                {listing.farmName} · Grown by {listing.farmerName}
              </p>
              <div className="mt-3">
                <TrustProfileBadge
                  variant="card"
                  profile={computeSellerTrustProfile(
                    listing.farmerId,
                    listing.farmName,
                    listing.farmerName,
                    listing.district,
                    orders
                  )}
                />
              </div>

              {listing.description && (
                <p className="mt-3 text-sm text-[#35473D] leading-relaxed">
                  {listing.description}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-2xl font-bold font-mono tabular-nums text-[#14281D]">
                  {formatPrice(listing.pricePerUnit)}
                </span>
                <span className="text-sm text-[#526058]">per {listing.unit}</span>
                <span className="text-xs font-mono text-[#526058]">
                  (≈ {formatAltPrice(listing.pricePerUnit)}/{listing.unit})
                </span>
              </div>

              <div className="mt-4 pt-4 border-t border-[#E4EAE2] space-y-2 text-sm text-[#35473D]">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                  <span>
                    {listing.district} · {listing.harvestLabel}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Truck className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                  <span>{listing.deliveryModes}</span>
                </div>
                {(listing.aggregationHubName || listing.pickupPointNote) && (() => {
                  const hub = findHubById(listing.aggregationHubId);
                  return (
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#EDF5F0] border border-[#C7DEC9] px-3 py-2.5 text-xs text-[#14532D]">
                      <Warehouse className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-semibold">
                          Consolidated Pickup Hub: {listing.aggregationHubName || hub?.name || 'Regional Depot'}
                          {hub ? ` (${hub.dockCode})` : ''}
                        </p>
                        {listing.pickupPointNote && (
                          <p className="text-[#35473D]">{listing.pickupPointNote}</p>
                        )}
                        {hub && (
                          <p className="text-[11px] text-[#35473D]">
                            {hub.facilities.join(' · ')} · {hub.operatingHours}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}
                <p className="text-xs text-[#526058] tabular-nums">
                  Minimum order: {listing.minOrderQty} {listing.unit} · Doorstep &amp; Hub delivery · M-Pesa, Airtel Money &amp; COD
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E4EAE2] space-y-3">
              {!isOutOfStock && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-semibold text-[#35473D]">Quantity</span>
                  <div className="inline-flex items-center border border-[#DCE3DA] rounded-xl bg-[#F8FAF7]">
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.max(listing.minOrderQty, currentQty - 1))}
                      aria-label="Decrease quantity"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC] rounded-l-xl"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-3.5 text-sm font-semibold font-mono tabular-nums text-[#14281D]">
                      {currentQty} {listing.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.min(listing.availableQty, currentQty + 1))}
                      aria-label="Increase quantity"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC] rounded-r-xl"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={() => {
                  onAddToCart(listing, currentQty);
                  onClose();
                }}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] disabled:cursor-not-allowed transition-colors"
              >
                {isOutOfStock
                  ? 'Currently Out of Stock'
                  : `Add to Cart & Keep Shopping — ${formatPrice(listing.pricePerUnit * currentQty)}`}
              </button>

              {!isOutOfStock && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOrderNow(listing, currentQty);
                      onClose();
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F8FAF7] transition-colors"
                  >
                    Checkout Now Only
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOrderViaSms(smsCommand);
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-[#14281D] text-xs font-semibold hover:bg-[#EDF2EC] transition-colors flex items-center justify-center gap-2"
                  >
                    <MessageSquare className="w-4 h-4 text-[#1B6B3A]" />
                    <span>Order via SMS ({listing.shortcode})</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <SealedCrateTagsModal
        isOpen={showLotQr}
        listing={listing}
        onClose={() => setShowLotQr(false)}
      />
    </div>
  );
};
