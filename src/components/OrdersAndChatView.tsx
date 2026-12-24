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
  FileCheck2,
  RotateCcw,
  Warehouse,
  QrCode,
  ScanLine,
} from 'lucide-react';
import {
  db,
  formatFriendlyErrorMessage,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { findHubById } from '../data/aggregationHubs';
import { buildHandoverQrPayload } from '../utils/qrPayloads';
import { DeliveryReceiptModal } from './DeliveryReceiptModal';
import { OrderTrackingTimeline } from './OrderTrackingTimeline';
import { TradeAgreementModal } from './TradeAgreementModal';
import { QrCodeImage } from './QrCodeImage';
import { QrScannerModal } from './QrScannerModal';
import { SealedCrateTagsModal } from './SealedCrateTagsModal';
import { ReturnProductsFormModal } from './ReturnProductsFormModal';
import { MpesaStkPushModal } from './MpesaStkPushModal';
import { getLocalHandoverPin } from '../utils/handoverCrypto';
import { VEHICLE_LABEL_MAP } from '../utils/riderMatching';
import {
  computeRiderTrustProfile,
  computeSellerTrustProfile,
  findRiderProfileByNameOrPlate,
} from '../data/trustProfiles';
import { TrustProfileBadge } from './TrustProfileBadge';
import {
  CLAIM_RESOLUTIONS,
  CLAIM_RESOLUTION_MAP,
  REJECT_REASONS,
  REJECT_REASON_MAP,
  getAgreementCode,
  getInspectionWindowForItems,
  isBulkOrder,
} from '../utils/tradeAgreement';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BLUEPRINT_LIMITS,
  MOBILE_MONEY_CHANNELS,
  type ClaimResolution,
  type ClaimStatus,
  type OrderMessage,
  type OrderReturnClaim,
  type OrderStatus,
  type PaymentStatus,
  type ProduceOrder,
  type RejectReason,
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
    handoverPinAttempt?: string,
    actorRole?: 'farmer' | 'buyer'
  ) => Promise<void>;
  onUpdateLandmark: (order: ProduceOrder, landmark: string) => Promise<void>;
  onSubmitPaymentReceipt: (
    order: ProduceOrder,
    receiptCode: string
  ) => Promise<void>;
  onConfirmEscrowHold?: (
    order: ProduceOrder,
    receiptCode: string,
    checkoutRequestId: string
  ) => Promise<void>;
  onConfirmPaymentReceived: (order: ProduceOrder) => Promise<void>;
  defaultPhone?: string;
  onSendMessage: (
    order: ProduceOrder,
    text: string,
    role: 'buyer' | 'farmer',
    channel: 'web' | 'sms'
  ) => Promise<void>;
  onCoSignAgreement?: (order: ProduceOrder) => Promise<void>;
  onSubmitReturnClaim?: (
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
  onRespondReturnClaim?: (
    order: ProduceOrder,
    claimId: string,
    nextStatus: ClaimStatus,
    sellerResponse?: string
  ) => Promise<void>;
  onOpenReturnPolicy?: () => void;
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
  const { orderStatusLabel } = useLanguage();
  const label = orderStatusLabel(status);
  switch (status) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A4100]">
          <Clock className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      );
    case 'confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B6B3A]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      );
    case 'packed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B6B3A]">
          <Package className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      );
    case 'in_transit':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5257]">
          <Truck className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      );
    case 'disputed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318]">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318]">
          <XCircle className="w-3.5 h-3.5" />
          <span>{label}</span>
        </span>
      );
  }
}

function getPaymentLabel(status?: PaymentStatus, method?: string): string {
  switch (status) {
    case 'paid':
      return `Paid (${method || 'Confirmed'})`;
    case 'escrow_held':
      return `Held in Escrow (${method || 'M-Pesa'})`;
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
  onConfirmEscrowHold,
  onConfirmPaymentReceived,
  defaultPhone = '',
  onSendMessage,
  onCoSignAgreement,
  onSubmitReturnClaim,
  onRespondReturnClaim,
  onOpenReturnPolicy,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();
  const { t } = useLanguage();
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'completed'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    focusOrderId ?? orders[0]?.id ?? null
  );
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [claims, setClaims] = useState<OrderReturnClaim[]>([]);
  const [messageText, setMessageText] = useState('');
  const [deliveryNoteDraft, setDeliveryNoteDraft] = useState('');
  const [landmarkDraft, setLandmarkDraft] = useState('');
  const [receiptDraft, setReceiptDraft] = useState('');
  const [handoverPinDraft, setHandoverPinDraft] = useState('');
  const [buyerHandoverPin, setBuyerHandoverPin] = useState<string | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<ProduceOrder | null>(null);
  const [agreementOrder, setAgreementOrder] = useState<ProduceOrder | null>(null);
  const [crateTagsOrder, setCrateTagsOrder] = useState<ProduceOrder | null>(null);
  const [stkModalOrder, setStkModalOrder] = useState<ProduceOrder | null>(null);
  const [returnFormState, setReturnFormState] = useState<{
    order: ProduceOrder;
    claim: OrderReturnClaim | null;
  } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerExpectedOrder, setScannerExpectedOrder] = useState<string | undefined>(
    undefined
  );
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimReason, setClaimReason] = useState<RejectReason>('stale_or_spoiled');
  const [claimResolution, setClaimResolution] =
    useState<ClaimResolution>('full_refund');
  const [claimItemTitle, setClaimItemTitle] = useState('');
  const [claimQty, setClaimQty] = useState('1');
  const [claimDescription, setClaimDescription] = useState('');
  const [claimEvidence, setClaimEvidence] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [sellerReplyDrafts, setSellerReplyDrafts] = useState<Record<string, string>>({});
  const [coSigningOrder, setCoSigningOrder] = useState(false);
  const [actionError, setActionError] = useState('');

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
      setShowClaimForm(false);
      setClaimItemTitle(activeOrder.items[0]?.title || '');
      setClaimQty(String(activeOrder.items[0]?.quantity || 1));
      setClaimDescription('');
      setClaimEvidence('');
      setActionError('');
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
      activeOrder.isOfflineQueued ||
      (activeOrder.buyerId !== currentUserId &&
        activeOrder.farmerId !== currentUserId)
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
  }, [
    authReady,
    currentUserId,
    activeOrder?.id,
    activeOrder?.buyerId,
    activeOrder?.farmerId,
    activeOrder?.isOfflineQueued,
  ]);

  useEffect(() => {
    if (
      !authReady ||
      !currentUserId ||
      !activeOrder ||
      activeOrder.isOfflineQueued ||
      (activeOrder.buyerId !== currentUserId &&
        activeOrder.farmerId !== currentUserId)
    ) {
      setClaims([]);
      return;
    }

    const claimPath = `orders/${activeOrder.id}/claims`;
    const q = query(
      collection(db, claimPath),
      orderBy('createdAt', 'desc'),
      limit(20)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const next: OrderReturnClaim[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orderCode: String(data.orderCode || ''),
            buyerId: String(data.buyerId || ''),
            farmerId: String(data.farmerId || ''),
            reason: data.reason as RejectReason,
            requestedResolution: data.requestedResolution as ClaimResolution,
            affectedItemTitle: String(data.affectedItemTitle || ''),
            affectedQty: Number(data.affectedQty || 1),
            description: String(data.description || ''),
            evidenceNote: data.evidenceNote ? String(data.evidenceNote) : undefined,
            sellerResponse: data.sellerResponse ? String(data.sellerResponse) : undefined,
            status: (data.status || 'open') as ClaimStatus,
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
            updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
          };
        });
        setClaims(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, claimPath);
      }
    );

    return unsubscribe;
  }, [
    authReady,
    currentUserId,
    activeOrder?.id,
    activeOrder?.buyerId,
    activeOrder?.farmerId,
    activeOrder?.isOfflineQueued,
  ]);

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
            {t('ordersKicker')}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#14281D] tracking-tight">
            {t('ordersTitle')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => {
              setScannerExpectedOrder(undefined);
              setScannerOpen(true);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#1B6B3A] bg-white text-[#1B6B3A] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ScanLine className="w-4 h-4" />
            <span>{t('scanQrTag')}</span>
          </button>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl">
            {(
              [
                { id: 'all', label: t('filterAll') },
                { id: 'active', label: t('filterActive') },
                { id: 'completed', label: t('filterCompleted') },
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
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            placeholder={t('ordersSearchPlaceholder')}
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
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <TrustProfileBadge
                        variant="inline"
                        profile={computeSellerTrustProfile(
                          activeOrder.farmerId,
                          activeOrder.farmName,
                          activeOrder.farmName,
                          activeOrder.deliveryLandmark,
                          orders
                        )}
                      />
                    </div>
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

                {/* Consolidated Bulk Aggregation Hub / Pickup Point Card */}
                {(activeOrder.aggregationHubName || activeOrder.pickupPointNote) && (() => {
                  const hub = findHubById(activeOrder.aggregationHubId);
                  return (
                    <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-4 flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-white border border-[#C7DEC9] flex items-center justify-center shrink-0">
                        <Warehouse className="w-4 h-4 text-[#1B6B3A]" />
                      </div>
                      <div className="min-w-0 text-xs space-y-0.5">
                        <p className="font-semibold text-[#14281D]">
                          Consolidated Aggregation Hub: {activeOrder.aggregationHubName || hub?.name || 'Regional Depot'}
                          {hub ? ` (${hub.dockCode})` : ''}
                        </p>
                        {activeOrder.pickupPointNote && (
                          <p className="text-[#35473D]">{activeOrder.pickupPointNote}</p>
                        )}
                        {hub && (
                          <p className="text-[11px] text-[#4B5B51]">
                            {hub.facilities.join(' · ')} · Hours: {hub.operatingHours}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}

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
                        {activeOrder.assignedRiderName && (() => {
                          const matchedRider = findRiderProfileByNameOrPlate(
                            activeOrder.assignedRiderName,
                            activeOrder.assignedRiderVehiclePlate
                          );
                          if (!matchedRider) return null;
                          return (
                            <div className="pt-1">
                              <TrustProfileBadge
                                variant="inline"
                                profile={computeRiderTrustProfile(matchedRider, orders)}
                              />
                            </div>
                          );
                        })()}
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

                {/* Buyer-Only 4-Digit Handover PIN & Scannable QR Card */}
                {isBuyer && !isTerminal && buyerHandoverPin && (
                  <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 text-xs min-w-0">
                      <p className="font-semibold text-[#14281D] inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#1B6B3A]" />
                        <span>Buyer Delivery Handover PIN &amp; QR</span>
                      </p>
                      <p className="text-[#35473D]">
                        Let the rider or farmer scan this QR code (or share the 4-digit PIN) ONLY when your order arrives safely and passes inspection.
                      </p>
                      <div className="inline-block font-mono text-xl font-bold tracking-[0.25em] text-[#14281D] bg-white border border-[#C7DEC9] rounded-xl px-4 py-1.5 tabular-nums mt-1">
                        {buyerHandoverPin}
                      </div>
                    </div>
                    <div className="flex flex-col items-center shrink-0">
                      <QrCodeImage
                        value={buildHandoverQrPayload(activeOrder.orderCode, buyerHandoverPin)}
                        size={104}
                        alt={`Delivery handover QR for order ${activeOrder.orderCode}`}
                      />
                      <span className="mt-1 text-[10px] font-mono text-[#14532D]">
                        Scan on Delivery
                      </span>
                    </div>
                  </div>
                )}

                {/* Seller-Buyer Trade Agreement & Anti-Manipulation Card */}
                {(() => {
                  const bulkOrder = isBulkOrder(activeOrder);
                  const inspectionWin = getInspectionWindowForItems(activeOrder.items);
                  const agreementRef = getAgreementCode(activeOrder.orderCode);
                  const sellerSigned = Boolean(activeOrder.sellerAgreementAccepted);
                  return (
                    <div
                      className={`rounded-xl border p-4 space-y-3 ${
                        bulkOrder
                          ? 'bg-[#EDF5F0] border-[#1B6B3A]/40'
                          : 'bg-[#F8FAF7] border-[#DCE3DA]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 text-xs">
                          <FileCheck2 className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-semibold text-[#14281D]">
                              {bulkOrder
                                ? 'Bulk Supply Trade Agreement'
                                : 'Order Protection & Return Policy'}{' '}
                              <span className="font-mono font-normal text-[#526058]">
                                · {agreementRef}
                              </span>
                            </p>
                            <p className="text-[#4B5B51]">
                              Buyer: <strong>Signed</strong> · Seller:{' '}
                              <strong className={sellerSigned ? 'text-[#1B6B3A]' : 'text-[#7A4100]'}>
                                {sellerSigned ? 'Co-Signed' : 'Pending Co-Signature'}
                              </strong>
                            </p>
                            <p className="text-[#526058]">
                              Inspection window: <strong>{inspectionWin.label}</strong> ({inspectionWin.categoryNote})
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isFarmer && !sellerSigned && onCoSignAgreement && !activeOrder.isOfflineQueued && isOnline && !isTerminal && (
                            <button
                              type="button"
                              disabled={coSigningOrder}
                              onClick={async () => {
                                setActionError('');
                                setCoSigningOrder(true);
                                try {
                                  await onCoSignAgreement(activeOrder);
                                } catch (err) {
                                  setActionError(formatFriendlyErrorMessage(err));
                                } finally {
                                  setCoSigningOrder(false);
                                }
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] whitespace-nowrap"
                            >
                              {coSigningOrder ? 'Signing...' : 'Co-Sign Agreement'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setCrateTagsOrder(activeOrder)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#C7DEC9] bg-white text-[#14532D] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <QrCode className="w-3.5 h-3.5 text-[#1B6B3A]" />
                            <span>Crate QR Tags</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAgreementOrder(activeOrder)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F1F5EF] whitespace-nowrap"
                          >
                            View Agreement
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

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

                {/* Mobile Money (M-Pesa STK Push Escrow / Airtel Money) Payment Settlement Panel */}
                <div
                  className={`border rounded-xl p-4 space-y-3 ${
                    activeOrder.escrowStatus === 'held'
                      ? 'bg-[#EDF5F0] border-[#1B6B3A]/40'
                      : activeOrder.escrowStatus === 'refund_pending'
                        ? 'bg-[#FEF7EC] border-[#F5D0A9]'
                        : 'bg-[#F8FAF7] border-[#DCE3DA]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#14281D]">
                      {activeOrder.escrowStatus === 'held' ||
                      activeOrder.escrowStatus === 'released' ? (
                        <ShieldCheck className="w-4 h-4 text-[#1B6B3A]" />
                      ) : activeOrder.escrowStatus === 'refund_pending' ? (
                        <AlertTriangle className="w-4 h-4 text-[#7A4100]" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-[#1B6B3A]" />
                      )}
                      <span>
                        {activeOrder.escrowStatus === 'held'
                          ? t('escrowHeldTitle')
                          : activeOrder.escrowStatus === 'released'
                            ? t('escrowReleasedTitle')
                            : activeOrder.escrowStatus === 'refund_pending'
                              ? t('escrowRefundPendingTitle')
                              : getPaymentLabel(
                                  activeOrder.paymentStatus,
                                  activeOrder.paymentMethod
                                )}
                      </span>
                    </div>
                    {activeOrder.paymentReference && (
                      <span className="font-mono text-xs font-semibold text-[#1B6B3A]">
                        Ref: {activeOrder.paymentReference}
                      </span>
                    )}
                  </div>

                  {activeOrder.escrowStatus === 'held' && (
                    <p className="text-xs text-[#14532D] leading-relaxed">
                      {t('escrowHeldDesc')}
                    </p>
                  )}

                  {activeOrder.escrowStatus === 'refund_pending' && (
                    <p className="text-xs text-[#7A4100] leading-relaxed">
                      A claim or dispute was raised on this order. Escrow payout is paused until both sides agree on a resolution.
                    </p>
                  )}

                  {isMobileMoneyOrder &&
                    activeOrder.paymentStatus !== 'paid' &&
                    activeOrder.escrowStatus !== 'held' &&
                    activeOrder.escrowStatus !== 'released' &&
                    activeOrder.escrowStatus !== 'refund_pending' &&
                    !isTerminal && (
                      <div className="space-y-3 text-xs text-[#35473D]">
                        {!activeOrder.isOfflineQueued &&
                          isOnline &&
                          isBuyer &&
                          onConfirmEscrowHold && (
                            <button
                              type="button"
                              onClick={() => setStkModalOrder(activeOrder)}
                              className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center justify-center gap-2 whitespace-nowrap"
                            >
                              <ShieldCheck className="w-4 h-4 shrink-0" />
                              <span>{t('payWithStkBtn')}</span>
                            </button>
                          )}

                        <p>
                          {activeOrder.paymentMethod === 'Airtel Money' ? (
                            <>
                              Pay via <strong>Airtel Money</strong> Merchant{' '}
                              <span className="font-mono font-semibold">{MOBILE_MONEY_CHANNELS.airtel.merchantCode}</span> · Account{' '}
                              <span className="font-mono font-semibold">{activeOrder.orderCode}</span>
                            </>
                          ) : (
                            <>
                              Or pay manually via <strong>M-Pesa</strong> Paybill{' '}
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
                                setActionError('');
                                setUpdatingStatus(true);
                                try {
                                  await onSubmitPaymentReceipt(activeOrder, receiptDraft.trim());
                                } catch (err) {
                                  setActionError(formatFriendlyErrorMessage(err));
                                } finally {
                                  setUpdatingStatus(false);
                                }
                              }}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#14281D] text-white font-semibold hover:bg-[#1B6B3A] disabled:opacity-50 whitespace-nowrap"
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
                                setActionError('');
                                setUpdatingStatus(true);
                                try {
                                  await onConfirmPaymentReceived(activeOrder);
                                } catch (err) {
                                  setActionError(formatFriendlyErrorMessage(err));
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

                {actionError && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="flex items-start justify-between gap-2.5 text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3.5 py-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{actionError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActionError('')}
                      className="text-[#B42318] hover:opacity-75 font-semibold shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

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
                                setActionError('');
                                setUpdatingStatus(true);
                                try {
                                  await onUpdateOrderStatus(
                                    activeOrder,
                                    nextStatus,
                                    deliveryNoteDraft.trim(),
                                    undefined,
                                    'farmer'
                                  );
                                } catch (err) {
                                  setActionError(formatFriendlyErrorMessage(err));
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

                        <div className="p-3 rounded-xl bg-[#F8FAF7] border border-[#DCE3DA] flex flex-col sm:flex-row sm:items-center gap-2 flex-wrap">
                          {activeOrder.handoverPinHash && (
                            <>
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={4}
                                value={handoverPinDraft}
                                onChange={(e) =>
                                  setHandoverPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))
                                }
                                placeholder="Buyer 4-digit PIN"
                                className="sm:w-36 min-h-[40px] px-3 py-1.5 font-mono text-sm tracking-widest bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setScannerExpectedOrder(activeOrder.orderCode);
                                  setScannerOpen(true);
                                }}
                                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#1B6B3A] bg-white text-[#1B6B3A] text-xs font-semibold hover:bg-[#EDF5F0] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                              >
                                <ScanLine className="w-3.5 h-3.5" />
                                <span>Scan Handover QR</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={
                              updatingStatus ||
                              (Boolean(activeOrder.handoverPinHash) &&
                                handoverPinDraft.length !== 4)
                            }
                            onClick={async () => {
                              setActionError('');
                              setUpdatingStatus(true);
                              try {
                                await onUpdateOrderStatus(
                                  activeOrder,
                                  'delivered',
                                  deliveryNoteDraft.trim(),
                                  handoverPinDraft,
                                  'farmer'
                                );
                              } catch (err) {
                                setActionError(formatFriendlyErrorMessage(err));
                              } finally {
                                setUpdatingStatus(false);
                              }
                            }}
                            className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            {activeOrder.handoverPinHash
                              ? activeOrder.escrowStatus === 'held'
                                ? t('verifyReleaseBtn')
                                : 'Verify PIN & Mark Delivered'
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
                                if (landmarkDraft.trim().length < 2) {
                                  setActionError('Enter a drop-off landmark of at least 2 characters.');
                                  return;
                                }
                                setActionError('');
                                setUpdatingStatus(true);
                                try {
                                  await onUpdateLandmark(activeOrder, landmarkDraft.trim());
                                } catch (err) {
                                  setActionError(formatFriendlyErrorMessage(err));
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
                              setActionError('');
                              setUpdatingStatus(true);
                              try {
                                await onUpdateOrderStatus(
                                  activeOrder,
                                  'delivered',
                                  undefined,
                                  undefined,
                                  'buyer'
                                );
                              } catch (err) {
                                setActionError(formatFriendlyErrorMessage(err));
                              } finally {
                                setUpdatingStatus(false);
                              }
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] whitespace-nowrap"
                          >
                            {activeOrder.escrowStatus === 'held'
                              ? t('confirmReleaseBtn')
                              : 'Confirm Received'}
                          </button>

                          {activeOrder.status !== 'pending' &&
                            activeOrder.status !== 'disputed' && (
                              <button
                                type="button"
                                disabled={updatingStatus}
                                onClick={async () => {
                                  setActionError('');
                                  setUpdatingStatus(true);
                                  try {
                                    await onUpdateOrderStatus(
                                      activeOrder,
                                      'disputed',
                                      deliveryNoteDraft.trim() ||
                                        'Issue reported by buyer for review',
                                      undefined,
                                      'buyer'
                                    );
                                  } catch (err) {
                                    setActionError(formatFriendlyErrorMessage(err));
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
                                setActionError('');
                                setUpdatingStatus(true);
                                try {
                                  await onUpdateOrderStatus(
                                    activeOrder,
                                    'cancelled',
                                    undefined,
                                    undefined,
                                    'buyer'
                                  );
                                } catch (err) {
                                  setActionError(formatFriendlyErrorMessage(err));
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

                {/* Return / Reject Claims & Anti-Manipulation Panel */}
                {!activeOrder.isOfflineQueued &&
                  activeOrder.status !== 'cancelled' &&
                  (isBuyer || claims.length > 0) && (
                    <div className="rounded-xl border border-[#DCE3DA] bg-white p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#14281D]">
                          <RotateCcw className="w-4 h-4 text-[#7A4100]" />
                          <span>
                            Return, Reject &amp; Quality Claims ({claims.length})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setReturnFormState({ order: activeOrder, claim: null })
                            }
                            className="min-h-[36px] px-3 py-1 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#EDF5F0] whitespace-nowrap"
                          >
                            Fillable Form / PDF
                          </button>
                          {onOpenReturnPolicy && (
                            <button
                              type="button"
                              onClick={onOpenReturnPolicy}
                              className="text-[11px] font-semibold text-[#1B6B3A] hover:underline"
                            >
                              Policy
                            </button>
                          )}
                          {isBuyer && isOnline && onSubmitReturnClaim && (
                            <button
                              type="button"
                              onClick={() => setShowClaimForm((prev) => !prev)}
                              className="min-h-[36px] px-3 py-1 rounded-lg border border-[#F5D0A9] bg-[#FEF7EC] text-[#7A4100] text-xs font-semibold hover:bg-[#FCEAD0] whitespace-nowrap"
                            >
                              {showClaimForm ? 'Close Form' : 'Reject / Return Item'}
                            </button>
                          )}
                        </div>
                      </div>

                      {showClaimForm && isBuyer && onSubmitReturnClaim && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (claimDescription.trim().length < 5) return;
                            setSubmittingClaim(true);
                            try {
                              await onSubmitReturnClaim(activeOrder, {
                                reason: claimReason,
                                requestedResolution: claimResolution,
                                affectedItemTitle: (
                                  claimItemTitle ||
                                  activeOrder.items[0]?.title ||
                                  activeOrder.summaryText
                                ).slice(0, 80),
                                affectedQty: Math.max(1, Number(claimQty) || 1),
                                description: claimDescription
                                  .trim()
                                  .slice(0, BLUEPRINT_LIMITS.maxClaimDescriptionLength),
                                evidenceNote:
                                  claimEvidence
                                    .trim()
                                    .slice(0, BLUEPRINT_LIMITS.maxClaimEvidenceLength) ||
                                  undefined,
                              });
                              setShowClaimForm(false);
                              setClaimDescription('');
                              setClaimEvidence('');
                            } finally {
                              setSubmittingClaim(false);
                            }
                          }}
                          className="bg-[#FEF7EC] border border-[#F5D0A9] rounded-xl p-3.5 space-y-3 text-xs"
                        >
                          <p className="text-[#7A4100] leading-relaxed">
                            Hold your 4-digit Handover PIN and describe any wrong item, stale condition, short weight, or tampering.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block font-semibold text-[#14281D] mb-1">
                                Reason
                              </label>
                              <select
                                value={claimReason}
                                onChange={(e) => {
                                  const next = e.target.value as RejectReason;
                                  setClaimReason(next);
                                  const match = REJECT_REASONS.find((r) => r.id === next);
                                  if (match) setClaimResolution(match.recommendedResolution);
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
                            <div>
                              <label className="block font-semibold text-[#14281D] mb-1">
                                Requested Remedy
                              </label>
                              <select
                                value={claimResolution}
                                onChange={(e) =>
                                  setClaimResolution(e.target.value as ClaimResolution)
                                }
                                className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                              >
                                {CLAIM_RESOLUTIONS.map((res) => (
                                  <option key={res.id} value={res.id}>
                                    {res.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold text-[#14281D] mb-1">
                                Affected Item
                              </label>
                              <select
                                value={claimItemTitle}
                                onChange={(e) => setClaimItemTitle(e.target.value)}
                                className="w-full min-h-[40px] px-2.5 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                              >
                                {activeOrder.items.map((it, idx) => (
                                  <option key={`${it.listingId}_${idx}`} value={it.title}>
                                    {it.title} ({it.quantity} {it.unit})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold text-[#14281D] mb-1">
                                Affected Quantity
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="10000"
                                value={claimQty}
                                onChange={(e) => setClaimQty(e.target.value)}
                                className="w-full min-h-[40px] px-3 py-1.5 font-mono bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block font-semibold text-[#14281D] mb-1">
                              What happened? (Required)
                            </label>
                            <textarea
                              rows={2}
                              required
                              minLength={5}
                              maxLength={BLUEPRINT_LIMITS.maxClaimDescriptionLength}
                              value={claimDescription}
                              onChange={(e) => setClaimDescription(e.target.value)}
                              placeholder="e.g., Ordered fresh Nile tilapia but 1 crate arrived unchilled with soft flesh / short by 3 kg."
                              className="w-full px-3 py-2 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-[#14281D] mb-1">
                              Evidence Note (Optional: scale reading, broken seal, rider plate)
                            </label>
                            <input
                              type="text"
                              maxLength={BLUEPRINT_LIMITS.maxClaimEvidenceLength}
                              value={claimEvidence}
                              onChange={(e) => setClaimEvidence(e.target.value)}
                              placeholder="e.g., Weighed 19 kg instead of 22 kg at gate with rider KDJ 319M"
                              className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={submittingClaim || claimDescription.trim().length < 5}
                            className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#7A4100] text-white font-semibold hover:bg-[#5E3200] disabled:opacity-50"
                          >
                            {submittingClaim ? 'Filing Claim...' : 'Submit Reject / Return Claim'}
                          </button>
                        </form>
                      )}

                      {claims.length > 0 && (
                        <div className="space-y-2.5">
                          {claims.map((claim) => {
                            const replyText = sellerReplyDrafts[claim.id] || '';
                            const badgeColor =
                              claim.status === 'resolved'
                                ? 'text-[#14532D]'
                                : claim.status === 'seller_accepted'
                                  ? 'text-[#1B6B3A]'
                                  : 'text-[#B42318]';
                            return (
                              <div
                                key={claim.id}
                                className="rounded-xl border border-[#E4EAE2] bg-[#F8FAF7] p-3.5 text-xs space-y-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-[#14281D]">
                                    {REJECT_REASON_MAP[claim.reason] || claim.reason}
                                  </span>
                                  <div className="flex items-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReturnFormState({ order: activeOrder, claim })
                                      }
                                      className="text-[11px] font-semibold text-[#1B6B3A] hover:underline whitespace-nowrap"
                                    >
                                      PDF / Print Form
                                    </button>
                                    <span className={`font-semibold uppercase ${badgeColor}`}>
                                      {claim.status.replace('_', ' ')}
                                    </span>
                                  </div>
                                </div>
                                <p className="text-[#4B5B51]">
                                  Item: <strong>{claim.affectedItemTitle}</strong> (Qty:{' '}
                                  {claim.affectedQty}) · Remedy:{' '}
                                  <strong>
                                    {CLAIM_RESOLUTION_MAP[claim.requestedResolution] ||
                                      claim.requestedResolution}
                                  </strong>
                                </p>
                                <p className="text-[#14281D] leading-relaxed">
                                  {claim.description}
                                </p>
                                {claim.evidenceNote && (
                                  <p className="text-[#526058] font-mono text-[11px]">
                                    Evidence: {claim.evidenceNote}
                                  </p>
                                )}
                                {claim.sellerResponse && (
                                  <p className="bg-white border border-[#DCE3DA] rounded-lg px-3 py-2 text-[#14532D]">
                                    <strong>Seller Response:</strong> {claim.sellerResponse}
                                  </p>
                                )}

                                {claim.status !== 'resolved' && isOnline && onRespondReturnClaim && (
                                  <div className="pt-1 space-y-2">
                                    {isFarmer && (
                                      <>
                                        <input
                                          type="text"
                                          value={replyText}
                                          onChange={(e) =>
                                            setSellerReplyDrafts((prev) => ({
                                              ...prev,
                                              [claim.id]: e.target.value,
                                            }))
                                          }
                                          maxLength={BLUEPRINT_LIMITS.maxSellerResponseLength}
                                          placeholder="Write replacement/refund plan or inspection response..."
                                          className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                                        />
                                        <div className="flex flex-wrap gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void onRespondReturnClaim(
                                                activeOrder,
                                                claim.id,
                                                'seller_accepted',
                                                replyText.trim() ||
                                                  'Claim accepted — arranging requested remedy.'
                                              )
                                            }
                                            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#1B6B3A] text-white font-semibold hover:bg-[#14532D]"
                                          >
                                            Accept Claim
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void onRespondReturnClaim(
                                                activeOrder,
                                                claim.id,
                                                'seller_countered',
                                                replyText.trim() ||
                                                  'Proposing partial adjustment — let us agree in chat.'
                                              )
                                            }
                                            className="min-h-[36px] px-3 py-1 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#EDF2EC]"
                                          >
                                            Counter / Respond
                                          </button>
                                        </div>
                                      </>
                                    )}
                                    {isBuyer && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void onRespondReturnClaim(
                                            activeOrder,
                                            claim.id,
                                            'resolved'
                                          )
                                        }
                                        className="min-h-[36px] px-3 py-1 rounded-lg bg-[#14281D] text-white font-semibold hover:bg-[#1B6B3A]"
                                      >
                                        Mark Claim Resolved
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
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
        isAuthenticated={Boolean(currentUserId)}
        onRequireSignIn={onSignInRequest}
        onClose={() => setReceiptOrder(null)}
      />

      <TradeAgreementModal
        order={agreementOrder}
        isAuthenticated={Boolean(currentUserId)}
        onRequireSignIn={onSignInRequest}
        isFarmerView={Boolean(agreementOrder && agreementOrder.farmerId === currentUserId)}
        onClose={() => setAgreementOrder(null)}
        onCoSign={onCoSignAgreement}
        onOpenPolicy={onOpenReturnPolicy}
      />

      <SealedCrateTagsModal
        isOpen={Boolean(crateTagsOrder)}
        order={crateTagsOrder}
        onClose={() => setCrateTagsOrder(null)}
      />

      <QrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        expectedOrderCode={scannerExpectedOrder}
        title={
          scannerExpectedOrder
            ? `Scan Handover QR (${scannerExpectedOrder})`
            : 'Scan HarvestLine QR Tag'
        }
        onHandoverVerified={(orderCode, pin) => {
          if (activeOrder && orderCode === activeOrder.orderCode.toUpperCase()) {
            setHandoverPinDraft(pin);
          }
        }}
      />

      {returnFormState && (
        <ReturnProductsFormModal
          key={`${returnFormState.order.id}_${returnFormState.claim?.id || 'new'}`}
          open
          isAuthenticated={Boolean(currentUserId)}
          onRequireSignIn={onSignInRequest}
          order={returnFormState.order}
          existingClaim={returnFormState.claim}
          canSubmitOnline={Boolean(
            returnFormState.order.buyerId === currentUserId &&
              isOnline &&
              onSubmitReturnClaim &&
              !returnFormState.claim
          )}
          onSubmitOnline={onSubmitReturnClaim}
          onClose={() => setReturnFormState(null)}
        />
      )}

      <MpesaStkPushModal
        order={stkModalOrder}
        defaultPhone={defaultPhone}
        onClose={() => setStkModalOrder(null)}
        onEscrowConfirmed={async (order, receiptCode, checkoutRequestId) => {
          if (onConfirmEscrowHold) {
            await onConfirmEscrowHold(order, receiptCode, checkoutRequestId);
          }
        }}
      />
    </section>
  );
};
