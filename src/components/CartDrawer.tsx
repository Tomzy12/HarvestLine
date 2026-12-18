import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Truck,
  MessageSquare,
  WifiOff,
  CheckCircle2,
  Smartphone,
  Banknote,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  DELIVERY_MODES,
  MOBILE_MONEY_CHANNELS,
  maskPhoneNumber,
  type CartEntry,
  type DeliveryMode,
  type PaymentMethod,
} from '../types/marketplace';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartEntry[];
  onUpdateQty: (listingId: string, nextQty: number) => void;
  onRemoveItem: (listingId: string) => void;
  onClearCart: () => void;
  isOnline: boolean;
  isSignedIn: boolean;
  defaultBuyerName: string;
  defaultLandmark: string;
  defaultPhone: string;
  onSignInRequest: () => void;
  onSubmitOrder: (payload: {
    buyerName: string;
    deliveryMode: DeliveryMode;
    deliveryLandmark: string;
    paymentMethod: PaymentMethod;
    payerHint?: string;
    paymentReference?: string;
  }) => Promise<void>;
  onSwitchToSmsWithPrefill: (command: string) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  isOnline,
  isSignedIn,
  defaultBuyerName,
  defaultLandmark,
  defaultPhone,
  onSignInRequest,
  onSubmitOrder,
  onSwitchToSmsWithPrefill,
}) => {
  const [buyerName, setBuyerName] = useState(defaultBuyerName || '');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('Market Hub Drop-off');
  const [deliveryLandmark, setDeliveryLandmark] = useState(defaultLandmark || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('M-Pesa');
  const [mobileMoneyPhone, setMobileMoneyPhone] = useState(defaultPhone || '');
  const [receiptCode, setReceiptCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (defaultLandmark && !deliveryLandmark) setDeliveryLandmark(defaultLandmark);
  }, [defaultLandmark]);

  useEffect(() => {
    if (defaultPhone && !mobileMoneyPhone) setMobileMoneyPhone(defaultPhone);
  }, [defaultPhone]);

  if (!isOpen) return null;

  const subtotal = cart.reduce(
    (sum, item) => sum + item.listing.pricePerUnit * item.quantity,
    0
  );
  const farmerCount = new Set(cart.map((c) => c.listing.farmerId)).size;
  const isMobileMoney = paymentMethod === 'M-Pesa' || paymentMethod === 'Airtel Money';

  const firstItem = cart[0];
  const smsShortcutPreview = firstItem
    ? `ORD ${firstItem.quantity} ${firstItem.listing.shortcode} ${
        (deliveryLandmark || firstItem.listing.district).toUpperCase().slice(0, 28)
      }`
    : 'HELP';

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');

    const cleanName = (buyerName || defaultBuyerName || 'Marketplace Buyer')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.maxNameLength);
    const cleanLandmark = deliveryLandmark
      .trim()
      .slice(0, BLUEPRINT_LIMITS.maxLandmarkLength);

    if (cleanLandmark.length < 2) {
      setErrorText(
        'Enter a delivery landmark, road junction, or pickup note (at least 2 characters).'
      );
      return;
    }

    if (isMobileMoney) {
      const cleanPhone = mobileMoneyPhone.trim();
      if (!BLUEPRINT_LIMITS.phonePattern.test(cleanPhone)) {
        setErrorText(
          `Enter a valid ${paymentMethod} mobile number (e.g. +254 712 345 678) for the payment prompt.`
        );
        return;
      }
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
        deliveryLandmark: cleanLandmark,
        paymentMethod,
        payerHint: isMobileMoney ? maskPhoneNumber(mobileMoneyPhone.trim()) : undefined,
        paymentReference: isMobileMoney && receiptCode.trim()
          ? receiptCode.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.maxPaymentRefLength)
          : undefined,
      });
      setReceiptCode('');
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Could not submit your order. Please retry.'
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
              Cart &amp; Checkout
            </h2>
            <p className="text-xs text-[#4B5B51] mt-0.5 tabular-nums">
              {cart.length} {cart.length === 1 ? 'produce item' : 'produce items'}
              {farmerCount > 1 ? ` · ${farmerCount} separate farm deliveries` : ''}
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
                Add fresh produce from the market or send a quick SMS order without data.
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[#E4EAE2]">
                {cart.map(({ listing, quantity }) => (
                  <li key={listing.id} className="py-3.5 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#14281D] truncate">
                          {listing.title}
                        </p>
                        <p className="text-xs text-[#526058] mt-0.5 tabular-nums">
                          {listing.farmName} · ${listing.pricePerUnit.toFixed(2)}/{listing.unit} · {listing.availableQty} in stock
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
                              Math.max(listing.minOrderQty, quantity - 1)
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
                        ${(listing.pricePerUnit * quantity).toFixed(2)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4 pt-3 border-t border-[#E4EAE2]">
                <div>
                  <label className="block text-xs font-semibold text-[#35473D] mb-1.5">
                    Buyer / Contact Name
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
                          <Truck className="w-4 h-4 shrink-0" />
                          <span>{mode}</span>
                        </span>
                        {deliveryMode === mode && (
                          <CheckCircle2 className="w-4 h-4 text-[#1B6B3A]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#35473D] mb-1.5">
                    Drop-off Landmark or Pickup Window
                  </label>
                  <input
                    type="text"
                    required
                    value={deliveryLandmark}
                    onChange={(e) => setDeliveryLandmark(e.target.value)}
                    placeholder="e.g., Nakuru Main Stage Gate B, 2:00 PM"
                    maxLength={BLUEPRINT_LIMITS.maxLandmarkLength}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                  />
                </div>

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
                          subtitle: 'Pay cash after inspecting produce at delivery or pickup',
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
                          type="tel"
                          required
                          value={mobileMoneyPhone}
                          onChange={(e) => setMobileMoneyPhone(e.target.value)}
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
                          onChange={(e) => setReceiptCode(e.target.value.toUpperCase())}
                          maxLength={BLUEPRINT_LIMITS.maxPaymentRefLength}
                          placeholder="e.g., SJK84LM29P"
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono uppercase bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                        />
                      </div>
                    </div>
                  )}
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
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#4B5B51]">Total ({paymentMethod})</span>
              <span className="text-lg font-bold font-mono tabular-nums text-[#14281D]">
                ${subtotal.toFixed(2)}
              </span>
            </div>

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
