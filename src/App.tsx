import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ShoppingBag,
  ShoppingCart,
  Search,
  WifiOff,
  SignalLow,
  Plus,
  Sprout,
  MessageSquare,
  ClipboardList,
  Store,
  Download,
  LogIn,
  LogOut,
  CheckCircle2,
  X,
  LifeBuoy,
  Bot,
  Truck,
  Minus,
  MapPin,
  TrendingUp,
  Repeat,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from './firebase';
import {
  BLUEPRINT_LIMITS,
  CENTRAL_HUB_ID,
  PRODUCE_CATEGORIES,
  getStockState,
  isSmallPackListing,
  type CartEntry,
  type ClaimResolution,
  type ClaimStatus,
  type DeliveryMode,
  type DeliveryVehicleType,
  type EscrowStatus,
  type OrderStatus,
  type PackSizeFilter,
  type PaymentMethod,
  type PaymentStatus,
  type ProduceCategory,
  type ProduceListing,
  type ProduceOrder,
  type ProduceUnit,
  type QueuedOfflineOrder,
  type RejectReason,
  type SmsLogEntry,
  type SupportInquiry,
  type SupportTopic,
  type TradeAgreementTier,
  type VarietyBasketPreset,
  type BasketSubscription,
  type HarvestPreOrder,
  type FreightPool,
  type FreightPoolMember,
  type FreightPoolStatus,
  type PoolMemberBusinessType,
  type PoolVehicleType,
  type SubscriptionFrequency,
  type SubscriptionStatus,
  type FarmLedgerEntry,
  type LedgerEntryType,
  type PriceAlert,
  type AlertHubKey,
  type PriceAlertDirection,
  type PriceAlertChannel,
  type HubPriceFeed,
  type FeedHubKey,
  type HubSupplyLevel,
} from './types/marketplace';
import {
  HERO_HARVEST_IMAGE,
  STARTER_LISTINGS,
  VARIETY_BASKETS,
} from './data/starterListings';
import {
  clampSms,
  generateOrderCode,
  parseSmsCommand,
} from './utils/smsParser';
import {
  AGREEMENT_VERSION,
  getAgreementTierForCart,
} from './utils/tradeAgreement';
import {
  computeHandoverPinHash,
  generateHandoverPin,
  saveLocalHandoverPin,
} from './utils/handoverCrypto';
import { useOnlineStatus, usePWAInstall } from './hooks/useNetworkAndPWA';
import { ProduceVisual } from './components/ProduceVisual';
import { CartDrawer } from './components/CartDrawer';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SmsDeskView } from './components/SmsDeskView';
import { OrdersAndChatView } from './components/OrdersAndChatView';
import { SellerDeskView } from './components/SellerDeskView';
import {
  InfoAndSupportView,
  type SupportSectionTab,
} from './components/InfoAndSupportView';
import { SupportChatbot } from './components/SupportChatbot';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { DeliveryReceiptModal } from './components/DeliveryReceiptModal';
import { BrandLogo } from './components/BrandLogo';
import { VarietyBasketsSection } from './components/VarietyBasketsSection';
import { BuyProduceView } from './components/BuyProduceView';
import { MarketDataView } from './components/MarketDataView';
import {
  SubscriptionsAndPoolsView,
  type PlansSectionTab,
} from './components/SubscriptionsAndPoolsView';
import {
  POOL_VEHICLE_SPECS,
  STARTER_FREIGHT_POOLS,
  generateShortCode,
  getNextWeekdayIso,
  type HarvestPreOrderOffer,
  type SubscriptionPlanTemplate,
} from './data/subscriptionsAndPools';
import { buildStarterHubMorningFeeds } from './data/hubMorningFeeds';
import { SITE_CONTACT } from './config/siteContact';
import { useCurrency } from './context/CurrencyContext';
import { useLanguage } from './context/LanguageContext';
import {
  LocationRoutePicker,
  type ComputedRouteInfo,
} from './components/LocationRoutePicker';
import {
  loadSavedPickupLocation,
  loadSavedUserLocation,
  savePickupLocation,
  saveUserLocation,
  type LocationPoint,
} from './utils/mapsQuota';

type ActiveView = 'market' | 'prices' | 'plans' | 'buy' | 'orders' | 'sms' | 'sell' | 'support';

const STORAGE_KEYS = {
  lowBandwidth: 'harvestline_low_bandwidth_v1',
  cachedListings: 'harvestline_cached_listings_v1',
  offlineQueue: 'harvestline_offline_queue_v1',
  localSmsLogs: 'harvestline_sms_logs_v1',
  localInquiries: 'harvestline_local_inquiries_v1',
  cart: 'harvestline_cart_v1',
} as const;

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const { isOnline, isSlowNetwork } = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { currency, setCurrency, formatPrice, formatAltPrice } = useCurrency();
  const { language, setLanguage, t, categoryLabel, stockLabel } = useLanguage();

  const [activeView, setActiveView] = useState<ActiveView>('market');
  const [lowBandwidth, setLowBandwidth] = useState<boolean>(() =>
    readStorageJson<boolean>(STORAGE_KEYS.lowBandwidth, false)
  );
  const [showIOSInstallModal, setShowIOSInstallModal] = useState(false);

  // Google Maps quota safeguard & nationwide From -> To route state
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [pickupLocation, setPickupLocation] = useState<LocationPoint | null>(() =>
    loadSavedPickupLocation()
  );
  const [userLocation, setUserLocation] = useState<LocationPoint | null>(() =>
    loadSavedUserLocation()
  );
  const [plannedRouteInfo, setPlannedRouteInfo] =
    useState<ComputedRouteInfo | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  // Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');

  // Private contact preferences
  const [savedPhone, setSavedPhone] = useState('');
  const [savedLandmark, setSavedLandmark] = useState('');
  const [smsOptIn, setSmsOptIn] = useState(true);

  // Catalog & filter state
  const [liveListings, setLiveListings] = useState<ProduceListing[]>([]);
  const [cachedListings, setCachedListings] = useState<ProduceListing[]>(() =>
    readStorageJson<ProduceListing[]>(STORAGE_KEYS.cachedListings, [])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProduceCategory>('All');
  const [selectedPackSize, setSelectedPackSize] = useState<PackSizeFilter>('all');
  const [selectedProduct, setSelectedProduct] = useState<ProduceListing | null>(null);
  const [starterStockAdjustments, setStarterStockAdjustments] = useState<Record<string, number>>({});

  // Cart & Drawer
  const [cart, setCart] = useState<CartEntry[]>(() =>
    readStorageJson<CartEntry[]>(STORAGE_KEYS.cart, [])
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [expressCheckoutSignal, setExpressCheckoutSignal] = useState(0);

  // Orders & Offline Queue
  const [buyerOrders, setBuyerOrders] = useState<ProduceOrder[]>([]);
  const [farmerOrders, setFarmerOrders] = useState<ProduceOrder[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineOrder[]>(() =>
    readStorageJson<QueuedOfflineOrder[]>(STORAGE_KEYS.offlineQueue, [])
  );
  const [syncingQueue, setSyncingQueue] = useState(false);

  // SMS Desk
  const [smsPrefill, setSmsPrefill] = useState('');
  const [smsLogs, setSmsLogs] = useState<SmsLogEntry[]>(() =>
    readStorageJson<SmsLogEntry[]>(STORAGE_KEYS.localSmsLogs, [])
  );

  // Support Hub & Hybrid Assistant & Quick Order Tracker
  const [supportTab, setSupportTab] = useState<SupportSectionTab>('about');
  const [isAssistantModalOpen, setIsAssistantModalOpen] = useState(false);
  const [isTrackerModalOpen, setIsTrackerModalOpen] = useState(false);
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [quickReceiptOrder, setQuickReceiptOrder] = useState<ProduceOrder | null>(null);
  const [supportInquiries, setSupportInquiries] = useState<SupportInquiry[]>([]);
  const [localInquiries, setLocalInquiries] = useState<SupportInquiry[]>(() =>
    readStorageJson<SupportInquiry[]>(STORAGE_KEYS.localInquiries, [])
  );

  // Subscriptions, Harvest Pre-Orders & Shared Freight Pools
  const [plansTab, setPlansTab] = useState<PlansSectionTab>('recurring');
  const [subscriptions, setSubscriptions] = useState<BasketSubscription[]>([]);
  const [buyerPreOrders, setBuyerPreOrders] = useState<HarvestPreOrder[]>([]);
  const [farmerPreOrders, setFarmerPreOrders] = useState<HarvestPreOrder[]>([]);
  const [liveFreightPools, setLiveFreightPools] = useState<FreightPool[]>([]);
  const [myPoolMemberships, setMyPoolMemberships] = useState<Record<string, FreightPoolMember>>({});

  // Farm Ledger, Price Alerts & Verified Hub Morning Price Feeds
  const [ledgerEntries, setLedgerEntries] = useState<FarmLedgerEntry[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>([]);
  const [liveHubPriceFeeds, setLiveHubPriceFeeds] = useState<HubPriceFeed[]>([]);
  const starterHubFeeds = useMemo(() => buildStarterHubMorningFeeds(), []);

  // Non-blocking feedback banner
  const [toastMessage, setToastMessage] = useState('');

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 4500);
  }, []);

  const handleUserLocationChange = useCallback(
    (point: LocationPoint) => {
      setUserLocation(point);
      saveUserLocation(point);
    },
    []
  );

  const handlePickupLocationChange = useCallback(
    (point: LocationPoint) => {
      setPickupLocation(point);
      savePickupLocation(point);
    },
    []
  );

  // Tier 1/2 Google Maps Platform quota banner listener
  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Sync canonical & OpenGraph URLs dynamically for search engines & link previews
  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    let ogUrlMeta = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrlMeta) {
      ogUrlMeta = document.createElement('meta');
      ogUrlMeta.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlMeta);
    }
    ogUrlMeta.setAttribute('content', canonicalUrl);

    const absoluteImageUrl = `${window.location.origin}/src/assets/images/hero_farm_harvest_1797587906719.jpg`;
    document
      .querySelector<HTMLMetaElement>('meta[property="og:image"]')
      ?.setAttribute('content', absoluteImageUrl);
    document
      .querySelector<HTMLMetaElement>('meta[name="twitter:image"]')
      ?.setAttribute('content', absoluteImageUrl);
  }, []);

  // Persist local preferences & offline state
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.lowBandwidth, JSON.stringify(lowBandwidth));
  }, [lowBandwidth]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.offlineQueue, JSON.stringify(offlineQueue));
  }, [offlineQueue]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.localSmsLogs, JSON.stringify(smsLogs.slice(0, 20)));
  }, [smsLogs]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.localInquiries,
      JSON.stringify(localInquiries.slice(0, 20))
    );
  }, [localInquiries]);

  // Suggest Low-Bandwidth Mode automatically if browser detects 2g / Save-Data
  useEffect(() => {
    if (isSlowNetwork && !lowBandwidth) {
      setLowBandwidth(true);
      showToast('Slow connection detected — Low-Bandwidth Lite Mode enabled.');
    }
  }, [isSlowNetwork, lowBandwidth, showToast]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Ensure public user doc & load private contact prefs on sign-in
  useEffect(() => {
    if (!authReady || !user || !isOnline) return;

    let cancelled = false;
    const ensureProfileAndContact = async () => {
      const userPath = `users/${user.uid}`;
      let userExists = true;
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        userExists = userSnap.exists();
      } catch (error) {
        if (isFirestoreOfflineError(error)) {
          console.warn(
            'Profile sync deferred while Firestore backend is unreachable.'
          );
          return;
        }
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      if (cancelled) return;

      if (!userExists) {
        try {
          await setDoc(doc(db, 'users', user.uid), {
            uid: user.uid,
            displayName: (user.displayName || 'Farm Marketplace Member').slice(
              0,
              BLUEPRINT_LIMITS.maxNameLength
            ),
            district: 'Regional Hub',
            role: 'both',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (isFirestoreOfflineError(error)) {
            console.warn(
              'Profile creation deferred while Firestore backend is unreachable.'
            );
            return;
          }
          handleFirestoreError(error, OperationType.WRITE, userPath);
        }
      }

      if (cancelled) return;

      const contactPath = `users/${user.uid}/private/contact`;
      try {
        const contactSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'contact'));
        if (!cancelled && contactSnap.exists()) {
          const data = contactSnap.data();
          setSavedPhone(String(data.phone || ''));
          setSavedLandmark(String(data.defaultLandmark || ''));
          setSmsOptIn(Boolean(data.smsOptIn ?? true));
        }
      } catch (error) {
        if (isFirestoreOfflineError(error)) {
          console.warn(
            'Private contact sync deferred while Firestore backend is unreachable.'
          );
          return;
        }
        handleFirestoreError(error, OperationType.GET, contactPath);
      }
    };

    void ensureProfileAndContact();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, isOnline]);

  // Live active listings subscription (public catalog)
  useEffect(() => {
    const q = query(
      collection(db, 'listings'),
      where('status', '==', 'active'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: ProduceListing[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            farmerId: String(data.farmerId || ''),
            farmerName: String(data.farmerName || 'Local Farmer'),
            farmName: String(data.farmName || 'Partner Farm'),
            district: String(data.district || 'Rural Hub'),
            shortcode: String(data.shortcode || 'FRM1'),
            title: String(data.title || 'Fresh Produce'),
            description: String(data.description || ''),
            category: data.category as ProduceCategory,
            unit: data.unit as ProduceUnit,
            pricePerUnit: Number(data.pricePerUnit || 1),
            availableQty: Number(data.availableQty || 0),
            minOrderQty: Number(data.minOrderQty || 1),
            harvestLabel: String(data.harvestLabel || 'Fresh Harvest'),
            deliveryModes: String(data.deliveryModes || 'Farm Pickup'),
            aggregationHubId: data.aggregationHubId
              ? String(data.aggregationHubId)
              : undefined,
            aggregationHubName: data.aggregationHubName
              ? String(data.aggregationHubName)
              : undefined,
            pickupPointNote: data.pickupPointNote
              ? String(data.pickupPointNote)
              : undefined,
            imageKey: String(data.imageKey || 'tomatoes'),
            status: data.status === 'paused' ? 'paused' : 'active',
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        });
        items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        setLiveListings(items);
        if (items.length > 0) {
          setCachedListings(items);
          localStorage.setItem(STORAGE_KEYS.cachedListings, JSON.stringify(items));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'listings');
      }
    );

    return unsubscribe;
  }, []);

  // Farmer's own listings (including paused) when signed in
  const [myDbListings, setMyDbListings] = useState<ProduceListing[]>([]);
  useEffect(() => {
    if (!authReady || !user) {
      setMyDbListings([]);
      return;
    }

    const q = query(
      collection(db, 'listings'),
      where('farmerId', '==', user.uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: ProduceListing[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            farmerId: String(data.farmerId || ''),
            farmerName: String(data.farmerName || ''),
            farmName: String(data.farmName || ''),
            district: String(data.district || ''),
            shortcode: String(data.shortcode || ''),
            title: String(data.title || ''),
            description: String(data.description || ''),
            category: data.category as ProduceCategory,
            unit: data.unit as ProduceUnit,
            pricePerUnit: Number(data.pricePerUnit || 1),
            availableQty: Number(data.availableQty || 0),
            minOrderQty: Number(data.minOrderQty || 1),
            harvestLabel: String(data.harvestLabel || ''),
            deliveryModes: String(data.deliveryModes || ''),
            aggregationHubId: data.aggregationHubId
              ? String(data.aggregationHubId)
              : undefined,
            aggregationHubName: data.aggregationHubName
              ? String(data.aggregationHubName)
              : undefined,
            pickupPointNote: data.pickupPointNote
              ? String(data.pickupPointNote)
              : undefined,
            imageKey: String(data.imageKey || 'tomatoes'),
            status: data.status === 'paused' ? 'paused' : 'active',
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        });
        items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        setMyDbListings(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'listings');
      }
    );

    return unsubscribe;
  }, [authReady, user]);

  // Buyer & Farmer orders listeners
  useEffect(() => {
    if (!authReady || !user) {
      setBuyerOrders([]);
      setFarmerOrders([]);
      return;
    }

    const buyerQ = query(
      collection(db, 'orders'),
      where('buyerId', '==', user.uid),
      limit(30)
    );
    const unsubBuyer = onSnapshot(
      buyerQ,
      (snap) => {
        const next: ProduceOrder[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orderCode: String(data.orderCode || ''),
            buyerId: String(data.buyerId || ''),
            buyerName: String(data.buyerName || ''),
            farmerId: String(data.farmerId || ''),
            farmName: String(data.farmName || ''),
            items: Array.isArray(data.items) ? data.items : [],
            summaryText: String(data.summaryText || ''),
            totalAmount: Number(data.totalAmount || 0),
            deliveryMode: data.deliveryMode as DeliveryMode,
            deliveryLandmark: String(data.deliveryLandmark || ''),
            aggregationHubId: data.aggregationHubId
              ? String(data.aggregationHubId)
              : undefined,
            aggregationHubName: data.aggregationHubName
              ? String(data.aggregationHubName)
              : undefined,
            pickupPointNote: data.pickupPointNote
              ? String(data.pickupPointNote)
              : undefined,
            deliveryVehicle: data.deliveryVehicle as DeliveryVehicleType | undefined,
            deliveryDistanceKm:
              typeof data.deliveryDistanceKm === 'number'
                ? data.deliveryDistanceKm
                : undefined,
            deliveryWeightKg:
              typeof data.deliveryWeightKg === 'number'
                ? data.deliveryWeightKg
                : undefined,
            deliveryFee:
              typeof data.deliveryFee === 'number' ? data.deliveryFee : undefined,
            assignedRiderName: data.assignedRiderName
              ? String(data.assignedRiderName)
              : undefined,
            assignedRiderVehiclePlate: data.assignedRiderVehiclePlate
              ? String(data.assignedRiderVehiclePlate)
              : undefined,
            assignedRiderPhone: data.assignedRiderPhone
              ? String(data.assignedRiderPhone)
              : undefined,
            paymentMethod: data.paymentMethod as PaymentMethod,
            paymentStatus: data.paymentStatus as PaymentStatus | undefined,
            escrowStatus: data.escrowStatus as EscrowStatus | undefined,
            mpesaCheckoutRequestId: data.mpesaCheckoutRequestId
              ? String(data.mpesaCheckoutRequestId)
              : undefined,
            paymentReference: data.paymentReference ? String(data.paymentReference) : undefined,
            payerHint: data.payerHint ? String(data.payerHint) : undefined,
            channel: data.channel || 'web',
            status: data.status as OrderStatus,
            deliveryNote: data.deliveryNote ? String(data.deliveryNote) : undefined,
            handoverPinHash: data.handoverPinHash
              ? String(data.handoverPinHash)
              : undefined,
            handoverPinSubmitted: data.handoverPinSubmitted
              ? String(data.handoverPinSubmitted)
              : undefined,
            agreementTier: data.agreementTier as TradeAgreementTier | undefined,
            agreementVersion: data.agreementVersion
              ? String(data.agreementVersion)
              : undefined,
            buyerAgreementAccepted:
              typeof data.buyerAgreementAccepted === 'boolean'
                ? data.buyerAgreementAccepted
                : undefined,
            sellerAgreementAccepted:
              typeof data.sellerAgreementAccepted === 'boolean'
                ? data.sellerAgreementAccepted
                : undefined,
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
            updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
          };
        });
        setBuyerOrders(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    const farmerQ = query(
      collection(db, 'orders'),
      where('farmerId', '==', user.uid),
      limit(30)
    );
    const unsubFarmer = onSnapshot(
      farmerQ,
      (snap) => {
        const next: ProduceOrder[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orderCode: String(data.orderCode || ''),
            buyerId: String(data.buyerId || ''),
            buyerName: String(data.buyerName || ''),
            farmerId: String(data.farmerId || ''),
            farmName: String(data.farmName || ''),
            items: Array.isArray(data.items) ? data.items : [],
            summaryText: String(data.summaryText || ''),
            totalAmount: Number(data.totalAmount || 0),
            deliveryMode: data.deliveryMode as DeliveryMode,
            deliveryLandmark: String(data.deliveryLandmark || ''),
            aggregationHubId: data.aggregationHubId
              ? String(data.aggregationHubId)
              : undefined,
            aggregationHubName: data.aggregationHubName
              ? String(data.aggregationHubName)
              : undefined,
            pickupPointNote: data.pickupPointNote
              ? String(data.pickupPointNote)
              : undefined,
            deliveryVehicle: data.deliveryVehicle as DeliveryVehicleType | undefined,
            deliveryDistanceKm:
              typeof data.deliveryDistanceKm === 'number'
                ? data.deliveryDistanceKm
                : undefined,
            deliveryWeightKg:
              typeof data.deliveryWeightKg === 'number'
                ? data.deliveryWeightKg
                : undefined,
            deliveryFee:
              typeof data.deliveryFee === 'number' ? data.deliveryFee : undefined,
            assignedRiderName: data.assignedRiderName
              ? String(data.assignedRiderName)
              : undefined,
            assignedRiderVehiclePlate: data.assignedRiderVehiclePlate
              ? String(data.assignedRiderVehiclePlate)
              : undefined,
            assignedRiderPhone: data.assignedRiderPhone
              ? String(data.assignedRiderPhone)
              : undefined,
            paymentMethod: data.paymentMethod as PaymentMethod,
            paymentStatus: data.paymentStatus as PaymentStatus | undefined,
            escrowStatus: data.escrowStatus as EscrowStatus | undefined,
            mpesaCheckoutRequestId: data.mpesaCheckoutRequestId
              ? String(data.mpesaCheckoutRequestId)
              : undefined,
            paymentReference: data.paymentReference ? String(data.paymentReference) : undefined,
            payerHint: data.payerHint ? String(data.payerHint) : undefined,
            channel: data.channel || 'web',
            status: data.status as OrderStatus,
            deliveryNote: data.deliveryNote ? String(data.deliveryNote) : undefined,
            handoverPinHash: data.handoverPinHash
              ? String(data.handoverPinHash)
              : undefined,
            handoverPinSubmitted: data.handoverPinSubmitted
              ? String(data.handoverPinSubmitted)
              : undefined,
            agreementTier: data.agreementTier as TradeAgreementTier | undefined,
            agreementVersion: data.agreementVersion
              ? String(data.agreementVersion)
              : undefined,
            buyerAgreementAccepted:
              typeof data.buyerAgreementAccepted === 'boolean'
                ? data.buyerAgreementAccepted
                : undefined,
            sellerAgreementAccepted:
              typeof data.sellerAgreementAccepted === 'boolean'
                ? data.sellerAgreementAccepted
                : undefined,
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
            updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
          };
        });
        setFarmerOrders(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    return () => {
      unsubBuyer();
      unsubFarmer();
    };
  }, [authReady, user]);

  // Load user's SMS logs once when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const loadSmsLogs = async () => {
      try {
        const q = query(
          collection(db, 'smsLogs'),
          where('userId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(20)
        );
        const snap = await getDocs(q);
        const next: SmsLogEntry[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId || ''),
            rawCommand: String(data.rawCommand || ''),
            replyText: String(data.replyText || ''),
            intent: data.intent,
            orderCode: data.orderCode ? String(data.orderCode) : undefined,
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        });
        if (next.length > 0) setSmsLogs(next);
      } catch {
        // Fallback silently to local SMS logs if composite index is still building
      }
    };
    void loadSmsLogs();
  }, [authReady, user]);

  // Subscribe to user's own support inquiries when signed in
  useEffect(() => {
    if (!authReady || !user) {
      setSupportInquiries([]);
      return;
    }

    const q = query(
      collection(db, 'supportInquiries'),
      where('userId', '==', user.uid),
      limit(20)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const next: SupportInquiry[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId || ''),
              senderName: String(data.senderName || ''),
              contactChannel: String(data.contactChannel || ''),
              topic: data.topic as SupportTopic,
              orderCode: data.orderCode ? String(data.orderCode) : undefined,
              message: String(data.message || ''),
              status: (data.status || 'open') as SupportInquiry['status'],
              createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setSupportInquiries(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'supportInquiries');
      }
    );

    return unsubscribe;
  }, [authReady, user]);

  // Recurring Basket Subscriptions (strictly owner-scoped)
  useEffect(() => {
    if (!authReady || !user) {
      setSubscriptions([]);
      return;
    }
    const q = query(
      collection(db, 'subscriptions'),
      where('buyerId', '==', user.uid),
      limit(25)
    );
    return onSnapshot(
      q,
      (snap) => {
        const next: BasketSubscription[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              buyerId: String(data.buyerId || ''),
              buyerName: String(data.buyerName || ''),
              basketId: String(data.basketId || ''),
              basketTitle: String(data.basketTitle || ''),
              summaryText: String(data.summaryText || ''),
              audienceType: data.audienceType as BasketSubscription['audienceType'],
              frequency: data.frequency as SubscriptionFrequency,
              deliveryDay: String(data.deliveryDay || 'Saturday'),
              deliveryWindow: String(data.deliveryWindow || ''),
              deliveryMode: data.deliveryMode as DeliveryMode,
              deliveryLandmark: String(data.deliveryLandmark || ''),
              pricePerCycle: Number(data.pricePerCycle || 0),
              status: data.status as SubscriptionStatus,
              nextDeliveryDate: String(data.nextDeliveryDate || ''),
              paymentMethod: data.paymentMethod as PaymentMethod,
              createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        setSubscriptions(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'subscriptions');
      }
    );
  }, [authReady, user]);

  // Harvest Pre-Orders (buyer + farmer scoped)
  useEffect(() => {
    if (!authReady || !user) {
      setBuyerPreOrders([]);
      setFarmerPreOrders([]);
      return;
    }
    const mapPreOrder = (d: { id: string; data: () => Record<string, any> }): HarvestPreOrder => {
      const data = d.data();
      return {
        id: d.id,
        reservationCode: String(data.reservationCode || ''),
        buyerId: String(data.buyerId || ''),
        buyerName: String(data.buyerName || ''),
        farmerId: String(data.farmerId || ''),
        farmName: String(data.farmName || ''),
        listingId: String(data.listingId || ''),
        produceTitle: String(data.produceTitle || ''),
        unit: data.unit as ProduceUnit,
        reservedQty: Number(data.reservedQty || 1),
        unitPrice: Number(data.unitPrice || 0),
        totalAmount: Number(data.totalAmount || 0),
        targetHarvestDate: String(data.targetHarvestDate || ''),
        deliveryMode: data.deliveryMode as DeliveryMode,
        deliveryLandmark: String(data.deliveryLandmark || ''),
        depositPct: (data.depositPct === 10 || data.depositPct === 30 ? data.depositPct : 20) as 10 | 20 | 30,
        depositAmount: Number(data.depositAmount || 0),
        status: data.status as HarvestPreOrder['status'],
        notes: data.notes ? String(data.notes) : undefined,
        createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
        updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
      };
    };

    const unsubBuyer = onSnapshot(
      query(collection(db, 'preOrders'), where('buyerId', '==', user.uid), limit(25)),
      (snap) => setBuyerPreOrders(snap.docs.map(mapPreOrder)),
      (error) => handleFirestoreError(error, OperationType.LIST, 'preOrders')
    );
    const unsubFarmer = onSnapshot(
      query(collection(db, 'preOrders'), where('farmerId', '==', user.uid), limit(25)),
      (snap) => setFarmerPreOrders(snap.docs.map(mapPreOrder)),
      (error) => handleFirestoreError(error, OperationType.LIST, 'preOrders')
    );

    return () => {
      unsubBuyer();
      unsubFarmer();
    };
  }, [authReady, user]);

  // Shared Freight Pools (public open/locked/dispatched/completed routes)
  useEffect(() => {
    const q = query(
      collection(db, 'freightPools'),
      where('status', 'in', ['open', 'locked', 'dispatched', 'completed']),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => {
        const next: FreightPool[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              poolCode: String(data.poolCode || ''),
              creatorId: String(data.creatorId || ''),
              creatorName: String(data.creatorName || ''),
              originHubId: String(data.originHubId || ''),
              originHubName: String(data.originHubName || ''),
              destinationZone: String(data.destinationZone || ''),
              vehicleType: (data.vehicleType === 'lorry' ? 'lorry' : 'pickup') as PoolVehicleType,
              departureDate: String(data.departureDate || ''),
              departureWindow: String(data.departureWindow || ''),
              capacityKg: Number(data.capacityKg || 1200),
              totalFreightCost: Number(data.totalFreightCost || 0),
              reservedWeightKg: Number(data.reservedWeightKg || 0),
              memberCount: Number(data.memberCount || 0),
              maxMembers: Number(data.maxMembers || 10),
              status: data.status as FreightPoolStatus,
              createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        setLiveFreightPools(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'freightPools');
      }
    );
  }, []);

  // Load current user's own membership docs for visible live freight pools (one-time getDoc per pool)
  useEffect(() => {
    if (!authReady || !user || liveFreightPools.length === 0) {
      setMyPoolMemberships({});
      return;
    }
    let cancelled = false;
    const loadMemberships = async () => {
      const next: Record<string, FreightPoolMember> = {};
      await Promise.all(
        liveFreightPools.slice(0, 20).map(async (pool) => {
          try {
            const snap = await getDoc(
              doc(db, 'freightPools', pool.id, 'members', user.uid)
            );
            if (snap.exists()) {
              const data = snap.data();
              next[pool.id] = {
                id: snap.id,
                poolId: pool.id,
                memberId: String(data.memberId || ''),
                memberName: String(data.memberName || ''),
                businessType: data.businessType as PoolMemberBusinessType,
                dropoffLandmark: String(data.dropoffLandmark || ''),
                pledgedWeightKg: Number(data.pledgedWeightKg || 0),
                produceSummary: String(data.produceSummary || ''),
                estimatedShare: Number(data.estimatedShare || 0),
                createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              };
            }
          } catch {
            // Skip unreadable membership doc safely
          }
        })
      );
      if (!cancelled) setMyPoolMemberships(next);
    };
    void loadMemberships();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, liveFreightPools]);

  const combinedPreOrders = useMemo<HarvestPreOrder[]>(() => {
    const map = new Map<string, HarvestPreOrder>();
    for (const po of [...buyerPreOrders, ...farmerPreOrders]) {
      map.set(po.id, po);
    }
    return Array.from(map.values()).sort(
      (a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)
    );
  }, [buyerPreOrders, farmerPreOrders]);

  const combinedFreightPools = useMemo<FreightPool[]>(() => {
    const liveCodes = new Set(liveFreightPools.map((p) => p.poolCode.toUpperCase()));
    const samples = STARTER_FREIGHT_POOLS.filter(
      (p) => !liveCodes.has(p.poolCode.toUpperCase())
    );
    return [...liveFreightPools, ...samples];
  }, [liveFreightPools]);

  const handleCreateSubscription = async (payload: {
    plan: SubscriptionPlanTemplate;
    frequency: SubscriptionFrequency;
    deliveryDay: string;
    deliveryWindow: string;
    deliveryMode: DeliveryMode;
    deliveryLandmark: string;
    paymentMethod: PaymentMethod;
  }) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'subscriptions'), {
        buyerId: user.uid,
        buyerName: (user.displayName || 'HarvestLine Subscriber').slice(
          0,
          BLUEPRINT_LIMITS.maxNameLength
        ),
        basketId: payload.plan.id,
        basketTitle: payload.plan.title.slice(0, BLUEPRINT_LIMITS.maxTitleLength),
        summaryText: payload.plan.summaryText.slice(0, BLUEPRINT_LIMITS.maxSummaryLength),
        audienceType: payload.plan.audienceType,
        frequency: payload.frequency,
        deliveryDay: payload.deliveryDay,
        deliveryWindow: payload.deliveryWindow.slice(0, 60),
        deliveryMode: payload.deliveryMode,
        deliveryLandmark: payload.deliveryLandmark.slice(0, BLUEPRINT_LIMITS.maxLandmarkLength),
        pricePerCycle: payload.plan.pricePerCycleUsd,
        status: 'active',
        nextDeliveryDate: getNextWeekdayIso(payload.deliveryDay),
        paymentMethod: payload.paymentMethod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Subscribed to ${payload.plan.title} (${payload.frequency}).`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'subscriptions');
    }
  };

  const handleUpdateSubscription = async (
    sub: BasketSubscription,
    updates: {
      status?: SubscriptionStatus;
      frequency?: SubscriptionFrequency;
      deliveryDay?: string;
      nextDeliveryDate?: string;
      deliveryLandmark?: string;
    }
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        ...(updates.status ? { status: updates.status } : {}),
        ...(updates.frequency ? { frequency: updates.frequency } : {}),
        ...(updates.deliveryDay ? { deliveryDay: updates.deliveryDay } : {}),
        ...(updates.nextDeliveryDate ? { nextDeliveryDate: updates.nextDeliveryDate } : {}),
        ...(updates.deliveryLandmark
          ? { deliveryLandmark: updates.deliveryLandmark.slice(0, BLUEPRINT_LIMITS.maxLandmarkLength) }
          : {}),
        updatedAt: serverTimestamp(),
      });
      showToast(`Updated ${sub.basketTitle}${updates.status ? ` (${updates.status})` : ''}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `subscriptions/${sub.id}`);
    }
  };

  const handleCreatePreOrder = async (payload: {
    offer: HarvestPreOrderOffer;
    reservedQty: number;
    depositPct: 10 | 20 | 30;
    deliveryMode: DeliveryMode;
    deliveryLandmark: string;
    notes?: string;
  }) => {
    if (!user) return;
    const totalAmount = Number((payload.offer.unitPriceUsd * payload.reservedQty).toFixed(2));
    const depositAmount = Number(((totalAmount * payload.depositPct) / 100).toFixed(2));
    const reservationCode = generateShortCode('PRE');
    try {
      await addDoc(collection(db, 'preOrders'), {
        reservationCode,
        buyerId: user.uid,
        buyerName: (user.displayName || 'Buyer').slice(0, BLUEPRINT_LIMITS.maxNameLength),
        farmerId: payload.offer.farmerId,
        farmName: payload.offer.farmName.slice(0, BLUEPRINT_LIMITS.maxFarmNameLength),
        listingId: payload.offer.listingId,
        produceTitle: payload.offer.produceTitle.slice(0, BLUEPRINT_LIMITS.maxTitleLength),
        unit: payload.offer.unit,
        reservedQty: payload.reservedQty,
        unitPrice: payload.offer.unitPriceUsd,
        totalAmount,
        targetHarvestDate: payload.offer.estimatedHarvestDate,
        deliveryMode: payload.deliveryMode,
        deliveryLandmark: payload.deliveryLandmark.slice(0, BLUEPRINT_LIMITS.maxLandmarkLength),
        depositPct: payload.depositPct,
        depositAmount,
        status: 'reserved',
        ...(payload.notes ? { notes: payload.notes.slice(0, 200) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Pre-order ${reservationCode} reserved for ${payload.offer.estimatedHarvestDate}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'preOrders');
    }
  };

  const handleUpdatePreOrderStatus = async (
    preOrder: HarvestPreOrder,
    nextStatus: HarvestPreOrder['status'],
    notes?: string
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'preOrders', preOrder.id), {
        status: nextStatus,
        ...(notes !== undefined ? { notes: notes.slice(0, 200) } : {}),
        updatedAt: serverTimestamp(),
      });
      showToast(`Pre-order ${preOrder.reservationCode} updated to ${nextStatus.replace(/_/g, ' ')}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `preOrders/${preOrder.id}`);
    }
  };

  const handleCreateFreightPool = async (payload: {
    originHubId: string;
    originHubName: string;
    destinationZone: string;
    vehicleType: PoolVehicleType;
    departureDate: string;
    departureWindow: string;
    totalFreightCost: number;
  }) => {
    if (!user) return;
    const spec = POOL_VEHICLE_SPECS[payload.vehicleType];
    const poolCode = generateShortCode('POOL');
    try {
      await addDoc(collection(db, 'freightPools'), {
        poolCode,
        creatorId: user.uid,
        creatorName: (user.displayName || 'Pool Organizer').slice(
          0,
          BLUEPRINT_LIMITS.maxNameLength
        ),
        originHubId: payload.originHubId,
        originHubName: payload.originHubName.slice(0, BLUEPRINT_LIMITS.maxHubNameLength),
        destinationZone: payload.destinationZone.slice(0, 80),
        vehicleType: payload.vehicleType,
        departureDate: payload.departureDate,
        departureWindow: payload.departureWindow.slice(0, 60),
        capacityKg: spec.capacityKg,
        totalFreightCost: payload.totalFreightCost,
        reservedWeightKg: 0,
        memberCount: 0,
        maxMembers: spec.maxMembers,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Published shared freight pool ${poolCode}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'freightPools');
    }
  };

  const handleJoinFreightPool = async (
    pool: FreightPool,
    payload: {
      businessType: PoolMemberBusinessType;
      dropoffLandmark: string;
      pledgedWeightKg: number;
      produceSummary: string;
      estimatedShare: number;
    }
  ) => {
    if (!user) return;
    try {
      let targetPoolId = pool.id;
      if (pool.isStarterSample) {
        const promotedRef = doc(collection(db, 'freightPools'));
        await setDoc(promotedRef, {
          poolCode: pool.poolCode,
          creatorId: user.uid,
          creatorName: pool.creatorName.slice(0, BLUEPRINT_LIMITS.maxNameLength),
          originHubId: pool.originHubId,
          originHubName: pool.originHubName.slice(0, BLUEPRINT_LIMITS.maxHubNameLength),
          destinationZone: pool.destinationZone.slice(0, 80),
          vehicleType: pool.vehicleType,
          departureDate: pool.departureDate,
          departureWindow: pool.departureWindow.slice(0, 60),
          capacityKg: pool.capacityKg,
          totalFreightCost: pool.totalFreightCost,
          reservedWeightKg: pool.reservedWeightKg,
          memberCount: pool.memberCount,
          maxMembers: pool.maxMembers,
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        targetPoolId = promotedRef.id;
      }

      const poolRef = doc(db, 'freightPools', targetPoolId);
      const memberRef = doc(db, 'freightPools', targetPoolId, 'members', user.uid);
      const batch = writeBatch(db);
      batch.set(memberRef, {
        memberId: user.uid,
        memberName: (user.displayName || 'Pool Buyer').slice(0, BLUEPRINT_LIMITS.maxNameLength),
        businessType: payload.businessType,
        dropoffLandmark: payload.dropoffLandmark.slice(0, BLUEPRINT_LIMITS.maxLandmarkLength),
        pledgedWeightKg: payload.pledgedWeightKg,
        produceSummary: payload.produceSummary.slice(0, 140),
        estimatedShare: payload.estimatedShare,
        createdAt: serverTimestamp(),
      });
      batch.update(poolRef, {
        reservedWeightKg: pool.reservedWeightKg + payload.pledgedWeightKg,
        memberCount: pool.memberCount + 1,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setMyPoolMemberships((prev) => ({
        ...prev,
        [targetPoolId]: {
          id: user.uid,
          poolId: targetPoolId,
          memberId: user.uid,
          memberName: user.displayName || 'Pool Buyer',
          businessType: payload.businessType,
          dropoffLandmark: payload.dropoffLandmark,
          pledgedWeightKg: payload.pledgedWeightKg,
          produceSummary: payload.produceSummary,
          estimatedShare: payload.estimatedShare,
          createdAtMs: Date.now(),
        },
      }));
      showToast(`Joined ${pool.poolCode} (${payload.pledgedWeightKg} kg reserved).`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `freightPools/${pool.id}`);
    }
  };

  const handleLeaveFreightPool = async (pool: FreightPool, member: FreightPoolMember) => {
    if (!user) return;
    try {
      const poolRef = doc(db, 'freightPools', pool.id);
      const memberRef = doc(db, 'freightPools', pool.id, 'members', user.uid);
      const batch = writeBatch(db);
      batch.delete(memberRef);
      batch.update(poolRef, {
        reservedWeightKg: Math.max(0, pool.reservedWeightKg - member.pledgedWeightKg),
        memberCount: Math.max(0, pool.memberCount - 1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setMyPoolMemberships((prev) => {
        const copy = { ...prev };
        delete copy[pool.id];
        return copy;
      });
      showToast(`Left freight pool ${pool.poolCode}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `freightPools/${pool.id}/members/${user.uid}`);
    }
  };

  const handleUpdateFreightPoolStatus = async (
    pool: FreightPool,
    nextStatus: FreightPoolStatus
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'freightPools', pool.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(`Pool ${pool.poolCode} updated to ${nextStatus}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `freightPools/${pool.id}`);
    }
  };

  // --- Farm Ledger Entries (owner-scoped) ---
  useEffect(() => {
    if (!authReady || !user) {
      setLedgerEntries([]);
      return;
    }
    const q = query(
      collection(db, 'farmLedgerEntries'),
      where('farmerId', '==', user.uid),
      limit(200)
    );
    return onSnapshot(
      q,
      (snap) => {
        const next: FarmLedgerEntry[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              farmerId: String(data.farmerId || ''),
              entryType: (data.entryType || 'input_cost') as LedgerEntryType,
              category: String(data.category || ''),
              description: String(data.description || ''),
              entryDate: String(data.entryDate || ''),
              amountUsd: Number(data.amountUsd || 0),
              weightKg: typeof data.weightKg === 'number' ? data.weightKg : undefined,
              cropName: data.cropName ? String(data.cropName) : undefined,
              orderCode: data.orderCode ? String(data.orderCode) : undefined,
              createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
        setLedgerEntries(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'farmLedgerEntries');
      }
    );
  }, [authReady, user]);

  // --- Target Price Alerts (owner-scoped) ---
  useEffect(() => {
    if (!authReady || !user) {
      setPriceAlerts([]);
      return;
    }
    const q = query(
      collection(db, 'priceAlerts'),
      where('userId', '==', user.uid),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        const next: PriceAlert[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId || ''),
              commodityId: String(data.commodityId || ''),
              commodityName: String(data.commodityName || ''),
              hubKey: (data.hubKey || 'all') as AlertHubKey,
              unit: (data.unit || 'kg') as ProduceUnit,
              direction: (data.direction || 'above') as PriceAlertDirection,
              targetPriceUsd: Number(data.targetPriceUsd || 0),
              channel: (data.channel || 'in_app') as PriceAlertChannel,
              status: (data.status || 'active') as PriceAlert['status'],
              createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        setPriceAlerts(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'priceAlerts');
      }
    );
  }, [authReady, user]);

  // --- Verified Hub Morning Price Feeds (public active list) ---
  useEffect(() => {
    const q = query(
      collection(db, 'hubPriceFeeds'),
      where('status', '==', 'active'),
      limit(60)
    );
    return onSnapshot(
      q,
      (snap) => {
        const next: HubPriceFeed[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              hubKey: (data.hubKey || 'nairobi') as FeedHubKey,
              hubName: String(data.hubName || ''),
              commodityId: String(data.commodityId || ''),
              commodityName: String(data.commodityName || ''),
              unit: (data.unit || 'kg') as ProduceUnit,
              priceDate: String(data.priceDate || ''),
              morningLowUsd: Number(data.morningLowUsd || 0),
              morningMidUsd: Number(data.morningMidUsd || 0),
              morningHighUsd: Number(data.morningHighUsd || 0),
              supplyLevel: (data.supplyLevel || 'Moderate') as HubSupplyLevel,
              clerkId: String(data.clerkId || ''),
              clerkName: String(data.clerkName || ''),
              verified: Boolean(data.verified),
              notes: data.notes ? String(data.notes) : undefined,
              status: (data.status || 'active') as 'active' | 'archived',
              createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              updatedAtMs: data.updatedAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => {
            const dCmp = b.priceDate.localeCompare(a.priceDate);
            if (dCmp !== 0) return dCmp;
            return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
          });
        setLiveHubPriceFeeds(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'hubPriceFeeds');
      }
    );
  }, []);

  const combinedHubPriceFeeds = useMemo<HubPriceFeed[]>(() => {
    return [...liveHubPriceFeeds, ...starterHubFeeds];
  }, [liveHubPriceFeeds, starterHubFeeds]);

  const handleAddLedgerEntry = async (payload: {
    entryType: LedgerEntryType;
    category: string;
    description: string;
    entryDate: string;
    amountUsd: number;
    weightKg?: number;
    cropName?: string;
    orderCode?: string;
  }) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'farmLedgerEntries'), {
        farmerId: user.uid,
        entryType: payload.entryType,
        category: payload.category.slice(0, 60),
        description: payload.description.slice(0, 180),
        entryDate: payload.entryDate,
        amountUsd: payload.amountUsd,
        ...(typeof payload.weightKg === 'number' ? { weightKg: payload.weightKg } : {}),
        ...(payload.cropName ? { cropName: payload.cropName.slice(0, 80) } : {}),
        ...(payload.orderCode ? { orderCode: payload.orderCode.slice(0, 24) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'farmLedgerEntries');
      throw error;
    }
  };

  const handleDeleteLedgerEntry = async (entryId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'farmLedgerEntries', entryId));
      showToast('Ledger entry removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `farmLedgerEntries/${entryId}`);
    }
  };

  const handleCreatePriceAlert = async (payload: {
    commodityId: string;
    commodityName: string;
    hubKey: AlertHubKey;
    unit: ProduceUnit;
    direction: PriceAlertDirection;
    targetPriceUsd: number;
    channel: PriceAlertChannel;
  }) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'priceAlerts'), {
        userId: user.uid,
        commodityId: payload.commodityId,
        commodityName: payload.commodityName.slice(0, 80),
        hubKey: payload.hubKey,
        unit: payload.unit,
        direction: payload.direction,
        targetPriceUsd: payload.targetPriceUsd,
        channel: payload.channel,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'priceAlerts');
      throw error;
    }
  };

  const handleTogglePriceAlert = async (
    alert: PriceAlert,
    nextStatus: 'active' | 'paused'
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'priceAlerts', alert.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(`Alert for ${alert.commodityName} ${nextStatus}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `priceAlerts/${alert.id}`);
    }
  };

  const handleDeletePriceAlert = async (alertId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'priceAlerts', alertId));
      showToast('Price alert deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `priceAlerts/${alertId}`);
    }
  };

  const handlePostHubPriceFeed = async (payload: {
    hubKey: FeedHubKey;
    hubName: string;
    commodityId: string;
    commodityName: string;
    unit: ProduceUnit;
    morningLowUsd: number;
    morningMidUsd: number;
    morningHighUsd: number;
    supplyLevel: HubSupplyLevel;
    notes?: string;
  }) => {
    if (!user) return;
    const isVerifiedHubAdmin =
      user.emailVerified === true &&
      user.email?.toLowerCase() === 'atangacrisantos@gmail.com';
    try {
      await addDoc(collection(db, 'hubPriceFeeds'), {
        hubKey: payload.hubKey,
        hubName: payload.hubName.slice(0, 80),
        commodityId: payload.commodityId,
        commodityName: payload.commodityName.slice(0, 80),
        unit: payload.unit,
        priceDate: new Date().toISOString().slice(0, 10),
        morningLowUsd: payload.morningLowUsd,
        morningMidUsd: payload.morningMidUsd,
        morningHighUsd: payload.morningHighUsd,
        supplyLevel: payload.supplyLevel,
        clerkId: user.uid,
        clerkName: (user.displayName || 'Hub Clerk').slice(0, 80),
        verified: isVerifiedHubAdmin,
        ...(payload.notes ? { notes: payload.notes.slice(0, 180) } : {}),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'hubPriceFeeds');
      throw error;
    }
  };

  // Effective catalog: live Firestore listings -> cached listings -> starter catalog,
  // merged with the signed-in farmer's active listings so new harvests always show immediately
  // and sorted newest-first so freshly published items appear at the top.
  const activeCatalog = useMemo<ProduceListing[]>(() => {
    const adjustedStarter = STARTER_LISTINGS.map((item) => ({
      ...item,
      availableQty: Math.max(
        0,
        item.availableQty - (starterStockAdjustments[item.id] || 0)
      ),
    }));
    const rawBase =
      liveListings.length > 0
        ? liveListings
        : cachedListings.length > 0
          ? cachedListings
          : adjustedStarter;

    const byId = new Map<string, ProduceListing>();
    for (const item of rawBase) {
      byId.set(item.id, item);
    }
    for (const mine of myDbListings) {
      if (mine.status === 'active') {
        byId.set(mine.id, mine);
      }
    }
    const mergedBase = Array.from(byId.values());

    if (rawBase === adjustedStarter && myDbListings.length === 0) {
      return mergedBase;
    }

    const existingCodes = new Set(mergedBase.map((l) => l.shortcode.toUpperCase()));
    const missingHubPacks = adjustedStarter.filter(
      (item) =>
        (item.farmerId === CENTRAL_HUB_ID ||
          item.farmerId === 'starter_farm_kisumu_fish') &&
        !existingCodes.has(item.shortcode.toUpperCase())
    );
    return [...mergedBase, ...missingHubPacks].sort(
      (a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)
    );
  }, [liveListings, myDbListings, cachedListings, starterStockAdjustments]);

  // Combined deduplicated orders (Firestore + queued offline)
  const allOrders = useMemo<ProduceOrder[]>(() => {
    const map = new Map<string, ProduceOrder>();
    for (const o of [...buyerOrders, ...farmerOrders]) {
      map.set(o.id, o);
    }
    const queuedAsOrders: ProduceOrder[] = offlineQueue.map((q) => ({
      id: q.localId,
      orderCode: 'QUEUED',
      buyerId: user?.uid || 'offline_local',
      buyerName: q.buyerName,
      farmerId: q.farmerId,
      farmName: q.farmName,
      items: q.items,
      summaryText: q.summaryText,
      totalAmount: q.totalAmount,
      deliveryMode: q.deliveryMode,
      deliveryLandmark: q.deliveryLandmark,
      aggregationHubId: q.aggregationHubId,
      aggregationHubName: q.aggregationHubName,
      pickupPointNote: q.pickupPointNote,
      deliveryVehicle: q.deliveryVehicle,
      deliveryDistanceKm: q.deliveryDistanceKm,
      deliveryWeightKg: q.deliveryWeightKg,
      deliveryFee: q.deliveryFee,
      assignedRiderName: q.assignedRiderName,
      assignedRiderVehiclePlate: q.assignedRiderVehiclePlate,
      assignedRiderPhone: q.assignedRiderPhone,
      paymentMethod: q.paymentMethod,
      paymentStatus: q.paymentStatus,
      escrowStatus: q.escrowStatus,
      mpesaCheckoutRequestId: q.mpesaCheckoutRequestId,
      paymentReference: q.paymentReference,
      payerHint: q.payerHint,
      channel: q.channel,
      status: 'pending',
      agreementTier: q.agreementTier,
      agreementVersion: q.agreementVersion,
      buyerAgreementAccepted: q.buyerAgreementAccepted,
      createdAtMs: q.createdAtMs,
      isOfflineQueued: true,
    }));
    const merged = [...queuedAsOrders, ...Array.from(map.values())];
    return merged.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [buyerOrders, farmerOrders, offlineQueue, user?.uid]);

  const filteredCatalog = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return activeCatalog.filter((item) => {
      const catMatch =
        selectedCategory === 'All' || item.category === selectedCategory;
      if (!catMatch) return false;
      const smallPack = isSmallPackListing(item);
      if (selectedPackSize === 'small_pack' && !smallPack) return false;
      if (selectedPackSize === 'bulk' && smallPack) return false;
      if (!term) return true;
      return (
        item.title.toLowerCase().includes(term) ||
        item.district.toLowerCase().includes(term) ||
        item.farmName.toLowerCase().includes(term) ||
        item.shortcode.toLowerCase().includes(term)
      );
    });
  }, [activeCatalog, searchQuery, selectedCategory, selectedPackSize]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in. Your orders and listings are synced.');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Sign-in could not be completed.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Signed out.');
  };

  const handleAddToCart = (listing: ProduceListing, quantity: number) => {
    if (listing.availableQty <= 0 || listing.availableQty < listing.minOrderQty) {
      showToast(`${listing.title} is currently out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.listing.id === listing.id);
      if (existing) {
        return prev.map((c) =>
          c.listing.id === listing.id
            ? {
                ...c,
                quantity: Math.min(listing.availableQty, c.quantity + quantity),
              }
            : c
        );
      }
      return [...prev, { listing, quantity: Math.min(listing.availableQty, quantity) }];
    });
    showToast(`Added ${quantity} ${listing.unit} of ${listing.title} to cart.`);
  };

  const handleOrderNow = (listing: ProduceListing, quantity: number) => {
    if (listing.availableQty <= 0 || listing.availableQty < listing.minOrderQty) {
      showToast(`${listing.title} is currently out of stock.`);
      return;
    }
    handleAddToCart(listing, quantity);
    setExpressCheckoutSignal((n) => n + 1);
    setIsCartOpen(true);
  };

  const handleAddBasket = (basket: VarietyBasketPreset, openCheckout: boolean) => {
    const additions: CartEntry[] = [];
    for (const ref of basket.items) {
      const listing = activeCatalog.find((l) => l.id === ref.listingId);
      if (listing && listing.availableQty >= ref.quantity) {
        additions.push({ listing, quantity: ref.quantity });
      }
    }
    if (additions.length === 0) {
      showToast(`Items in ${basket.title} are currently out of stock.`);
      return;
    }
    setCart((prev) => {
      const next = [...prev];
      for (const add of additions) {
        const idx = next.findIndex((c) => c.listing.id === add.listing.id);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: Math.min(
              add.listing.availableQty,
              next[idx].quantity + add.quantity
            ),
          };
        } else {
          next.push(add);
        }
      }
      return next;
    });
    if (openCheckout) {
      setExpressCheckoutSignal((n) => n + 1);
      setIsCartOpen(true);
    } else {
      showToast(
        `Added ${basket.title} (${additions.length} Hub small-pack items) to cart.`
      );
    }
  };

  const handleUpdateCartQty = (listingId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.listing.id !== listingId));
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.listing.id === listingId ? { ...c, quantity: nextQty } : c
      )
    );
  };

  const handleRemoveCartItem = (listingId: string) => {
    setCart((prev) => prev.filter((c) => c.listing.id !== listingId));
  };

  const handleReorderPastOrder = (order: ProduceOrder) => {
    const additions: CartEntry[] = [];
    for (const item of order.items) {
      const listing = activeCatalog.find((l) => l.id === item.listingId);
      if (listing && listing.availableQty >= listing.minOrderQty) {
        additions.push({
          listing,
          quantity: Math.min(listing.availableQty, Math.max(listing.minOrderQty, item.quantity)),
        });
      }
    }
    if (additions.length === 0) {
      showToast(`Items from order ${order.orderCode} are currently out of stock.`);
      return;
    }
    setCart((prev) => {
      const next = [...prev];
      for (const add of additions) {
        const idx = next.findIndex((c) => c.listing.id === add.listing.id);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: Math.min(add.listing.availableQty, next[idx].quantity + add.quantity),
          };
        } else {
          next.push(add);
        }
      }
      return next;
    });
    const skippedCount = order.items.length - additions.length;
    showToast(
      skippedCount > 0
        ? `Added ${additions.length} available item(s) from ${order.orderCode} (${skippedCount} unavailable).`
        : `Added ${additions.length} item(s) from ${order.orderCode} back to cart.`
    );
  };

  const applyStarterStockDeductions = (entries: CartEntry[]) => {
    for (const entry of entries) {
      if (entry.listing.isStarterFallback) {
        setStarterStockAdjustments((prev) => ({
          ...prev,
          [entry.listing.id]: (prev[entry.listing.id] || 0) + entry.quantity,
        }));
      }
    }
  };

  const persistSingleOrder = async (payload: {
    buyerId: string;
    buyerName: string;
    farmerId: string;
    farmName: string;
    items: CartEntry[];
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
    paymentStatus: PaymentStatus;
    paymentReference?: string;
    payerHint?: string;
    channel: 'web' | 'sms' | 'offline_sync';
    agreementTier?: TradeAgreementTier;
    agreementVersion?: string;
    buyerAgreementAccepted?: boolean;
  }): Promise<string> => {
    const orderCode = generateOrderCode();
    const handoverPin = generateHandoverPin();
    const handoverPinHash = await computeHandoverPinHash(handoverPin, orderCode);
    const boundedItems = payload.items.slice(0, BLUEPRINT_LIMITS.maxOrderItems).map((c) => {
      const cleanTitle = c.listing.title.trim().slice(0, BLUEPRINT_LIMITS.maxTitleLength);
      return {
        listingId: c.listing.id,
        title: cleanTitle.length >= 2 ? cleanTitle : 'Produce Item',
        unit: c.listing.unit,
        quantity: Math.max(1, Math.min(100000, Number.isFinite(c.quantity) ? c.quantity : 1)),
        unitPrice:
          Number.isFinite(c.listing.pricePerUnit) && c.listing.pricePerUnit > 0
            ? c.listing.pricePerUnit
            : 0.01,
      };
    });
    if (boundedItems.length === 0) {
      throw new Error('Your cart is empty. Add at least one item before checking out.');
    }
    const itemsSubtotal = boundedItems.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    const riderFee =
      typeof payload.deliveryFee === 'number' &&
      Number.isFinite(payload.deliveryFee) &&
      payload.deliveryFee > 0
        ? Math.min(1000000, Number(payload.deliveryFee.toFixed(2)))
        : 0;
    const totalAmount = Number((itemsSubtotal + riderFee).toFixed(2));
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      throw new Error('Order total must be greater than zero. Check item quantities and try again.');
    }
    const summaryText = boundedItems
      .map((i) => `${i.quantity} ${i.unit} ${i.title}`)
      .join(', ')
      .slice(0, BLUEPRINT_LIMITS.maxSummaryLength);
    const safeBuyerName =
      (payload.buyerName || 'Marketplace Buyer')
        .trim()
        .slice(0, BLUEPRINT_LIMITS.maxNameLength) || 'Marketplace Buyer';
    const safeFarmName = (payload.farmName || 'Direct Farm')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.maxFarmNameLength);
    const safeLandmark = payload.deliveryLandmark
      .trim()
      .slice(0, BLUEPRINT_LIMITS.maxLandmarkLength);
    if (safeLandmark.length < 2) {
      throw new Error('Enter a valid delivery landmark or street address (at least 2 characters).');
    }

    const orderDocData = {
      orderCode,
      buyerId: payload.buyerId,
      buyerName: safeBuyerName,
      farmerId: payload.farmerId,
      farmName: safeFarmName.length >= 2 ? safeFarmName : 'Direct Farm',
      items: boundedItems,
      summaryText: summaryText.length >= 3 ? summaryText : `${boundedItems.length} item order`,
      totalAmount,
      deliveryMode: payload.deliveryMode,
      deliveryLandmark: safeLandmark,
      ...(payload.aggregationHubId &&
      BLUEPRINT_LIMITS.idPattern.test(payload.aggregationHubId)
        ? {
            aggregationHubId: payload.aggregationHubId.slice(
              0,
              BLUEPRINT_LIMITS.maxHubIdLength
            ),
          }
        : {}),
      ...(payload.aggregationHubName && payload.aggregationHubName.trim().length >= 2
        ? {
            aggregationHubName: payload.aggregationHubName
              .trim()
              .slice(0, BLUEPRINT_LIMITS.maxHubNameLength),
          }
        : {}),
      ...(payload.pickupPointNote && payload.pickupPointNote.trim()
        ? {
            pickupPointNote: payload.pickupPointNote
              .trim()
              .slice(0, BLUEPRINT_LIMITS.maxPickupPointNoteLength),
          }
        : {}),
      ...(payload.deliveryVehicle ? { deliveryVehicle: payload.deliveryVehicle } : {}),
      ...(typeof payload.deliveryDistanceKm === 'number' &&
      Number.isFinite(payload.deliveryDistanceKm) &&
      payload.deliveryDistanceKm >= 0 &&
      payload.deliveryDistanceKm <= 5000
        ? { deliveryDistanceKm: Number(payload.deliveryDistanceKm.toFixed(1)) }
        : {}),
      ...(typeof payload.deliveryWeightKg === 'number' &&
      Number.isFinite(payload.deliveryWeightKg) &&
      payload.deliveryWeightKg >= 0 &&
      payload.deliveryWeightKg <= 100000
        ? { deliveryWeightKg: Number(payload.deliveryWeightKg.toFixed(1)) }
        : {}),
      ...(riderFee > 0 ? { deliveryFee: riderFee } : {}),
      ...(payload.assignedRiderName && payload.assignedRiderName.trim()
        ? { assignedRiderName: payload.assignedRiderName.trim().slice(0, 80) }
        : {}),
      ...(payload.assignedRiderVehiclePlate && payload.assignedRiderVehiclePlate.trim()
        ? {
            assignedRiderVehiclePlate: payload.assignedRiderVehiclePlate
              .trim()
              .slice(0, 24),
          }
        : {}),
      ...(payload.assignedRiderPhone &&
      BLUEPRINT_LIMITS.phonePattern.test(payload.assignedRiderPhone.trim())
        ? { assignedRiderPhone: payload.assignedRiderPhone.trim().slice(0, 24) }
        : {}),
      paymentMethod: payload.paymentMethod,
      paymentStatus: payload.paymentStatus,
      ...(payload.paymentReference && payload.paymentReference.trim()
        ? {
            paymentReference: payload.paymentReference
              .trim()
              .slice(0, BLUEPRINT_LIMITS.maxPaymentRefLength),
          }
        : {}),
      ...(payload.payerHint && payload.payerHint.trim()
        ? { payerHint: payload.payerHint.trim().slice(0, BLUEPRINT_LIMITS.maxPayerHintLength) }
        : {}),
      channel: payload.channel,
      status: 'pending' as const,
      handoverPinHash,
      agreementTier:
        payload.agreementTier || getAgreementTierForCart(payload.items),
      agreementVersion: payload.agreementVersion || AGREEMENT_VERSION,
      buyerAgreementAccepted: payload.buyerAgreementAccepted ?? true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const secretDocData = {
      buyerId: payload.buyerId,
      pin: handoverPin,
      createdAt: serverTimestamp(),
    };

    try {
      const orderRef = doc(collection(db, 'orders'));
      const secretRef = doc(db, 'orders', orderRef.id, 'buyerSecrets', 'pin');
      const batch = writeBatch(db);
      batch.set(orderRef, orderDocData);
      batch.set(secretRef, secretDocData);

      const stockUpdates: Array<{ listingId: string; nextQty: number }> = [];
      for (const entry of payload.items) {
        if (entry.listing.isStarterFallback) continue;
        if (!BLUEPRINT_LIMITS.idPattern.test(entry.listing.id)) continue;
        const listingRef = doc(db, 'listings', entry.listing.id);
        let liveQty = entry.listing.availableQty;
        let canUpdateStock = liveQty > 0;
        try {
          const listingSnap = await getDoc(listingRef);
          if (!listingSnap.exists()) {
            canUpdateStock = false;
          } else {
            const liveData = listingSnap.data();
            if (liveData.status !== 'active') {
              throw new Error(
                `"${entry.listing.title}" is no longer active. Remove it from your cart and try again.`
              );
            }
            if (
              typeof liveData.availableQty === 'number' &&
              Number.isFinite(liveData.availableQty)
            ) {
              liveQty = liveData.availableQty;
              canUpdateStock = liveQty > 0;
            }
          }
        } catch (stockErr) {
          if (stockErr instanceof Error && stockErr.message.includes('no longer active')) {
            throw stockErr;
          }
          canUpdateStock = entry.listing.availableQty > 0;
        }
        if (canUpdateStock) {
          const nextQty = Math.max(0, liveQty - entry.quantity);
          if (nextQty < liveQty) {
            stockUpdates.push({ listingId: entry.listing.id, nextQty });
            batch.update(listingRef, {
              availableQty: nextQty,
              lastOrderId: orderRef.id,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      try {
        await batch.commit();
      } catch (batchErr) {
        const msg =
          batchErr instanceof Error ? batchErr.message.toLowerCase() : String(batchErr).toLowerCase();
        if (stockUpdates.length > 0 && msg.includes('insufficient permissions')) {
          console.warn(
            'Order+listing batch denied; retrying order+buyerSecret without legacy listing stock update:',
            stockUpdates.map((u) => u.listingId)
          );
          const fallbackOrderRef = doc(collection(db, 'orders'));
          const fallbackSecretRef = doc(
            db,
            'orders',
            fallbackOrderRef.id,
            'buyerSecrets',
            'pin'
          );
          const fallbackBatch = writeBatch(db);
          fallbackBatch.set(fallbackOrderRef, orderDocData);
          fallbackBatch.set(fallbackSecretRef, secretDocData);
          try {
            await fallbackBatch.commit();
          } catch (orderOnlyErr) {
            handleFirestoreError(
              orderOnlyErr,
              OperationType.CREATE,
              'orders / buyerSecrets'
            );
          }
        } else {
          throw batchErr;
        }
      }

      saveLocalHandoverPin(orderCode, handoverPin);
      applyStarterStockDeductions(payload.items);
      return orderCode;
    } catch (error) {
      if (error instanceof Error && error.message.includes('no longer active')) {
        throw error;
      }
      if (error instanceof Error && error.message.includes('"operationType"')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.CREATE, 'orders');
    }
  };

  const handleSubmitCartOrder = async (payload: {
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
  }) => {
    const grouped = new Map<string, CartEntry[]>();
    for (const entry of cart) {
      const list = grouped.get(entry.listing.farmerId) || [];
      list.push(entry);
      grouped.set(entry.listing.farmerId, list);
    }

    const paymentStatus: PaymentStatus =
      payload.paymentMethod === 'Cash on Delivery'
        ? 'cod_due'
        : payload.paymentReference
          ? 'receipt_submitted'
          : 'awaiting_payment';

    if (payload.paymentReference) {
      const normalizedRef = payload.paymentReference.trim().toUpperCase();
      const duplicateOrder = allOrders.find(
        (o) => o.paymentReference?.trim().toUpperCase() === normalizedRef
      );
      if (duplicateOrder) {
        const msg = `Payment reference ${normalizedRef} is already linked to order ${duplicateOrder.orderCode}. Enter a different receipt code or leave it blank to pay after checkout.`;
        showToast(msg);
        throw new Error(msg);
      }
    }

    const groupEntries = Array.from(grouped.entries());
    const perOrderFee =
      typeof payload.deliveryFee === 'number' && payload.deliveryFee > 0
        ? Number((payload.deliveryFee / groupEntries.length).toFixed(2))
        : 0;

    if (!isOnline || !user) {
      const queued: QueuedOfflineOrder[] = [];
      for (const [farmerId, entries] of groupEntries) {
        const itemsTotal = entries.reduce(
          (s, c) => s + c.quantity * c.listing.pricePerUnit,
          0
        );
        const total = Number((itemsTotal + perOrderFee).toFixed(2));
        queued.push({
          localId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          createdAtMs: Date.now(),
          channel: 'offline_sync',
          listingId: entries[0].listing.id,
          farmerId,
          farmName: entries[0].listing.farmName,
          items: entries.slice(0, 10).map((c) => ({
            listingId: c.listing.id,
            title: c.listing.title,
            unit: c.listing.unit,
            quantity: c.quantity,
            unitPrice: c.listing.pricePerUnit,
          })),
          summaryText: entries
            .map((i) => `${i.quantity} ${i.listing.unit} ${i.listing.title}`)
            .join(', ')
            .slice(0, 180),
          totalAmount: total,
          deliveryMode: payload.deliveryMode,
          deliveryLandmark: payload.deliveryLandmark,
          aggregationHubId: payload.aggregationHubId,
          aggregationHubName: payload.aggregationHubName,
          pickupPointNote: payload.pickupPointNote,
          deliveryVehicle: payload.deliveryVehicle,
          deliveryDistanceKm: payload.deliveryDistanceKm,
          deliveryWeightKg: payload.deliveryWeightKg,
          deliveryFee: perOrderFee > 0 ? perOrderFee : undefined,
          assignedRiderName: payload.assignedRiderName,
          assignedRiderVehiclePlate: payload.assignedRiderVehiclePlate,
          assignedRiderPhone: payload.assignedRiderPhone,
          paymentMethod: payload.paymentMethod,
          paymentStatus,
          paymentReference: payload.paymentReference,
          payerHint: payload.payerHint,
          buyerName: payload.buyerName,
          handoverPin: generateHandoverPin(),
          agreementTier: payload.agreementTier,
          agreementVersion: payload.agreementVersion,
          buyerAgreementAccepted: payload.buyerAgreementAccepted,
        });
      }
      setOfflineQueue((prev) => [...queued, ...prev]);
      setCart([]);
      setActiveView('sms');
      showToast('Saved to Offline Outbox. Sync when signal returns.');
      return;
    }

    const codes: string[] = [];
    for (const [farmerId, entries] of groupEntries) {
      const code = await persistSingleOrder({
        buyerId: user.uid,
        buyerName: payload.buyerName,
        farmerId,
        farmName: entries[0].listing.farmName,
        items: entries,
        deliveryMode: payload.deliveryMode,
        deliveryLandmark: payload.deliveryLandmark,
        aggregationHubId: payload.aggregationHubId,
        aggregationHubName: payload.aggregationHubName,
        pickupPointNote: payload.pickupPointNote,
        deliveryVehicle: payload.deliveryVehicle,
        deliveryDistanceKm: payload.deliveryDistanceKm,
        deliveryWeightKg: payload.deliveryWeightKg,
        deliveryFee: perOrderFee > 0 ? perOrderFee : undefined,
        assignedRiderName: payload.assignedRiderName,
        assignedRiderVehiclePlate: payload.assignedRiderVehiclePlate,
        assignedRiderPhone: payload.assignedRiderPhone,
        paymentMethod: payload.paymentMethod,
        paymentStatus,
        paymentReference: payload.paymentReference,
        payerHint: payload.payerHint,
        channel: 'web',
        agreementTier: payload.agreementTier,
        agreementVersion: payload.agreementVersion,
        buyerAgreementAccepted: payload.buyerAgreementAccepted,
      });
      codes.push(code);
    }

    setCart([]);
    setActiveView('orders');
    if (payload.paymentMethod === 'M-Pesa' || payload.paymentMethod === 'Airtel Money') {
      showToast(
        `Order ${codes.join(', ')} created. Complete ${payload.paymentMethod} payment or enter receipt code in Orders.`
      );
    } else {
      showToast(`Order ${codes.join(', ')} confirmed with farmer.`);
    }
  };

  const handleSyncOfflineQueue = useCallback(async () => {
    if (!isOnline || !user || offlineQueue.length === 0 || syncingQueue) return;
    setSyncingQueue(true);
    try {
      const remaining: QueuedOfflineOrder[] = [];
      let syncedCount = 0;

      for (const item of offlineQueue) {
        try {
          const orderCode = generateOrderCode();
          const handoverPin = item.handoverPin || generateHandoverPin();
          const handoverPinHash = await computeHandoverPinHash(handoverPin, orderCode);
          const batch = writeBatch(db);
          const orderRef = doc(collection(db, 'orders'));
          const secretRef = doc(db, 'orders', orderRef.id, 'buyerSecrets', 'pin');

          batch.set(orderRef, {
            orderCode,
            buyerId: user.uid,
            buyerName: (item.buyerName || user.displayName || 'Buyer').slice(
              0,
              BLUEPRINT_LIMITS.maxNameLength
            ),
            farmerId: item.farmerId,
            farmName: item.farmName.slice(0, BLUEPRINT_LIMITS.maxFarmNameLength),
            items: item.items.slice(0, BLUEPRINT_LIMITS.maxOrderItems),
            summaryText: item.summaryText.slice(0, BLUEPRINT_LIMITS.maxSummaryLength),
            totalAmount: item.totalAmount,
            deliveryMode: item.deliveryMode,
            deliveryLandmark: item.deliveryLandmark.slice(
              0,
              BLUEPRINT_LIMITS.maxLandmarkLength
            ),
            ...(item.aggregationHubId &&
            BLUEPRINT_LIMITS.idPattern.test(item.aggregationHubId)
              ? {
                  aggregationHubId: item.aggregationHubId.slice(
                    0,
                    BLUEPRINT_LIMITS.maxHubIdLength
                  ),
                }
              : {}),
            ...(item.aggregationHubName
              ? {
                  aggregationHubName: item.aggregationHubName.slice(
                    0,
                    BLUEPRINT_LIMITS.maxHubNameLength
                  ),
                }
              : {}),
            ...(item.pickupPointNote
              ? {
                  pickupPointNote: item.pickupPointNote.slice(
                    0,
                    BLUEPRINT_LIMITS.maxPickupPointNoteLength
                  ),
                }
              : {}),
            ...(item.deliveryVehicle ? { deliveryVehicle: item.deliveryVehicle } : {}),
            ...(typeof item.deliveryDistanceKm === 'number'
              ? { deliveryDistanceKm: item.deliveryDistanceKm }
              : {}),
            ...(typeof item.deliveryWeightKg === 'number'
              ? { deliveryWeightKg: item.deliveryWeightKg }
              : {}),
            ...(typeof item.deliveryFee === 'number' && item.deliveryFee > 0
              ? { deliveryFee: item.deliveryFee }
              : {}),
            ...(item.assignedRiderName
              ? { assignedRiderName: item.assignedRiderName.slice(0, 80) }
              : {}),
            ...(item.assignedRiderVehiclePlate
              ? { assignedRiderVehiclePlate: item.assignedRiderVehiclePlate.slice(0, 24) }
              : {}),
            ...(item.assignedRiderPhone &&
            BLUEPRINT_LIMITS.phonePattern.test(item.assignedRiderPhone)
              ? { assignedRiderPhone: item.assignedRiderPhone.slice(0, 24) }
              : {}),
            paymentMethod: item.paymentMethod,
            paymentStatus:
              item.paymentStatus ||
              (item.paymentMethod === 'Cash on Delivery' ? 'cod_due' : 'awaiting_payment'),
            ...(item.paymentReference ? { paymentReference: item.paymentReference } : {}),
            ...(item.payerHint ? { payerHint: item.payerHint } : {}),
            channel: item.channel,
            status: 'pending',
            handoverPinHash,
            agreementTier: item.agreementTier || 'standard',
            agreementVersion: item.agreementVersion || AGREEMENT_VERSION,
            buyerAgreementAccepted: item.buyerAgreementAccepted ?? true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(secretRef, {
            buyerId: user.uid,
            pin: handoverPin,
            createdAt: serverTimestamp(),
          });
          await batch.commit();
          saveLocalHandoverPin(orderCode, handoverPin);
          syncedCount += 1;
        } catch {
          remaining.push(item);
        }
      }

      setOfflineQueue(remaining);
      if (syncedCount > 0) {
        showToast(`Synced ${syncedCount} offline ${syncedCount === 1 ? 'order' : 'orders'} to farm ledger.`);
      }
    } finally {
      setSyncingQueue(false);
    }
  }, [isOnline, user, offlineQueue, syncingQueue, showToast]);

  // Auto-sync offline queue when connectivity and auth become ready
  useEffect(() => {
    if (isOnline && authReady && user && offlineQueue.length > 0 && !syncingQueue) {
      void handleSyncOfflineQueue();
    }
  }, [isOnline, authReady, user, offlineQueue.length, syncingQueue, handleSyncOfflineQueue]);

  const handleRunSmsCommand = async (rawCommand: string): Promise<string> => {
    const parsed = parseSmsCommand(rawCommand, activeCatalog, allOrders, currency);
    let reply = '';
    let orderCode: string | undefined;

    if (parsed.intent === 'ORDER') {
      if (isOnline && user) {
        orderCode = await persistSingleOrder({
          buyerId: user.uid,
          buyerName: user.displayName || 'SMS Buyer',
          farmerId: parsed.listing.farmerId,
          farmName: parsed.listing.farmName,
          items: [{ listing: parsed.listing, quantity: parsed.quantity }],
          deliveryMode: parsed.deliveryMode,
          deliveryLandmark: parsed.landmark,
          paymentMethod: 'Cash on Delivery',
          paymentStatus: 'cod_due',
          channel: 'sms',
        });
        reply = clampSms(
          `CONFIRMED ${orderCode}: ${parsed.quantity} ${parsed.listing.unit} ${parsed.listing.title} (${formatPrice(parsed.totalAmount)}) via ${parsed.deliveryMode} to ${parsed.landmark}.`
        );
        showToast(`SMS Order ${orderCode} placed in live marketplace.`);
      } else {
        const queuedItem: QueuedOfflineOrder = {
          localId: `sms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAtMs: Date.now(),
          channel: 'sms',
          rawSmsCommand: rawCommand.trim().slice(0, 160),
          listingId: parsed.listing.id,
          farmerId: parsed.listing.farmerId,
          farmName: parsed.listing.farmName,
          items: [
            {
              listingId: parsed.listing.id,
              title: parsed.listing.title,
              unit: parsed.listing.unit,
              quantity: parsed.quantity,
              unitPrice: parsed.listing.pricePerUnit,
            },
          ],
          summaryText: `${parsed.quantity} ${parsed.listing.unit} ${parsed.listing.title}`,
          totalAmount: parsed.totalAmount,
          deliveryMode: parsed.deliveryMode,
          deliveryLandmark: parsed.landmark,
          paymentMethod: 'Cash on Delivery',
          handoverPin: generateHandoverPin(),
          buyerName: user?.displayName || 'SMS Buyer',
        };
        setOfflineQueue((prev) => [queuedItem, ...prev]);
        reply = clampSms(
          `QUEUED OFFLINE: ${parsed.quantity} ${parsed.listing.unit} ${parsed.listing.shortcode} (${formatPrice(parsed.totalAmount)}) -> ${parsed.landmark}. Will sync once online${!user ? ' & signed in' : ''}.`
        );
      }
    } else if (parsed.intent === 'SELL') {
      if (isOnline && user) {
        try {
          await addDoc(collection(db, 'listings'), {
            farmerId: user.uid,
            farmerName: (user.displayName || 'Rural Farmer').slice(0, 80),
            farmName: `${parsed.district} Farm`,
            district: parsed.district,
            shortcode: parsed.shortcode,
            title: parsed.title,
            description: `Fresh ${parsed.title} listed directly from ${parsed.district} via SMS.`,
            category: 'Vegetables',
            unit: parsed.unit,
            pricePerUnit: parsed.pricePerUnit,
            availableQty: parsed.quantity,
            minOrderQty: 1,
            harvestLabel: 'Listed via SMS',
            deliveryModes: 'Farm Pickup, Market Hub Drop-off',
            imageKey: 'legumes',
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          reply = parsed.replyText;
          showToast(`SMS harvest ${parsed.title} (${parsed.shortcode}) published!`);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'listings');
        }
      } else {
        reply = clampSms(
          `SMS SELL READY (${parsed.shortcode}): Sign in online to publish ${parsed.quantity} ${parsed.unit} ${parsed.title} at ${formatPrice(parsed.pricePerUnit)}.`
        );
      }
    } else {
      reply = parsed.replyText;
      if (parsed.intent === 'STATUS') {
        orderCode = parsed.orderCode;
      }
    }

    const logEntry: SmsLogEntry = {
      id: `log_${Date.now()}`,
      userId: user?.uid || 'local_sms',
      rawCommand: rawCommand.trim().slice(0, BLUEPRINT_LIMITS.maxSmsLength),
      replyText: reply,
      intent: parsed.intent,
      orderCode,
      createdAtMs: Date.now(),
    };
    setSmsLogs((prev) => [logEntry, ...prev]);

    if (isOnline && user) {
      try {
        await addDoc(collection(db, 'smsLogs'), {
          userId: user.uid,
          rawCommand: logEntry.rawCommand,
          replyText: logEntry.replyText,
          intent: logEntry.intent,
          ...(orderCode ? { orderCode } : {}),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'smsLogs');
      }
    }

    return reply;
  };

  const handleUpdateOrderStatus = async (
    order: ProduceOrder,
    nextStatus: OrderStatus,
    deliveryNote?: string,
    handoverPinAttempt?: string,
    actorRole?: 'farmer' | 'buyer'
  ) => {
    if (!user) return;
    const orderRef = doc(db, 'orders', order.id);
    const canActAsFarmer = order.farmerId === user.uid;
    const canActAsBuyer = order.buyerId === user.uid;
    // When a user placed a test order on their own listing, respect which role button they clicked
    const isFarmer =
      actorRole === 'farmer'
        ? canActAsFarmer
        : actorRole === 'buyer'
          ? false
          : canActAsFarmer && !canActAsBuyer;
    const safeDeliveryNote =
      deliveryNote !== undefined ? deliveryNote.trim().slice(0, 160) : undefined;

    if (isFarmer && nextStatus === 'delivered' && order.handoverPinHash) {
      const cleanAttempt = (handoverPinAttempt || '').trim();
      if (!/^[0-9]{4}$/.test(cleanAttempt)) {
        const msg = 'Enter the buyer’s 4-digit Handover PIN to confirm delivery.';
        showToast(msg);
        throw new Error(msg);
      }
      const attemptHash = await computeHandoverPinHash(cleanAttempt, order.orderCode);
      if (attemptHash !== order.handoverPinHash) {
        const msg = 'Handover PIN does not match. Ask the buyer for their 4-digit code.';
        showToast(msg);
        throw new Error(msg);
      }
    }

    try {
      const escrowHeld = order.escrowStatus === 'held';
      if (isFarmer) {
        await updateDoc(orderRef, {
          status: nextStatus,
          ...(safeDeliveryNote !== undefined ? { deliveryNote: safeDeliveryNote } : {}),
          ...(nextStatus === 'delivered' && order.handoverPinHash && handoverPinAttempt
            ? { handoverPinSubmitted: handoverPinAttempt.trim() }
            : {}),
          ...(nextStatus === 'delivered' && escrowHeld
            ? { escrowStatus: 'released', paymentStatus: 'paid' }
            : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(orderRef, {
          status: nextStatus,
          ...(safeDeliveryNote !== undefined ? { deliveryNote: safeDeliveryNote } : {}),
          ...(nextStatus === 'delivered' && escrowHeld
            ? { escrowStatus: 'released', paymentStatus: 'paid' }
            : {}),
          ...(nextStatus === 'disputed' && escrowHeld
            ? { escrowStatus: 'refund_pending' }
            : {}),
          updatedAt: serverTimestamp(),
        });
      }
      if (nextStatus === 'delivered' && escrowHeld) {
        showToast(
          language === 'sw'
            ? `Oda ${order.orderCode} imekamilika na malipo ya Escrow yametumwa kwa mkulima.`
            : `Order ${order.orderCode} delivered and escrow funds released to farmer.`
        );
      } else {
        showToast(`Order ${order.orderCode} updated to ${nextStatus.replace('_', ' ')}.`);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleCoSignAgreement = async (order: ProduceOrder) => {
    if (!user || order.farmerId !== user.uid) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        sellerAgreementAccepted: true,
        updatedAt: serverTimestamp(),
      });
      showToast(`Trade Agreement AGR-${order.orderCode} co-signed by seller.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleSubmitReturnClaim = async (
    order: ProduceOrder,
    payload: {
      reason: RejectReason;
      requestedResolution: ClaimResolution;
      affectedItemTitle: string;
      affectedQty: number;
      description: string;
      evidenceNote?: string;
    }
  ) => {
    if (!user || order.buyerId !== user.uid) return;
    const claimsPath = `orders/${order.id}/claims`;
    try {
      await addDoc(collection(db, claimsPath), {
        orderCode: order.orderCode,
        buyerId: user.uid,
        farmerId: order.farmerId,
        reason: payload.reason,
        requestedResolution: payload.requestedResolution,
        affectedItemTitle: payload.affectedItemTitle.slice(0, 80),
        affectedQty: Math.max(1, Math.min(100000, Math.round(payload.affectedQty))),
        description: payload.description.slice(
          0,
          BLUEPRINT_LIMITS.maxClaimDescriptionLength
        ),
        ...(payload.evidenceNote
          ? {
              evidenceNote: payload.evidenceNote.slice(
                0,
                BLUEPRINT_LIMITS.maxClaimEvidenceLength
              ),
            }
          : {}),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (
        order.status !== 'delivered' &&
        order.status !== 'cancelled' &&
        order.status !== 'disputed'
      ) {
        await updateDoc(doc(db, 'orders', order.id), {
          status: 'disputed',
          ...(order.escrowStatus === 'held' ? { escrowStatus: 'refund_pending' } : {}),
          deliveryNote: `Return/reject claim filed: ${payload.reason.replace(/_/g, ' ')}`.slice(
            0,
            160
          ),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Return/Reject claim filed on ${order.orderCode}. Keep your Handover PIN.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, claimsPath);
    }
  };

  const handleRespondReturnClaim = async (
    order: ProduceOrder,
    claimId: string,
    nextStatus: ClaimStatus,
    sellerResponse?: string
  ) => {
    if (!user) return;
    const claimPath = `orders/${order.id}/claims/${claimId}`;
    try {
      const isFarmerActor = order.farmerId === user.uid;
      await updateDoc(doc(db, 'orders', order.id, 'claims', claimId), {
        status: nextStatus,
        ...(isFarmerActor && sellerResponse
          ? {
              sellerResponse: sellerResponse.slice(
                0,
                BLUEPRINT_LIMITS.maxSellerResponseLength
              ),
            }
          : {}),
        updatedAt: serverTimestamp(),
      });
      showToast(
        `Claim updated to ${nextStatus.replace(/_/g, ' ')} for ${order.orderCode}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, claimPath);
    }
  };

  const handleUpdateLandmark = async (order: ProduceOrder, landmark: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        deliveryLandmark: landmark.slice(0, BLUEPRINT_LIMITS.maxLandmarkLength),
        updatedAt: serverTimestamp(),
      });
      showToast(`Updated delivery landmark for ${order.orderCode}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleSubmitPaymentReceipt = async (
    order: ProduceOrder,
    receiptCode: string
  ) => {
    if (!user) return;
    const normalizedRef = receiptCode
      .trim()
      .toUpperCase()
      .slice(0, BLUEPRINT_LIMITS.maxPaymentRefLength);
    const duplicate = allOrders.find(
      (o) =>
        o.id !== order.id &&
        o.paymentReference?.trim().toUpperCase() === normalizedRef
    );
    if (duplicate) {
      const msg = `Transaction code ${normalizedRef} is already linked to order ${duplicate.orderCode}.`;
      showToast(msg);
      throw new Error(msg);
    }
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: 'receipt_submitted',
        paymentReference: normalizedRef,
        updatedAt: serverTimestamp(),
      });
      showToast(`Submitted ${order.paymentMethod} receipt ${normalizedRef} for ${order.orderCode}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleConfirmPaymentReceived = async (order: ProduceOrder) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: 'paid',
        updatedAt: serverTimestamp(),
      });
      showToast(`Confirmed ${order.paymentMethod} payment received for ${order.orderCode}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleConfirmEscrowHold = async (
    order: ProduceOrder,
    receiptCode: string,
    checkoutRequestId: string
  ) => {
    if (!user) return;
    const normalizedRef = receiptCode
      .trim()
      .toUpperCase()
      .slice(0, BLUEPRINT_LIMITS.maxPaymentRefLength);
    const cleanCheckoutId = checkoutRequestId
      .trim()
      .slice(0, BLUEPRINT_LIMITS.maxCheckoutRequestIdLength);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: 'escrow_held',
        escrowStatus: 'held',
        paymentReference: normalizedRef,
        ...(BLUEPRINT_LIMITS.checkoutRequestIdPattern.test(cleanCheckoutId)
          ? { mpesaCheckoutRequestId: cleanCheckoutId }
          : {}),
        updatedAt: serverTimestamp(),
      });
      showToast(
        language === 'sw'
          ? `Malipo ${normalizedRef} yamehifadhiwa kwenye Escrow kwa oda ${order.orderCode}.`
          : `M-Pesa ${normalizedRef} locked in escrow for order ${order.orderCode}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleSendOrderMessage = async (
    order: ProduceOrder,
    text: string,
    senderRole: 'buyer' | 'farmer',
    channel: 'web' | 'sms'
  ) => {
    if (!user) return;
    const path = `orders/${order.id}/messages`;
    try {
      await addDoc(collection(db, path), {
        senderId: user.uid,
        senderName: (user.displayName || 'Participant').slice(
          0,
          BLUEPRINT_LIMITS.maxNameLength
        ),
        senderRole,
        text: text.slice(0, BLUEPRINT_LIMITS.maxMessageLength),
        channel,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handlePublishListing = async (payload: {
    farmerName: string;
    farmName: string;
    district: string;
    shortcode: string;
    title: string;
    description: string;
    category: ProduceCategory;
    unit: ProduceUnit;
    pricePerUnit: number;
    availableQty: number;
    minOrderQty: number;
    harvestLabel: string;
    deliveryModes: string;
    aggregationHubId?: string;
    aggregationHubName?: string;
    pickupPointNote?: string;
    imageKey: string;
  }) => {
    if (!user) return;
    try {
      const safeFarmerName =
        payload.farmerName.trim().length >= 2
          ? payload.farmerName.trim().slice(0, BLUEPRINT_LIMITS.maxNameLength)
          : 'Local Farmer';
      const safeHarvestLabel =
        payload.harvestLabel.trim().length >= 2
          ? payload.harvestLabel.trim().slice(0, BLUEPRINT_LIMITS.maxHarvestLabelLength)
          : 'Fresh Harvest';
      const safeDeliveryModes =
        payload.deliveryModes.trim().length >= 3
          ? payload.deliveryModes.trim().slice(0, BLUEPRINT_LIMITS.maxDeliveryModesLength)
          : 'Farm Pickup';
      await addDoc(collection(db, 'listings'), {
        farmerId: user.uid,
        farmerName: safeFarmerName,
        farmName: payload.farmName.trim().slice(0, BLUEPRINT_LIMITS.maxFarmNameLength),
        district: payload.district.trim().slice(0, BLUEPRINT_LIMITS.maxDistrictLength),
        shortcode: payload.shortcode,
        title: payload.title.trim().slice(0, BLUEPRINT_LIMITS.maxTitleLength),
        description: payload.description.trim().slice(0, BLUEPRINT_LIMITS.maxDescriptionLength),
        category: payload.category,
        unit: payload.unit,
        pricePerUnit: payload.pricePerUnit,
        availableQty: payload.availableQty,
        minOrderQty: payload.minOrderQty,
        harvestLabel: safeHarvestLabel,
        deliveryModes: safeDeliveryModes,
        ...(payload.aggregationHubId &&
        BLUEPRINT_LIMITS.idPattern.test(payload.aggregationHubId)
          ? {
              aggregationHubId: payload.aggregationHubId.slice(
                0,
                BLUEPRINT_LIMITS.maxHubIdLength
              ),
            }
          : {}),
        ...(payload.aggregationHubName
          ? {
              aggregationHubName: payload.aggregationHubName.slice(
                0,
                BLUEPRINT_LIMITS.maxHubNameLength
              ),
            }
          : {}),
        ...(payload.pickupPointNote
          ? {
              pickupPointNote: payload.pickupPointNote.slice(
                0,
                BLUEPRINT_LIMITS.maxPickupPointNoteLength
              ),
            }
          : {}),
        imageKey: payload.imageKey,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Published ${payload.title} (${payload.shortcode}).`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'listings');
    }
  };

  const handleUpdateListingDetails = async (
    listing: ProduceListing,
    updates: {
      availableQty: number;
      status: 'active' | 'paused';
      description: string;
    }
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'listings', listing.id), {
        availableQty: Math.max(0, updates.availableQty),
        status: updates.status,
        description: updates.description.slice(0, BLUEPRINT_LIMITS.maxDescriptionLength),
        updatedAt: serverTimestamp(),
      });
      showToast(`Updated ${listing.title} inventory.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `listings/${listing.id}`);
    }
  };

  const handleSaveContactPrefs = async (payload: {
    phone: string;
    defaultLandmark: string;
    smsOptIn: boolean;
  }) => {
    if (!user) return;
    const path = `users/${user.uid}/private/contact`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'private', 'contact'), {
        uid: user.uid,
        phone: payload.phone,
        defaultLandmark: payload.defaultLandmark,
        smsOptIn: payload.smsOptIn,
        updatedAt: serverTimestamp(),
      });
      setSavedPhone(payload.phone);
      setSavedLandmark(payload.defaultLandmark);
      setSmsOptIn(payload.smsOptIn);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleSeedStarterHarvests = async () => {
    if (!user) return;
    try {
      const farmGateSeeds = STARTER_LISTINGS.filter(
        (item) => item.farmerId !== CENTRAL_HUB_ID
      );
      for (const item of farmGateSeeds) {
        await addDoc(collection(db, 'listings'), {
          farmerId: user.uid,
          farmerName: item.farmerName,
          farmName: item.farmName,
          district: item.district,
          shortcode: item.shortcode,
          title: item.title,
          description: item.description,
          category: item.category,
          unit: item.unit,
          pricePerUnit: item.pricePerUnit,
          availableQty: item.availableQty,
          minOrderQty: item.minOrderQty,
          harvestLabel: item.harvestLabel,
          deliveryModes: item.deliveryModes,
          ...(item.aggregationHubId
            ? { aggregationHubId: item.aggregationHubId }
            : {}),
          ...(item.aggregationHubName
            ? { aggregationHubName: item.aggregationHubName }
            : {}),
          ...(item.pickupPointNote
            ? { pickupPointNote: item.pickupPointNote }
            : {}),
          imageKey: item.imageKey,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Published regional farm harvests and fish lots to live database.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'listings');
    }
  };

  const handleSubmitSupportInquiry = async (payload: {
    senderName: string;
    contactChannel: string;
    topic: SupportTopic;
    orderCode?: string;
    message: string;
  }) => {
    if (!isOnline || !user) {
      const localItem: SupportInquiry = {
        id: `local_inq_${Date.now()}`,
        userId: user?.uid || 'local_guest',
        senderName: payload.senderName,
        contactChannel: payload.contactChannel,
        topic: payload.topic,
        orderCode: payload.orderCode,
        message: payload.message,
        status: 'open',
        createdAtMs: Date.now(),
        isLocalOnly: true,
      };
      setLocalInquiries((prev) => [localItem, ...prev]);
      showToast('Support inquiry saved locally on this device.');
      return;
    }

    try {
      await addDoc(collection(db, 'supportInquiries'), {
        userId: user.uid,
        senderName: payload.senderName.slice(0, BLUEPRINT_LIMITS.maxNameLength),
        contactChannel: payload.contactChannel.slice(
          0,
          BLUEPRINT_LIMITS.maxContactChannelLength
        ),
        topic: payload.topic,
        ...(payload.orderCode ? { orderCode: payload.orderCode.slice(0, 24) } : {}),
        message: payload.message.slice(0, BLUEPRINT_LIMITS.maxInquiryMessageLength),
        status: 'open',
        createdAt: serverTimestamp(),
      });
      showToast('Support inquiry submitted to HarvestLine hub.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'supportInquiries');
    }
  };

  const openSupportSection = (tab: SupportSectionTab) => {
    setSupportTab(tab);
    setActiveView('support');
  };

  const combinedInquiries = [...supportInquiries, ...localInquiries];

  const cartCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);

  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#14281D] flex flex-col pb-20 md:pb-0">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F8FAF7]/95 backdrop-blur-sm border-b border-[#DCE3DA]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-13 md:h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Single-line brand mark + wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('market')}
            className="whitespace-nowrap shrink-0 text-left flex items-center"
          >
            <BrandLogo size="sm" showWordmark lowBandwidth={lowBandwidth} />
          </button>

          {/* Zone 2: Concise single-line nav links + Ask Assistant beside Support */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-3 lg:gap-4 text-xs lg:text-sm font-medium text-[#4B5B51]"
          >
            {(
              [
                { id: 'market', label: t('navMarket') },
                { id: 'prices', label: t('navPrices') },
                { id: 'plans', label: t('navPlans') },
                { id: 'buy', label: t('navBuy') },
                { id: 'orders', label: t('navOrders') },
                { id: 'sms', label: t('navSms') },
                { id: 'sell', label: t('navSell') },
                { id: 'support', label: t('navSupport') },
              ] as const
            ).map((navItem) => (
              <button
                key={navItem.id}
                type="button"
                onClick={() => setActiveView(navItem.id)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  activeView === navItem.id
                    ? 'text-[#14281D] font-semibold border-[#1B6B3A]'
                    : 'border-transparent hover:text-[#14281D]'
                }`}
              >
                {navItem.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setIsAssistantModalOpen(true)}
              className="py-1 whitespace-nowrap shrink-0 border-b-2 border-transparent text-[#1B6B3A] font-semibold hover:text-[#14532D] hover:border-[#1B6B3A] transition-colors inline-flex items-center gap-1"
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span>{t('navAssistant')}</span>
            </button>
          </nav>

          {/* Zone 3: Language + Currency switches + primary cart action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center p-0.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7]"
            >
              {(['en', 'sw'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`min-h-[34px] px-2 py-1 rounded-md text-[11px] font-mono font-bold uppercase transition-colors whitespace-nowrap ${
                    language === code
                      ? 'bg-[#1B6B3A] text-white'
                      : 'text-[#4B5B51] hover:text-[#14281D]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <div
              role="group"
              aria-label="Display currency"
              className="inline-flex items-center p-0.5 rounded-lg border border-[#DCE3DA] bg-[#F8FAF7]"
            >
              {(['KES', 'USD'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`min-h-[34px] px-2 py-1 rounded-md text-[11px] font-mono font-bold transition-colors whitespace-nowrap ${
                    currency === code
                      ? 'bg-[#14281D] text-white'
                      : 'text-[#4B5B51] hover:text-[#14281D]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="min-h-[40px] md:min-h-[44px] px-3 md:px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs md:text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">
                <span className="hidden sm:inline">{t('orderBagFull')}</span>{t('orderBag')} ({cartCount})
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-6 md:py-8 space-y-8">
        {/* Compact Workspace Controls & Connectivity Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4EAE2] text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#7A4100] bg-[#FEF7EC] border border-[#F5D0A9] px-3 py-1.5 rounded-lg">
                <WifiOff className="w-3.5 h-3.5" />
                <span>{t('offlineMode')}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setLowBandwidth((prev) => !prev)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                lowBandwidth
                  ? 'border-[#1B6B3A] bg-[#EDF5F0] text-[#14532D]'
                  : 'border-[#DCE3DA] bg-white text-[#35473D] hover:bg-[#F1F5EF]'
              }`}
            >
              <SignalLow className="w-3.5 h-3.5" />
              <span>{lowBandwidth ? t('liteOn') : t('liteOff')}</span>
            </button>

            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveView('sms')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#F5D0A9] bg-[#FEF7EC] text-[#7A4100] font-semibold tabular-nums whitespace-nowrap"
              >
                {offlineQueue.length} Queued Offline {offlineQueue.length === 1 ? 'Order' : 'Orders'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsTrackerModalOpen(true)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5 text-[#1B6B3A]" />
              <span>{t('trackOrder')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('prices')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeView === 'prices'
                  ? 'border-[#1B6B3A] bg-[#EDF5F0] text-[#14532D]'
                  : 'border-[#DCE3DA] bg-white text-[#14281D] hover:bg-[#EDF5F0]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#1B6B3A]" />
              <span>{t('marketPrices')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPlansTab('recurring');
                setActiveView('plans');
              }}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeView === 'plans'
                  ? 'border-[#1B6B3A] bg-[#EDF5F0] text-[#14532D]'
                  : 'border-[#DCE3DA] bg-white text-[#14281D] hover:bg-[#EDF5F0]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5 text-[#1B6B3A]" />
              <span>{t('plansAndPools')}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap max-w-[260px] ${
                userLocation?.label || pickupLocation?.label
                  ? 'border-[#C7DEC9] bg-[#EDF5F0] text-[#14532D]'
                  : 'border-[#DCE3DA] bg-white text-[#14281D] hover:bg-[#EDF5F0]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
              <span className="truncate">
                {pickupLocation?.label && userLocation?.label
                  ? `${pickupLocation.label} → ${userLocation.label}`
                  : userLocation?.label
                    ? `To: ${userLocation.label}`
                    : pickupLocation?.label
                      ? `From: ${pickupLocation.label}`
                      : t('setRoute')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsAssistantModalOpen(true)}
              className="md:hidden min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5 text-[#1B6B3A]" />
              <span>{t('navAssistant')}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#F1F5EF] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#1B6B3A]" />
                <span>{t('installApp')}</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSInstallModal(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#F1F5EF] whitespace-nowrap"
              >
                {t('installIOS')}
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-[#4B5B51] hidden sm:inline truncate max-w-[180px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#35473D] font-semibold hover:bg-[#F1F5EF] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('signOut')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => void handleSignIn()}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#14281D] text-white font-semibold hover:bg-[#1B6B3A] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t('signIn')}</span>
              </button>
            )}
          </div>
        </div>

        {authError && (
          <div className="text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-4 py-3">
            {authError}
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 bg-[#14281D] text-white text-xs md:text-sm font-medium px-4 py-3 rounded-xl"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0" />
              <span>{toastMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setToastMessage('')}
              aria-label="Dismiss notification"
              className="text-white/80 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* VIEW 1: MARKETPLACE */}
        {activeView === 'market' && (
          <div className="space-y-10">
            {/* Hero Split Section */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5 py-2">
                <p className="text-xs font-semibold text-[#1B6B3A]">
                  {t('heroKicker')}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold text-[#14281D] leading-[1.12] tracking-tight text-balance">
                  {t('heroTitle')}
                </h1>
                <p className="text-base text-[#4B5B51] leading-relaxed max-w-xl">
                  {t('heroSubtitle')}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#produce-catalog"
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Truck className="w-4 h-4" />
                    <span>{t('heroShopBtn')}</span>
                  </a>
                  {cartCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpressCheckoutSignal((n) => n + 1);
                        setIsCartOpen(true);
                      }}
                      className="min-h-[48px] px-5 py-3 rounded-xl bg-[#14281D] text-white text-sm font-semibold hover:bg-[#1B6B3A] transition-colors inline-flex items-center gap-2 whitespace-nowrap tabular-nums"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>{t('heroCheckoutBag')} ({cartCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveView('sms')}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-sm font-semibold hover:bg-[#F1F5EF] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4 text-[#1B6B3A]" />
                    <span>{t('heroSmsBtn')}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                {lowBandwidth ? (
                  <div className="h-full bg-white border border-[#DCE3DA] rounded-2xl p-6 flex flex-col justify-between space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-[#1B6B3A]">
                        Low-Bandwidth Rural Directory
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold text-[#14281D]">
                        {t('liteTitle')}
                      </h2>
                      <p className="mt-2 text-sm text-[#4B5B51] leading-relaxed">
                        {t('liteDesc')}
                      </p>
                    </div>
                    <div className="pt-4 border-t border-[#E4EAE2] grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-[#526058]">SMS Gateway</span>
                        <p className="mt-0.5 font-mono font-semibold text-[#14281D]">
                          {SITE_CONTACT.smsGateway}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#526058]">Quick Example</span>
                        <p className="mt-0.5 font-mono font-semibold text-[#1B6B3A]">
                          ORD 3 TOM1 STAGE
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-[260px] lg:min-h-[340px] rounded-2xl overflow-hidden border border-[#DCE3DA] bg-[#EDF2EC]">
                    <img
                      src={HERO_HARVEST_IMAGE}
                      alt="Freshly harvested tomatoes, leafy greens, and peppers in woven farm baskets at morning market"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* 4-Column Marketplace Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[#DCE3DA] py-5">
              <div>
                <p className="text-xs text-[#526058]">{t('kpiLots')}</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
                  {activeCatalog.length} {t('kpiLotsSuffix')}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526058]">{t('kpiChannels')}</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
                  {t('kpiChannelsVal')}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526058]">{t('kpiSms')}</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
                  {t('kpiSmsVal')}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526058]">{t('kpiPay')}</p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-bold tabular-nums text-[#14281D]">
                  {t('kpiPayVal')}
                </p>
              </div>
            </section>

            {/* Centralized Hub: One-Tap Mixed Variety Baskets */}
            <VarietyBasketsSection
              baskets={VARIETY_BASKETS}
              catalog={activeCatalog}
              lowBandwidth={lowBandwidth}
              onAddBasket={handleAddBasket}
              onFilterSmallPacks={() => {
                setSelectedPackSize('small_pack');
                setSelectedCategory('All');
                document
                  .getElementById('produce-catalog')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />

            {/* Produce Catalog */}
            <section id="produce-catalog" className="space-y-6">
              <div className="space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('searchPlaceholder')}
                      className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                    />
                  </div>

                  <div
                    role="group"
                    aria-label="Filter by order pack size"
                    className="inline-flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl self-start"
                  >
                    {(
                      [
                        { id: 'all', label: t('sizeAll') },
                        { id: 'small_pack', label: t('sizeSmall') },
                        { id: 'bulk', label: t('sizeBulk') },
                      ] as const
                    ).map((size) => (
                      <button
                        key={size.id}
                        type="button"
                        onClick={() => setSelectedPackSize(size.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          selectedPackSize === size.id
                            ? 'bg-white text-[#14281D] shadow-xs'
                            : 'text-[#4B5B51] hover:text-[#14281D]'
                        }`}
                      >
                        {size.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(['All', ...PRODUCE_CATEGORIES] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        selectedCategory === cat
                          ? 'bg-[#14281D] text-white'
                          : 'bg-white border border-[#DCE3DA] text-[#35473D] hover:bg-[#F1F5EF]'
                      }`}
                    >
                      {categoryLabel(cat)}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="bg-white border border-[#DCE3DA] rounded-2xl p-10 text-center">
                  <p className="text-base font-semibold text-[#14281D]">
                    {t('noProduceMatch')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setSelectedPackSize('all');
                    }}
                    className="mt-3 min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#1B6B3A] hover:bg-[#F8FAF7]"
                  >
                    {t('resetFilters')}
                  </button>
                </div>
              ) : lowBandwidth ? (
                /* Ultra-Compact Low-Bandwidth List Rows */
                <div className="bg-white border border-[#DCE3DA] rounded-2xl divide-y divide-[#E4EAE2]">
                  {filteredCatalog.map((item) => {
                    const stock = getStockState(item.availableQty, item.minOrderQty);
                    const isOut = stock.state === 'out_of_stock';
                    const cartEntry = cart.find((c) => c.listing.id === item.id);
                    return (
                      <div
                        key={item.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(item)}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="text-xs text-[#526058]">
                            <span className="font-mono font-semibold text-[#1B6B3A]">
                              SMS {item.shortcode}
                            </span>
                            <span aria-hidden="true" className="mx-1.5">·</span>
                            <span>{item.district}</span>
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
                                ? t('outOfStock')
                                : `${stockLabel(stock.state)} (${item.availableQty} ${item.unit})`}
                            </span>
                          </div>
                          <p className="mt-0.5 text-base font-semibold text-[#14281D] truncate">
                            {item.title}
                          </p>
                          {item.description && (
                            <p className="text-xs text-[#4B5B51] line-clamp-1 mt-0.5">
                              {item.description}
                            </p>
                          )}
                        </button>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span className="font-mono text-base font-bold tabular-nums text-[#14281D] mr-1 whitespace-nowrap">
                            {formatPrice(item.pricePerUnit)}/{item.unit}
                          </span>
                          {isOut ? (
                            <button
                              type="button"
                              disabled
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#9BA89E] text-white text-xs font-semibold cursor-not-allowed whitespace-nowrap"
                            >
                              {t('outOfStock')}
                            </button>
                          ) : cartEntry ? (
                            <div className="inline-flex items-center border border-[#1B6B3A] rounded-xl bg-[#EDF5F0]">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateCartQty(
                                    item.id,
                                    cartEntry.quantity <= item.minOrderQty
                                      ? 0
                                      : cartEntry.quantity - 1
                                  )
                                }
                                aria-label={`Decrease quantity for ${item.title}`}
                                className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#14532D] hover:bg-[#DCEBDD] rounded-l-xl"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-2.5 text-xs font-mono font-bold tabular-nums text-[#14281D] whitespace-nowrap">
                                {cartEntry.quantity} {item.unit}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateCartQty(
                                    item.id,
                                    Math.min(item.availableQty, cartEntry.quantity + 1)
                                  )
                                }
                                aria-label={`Increase quantity for ${item.title}`}
                                className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#14532D] hover:bg-[#DCEBDD] rounded-r-xl"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddToCart(item, item.minOrderQty)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                              <span>{t('addPrefix')} {item.minOrderQty} {item.unit}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Standard 3-Column Produce Grid */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredCatalog.map((item) => {
                    const stock = getStockState(item.availableQty, item.minOrderQty);
                    const isOut = stock.state === 'out_of_stock';
                    const cartEntry = cart.find((c) => c.listing.id === item.id);
                    return (
                      <article
                        key={item.id}
                        className="group bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(item)}
                            className="w-full text-left block focus:outline-none"
                          >
                            <ProduceVisual
                              imageKey={item.imageKey}
                              title={item.title}
                              category={item.category}
                              shortcode={item.shortcode}
                              lowBandwidth={lowBandwidth}
                            />
                          </button>

                          <div className="p-4 pb-2 space-y-1.5">
                            <div className="text-xs text-[#526058] truncate">
                              <span>{categoryLabel(item.category)}</span>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span>{item.district}</span>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span className="font-mono font-semibold text-[#1B6B3A]">
                                SMS {item.shortcode}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedProduct(item)}
                              className="text-left block w-full"
                            >
                              <h3 className="text-base font-semibold text-[#14281D] group-hover:text-[#1B6B3A] transition-colors line-clamp-1">
                                {item.title}
                              </h3>
                            </button>

                            {item.description ? (
                              <p className="text-xs text-[#4B5B51] line-clamp-2 leading-relaxed">
                                {item.description}
                              </p>
                            ) : (
                              <p className="text-xs text-[#4B5B51] line-clamp-1">
                                {item.farmName} · {item.harvestLabel}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-4 py-3.5 mt-2 border-t border-[#F0F4EE] space-y-3">
                          <div className="flex items-baseline justify-between gap-2">
                            <div>
                              <span className="font-mono text-base font-bold tabular-nums text-[#14281D]">
                                {formatPrice(item.pricePerUnit)}
                              </span>
                              <span className="text-xs text-[#526058]">
                                /{item.unit}
                              </span>
                              <span className="block text-[10px] font-mono text-[#6A786E] tabular-nums">
                                ≈ {formatAltPrice(item.pricePerUnit)}/{item.unit}
                              </span>
                            </div>
                            <p
                              className={`text-[11px] font-semibold tabular-nums ${
                                stock.state === 'out_of_stock'
                                  ? 'text-[#B42318]'
                                  : stock.state === 'low_stock'
                                    ? 'text-[#7A4100]'
                                    : 'text-[#1B6B3A]'
                              }`}
                            >
                              {isOut
                                ? t('outOfStock')
                                : `${stockLabel(stock.state)} · ${item.availableQty} ${item.unit}`}
                            </p>
                          </div>

                          {isOut ? (
                            <button
                              type="button"
                              disabled
                              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#9BA89E] text-white text-xs font-semibold cursor-not-allowed whitespace-nowrap"
                            >
                              {t('outOfStock')}
                            </button>
                          ) : cartEntry ? (
                            <div className="flex items-center gap-2">
                              <div className="flex-1 inline-flex items-center justify-between border border-[#1B6B3A] rounded-xl bg-[#EDF5F0]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateCartQty(
                                      item.id,
                                      cartEntry.quantity <= item.minOrderQty
                                        ? 0
                                        : cartEntry.quantity - 1
                                    )
                                  }
                                  aria-label={`Decrease quantity for ${item.title}`}
                                  className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#14532D] hover:bg-[#DCEBDD] rounded-l-xl"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="text-xs font-mono font-bold tabular-nums text-[#14281D] whitespace-nowrap">
                                  {cartEntry.quantity} {item.unit}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateCartQty(
                                      item.id,
                                      Math.min(item.availableQty, cartEntry.quantity + 1)
                                    )
                                  }
                                  aria-label={`Increase quantity for ${item.title}`}
                                  className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#14532D] hover:bg-[#DCEBDD] rounded-r-xl"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setIsCartOpen(true)}
                                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] transition-colors whitespace-nowrap"
                              >
                                View Cart
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleAddToCart(item, item.minOrderQty)}
                                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                              >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>{t('addPrefix')} {item.minOrderQty} {item.unit} {t('toCartSuffix')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedProduct(item)}
                                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-xs font-semibold hover:bg-[#F1F5EF] transition-colors whitespace-nowrap"
                              >
                                {t('details')}
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 3: Rural Access & Delivery Coordination Overview */}
            <section className="bg-white border border-[#DCE3DA] rounded-2xl p-6 md:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <p className="text-xs font-semibold text-[#1B6B3A]">01. Online or Offline SMS</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#14281D]">
                  No smartphone data required
                </h3>
                <p className="mt-1.5 text-sm text-[#4B5B51] leading-relaxed">
                  Every harvest receives a 4-character shortcode like <span className="font-mono text-[#14281D]">TOM1</span> so buyers and rural growers can trade over standard SMS.
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#1B6B3A]">02. Urban Doorstep &amp; Hubs</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#14281D]">
                  Doorstep drop-off or pickup hubs
                </h3>
                <p className="mt-1.5 text-sm text-[#4B5B51] leading-relaxed">
                  City shoppers choose a neighborhood, street address, and delivery window for doorstep drop-off, while regional buyers coordinate junction stages and riders in live chat.
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#1B6B3A]">03. Resilient Offline Queue</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#14281D]">
                  Zero lost orders on 2G
                </h3>
                <p className="mt-1.5 text-sm text-[#4B5B51] leading-relaxed">
                  Drafted orders and SMS commands store safely on-device when signal drops and sync automatically once connected.
                </p>
              </div>
              <div className="md:col-span-3 pt-4 border-t border-[#E4EAE2] flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[#526058]">
                  Need help with M-Pesa, SMS shortcodes, or official delivery receipts?
                </span>
                <div className="flex flex-wrap items-center gap-4 font-semibold text-[#1B6B3A]">
                  <button type="button" onClick={() => openSupportSection('about')} className="hover:underline">
                    About HarvestLine
                  </button>
                  <button type="button" onClick={() => openSupportSection('services')} className="hover:underline">
                    Our Services
                  </button>
                  <button type="button" onClick={() => openSupportSection('help')} className="hover:underline">
                    Help &amp; Guides
                  </button>
                  <button type="button" onClick={() => openSupportSection('contact')} className="hover:underline">
                    Contact Us
                  </button>
                  <button type="button" onClick={() => openSupportSection('terms')} className="hover:underline">
                    Terms of Use
                  </button>
                  <button type="button" onClick={() => openSupportSection('privacy')} className="hover:underline">
                    Privacy Policy
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* VIEW 1A: MARKET DATA & REGIONAL PRICE BENCHMARKS */}
        {activeView === 'prices' && (
          <MarketDataView
            catalog={activeCatalog}
            lowBandwidth={lowBandwidth}
            isAuthenticated={Boolean(user)}
            isOnline={isOnline}
            hubPriceFeeds={combinedHubPriceFeeds}
            priceAlerts={priceAlerts}
            onSignInRequest={() => void handleSignIn()}
            onSelectListing={(listing) => setSelectedProduct(listing)}
            onOpenMarketplaceFiltered={(term, category) => {
              setSelectedCategory(category);
              setSelectedPackSize('all');
              setSearchQuery(term);
              setActiveView('market');
            }}
            onOpenSmsPrice={(shortcode) => {
              setSmsPrefill(`PRICE ${shortcode}`);
              setActiveView('sms');
            }}
            onOpenSellDesk={() => setActiveView('sell')}
            onCreatePriceAlert={handleCreatePriceAlert}
            onTogglePriceAlert={handleTogglePriceAlert}
            onDeletePriceAlert={handleDeletePriceAlert}
            onPostHubPriceFeed={handlePostHubPriceFeed}
          />
        )}

        {/* VIEW 1A2: RECURRING BASKETS, HARVEST PRE-ORDERS & SHARED FREIGHT POOLING */}
        {activeView === 'plans' && (
          <SubscriptionsAndPoolsView
            initialTab={plansTab}
            lowBandwidth={lowBandwidth}
            isOnline={isOnline}
            isSignedIn={Boolean(user)}
            currentUserId={user?.uid || null}
            defaultBuyerName={user?.displayName || ''}
            defaultLandmark={savedLandmark}
            subscriptions={subscriptions}
            preOrders={combinedPreOrders}
            freightPools={combinedFreightPools}
            myPoolMemberships={myPoolMemberships}
            onSignInRequest={() => void handleSignIn()}
            onCreateSubscription={handleCreateSubscription}
            onUpdateSubscription={handleUpdateSubscription}
            onCreatePreOrder={handleCreatePreOrder}
            onUpdatePreOrderStatus={handleUpdatePreOrderStatus}
            onCreateFreightPool={handleCreateFreightPool}
            onJoinFreightPool={handleJoinFreightPool}
            onLeaveFreightPool={handleLeaveFreightPool}
            onUpdateFreightPoolStatus={handleUpdateFreightPoolStatus}
          />
        )}

        {/* VIEW 1B: DEDICATED BUY PRODUCE DESK */}
        {activeView === 'buy' && (
          <BuyProduceView
            catalog={activeCatalog}
            baskets={VARIETY_BASKETS}
            cart={cart}
            recentOrders={allOrders}
            lowBandwidth={lowBandwidth}
            isOnline={isOnline}
            isSignedIn={Boolean(user)}
            savedPhone={savedPhone}
            savedLandmark={savedLandmark}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={() => setCart([])}
            onAddBasket={handleAddBasket}
            onReorderOrder={handleReorderPastOrder}
            onSelectProduct={(listing) => setSelectedProduct(listing)}
            onOpenCheckout={() => setIsCartOpen(true)}
            onOpenTracker={() => setIsTrackerModalOpen(true)}
            onOrderViaSms={(cmd) => {
              setSmsPrefill(cmd);
              setActiveView('sms');
            }}
            onSignInRequest={() => void handleSignIn()}
            onManageContact={() => setActiveView('sell')}
          />
        )}

        {/* VIEW 2: ORDERS & DELIVERY CHAT */}
        {activeView === 'orders' && (
          <OrdersAndChatView
            orders={allOrders}
            focusOrderId={focusedOrderId}
            currentUserId={user?.uid || null}
            authReady={authReady}
            isOnline={isOnline}
            onSignInRequest={() => void handleSignIn()}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onUpdateLandmark={handleUpdateLandmark}
            onSubmitPaymentReceipt={handleSubmitPaymentReceipt}
            onConfirmPaymentReceived={handleConfirmPaymentReceived}
            onConfirmEscrowHold={handleConfirmEscrowHold}
            defaultPhone={savedPhone}
            onSendMessage={handleSendOrderMessage}
            onCoSignAgreement={handleCoSignAgreement}
            onSubmitReturnClaim={handleSubmitReturnClaim}
            onRespondReturnClaim={handleRespondReturnClaim}
            onOpenReturnPolicy={() => openSupportSection('returns')}
          />
        )}

        {/* VIEW 3: OFFLINE SMS DESK */}
        {activeView === 'sms' && (
          <SmsDeskView
            prefillCommand={smsPrefill}
            listings={activeCatalog}
            orders={allOrders}
            smsLogs={smsLogs}
            offlineQueue={offlineQueue}
            isOnline={isOnline}
            isSignedIn={Boolean(user)}
            syncingQueue={syncingQueue}
            onRunSmsCommand={handleRunSmsCommand}
            onSyncOfflineQueue={handleSyncOfflineQueue}
            onDiscardQueuedOrder={(localId) =>
              setOfflineQueue((prev) => prev.filter((q) => q.localId !== localId))
            }
            onSignInRequest={() => void handleSignIn()}
          />
        )}

        {/* VIEW 4: FARMER SELLER DESK */}
        {activeView === 'sell' && (
          <SellerDeskView
            currentUserId={user?.uid || null}
            defaultFarmerName={user?.displayName || 'Local Grower'}
            myListings={myDbListings}
            hasLiveListingsInDb={liveListings.length > 0}
            isOnline={isOnline}
            quotaExceeded={gmpQuotaExceeded}
            userLocation={userLocation}
            onUserLocationChange={handleUserLocationChange}
            savedPhone={savedPhone}
            savedLandmark={savedLandmark}
            smsOptIn={smsOptIn}
            onSignInRequest={() => void handleSignIn()}
            onPublishListing={handlePublishListing}
            onUpdateListingDetails={handleUpdateListingDetails}
            onSaveContactPrefs={handleSaveContactPrefs}
            onSeedStarterHarvests={handleSeedStarterHarvests}
            onViewListingLive={(listing) => {
              setSelectedCategory('All');
              setSelectedPackSize('all');
              setSearchQuery(listing ? listing.title : '');
              setActiveView('market');
              if (listing) {
                setSelectedProduct(listing);
              }
            }}
            farmerOrders={farmerOrders}
            ledgerEntries={ledgerEntries}
            onAddLedgerEntry={handleAddLedgerEntry}
            onDeleteLedgerEntry={handleDeleteLedgerEntry}
          />
        )}
        {/* VIEW 5: ABOUT, SERVICES, HELP, CONTACT & ASSISTANT */}
        {activeView === 'support' && (
          <InfoAndSupportView
            initialTab={supportTab}
            listings={activeCatalog}
            orders={allOrders}
            inquiries={combinedInquiries}
            isOnline={isOnline}
            currentUserId={user?.uid || null}
            defaultName={user?.displayName || ''}
            defaultContact={savedPhone || user?.email || ''}
            onSignInRequest={() => void handleSignIn()}
            onSubmitInquiry={handleSubmitSupportInquiry}
            onNavigateView={(view) => setActiveView(view)}
            onOpenTracker={() => setIsTrackerModalOpen(true)}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[#DCE3DA] bg-white">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-4 md:py-5 space-y-4">
          <div className="hidden md:flex flex-wrap items-center justify-between gap-4 text-xs text-[#526058]">
            <span className="inline-flex items-center gap-2.5">
              <BrandLogo
                size="sm"
                showWordmark
                lowBandwidth={lowBandwidth}
                wordmarkClassName="font-display text-sm font-bold text-[#14281D]"
              />
              <span>— {t('footerTagline')}</span>
            </span>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => openSupportSection('about')}
                className="hover:text-[#14281D]"
              >
                {t('footerAbout')}
              </button>
              <button
                type="button"
                onClick={() => openSupportSection('services')}
                className="hover:text-[#14281D]"
              >
                {t('footerServices')}
              </button>
              <button
                type="button"
                onClick={() => openSupportSection('help')}
                className="hover:text-[#14281D]"
              >
                {t('footerHelp')}
              </button>
              <button
                type="button"
                onClick={() => openSupportSection('contact')}
                className="hover:text-[#14281D]"
              >
                {t('footerContact')}
              </button>
              <button
                type="button"
                onClick={() => openSupportSection('assistant')}
                className="hover:text-[#14281D]"
              >
                {t('footerAssistant')}
              </button>
              <button
                type="button"
                onClick={() => setActiveView('sms')}
                className="hover:text-[#14281D]"
              >
                {t('footerSms')}
              </button>
              <button
                type="button"
                onClick={() => setActiveView('prices')}
                className="hover:text-[#14281D]"
              >
                {t('footerPrices')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlansTab('recurring');
                  setActiveView('plans');
                }}
                className="hover:text-[#14281D]"
              >
                {t('footerPlans')}
              </button>
              <button
                type="button"
                onClick={() => setActiveView('buy')}
                className="hover:text-[#14281D]"
              >
                {t('footerBuy')}
              </button>
              <button
                type="button"
                onClick={() => setActiveView('sell')}
                className="hover:text-[#14281D]"
              >
                {t('footerSell')}
              </button>
              <button
                type="button"
                onClick={() => openSupportSection('returns')}
                className="hover:text-[#14281D]"
              >
                {t('footerReturns')}
              </button>
              <button
                type="button"
                onClick={() => openSupportSection('terms')}
                className="hover:text-[#14281D]"
              >
                {t('footerTerms')}
              </button>
              <button
                type="button"
                onClick={() => openSupportSection('privacy')}
                className="hover:text-[#14281D]"
              >
                {t('footerPrivacy')}
              </button>
            </div>
          </div>

          <div className="md:pt-3 md:border-t md:border-[#E4EAE2] flex items-center justify-center sm:justify-between text-[11px] text-[#526058] text-center sm:text-left">
            <p>&copy; 2026 {SITE_CONTACT.legalEntityName}. {t('rightsReserved')}</p>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Thumb-Zone Tab Bar (60px height, <=15% sticky total) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] pb-safe bg-white/95 backdrop-blur-md border-t border-[#DCE3DA] grid grid-cols-6 items-center"
      >
        {(
          [
            { id: 'market', label: t('mobMarket'), Icon: Store },
            { id: 'buy', label: t('mobBuy'), Icon: ShoppingCart },
            { id: 'orders', label: t('mobOrders'), Icon: ClipboardList },
            { id: 'sms', label: t('mobSms'), Icon: MessageSquare },
            { id: 'sell', label: t('mobSell'), Icon: Sprout },
            { id: 'support', label: t('mobSupport'), Icon: LifeBuoy },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveView(id)}
              className={`h-full flex flex-col items-center justify-center transition-colors ${
                active ? 'text-[#1B6B3A] font-semibold' : 'text-[#526058]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[10px] leading-none mt-1 tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Floating Multi-Item Cart Bar (shows once buyer has added items; mobile-only on Buy page since sticky sidebar is visible on desktop) */}
      {(activeView === 'market' || activeView === 'buy') && cart.length > 0 && !isCartOpen && (
        <div
          className={`fixed bottom-[72px] md:bottom-6 left-4 right-4 md:left-auto md:right-8 z-30 ${
            activeView === 'buy' ? 'md:hidden' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="w-full md:w-auto min-h-[52px] px-5 py-3 rounded-2xl bg-[#14281D] text-white shadow-lg border border-[#2A4938] hover:bg-[#1B6B3A] transition-colors flex items-center justify-between md:justify-center gap-5"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
              <ShoppingBag className="w-4 h-4 text-[#A7E3B6]" />
              <span>
                {cart.length} {cart.length === 1 ? t('itemInCart') : t('itemsInCart')}
              </span>
            </span>
            <span className="inline-flex items-center gap-3">
              <span className="font-mono text-sm font-bold tabular-nums text-[#E5F4E8]">
                {formatPrice(
                  cart.reduce(
                    (sum, entry) => sum + entry.listing.pricePerUnit * entry.quantity,
                    0
                  )
                )}
              </span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#1B6B3A] text-white whitespace-nowrap">
                {t('checkoutArrow')}
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Modals & Drawers */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        suggestedListings={activeCatalog.filter(
          (l) =>
            l.farmerId === CENTRAL_HUB_ID &&
            l.availableQty >= l.minOrderQty &&
            !cart.some((c) => c.listing.id === l.id)
        ).slice(0, 4)}
        onAddSuggested={(listing) => handleAddToCart(listing, listing.minOrderQty)}
        focusCheckoutSignal={expressCheckoutSignal}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCart([])}
        isOnline={isOnline}
        lowBandwidth={lowBandwidth}
        quotaExceeded={gmpQuotaExceeded}
        pickupLocation={pickupLocation}
        onPickupLocationChange={handlePickupLocationChange}
        userLocation={userLocation}
        onUserLocationChange={handleUserLocationChange}
        isSignedIn={Boolean(user)}
        defaultBuyerName={user?.displayName || ''}
        defaultLandmark={savedLandmark}
        defaultPhone={savedPhone}
        onSignInRequest={() => void handleSignIn()}
        onSubmitOrder={handleSubmitCartOrder}
        onSwitchToSmsWithPrefill={(cmd) => {
          setSmsPrefill(cmd);
          setActiveView('sms');
        }}
        onOpenLegalPolicy={(policy) => openSupportSection(policy)}
        orders={allOrders}
      />

      <ProductDetailModal
        listing={selectedProduct}
        lowBandwidth={lowBandwidth}
        orders={allOrders}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onOrderNow={handleOrderNow}
        onOrderViaSms={(cmd) => {
          setSmsPrefill(cmd);
          setActiveView('sms');
        }}
      />

      {showIOSInstallModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 border border-[#DCE3DA]">
            <h3 className="font-display text-lg font-bold text-[#14281D]">
              Install HarvestLine on iPhone
            </h3>
            <p className="mt-2 text-sm text-[#4B5B51] leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong> for offline access.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSInstallModal(false)}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {isAssistantModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14281D]/60 backdrop-blur-xs p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="HarvestLine Support Assistant"
        >
          <div className="w-full max-w-2xl my-auto space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsAssistantModalOpen(false)}
                aria-label="Close assistant"
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white border border-[#DCE3DA] text-xs font-semibold text-[#14281D] inline-flex items-center gap-1.5 hover:bg-[#F8FAF7]"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>
            <SupportChatbot
              listings={activeCatalog}
              orders={allOrders}
              isOnline={isOnline}
              onJumpToView={(view) => {
                setActiveView(view);
                setIsAssistantModalOpen(false);
              }}
            />
          </div>
        </div>
      )}

      <OrderTrackerModal
        isOpen={isTrackerModalOpen}
        onClose={() => setIsTrackerModalOpen(false)}
        orders={allOrders}
        isSignedIn={Boolean(user)}
        isOnline={isOnline}
        onSignInRequest={() => void handleSignIn()}
        onOpenOrdersView={(orderId) => {
          setFocusedOrderId(orderId || null);
          setActiveView('orders');
        }}
        onOpenReceipt={(order) => setQuickReceiptOrder(order)}
        onTrackViaSms={(cmd) => {
          setSmsPrefill(cmd);
          setActiveView('sms');
        }}
      />

      <DeliveryReceiptModal
        order={quickReceiptOrder}
        isAuthenticated={Boolean(user)}
        onRequireSignIn={() => void handleSignIn()}
        onClose={() => setQuickReceiptOrder(null)}
      />

      {isLocationModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14281D]/55 backdrop-blur-xs p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Set Delivery Route (From to To)"
        >
          <div className="w-full max-w-lg my-auto rounded-2xl bg-white p-5 md:p-6 border border-[#DCE3DA] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#14281D]">
                  Delivery Route (From &rarr; To)
                </h3>
                <p className="text-xs text-[#4B5B51] mt-1 leading-relaxed">
                  Enter where your produce or fish is coming <strong>From</strong> (e.g., Makuyu Market, Keumbu Market) and <strong>To</strong> your delivery town (e.g., Murang&apos;a Town, Keroka). Tap GPS on either box to auto-detect your location.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(false)}
                aria-label="Close route modal"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#4B5B51] hover:bg-[#F1F5EF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <LocationRoutePicker
              origin={pickupLocation || { label: '', source: 'manual' }}
              destination={userLocation || { label: '', source: 'manual' }}
              onOriginChange={(next) => {
                handlePickupLocationChange(next);
                setPlannedRouteInfo(null);
              }}
              onDestinationChange={(next) => {
                handleUserLocationChange(next);
                setPlannedRouteInfo(null);
              }}
              onRouteComputed={(info) => {
                setPlannedRouteInfo(info);
              }}
              isOnline={isOnline}
              lowBandwidth={lowBandwidth}
              quotaExceeded={gmpQuotaExceeded}
            />

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4EAE2]">
              {pickupLocation?.label || userLocation?.label ? (
                <button
                  type="button"
                  onClick={() => {
                    setPickupLocation(null);
                    setUserLocation(null);
                    savePickupLocation(null);
                    saveUserLocation(null);
                    setPlannedRouteInfo(null);
                  }}
                  className="text-xs font-semibold text-[#526058] hover:text-[#B42318]"
                >
                  Clear Route
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  if (pickupLocation?.label && userLocation?.label) {
                    const distNote = plannedRouteInfo
                      ? ` (${plannedRouteInfo.distanceKm} km)`
                      : '';
                    showToast(
                      `Saved route: ${pickupLocation.label} → ${userLocation.label}${distNote}.`
                    );
                  } else if (userLocation?.label) {
                    showToast(`Destination set to ${userLocation.label}.`);
                  } else if (pickupLocation?.label) {
                    showToast(`Pickup market set to ${pickupLocation.label}.`);
                  }
                  setIsLocationModalOpen(false);
                }}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] transition-colors"
              >
                Save Route
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
