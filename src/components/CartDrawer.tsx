import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Truck,
  Home,
  MessageSquare,
  WifiOff,
  CheckCircle2,
  Smartphone,
  Banknote,
  Clock,
  PackageCheck,
  ArrowLeft,
  FileCheck2,
  Warehouse,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CENTRAL_HUB_ID,
  DELIVERY_MODES,
  DELIVERY_WINDOWS,
  MOBILE_MONEY_CHANNELS,
  URBAN_DELIVERY_AREAS,
  maskPhoneNumber,
  type CartEntry,
  type DeliveryMode,
  type DeliveryVehicleType,
  type PaymentMethod,
  type ProduceListing,
  type ProduceOrder,
  type RiderProfile,
  type TradeAgreementTier,
} from '../types/marketplace';
import { useCurrency } from '../context/CurrencyContext';
import {
  calculateCartWeightKg,
  estimateRouteDistanceKm,
  getMatchingRiders,
  recommendVehicles,
} from '../utils/riderMatching';
import {
  AGREEMENT_VERSION,
  getAgreementTierForCart,
  getInspectionWindowForItems,
} from '../utils/tradeAgreement';
import {
  findHubById,
  formatHubOptionLabel,
  getRecommendedHubs,
} from '../data/aggregationHubs';
import { RiderSelectorPanel } from './RiderSelectorPanel';
import {
  LocationRoutePicker,
  type ComputedRouteInfo,
} from './LocationRoutePicker';
import { formatFriendlyErrorMessage } from '../firebase';
import type { LocationPoint } from '../utils/mapsQuota';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartEntry[];
  focusCheckoutSignal?: number;
  onUpdateQty: (listingId: string, nextQty: number) => void;
  onRemoveItem: (listingId: string) => void;
  onClearCart: () => void;
  isOnline: boolean;
  lowBandwidth?: boolean;
  quotaExceeded?: boolean;
  pickupLocation?: LocationPoint | null;
  onPickupLocationChange?: (point: LocationPoint) => void;
  userLocation?: LocationPoint | null;
  onUserLocationChange?: (point: LocationPoint) => void;
  isSignedIn: boolean;
  defaultBuyerName: string;
  defaultLandmark: string;
  defaultPhone: string;
  onSignInRequest: () => void;
  onSubmitOrder: (payload: {
    buyerName: string;
    deliveryMode: DeliveryMode;
    deliveryLandmark: string;
    aggregationHubId?: string;
    aggregationHubName?: string;
    pickupPointNote?: string;
    deliveryVehicle?: DeliveryVehicleType;
    deliveryDistanceKm?: number;
    deliveryWeightKg?: number;
    deliveryFee?: number;
    assignedRiderName?: string;
    assignedRiderVehiclePlate?: string;
    assignedRiderPhone?: string;
    paymentMethod: PaymentMethod;
    payerHint?: string;
    paymentReference?: string;
    agreementTier: TradeAgreementTier;
    agreementVersion: string;
    buyerAgreementAccepted: boolean;
  }) => Promise<void>;
  onSwitchToSmsWithPrefill: (command: string) => void;
  onOpenLegalPolicy?: (policy: 'terms' | 'privacy' | 'returns') => void;
  suggestedListings?: ProduceListing[];
  onAddSuggested?: (listing: ProduceListing) => void;
  orders?: ProduceOrder[];
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  focusCheckoutSignal = 0,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  isOnline,
  lowBandwidth = false,
  quotaExceeded = false,
  pickupLocation = null,
  onPickupLocationChange,
  userLocation = null,
  onUserLocationChange,
  isSignedIn,
  defaultBuyerName,
  defaultLandmark,
  defaultPhone,
  onSignInRequest,
  onSubmitOrder,
  onSwitchToSmsWithPrefill,
  onOpenLegalPolicy,
  suggestedListings = [],
  onAddSuggested,
  orders = [],
}) => {
  const { formatPrice, formatAltPrice, currency, setCurrency } = useCurrency();
  const [buyerName, setBuyerName] = useState(defaultBuyerName || '');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Doorstep Delivery');
  const [urbanArea, setUrbanArea] = useState<string>(URBAN_DELIVERY_AREAS[0]);
  const [deliveryWindow, setDeliveryWindow] = useState<string>(DELIVERY_WINDOWS[0]);
  const [deliveryLandmark, setDeliveryLandmark] = useState(defaultLandmark || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('M-Pesa');
  const [mobileMoneyPhone, setMobileMoneyPhone] = useState(defaultPhone || '');
  const [receiptCode, setReceiptCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [customDistanceKm, setCustomDistanceKm] = useState<number | null>(null);
  const [liveRouteDistanceKm, setLiveRouteDistanceKm] = useState<number | null>(null);
  const [originPoint, setOriginPoint] = useState<LocationPoint>(() =>
    pickupLocation && pickupLocation.label
      ? pickupLocation
      : {
          label: cart[0]?.listing.district || 'Central Consolidated Hub',
          source: 'manual',
        }
  );
  const [destPoint, setDestPoint] = useState<LocationPoint>(() =>
    userLocation && userLocation.label
      ? userLocation
      : { label: URBAN_DELIVERY_AREAS[0], source: 'manual' }
  );
  const [selectedVehicle, setSelectedVehicle] = useState<DeliveryVehicleType>('motorcycle');
  const [selectedRider, setSelectedRider] = useState<RiderProfile | null>(null);
  const [agreementAccepted, setAgreementAccepted] = useState(true);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [pickupPointNote, setPickupPointNote] = useState('');

  const checkoutFormRef = useRef<HTMLFormElement | null>(null);
  const landmarkInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const agreementCheckboxRef = useRef<HTMLInputElement | null>(null);
  const firstListingDistrict = cart[0]?.listing.district || 'Central Consolidated Hub';

  useEffect(() => {
    if (isOpen) {
      setErrorText('');
    }
  }, [isOpen]);

  // Sync pickup origin from saved route planner or fall back to first item's farm/market district
  useEffect(() => {
    if (pickupLocation?.label) {
      setOriginPoint(pickupLocation);
    } else {
      setOriginPoint({
        label: firstListingDistrict,
        source: 'manual',
      });
    }
    setLiveRouteDistanceKm(null);
    setCustomDistanceKm(null);
  }, [
    isOpen,
    firstListingDistrict,
    pickupLocation?.label,
    pickupLocation?.lat,
    pickupLocation?.lng,
  ]);

  // Pre-fill destination from auto-detected global userLocation when drawer opens
  useEffect(() => {
    if (isOpen && userLocation?.label) {
      setDestPoint(userLocation);
    }
  }, [isOpen, userLocation?.label, userLocation?.lat, userLocation?.lng]);

  useEffect(() => {
    if (defaultLandmark && !deliveryLandmark) setDeliveryLandmark(defaultLandmark);
  }, [defaultLandmark]);

  useEffect(() => {
    if (defaultPhone && !mobileMoneyPhone) setMobileMoneyPhone(defaultPhone);
  }, [defaultPhone]);

  useEffect(() => {
    if (isOpen && focusCheckoutSignal > 0 && checkoutFormRef.current) {
      const timer = setTimeout(() => {
        checkoutFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen, focusCheckoutSignal]);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.listing.pricePerUnit * item.quantity,
    0
  );
  const uniqueFarmerIds = Array.from(new Set(cart.map((c) => c.listing.farmerId)));
  const farmerCount = uniqueFarmerIds.length;
  const isPureCentralHub =
    farmerCount === 1 && uniqueFarmerIds[0] === CENTRAL_HUB_ID;
  const isMobileMoney = paymentMethod === 'M-Pesa' || paymentMethod === 'Airtel Money';
  const isDoorstep = deliveryMode === 'Doorstep Delivery';
  const needsRider = deliveryMode !== 'Farm Pickup';

  const originDistrict = originPoint.label.trim() || firstListingDistrict;
  const destinationLabel =
    destPoint.label.trim() || (isDoorstep ? urbanArea : deliveryLandmark.trim() || urbanArea);
  const totalWeightKg = useMemo(() => calculateCartWeightKg(cart), [cart]);
  const estimatedDistanceKm = useMemo(
    () => estimateRouteDistanceKm(originDistrict, destinationLabel),
    [originDistrict, destinationLabel]
  );
  const activeDistanceKm = customDistanceKm ?? liveRouteDistanceKm ?? estimatedDistanceKm;
  const agreementTier = useMemo(() => getAgreementTierForCart(cart), [cart]);
  const isBulkAgreement = agreementTier === 'bulk_binding';
  const showHubSelector =
    isBulkAgreement ||
    deliveryMode === 'Market Hub Drop-off' ||
    deliveryMode === 'Farm Pickup' ||
    cart.some((c) => Boolean(c.listing.aggregationHubId));

  const cartHubIds = useMemo(
    () =>
      Array.from(
        new Set(cart.map((c) => c.listing.aggregationHubId).filter(Boolean) as string[])
      ),
    [cart]
  );

  const rankedHubs = useMemo(
    () =>
      getRecommendedHubs(
        cart.map((c) => `${c.listing.district} ${c.listing.aggregationHubName || ''}`),
        cart.map((c) => c.listing.category)
      ),
    [cart]
  );

  const activeHub = findHubById(selectedHubId);

  // Auto-select default consolidated hub when drawer opens for bulk / hub-linked items
  useEffect(() => {
    if (!isOpen || cart.length === 0) return;
    if (selectedHubId) return;
    if (cartHubIds.length === 1) {
      const hub = findHubById(cartHubIds[0]);
      if (hub) {
        setSelectedHubId(hub.id);
        setPickupPointNote(
          (cart.find((c) => c.listing.pickupPointNote)?.listing.pickupPointNote ||
            `${hub.addressHint} (${hub.operatingHours})`).slice(
            0,
            BLUEPRINT_LIMITS.maxPickupPointNoteLength
          )
        );
      }
    } else if (isBulkAgreement && rankedHubs[0]) {
      setSelectedHubId(rankedHubs[0].id);
      setPickupPointNote(
        `${rankedHubs[0].addressHint} (${rankedHubs[0].operatingHours})`.slice(
          0,
          BLUEPRINT_LIMITS.maxPickupPointNoteLength
        )
      );
    }
  }, [isOpen, cart.length, cartHubIds, isBulkAgreement, rankedHubs, selectedHubId]);

  const inspectionWindow = useMemo(
    () =>
      getInspectionWindowForItems(
        cart.map((c) => ({
          title: c.listing.title,
          unit: c.listing.unit,
          category: c.listing.category,
        }))
      ),
    [cart]
  );

  const riderRec = useMemo(
    () => recommendVehicles(totalWeightKg, activeDistanceKm),
    [totalWeightKg, activeDistanceKm]
  );

  // Auto-keep selectedVehicle valid & eligible when load/distance changes
  const activeVehicleOption = useMemo(() => {
    const manual = riderRec.options.find((o) => o.id === selectedVehicle);
    if (manual && manual.eligible) return manual;
    return (
      riderRec.options.find((o) => o.id === riderRec.recommendedType) ||
      riderRec.options[0]
    );
  }, [riderRec, selectedVehicle]);

  const activeRiders = useMemo(
    () => getMatchingRiders(activeVehicleOption.id, originDistrict, destinationLabel),
    [activeVehicleOption.id, originDistrict, destinationLabel]
  );

  const activeRider =
    activeRiders.find((r) => r.id === selectedRider?.id) || activeRiders[0] || null;

  const deliveryFee = needsRider ? activeVehicleOption.estimatedFeeUsd : 0;
  const grandTotal = Number((subtotal + deliveryFee).toFixed(2));

  useEffect(() => {
    setSelectedVehicle(riderRec.recommendedType);
  }, [riderRec.recommendedType]);

  // Reset manual distance override when buyer switches urban zone
  useEffect(() => {
    setCustomDistanceKm(null);
  }, [urbanArea, originDistrict]);

  if (!isOpen) return null;

  const firstItem = cart[0];
  const smsShortcutPreview = firstItem
    ? `ORD ${firstItem.quantity} ${firstItem.listing.shortcode} ${
        isDoorstep ? 'DOOR ' : ''
      }${(deliveryLandmark || firstItem.listing.district).toUpperCase().slice(0, 24)}`
    : 'HELP';

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');

    const cleanName = (buyerName || defaultBuyerName || 'Marketplace Buyer')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.maxNameLength);
    const rawAddress = deliveryLandmark.trim();

    if (rawAddress.length < 2) {
      setErrorText(
        isDoorstep
          ? 'Enter your street, estate, house/apartment number, or gate instruction.'
          : 'Enter a delivery landmark, road junction, or pickup note (at least 2 characters).'
      );
      landmarkInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      landmarkInputRef.current?.focus();
      return;
    }

    const routePrefix =
      needsRider && originDistrict && destinationLabel
        ? `${originDistrict} -> ${destinationLabel}: `
        : '';
    const composedLandmark = isDoorstep
      ? `${routePrefix}${rawAddress} (${deliveryWindow})`
          .trim()
          .slice(0, BLUEPRINT_LIMITS.maxLandmarkLength)
      : `${routePrefix}${rawAddress}`.trim().slice(0, BLUEPRINT_LIMITS.maxLandmarkLength);

    if (isMobileMoney) {
      const cleanPhone = mobileMoneyPhone.trim();
      if (!BLUEPRINT_LIMITS.phonePattern.test(cleanPhone)) {
        setErrorText(
          `Enter a valid ${paymentMethod} mobile number (e.g. +254 712 345 678) for the payment prompt.`
        );
        phoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        phoneInputRef.current?.focus();
        return;
      }
    }

    if (!agreementAccepted) {
      setErrorText(
        isBulkAgreement
          ? 'Please accept the Bulk Supply Trade Agreement & Return/Reject Policy before placing this order.'
          : 'Please confirm the Trade Protection & Return/Reject Policy to proceed.'
      );
      agreementCheckboxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      agreementCheckboxRef.current?.focus();
      return;
    }

    if (isOnline && !isSignedIn) {
      onSignInRequest();
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitOrder({
        buyerName: cleanName,
        deliveryMode,
        deliveryLandmark: composedLandmark,
        ...(activeHub
          ? {
              aggregationHubId: activeHub.id,
              aggregationHubName: activeHub.name.slice(
                0,
                BLUEPRINT_LIMITS.maxHubNameLength
              ),
            }
          : {}),
        ...(pickupPointNote.trim()
          ? {
              pickupPointNote: pickupPointNote
                .trim()
                .slice(0, BLUEPRINT_LIMITS.maxPickupPointNoteLength),
            }
          : {}),
        ...(needsRider
          ? {
              deliveryVehicle: activeVehicleOption.id,
              deliveryDistanceKm: activeDistanceKm,
              deliveryWeightKg: totalWeightKg,
              deliveryFee,
              assignedRiderName: activeRider?.name,
              assignedRiderVehiclePlate: activeRider?.plate,
              assignedRiderPhone: activeRider?.phone,
            }
          : {}),
        paymentMethod,
        payerHint: isMobileMoney ? maskPhoneNumber(mobileMoneyPhone.trim()) : undefined,
        paymentReference:
          isMobileMoney && receiptCode.trim()
            ? receiptCode.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.maxPaymentRefLength)
            : undefined,
        agreementTier,
        agreementVersion: AGREEMENT_VERSION,
        buyerAgreementAccepted: true,
      });
      setReceiptCode('');
      onClose();
    } catch (err) {
      setErrorText(
        formatFriendlyErrorMessage(err, 'Could not submit your order. Please retry.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Cart and Checkout"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#DCE3DA]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4EAE2]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#14281D]">
              Cart &amp; Express Checkout
            </h2>
            <p className="text-xs text-[#4B5B51] mt-0.5 tabular-nums">
              {cart.length} {cart.length === 1 ? 'grocery item' : 'grocery items'}
              {farmerCount > 1 ? ` · ${farmerCount} farm dispatches` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Order Bag"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#35473D] hover:bg-[#F1F5EF] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {cart.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-[#14281D]">
                Your cart is empty
              </p>
              <p className="mt-1 text-xs text-[#526058]">
                Tap Order Now on any fresh produce item to check out for doorstep delivery or market hub pickup.
              </p>
            </div>
          ) : (
            <>
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
                  farmerCount === 1
                    ? 'bg-[#EDF5F0] border-[#C7DEC9] text-[#14532D]'
                    : 'bg-[#F8FAF7] border-[#DCE3DA] text-[#35473D]'
                }`}
              >
                <PackageCheck className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                <span>
                  {isPureCentralHub
                    ? 'Consolidated Central Hub Basket: all items ship together in 1 order, 1 payment code, 1 handover PIN, and 1 drop.'
                    : farmerCount === 1
                      ? 'Single Dispatch Order: 1 order code, 1 payment reference, and 1 delivery drop.'
                      : `Combined checkout across ${farmerCount} sources. Each direct farm dispatches separately to keep farmer stock verified; pick Central Hub Small Packs for 1 consolidated drop.`}
                </span>
              </div>

              <ul className="divide-y divide-[#E4EAE2]">
                {cart.map(({ listing, quantity }) => (
                  <li key={listing.id} className="py-3.5 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#14281D] truncate">
                          {listing.title}
                        </p>
                        <p className="text-xs text-[#526058] mt-0.5 tabular-nums">
                          {listing.farmName} · {formatPrice(listing.pricePerUnit)}/{listing.unit} · {listing.availableQty} in stock
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(listing.id)}
                        aria-label={`Remove ${listing.title}`}
                        className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-[#6A786E] hover:text-[#B42318] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#DCE3DA] rounded-xl bg-[#F8FAF7]">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(
                              listing.id,
                              quantity <= listing.minOrderQty ? 0 : quantity - 1
                            )
                          }
                          aria-label={`Decrease quantity for ${listing.title}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC] rounded-l-xl"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="px-3 text-sm font-semibold font-mono tabular-nums text-[#14281D]">
                          {quantity} {listing.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(
                              listing.id,
                              Math.min(listing.availableQty, quantity + 1)
                            )
                          }
                          aria-label={`Increase quantity for ${listing.title}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC] rounded-r-xl"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold font-mono tabular-nums text-[#14281D]">
                        {formatPrice(listing.pricePerUnit * quantity)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              {suggestedListings.length > 0 && onAddSuggested && (
                <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 space-y-2.5">
                  <p className="text-xs font-semibold text-[#14281D]">
                    Need more variety? Quick-add Hub small packs:
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {suggestedListings.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 bg-white border border-[#E4EAE2] rounded-lg px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#14281D] truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] font-mono text-[#526058]">
                            {formatPrice(item.pricePerUnit)}/{item.unit}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAddSuggested(item)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EDF5F0] border border-[#C7DEC9] text-[#14532D] font-semibold hover:bg-[#DCEBDD] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add {item.minOrderQty} {item.unit}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#1B6B3A] hover:bg-[#EDF5F0] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Continue Shopping &amp; Add More Items</span>
              </button>

              <form
                ref={checkoutFormRef}
                id="checkout-form"
                onSubmit={handleCheckout}
                noValidate
                className="space-y-4 pt-3 border-t border-[#E4EAE2]"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#35473D] mb-1.5">
                    Buyer / Receiver Name
                  </label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder={defaultBuyerName || 'e.g., Mary Atieno'}
                    maxLength={BLUEPRINT_LIMITS.maxNameLength}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#35473D] mb-1.5">
                    Delivery Method
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {DELIVERY_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setDeliveryMode(mode)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-sm font-medium flex items-center justify-between transition-colors ${
                          deliveryMode === mode
                            ? 'border-[#1B6B3A] bg-[#EDF5F0] text-[#14532D]'
                            : 'border-[#DCE3DA] bg-white text-[#35473D] hover:bg-[#F8FAF7]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {mode === 'Doorstep Delivery' ? (
                            <Home className="w-4 h-4 shrink-0" />
                          ) : (
                            <Truck className="w-4 h-4 shrink-0" />
                          )}
                          <span>
                            {mode === 'Doorstep Delivery'
                              ? 'Doorstep Delivery (Urban Home & Office)'
                              : mode}
                          </span>
                        </span>
                        {deliveryMode === mode && (
                          <CheckCircle2 className="w-4 h-4 text-[#1B6B3A]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {showHubSelector && (
                  <div className="bg-[#EDF5F0]/70 border border-[#C7DEC9] rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <Warehouse className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#14281D]">
                          {cartHubIds.length > 1 || farmerCount > 1
                            ? 'Consolidate at 1 Bulk Aggregation Hub'
                            : 'Aggregation Hub & Pickup Point'}
                        </p>
                        <p className="text-[11px] text-[#35473D] leading-snug">
                          {cartHubIds.length > 1 || farmerCount > 1
                            ? 'Your cart spans multiple farms/hubs. Pick one depot to consolidate loading and save on lorry/pickup fees.'
                            : 'Use a verified depot with weighbridge, cold room, or sealed crate bay for bulk pickup & drop-off.'}
                        </p>
                      </div>
                    </div>
                    <select
                      aria-label="Choose aggregation hub"
                      value={selectedHubId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedHubId(nextId);
                        const hub = findHubById(nextId);
                        if (hub) {
                          const point: LocationPoint = {
                            label: `${hub.name} (${hub.dockCode})`,
                            lat: hub.lat,
                            lng: hub.lng,
                            source: 'places',
                          };
                          setOriginPoint(point);
                          setLiveRouteDistanceKm(null);
                          setCustomDistanceKm(null);
                          onPickupLocationChange?.(point);
                          setPickupPointNote(
                            `${hub.addressHint} (${hub.operatingHours})`.slice(
                              0,
                              BLUEPRINT_LIMITS.maxPickupPointNoteLength
                            )
                          );
                        } else {
                          setPickupPointNote('');
                        }
                      }}
                      className="w-full min-h-[42px] px-3 py-1.5 text-xs bg-white border border-[#C7DEC9] rounded-lg text-[#14281D]"
                    >
                      <option value="">Direct Farm-Gate Pickup (No Shared Hub)</option>
                      {rankedHubs.map((hub) => (
                        <option key={hub.id} value={hub.id}>
                          {formatHubOptionLabel(hub)}
                        </option>
                      ))}
                    </select>
                    {activeHub && (
                      <>
                        <p className="text-[11px] text-[#14532D]">
                          {activeHub.facilities.join(' · ')} · Open {activeHub.operatingHours}
                        </p>
                        <input
                          type="text"
                          value={pickupPointNote}
                          onChange={(e) => setPickupPointNote(e.target.value)}
                          maxLength={BLUEPRINT_LIMITS.maxPickupPointNoteLength}
                          placeholder="Specific bay / gate note (e.g., Weighbridge Gate B)"
                          className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-[#C7DEC9] rounded-lg text-[#14281D]"
                        />
                      </>
                    )}
                  </div>
                )}

                {needsRider && (
                  <LocationRoutePicker
                    origin={originPoint}
                    destination={destPoint}
                    onOriginChange={(next) => {
                      setOriginPoint(next);
                      setLiveRouteDistanceKm(null);
                      setCustomDistanceKm(null);
                      if (next.source === 'gps' || next.source === 'places') {
                        onPickupLocationChange?.(next);
                      }
                    }}
                    onDestinationChange={(next) => {
                      setDestPoint(next);
                      setUrbanArea(next.label);
                      setLiveRouteDistanceKm(null);
                      setCustomDistanceKm(null);
                      if (next.source === 'gps' || next.source === 'places') {
                        onUserLocationChange?.(next);
                      }
                    }}
                    onRouteComputed={(info: ComputedRouteInfo) => {
                      setLiveRouteDistanceKm(info.distanceKm);
                      setCustomDistanceKm(null);
                    }}
                    isOnline={isOnline}
                    lowBandwidth={lowBandwidth}
                    quotaExceeded={quotaExceeded}
                    quickDestinations={[...URBAN_DELIVERY_AREAS]}
                  />
                )}

                {isDoorstep && (
                  <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5">
                    <label className="block text-xs font-semibold text-[#35473D] mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#1B6B3A]" />
                      <span>Drop-off Time Window</span>
                    </label>
                    <select
                      value={deliveryWindow}
                      onChange={(e) => setDeliveryWindow(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-1.5 text-xs bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                    >
                      {DELIVERY_WINDOWS.map((win) => (
                        <option key={win} value={win}>
                          {win}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#35473D] mb-1.5">
                    {isDoorstep
                      ? 'Street, Apartment / House No. & Gate Note'
                      : 'Drop-off Landmark or Pickup Window'}
                  </label>
                  <input
                    ref={landmarkInputRef}
                    type="text"
                    required
                    value={deliveryLandmark}
                    onChange={(e) => {
                      setDeliveryLandmark(e.target.value);
                      if (errorText) setErrorText('');
                    }}
                    placeholder={
                      isDoorstep
                        ? 'e.g., Wood Ave Court, Apt B4, call on arrival'
                        : 'e.g., Nakuru Main Stage Gate B, 2:00 PM'
                    }
                    maxLength={105}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                  />
                </div>

                {/* Rider & Vehicle Matching (auto-selects Motorcycle, Pickup, or Lorry by weight & distance) */}
                {needsRider && (
                  <RiderSelectorPanel
                    originLabel={originDistrict}
                    destinationLabel={destinationLabel}
                    weightKg={totalWeightKg}
                    distanceKm={activeDistanceKm}
                    onDistanceChange={(nextKm) => setCustomDistanceKm(nextKm)}
                    selectedVehicle={activeVehicleOption.id}
                    onSelectVehicle={(v) => setSelectedVehicle(v)}
                    selectedRider={activeRider}
                    onSelectRider={(r) => setSelectedRider(r)}
                    orders={orders}
                  />
                )}

                {/* Payment Method Selection: M-Pesa, Airtel Money, Cash on Delivery */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-[#35473D]">
                    How would you like to pay?
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        {
                          id: 'M-Pesa' as PaymentMethod,
                          subtitle: 'STK Push to your phone or Paybill 522522 (USSD *334#)',
                          Icon: Smartphone,
                        },
                        {
                          id: 'Airtel Money' as PaymentMethod,
                          subtitle: 'Airtel Push or Merchant Code HARVESTKE (USSD *185#)',
                          Icon: Smartphone,
                        },
                        {
                          id: 'Cash on Delivery' as PaymentMethod,
                          subtitle: 'Pay cash after inspecting groceries at your doorstep',
                          Icon: Banknote,
                        },
                      ]
                    ).map(({ id, subtitle, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left transition-colors flex items-start justify-between gap-2 ${
                          paymentMethod === id
                            ? 'border-[#1B6B3A] bg-[#EDF5F0] text-[#14532D]'
                            : 'border-[#DCE3DA] bg-white text-[#35473D] hover:bg-[#F8FAF7]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-semibold text-[#14281D]">{id}</p>
                            <p className="text-[11px] text-[#4B5B51]">{subtitle}</p>
                          </div>
                        </div>
                        {paymentMethod === id && (
                          <CheckCircle2 className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                        )}
                      </button>
                    ))}
                  </div>

                  {isMobileMoney && (
                    <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#35473D] mb-1">
                          {paymentMethod} Phone Number
                        </label>
                        <input
                          ref={phoneInputRef}
                          type="tel"
                          required
                          value={mobileMoneyPhone}
                          onChange={(e) => {
                            setMobileMoneyPhone(e.target.value);
                            if (errorText) setErrorText('');
                          }}
                          placeholder="+254 712 345 678"
                          className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                        />
                      </div>

                      <div className="text-xs text-[#35473D] space-y-1">
                        <p className="font-semibold text-[#14281D]">
                          Payment instructions ({paymentMethod}):
                        </p>
                        {paymentMethod === 'M-Pesa' ? (
                          <p>
                            Paybill <span className="font-mono font-semibold">{MOBILE_MONEY_CHANNELS.mpesa.paybill}</span> · Account = your generated Order Code (or dial{' '}
                            <span className="font-mono font-semibold">{MOBILE_MONEY_CHANNELS.mpesa.ussd}</span> offline).
                          </p>
                        ) : (
                          <p>
                            Merchant <span className="font-mono font-semibold">{MOBILE_MONEY_CHANNELS.airtel.merchantCode}</span> · Reference = your generated Order Code (or dial{' '}
                            <span className="font-mono font-semibold">{MOBILE_MONEY_CHANNELS.airtel.ussd}</span> offline).
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                          {paymentMethod} Receipt Code (optional — you can also submit after checkout)
                        </label>
                        <input
                          type="text"
                          value={receiptCode}
                          onChange={(e) => {
                            setReceiptCode(e.target.value.toUpperCase());
                            if (errorText) setErrorText('');
                          }}
                          maxLength={BLUEPRINT_LIMITS.maxPaymentRefLength}
                          placeholder="e.g., SJK84LM29P"
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono uppercase bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Seller-Buyer Trade Agreement & Anti-Manipulation Protection */}
                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 text-xs ${
                    isBulkAgreement
                      ? 'bg-[#EDF5F0] border-[#1B6B3A]/40'
                      : 'bg-[#F8FAF7] border-[#DCE3DA]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <FileCheck2 className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-[#14281D]">
                        {isBulkAgreement
                          ? `Bulk Supply Trade Agreement (v${AGREEMENT_VERSION})`
                          : `Order Protection & Return Policy (v${AGREEMENT_VERSION})`}
                      </p>
                      <p className="text-[#35473D] leading-relaxed">
                        {isBulkAgreement
                          ? 'This bulk order carries a co-signed seller–buyer agreement protecting you against wrong items, short weight, stale stock, or tampering.'
                          : 'Covers exact item match, fresh condition, and honest weight on delivery.'}{' '}
                        Inspection window: <strong>{inspectionWindow.label}</strong>. Hold your 4-digit Handover PIN until you verify delivery.
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 cursor-pointer pt-1 text-[#14281D]">
                    <input
                      ref={agreementCheckboxRef}
                      type="checkbox"
                      checked={agreementAccepted}
                      onChange={(e) => {
                        setAgreementAccepted(e.target.checked);
                        if (errorText) setErrorText('');
                      }}
                      className="w-4 h-4 mt-0.5 accent-[#1B6B3A] shrink-0"
                    />
                    <span className="leading-snug">
                      I agree to the{' '}
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLegalPolicy?.('returns');
                        }}
                        className="font-semibold text-[#1B6B3A] hover:underline"
                      >
                        Return, Reject &amp; Trade Agreement Policy
                      </button>{' '}
                      covering stale, wrong, short-weighted, or manipulated deliveries.
                    </span>
                  </label>
                </div>

                {errorText && (
                  <p className="text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3.5 py-2.5">
                    {errorText}
                  </p>
                )}

                {!isOnline && (
                  <div className="flex items-start gap-2.5 text-xs text-[#7A4100] bg-[#FEF7EC] border border-[#F5D0A9] rounded-xl p-3">
                    <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      You are offline. Placing this order saves it to your Offline Outbox with your {paymentMethod} instructions so you can still pay via USSD.
                    </span>
                  </div>
                )}
              </form>
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-[#E4EAE2] bg-[#F8FAF7] px-5 py-4 space-y-3">
            {needsRider && (
              <div className="space-y-1 text-xs text-[#4B5B51] border-b border-[#E4EAE2] pb-2.5">
                <div className="flex items-center justify-between">
                  <span>Produce Subtotal</span>
                  <span className="font-mono tabular-nums text-[#14281D]">
                    {formatPrice(subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    Rider ({activeVehicleOption.shortLabel} · {activeDistanceKm} km)
                    {activeRider ? ` · ${activeRider.name.split(' ')[0]}` : ''}
                  </span>
                  <span className="font-mono tabular-nums text-[#14281D] shrink-0">
                    {formatPrice(deliveryFee)}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 text-sm">
              <div>
                <span className="text-[#4B5B51] block">
                  Total ({deliveryMode} · {paymentMethod})
                </span>
                <button
                  type="button"
                  onClick={() => setCurrency(currency === 'KES' ? 'USD' : 'KES')}
                  className="text-[11px] font-mono text-[#1B6B3A] hover:underline"
                >
                  ≈ {formatAltPrice(grandTotal)} · Switch to {currency === 'KES' ? 'USD' : 'KES'}
                </button>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-[#14281D]">
                {formatPrice(grandTotal)}
              </span>
            </div>

            {errorText && (
              <p
                role="alert"
                aria-live="polite"
                className="text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3.5 py-2.5"
              >
                {errorText}
              </p>
            )}

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] disabled:opacity-60 transition-colors"
            >
              {submitting
                ? 'Placing Order...'
                : !isOnline
                  ? `Queue Offline Order (${paymentMethod})`
                  : !isSignedIn
                    ? 'Sign In to Complete Checkout'
                    : isMobileMoney
                      ? `Place Order & Pay via ${paymentMethod}`
                      : 'Confirm Cash on Delivery Order'}
            </button>

            <p className="text-[11px] text-[#526058] text-center leading-snug">
              By placing an order, you agree to HarvestLine&apos;s{' '}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegalPolicy?.('terms');
                }}
                className="font-semibold text-[#1B6B3A] hover:underline"
              >
                Terms of Use
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegalPolicy?.('returns');
                }}
                className="font-semibold text-[#1B6B3A] hover:underline"
              >
                Return Policy
              </button>
              , and{' '}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegalPolicy?.('privacy');
                }}
                className="font-semibold text-[#1B6B3A] hover:underline"
              >
                Privacy Policy
              </button>
              .
            </p>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwitchToSmsWithPrefill(smsShortcutPreview);
                }}
                className="min-h-[44px] text-xs font-semibold text-[#1B6B3A] hover:underline inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Send via Offline SMS instead</span>
              </button>
              <button
                type="button"
                onClick={onClearCart}
                className="min-h-[44px] text-xs font-medium text-[#526058] hover:text-[#14281D]"
              >
                Clear cart
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
