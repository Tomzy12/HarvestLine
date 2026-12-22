import React, { useState } from 'react';
import {
  Search,
  ChevronDown,
  ChevronUp,
  PhoneCall,
  Send,
  CheckCircle2,
  MapPin,
  Clock,
  Globe,
  ExternalLink,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  MOBILE_MONEY_CHANNELS,
  SUPPORT_TOPICS,
  type ProduceListing,
  type ProduceOrder,
  type SupportInquiry,
  type SupportTopic,
} from '../types/marketplace';
import { SITE_CONTACT } from '../config/siteContact';
import { SupportChatbot } from './SupportChatbot';
import { BrandLogo } from './BrandLogo';
import { LegalPoliciesPanel } from './LegalPoliciesPanel';

export type SupportSectionTab =
  | 'about'
  | 'services'
  | 'help'
  | 'contact'
  | 'assistant'
  | 'returns'
  | 'terms'
  | 'privacy';

interface InfoAndSupportViewProps {
  initialTab?: SupportSectionTab;
  listings: ProduceListing[];
  orders: ProduceOrder[];
  inquiries: SupportInquiry[];
  isOnline: boolean;
  currentUserId: string | null;
  defaultName: string;
  defaultContact: string;
  onSignInRequest: () => void;
  onSubmitInquiry: (payload: {
    senderName: string;
    contactChannel: string;
    topic: SupportTopic;
    orderCode?: string;
    message: string;
  }) => Promise<void>;
  onNavigateView: (view: 'market' | 'orders' | 'sms' | 'sell') => void;
  onOpenTracker?: () => void;
}

const HELP_ARTICLES = [
  {
    id: 'sms-ordering',
    category: 'Offline & 2G SMS',
    question: 'How do I order farm produce without mobile internet?',
    answer: `Text our SMS gateway (${SITE_CONTACT.smsGateway}) using any basic phone: "ORD <QTY> <CODE> <LANDMARK>". For example, "ORD 3 TOM1 NAKURU STAGE" orders 3 crates of Tomatoes to Nakuru Stage. Check prices with "PRICE TOM1" or track orders with "STATUS HL-1234".`,
  },
  {
    id: 'low-bandwidth',
    category: 'Offline & 2G SMS',
    question: 'What does Low-Bandwidth Lite Mode do?',
    answer:
      'Lite Mode removes all product photography (0 KB image downloads) and switches the Market into a clean text list with shortcodes, stock levels, and one-tap cart controls. HarvestLine also caches the catalog on-device so you can draft orders offline.',
  },
  {
    id: 'mpesa-airtel',
    category: 'Payments',
    question: 'How do M-Pesa, Airtel Money, and Cash on Delivery work?',
    answer: `At checkout, pick M-Pesa (Paybill ${MOBILE_MONEY_CHANNELS.mpesa.paybill} / Dial ${MOBILE_MONEY_CHANNELS.mpesa.ussd}), Airtel Money (Merchant ${MOBILE_MONEY_CHANNELS.airtel.merchantCode} / Dial ${MOBILE_MONEY_CHANNELS.airtel.ussd}), or Cash on Delivery. Use your Order Code as the account number, then paste your transaction receipt code inside Orders so the farmer can verify and confirm payment.`,
  },
  {
    id: 'delivery-tracking',
    category: 'Orders & Receipts',
    question: 'How do I track my doorstep or hub delivery step by step?',
    answer:
      'Tap "Track Order" at the top of the workspace or open the Orders tab and search by Order Code (e.g. HL-4821K) or Receipt Code. You will see a 5-step live progress timeline (Placed -> Confirmed -> Packed -> In Transit -> Delivered), destination details, and farmer rider checkpoints. On 2G/SMS, text "TRACK <ORDER-CODE>" to our SMS gateway.',
  },
  {
    id: 'delivery-receipts',
    category: 'Orders & Receipts',
    question: 'How do I generate an online delivery receipt?',
    answer:
      'Once your order is dispatched (In Transit) or marked Delivered & Confirmed, open the Orders tab, select that order, and click "Generate Receipt". You can tap Save PDF to download a formatted PDF directly, print cleanly, download an HTML file, or copy a compact text receipt for SMS or WhatsApp.',
  },
  {
    id: 'seller-stock',
    category: 'Farmers & Sellers',
    question: 'How does stock tracking prevent overselling?',
    answer:
      'Farmers enter available quantities in Sell Produce (Seller Desk). As buyers place orders, stock reduces automatically and displays In Stock, Low Stock, or Out of Stock. When stock reaches 0 or falls below minimum order quantity, the Add button disables automatically until restocked.',
  },
  {
    id: 'small-packs-baskets',
    category: 'Doorstep & Variety',
    question: 'Can I buy small quantities of many different items in one order?',
    answer:
      'Yes! Use the One-Tap Variety Baskets at the top of the Market or filter the catalog to "Small Packs" to pick exact household amounts (1 kg, 1 bunch, 1 liter, or fish per piece) from the HarvestLine Central Hub. All Central Hub small-pack items combine into one order code, one payment reference, one 4-digit handover PIN, and one doorstep drop.',
  },
  {
    id: 'return-reject-policy',
    category: 'Agreements & Returns',
    question: 'What if delivered produce or fish is wrong, stale, short-weighted, or tampered with?',
    answer:
      'Withhold your 4-digit Handover PIN and open Orders -> Reject / Return Item. Fresh fish has a 2-hour inspection window, fresh produce/dairy has 4 hours, and dry bulk grains/tubers have 24 hours. Bulk orders automatically attach a co-signed Seller–Buyer Trade Agreement (AGR-HL-...) documenting exact items, quantities, and anti-manipulation terms.',
  },
];

export const InfoAndSupportView: React.FC<InfoAndSupportViewProps> = ({
  initialTab = 'about',
  listings,
  orders,
  inquiries,
  isOnline,
  currentUserId,
  defaultName,
  defaultContact,
  onSignInRequest,
  onSubmitInquiry,
  onNavigateView,
  onOpenTracker,
}) => {
  const [activeTab, setActiveTab] = useState<SupportSectionTab>(initialTab);
  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>(HELP_ARTICLES[0].id);

  // Contact form state
  const [senderName, setSenderName] = useState(defaultName);
  const [contactChannel, setContactChannel] = useState(defaultContact);
  const [topic, setTopic] = useState<SupportTopic>('Order & Delivery');
  const [orderCode, setOrderCode] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formNotice, setFormNotice] = useState('');

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const filteredFaqs = HELP_ARTICLES.filter((item) => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName.trim() || contactChannel.trim().length < 3 || message.trim().length < 5) {
      setFormNotice('Please enter your name, phone/email, and a message (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    setFormNotice('');
    try {
      await onSubmitInquiry({
        senderName: senderName.trim().slice(0, BLUEPRINT_LIMITS.maxNameLength),
        contactChannel: contactChannel.trim().slice(0, BLUEPRINT_LIMITS.maxContactChannelLength),
        topic,
        orderCode: orderCode.trim().toUpperCase().slice(0, 24) || undefined,
        message: message.trim().slice(0, BLUEPRINT_LIMITS.maxInquiryMessageLength),
      });
      setMessage('');
      setOrderCode('');
      setFormNotice(
        isOnline && currentUserId
          ? 'Support inquiry saved to your HarvestLine account.'
          : 'Inquiry saved locally on this device. Sign in when online to sync.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DCE3DA] pb-5">
        <div>
          <p className="text-xs font-semibold text-[#1B6B3A]">
            Platform Information, Guides &amp; Direct Support
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#14281D] tracking-tight">
            About, Services &amp; Support Center
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Support Sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl self-start"
        >
          {(
            [
              { id: 'about', label: 'About' },
              { id: 'services', label: 'Services' },
              { id: 'help', label: 'Help & FAQ' },
              { id: 'contact', label: 'Contact Us' },
              { id: 'assistant', label: 'Assistant' },
              { id: 'returns', label: 'Return Policy' },
              { id: 'terms', label: 'Terms of Use' },
              { id: 'privacy', label: 'Privacy Policy' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-[#14281D] shadow-xs'
                  : 'text-[#4B5B51] hover:text-[#14281D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ABOUT HARVESTLINE */}
      {activeTab === 'about' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-3">
                <BrandLogo size="lg" showWordmark={false} />
                <div>
                  <p className="text-xs font-semibold text-[#1B6B3A]">Our Mission</p>
                  <p className="text-xs text-[#526058]">HarvestLine Direct Farm Marketplace</p>
                </div>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14281D] text-balance">
                Connecting rural growers and buyers across any mobile signal
              </h2>
              <p className="text-sm text-[#4B5B51] leading-relaxed">
                HarvestLine was built so smallholder farmers in low-connectivity rural wards can sell fresh produce directly alongside urban supermarkets, schools, and household buyers—without losing orders when data connections drop.
              </p>
              <p className="text-sm text-[#4B5B51] leading-relaxed">
                Every harvest published in Seller Desk gets a short SMS code, clear stock tracking, and direct buyer–farmer delivery coordination culminating in a verifiable online delivery receipt.
              </p>
            </div>

            <div className="lg:col-span-5 bg-[#F8FAF7] border border-[#E4EAE2] rounded-xl p-5 space-y-4 text-xs">
              <div>
                <p className="font-semibold text-[#14281D]">Regional Collection Hubs</p>
                <p className="mt-1 text-[#4B5B51]">
                  Nakuru Hub · Kiambu &amp; Limuru · Murang&apos;a · Kisii · Eldoret Grain Depot
                </p>
              </div>
              <div className="pt-3 border-t border-[#E4EAE2]">
                <p className="font-semibold text-[#14281D]">Supported Trade Channels</p>
                <p className="mt-1 text-[#4B5B51]">
                  Full Web Marketplace · Zero-Image 2G Lite Mode · Plain 160-Char SMS Shortcodes
                </p>
              </div>
              <div className="pt-3 border-t border-[#E4EAE2]">
                <p className="font-semibold text-[#14281D]">Accepted Settlement Options</p>
                <p className="mt-1 text-[#4B5B51]">
                  M-Pesa Paybill ({MOBILE_MONEY_CHANNELS.mpesa.paybill}) · Airtel Money ({MOBILE_MONEY_CHANNELS.airtel.merchantCode}) · Cash on Delivery
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SERVICES */}
      {activeTab === 'services' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <article className="bg-white border border-[#DCE3DA] rounded-2xl p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#1B6B3A]">01. Farm Produce Storefront</p>
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                Direct Inventory &amp; Cart Ordering
              </h2>
              <p className="text-sm text-[#4B5B51] leading-relaxed">
                Browse farm-gate harvests with detailed grower descriptions, live In Stock / Low Stock / Out of Stock indicators, and multi-item Order Bag checkout.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateView('market')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0] self-start"
            >
              Browse Produce Market
            </button>
          </article>

          <article className="bg-white border border-[#DCE3DA] rounded-2xl p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#1B6B3A]">02. Inclusive 2G &amp; SMS Ordering</p>
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                Offline SMS Shortcodes &amp; Queue Sync
              </h2>
              <p className="text-sm text-[#4B5B51] leading-relaxed">
                Switch to zero-image Lite Mode on slow networks, or compose compact SMS commands that queue offline and sync cleanly when connectivity returns.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateView('sms')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0] self-start"
            >
              Open SMS Desk
            </button>
          </article>

          <article className="bg-white border border-[#DCE3DA] rounded-2xl p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#1B6B3A]">03. Dispatch &amp; Online Receipts</p>
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                Delivery Chat, Mobile Money &amp; Receipts
              </h2>
              <p className="text-sm text-[#4B5B51] leading-relaxed">
                Coordinate drop-off junctions with farmers, submit M-Pesa or Airtel Money transaction codes, and generate official printable or downloadable delivery receipts once confirmed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateView('orders')}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0]"
              >
                View Orders &amp; Receipts
              </button>
              {onOpenTracker && (
                <button
                  type="button"
                  onClick={onOpenTracker}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D]"
                >
                  Track an Order
                </button>
              )}
            </div>
          </article>

          <article className="bg-white border border-[#DCE3DA] rounded-2xl p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#1B6B3A]">04. Farmer Seller Desk</p>
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                Publish Harvests &amp; Manage Stock
              </h2>
              <p className="text-sm text-[#4B5B51] leading-relaxed">
                Farmers set unit pricing, harvest dates, product descriptions, and available stock, and can restock or pause sold-out items in seconds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateView('sell')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0] self-start"
            >
              Open Seller Desk
            </button>
          </article>
        </div>
      )}

      {/* TAB 3: HELP & FAQ */}
      {activeTab === 'help' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#14281D]">
                Offline-Cached Help Guides &amp; FAQs
              </h2>
              <p className="text-xs text-[#526058]">
                Available anytime—even without internet access.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#526058] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder="Search SMS, M-Pesa, receipt..."
                className="w-full min-h-[42px] pl-9 pr-3 py-1.5 text-xs bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#DCE3DA] rounded-2xl divide-y divide-[#E4EAE2]">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="p-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                    className="w-full flex items-center justify-between gap-4 text-left"
                  >
                    <div>
                      <span className="text-[11px] font-semibold text-[#1B6B3A]">
                        {faq.category}
                      </span>
                      <h3 className="text-sm sm:text-base font-semibold text-[#14281D] mt-0.5">
                        {faq.question}
                      </h3>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#526058] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#526058] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-[#4B5B51] leading-relaxed">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
            {filteredFaqs.length === 0 && (
              <div className="p-6 text-center text-xs text-[#526058]">
                No help articles matched &ldquo;{faqSearch}&rdquo;. Try asking our Assistant or submitting a Contact Us ticket.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CONTACT US */}
      {activeTab === 'contact' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-[#DCE3DA] rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#14281D]">
                Send a Support Inquiry
              </h2>
              <p className="text-xs text-[#526058] mt-1">
                Questions about a delivery, M-Pesa/Airtel settlement, or farmer listing? Reach our hub team directly.
              </p>
            </div>

            {!currentUserId && isOnline && (
              <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#14281D]">
                  Sign in to sync support tickets across devices, or save locally below.
                </span>
                <button
                  type="button"
                  onClick={onSignInRequest}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-[#1B6B3A] text-white font-semibold"
                >
                  Sign In
                </button>
              </div>
            )}

            <form onSubmit={(e) => void handleContactSubmit(e)} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#35473D] mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.maxNameLength}
                    placeholder="e.g. Grace Wanjiku"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#35473D] mb-1">
                    Phone or Email for Reply
                  </label>
                  <input
                    type="text"
                    required
                    value={contactChannel}
                    onChange={(e) => setContactChannel(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.maxContactChannelLength}
                    placeholder="+254 712 345 678 or email"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#35473D] mb-1">
                    Topic
                  </label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value as SupportTopic)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                  >
                    {SUPPORT_TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#35473D] mb-1">
                    Order Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={orderCode}
                    onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
                    maxLength={24}
                    placeholder="e.g. HL-4821"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#35473D] mb-1">
                  Message
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.maxInquiryMessageLength}
                  placeholder="Describe how our team can help..."
                  className="w-full px-3 py-2.5 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
                />
              </div>

              {formNotice && (
                <div className="p-3 rounded-xl bg-[#EDF5F0] border border-[#C7DEC9] text-[#14532D] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{formNotice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] disabled:opacity-50 inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Submit Inquiry'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-[#DCE3DA] rounded-2xl p-6 space-y-4 text-xs">
              <h3 className="font-display text-lg font-bold text-[#14281D]">
                Direct Hub Contacts
              </h3>
              <div className="flex items-start gap-2.5 text-[#35473D]">
                <PhoneCall className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#14281D]">Phone &amp; SMS Desk</p>
                  <a
                    href={`tel:${SITE_CONTACT.supportPhone.replace(/\s+/g, '')}`}
                    className="font-mono mt-0.5 inline-block text-[#1B6B3A] hover:underline"
                  >
                    {SITE_CONTACT.supportPhone}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-[#35473D]">
                <MapPin className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#14281D]">Regional Collection Desk</p>
                  <p className="mt-0.5">{SITE_CONTACT.regionalDesks}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-[#35473D]">
                <Clock className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#14281D]">Operating Hours</p>
                  <p className="mt-0.5">{SITE_CONTACT.operatingHours}</p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#DCE3DA] rounded-2xl p-6 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#1B6B3A]" />
                <h3 className="font-display text-base font-bold text-[#14281D]">
                  Social Media Pages
                </h3>
              </div>
              <p className="text-[#526058]">
                Connect with HarvestLine for daily harvest arrivals, doorstep drop schedules, and farmer updates.
              </p>
              <div className="divide-y divide-[#EDF2EC]">
                {SITE_CONTACT.socialChannels.map((channel) => (
                  <div
                    key={channel.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <span className="font-semibold text-[#14281D]">{channel.name}</span>
                    {channel.url ? (
                      <a
                        href={channel.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#1B6B3A] hover:underline"
                      >
                        <span>{channel.handle}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-[#526058]">{channel.handle}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#DCE3DA] rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-[#14281D]">
                Your Submitted Inquiries ({inquiries.length})
              </h3>
              {inquiries.length === 0 ? (
                <p className="text-xs text-[#526058]">
                  No support inquiries submitted yet.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto">
                  {inquiries.map((inq) => (
                    <div
                      key={inq.id}
                      className="p-3 rounded-xl bg-[#F8FAF7] border border-[#E4EAE2] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#14281D]">{inq.topic}</span>
                        <span className="font-semibold text-[#1B6B3A] uppercase">
                          {inq.isLocalOnly ? 'Saved Locally' : inq.status}
                        </span>
                      </div>
                      <p className="text-[#4B5B51] line-clamp-2">{inq.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: HYBRID ASSISTANT CHATBOT */}
      {activeTab === 'assistant' && (
        <SupportChatbot
          listings={listings}
          orders={orders}
          isOnline={isOnline}
          onJumpToView={onNavigateView}
        />
      )}

      {/* TAB 6, 7 & 8: RETURN POLICY, TERMS OF USE & PRIVACY POLICY */}
      {(activeTab === 'returns' || activeTab === 'terms' || activeTab === 'privacy') && (
        <LegalPoliciesPanel
          mode={activeTab}
          isAuthenticated={Boolean(currentUserId)}
          onSignInRequest={onSignInRequest}
          onSwitchMode={(nextMode) => setActiveTab(nextMode)}
          onOpenContact={() => setActiveTab('contact')}
        />
      )}
    </section>
  );
};
