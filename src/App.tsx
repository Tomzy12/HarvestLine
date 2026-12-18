import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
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
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  ShoppingBag,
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
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  BLUEPRINT_LIMITS,
  PRODUCE_CATEGORIES,
  getStockState,
  type CartEntry,
  type DeliveryMode,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ProduceCategory,
  type ProduceListing,
  type ProduceOrder,
  type ProduceUnit,
  type QueuedOfflineOrder,
  type SmsLogEntry,
} from './types/marketplace';
import { HERO_HARVEST_IMAGE, STARTER_LISTINGS } from './data/starterListings';
import {
  clampSms,
  generateOrderCode,
  parseSmsCommand,
} from './utils/smsParser';
import { useOnlineStatus, usePWAInstall } from './hooks/useNetworkAndPWA';
import { ProduceVisual } from './components/ProduceVisual';
import { CartDrawer } from './components/CartDrawer';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SmsDeskView } from './components/SmsDeskView';
import { OrdersAndChatView } from './components/OrdersAndChatView';
import { SellerDeskView } from './components/SellerDeskView';

type ActiveView = 'market' | 'orders' | 'sms' | 'sell';

const STORAGE_KEYS = {
  lowBandwidth: 'harvestline_low_bandwidth_v1',
  cachedListings: 'harvestline_cached_listings_v1',
  offlineQueue: 'harvestline_offline_queue_v1',
  localSmsLogs: 'harvestline_sms_logs_v1',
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

  const [activeView, setActiveView] = useState<ActiveView>('market');
  const [lowBandwidth, setLowBandwidth] = useState<boolean>(() =>
    readStorageJson<boolean>(STORAGE_KEYS.lowBandwidth, false)
  );
  const [showIOSInstallModal, setShowIOSInstallModal] = useState(false);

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
  const [selectedProduct, setSelectedProduct] = useState<ProduceListing | null>(null);
  const [starterStockAdjustments, setStarterStockAdjustments] = useState<Record<string, number>>({});

  // Cart & Drawer
  const [cart, setCart] = useState<CartEntry[]>(() =>
    readStorageJson<CartEntry[]>(STORAGE_KEYS.cart, [])
  );
  const [isCartOpen, setIsCartOpen] = useState(false);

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

  // Non-blocking feedback banner
  const [toastMessage, setToastMessage] = useState('');

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 4500);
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
    if (!authReady || !user) return;

    const ensureProfileAndContact = async () => {
      const userPath = `users/${user.uid}`;
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (!userSnap.exists()) {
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
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }

      const contactPath = `users/${user.uid}/private/contact`;
      try {
        const contactSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'contact'));
        if (contactSnap.exists()) {
          const data = contactSnap.data();
          setSavedPhone(String(data.phone || ''));
          setSavedLandmark(String(data.defaultLandmark || ''));
          setSmsOptIn(Boolean(data.smsOptIn ?? true));
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, contactPath);
      }
    };

    void ensureProfileAndContact();
  }, [authReady, user]);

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
            imageKey: String(data.imageKey || 'tomatoes'),
            status: data.status === 'paused' ? 'paused' : 'active',
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        });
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
            imageKey: String(data.imageKey || 'tomatoes'),
            status: data.status === 'paused' ? 'paused' : 'active',
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        });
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
            paymentMethod: data.paymentMethod as PaymentMethod,
            paymentStatus: data.paymentStatus as PaymentStatus | undefined,
            paymentReference: data.paymentReference ? String(data.paymentReference) : undefined,
            payerHint: data.payerHint ? String(data.payerHint) : undefined,
            channel: data.channel || 'web',
            status: data.status as OrderStatus,
            deliveryNote: data.deliveryNote ? String(data.deliveryNote) : undefined,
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
            paymentMethod: data.paymentMethod as PaymentMethod,
            paymentStatus: data.paymentStatus as PaymentStatus | undefined,
            paymentReference: data.paymentReference ? String(data.paymentReference) : undefined,
            payerHint: data.payerHint ? String(data.payerHint) : undefined,
            channel: data.channel || 'web',
            status: data.status as OrderStatus,
            deliveryNote: data.deliveryNote ? String(data.deliveryNote) : undefined,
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

  // Effective catalog: live Firestore listings -> cached listings -> starter catalog
  const activeCatalog = useMemo<ProduceListing[]>(() => {
    const base =
      liveListings.length > 0
        ? liveListings
        : cachedListings.length > 0
          ? cachedListings
          : STARTER_LISTINGS.map((item) => ({
              ...item,
              availableQty: Math.max(
                0,
                item.availableQty - (starterStockAdjustments[item.id] || 0)
              ),
            }));
    return base;
  }, [liveListings, cachedListings, starterStockAdjustments]);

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
      paymentMethod: q.paymentMethod,
      paymentStatus: q.paymentStatus,
      paymentReference: q.paymentReference,
      payerHint: q.payerHint,
      channel: q.channel,
      status: 'pending',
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
      if (!term) return true;
      return (
        item.title.toLowerCase().includes(term) ||
        item.district.toLowerCase().includes(term) ||
        item.farmName.toLowerCase().includes(term) ||
        item.shortcode.toLowerCase().includes(term)
      );
    });
  }, [activeCatalog, searchQuery, selectedCategory]);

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

  const handleUpdateCartQty = (listingId: string, nextQty: number) => {
    setCart((prev) =>
      prev.map((c) =>
        c.listing.id === listingId ? { ...c, quantity: nextQty } : c
      )
    );
  };

  const handleRemoveCartItem = (listingId: string) => {
    setCart((prev) => prev.filter((c) => c.listing.id !== listingId));
  };

  const decrementOrderedStock = async (entries: CartEntry[]) => {
    for (const entry of entries) {
      if (entry.listing.isStarterFallback) {
        setStarterStockAdjustments((prev) => ({
          ...prev,
          [entry.listing.id]: (prev[entry.listing.id] || 0) + entry.quantity,
        }));
        continue;
      }
      const nextQty = Math.max(0, entry.listing.availableQty - entry.quantity);
      if (nextQty < entry.listing.availableQty) {
        try {
          await updateDoc(doc(db, 'listings', entry.listing.id), {
            availableQty: nextQty,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking if concurrent order reduced stock first
        }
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
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    paymentReference?: string;
    payerHint?: string;
    channel: 'web' | 'sms' | 'offline_sync';
  }): Promise<string> => {
    const orderCode = generateOrderCode();
    const boundedItems = payload.items.slice(0, BLUEPRINT_LIMITS.maxOrderItems).map((c) => ({
      listingId: c.listing.id,
      title: c.listing.title.slice(0, BLUEPRINT_LIMITS.maxTitleLength),
      unit: c.listing.unit,
      quantity: c.quantity,
      unitPrice: c.listing.pricePerUnit,
    }));
    const totalAmount = Number(
      boundedItems.reduce((s, i) => s + i.quantity * i.unitPrice, 0).toFixed(2)
    );
    const summaryText = boundedItems
      .map((i) => `${i.quantity} ${i.unit} ${i.title}`)
      .join(', ')
      .slice(0, BLUEPRINT_LIMITS.maxSummaryLength);

    try {
      await addDoc(collection(db, 'orders'), {
        orderCode,
        buyerId: payload.buyerId,
        buyerName: payload.buyerName.slice(0, BLUEPRINT_LIMITS.maxNameLength),
        farmerId: payload.farmerId,
        farmName: payload.farmName.slice(0, BLUEPRINT_LIMITS.maxFarmNameLength),
        items: boundedItems,
        summaryText,
        totalAmount,
        deliveryMode: payload.deliveryMode,
        deliveryLandmark: payload.deliveryLandmark.slice(
          0,
          BLUEPRINT_LIMITS.maxLandmarkLength
        ),
        paymentMethod: payload.paymentMethod,
        paymentStatus: payload.paymentStatus,
        ...(payload.paymentReference
          ? { paymentReference: payload.paymentReference }
          : {}),
        ...(payload.payerHint ? { payerHint: payload.payerHint } : {}),
        channel: payload.channel,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await decrementOrderedStock(payload.items);
      return orderCode;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'orders');
    }
  };

  const handleSubmitCartOrder = async (payload: {
    buyerName: string;
    deliveryMode: DeliveryMode;
    deliveryLandmark: string;
    paymentMethod: PaymentMethod;
    payerHint?: string;
    paymentReference?: string;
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

    if (!isOnline || !user) {
      const queued: QueuedOfflineOrder[] = [];
      for (const [farmerId, entries] of grouped.entries()) {
        const total = Number(
          entries
            .reduce((s, c) => s + c.quantity * c.listing.pricePerUnit, 0)
            .toFixed(2)
        );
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
          paymentMethod: payload.paymentMethod,
          paymentStatus,
          paymentReference: payload.paymentReference,
          payerHint: payload.payerHint,
          buyerName: payload.buyerName,
        });
      }
      setOfflineQueue((prev) => [...queued, ...prev]);
      setCart([]);
      setActiveView('sms');
      showToast('Saved to Offline Outbox. Sync when signal returns.');
      return;
    }

    const codes: string[] = [];
    for (const [farmerId, entries] of grouped.entries()) {
      const code = await persistSingleOrder({
        buyerId: user.uid,
        buyerName: payload.buyerName,
        farmerId,
        farmName: entries[0].listing.farmName,
        items: entries,
        deliveryMode: payload.deliveryMode,
        deliveryLandmark: payload.deliveryLandmark,
        paymentMethod: payload.paymentMethod,
        paymentStatus,
        paymentReference: payload.paymentReference,
        payerHint: payload.payerHint,
        channel: 'web',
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
          await addDoc(collection(db, 'orders'), {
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
            paymentMethod: item.paymentMethod,
            paymentStatus:
              item.paymentStatus ||
              (item.paymentMethod === 'Cash on Delivery' ? 'cod_due' : 'awaiting_payment'),
            ...(item.paymentReference ? { paymentReference: item.paymentReference } : {}),
            ...(item.payerHint ? { payerHint: item.payerHint } : {}),
            channel: item.channel,
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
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
    const parsed = parseSmsCommand(rawCommand, activeCatalog, allOrders);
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
          `CONFIRMED ${orderCode}: ${parsed.quantity} ${parsed.listing.unit} ${parsed.listing.title} ($${parsed.totalAmount.toFixed(2)}) via ${parsed.deliveryMode} to ${parsed.landmark}.`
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
          buyerName: user?.displayName || 'SMS Buyer',
        };
        setOfflineQueue((prev) => [queuedItem, ...prev]);
        reply = clampSms(
          `QUEUED OFFLINE: ${parsed.quantity} ${parsed.listing.unit} ${parsed.listing.shortcode} ($${parsed.totalAmount.toFixed(2)}) -> ${parsed.landmark}. Will sync once online${!user ? ' & signed in' : ''}.`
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
          `SMS SELL READY (${parsed.shortcode}): Sign in online to publish ${parsed.quantity} ${parsed.unit} ${parsed.title} at $${parsed.pricePerUnit.toFixed(2)}.`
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
    deliveryNote?: string
  ) => {
    if (!user) return;
    const orderRef = doc(db, 'orders', order.id);
    const isFarmer = order.farmerId === user.uid;
    try {
      if (isFarmer) {
        await updateDoc(orderRef, {
          status: nextStatus,
          ...(deliveryNote !== undefined ? { deliveryNote } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(orderRef, {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Order ${order.orderCode} updated to ${nextStatus.replace('_', ' ')}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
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
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentStatus: 'receipt_submitted',
        paymentReference: receiptCode
          .toUpperCase()
          .slice(0, BLUEPRINT_LIMITS.maxPaymentRefLength),
        updatedAt: serverTimestamp(),
      });
      showToast(`Submitted ${order.paymentMethod} receipt ${receiptCode} for ${order.orderCode}.`);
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
    imageKey: string;
  }) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'listings'), {
        farmerId: user.uid,
        farmerName: payload.farmerName,
        farmName: payload.farmName,
        district: payload.district,
        shortcode: payload.shortcode,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        unit: payload.unit,
        pricePerUnit: payload.pricePerUnit,
        availableQty: payload.availableQty,
        minOrderQty: payload.minOrderQty,
        harvestLabel: payload.harvestLabel,
        deliveryModes: payload.deliveryModes,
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
      for (const item of STARTER_LISTINGS) {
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
          imageKey: item.imageKey,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Published 6 regional farm harvests to live database.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'listings');
    }
  };

  const cartCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);

  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#14281D] flex flex-col pb-20 md:pb-0">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F8FAF7]/95 backdrop-blur-sm border-b border-[#DCE3DA]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-13 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('market')}
            className="font-display text-xl font-bold tracking-tight text-[#14281D] whitespace-nowrap shrink-0 text-left"
          >
            HarvestLine
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5B51]"
          >
            {(
              [
                { id: 'market', label: 'Market' },
                { id: 'orders', label: 'Orders' },
                { id: 'sms', label: 'SMS Desk' },
                { id: 'sell', label: 'Sell Produce' },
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
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="min-h-[40px] md:min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs md:text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">Order Bag ({cartCount})</span>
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
                <span>Offline Mode · Cached catalog &amp; local SMS queue active</span>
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
              <span>
                {lowBandwidth ? 'Low-Bandwidth Lite: On (0 KB Images)' : 'Switch to Low-Bandwidth Mode'}
              </span>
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
          </div>

          <div className="flex items-center gap-2.5">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#F1F5EF] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#1B6B3A]" />
                <span>Install App</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSInstallModal(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-[#14281D] font-semibold hover:bg-[#F1F5EF] whitespace-nowrap"
              >
                Install on iPhone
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
                  <span>Sign Out</span>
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
                <span>Sign In</span>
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
                  Direct Farm-to-Buyer Marketplace · Online &amp; SMS Access
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold text-[#14281D] leading-[1.12] tracking-tight text-balance">
                  Fresh farm harvests ordered online or by plain SMS
                </h1>
                <p className="text-base text-[#4B5B51] leading-relaxed max-w-xl">
                  Buy directly from smallholder growers with real-time delivery coordination—or switch to zero-image Lite Mode and offline SMS shortcodes when rural mobile coverage drops.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#produce-catalog"
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center whitespace-nowrap"
                  >
                    Browse Today&apos;s Harvests
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveView('sms')}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] text-sm font-semibold hover:bg-[#F1F5EF] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4 text-[#1B6B3A]" />
                    <span>Order via Offline SMS</span>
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
                        Zero-Image Fast Browse Active
                      </h2>
                      <p className="mt-2 text-sm text-[#4B5B51] leading-relaxed">
                        Photos are suppressed to save mobile data. Tap any produce row below to add to bag, or text an SMS code directly.
                      </p>
                    </div>
                    <div className="pt-4 border-t border-[#E4EAE2] grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-[#526058]">SMS Gateway</span>
                        <p className="mt-0.5 font-mono font-semibold text-[#14281D]">
                          +254 700 427 837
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
                <p className="text-xs text-[#526058]">Active Farm Harvests</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
                  {activeCatalog.length} Lots Ready
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526058]">Delivery Channels</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
                  3 Pickup &amp; Hubs
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526058]">2G SMS Order Size</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
                  &le; 160 Chars
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526058]">Payment Options</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14281D]">
                  M-Pesa · Airtel · COD
                </p>
              </div>
            </section>

            {/* Produce Catalog */}
            <section id="produce-catalog" className="space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tomatoes, maize, Nakuru, or TOM1..."
                    className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                  />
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
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="bg-white border border-[#DCE3DA] rounded-2xl p-10 text-center">
                  <p className="text-base font-semibold text-[#14281D]">
                    No produce matches &ldquo;{searchQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                    }}
                    className="mt-3 min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] text-xs font-semibold text-[#1B6B3A] hover:bg-[#F8FAF7]"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : lowBandwidth ? (
                /* Ultra-Compact Low-Bandwidth List Rows */
                <div className="bg-white border border-[#DCE3DA] rounded-2xl divide-y divide-[#E4EAE2]">
                  {filteredCatalog.map((item) => {
                    const stock = getStockState(item.availableQty, item.minOrderQty);
                    const isOut = stock.state === 'out_of_stock';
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
                                ? 'Out of Stock'
                                : `${stock.label} (${item.availableQty} ${item.unit})`}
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

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span className="font-mono text-base font-bold tabular-nums text-[#14281D]">
                            ${item.pricePerUnit.toFixed(2)}/{item.unit}
                          </span>
                          <button
                            type="button"
                            disabled={isOut}
                            onClick={() => handleAddToCart(item, item.minOrderQty)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            {isOut ? 'Out of Stock' : `+ ${item.minOrderQty} ${item.unit}`}
                          </button>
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
                              <span>{item.category}</span>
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

                        <div className="px-4 py-3.5 mt-2 border-t border-[#F0F4EE] flex items-center justify-between gap-3">
                          <div>
                            <span className="font-mono text-base font-bold tabular-nums text-[#14281D]">
                              ${item.pricePerUnit.toFixed(2)}
                            </span>
                            <span className="text-xs text-[#526058]">
                              /{item.unit}
                            </span>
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
                                ? 'Out of Stock'
                                : `${stock.label} · ${item.availableQty} ${item.unit}`}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={isOut}
                            onClick={() => handleAddToCart(item, item.minOrderQty)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] disabled:bg-[#9BA89E] disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            {isOut ? (
                              <span>Out of Stock</span>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add {item.minOrderQty} {item.unit}</span>
                              </>
                            )}
                          </button>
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
                <p className="text-xs font-semibold text-[#1B6B3A]">02. Direct Delivery Chat</p>
                <h3 className="mt-1.5 font-display text-lg font-bold text-[#14281D]">
                  Coordinate junctions &amp; riders
                </h3>
                <p className="mt-1.5 text-sm text-[#4B5B51] leading-relaxed">
                  Each order opens a dedicated coordination thread with one-tap status updates from farm packing to market hub drop-off.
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
            </section>
          </div>
        )}

        {/* VIEW 2: ORDERS & DELIVERY CHAT */}
        {activeView === 'orders' && (
          <OrdersAndChatView
            orders={allOrders}
            currentUserId={user?.uid || null}
            authReady={authReady}
            isOnline={isOnline}
            onSignInRequest={() => void handleSignIn()}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onUpdateLandmark={handleUpdateLandmark}
            onSubmitPaymentReceipt={handleSubmitPaymentReceipt}
            onConfirmPaymentReceived={handleConfirmPaymentReceived}
            onSendMessage={handleSendOrderMessage}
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
            savedPhone={savedPhone}
            savedLandmark={savedLandmark}
            smsOptIn={smsOptIn}
            onSignInRequest={() => void handleSignIn()}
            onPublishListing={handlePublishListing}
            onUpdateListingDetails={handleUpdateListingDetails}
            onSaveContactPrefs={handleSaveContactPrefs}
            onSeedStarterHarvests={handleSeedStarterHarvests}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="hidden md:block border-t border-[#DCE3DA] bg-white">
        <div className="max-w-7xl mx-auto px-8 py-5 flex items-center justify-between text-xs text-[#526058]">
          <span>HarvestLine — Direct Farm Produce &amp; Rural SMS Marketplace</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('sms')}
              className="hover:text-[#14281D]"
            >
              SMS Shortcodes
            </button>
            <button
              type="button"
              onClick={() => setActiveView('sell')}
              className="hover:text-[#14281D]"
            >
              Farmer Portal
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Thumb-Zone Tab Bar (60px height, <=15% sticky total) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] pb-safe bg-white/95 backdrop-blur-md border-t border-[#DCE3DA] grid grid-cols-4 items-center"
      >
        {(
          [
            { id: 'market', label: 'Market', Icon: Store },
            { id: 'orders', label: 'Orders', Icon: ClipboardList },
            { id: 'sms', label: 'SMS', Icon: MessageSquare },
            { id: 'sell', label: 'Sell', Icon: Sprout },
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
              <Icon className="w-5 h-5" />
              <span className="text-[11px] leading-none mt-1 tracking-tight">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCart([])}
        isOnline={isOnline}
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
      />

      <ProductDetailModal
        listing={selectedProduct}
        lowBandwidth={lowBandwidth}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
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
    </div>
  );
}
