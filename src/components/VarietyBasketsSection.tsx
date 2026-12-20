import React from 'react';
import { PackageCheck, Plus, Truck, ArrowDownRight } from 'lucide-react';
import type { ProduceListing, VarietyBasketPreset } from '../types/marketplace';
import { ProduceVisual } from './ProduceVisual';
import { useCurrency } from '../context/CurrencyContext';

interface VarietyBasketsSectionProps {
  baskets: VarietyBasketPreset[];
  catalog: ProduceListing[];
  lowBandwidth: boolean;
  onAddBasket: (basket: VarietyBasketPreset, openCheckout: boolean) => void;
  onFilterSmallPacks: () => void;
}

function getBasketTotal(basket: VarietyBasketPreset, catalog: ProduceListing[]): {
  total: number;
  inStock: boolean;
  itemCount: number;
} {
  let total = 0;
  let inStock = true;
  let itemCount = 0;

  for (const ref of basket.items) {
    const listing = catalog.find((l) => l.id === ref.listingId);
    if (!listing || listing.availableQty < ref.quantity) {
      inStock = false;
      continue;
    }
    total += listing.pricePerUnit * ref.quantity;
    itemCount += 1;
  }

  return {
    total: Number(total.toFixed(2)),
    inStock: inStock && itemCount === basket.items.length,
    itemCount: basket.items.length,
  };
}

export const VarietyBasketsSection: React.FC<VarietyBasketsSectionProps> = ({
  baskets,
  catalog,
  lowBandwidth,
  onAddBasket,
  onFilterSmallPacks,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();
  return (
    <section
      aria-label="Centralized Hub Variety Baskets"
      className="space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#1B6B3A] inline-flex items-center gap-1.5">
            <PackageCheck className="w-3.5 h-3.5" />
            <span>Centralized Hub · Mixed Small Quantities</span>
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#14281D] tracking-tight">
            One-Tap Variety Baskets
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#4B5B51] max-w-2xl">
            Small household portions from multiple farms consolidated into one order, one payment reference, and one doorstep drop.
          </p>
        </div>

        <button
          type="button"
          onClick={onFilterSmallPacks}
          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#1B6B3A] hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
        >
          <span>Build Your Own Small-Pack Basket</span>
          <ArrowDownRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {baskets.map((basket) => {
          const stats = getBasketTotal(basket, catalog);
          return (
            <article
              key={basket.id}
              className="group bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div>
                <ProduceVisual
                  imageKey={basket.imageKey}
                  title={basket.title}
                  category="Vegetables"
                  shortcode={basket.shortcode}
                  lowBandwidth={lowBandwidth}
                  aspectClass="aspect-[16/9]"
                />
                <div className="p-4 pb-2 space-y-1.5">
                  <div className="text-xs text-[#526058] truncate">
                    <span className="font-mono font-semibold text-[#1B6B3A]">
                      SMS {basket.shortcode}
                    </span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{basket.audienceLabel}</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#14281D] line-clamp-1">
                    {basket.title}
                  </h3>
                  <p className="text-xs text-[#4B5B51] line-clamp-2 leading-relaxed">
                    {basket.summary}
                  </p>
                </div>
              </div>

              <div className="px-4 py-3.5 mt-2 border-t border-[#F0F4EE] space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono text-base font-bold tabular-nums text-[#14281D]">
                      {formatPrice(stats.total)}
                    </span>
                    <span className="text-[11px] font-mono text-[#526058] ml-1.5">
                      ≈ {formatAltPrice(stats.total)}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      stats.inStock ? 'text-[#1B6B3A]' : 'text-[#B42318]'
                    }`}
                  >
                    {stats.inStock
                      ? `1 Consolidated Drop · ${stats.itemCount} items`
                      : 'Check Individual Stock'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!stats.inStock}
                    onClick={() => onAddBasket(basket, false)}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Add Basket</span>
                  </button>
                  <button
                    type="button"
                    disabled={!stats.inStock}
                    onClick={() => onAddBasket(basket, true)}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F1F5EF] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Truck className="w-3.5 h-3.5 shrink-0" />
                    <span>Add &amp; Checkout</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
