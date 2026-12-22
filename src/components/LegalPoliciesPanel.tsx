import React, { useState } from 'react';
import {
  Scale,
  ShieldCheck,
  Download,
  PhoneCall,
  MapPin,
  ArrowRight,
  Info,
  FileDown,
  FileText,
  RotateCcw,
  Lock,
  LogIn,
} from 'lucide-react';
import { SITE_CONTACT } from '../config/siteContact';
import { MOBILE_MONEY_CHANNELS } from '../types/marketplace';
import {
  CLAIM_RESOLUTIONS,
  REJECT_REASONS,
  getAgreementClauses,
} from '../utils/tradeAgreement';
import {
  buildBlankAgreementPdfBlob,
  buildPolicyPdfBlob,
  buildReturnFormPdfBlob,
  triggerBlobDownload,
} from '../utils/receiptPdf';
import {
  RETURN_INSPECTION_CHECKLIST,
  ReturnProductsFormModal,
} from './ReturnProductsFormModal';

interface PolicySection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const TERMS_HIGHLIGHTS = [
  'HarvestLine connects farmers directly with urban and rural buyers via web, 2G Lite Mode, and SMS.',
  'Orders are settled via M-Pesa, Airtel Money, or Cash on Delivery; never share your mobile-money PIN.',
  'Buyers must only share the 4-digit Delivery Handover PIN once produce arrives in acceptable condition.',
  'Fraudulent receipt codes, fake stock drains, or abusive conduct may result in order freezes or suspension.',
];

const PRIVACY_HIGHLIGHTS = [
  'We collect only what is needed to fulfill produce orders, verify handovers, and respond to support requests.',
  'Your 4-digit Delivery Handover PIN is stored privately for you; only a cryptographic hash sits on the order.',
  'Offline orders and preferences stay cached on your device for 2G resilience and sync once signed in online.',
  'We do not sell personal data. You can request access, correction, or deletion anytime via Contact Us.',
];

const RETURNS_HIGHLIGHTS = [
  'Fresh Fish & Seafood: inspect on arrival or within 2 hours (cold-chain chilled condition required).',
  'Vegetables, Fruits & Dairy: reject on arrival or within 4 hours if wilted, stale, bruised, or wrong item.',
  'Dry Grains, Legumes & Bulk Sacks: inspect within 24 hours for short weight, moisture, debris, or hidden spoilage.',
  'Never share your 4-digit Handover PIN until you verify item match, count, weight, freshness, and seals.',
];

const TERMS_SECTIONS: PolicySection[] = [
  {
    id: 'terms-role',
    number: '1',
    title: 'Acceptance & Marketplace Role',
    paragraphs: [
      `By accessing or using ${SITE_CONTACT.legalEntityName} ("HarvestLine"), whether through the web app, Low-Bandwidth Lite Mode, installed PWA, or SMS shortcode desk, you agree to these Terms of Use.`,
      'HarvestLine operates as a direct-trade marketplace connecting smallholder farmers, cooperatives, and produce buyers across collection hubs and urban doorstep delivery routes. Farmers remain responsible for harvest quality, accurate pricing, weighing, and packaging; buyers remain responsible for accurate drop-off details, timely payment, and inspecting deliveries upon arrival.',
    ],
  },
  {
    id: 'terms-accounts',
    number: '2',
    title: 'Accounts, Accuracy & Fair Use',
    paragraphs: [
      'Online checkout, Seller Desk publishing, live order coordination, and synced support tickets require a signed-in account. You agree to provide accurate contact information, preserve the confidentiality of your account, and avoid impersonating another farm, buyer, or rider.',
    ],
    bullets: [
      'Do not attempt to drain or reserve farmer stock without intending to complete a genuine order.',
      'Do not submit duplicate, altered, or fabricated M-Pesa or Airtel Money transaction references.',
      'Do not scrape listings, spam the support assistant, or interfere with SMS shortcode commands.',
      'Do not publish prohibited, unsafe, or misrepresented goods on Seller Desk.',
    ],
  },
  {
    id: 'terms-orders',
    number: '3',
    title: 'Orders, Pricing & Offline SMS Queue',
    paragraphs: [
      'All listings display farmer-set unit prices, minimum order quantities, and real-time availability (In Stock, Low Stock, or Out of Stock). Placing an online order atomically deducts available quantity and creates a unique Order Code (e.g., HL-4821K).',
      'Orders drafted offline or via plain SMS shortcodes are queued locally on your device or at the SMS desk until connectivity is restored and stock is confirmed. If a harvest sells out before an offline order syncs, the order may be adjusted or cancelled in coordination with the farmer.',
    ],
  },
  {
    id: 'terms-payments',
    number: '4',
    title: 'Payments & Receipts',
    paragraphs: [
      `HarvestLine supports M-Pesa (Paybill ${MOBILE_MONEY_CHANNELS.mpesa.paybill} / USSD ${MOBILE_MONEY_CHANNELS.mpesa.ussd}), Airtel Money (Merchant ${MOBILE_MONEY_CHANNELS.airtel.merchantCode} / USSD ${MOBILE_MONEY_CHANNELS.airtel.ussd}), and Cash on Delivery (COD). Always use your generated Order Code as the payment account or reference.`,
      'HarvestLine never asks for your M-Pesa PIN, Airtel Money PIN, or banking password. Transaction receipt codes submitted on the platform are checked for uniqueness across active orders and confirmed directly by the seller.',
      'Once an order is dispatched (In Transit) or confirmed Delivered, buyers and farmers can generate an official digital receipt (HL-RCP-...) in PDF, printable, HTML, or SMS text format for personal and business recordkeeping.',
    ],
  },
  {
    id: 'terms-handover',
    number: '5',
    title: 'Delivery, 4-Digit Handover PIN & Disputes',
    paragraphs: [
      'For doorstep and hub deliveries, buyers receive a private 4-digit Delivery Handover PIN inside their order view. Share this code with the farmer or rider only after inspecting your produce and confirming delivery.',
      'Farmers cannot mark a PIN-protected order as Delivered without the correct code. If produce arrives damaged, incomplete, or materially different from the listing, buyers should withhold the PIN and tap "Report Issue" to place the order into Disputed status for review and resolution via the delivery coordination thread or Contact Us desk.',
    ],
  },
  {
    id: 'terms-cancellations',
    number: '6',
    title: 'Cancellations & Fresh Produce Expectations',
    paragraphs: [
      'Buyers may cancel pending orders before the farmer accepts and begins packing. Because farm produce is perishable, cancellations or changes after an order reaches Packed or In Transit require agreement with the farmer in the order thread.',
    ],
  },
  {
    id: 'terms-liability',
    number: '7',
    title: 'Service Availability, Liability & Updates',
    paragraphs: [
      'We work to keep HarvestLine accessible on both high-speed and 2G rural connections, but mobile carrier outages, SMS delays, or third-party payment downtime may affect timing. To the extent permitted by applicable law, HarvestLine is not liable for indirect losses arising from carrier interruptions or independent buyer–seller disputes.',
      'We may update these Terms of Use as the platform evolves (for example, when adding new hubs, rider partners, or social channels). Continued use after the effective date indicates acceptance of the revised terms.',
    ],
  },
];

const PRIVACY_SECTIONS: PolicySection[] = [
  {
    id: 'privacy-collect',
    number: '1',
    title: 'Information We Collect',
    paragraphs: [
      'We collect only the information needed to run direct farm-to-buyer trade, support rural offline ordering, and protect participants from fraud:',
    ],
    bullets: [
      'Account Details: Name, email address, and unique user ID provided when you sign in.',
      'Order & Delivery Details: Produce items, quantities, prices, farm name, delivery mode (Doorstep Delivery or collection hub), estate/landmark notes, and order timestamps.',
      'Payment Coordination Data: Chosen payment method, a masked mobile-money phone hint (never your full wallet credentials or PIN), and submitted M-Pesa/Airtel transaction reference codes.',
      'Security & Handover Verification: A cryptographic hash of your 4-digit Delivery Handover PIN stored on the order, while the plaintext PIN is saved strictly in a buyer-only private record and on your local device.',
      'Messages, Support Tickets & Preferences: Delivery thread messages, SMS command history, Contact Us inquiries, Low-Bandwidth Lite Mode preference, and saved phone/landmark defaults.',
    ],
  },
  {
    id: 'privacy-use',
    number: '2',
    title: 'How We Use Your Information',
    paragraphs: [
      'We use your information strictly to operate and safeguard HarvestLine:',
    ],
    bullets: [
      'Match buyers and farmers, deduct live inventory atomically, and coordinate delivery handoffs.',
      'Generate verifiable digital dispatch and delivery receipts (HL-RCP-...).',
      'Detect and prevent stock manipulation, duplicate payment receipt reuse, and premature delivery confirmations.',
      'Operate the offline queue and sync drafts automatically when connectivity returns.',
      'Answer inquiries submitted through Contact Us and provide contextual answers inside the Support Assistant.',
    ],
  },
  {
    id: 'privacy-local',
    number: '3',
    title: 'On-Device Storage & Offline Caching (2G Support)',
    paragraphs: [
      'To stay usable when rural or mobile networks drop, HarvestLine stores selected data locally in your browser or installed app (localStorage and service worker cache). This includes your cached produce catalog, draft cart, offline SMS order queue, Lite Mode toggle, saved landmark preference, and local copy of your buyer handover PIN.',
      'Clearing your browser site data removes local copies immediately. Avoid saving account sessions on shared public phones, or sign out after completing orders.',
    ],
  },
  {
    id: 'privacy-sharing',
    number: '4',
    title: 'When Information Is Shared',
    paragraphs: [
      'We do not sell, rent, or trade your personal data. Information is shared only as necessary to fulfill platform functions:',
    ],
    bullets: [
      'With the Counterparty to Your Order: Buyers see the farm name, harvest details, and dispatch updates; farmers see the buyer name, delivery mode, drop-off landmark, masked payer phone hint, and submitted receipt reference needed to dispatch and reconcile payment.',
      'Cloud Infrastructure: Orders, listings, messages, and sign-in authentication run on secured Google Firebase (Firestore & Authentication) services with role-based access rules.',
      'Support Assistant Processing: When you send a question in the live Assistant tab, your question, recent chat turns, and compact summaries of active produce and your own order statuses are sent to our server-side assistant endpoint to generate a reply. Do not paste sensitive passwords or full mobile-money PINs into the chat.',
      'Legal Compliance: We may disclose records if required by lawful court order or to investigate verified fraud or safety disputes.',
    ],
  },
  {
    id: 'privacy-retention',
    number: '5',
    title: 'Security & Data Retention',
    paragraphs: [
      'HarvestLine applies strict database access rules so private handover PINs, order messages, and support inquiries can only be accessed by authorized participants. Server endpoints enforce request validation and per-IP rate limiting to deter automated abuse.',
      'Order records and receipt references are retained for as long as needed to support dispute resolution, seller accounting, and anti-fraud checks. Offline local queue items remain on your device until synced or cleared.',
    ],
  },
  {
    id: 'privacy-rights',
    number: '6',
    title: 'Your Privacy Rights & Data Requests',
    paragraphs: [
      'In line with modern data protection principles (including the Kenya Data Protection Act, 2019, where applicable), you may request:',
    ],
    bullets: [
      'Access to a copy of the account, order, and support inquiry records linked to your profile.',
      'Correction of inaccurate contact details, delivery landmarks, or farm listing descriptions.',
      'Deletion of your account profile and eligible personal data, subject to retaining completed transaction records required for fraud prevention or legal recordkeeping.',
      'Opting out of optional SMS notifications inside Seller Desk at any time.',
    ],
  },
];

const RETURNS_SECTIONS: PolicySection[] = [
  {
    id: 'returns-eligibility',
    number: '1',
    title: 'When You Can Reject or Return an Order',
    paragraphs: [
      'Every HarvestLine order—whether a 1 kg urban doorstep pack, cleaned fish by the piece, or a multi-crate wholesale haul—is covered by our anti-manipulation Return & Reject Policy. You may reject items on arrival or file a formal Return/Reject Claim inside Orders if any of the following occurs:',
    ],
    bullets: [
      'Wrong Item or Variety: Delivered produce, fish species, cut, or pack grade differs from what was ordered.',
      'Stale, Spoiled, or Bad Condition: Items arrive rotten, wilted, bruised, leaking, off-smelling, or unchilled.',
      'Short Quantity or Underweight: Actual crate, sack, kg, liter, or piece count is less than billed.',
      'Damaged or Unsealed Packaging: Crushed crates, torn sacks, melted cold-chain ice liners, or broken tamper seals.',
      'Suspected Product Manipulation: Hidden spoiled stock underneath good top layers, stones/debris filler, or unauthorized substitution.',
    ],
  },
  {
    id: 'returns-windows',
    number: '2',
    title: 'Inspection & Rejection Windows',
    paragraphs: [
      'Because farm produce and lake fish are perishable, buyers must inspect deliveries promptly and file claims inside the applicable window:',
    ],
    bullets: [
      'Fresh Fish & Seafood (Whole, Fillets, Wholesale Crates): On arrival or within 2 hours of handover. Keep rejected fish chilled.',
      'Fresh Vegetables, Fruits & Raw Dairy: On arrival or within 4 hours of handover.',
      'Dry Grains, Legumes & Cured Tubers (Bulk Sacks / Crates): On arrival or within 24 hours of handover.',
      'On-Site Rejection: For Cash on Delivery or bulk drops, decline defective lots immediately before releasing the 4-digit Handover PIN.',
    ],
  },
  {
    id: 'returns-bulk',
    number: '3',
    title: 'Bulk Order Seller–Buyer Agreements',
    paragraphs: [
      'Orders containing crates, sacks, 10+ units, 45 kg+ total weight, or higher-value wholesale lots automatically generate a binding Seller–Buyer Trade Agreement (AGR-HL-...). Both buyer (at checkout) and seller (before dispatch via Co-Sign Agreement) confirm exact quantity, grade, freshness, and honest weight terms.',
      'Printable PDF and plain-text copies of the order-specific agreement remain accessible inside Orders for dispute resolution, restaurant accounting, and co-op auditing.',
    ],
  },
  {
    id: 'returns-remedies',
    number: '4',
    title: 'Available Remedies & Resolution Process',
    paragraphs: [
      'When a buyer submits a Return/Reject Claim, the seller is notified immediately and the order is flagged as Disputed until resolved. Depending on the issue, buyers may request:',
    ],
    bullets: [
      'Full Refund: For completely wrong, spoiled, or unsafe items returned to the seller or rider.',
      'Partial Refund / Price Adjustment: When only part of a bulk sack, crate, or basket is affected or short-weighted.',
      'Replacement Batch: Seller dispatches fresh, matching replacement produce at seller transport cost.',
      'Reject & Return to Seller: Decline unaccepted goods at the gate with zero buyer charge.',
    ],
  },
  {
    id: 'returns-evidence',
    number: '5',
    title: 'Evidence & Fair Anti-Abuse Safeguards',
    paragraphs: [
      'To protect both honest buyers and honest farmers, we recommend noting the rider name/plate, scale reading, seal state, and a brief clear description (or photo note) when filing a claim. Deliberately false rejection claims or repeated seller quality breaches may lead to account review or suspension.',
    ],
  },
];

type LegalPolicyMode = 'terms' | 'privacy' | 'returns';

function buildPlainTextPolicy(kind: LegalPolicyMode): string {
  const title =
    kind === 'terms'
      ? 'TERMS OF USE'
      : kind === 'privacy'
        ? 'PRIVACY POLICY'
        : 'RETURN, REJECT & TRADE AGREEMENT POLICY';
  const sections =
    kind === 'terms'
      ? TERMS_SECTIONS
      : kind === 'privacy'
        ? PRIVACY_SECTIONS
        : RETURNS_SECTIONS;

  const lines: string[] = [
    `${SITE_CONTACT.legalEntityName.toUpperCase()} — ${title}`,
    `Version ${SITE_CONTACT.policyVersion} | Effective: ${SITE_CONTACT.policyEffectiveDate}`,
    `Phone / SMS Desk: ${SITE_CONTACT.supportPhone}`,
    `Regional Desks: ${SITE_CONTACT.regionalDesks}`,
    '',
  ];

  sections.forEach((sec) => {
    lines.push(`${sec.number}. ${sec.title.toUpperCase()}`);
    sec.paragraphs.forEach((p) => lines.push(p));
    if (sec.bullets) {
      sec.bullets.forEach((b) => lines.push(`- ${b}`));
    }
    lines.push('');
  });

  lines.push(
    'Note: This policy is provided as an operational marketplace template. Review with qualified legal counsel for jurisdiction-specific compliance before commercial launch.'
  );
  return lines.join('\n');
}

interface LegalPoliciesPanelProps {
  mode: LegalPolicyMode;
  isAuthenticated?: boolean;
  onSignInRequest?: () => void;
  onSwitchMode: (mode: LegalPolicyMode) => void;
  onOpenContact: () => void;
}

export const LegalPoliciesPanel: React.FC<LegalPoliciesPanelProps> = ({
  mode,
  isAuthenticated = false,
  onSignInRequest,
  onSwitchMode,
  onOpenContact,
}) => {
  const isTerms = mode === 'terms';
  const isReturns = mode === 'returns';
  const sections = isTerms
    ? TERMS_SECTIONS
    : isReturns
      ? RETURNS_SECTIONS
      : PRIVACY_SECTIONS;
  const highlights = isTerms
    ? TERMS_HIGHLIGHTS
    : isReturns
      ? RETURNS_HIGHLIGHTS
      : PRIVACY_HIGHLIGHTS;

  const [showReturnFormModal, setShowReturnFormModal] = useState(false);

  const handleDownloadText = () => {
    if (!isAuthenticated) {
      onSignInRequest?.();
      return;
    }
    const content = buildPlainTextPolicy(mode);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = isTerms
      ? `HarvestLine-Terms-of-Use-v${SITE_CONTACT.policyVersion}.txt`
      : isReturns
        ? `HarvestLine-Return-Reject-Policy-v${SITE_CONTACT.policyVersion}.txt`
        : `HarvestLine-Privacy-Policy-v${SITE_CONTACT.policyVersion}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPolicyPdf = () => {
    if (!isAuthenticated) {
      onSignInRequest?.();
      return;
    }
    const title = isTerms
      ? 'HarvestLine Terms of Use'
      : isReturns
        ? 'HarvestLine Return, Reject & Trade Policy'
        : 'HarvestLine Privacy Policy';
    const blob = buildPolicyPdfBlob({
      title,
      subtitle: `${SITE_CONTACT.legalEntityName} - Official Marketplace Policy`,
      metaLine: `Version ${SITE_CONTACT.policyVersion} | Effective: ${SITE_CONTACT.policyEffectiveDate} | Support: ${SITE_CONTACT.supportPhone}`,
      highlights,
      sections: sections.map((sec) => ({
        number: sec.number,
        title: sec.title,
        paragraphs: sec.paragraphs,
        bullets: sec.bullets,
      })),
      footerNote:
        'Operational marketplace template. Review with qualified legal counsel for jurisdiction-specific commercial requirements.',
    });
    const filename = isTerms
      ? `HarvestLine-Terms-of-Use-v${SITE_CONTACT.policyVersion}.pdf`
      : isReturns
        ? `HarvestLine-Return-Reject-Policy-v${SITE_CONTACT.policyVersion}.pdf`
        : `HarvestLine-Privacy-Policy-v${SITE_CONTACT.policyVersion}.pdf`;
    triggerBlobDownload(blob, filename);
  };

  const handleDownloadBlankAgreementPdf = () => {
    if (!isAuthenticated) {
      onSignInRequest?.();
      return;
    }
    const blob = buildBlankAgreementPdfBlob({
      version: SITE_CONTACT.policyVersion,
      clauses: getAgreementClauses('bulk_binding', 'On arrival (2h fish / 4h fresh / 24h dry)'),
      supportPhone: SITE_CONTACT.supportPhone,
    });
    triggerBlobDownload(blob, `HarvestLine-Trade-Agreement-Form-v${SITE_CONTACT.policyVersion}.pdf`);
  };

  const handleDownloadBlankReturnFormPdf = () => {
    if (!isAuthenticated) {
      onSignInRequest?.();
      return;
    }
    const blob = buildReturnFormPdfBlob({
      isBlank: true,
      reasonOptions: REJECT_REASONS.map((r) => ({ id: r.id, shortLabel: r.shortLabel })),
      resolutionOptions: CLAIM_RESOLUTIONS.map((res) => ({ id: res.id, label: res.label })),
      checklist: RETURN_INSPECTION_CHECKLIST.map((item) => ({
        key: item.key,
        label: item.label,
        checked: false,
      })),
      supportPhone: SITE_CONTACT.supportPhone,
    });
    triggerBlobDownload(blob, 'HarvestLine-Return-Reject-Form-Blank.pdf');
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#DCE3DA] rounded-2xl p-6 md:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-[#E4EAE2] pb-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B6B3A]">
              {isTerms ? (
                <Scale className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>
                {isTerms
                  ? 'Marketplace Agreement'
                  : isReturns
                    ? 'Buyer & Seller Quality Protection'
                    : 'Data Protection & Transparency'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#14281D] tracking-tight">
              {isTerms
                ? 'Terms of Use'
                : isReturns
                  ? 'Return, Reject & Trade Agreement Policy'
                  : 'Privacy Policy'}
            </h2>
            <p className="text-xs text-[#526058]">
              {SITE_CONTACT.legalEntityName} · Version {SITE_CONTACT.policyVersion} · Effective{' '}
              {SITE_CONTACT.policyEffectiveDate} · Cached offline for low-bandwidth access
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={handleDownloadPolicyPdf}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadText}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#1B6B3A]" />
                  <span>Save Text Copy</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignInRequest}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-4 h-4 text-[#1B6B3A]" />
                <span>Sign In to Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onSwitchMode(isReturns ? 'terms' : isTerms ? 'returns' : 'returns')
              }
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>
                Read {isReturns ? 'Terms of Use' : 'Return Policy'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Plain-Language Summary */}
        <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-4 sm:p-5 space-y-2.5">
          <p className="text-xs font-semibold text-[#14532D]">
            Plain-Language Summary
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#14281D] leading-relaxed">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1B6B3A] shrink-0 mt-1.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {isReturns && (
          <div className="bg-[#FEF7EC] border border-[#F5D0A9] rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#7A4100] inline-flex items-center gap-1.5">
                {!isAuthenticated && <Lock className="w-3.5 h-3.5" />}
                <span>Printable Agreement &amp; Return Forms (Account Holders Only)</span>
              </p>
              <p className="text-xs text-[#526058]">
                {isAuthenticated
                  ? 'Download blank pen-fill forms for markets and aggregation hubs, or fill out the Return / Reject Products form online and save it as a PDF or print it.'
                  : 'Sign in with your HarvestLine account to access the fillable Return / Reject Products form, blank printable return PDFs, and downloadable Trade Agreement forms.'}
              </p>
            </div>
            {isAuthenticated ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowReturnFormModal(true)}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#7A4100] text-white text-xs font-semibold hover:bg-[#5E3200] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Fillable Return Form</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBlankReturnFormPdf}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#F5D0A9] bg-white text-xs font-semibold text-[#7A4100] hover:bg-[#FCEAD0] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  <span>Blank Return PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBlankAgreementPdf}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4 text-[#1B6B3A]" />
                  <span>Agreement Form PDF</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignInRequest}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In to Access Forms &amp; PDFs</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isAuthenticated && (
        <ReturnProductsFormModal
          open={showReturnFormModal}
          isAuthenticated
          onRequireSignIn={onSignInRequest}
          onClose={() => setShowReturnFormModal(false)}
        />
      )}

      {/* Main Layout: Contents Sidebar + Policy Clauses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-3">
            <h3 className="text-xs font-semibold text-[#526058]">
              On This Page
            </h3>
            <nav aria-label={isTerms ? 'Terms of Use sections' : 'Privacy Policy sections'} className="space-y-1">
              {sections.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => scrollToSection(section.id)}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-[#35473D] hover:bg-[#F8FAF7] hover:text-[#14281D] transition-colors flex items-start gap-2"
                >
                  <span className="font-mono text-[#1B6B3A] font-semibold shrink-0">
                    {section.number}.
                  </span>
                  <span>{section.title}</span>
                </button>
              ))}
            </nav>
          </div>

          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 space-y-3 text-xs">
            <h3 className="font-semibold text-[#14281D]">
              Questions or Data Requests
            </h3>
            <p className="text-[#4B5B51] leading-relaxed">
              Reach our hub desk for policy questions, dispute escalations, or data access and deletion requests.
            </p>
            <div className="space-y-2 text-[#35473D]">
              <p className="flex items-center gap-2">
                <PhoneCall className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
                <a
                  href={`tel:${SITE_CONTACT.supportPhone.replace(/\s+/g, '')}`}
                  className="font-mono text-[#1B6B3A] hover:underline"
                >
                  {SITE_CONTACT.supportPhone}
                </a>
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0 mt-0.5" />
                <span>{SITE_CONTACT.regionalDesks}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenContact}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] font-semibold text-[#14281D] hover:bg-[#EDF5F0] transition-colors"
            >
              Open Contact Us Form
            </button>
          </div>
        </aside>

        <div className="lg:col-span-8 bg-white border border-[#DCE3DA] rounded-2xl divide-y divide-[#E4EAE2]">
          {sections.map((section) => (
            <article
              key={section.id}
              id={section.id}
              className="p-6 scroll-mt-24 space-y-3"
            >
              <h3 className="font-display text-lg font-bold text-[#14281D]">
                <span className="font-mono text-[#1B6B3A] mr-2">
                  {section.number}.
                </span>
                {section.title}
              </h3>
              {section.paragraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-sm text-[#4B5B51] leading-relaxed"
                >
                  {paragraph}
                </p>
              ))}
              {section.bullets && (
                <ul className="space-y-2 pt-1 text-sm text-[#35473D]">
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1B6B3A] shrink-0 mt-2" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}

          <div className="p-5 bg-[#F8FAF7] rounded-b-2xl flex items-start gap-2.5 text-xs text-[#526058]">
            <Info className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              This document is tailored to HarvestLine&apos;s features as a starting operational policy. Before scaling commercial operations or registering with regulators, have qualified legal counsel review and localize it for your jurisdiction and business registration details.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
