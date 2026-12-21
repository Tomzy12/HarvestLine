import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  MessageSquare,
  RotateCcw,
  Truck,
  PackageCheck,
  MapPin,
  ArrowRight,
  CheckCircle2,
  Bike,
  Warehouse,
} from 'lucide-react';
import {
  CENTRAL_HUB_ID,
  PRODUCE_CATEGORIES,
  getStockState,
  isSmallPackListing,
  type CartEntry,
  type PackSizeFilter,
  type ProduceCategory,
  type ProduceListing,
  type ProduceOrder,
  type VarietyBasketPreset,
} from '../types/marketplace';
import { AGGREGATION_HUBS, findHubById } from '../data/aggregationHubs';
import { PRODUCE_IMAGES } from '../data/starterListings';
import { useCurrency } from '../context/CurrencyContext';
import {
  calculateCartWeightKg,
  estimateRouteDistanceKm,
  recommendVehicles,
} from '../utils/riderMatching';

interface BuyProduceViewProps {
  catalog: ProduceListing[];
  baskets: VarietyBasketPreset[];
  cart: CartEntry[];
  recentOrders: ProduceOrder[];
  lowBandwidth: boolean;
  isOnline: boolean;
  isSignedIn: boolean;
  savedPhone: string;
  savedLandmark: string;
  onAddToCart: (listing: ProduceListing, quantity: number) => void;
  onUpdateQty: (listingId: string, nextQty: number) => void;
  onRemoveItem: (listingId: string) => void;
  onClearCart: () => void;
  onAddBasket: (basket: VarietyBasketPreset, openCheckout: boolean) => void;
  onReorderOrder: (order: ProduceOrder) => void;
  onSelectProduct: (listing: ProduceListing) => void;
  onOpenCheckout: () => void;
  onOpenTracker: () => void;
  onOrderViaSms: (prefill: string) => void;
  onSignInRequest: () => void;
  onManageContact: () => void;
}

function computeBasketStats(
  basket: VarietyBasketPreset,
  catalog: ProduceListing[]
): { total: number; inStock: boolean; itemCount: number } {
  let total = 0;
  let availableCount = 0;
  for (const ref of basket.items) {
    const match = catalog.find((l) => l.id === ref.listingId);
    if (match && match.availableQty >= ref.quantity) {
      total += match.pricePerUnit * ref.quantity;
      availableCount += 1;
    }
  }
  return {
    total: Number(total.toFixed(2)),
    inStock: availableCount === basket.items.length,
    itemCount: basket.items.length,
  };
}

export const BuyProduceView: React.FC<BuyProduceViewProps> = ({
  catalog,
  baskets,
  cart,
  recentOrders,
  lowBandwidth,
  isOnline,
  isSignedIn,
  savedPhone,
  savedLandmark,
  onAddToCart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onAddBasket,
  onReorderOrder,
  onSelectProduct,
  onOpenCheckout,
  onOpenTracker,
  onOrderViaSms,
  onSignInRequest,
  onManageContact,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();

  const [searchQuery, setSearchQuery] = useState('');
  const [packSize, setPackSize] = useState<PackSizeFilter>('all');
  const [category, setCategory] = useState<'All' | ProduceCategory>('All');
  const [hubFilter, setHubFilter] = useState<string>('all');
  const [inStockOnly, setInStockOnly] = useState(false);

  const inStockCount = useMemo(
    () =>
      catalog.filter((item) => getStockState(item.availableQty, item.minOrderQty).state !== 'out_of_stock')
        .length,
    [catalog]
  );

  const activeHubsInCatalog = useMemo(() => {
    const ids = new Set<string>();
    for (const item of catalog) {
      if (item.aggregationHubId) ids.add(item.aggregationHubId);
    }
    return AGGREGATION_HUBS.filter((h) => ids.has(h.id));
  }, [catalog]);

  const filteredListings = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (hubFilter !== 'all' && item.aggregationHubId !== hubFilter) return false;
      const smallPack = isSmallPackListing(item);
      if (packSize === 'small_pack' && !smallPack) return false;
      if (packSize === 'bulk' && smallPack) return false;
      if (inStockOnly && getStockState(item.availableQty, item.minOrderQty).state === 'out_of_stock') {
        return false;
      }
      if (!term) return true;
      return (
        item.title.toLowerCase().includes(term) ||
        item.farmName.toLowerCase().includes(term) ||
        item.district.toLowerCase().includes(term) ||
        (item.aggregationHubName || '').toLowerCase().includes(term) ||
        item.shortcode.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term)
      );
    });
  }, [catalog, searchQuery, packSize, category, hubFilter, inStockOnly]);

  const cartSubtotal = useMemo(
    () =>
      Number(
        cart
          .reduce((sum, entry) => sum + entry.listing.pricePerUnit * entry.quantity, 0)
          .toFixed(2)
      ),
    [cart]
  );

  const cartUnitCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const supplierGroups = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of cart) {
      map.set(entry.listing.farmerId, entry.listing.farmName);
    }
    return Array.from(map.entries());
  }, [cart]);

  const fulfillmentLabel = useMemo(() => {
    if (supplierGroups.length === 0) return 'Add items';
    if (supplierGroups.length === 1) {
      return supplierGroups[0][0] === CENTRAL_HUB_ID
        ? '1 Hub Drop'
        : '1 Direct Farm';
    }
    return `${supplierGroups.length} Farm Drops`;
  }, [supplierGroups]);

  const smsPrefill = useMemo(() => {
    if (cart.length === 0) return 'PACKS';
    const first = cart[0];
    const cleanLandmark = (savedLandmark || 'MARKET').split(/[,\s]+/)[0].toUpperCase();
    return `ORD ${first.quantity} ${first.listing.shortcode} ${cleanLandmark}`;
  }, [cart, savedLandmark]);

  const riderPreview = useMemo(() => {
    if (cart.length === 0) return null;
    const weightKg = calculateCartWeightKg(cart);
    const origin = cart[0]?.listing.district || 'Central Consolidated Hub';
    const dest = savedLandmark || 'Nairobi CBD / Westlands';
    const distKm = estimateRouteDistanceKm(origin, dest);
    const rec = recommendVehicles(weightKg, distKm);
    const match = rec.options.find((o) => o.id === rec.recommendedType) || rec.options[0];
    return { weightKg, distKm, match };
  }, [cart, savedLandmark]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setPackSize('all');
    setCategory('All');
    setHubFilter('all');
    setInStockOnly(false);
  };

  return (
    <section className="space-y-8">
      {/* Header matching SellerDeskView */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCE3DA] pb-5">
        <div>
          <p className="text-xs font-medium text-[#1B6B3A]">
            Buyer Ordering Desk · Small Packs &amp; Bulk Lots
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#14281D] tracking-tight">
            Buy Fresh Farm Produce
          </h1>
          <p className="mt-1.5 text-sm text-[#4B5B51] max-w-2xl">
            Build a multi-item basket across households packs and wholesale crates. Items stay in your cart while you keep shopping.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            onClick={onOpenTracker}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Truck className="w-3.5 h-3.5 text-[#1B6B3A]" />
            <span>Track Order</span>
          </button>
          <button
            type="button"
            onClick={() => onOrderViaSms(smsPrefill)}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#1B6B3A] text-[#1B6B3A] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Order via SMS</span>
          </button>
        </div>
      </div>

      {/* 4-Metric Quick Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-b border-[#E4EAE2] pb-5">
        <div>
          <p className="text-xs text-[#526058]">Active Lots Available</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {inStockCount} <span className="text-sm font-medium text-[#526058]">/ {catalog.length}</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-[#526058]">Items in Cart</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {cart.length} <span className="text-sm font-medium text-[#526058]">({cartUnitCount} units)</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-[#526058]">Cart Subtotal</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {formatPrice(cartSubtotal)}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-[#526058]">
            ≈ {formatAltPrice(cartSubtotal)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#526058]">Fulfillment Grouping</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
            {fulfillmentLabel}
          </p>
        </div>
      </div>

      {/* Quick-Pick Variety Baskets Strip */}
      {baskets.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#14281D] inline-flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-[#1B6B3A]" />
              <span>Quick-Pick Variety Baskets</span>
            </h2>
            <span className="text-xs text-[#526058]">
              One tap adds every item in the bundle to your cart
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {baskets.map((basket) => {
              const stats = computeBasketStats(basket, catalog);
              return (
                <div
                  key={basket.id}
                  className="bg-white border border-[#DCE3DA] rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-[11px] text-[#526058]">
                      <span className="font-mono font-semibold text-[#1B6B3A]">
                        SMS {basket.shortcode}
                      </span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{basket.audienceLabel}</span>
                    </p>
                    <h3 className="text-sm font-semibold text-[#14281D]">
                      {basket.title}
                    </h3>
                    <p className="text-xs text-[#4B5B51] line-clamp-2 leading-relaxed">
                      {basket.summary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#F0F4EE] flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold tabular-nums text-[#14281D]">
                        {formatPrice(stats.total)}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums text-[#6A786E]">
                        ≈ {formatAltPrice(stats.total)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!stats.inStock}
                      onClick={() => onAddBasket(basket, false)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>{stats.inStock ? 'Add Basket' : 'Unavailable'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Fast Multi-Item Order Sheet */}
        <div className="lg:col-span-8 space-y-4">
          {/* Controls Toolbar */}
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search produce, farm, district, or SMS code..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                />
              </div>

              <select
                aria-label="Filter by category"
                value={category}
                onChange={(e) => setCategory(e.target.value as 'All' | ProduceCategory)}
                className="min-h-[44px] px-3 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] sm:w-48"
              >
                <option value="All">All Categories</option>
                {PRODUCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Filter by pack size"
                className="inline-flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl"
              >
                {(
                  [
                    { id: 'all', label: 'All Sizes' },
                    { id: 'small_pack', label: 'Small Packs' },
                    { id: 'bulk', label: 'Bulk Lots' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPackSize(opt.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      packSize === opt.id
                        ? 'bg-white text-[#14281D] shadow-xs'
                        : 'text-[#4B5B51] hover:text-[#14281D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by aggregation hub"
                value={hubFilter}
                onChange={(e) => setHubFilter(e.target.value)}
                className="min-h-[36px] px-3 py-1.5 text-xs bg-[#F8FAF7] border border-[#DCE3DA] rounded-lg text-[#14281D] max-w-full sm:max-w-[260px]"
              >
                <option value="all">All Aggregation Hubs / Farms</option>
                {activeHubsInCatalog.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.town} · {hub.name} ({hub.dockCode})
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#35473D] cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                  className="w-4 h-4 accent-[#1B6B3A]"
                />
                <span>In stock only</span>
              </label>
            </div>
            {hubFilter !== 'all' && (() => {
              const chosenHub = findHubById(hubFilter);
              if (!chosenHub) return null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EDF5F0] border border-[#C7DEC9] px-3.5 py-2 text-xs text-[#14532D]">
                  <span className="inline-flex items-center gap-1.5">
                    <Warehouse className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      <strong>{chosenHub.name}</strong> ({chosenHub.dockCode}) · {chosenHub.addressHint} · {chosenHub.operatingHours}
                    </span>
                  </span>
                  <span className="text-[11px] font-medium">
                    {chosenHub.facilities.join(' · ')}
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Order Sheet List */}
          {filteredListings.length === 0 ? (
            <div className="bg-white border border-[#DCE3DA] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#14281D]">
                No produce matches your current filters
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#1B6B3A] hover:bg-[#F8FAF7]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#DCE3DA] rounded-2xl divide-y divide-[#E4EAE2]">
              <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-5 py-2.5 text-[11px] font-semibold text-[#526058] bg-[#F8FAF7] rounded-t-2xl">
                <span className="col-span-6">Produce &amp; Source</span>
                <span className="col-span-3 text-right">Price / Unit</span>
                <span className="col-span-3 text-right">Quantity</span>
              </div>

              {filteredListings.map((item) => {
                const stock = getStockState(item.availableQty, item.minOrderQty);
                const isOut = stock.state === 'out_of_stock';
                const cartEntry = cart.find((c) => c.listing.id === item.id);
                const isHub = item.farmerId === CENTRAL_HUB_ID;
                const imgSrc = PRODUCE_IMAGES[item.imageKey];

                return (
                  <div
                    key={item.id}
                    className="p-4 sm:px-5 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:items-center hover:bg-[#FBFCFA] transition-colors"
                  >
                    {/* Produce & Source */}
                    <div className="sm:col-span-6 flex items-start gap-3 min-w-0">
                      {!lowBandwidth && imgSrc && (
                        <button
                          type="button"
                          onClick={() => onSelectProduct(item)}
                          className="hidden sm:block w-12 h-12 rounded-xl overflow-hidden bg-[#EDF2EC] shrink-0 focus:outline-none"
                          aria-label={`View details for ${item.title}`}
                        >
                          <img
                            src={imgSrc}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-[#526058] truncate">
                          <span className="font-mono font-semibold text-[#1B6B3A]">
                            {item.shortcode}
                          </span>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span>{isHub ? 'Central Hub' : item.farmName}</span>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span
                            className={`font-semibold tabular-nums ${
                              stock.state === 'out_of_stock'
                                ? 'text-[#B42318]'
                                : stock.state === 'low_stock'
                                  ? 'text-[#7A4100]'
                                  : 'text-[#1B6B3A]'
                            }`}
                          >
                            {isOut
                              ? 'Out of Stock'
                              : `${stock.label} (${item.availableQty} ${item.unit})`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectProduct(item)}
                          className="mt-0.5 text-left text-sm font-semibold text-[#14281D] hover:text-[#1B6B3A] transition-colors line-clamp-1"
                        >
                          {item.title}
                        </button>
                        <p className="text-[11px] text-[#526058] truncate">
                          {item.district} · Min {item.minOrderQty} {item.unit}
                          {item.aggregationHubName ? ` · Hub: ${item.aggregationHubName}` : ''}
                        </p>
                      </div>
                    </div>

                    {/* Price */}
                    <div className="sm:col-span-3 flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center gap-1">
                      <span className="font-mono text-sm font-bold tabular-nums text-[#14281D] whitespace-nowrap">
                        {formatPrice(item.pricePerUnit)}
                        <span className="text-xs font-normal text-[#526058]">
                          /{item.unit}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[#6A786E] whitespace-nowrap">
                        ≈ {formatAltPrice(item.pricePerUnit)}/{item.unit}
                      </span>
                    </div>

                    {/* Inline Quantity Action */}
                    <div className="sm:col-span-3 flex sm:justify-end">
                      {isOut ? (
                        <button
                          type="button"
                          disabled
                          className="w-full sm:w-auto min-h-[42px] px-3.5 py-2 rounded-xl bg-[#9BA89E] text-white text-xs font-semibold cursor-not-allowed whitespace-nowrap"
                        >
                          Out of Stock
                        </button>
                      ) : cartEntry ? (
                        <div className="w-full sm:w-auto inline-flex items-center justify-between border border-[#1B6B3A] rounded-xl bg-[#EDF5F0]">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(
                                item.id,
                                cartEntry.quantity <= item.minOrderQty
                                  ? 0
                                  : cartEntry.quantity - 1
                              )
                            }
                            aria-label={`Decrease quantity for ${item.title}`}
                            className="min-h-[42px] min-w-[38px] flex items-center justify-center text-[#14532D] hover:bg-[#DCEBDD] rounded-l-xl"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-mono font-bold tabular-nums text-[#14281D] whitespace-nowrap">
                            {cartEntry.quantity} {item.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(
                                item.id,
                                Math.min(item.availableQty, cartEntry.quantity + 1)
                              )
                            }
                            aria-label={`Increase quantity for ${item.title}`}
                            className="min-h-[42px] min-w-[38px] flex items-center justify-center text-[#14532D] hover:bg-[#DCEBDD] rounded-r-xl"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddToCart(item, item.minOrderQty)}
                          className="w-full sm:w-auto min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Add {item.minOrderQty} {item.unit}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Sticky Live Cart, Saved Defaults & Quick Reorder */}
        <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
          {/* Live Buyer Cart */}
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#14281D] inline-flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#1B6B3A]" />
                <span>Your Order Cart ({cart.length})</span>
              </h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={onClearCart}
                  className="text-xs font-semibold text-[#B42318] hover:underline whitespace-nowrap"
                >
                  Clear Cart
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-6 text-center space-y-2 border-y border-[#E4EAE2]">
                <p className="text-sm font-medium text-[#14281D]">
                  Your basket is empty
                </p>
                <p className="text-xs text-[#526058]">
                  Tap Add next to any produce row or choose a quick-pick variety basket to start building your order.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-[#EDF5F0] border border-[#C7DEC9] px-3 py-2 text-[11px] text-[#14532D] leading-relaxed">
                  {supplierGroups.length === 1 && supplierGroups[0][0] === CENTRAL_HUB_ID ? (
                    <span>
                      <strong>Consolidated Central Hub Basket:</strong> 1 payment reference and 1 single doorstep drop.
                    </span>
                  ) : supplierGroups.length === 1 ? (
                    <span>
                      Direct dispatch from <strong>{supplierGroups[0][1]}</strong>.
                    </span>
                  ) : (
                    <span>
                      Items from <strong>{supplierGroups.length} suppliers</strong>—grouped automatically at checkout.
                    </span>
                  )}
                </div>

                <ul className="divide-y divide-[#E4EAE2] max-h-[280px] overflow-y-auto pr-1">
                  {cart.map((entry) => (
                    <li key={entry.listing.id} className="py-3 first:pt-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#14281D] truncate">
                            {entry.listing.title}
                          </p>
                          <p className="text-[11px] text-[#526058] font-mono tabular-nums">
                            {formatPrice(entry.listing.pricePerUnit)}/{entry.listing.unit}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(entry.listing.id)}
                          aria-label={`Remove ${entry.listing.title}`}
                          className="p-1 text-[#6A786E] hover:text-[#B42318]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#DCE3DA] rounded-lg bg-[#F8FAF7]">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(
                                entry.listing.id,
                                entry.quantity <= entry.listing.minOrderQty
                                  ? 0
                                  : entry.quantity - 1
                              )
                            }
                            aria-label={`Decrease ${entry.listing.title}`}
                            className="min-h-[34px] min-w-[32px] flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC] rounded-l-lg"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 text-[11px] font-mono font-bold tabular-nums text-[#14281D]">
                            {entry.quantity} {entry.listing.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(
                                entry.listing.id,
                                Math.min(entry.listing.availableQty, entry.quantity + 1)
                              )
                            }
                            aria-label={`Increase ${entry.listing.title}`}
                            className="min-h-[34px] min-w-[32px] flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC] rounded-r-lg"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="font-mono text-xs font-bold tabular-nums text-[#14281D]">
                          {formatPrice(entry.listing.pricePerUnit * entry.quantity)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>

                {riderPreview && (
                  <div className="rounded-xl bg-[#F8FAF7] border border-[#DCE3DA] px-3 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-start gap-2 min-w-0">
                      <Bike className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#14281D] truncate">
                          Auto-match: {riderPreview.match.label}
                        </p>
                        <p className="text-[#526058] tabular-nums">
                          {riderPreview.weightKg} kg · ~{riderPreview.distKm} km · choose rider at checkout
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#1B6B3A] shrink-0 whitespace-nowrap">
                      ~{formatPrice(riderPreview.match.estimatedFeeUsd)}
                    </span>
                  </div>
                )}

                <div className="pt-3 border-t border-[#E4EAE2] flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#35473D]">Total</span>
                  <div className="text-right">
                    <p className="font-mono text-lg font-bold tabular-nums text-[#14281D]">
                      {formatPrice(cartSubtotal)}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-[#526058]">
                      ≈ {formatAltPrice(cartSubtotal)}
                    </p>
                  </div>
                </div>
              </>
            )}

            <div className="space-y-2">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={onOpenCheckout}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onOrderViaSms(smsPrefill)}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F1F5EF] transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#1B6B3A]" />
                <span>{cart.length > 0 ? 'Send via Offline SMS' : 'Browse SMS Shortcodes'}</span>
              </button>
            </div>
          </div>

          {/* Saved Buyer Defaults */}
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-[#14281D] inline-flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#1B6B3A]" />
              <span>Saved Buyer Defaults</span>
            </h3>
            {isSignedIn ? (
              <div className="space-y-2 text-xs text-[#4B5B51]">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[#526058]">Phone</span>
                  <span className="font-mono text-[#14281D] text-right">
                    {savedPhone || 'Not saved yet'}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[#526058]">Landmark</span>
                  <span className="text-[#14281D] text-right max-w-[180px] truncate">
                    {savedLandmark || 'Not saved yet'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onManageContact}
                  className="mt-2 w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7]"
                >
                  Update Contact &amp; Landmark
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-[#526058] leading-relaxed">
                  Sign in to sync your saved delivery landmark, mobile number, and past orders across devices.
                </p>
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={onSignInRequest}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] disabled:opacity-50"
                >
                  Sign In with Google
                </button>
              </div>
            )}
          </div>

          {/* Quick Reorder from Recent Orders */}
          {recentOrders.length > 0 && (
            <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#14281D] inline-flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[#1B6B3A]" />
                <span>Quick Reorder</span>
              </h3>
              <ul className="divide-y divide-[#E4EAE2]">
                {recentOrders.slice(0, 3).map((order) => (
                  <li key={order.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-mono font-bold text-[#14281D]">
                          {order.orderCode}
                          <span className="font-sans font-medium text-[#526058] ml-1.5 capitalize">
                            · {order.status.replace('_', ' ')}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#4B5B51] line-clamp-1 mt-0.5">
                          {order.summaryText}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums text-[#14281D] shrink-0">
                        {formatPrice(order.totalAmount)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onReorderOrder(order)}
                      className="min-h-[36px] px-3 py-1 rounded-lg border border-[#DCE3DA] text-xs font-semibold text-[#1B6B3A] hover:bg-[#EDF5F0] inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Reorder Items</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
