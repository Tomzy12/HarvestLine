import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Clock,
  CheckCircle2,
  Package,
  Truck,
  XCircle,
  Send,
  MapPin,
  MessageSquare,
  Smartphone,
  PhoneCall,
  FileText,
  Search,
  ShieldCheck,
  AlertTriangle,
  Bike,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DeliveryReceiptModal } from './DeliveryReceiptModal';
import { OrderTrackingTimeline } from './OrderTrackingTimeline';
import { getLocalHandoverPin } from '../utils/handoverCrypto';
import { VEHICLE_LABEL_MAP } from '../utils/riderMatching';
import { useCurrency } from '../context/CurrencyContext';
import {
  BLUEPRINT_LIMITS,
  MOBILE_MONEY_CHANNELS,
  type OrderMessage,
  type OrderStatus,
  type PaymentStatus,
  type ProduceOrder,
} from '../types/marketplace';

interface OrdersAndChatViewProps {
  orders: ProduceOrder[];
  focusOrderId?: string | null;
  currentUserId: string | null;
  authReady: boolean;
  isOnline: boolean;
  onSignInRequest: () => void;
  onUpdateOrderStatus: (
    order: ProduceOrder,
    nextStatus: OrderStatus,
    deliveryNote?: string,
    handoverPinAttempt?: string
  ) => Promise<void>;
  onUpdateLandmark: (order: ProduceOrder, landmark: string) => Promise<void>;
  onSubmitPaymentReceipt: (
    order: ProduceOrder,
    receiptCode: string
  ) => Promise<void>;
  onConfirmPaymentReceived: (order: ProduceOrder) => Promise<void>;
  onSendMessage: (
    order: ProduceOrder,
    text: string,
    role: 'buyer' | 'farmer',
    channel: 'web' | 'sms'
  ) => Promise<void>;
}

const QUICK_DELIVERY_REPLIES = [
  'Produce packed and ready at gate',
  'Rider left farm, ETA 45 mins',
  'Waiting at main stage junction',
  'Payment sent — please confirm',
];

const RIDER_CHECKPOINT_PRESETS = [
  'Packed & weighed at farm',
  'Rider dispatched · ETA 45 mins',
  'Arrived at urban estate gate',
  'Ready at market hub stage',
];

function StatusLabel({ status }: { status: OrderStatus }) {
  switch (status) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A4100]">
          <Clock className="w-3.5 h-3.5" />
          <span>Pending Confirmation</span>
        </span>
      );
    case 'confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B6B3A]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Confirmed</span>
        </span>
      );
    case 'packed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B6B3A]">
          <Package className="w-3.5 h-3.5" />
          <span>Packed at Farm</span>
        </span>
      );
    case 'in_transit':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5257]">
          <Truck className="w-3.5 h-3.5" />
          <span>In Transit</span>
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Delivered</span>
        </span>
      );
    case 'disputed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318]">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Disputed</span>
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318]">
          <XCircle className="w-3.5 h-3.5" />
          <span>Cancelled</span>
        </span>
      );
  }
}

function getPaymentLabel(status?: PaymentStatus, method?: string): string {
  switch (status) {
    case 'paid':
      return `Paid (${method || 'Confirmed'})`;
    case 'receipt_submitted':
      return `Receipt Submitted · Pending Farmer Check`;
    case 'cod_due':
      return 'Cash Due on Delivery';
    default:
      return method === 'Cash on Delivery'
        ? 'Cash Due on Delivery'
        : `Awaiting ${method || 'Mobile Money'} Payment`;
  }
}

export const OrdersAndChatView: React.FC<OrdersAndChatViewProps> = ({
  orders,
  focusOrderId,
  currentUserId,
  authReady,
  isOnline,
  onSignInRequest,
  onUpdateOrderStatus,
  onUpdateLandmark,
  onSubmitPaymentReceipt,
  onConfirmPaymentReceived,
  onSendMessage,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'completed'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    focusOrderId ?? orders[0]?.id ?? null
  );
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [deliveryNoteDraft, setDeliveryNoteDraft] = useState('');
  const [landmarkDraft, setLandmarkDraft] = useState('');
  const [receiptDraft, setReceiptDraft] = useState('');
  const [handoverPinDraft, setHandoverPinDraft] = useState('');
  const [buyerHandoverPin, setBuyerHandoverPin] = useState<string | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<ProduceOrder | null>(null);

  const normalizedSearch = orderSearch
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/^HL-RCP-/, '');

  const filteredOrders = orders.filter((o) => {
    const tabMatch =
      filterTab === 'active'
        ? o.status !== 'delivered' && o.status !== 'cancelled'
        : filterTab === 'completed'
          ? o.status === 'delivered' || o.status === 'cancelled'
          : true;
    if (!tabMatch) return false;
    if (!normalizedSearch) return true;
    const lowerSearch = orderSearch.trim().toLowerCase();
    return (
      o.orderCode.toUpperCase().includes(normalizedSearch) ||
      o.summaryText.toLowerCase().includes(lowerSearch) ||
      o.farmName.toLowerCase().includes(lowerSearch) ||
      o.deliveryLandmark.toLowerCase().includes(lowerSearch)
    );
  });

  const activeOrder =
    filteredOrders.find((o) => o.id === selectedOrderId) ||
    filteredOrders[0] ||
    null;

  useEffect(() => {
    if (focusOrderId) {
      setSelectedOrderId(focusOrderId);
    }
  }, [focusOrderId]);

  useEffect(() => {
    if (!selectedOrderId && orders[0]?.id) {
      setSelectedOrderId(orders[0].id);
    }
  }, [orders, selectedOrderId]);

  useEffect(() => {
    if (activeOrder) {
      setDeliveryNoteDraft(activeOrder.deliveryNote || '');
      setLandmarkDraft(activeOrder.deliveryLandmark || '');
      setReceiptDraft(activeOrder.paymentReference || '');
      setHandoverPinDraft('');
    }
  }, [activeOrder?.id]);

  useEffect(() => {
    if (!activeOrder) {
      setBuyerHandoverPin(null);
      return;
    }
    const localPin = getLocalHandoverPin(activeOrder.orderCode);
    if (localPin) {
      setBuyerHandoverPin(localPin);
      return;
    }
    if (
      !authReady ||
      !currentUserId ||
      activeOrder.buyerId !== currentUserId ||
      activeOrder.isOfflineQueued ||
      !activeOrder.handoverPinHash
    ) {
      setBuyerHandoverPin(null);
      return;
    }

    let cancelled = false;
    const loadPin = async () => {
      try {
        const snap = await getDoc(
          doc(db, 'orders', activeOrder.id, 'buyerSecrets', 'pin')
        );
        if (!cancelled && snap.exists()) {
          const val = snap.data()?.pin;
          if (typeof val === 'string') setBuyerHandoverPin(val);
        }
      } catch {
        if (!cancelled) setBuyerHandoverPin(null);
      }
    };
    void loadPin();
    return () => {
      cancelled = true;
    };
  }, [activeOrder?.id, activeOrder?.orderCode, activeOrder?.buyerId, activeOrder?.isOfflineQueued, activeOrder?.handoverPinHash, authReady, currentUserId]);

  useEffect(() => {
    if (
      !authReady ||
      !currentUserId ||
      !activeOrder ||
      activeOrder.isOfflineQueued
    ) {
      setMessages([]);
      return;
    }

    const msgPath = `orders/${activeOrder.id}/messages`;
    const q = query(
      collection(db, msgPath),
      orderBy('createdAt', 'asc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const next: OrderMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderId: String(data.senderId || ''),
            senderName: String(data.senderName || 'Participant'),
            senderRole: data.senderRole === 'farmer' ? 'farmer' : 'buyer',
            text: String(data.text || ''),
            channel: data.channel === 'sms' ? 'sms' : 'web',
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        });
        setMessages(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgPath);
      }
    );

    return unsubscribe;
  }, [authReady, currentUserId, activeOrder?.id, activeOrder?.isOfflineQueued]);

  if (!currentUserId) {
    return (
      <section className="bg-white border border-[#DCE3DA] rounded-2xl p-8 text-center max-w-xl mx-auto my-8">
        <h1 className="font-display text-2xl font-bold text-[#14281D]">
          Orders &amp; Payment Coordination
        </h1>
        <p className="mt-2 text-sm text-[#4B5B51] leading-relaxed">
          Sign in with your account to view live produce orders, complete M-Pesa or Airtel Money payments, and message farmers directly.
        </p>
        <button
          type="button"
          onClick={onSignInRequest}
          className="mt-5 min-h-[48px] px-6 py-3 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] transition-colors"
        >
          Sign In with Google
        </button>
      </section>
    );
  }

  const isFarmer = Boolean(
    activeOrder && activeOrder.farmerId === currentUserId
  );
  const isBuyer = Boolean(
    activeOrder && activeOrder.buyerId === currentUserId
  );
  const isTerminal =
    activeOrder?.status === 'delivered' || activeOrder?.status === 'cancelled';

  const isMobileMoneyOrder =
    activeOrder?.paymentMethod === 'M-Pesa' ||
    activeOrder?.paymentMethod === 'Airtel Money' ||
    activeOrder?.paymentMethod === 'Mobile Money';

  const handlePostMessage = async (e: React.FormEvent, overrideText?: string) => {
    e.preventDefault();
    if (!activeOrder || activeOrder.isOfflineQueued) return;
    const text = (overrideText ?? messageText).trim().slice(0, BLUEPRINT_LIMITS.maxMessageLength);
    if (!text) return;

    const role: 'buyer' | 'farmer' =
      isFarmer && !isBuyer ? 'farmer' : isFarmer ? 'farmer' : 'buyer';

    setSendingMsg(true);
    try {
      await onSendMessage(activeOrder, text, role, 'web');
      if (!overrideText) setMessageText('');
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCE3DA] pb-5">
        <div>
          <p className="text-xs font-medium text-[#1B6B3A]">
            Order Tracking, Payments &amp; Dispatch
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#14281D] tracking-tight">
            Orders &amp; Delivery Coordination
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl self-start">
          {(
            [
              { id: 'all', label: 'All Orders' },
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                filterTab === tab.id
                  ? 'bg-white text-[#14281D] shadow-xs'
                  : 'text-[#4B5B51] hover:text-[#14281D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            placeholder="Track by order code (HL-...), receipt, or produce..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 text-xs sm:text-sm bg-white border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
          />
        </div>
        <p className="text-xs text-[#526058] tabular-nums">
          Showing {filteredOrders.length} of {orders.length}{' '}
          {orders.length === 1 ? 'order' : 'orders'}
        </p>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#DCE3DA] rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-[#14281D]">
            No orders match this view yet
          </p>
          <p className="mt-1 text-xs text-[#526058]">
            Place a produce order from the Market or send a quick SMS order from the SMS Desk.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Order List */}
          <div className="lg:col-span-5 space-y-3">
            {filteredOrders.map((order) => {
              const selected = activeOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors ${
                    selected
                      ? 'bg-white border-[#1B6B3A] ring-1 ring-[#1B6B3A]'
                      : 'bg-white border-[#DCE3DA] hover:border-[#9DB5A3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#14281D]">
                      {order.orderCode}
                    </span>
                    <StatusLabel status={order.status} />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#14281D] line-clamp-1">
                    {order.summaryText}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-[#526058]">
                    <span className="truncate">
                      {order.paymentMethod} · {order.channel === 'sms' ? 'SMS' : 'Online'}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#14281D] shrink-0 ml-2">
                      {formatPrice(order.totalAmount)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Order Detail, Payment & Messaging */}
          {activeOrder && (
            <div className="lg:col-span-7 bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden">
              <div className="p-5 md:p-6 border-b border-[#E4EAE2] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#526058]">
                      <span className="font-mono font-semibold text-[#14281D]">
                        {activeOrder.orderCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeOrder.channel === 'sms' ? 'SMS Order' : 'Web Order'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeOrder.paymentMethod}</span>
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-[#14281D]">
                      {activeOrder.summaryText}
                    </h2>
                    <p className="text-xs text-[#4B5B51] mt-1">
                      Farm: {activeOrder.farmName} · Buyer: {activeOrder.buyerName}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusLabel status={activeOrder.status} />
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#14281D]">
                      {formatPrice(activeOrder.totalAmount)}
                    </p>
                    <p className="text-[11px] font-mono text-[#526058]">
                      ≈ {formatAltPrice(activeOrder.totalAmount)}
                    </p>
                  </div>
                </div>

                {/* Live 5-Stage Order & Delivery Milestone Tracker */}
                <OrderTrackingTimeline order={activeOrder} />

                {/* Linked Rider & Vehicle Card */}
                {(activeOrder.deliveryVehicle || activeOrder.assignedRiderName) && (
                  <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#EDF5F0] border border-[#C7DEC9] flex items-center justify-center shrink-0">
                        {activeOrder.deliveryVehicle === 'motorcycle' ? (
                          <Bike className="w-4 h-4 text-[#1B6B3A]" />
                        ) : (
                          <Truck className="w-4 h-4 text-[#1B6B3A]" />
                        )}
                      </div>
                      <div className="min-w-0 text-xs space-y-0.5">
                        <p className="font-semibold text-[#14281D]">
                          {activeOrder.assignedRiderName || 'Assigned Courier'}{' '}
                          {activeOrder.assignedRiderVehiclePlate && (
                            <span className="font-mono font-normal text-[#526058]">
                              · {activeOrder.assignedRiderVehiclePlate}
                            </span>
                          )}
                        </p>
                        <p className="text-[#4B5B51]">
                          {activeOrder.deliveryVehicle
                            ? VEHICLE_LABEL_MAP[activeOrder.deliveryVehicle]
                            : 'Delivery Vehicle'}
                          {typeof activeOrder.deliveryWeightKg === 'number' &&
                            ` · Est. ${activeOrder.deliveryWeightKg} kg`}
                          {typeof activeOrder.deliveryDistanceKm === 'number' &&
                            ` · ${activeOrder.deliveryDistanceKm} km`}
                        </p>
                        {typeof activeOrder.deliveryFee === 'number' && activeOrder.deliveryFee > 0 && (
                          <p className="text-[#526058] font-mono tabular-nums">
                            Rider Fee: {formatPrice(activeOrder.deliveryFee)} (included in total)
                          </p>
                        )}
                      </div>
                    </div>

                    {activeOrder.assignedRiderPhone && (
                      <a
                        href={`tel:${activeOrder.assignedRiderPhone.replace(/\s+/g, '')}`}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Call Rider</span>
                      </a>
                    )}
                  </div>
                )}

                {/* Buyer-Only 4-Digit Handover PIN Card */}
                {isBuyer && !isTerminal && buyerHandoverPin && (
                  <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <p className="font-semibold text-[#14281D] inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#1B6B3A]" />
                        <span>Buyer Delivery Handover PIN</span>
                      </p>
                      <p className="text-[#35473D]">
                        Share this 4-digit code with the rider or farmer ONLY when your groceries arrive safely.
                      </p>
                    </div>
                    <div className="font-mono text-2xl font-bold tracking-[0.25em] text-[#14281D] bg-white border border-[#C7DEC9] rounded-xl px-4 py-2 tabular-nums shrink-0 text-center">
                      {buyerHandoverPin}
                    </div>
                  </div>
                )}

                {/* Online Delivery Receipt Bar (unlocked once sent out or confirmed delivered) */}
                {(activeOrder.status === 'delivered' || activeOrder.status === 'in_transit') && (
                  <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs space-y-0.5">
                      <p className="font-semibold text-[#14281D]">
                        {activeOrder.status === 'delivered'
                          ? 'Delivery Confirmed — Official Receipt Ready'
                          : 'Delivery Dispatched — Dispatch Receipt Available'}
                      </p>
                      <p className="text-[#35473D]">
                        Receipt <span className="font-mono font-semibold">HL-RCP-{activeOrder.orderCode}</span> can be printed, downloaded, or copied for SMS/WhatsApp records.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReceiptOrder(activeOrder)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-4 h-4" />
                      <span>
                        {activeOrder.status === 'delivered'
                          ? 'Generate Receipt'
                          : 'Dispatch Receipt'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Mobile Money (M-Pesa / Airtel Money) Payment Settlement Panel */}
                <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#14281D]">
                      <Smartphone className="w-4 h-4 text-[#1B6B3A]" />
                      <span>
                        {getPaymentLabel(activeOrder.paymentStatus, activeOrder.paymentMethod)}
                      </span>
                    </div>
                    {activeOrder.paymentReference && (
                      <span className="font-mono text-xs font-semibold text-[#1B6B3A]">
                        Ref: {activeOrder.paymentReference}
                      </span>
                    )}
                  </div>

                  {isMobileMoneyOrder && activeOrder.paymentStatus !== 'paid' && !isTerminal && (
                    <div className="space-y-2.5 text-xs text-[#35473D]">
                      <p>
                        {activeOrder.paymentMethod === 'Airtel Money' ? (
                          <>
                            Pay via <strong>Airtel Money</strong> Merchant{' '}
                            <span className="font-mono font-semibold">{MOBILE_MONEY_CHANNELS.airtel.merchantCode}</span> · Account{' '}
                            <span className="font-mono font-semibold">{activeOrder.orderCode}</span>
                          </>
                        ) : (
                          <>
                            Pay via <strong>M-Pesa</strong> Paybill{' '}
                            <span className="font-mono font-semibold">{MOBILE_MONEY_CHANNELS.mpesa.paybill}</span> · Account{' '}
                            <span className="font-mono font-semibold">{activeOrder.orderCode}</span>
                          </>
                        )}
                        {activeOrder.payerHint ? ` (Phone ${activeOrder.payerHint})` : ''}.
                      </p>

                      {!activeOrder.isOfflineQueued && isOnline && isBuyer && (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={receiptDraft}
                            onChange={(e) => setReceiptDraft(e.target.value.toUpperCase())}
                            maxLength={BLUEPRINT_LIMITS.maxPaymentRefLength}
                            placeholder="Enter M-Pesa / Airtel receipt code (e.g. SJK84LM29P)"
                            className="flex-1 min-h-[40px] px-3 py-1.5 font-mono uppercase bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                          />
                          <button
                            type="button"
                            disabled={updatingStatus || receiptDraft.trim().length < 4}
                            onClick={async () => {
                              setUpdatingStatus(true);
                              try {
                                await onSubmitPaymentReceipt(activeOrder, receiptDraft.trim());
                              } finally {
                                setUpdatingStatus(false);
                              }
                            }}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#1B6B3A] text-white font-semibold hover:bg-[#14532D] disabled:opacity-50 whitespace-nowrap"
                          >
                            Submit Receipt
                          </button>
                          <a
                            href={`tel:${
                              activeOrder.paymentMethod === 'Airtel Money'
                                ? encodeURIComponent(MOBILE_MONEY_CHANNELS.airtel.ussd)
                                : encodeURIComponent(MOBILE_MONEY_CHANNELS.mpesa.ussd)
                            }`}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-[#1B6B3A]" />
                            <span>
                              Dial{' '}
                              {activeOrder.paymentMethod === 'Airtel Money'
                                ? MOBILE_MONEY_CHANNELS.airtel.ussd
                                : MOBILE_MONEY_CHANNELS.mpesa.ussd}
                            </span>
                          </a>
                        </div>
                      )}

                      {!activeOrder.isOfflineQueued && isOnline && isFarmer && (
                        <div>
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={async () => {
                              setUpdatingStatus(true);
                              try {
                                await onConfirmPaymentReceived(activeOrder);
                              } finally {
                                setUpdatingStatus(false);
                              }
                            }}
                            className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#14281D] text-white font-semibold hover:bg-[#1B6B3A]"
                          >
                            Confirm {activeOrder.paymentMethod} Payment Received
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Delivery Controls */}
                {!isTerminal && !activeOrder.isOfflineQueued && isOnline && (
                  <div className="space-y-3 pt-1">
                    {isFarmer && (
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#35473D]">
                          Farmer Dispatch Checkpoints &amp; Rider Note
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {RIDER_CHECKPOINT_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setDeliveryNoteDraft(preset)}
                              className="min-h-[34px] px-2.5 py-1 text-[11px] font-medium bg-[#F8FAF7] border border-[#DCE3DA] hover:bg-[#EDF5F0] text-[#35473D] rounded-lg"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={deliveryNoteDraft}
                            onChange={(e) => setDeliveryNoteDraft(e.target.value)}
                            maxLength={160}
                            placeholder="Optional rider plate, hub stall, or ETA"
                            className="flex-1 min-h-[44px] px-3 py-2 text-xs bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(
                            ['confirmed', 'packed', 'in_transit'] as OrderStatus[]
                          ).map((nextStatus) => (
                            <button
                              key={nextStatus}
                              type="button"
                              disabled={updatingStatus || activeOrder.status === nextStatus}
                              onClick={async () => {
                                setUpdatingStatus(true);
                                try {
                                  await onUpdateOrderStatus(
                                    activeOrder,
                                    nextStatus,
                                    deliveryNoteDraft.trim()
                                  );
                                } finally {
                                  setUpdatingStatus(false);
                                }
                              }}
                              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                                activeOrder.status === nextStatus
                                  ? 'border-[#1B6B3A] bg-[#EDF5F0] text-[#14532D]'
                                  : 'border-[#DCE3DA] bg-white text-[#14281D] hover:bg-[#F8FAF7]'
                              }`}
                            >
                              Mark {nextStatus.replace('_', ' ')}
                            </button>
                          ))}
                        </div>

                        <div className="p-3 rounded-xl bg-[#F8FAF7] border border-[#DCE3DA] flex flex-col sm:flex-row sm:items-center gap-2">
                          {activeOrder.handoverPinHash && (
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={handoverPinDraft}
                              onChange={(e) =>
                                setHandoverPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder="Buyer 4-digit PIN"
                              className="sm:w-40 min-h-[40px] px-3 py-1.5 font-mono text-sm tracking-widest bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                            />
                          )}
                          <button
                            type="button"
                            disabled={
                              updatingStatus ||
                              (Boolean(activeOrder.handoverPinHash) &&
                                handoverPinDraft.length !== 4)
                            }
                            onClick={async () => {
                              setUpdatingStatus(true);
                              try {
                                await onUpdateOrderStatus(
                                  activeOrder,
                                  'delivered',
                                  deliveryNoteDraft.trim(),
                                  handoverPinDraft
                                );
                              } finally {
                                setUpdatingStatus(false);
                              }
                            }}
                            className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            {activeOrder.handoverPinHash
                              ? 'Verify PIN & Mark Delivered'
                              : 'Mark Delivered'}
                          </button>
                        </div>
                      </div>
                    )}

                    {isBuyer && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {(activeOrder.status === 'pending' ||
                          activeOrder.status === 'confirmed') && (
                          <div className="flex flex-1 min-w-[220px] gap-2">
                            <input
                              type="text"
                              value={landmarkDraft}
                              onChange={(e) => setLandmarkDraft(e.target.value)}
                              maxLength={BLUEPRINT_LIMITS.maxLandmarkLength}
                              placeholder="Refine drop-off landmark"
                              className="flex-1 min-h-[44px] px-3 py-2 text-xs bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                            />
                            <button
                              type="button"
                              disabled={updatingStatus}
                              onClick={async () => {
                                if (landmarkDraft.trim().length < 2) return;
                                setUpdatingStatus(true);
                                try {
                                  await onUpdateLandmark(activeOrder, landmarkDraft.trim());
                                } finally {
                                  setUpdatingStatus(false);
                                }
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] whitespace-nowrap"
                            >
                              Update Point
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={async () => {
                              setUpdatingStatus(true);
                              try {
                                await onUpdateOrderStatus(activeOrder, 'delivered');
                              } finally {
                                setUpdatingStatus(false);
                              }
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] whitespace-nowrap"
                          >
                            Confirm Received
                          </button>

                          {activeOrder.status !== 'pending' &&
                            activeOrder.status !== 'disputed' && (
                              <button
                                type="button"
                                disabled={updatingStatus}
                                onClick={async () => {
                                  setUpdatingStatus(true);
                                  try {
                                    await onUpdateOrderStatus(
                                      activeOrder,
                                      'disputed',
                                      deliveryNoteDraft.trim() ||
                                        'Issue reported by buyer for review'
                                    );
                                  } finally {
                                    setUpdatingStatus(false);
                                  }
                                }}
                                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#F5D0A9] text-[#7A4100] text-xs font-semibold hover:bg-[#FEF7EC] whitespace-nowrap"
                              >
                                Report Issue
                              </button>
                            )}

                          {activeOrder.status === 'pending' && (
                            <button
                              type="button"
                              disabled={updatingStatus}
                              onClick={async () => {
                                setUpdatingStatus(true);
                                try {
                                  await onUpdateOrderStatus(activeOrder, 'cancelled');
                                } finally {
                                  setUpdatingStatus(false);
                                }
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#FECDCA] text-[#B42318] text-xs font-semibold hover:bg-[#FEF3F2] whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Delivery Coordination Messages */}
              <div className="p-5 md:p-6 bg-[#F8FAF7] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#14281D] flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#1B6B3A]" />
                    <span>Delivery Coordination Thread</span>
                  </h3>
                  <span className="text-xs text-[#526058]">
                    Synced for buyer &amp; farmer
                  </span>
                </div>

                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {messages.length === 0 ? (
                    <p className="text-xs text-[#526058] py-4 text-center bg-white border border-[#E4EAE2] rounded-xl">
                      No messages yet. Share pickup time, vehicle details, or payment confirmations below.
                    </p>
                  ) : (
                    messages.map((msg) => {
                      const mine = msg.senderId === currentUserId;
                      return (
                        <div
                          key={msg.id}
                          className={`p-3 rounded-xl border text-xs ${
                            mine
                              ? 'bg-[#EDF5F0] border-[#C7DEC9] ml-6'
                              : 'bg-white border-[#DCE3DA] mr-6'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[#526058]">
                            <span className="font-semibold text-[#14281D]">
                              {msg.senderName} ({msg.senderRole})
                            </span>
                            <span>{msg.channel === 'sms' ? 'SMS' : 'Online'}</span>
                          </div>
                          <p className="mt-1 text-sm text-[#14281D] leading-snug">
                            {msg.text}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>

                {!activeOrder.isOfflineQueued && isOnline && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_DELIVERY_REPLIES.map((quick) => (
                        <button
                          key={quick}
                          type="button"
                          disabled={sendingMsg}
                          onClick={(e) => void handlePostMessage(e, quick)}
                          className="min-h-[36px] px-2.5 py-1 text-xs bg-white border border-[#DCE3DA] hover:bg-[#EDF5F0] text-[#35473D] rounded-lg transition-colors"
                        >
                          {quick}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={(e) => void handlePostMessage(e)} className="flex gap-2">
                      <input
                        type="text"
                        value={messageText}
                        onChange={(e) => setMessageText(e.target.value)}
                        maxLength={BLUEPRINT_LIMITS.maxMessageLength}
                        placeholder="Send delivery note, landmark, or rider contact..."
                        className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                      />
                      <button
                        type="submit"
                        disabled={sendingMsg || !messageText.trim()}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <DeliveryReceiptModal
        order={receiptOrder}
        onClose={() => setReceiptOrder(null)}
      />
    </section>
  );
};
