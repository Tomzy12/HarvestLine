export type LanguageCode = 'en' | 'sw';

export const LANGUAGE_STORAGE_KEY = 'harvestline_lang_v1';

export function readSavedLanguage(): LanguageCode {
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return raw === 'sw' ? 'sw' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(lang: LanguageCode): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore storage quota errors
  }
}

export const TRANSLATIONS = {
  en: {
    // Top bar & Navigation
    navMarket: 'Market',
    navPrices: 'Prices',
    navPlans: 'Plans & Pools',
    navBuy: 'Buy Produce',
    navOrders: 'Orders',
    navSms: 'SMS Desk',
    navSell: 'Sell Produce',
    navSupport: 'Support',
    navAssistant: 'Ask Assistant',
    orderBag: 'Bag',
    orderBagFull: 'Order ',

    // Mobile bottom tabs
    mobMarket: 'Market',
    mobBuy: 'Buy',
    mobOrders: 'Orders',
    mobSms: 'SMS',
    mobSell: 'Sell',
    mobSupport: 'Help',

    // Workspace bar
    offlineMode: 'Offline Mode · Cached catalog & local SMS queue active',
    liteOn: 'Low-Bandwidth Lite: On (0 KB Images)',
    liteOff: 'Switch to Low-Bandwidth Mode',
    trackOrder: 'Track Order',
    marketPrices: 'Market Prices',
    plansAndPools: 'Plans & Pools',
    setRoute: 'Set Route (From → To)',
    installApp: 'Install App',
    installIOS: 'Install on iPhone',
    signIn: 'Sign In',
    signOut: 'Sign Out',

    // Hero
    heroKicker: 'Urban Doorstep Groceries · Rural Online & SMS Access',
    heroTitle: 'Fresh farm groceries delivered to your doorstep—or ordered by SMS',
    heroSubtitle:
      'Tap Order Now on any harvest to jump straight into doorstep delivery checkout with M-Pesa STK Push Escrow, Airtel Money, or Cash on Delivery—or switch to zero-image Lite Mode and offline SMS shortcodes anywhere.',
    heroShopBtn: 'Shop & Express Checkout',
    heroCheckoutBag: 'Checkout Bag',
    heroSmsBtn: 'Order via Offline SMS',
    liteTitle: 'Zero-Image Fast Browse Active',
    liteDesc:
      'Photos are suppressed to save mobile data. Tap any produce row below to add to bag, or text an SMS code directly.',

    // 4-Column Marketplace Strip
    kpiLots: 'Active Farm Harvests',
    kpiLotsSuffix: 'Lots Ready',
    kpiChannels: 'Delivery Channels',
    kpiChannelsVal: 'Doorstep & 11 Hubs',
    kpiSms: '2G SMS Order Size',
    kpiSmsVal: '≤ 160 Chars',
    kpiPay: 'Payment Options',
    kpiPayVal: 'M-Pesa Escrow · Airtel · COD',

    // Catalog filters & cards
    searchPlaceholder: 'Search tomatoes, maize, tilapia, Central Hub, or PFSP...',
    sizeAll: 'All Sizes',
    sizeSmall: 'Small Packs',
    sizeBulk: 'Bulk Lots',
    noProduceMatch: 'No produce matches your current filters',
    resetFilters: 'Reset Filters',
    outOfStock: 'Out of Stock',
    inStock: 'In Stock',
    lowStock: 'Low Stock',
    addPrefix: 'Add',
    toCartSuffix: 'to Cart',
    viewCart: 'View Cart',
    details: 'Details',
    itemsInCart: 'items in cart',
    itemInCart: 'item in cart',
    checkoutArrow: 'Checkout →',

    // Produce categories
    catAll: 'All',
    catVegetables: 'Vegetables',
    catGrains: 'Grains',
    catFruits: 'Fruits',
    catTubers: 'Tubers',
    catLegumes: 'Legumes',
    catDairy: 'Dairy & Eggs',
    catFish: 'Fish & Seafood',

    // Orders & Escrow
    ordersKicker: 'Order Tracking, Escrow Payments & Dispatch',
    ordersTitle: 'Orders & Delivery Coordination',
    scanQrTag: 'Scan QR Tag',
    filterAll: 'All Orders',
    filterActive: 'Active',
    filterCompleted: 'Completed',
    ordersSearchPlaceholder: 'Track by order code (HL-...), receipt, or produce...',
    payWithStkBtn: 'Pay via M-Pesa STK Push (Escrow)',
    escrowHeldTitle: 'Escrow Protected — Funds Held Safely',
    escrowHeldDesc:
      'Funds are locked in escrow and release automatically to the farmer only after you confirm delivery or they scan your Handover QR / PIN.',
    escrowReleasedTitle: 'Escrow Released to Farmer',
    escrowRefundPendingTitle: 'Escrow Frozen — Under Claim Review',
    confirmReleaseBtn: 'Confirm Received & Release Escrow',
    verifyReleaseBtn: 'Verify PIN & Release Escrow',

    // Market Prices
    pricesKicker: 'Live Farm Listings · Kenya Wholesale Reference Benchmarks',
    pricesTitle: 'Market Prices & Regional Trends',
    pricesSubtitle:
      'Compare live asking prices on HarvestLine against weekly wholesale reference bands across six Kenyan aggregation hubs. Farmers price competitively; buyers spot fair value before placing an order.',

    // Footer
    footerTagline: 'Direct Farm Produce & Rural SMS Marketplace',
    footerAbout: 'About',
    footerServices: 'Services',
    footerHelp: 'Help & FAQ',
    footerContact: 'Contact Us',
    footerAssistant: 'Assistant',
    footerSms: 'SMS Shortcodes',
    footerPrices: 'Market Prices',
    footerPlans: 'Plans & Pools',
    footerBuy: 'Buy Produce',
    footerSell: 'Farmer Portal',
    footerReturns: 'Return Policy',
    footerTerms: 'Terms of Use',
    footerPrivacy: 'Privacy Policy',
    rightsReserved: 'All rights reserved.',

    // Plans & Freight Pools
    plansKicker: 'Recurring Deliveries · Guaranteed Farm Offtake · Shared Freight',
    plansTitle: 'Subscriptions, Pre-Orders & Shared Freight Pools',
    plansSubtitle:
      'Set up weekly produce or fish deliveries for homes and hotels, reserve upcoming harvests before picking, or pool pickup and lorry space from any Kenyan hub to split delivery fees.',
    tabRecurring: 'Recurring & Pre-Orders',
    tabPools: 'Shared Freight Pools',
    subscribeBtn: 'Subscribe Plan',
    reserveHarvestBtn: 'Reserve Harvest',
    joinPoolBtn: 'Join Pool & Split Fee',
    createPoolBtn: 'Start Freight Pool',
    leavePoolBtn: 'Leave Pool',
    activeSubsTitle: 'My Recurring Basket Plans',
    myPreOrdersTitle: 'My Pre-Orders & Farmer Reservations',
    openPoolsTitle: 'Open Hub Pickup & Lorry Pools',

    // Order statuses
    statusPending: 'Pending Confirmation',
    statusConfirmed: 'Confirmed',
    statusPacked: 'Packed at Farm',
    statusInTransit: 'In Transit',
    statusDelivered: 'Delivered',
    statusDisputed: 'Disputed',
    statusCancelled: 'Cancelled',

    // Trust, Ledger & Price Alerts
    trustBadgeTitle: 'Trust Profile',
    trustCompleted: 'Deliveries',
    trustOnTime: 'On-Time Rate',
    trustClaimRate: 'Return-Claim Rate',
    trustHubVerified: 'Hub Verified',
    ledgerTabTitle: 'Farm Ledger & SACCO',
    ledgerTitle: 'Simple Farm Ledger & Co-op / SACCO Statement',
    ledgerDownloadPdf: 'Download Monthly PDF',
    morningFeedTitle: 'Daily Morning Hub Price Feeds',
    postMorningPrice: 'Post Morning Price',
    priceAlertsTitle: 'My Target Price Alerts',
    createAlertBtn: 'Set Price Alert',
  },
  sw: {
    // Top bar & Navigation
    navMarket: 'Soko',
    navPrices: 'Bei',
    navPlans: 'Mipango & Mizigo',
    navBuy: 'Nunua',
    navOrders: 'Oda',
    navSms: 'SMS',
    navSell: 'Uza',
    navSupport: 'Msaada',
    navAssistant: 'Msaidizi',
    orderBag: 'Kikapu',
    orderBagFull: '',

    // Mobile bottom tabs
    mobMarket: 'Soko',
    mobBuy: 'Nunua',
    mobOrders: 'Oda',
    mobSms: 'SMS',
    mobSell: 'Uza',
    mobSupport: 'Msaada',

    // Workspace bar
    offlineMode: 'Hali ya Nje ya Mtandao · Orodha iliyohifadhiwa & foleni ya SMS inafanya kazi',
    liteOn: 'Data Chini: Imewashwa (Picha 0 KB)',
    liteOff: 'Washa Hali ya Data Chini',
    trackOrder: 'Fuatilia Oda',
    marketPrices: 'Bei za Soko',
    plansAndPools: 'Mipango & Mizigo',
    setRoute: 'Weka Njia (Toka → Hadi)',
    installApp: 'Pakua App',
    installIOS: 'Weka kwenye iPhone',
    signIn: 'Ingia',
    signOut: 'Toka',

    // Hero
    heroKicker: 'Mboga & Vyakula Mlangoni · Mtandaoni & Kwa SMS Popote',
    heroTitle: 'Mazao safi ya shambani hadi mlangoni pako—au agiza kwa SMS',
    heroSubtitle:
      'Bofya Agiza Sasa kwenye zao lolote kulipa haraka kwa M-Pesa STK Push (Escrow), Airtel Money, au Fedha Taslimu ukipokea—au tumia Hali ya Data Chini na nambari fupi za SMS bila intaneti.',
    heroShopBtn: 'Nunua & Lipa Haraka',
    heroCheckoutBag: 'Lipa Kikapu',
    heroSmsBtn: 'Agiza kwa SMS',
    liteTitle: 'Hali ya Data Chini Bila Picha Inafanya Kazi',
    liteDesc:
      'Picha zimefichwa kuokoa bando. Gusa bidhaa yoyote hapa chini kuweka kikapuni au tuma ujumbe wa SMS moja kwa moja.',

    // 4-Column Marketplace Strip
    kpiLots: 'Mazao Yanayopatikana',
    kpiLotsSuffix: 'Mizigo Tayari',
    kpiChannels: 'Njia za Uwasilishaji',
    kpiChannelsVal: 'Mlangoni & Vituo 11',
    kpiSms: 'Ukubwa wa SMS (2G)',
    kpiSmsVal: '≤ Herufi 160',
    kpiPay: 'Njia za Malipo',
    kpiPayVal: 'M-Pesa Escrow · Airtel · COD',

    // Catalog filters & cards
    searchPlaceholder: 'Tafuta nyanya, mahindi, tilapia, Kituo Kikuu, au PFSP...',
    sizeAll: 'Ukubwa Wote',
    sizeSmall: 'Pakiti Ndogo',
    sizeBulk: 'Jumla',
    noProduceMatch: 'Hakuna mazao yanayolingana na vichujio vyako',
    resetFilters: 'Futa Vichujio',
    outOfStock: 'Imeisha',
    inStock: 'Inapatikana',
    lowStock: 'Imebaki Kidogo',
    addPrefix: 'Weka',
    toCartSuffix: 'Kikapuni',
    viewCart: 'Ona Kikapu',
    details: 'Maelezo',
    itemsInCart: 'bidhaa kikapuni',
    itemInCart: 'bidhaa kikapuni',
    checkoutArrow: 'Lipa →',

    // Produce categories
    catAll: 'Zote',
    catVegetables: 'Mboga',
    catGrains: 'Nafaka',
    catFruits: 'Matunda',
    catTubers: 'Mizizi',
    catLegumes: 'Maharage',
    catDairy: 'Maziwa & Mayai',
    catFish: 'Samaki',

    // Orders & Escrow
    ordersKicker: 'Ufuatiliaji wa Oda, Malipo ya Escrow & Usafirishaji',
    ordersTitle: 'Oda & Uratibu wa Uwasilishaji',
    scanQrTag: 'Skani QR',
    filterAll: 'Oda Zote',
    filterActive: 'Zinaendelea',
    filterCompleted: 'Zimekamilika',
    ordersSearchPlaceholder: 'Tafuta kwa nambari ya oda (HL-...), risiti, au zao...',
    payWithStkBtn: 'Lipa kwa M-Pesa STK Push (Escrow)',
    escrowHeldTitle: 'Escrow Imehifadhiwa — Pesa Ziko Salama',
    escrowHeldDesc:
      'Pesa zimehifadhiwa salama na zitatumwa kwa mkulima pekee baada ya kuthibitisha kupokea mzigo au kuskani QR / PIN yako ya makabidhiano.',
    escrowReleasedTitle: 'Malipo ya Escrow Yametumwa kwa Mkulima',
    escrowRefundPendingTitle: 'Escrow Imesitishwa — Inakaguliwa',
    confirmReleaseBtn: 'Thibitisha & Achilia Escrow',
    verifyReleaseBtn: 'Thibitisha PIN & Achilia Escrow',

    // Market Prices
    pricesKicker: 'Orodha Halisi · Bei za Jumla za Marejeleo Kenya',
    pricesTitle: 'Bei za Soko & Mwenendo wa Kikanda',
    pricesSubtitle:
      'Linganisha bei za sasa kwenye HarvestLine na viwango vya jumla vya wiki katika vituo sita vya Kenya. Wakulima huweka bei shindani; wanunuzi huona thamani halisi.',

    // Footer
    footerTagline: 'Soko la Moja kwa Moja la Mazao & SMS Vijijini',
    footerAbout: 'Kuhusu',
    footerServices: 'Huduma',
    footerHelp: 'Msaada & Maswali',
    footerContact: 'Wasiliana Nasi',
    footerAssistant: 'Msaidizi',
    footerSms: 'Nambari za SMS',
    footerPrices: 'Bei za Soko',
    footerPlans: 'Mipango & Mizigo',
    footerBuy: 'Nunua Mazao',
    footerSell: 'Ukurasa wa Mkulima',
    footerReturns: 'Sera ya Kurudisha',
    footerTerms: 'Masharti',
    footerPrivacy: 'Faragha',
    rightsReserved: 'Haki zote zimehifadhiwa.',

    // Plans & Freight Pools
    plansKicker: 'Vikapu vya Kila Wiki · Agizo la Mapema · Usafiri wa Pamoja',
    plansTitle: 'Mipango ya Vikapu, Oda za Mapema & Mizigo ya Pamoja',
    plansSubtitle:
      'Panga uwasilishaji wa mazao au samaki kila wiki kwa nyumba na hoteli, weka nafasi ya mavuno kabla ya kuvunwa, au unganisha mzigo kwenye pickup/lori kutoka vituo vya Kenya kugawana nauli.',
    tabRecurring: 'Vikapu & Oda za Mapema',
    tabPools: 'Mizigo ya Pamoja',
    subscribeBtn: 'Jiandikishe Mpango',
    reserveHarvestBtn: 'Weka Nafasi ya Mavuno',
    joinPoolBtn: 'Jiunge & Gawana Nauli',
    createPoolBtn: 'Anzisha Mzigo wa Pamoja',
    leavePoolBtn: 'Ondoka kwenye Mzigo',
    activeSubsTitle: 'Mipango Yangu ya Vikapu',
    myPreOrdersTitle: 'Oda Zangu za Mapema & za Shamba',
    openPoolsTitle: 'Mizigo ya Pamoja Iliyo Wazi',

    // Order statuses
    statusPending: 'Inasubiri Uthibitisho',
    statusConfirmed: 'Imethibitishwa',
    statusPacked: 'Imepakiwa Shambani',
    statusInTransit: 'Iko Njiani',
    statusDelivered: 'Imefika',
    statusDisputed: 'Ina Mzozo',
    statusCancelled: 'Imeghairiwa',

    // Trust, Ledger & Price Alerts
    trustBadgeTitle: 'Wasifu wa Uaminifu',
    trustCompleted: 'Usafirishaji',
    trustOnTime: 'Kufika kwa Wakati',
    trustClaimRate: 'Kiwango cha Madai',
    trustHubVerified: 'Imethibitishwa',
    ledgerTabTitle: 'Daftari & SACCO',
    ledgerTitle: 'Daftari la Shamba & Taarifa ya SACCO / Ushirika',
    ledgerDownloadPdf: 'Pakua PDF ya Mwezi',
    morningFeedTitle: 'Bei za Asubuhi kutoka Vituoni',
    postMorningPrice: 'Weka Bei ya Asubuhi',
    priceAlertsTitle: 'Arifa Zangu za Bei Lengwa',
    createAlertBtn: 'Weka Arifa ya Bei',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

export function getCategoryLabel(category: string, lang: LanguageCode): string {
  const dict = TRANSLATIONS[lang];
  switch (category) {
    case 'All':
      return dict.catAll;
    case 'Vegetables':
      return dict.catVegetables;
    case 'Grains':
      return dict.catGrains;
    case 'Fruits':
      return dict.catFruits;
    case 'Tubers':
      return dict.catTubers;
    case 'Legumes':
      return dict.catLegumes;
    case 'Dairy & Eggs':
      return dict.catDairy;
    case 'Fish & Seafood':
      return dict.catFish;
    default:
      return category;
  }
}

export function getOrderStatusLabel(status: string, lang: LanguageCode): string {
  const dict = TRANSLATIONS[lang];
  switch (status) {
    case 'pending':
      return dict.statusPending;
    case 'confirmed':
      return dict.statusConfirmed;
    case 'packed':
      return dict.statusPacked;
    case 'in_transit':
      return dict.statusInTransit;
    case 'delivered':
      return dict.statusDelivered;
    case 'disputed':
      return dict.statusDisputed;
    case 'cancelled':
      return dict.statusCancelled;
    default:
      return status;
  }
}

export function getStockBadgeLabel(
  state: 'in_stock' | 'low_stock' | 'out_of_stock',
  lang: LanguageCode
): string {
  const dict = TRANSLATIONS[lang];
  if (state === 'out_of_stock') return dict.outOfStock;
  if (state === 'low_stock') return dict.lowStock;
  return dict.inStock;
}
