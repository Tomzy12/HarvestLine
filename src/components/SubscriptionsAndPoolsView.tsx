import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat,
  Sprout,
  Truck,
  Users,
  X,
  XCircle,
  ArrowRight,
  LogIn,
  PackageCheck,
} from 'lucide-react';
import {
  DELIVERY_MODES,
  DELIVERY_WINDOWS,
  type BasketSubscription,
  type DeliveryMode,
  type FreightPool,
  type FreightPoolMember,
  type FreightPoolStatus,
  type HarvestPreOrder,
  type PaymentMethod,
  type PoolMemberBusinessType,
  type PoolVehicleType,
  type SubscriptionFrequency,
  type SubscriptionStatus,
} from '../types/marketplace';
import {
  DELIVERY_DAYS,
  HARVEST_PREORDER_OFFERS,
  POOL_DESTINATION_ZONES,
  POOL_VEHICLE_SPECS,
  SUBSCRIPTION_PLANS,
  addDaysIso,
  computePoolSplit,
  estimateFreightCostUsd,
  getNextWeekdayIso,
  type HarvestPreOrderOffer,
  type SubscriptionPlanTemplate,
} from '../data/subscriptionsAndPools';
import { AGGREGATION_HUBS } from '../data/aggregationHubs';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { ProduceVisual } from './ProduceVisual';

export type PlansSectionTab = 'recurring' | 'pools';

interface SubscriptionsAndPoolsViewProps {
  initialTab?: PlansSectionTab;
  lowBandwidth: boolean;
  isOnline: boolean;
  isSignedIn: boolean;
  currentUserId: string | null;
  defaultBuyerName: string;
  defaultLandmark: string;
  subscriptions: BasketSubscription[];
  preOrders: HarvestPreOrder[];
  freightPools: FreightPool[];
  myPoolMemberships: Record<string, FreightPoolMember>;
  onSignInRequest: () => void;
  onCreateSubscription: (payload: {
    plan: SubscriptionPlanTemplate;
    frequency: SubscriptionFrequency;
    deliveryDay: string;
    deliveryWindow: string;
    deliveryMode: DeliveryMode;
    deliveryLandmark: string;
    paymentMethod: PaymentMethod;
  }) => Promise<void>;
  onUpdateSubscription: (
    sub: BasketSubscription,
    updates: {
      status?: SubscriptionStatus;
      frequency?: SubscriptionFrequency;
      deliveryDay?: string;
      nextDeliveryDate?: string;
      deliveryLandmark?: string;
    }
  ) => Promise<void>;
  onCreatePreOrder: (payload: {
    offer: HarvestPreOrderOffer;
    reservedQty: number;
    depositPct: 10 | 20 | 30;
    deliveryMode: DeliveryMode;
    deliveryLandmark: string;
    notes?: string;
  }) => Promise<void>;
  onUpdatePreOrderStatus: (
    preOrder: HarvestPreOrder,
    nextStatus: HarvestPreOrder['status'],
    notes?: string
  ) => Promise<void>;
  onCreateFreightPool: (payload: {
    originHubId: string;
    originHubName: string;
    destinationZone: string;
    vehicleType: PoolVehicleType;
    departureDate: string;
    departureWindow: string;
    totalFreightCost: number;
  }) => Promise<void>;
  onJoinFreightPool: (
    pool: FreightPool,
    payload: {
      businessType: PoolMemberBusinessType;
      dropoffLandmark: string;
      pledgedWeightKg: number;
      produceSummary: string;
      estimatedShare: number;
    }
  ) => Promise<void>;
  onLeaveFreightPool: (pool: FreightPool, member: FreightPoolMember) => Promise<void>;
  onUpdateFreightPoolStatus: (
    pool: FreightPool,
    nextStatus: FreightPoolStatus
  ) => Promise<void>;
}

const FREQ_LABELS: Record<SubscriptionFrequency, { en: string; sw: string }> = {
  weekly: { en: 'Weekly', sw: 'Kila Wiki' },
  biweekly: { en: 'Every 2 Weeks', sw: 'Kila Wiki 2' },
  monthly: { en: 'Monthly', sw: 'Kila Mwezi' },
};

const PREORDER_STATUS_LABELS: Record<HarvestPreOrder['status'], { label: string; cls: string }> = {
  reserved: {
    label: 'Reserved',
    cls: 'bg-[#FEF7EC] text-[#7A4100] border-[#F5D0A9]',
  },
  confirmed_by_farmer: {
    label: 'Confirmed by Farm',
    cls: 'bg-[#EDF5F0] text-[#14532D] border-[#C7DEC9]',
  },
  ready_for_pickup: {
    label: 'Ready at Hub',
    cls: 'bg-[#E6F4FF] text-[#0B4F6C] border-[#B6DDF7]',
  },
  converted: {
    label: 'Converted to Order',
    cls: 'bg-[#14281D] text-white border-[#14281D]',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
  },
};

const POOL_STATUS_LABELS: Record<FreightPoolStatus, { label: string; cls: string }> = {
  open: {
    label: 'Open to Join',
    cls: 'bg-[#EDF5F0] text-[#14532D] border-[#C7DEC9]',
  },
  locked: {
    label: 'Locked for Loading',
    cls: 'bg-[#FEF7EC] text-[#7A4100] border-[#F5D0A9]',
  },
  dispatched: {
    label: 'In Transit',
    cls: 'bg-[#E6F4FF] text-[#0B4F6C] border-[#B6DDF7]',
  },
  completed: {
    label: 'Completed',
    cls: 'bg-[#14281D] text-white border-[#14281D]',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
  },
};

export const SubscriptionsAndPoolsView: React.FC<SubscriptionsAndPoolsViewProps> = ({
  initialTab = 'recurring',
  lowBandwidth,
  isOnline,
  isSignedIn,
  currentUserId,
  defaultBuyerName,
  defaultLandmark,
  subscriptions,
  preOrders,
  freightPools,
  myPoolMemberships,
  onSignInRequest,
  onCreateSubscription,
  onUpdateSubscription,
  onCreatePreOrder,
  onUpdatePreOrderStatus,
  onCreateFreightPool,
  onJoinFreightPool,
  onLeaveFreightPool,
  onUpdateFreightPoolStatus,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();
  const { language, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<PlansSectionTab>(initialTab);
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'household' | 'restaurant_hotel' | 'office'>('all');

  // Freight pool filters
  const [hubFilter, setHubFilter] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [vehicleFilter, setVehicleFilter] = useState<'all' | PoolVehicleType>('all');
  const [previewWeightKg, setPreviewWeightKg] = useState<number>(120);

  // Modals
  const [subscribingPlan, setSubscribingPlan] = useState<SubscriptionPlanTemplate | null>(null);
  const [subFrequency, setSubFrequency] = useState<SubscriptionFrequency>('weekly');
  const [subDay, setSubDay] = useState<string>('Saturday');
  const [subWindow, setSubWindow] = useState<string>(DELIVERY_WINDOWS[2]);
  const [subMode, setSubMode] = useState<DeliveryMode>('Doorstep Delivery');
  const [subLandmark, setSubLandmark] = useState<string>(defaultLandmark || '');
  const [subPayment, setSubPayment] = useState<PaymentMethod>('M-Pesa');
  const [submitting, setSubmitting] = useState(false);

  const [reservingOffer, setReservingOffer] = useState<HarvestPreOrderOffer | null>(null);
  const [reserveQty, setReserveQty] = useState<number>(2);
  const [reserveDepositPct, setReserveDepositPct] = useState<10 | 20 | 30>(20);
  const [reserveMode, setReserveMode] = useState<DeliveryMode>('Market Hub Drop-off');
  const [reserveLandmark, setReserveLandmark] = useState<string>(defaultLandmark || '');
  const [reserveNotes, setReserveNotes] = useState<string>('');

  const [joiningPool, setJoiningPool] = useState<FreightPool | null>(null);
  const [joinBizType, setJoinBizType] = useState<PoolMemberBusinessType>('restaurant');
  const [joinWeightKg, setJoinWeightKg] = useState<number>(120);
  const [joinLandmark, setJoinLandmark] = useState<string>(defaultLandmark || '');
  const [joinProduce, setJoinProduce] = useState<string>('Tomato crates & fresh greens');

  const [showCreatePoolModal, setShowCreatePoolModal] = useState(false);
  const [newPoolHubId, setNewPoolHubId] = useState<string>(AGGREGATION_HUBS[0].id);
  const [newPoolDest, setNewPoolDest] = useState<string>(POOL_DESTINATION_ZONES[0]);
  const [newPoolVehicle, setNewPoolVehicle] = useState<PoolVehicleType>('pickup');
  const [newPoolDate, setNewPoolDate] = useState<string>(addDaysIso(3));
  const [newPoolWindow, setNewPoolWindow] = useState<string>('Morning Dispatch (6:00 AM – 9:00 AM)');

  const [formError, setFormError] = useState('');

  const filteredPlans = useMemo(() => {
    if (audienceFilter === 'all') return SUBSCRIPTION_PLANS;
    return SUBSCRIPTION_PLANS.filter((p) => p.audienceType === audienceFilter);
  }, [audienceFilter]);

  const filteredPools = useMemo(() => {
    return freightPools.filter((pool) => {
      if (hubFilter !== 'all' && pool.originHubId !== hubFilter) return false;
      if (zoneFilter !== 'all' && pool.destinationZone !== zoneFilter) return false;
      if (vehicleFilter !== 'all' && pool.vehicleType !== vehicleFilter) return false;
      return true;
    });
  }, [freightPools, hubFilter, zoneFilter, vehicleFilter]);

  const openPoolsCount = useMemo(
    () => freightPools.filter((p) => p.status === 'open').length,
    [freightPools]
  );

  const avgSavingsPct = useMemo(() => {
    const open = freightPools.filter((p) => p.status === 'open');
    if (open.length === 0) return 55;
    const sum = open.reduce(
      (acc, p) => acc + computePoolSplit(p, Math.min(120, Math.max(20, p.capacityKg - p.reservedWeightKg))).savingsPct,
      0
    );
    return Math.round(sum / open.length);
  }, [freightPools]);

  const openSubscribeModal = (plan: SubscriptionPlanTemplate) => {
    setFormError('');
    setSubscribingPlan(plan);
    setSubFrequency(plan.recommendedFrequency);
    setSubDay(plan.audienceType === 'office' ? 'Monday' : 'Saturday');
    setSubWindow(DELIVERY_WINDOWS[2]);
    setSubMode('Doorstep Delivery');
    setSubLandmark(defaultLandmark || '');
    setSubPayment('M-Pesa');
  };

  const openReserveModal = (offer: HarvestPreOrderOffer) => {
    setFormError('');
    setReservingOffer(offer);
    setReserveQty(offer.minReserveQty);
    setReserveDepositPct(20);
    setReserveMode('Market Hub Drop-off');
    setReserveLandmark(defaultLandmark || '');
    setReserveNotes('');
  };

  const openJoinModal = (pool: FreightPool) => {
    setFormError('');
    const remaining = Math.max(5, pool.capacityKg - pool.reservedWeightKg);
    setJoiningPool(pool);
    setJoinWeightKg(Math.min(remaining, Math.max(20, previewWeightKg)));
    setJoinLandmark(defaultLandmark || '');
    setJoinProduce('Fresh produce & crates');
    setJoinBizType('restaurant');
  };

  const handleConfirmSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subscribingPlan) return;
    if (!isSignedIn) {
      onSignInRequest();
      return;
    }
    if (subLandmark.trim().length < 2) {
      setFormError('Enter a delivery estate, street, or market landmark.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await onCreateSubscription({
        plan: subscribingPlan,
        frequency: subFrequency,
        deliveryDay: subDay,
        deliveryWindow: subWindow,
        deliveryMode: subMode,
        deliveryLandmark: subLandmark.trim(),
        paymentMethod: subPayment,
      });
      setSubscribingPlan(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservingOffer) return;
    if (!isSignedIn) {
      onSignInRequest();
      return;
    }
    if (reserveLandmark.trim().length < 2) {
      setFormError('Enter a delivery landmark or destination hub.');
      return;
    }
    const maxAvail = Math.max(1, reservingOffer.availableToReserve - reservingOffer.alreadyReservedQty);
    const safeQty = Math.max(reservingOffer.minReserveQty, Math.min(maxAvail, Math.round(reserveQty)));
    setSubmitting(true);
    setFormError('');
    try {
      await onCreatePreOrder({
        offer: reservingOffer,
        reservedQty: safeQty,
        depositPct: reserveDepositPct,
        deliveryMode: reserveMode,
        deliveryLandmark: reserveLandmark.trim(),
        notes: reserveNotes.trim() || undefined,
      });
      setReservingOffer(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmJoinPool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joiningPool) return;
    if (!isSignedIn) {
      onSignInRequest();
      return;
    }
    const remaining = Math.max(0, joiningPool.capacityKg - joiningPool.reservedWeightKg);
    if (joinWeightKg < 5 || joinWeightKg > remaining) {
      setFormError(`Choose between 5 kg and ${remaining} kg remaining space.`);
      return;
    }
    if (joinLandmark.trim().length < 2) {
      setFormError('Enter your drop-off landmark or shop name.');
      return;
    }
    if (joinProduce.trim().length < 2) {
      setFormError('Describe the produce or crates you are loading.');
      return;
    }
    const split = computePoolSplit(joiningPool, joinWeightKg);
    setSubmitting(true);
    setFormError('');
    try {
      await onJoinFreightPool(joiningPool, {
        businessType: joinBizType,
        dropoffLandmark: joinLandmark.trim(),
        pledgedWeightKg: Math.round(joinWeightKg),
        produceSummary: joinProduce.trim(),
        estimatedShare: split.proportionalShareUsd,
      });
      setJoiningPool(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCreatePool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onSignInRequest();
      return;
    }
    const hub = AGGREGATION_HUBS.find((h) => h.id === newPoolHubId);
    if (!hub) {
      setFormError('Select a valid origin aggregation hub.');
      return;
    }
    const cost = estimateFreightCostUsd(newPoolHubId, newPoolDest, newPoolVehicle);
    setSubmitting(true);
    setFormError('');
    try {
      await onCreateFreightPool({
        originHubId: hub.id,
        originHubName: hub.name,
        destinationZone: newPoolDest,
        vehicleType: newPoolVehicle,
        departureDate: newPoolDate,
        departureWindow: newPoolWindow,
        totalFreightCost: cost,
      });
      setShowCreatePoolModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const estimatedNewPoolCost = estimateFreightCostUsd(
    newPoolHubId,
    newPoolDest,
    newPoolVehicle
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-[#DCE3DA]">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-[#1B6B3A]">{t('plansKicker')}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#14281D] tracking-tight text-balance">
            {t('plansTitle')}
          </h1>
          <p className="text-sm text-[#4B5B51] leading-relaxed">{t('plansSubtitle')}</p>
        </div>

        <div className="inline-flex items-center p-1 bg-[#EDF2EC] border border-[#DCE3DA] rounded-xl self-start shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('recurring')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              activeTab === 'recurring'
                ? 'bg-[#14281D] text-white'
                : 'text-[#35473D] hover:text-[#14281D]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>{t('tabRecurring')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pools')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              activeTab === 'pools'
                ? 'bg-[#14281D] text-white'
                : 'text-[#35473D] hover:text-[#14281D]'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>{t('tabPools')}</span>
          </button>
        </div>
      </section>

      {!isSignedIn && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-4 py-3 text-xs">
          <span className="text-[#14281D]">
            {language === 'sw'
              ? 'Unaweza kutazama mipango yote na kukokotoa mgawanyo wa nauli. Ingia ili kujiandikisha, kuweka nafasi ya mavuno, au kujiunga na mzigo wa pamoja.'
              : 'Browse plans, upcoming harvests, and live freight split estimates freely. Sign in to save subscriptions, pre-orders, or join a shared route.'}
          </span>
          <button
            type="button"
            disabled={!isOnline}
            onClick={onSignInRequest}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1B6B3A] text-white font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{t('signIn')}</span>
          </button>
        </div>
      )}

      {/* TAB 1: RECURRING BASKETS & HARVEST PRE-ORDERS */}
      {activeTab === 'recurring' && (
        <div className="space-y-10">
          {/* Active Subscriptions */}
          {isSignedIn && subscriptions.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                {t('activeSubsTitle')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {subscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono text-[#1B6B3A] font-semibold uppercase">
                          {FREQ_LABELS[sub.frequency][language]} · {sub.deliveryDay}
                        </p>
                        <h3 className="text-base font-semibold text-[#14281D] mt-0.5">
                          {sub.basketTitle}
                        </h3>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                          sub.status === 'active'
                            ? 'bg-[#EDF5F0] text-[#14532D] border-[#C7DEC9]'
                            : sub.status === 'paused'
                              ? 'bg-[#FEF7EC] text-[#7A4100] border-[#F5D0A9]'
                              : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                        }`}
                      >
                        {sub.status.toUpperCase()}
                      </span>
                    </div>

                    <p className="text-xs text-[#4B5B51] leading-relaxed">{sub.summaryText}</p>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F0F4EE] text-xs">
                      <div>
                        <span className="text-[#526058]">Next Drop</span>
                        <p className="font-mono font-semibold text-[#14281D] tabular-nums">
                          {sub.nextDeliveryDate}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#526058]">Per Cycle</span>
                        <p className="font-mono font-bold text-[#14281D] tabular-nums">
                          {formatPrice(sub.pricePerCycle)}
                        </p>
                      </div>
                      <div className="col-span-2 text-[#526058] truncate">
                        <MapPin className="w-3.5 h-3.5 inline mr-1 text-[#1B6B3A]" />
                        {sub.deliveryMode} · {sub.deliveryLandmark}
                      </div>
                    </div>

                    {sub.status !== 'cancelled' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {sub.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => void onUpdateSubscription(sub, { status: 'paused' })}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] text-xs font-semibold text-[#7A4100] hover:bg-[#FEF7EC] inline-flex items-center gap-1.5"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateSubscription(sub, {
                                status: 'active',
                                nextDeliveryDate: getNextWeekdayIso(sub.deliveryDay),
                              })
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#C7DEC9] bg-[#EDF5F0] text-xs font-semibold text-[#14532D] hover:bg-[#DCEBDD] inline-flex items-center gap-1.5"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Resume</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onUpdateSubscription(sub, { status: 'cancelled' })}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#FECDCA] text-xs font-semibold text-[#B42318] hover:bg-[#FEF3F2] inline-flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel Plan</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recurring Basket Plans */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#14281D]">
                  {language === 'sw'
                    ? 'Vikapu vya Mara kwa Mara (Nyumba & Hoteli)'
                    : 'Recurring Produce & Fish Baskets'}
                </h2>
                <p className="text-xs text-[#526058] mt-0.5">
                  {language === 'sw'
                    ? 'Pata punguzo la hadi 15% na uhakika wa mazao safi kila wiki. Sitisha wakati wowote.'
                    : 'Save up to 15% vs spot orders with guaranteed freshness every cycle. Pause or cancel anytime.'}
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'household', label: 'Homes' },
                    { id: 'restaurant_hotel', label: 'Hotels' },
                    { id: 'office', label: 'Offices' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAudienceFilter(item.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      audienceFilter === item.id
                        ? 'bg-white text-[#14281D] shadow-xs'
                        : 'text-[#4B5B51] hover:text-[#14281D]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredPlans.map((plan) => (
                <article
                  key={plan.id}
                  className="bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {!lowBandwidth && (
                      <ProduceVisual
                        imageKey={plan.imageKey}
                        title={plan.title}
                        category={plan.category}
                        shortcode={plan.shortcode}
                        lowBandwidth={false}
                      />
                    )}
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#1B6B3A]">
                          {plan.audienceLabel}
                        </span>
                        <span className="font-mono font-bold text-[#14532D] bg-[#EDF5F0] px-2 py-0.5 rounded-md">
                          Save {plan.savingsPct}%
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[#14281D]">{plan.title}</h3>
                      <p className="text-xs text-[#4B5B51] leading-relaxed">{plan.summaryText}</p>
                      <ul className="space-y-1 pt-1 text-xs text-[#35473D]">
                        {plan.itemsHighlight.map((line) => (
                          <li key={line} className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="px-5 py-4 border-t border-[#F0F4EE] flex items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-lg font-bold tabular-nums text-[#14281D]">
                        {formatPrice(plan.pricePerCycleUsd)}
                      </span>
                      <span className="text-xs text-[#526058]">
                        {' '}
                        / {FREQ_LABELS[plan.recommendedFrequency][language].toLowerCase()}
                      </span>
                      <span className="block text-[10px] font-mono text-[#6A786E] tabular-nums">
                        ≈ {formatAltPrice(plan.pricePerCycleUsd)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openSubscribeModal(plan)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>{t('subscribeBtn')}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Upcoming Harvest Pre-Orders */}
          <section className="space-y-4 pt-2 border-t border-[#E4EAE2]">
            <div>
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                {language === 'sw'
                  ? 'Weka Nafasi ya Mavuno Kabla ya Kuvunwa'
                  : 'Upcoming Harvest Pre-Orders'}
              </h2>
              <p className="text-xs text-[#526058] mt-0.5">
                {language === 'sw'
                  ? 'Funga bei leo kwa amana ndogo (10–30%) na umpe mkulima uhakika wa soko.'
                  : 'Lock in farm-gate pricing with a 10–30% refundable reservation deposit before picking begins.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {HARVEST_PREORDER_OFFERS.map((offer) => {
                const remaining = Math.max(0, offer.availableToReserve - offer.alreadyReservedQty);
                const pctBooked = Math.min(
                  100,
                  Math.round((offer.alreadyReservedQty / offer.availableToReserve) * 100)
                );
                return (
                  <article
                    key={offer.id}
                    className="bg-white border border-[#DCE3DA] rounded-2xl p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-[#1B6B3A]">
                            {offer.farmName} · {offer.district}
                          </p>
                          <h3 className="text-base font-bold text-[#14281D] mt-0.5">
                            {offer.produceTitle}
                          </h3>
                        </div>
                        <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#FEF7EC] text-[#7A4100] border border-[#F5D0A9] whitespace-nowrap">
                          In {offer.harvestLeadDays}d
                        </span>
                      </div>
                      <p className="text-xs text-[#4B5B51] leading-relaxed">{offer.note}</p>

                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] text-[#526058]">
                          <span>
                            Booked: <strong className="text-[#14281D]">{offer.alreadyReservedQty}</strong> / {offer.availableToReserve} {offer.unit}
                          </span>
                          <span className="font-mono font-semibold text-[#1B6B3A]">
                            {remaining} {offer.unit} left
                          </span>
                        </div>
                        <div className="h-2 bg-[#EDF2EC] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#1B6B3A] rounded-full transition-all"
                            style={{ width: `${pctBooked}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-[11px] text-[#526058] pt-1">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5 text-[#1B6B3A]" />
                          Harvest: <strong className="font-mono text-[#14281D]">{offer.estimatedHarvestDate}</strong>
                        </span>
                        <span className="truncate">{offer.hubName}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#F0F4EE] flex items-center justify-between gap-3">
                      <div>
                        <span className="font-mono text-lg font-bold tabular-nums text-[#14281D]">
                          {formatPrice(offer.unitPriceUsd)}
                        </span>
                        <span className="text-xs text-[#526058]">/{offer.unit}</span>
                        <span className="block text-[10px] text-[#526058]">
                          Deposit from 10% · {formatPrice(offer.unitPriceUsd * 0.1)}/{offer.unit}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={remaining < offer.minReserveQty}
                        onClick={() => openReserveModal(offer)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Sprout className="w-3.5 h-3.5" />
                        <span>{t('reserveHarvestBtn')}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* My Pre-Orders & Incoming Farmer Reservations */}
          {isSignedIn && preOrders.length > 0 && (
            <section className="space-y-3 pt-2 border-t border-[#E4EAE2]">
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                {t('myPreOrdersTitle')}
              </h2>
              <div className="bg-white border border-[#DCE3DA] rounded-2xl divide-y divide-[#E4EAE2]">
                {preOrders.map((po) => {
                  const badge = PREORDER_STATUS_LABELS[po.status];
                  const isFarmer = po.farmerId === currentUserId;
                  return (
                    <div
                      key={po.id}
                      className="p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#14281D]">
                            {po.reservationCode}
                          </span>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="text-[#526058]">
                            {isFarmer ? `Buyer: ${po.buyerName}` : po.farmName}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#14281D]">
                          {po.reservedQty} {po.unit} · {po.produceTitle}
                        </p>
                        <p className="text-xs text-[#526058]">
                          Harvest target: <strong className="font-mono text-[#14281D]">{po.targetHarvestDate}</strong> · Deposit ({po.depositPct}%): <strong className="font-mono text-[#14281D]">{formatPrice(po.depositAmount)}</strong> of {formatPrice(po.totalAmount)} · {po.deliveryLandmark}
                        </p>
                      </div>

                      {po.status !== 'cancelled' && po.status !== 'converted' && (
                        <div className="flex flex-wrap gap-2 shrink-0">
                          {isFarmer && po.status === 'reserved' && (
                            <button
                              type="button"
                              onClick={() => void onUpdatePreOrderStatus(po, 'confirmed_by_farmer')}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D]"
                            >
                              Confirm Reservation
                            </button>
                          )}
                          {isFarmer && po.status === 'confirmed_by_farmer' && (
                            <button
                              type="button"
                              onClick={() => void onUpdatePreOrderStatus(po, 'ready_for_pickup')}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-1.5"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>Mark Ready at Hub</span>
                            </button>
                          )}
                          {!isFarmer && (
                            <button
                              type="button"
                              onClick={() => void onUpdatePreOrderStatus(po, 'cancelled')}
                              className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[#FECDCA] text-[#B42318] text-xs font-semibold hover:bg-[#FEF3F2]"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: GROUP BUYING & SHARED FREIGHT POOLING */}
      {activeTab === 'pools' && (
        <div className="space-y-8">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border border-[#DCE3DA] bg-white rounded-2xl p-5">
            <div>
              <p className="text-xs text-[#526058]">Open Freight Pools</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#14281D]">
                {openPoolsCount} Active Routes
              </p>
            </div>
            <div>
              <p className="text-xs text-[#526058]">Avg Savings vs Solo Charter</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1B6B3A]">
                ~{avgSavingsPct}% Lower Fee
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#526058]">Your Cargo Preview</p>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    step={10}
                    value={previewWeightKg}
                    onChange={(e) => setPreviewWeightKg(Math.max(10, Number(e.target.value) || 10))}
                    className="w-24 min-h-[38px] px-2.5 py-1 text-sm font-mono font-bold bg-[#F8FAF7] border border-[#DCE3DA] rounded-lg text-[#14281D]"
                  />
                  <span className="text-xs font-semibold text-[#526058]">kg</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setShowCreatePoolModal(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{t('createPoolBtn')}</span>
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={hubFilter}
              onChange={(e) => setHubFilter(e.target.value)}
              aria-label="Filter by origin hub"
              className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-white border border-[#DCE3DA] rounded-xl text-[#14281D]"
            >
              <option value="all">All Origin Hubs ({AGGREGATION_HUBS.length})</option>
              {AGGREGATION_HUBS.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.town} — {h.dockCode}
                </option>
              ))}
            </select>

            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              aria-label="Filter by destination zone"
              className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-white border border-[#DCE3DA] rounded-xl text-[#14281D]"
            >
              <option value="all">All Destination Zones</option>
              {POOL_DESTINATION_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl">
              {(['all', 'pickup', 'lorry'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVehicleFilter(v)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                    vehicleFilter === v
                      ? 'bg-white text-[#14281D] shadow-xs'
                      : 'text-[#4B5B51] hover:text-[#14281D]'
                  }`}
                >
                  {v === 'all' ? 'All Vehicles' : v}
                </button>
              ))}
            </div>
          </div>

          {/* Open Pools Grid */}
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#14281D]">
              {t('openPoolsTitle')}
            </h2>

            {filteredPools.length === 0 ? (
              <div className="bg-white border border-[#DCE3DA] rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-[#14281D]">
                  No shared freight pools match those route filters yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setHubFilter('all');
                    setZoneFilter('all');
                    setVehicleFilter('all');
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#1B6B3A] hover:bg-[#F8FAF7]"
                >
                  Show All Routes
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredPools.map((pool) => {
                  const spec = POOL_VEHICLE_SPECS[pool.vehicleType];
                  const statusMeta = POOL_STATUS_LABELS[pool.status];
                  const remainingKg = Math.max(0, pool.capacityKg - pool.reservedWeightKg);
                  const fillPct = Math.min(100, Math.round((pool.reservedWeightKg / pool.capacityKg) * 100));
                  const myMember = myPoolMemberships[pool.id];
                  const isCreator = pool.creatorId === currentUserId;
                  const estSplit = computePoolSplit(
                    pool,
                    Math.min(Math.max(5, remainingKg), previewWeightKg)
                  );
                  return (
                    <article
                      key={pool.id}
                      className="bg-white border border-[#DCE3DA] rounded-2xl p-5 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-[#14281D]">
                                {pool.poolCode}
                              </span>
                              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusMeta.cls}`}>
                                {statusMeta.label}
                              </span>
                              {pool.isStarterSample && (
                                <span className="text-[10px] font-semibold text-[#526058]">
                                  Sample Route
                                </span>
                              )}
                            </div>
                            <h3 className="text-base font-bold text-[#14281D] mt-1 flex flex-wrap items-center gap-1.5">
                              <span>{pool.originHubName.replace('Aggregation ', '').replace('Consolidation ', '')}</span>
                              <ArrowRight className="w-4 h-4 text-[#1B6B3A] shrink-0" />
                              <span>{pool.destinationZone}</span>
                            </h3>
                          </div>
                          <span className="text-xs font-semibold text-[#35473D] bg-[#F1F5EF] px-2.5 py-1 rounded-lg whitespace-nowrap">
                            {language === 'sw' ? spec.labelSw : spec.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-[#526058]">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5 text-[#1B6B3A]" />
                            <strong className="font-mono text-[#14281D]">{pool.departureDate}</strong> · {pool.departureWindow}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#1B6B3A]" />
                            <strong className="font-mono text-[#14281D]">{pool.memberCount}</strong>/{pool.maxMembers} buyers
                          </span>
                        </div>

                        {/* Capacity Progress Bar */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#526058]">
                              Load: <strong className="font-mono text-[#14281D]">{pool.reservedWeightKg}</strong> / {pool.capacityKg} kg ({fillPct}%)
                            </span>
                            <span className="font-mono font-semibold text-[#1B6B3A]">
                              {remainingKg} kg free
                            </span>
                          </div>
                          <div className="h-2.5 bg-[#EDF2EC] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                fillPct >= 90 ? 'bg-[#D97706]' : 'bg-[#1B6B3A]'
                              }`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>

                        {/* Live Split Fee Breakdown */}
                        <div className="grid grid-cols-3 gap-3 bg-[#F8FAF7] border border-[#E4EAE2] rounded-xl p-3 text-xs">
                          <div>
                            <span className="text-[#526058]">Full Vehicle</span>
                            <p className="font-mono font-bold text-[#14281D] tabular-nums mt-0.5">
                              {formatPrice(pool.totalFreightCost)}
                            </p>
                          </div>
                          <div>
                            <span className="text-[#526058]">Est. for {estSplit.yourWeightKg} kg</span>
                            <p className="font-mono font-bold text-[#1B6B3A] tabular-nums mt-0.5">
                              {formatPrice(estSplit.proportionalShareUsd)}
                            </p>
                          </div>
                          <div>
                            <span className="text-[#526058]">Equal Split</span>
                            <p className="font-mono font-bold text-[#14281D] tabular-nums mt-0.5">
                              {formatPrice(estSplit.equalShareUsd)}/buyer
                            </p>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#14532D] font-medium">
                          Saves ~{formatPrice(estSplit.savingsUsd)} ({estSplit.savingsPct}%) vs solo charter ({formatPrice(estSplit.costPerKgUsd * 1)}/kg pooled rate).
                        </p>

                        {myMember && (
                          <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-3.5 py-2.5 text-xs text-[#14281D] flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong>Joined:</strong> {myMember.pledgedWeightKg} kg ({myMember.produceSummary}) · Est. share{' '}
                              <span className="font-mono font-bold">{formatPrice(myMember.estimatedShare)}</span>
                            </span>
                            {pool.status === 'open' && (
                              <button
                                type="button"
                                onClick={() => void onLeaveFreightPool(pool, myMember)}
                                className="text-[#B42318] font-semibold hover:underline"
                              >
                                {t('leavePoolBtn')}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#F0F4EE] flex flex-wrap items-center justify-between gap-2">
                        {isCreator && pool.status !== 'completed' && pool.status !== 'cancelled' ? (
                          <div className="flex flex-wrap gap-2">
                            {pool.status === 'open' && (
                              <button
                                type="button"
                                onClick={() => void onUpdateFreightPoolStatus(pool, 'locked')}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FEF7EC] border border-[#F5D0A9] text-xs font-semibold text-[#7A4100]"
                              >
                                Lock Loading
                              </button>
                            )}
                            {pool.status === 'locked' && (
                              <button
                                type="button"
                                onClick={() => void onUpdateFreightPoolStatus(pool, 'dispatched')}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-semibold"
                              >
                                Mark Dispatched
                              </button>
                            )}
                            {pool.status === 'dispatched' && (
                              <button
                                type="button"
                                onClick={() => void onUpdateFreightPoolStatus(pool, 'completed')}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#14281D] text-white text-xs font-semibold"
                              >
                                Complete Trip
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#526058]">
                            Organized by {pool.creatorName}
                          </span>
                        )}

                        {pool.status === 'open' && !myMember && remainingKg >= 5 && (
                          <button
                            type="button"
                            onClick={() => openJoinModal(pool)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ml-auto"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>{t('joinPoolBtn')}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODAL: Subscribe to Recurring Basket */}
      {subscribingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleConfirmSubscribe(e)}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#DCE3DA] p-6 space-y-4 my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1B6B3A]">Recurring Delivery Plan</p>
                <h3 className="font-display text-xl font-bold text-[#14281D]">
                  {subscribingPlan.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSubscribingPlan(null)}
                className="p-1.5 rounded-lg text-[#526058] hover:bg-[#F1F5EF]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-3 text-xs flex items-center justify-between">
              <span className="text-[#14281D] font-medium">
                {subscribingPlan.audienceLabel} · Save {subscribingPlan.savingsPct}%
              </span>
              <span className="font-mono font-bold text-[#14532D] text-sm">
                {formatPrice(subscribingPlan.pricePerCycleUsd)}/cycle
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Frequency</span>
                <select
                  value={subFrequency}
                  onChange={(e) => setSubFrequency(e.target.value as SubscriptionFrequency)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Every 2 Weeks</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Delivery Day</span>
                <select
                  value={subDay}
                  onChange={(e) => setSubDay(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  {DELIVERY_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Delivery Window</span>
                <select
                  value={subWindow}
                  onChange={(e) => setSubWindow(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  {DELIVERY_WINDOWS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Payment Method</span>
                <select
                  value={subPayment}
                  onChange={(e) => setSubPayment(e.target.value as PaymentMethod)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  <option value="M-Pesa">M-Pesa</option>
                  <option value="Airtel Money">Airtel Money</option>
                  <option value="Cash on Delivery">Cash on Delivery</option>
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Delivery Mode</span>
                <select
                  value={subMode}
                  onChange={(e) => setSubMode(e.target.value as DeliveryMode)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  {DELIVERY_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Drop-off Landmark / Hotel / Estate</span>
                <input
                  type="text"
                  required
                  value={subLandmark}
                  onChange={(e) => setSubLandmark(e.target.value)}
                  placeholder="e.g. Kilimani Argwings Kodhek Rd, Apartment Gate B"
                  maxLength={160}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl"
                />
              </label>
            </div>

            <p className="text-[11px] text-[#526058]">
              First scheduled drop: <strong className="font-mono text-[#14281D]">{getNextWeekdayIso(subDay)}</strong>. Subscriber: {defaultBuyerName || 'Account Holder'}.
            </p>

            {formError && <p className="text-xs font-medium text-[#B42318]">{formError}</p>}

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setSubscribingPlan(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#35473D]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Start Subscription'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Reserve Harvest Pre-Order */}
      {reservingOffer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleConfirmReserve(e)}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#DCE3DA] p-6 space-y-4 my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1B6B3A]">
                  Harvest Pre-Order · {reservingOffer.farmName}
                </p>
                <h3 className="font-display text-xl font-bold text-[#14281D]">
                  {reservingOffer.produceTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReservingOffer(null)}
                className="p-1.5 rounded-lg text-[#526058] hover:bg-[#F1F5EF]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">
                  Quantity ({reservingOffer.unit})
                </span>
                <input
                  type="number"
                  min={reservingOffer.minReserveQty}
                  max={Math.max(1, reservingOffer.availableToReserve - reservingOffer.alreadyReservedQty)}
                  value={reserveQty}
                  onChange={(e) => setReserveQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[42px] px-3 py-2 font-mono font-bold border border-[#DCE3DA] rounded-xl"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Deposit Percentage</span>
                <select
                  value={reserveDepositPct}
                  onChange={(e) => setReserveDepositPct(Number(e.target.value) as 10 | 20 | 30)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  {reservingOffer.depositOptions.map((pct) => (
                    <option key={pct} value={pct}>
                      {pct}% Lock-In Deposit
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Delivery / Hub Option</span>
                <select
                  value={reserveMode}
                  onChange={(e) => setReserveMode(e.target.value as DeliveryMode)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  {DELIVERY_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Delivery Landmark / Hub Gate</span>
                <input
                  type="text"
                  required
                  value={reserveLandmark}
                  onChange={(e) => setReserveLandmark(e.target.value)}
                  placeholder="e.g. Westlands Kitchen Gate 2 or Nairobi Wakulima Hub"
                  maxLength={160}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Notes for Farmer (optional)</span>
                <input
                  type="text"
                  value={reserveNotes}
                  onChange={(e) => setReserveNotes(e.target.value)}
                  placeholder="e.g. Prefer firm unripe grade for 4-day transit"
                  maxLength={200}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl"
                />
              </label>
            </div>

            {(() => {
              const total = reservingOffer.unitPriceUsd * Math.max(1, Math.round(reserveQty));
              const deposit = (total * reserveDepositPct) / 100;
              return (
                <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#526058]">Estimated Harvest Total</span>
                    <span className="font-mono font-bold text-[#14281D]">{formatPrice(total)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#1B6B3A] font-semibold">
                      Lock-in Deposit ({reserveDepositPct}%)
                    </span>
                    <span className="font-mono font-bold text-[#1B6B3A]">{formatPrice(deposit)}</span>
                  </div>
                  <div className="flex justify-between text-[#526058]">
                    <span>Balance on Harvest Day ({reservingOffer.estimatedHarvestDate})</span>
                    <span className="font-mono">{formatPrice(total - deposit)}</span>
                  </div>
                </div>
              );
            })()}

            {formError && <p className="text-xs font-medium text-[#B42318]">{formError}</p>}

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setReservingOffer(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#35473D]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] disabled:opacity-50"
              >
                {submitting ? 'Reserving...' : 'Confirm Pre-Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Join Shared Freight Pool */}
      {joiningPool && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleConfirmJoinPool(e)}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#DCE3DA] p-6 space-y-4 my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono font-semibold text-[#1B6B3A]">
                  {joiningPool.poolCode} · Departs {joiningPool.departureDate}
                </p>
                <h3 className="font-display text-lg font-bold text-[#14281D]">
                  {joiningPool.originHubName} → {joiningPool.destinationZone}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setJoiningPool(null)}
                className="p-1.5 rounded-lg text-[#526058] hover:bg-[#F1F5EF]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Buyer Type</span>
                <select
                  value={joinBizType}
                  onChange={(e) => setJoinBizType(e.target.value as PoolMemberBusinessType)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  <option value="restaurant">Restaurant / Hotel</option>
                  <option value="retailer">Retailer / Grocer</option>
                  <option value="kiosk">Market Stall / Kiosk</option>
                  <option value="household">Household Group</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">
                  Cargo Weight (kg) — max {Math.max(5, joiningPool.capacityKg - joiningPool.reservedWeightKg)}
                </span>
                <input
                  type="number"
                  min={5}
                  max={Math.max(5, joiningPool.capacityKg - joiningPool.reservedWeightKg)}
                  value={joinWeightKg}
                  onChange={(e) => setJoinWeightKg(Math.max(5, Number(e.target.value) || 5))}
                  className="w-full min-h-[42px] px-3 py-2 font-mono font-bold border border-[#DCE3DA] rounded-xl"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Produce / Load Summary</span>
                <input
                  type="text"
                  required
                  value={joinProduce}
                  onChange={(e) => setJoinProduce(e.target.value)}
                  maxLength={140}
                  placeholder="e.g. 4 crates Roma tomatoes & 20 kg tilapia"
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Drop-off Landmark (visible only to organizer)</span>
                <input
                  type="text"
                  required
                  value={joinLandmark}
                  onChange={(e) => setJoinLandmark(e.target.value)}
                  maxLength={160}
                  placeholder="e.g. Sarit Centre Back Loading Bay"
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl"
                />
              </label>
            </div>

            {(() => {
              const split = computePoolSplit(joiningPool, joinWeightKg);
              return (
                <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-3.5 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#14281D] font-semibold">
                      Your Weight-Proportional Split ({split.yourWeightKg} kg)
                    </span>
                    <span className="font-mono font-bold text-[#1B6B3A] text-sm">
                      {formatPrice(split.proportionalShareUsd)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#4B5B51]">
                    <span>Equal Split ({split.projectedMembers} buyers)</span>
                    <span className="font-mono">{formatPrice(split.equalShareUsd)}</span>
                  </div>
                  <div className="flex justify-between text-[#14532D] font-medium">
                    <span>Estimated Savings vs Solo Charter</span>
                    <span className="font-mono font-bold">
                      {formatPrice(split.savingsUsd)} ({split.savingsPct}%)
                    </span>
                  </div>
                </div>
              );
            })()}

            {formError && <p className="text-xs font-medium text-[#B42318]">{formError}</p>}

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setJoiningPool(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#35473D]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50"
              >
                {submitting ? 'Joining...' : 'Join Pool & Lock Space'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Create New Shared Freight Pool */}
      {showCreatePoolModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleConfirmCreatePool(e)}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#DCE3DA] p-6 space-y-4 my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1B6B3A]">Organize Shared Route</p>
                <h3 className="font-display text-xl font-bold text-[#14281D]">
                  Start a Freight Pool
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreatePoolModal(false)}
                className="p-1.5 rounded-lg text-[#526058] hover:bg-[#F1F5EF]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Origin Aggregation Hub</span>
                <select
                  value={newPoolHubId}
                  onChange={(e) => setNewPoolHubId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  {AGGREGATION_HUBS.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.name} ({hub.dockCode})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Destination Zone</span>
                <select
                  value={newPoolDest}
                  onChange={(e) => setNewPoolDest(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  {POOL_DESTINATION_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Vehicle Type</span>
                <select
                  value={newPoolVehicle}
                  onChange={(e) => setNewPoolVehicle(e.target.value as PoolVehicleType)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl bg-white"
                >
                  <option value="pickup">1.2T Pickup (1,200 kg)</option>
                  <option value="lorry">5T Lorry (5,000 kg)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-[#14281D]">Departure Date</span>
                <input
                  type="date"
                  min={addDaysIso(1)}
                  required
                  value={newPoolDate}
                  onChange={(e) => setNewPoolDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#14281D]">Departure Window</span>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={newPoolWindow}
                  onChange={(e) => setNewPoolWindow(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-[#DCE3DA] rounded-xl"
                />
              </label>
            </div>

            <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 text-xs flex items-center justify-between">
              <span className="text-[#526058]">
                Est. Total Route Cost ({POOL_VEHICLE_SPECS[newPoolVehicle].capacityKg} kg cap)
              </span>
              <span className="font-mono font-bold text-[#14281D] text-sm">
                {formatPrice(estimatedNewPoolCost)}
              </span>
            </div>

            {formError && <p className="text-xs font-medium text-[#B42318]">{formError}</p>}

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowCreatePoolModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#35473D]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50"
              >
                {submitting ? 'Publishing...' : 'Publish Shared Pool'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
