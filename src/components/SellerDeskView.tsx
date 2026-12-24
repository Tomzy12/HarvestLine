import React, { useState } from 'react';
import {
  Plus,
  Pause,
  Play,
  Sprout,
  Phone,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Pencil,
  Warehouse,
  QrCode,
  ExternalLink,
} from 'lucide-react';
import { formatFriendlyErrorMessage } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  PRODUCE_CATEGORIES,
  PRODUCE_UNITS,
  getStockState,
  type FarmLedgerEntry,
  type LedgerEntryType,
  type ProduceCategory,
  type ProduceListing,
  type ProduceOrder,
  type ProduceUnit,
} from '../types/marketplace';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { convertCurrencyToUsd, formatMoney } from '../utils/currency';
import {
  findHubById,
  formatHubOptionLabel,
  getRecommendedHubs,
} from '../data/aggregationHubs';
import { computeSellerTrustProfile } from '../data/trustProfiles';
import { LocationPointInput } from './LocationRoutePicker';
import { SealedCrateTagsModal } from './SealedCrateTagsModal';
import { FarmLedgerPanel } from './FarmLedgerPanel';
import { TrustProfileBadge } from './TrustProfileBadge';
import type { LocationPoint } from '../utils/mapsQuota';

interface SellerDeskViewProps {
  currentUserId: string | null;
  defaultFarmerName: string;
  myListings: ProduceListing[];
  hasLiveListingsInDb: boolean;
  isOnline: boolean;
  quotaExceeded?: boolean;
  userLocation?: LocationPoint | null;
  onUserLocationChange?: (point: LocationPoint) => void;
  savedPhone: string;
  savedLandmark: string;
  smsOptIn: boolean;
  onSignInRequest: () => void;
  onPublishListing: (payload: {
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
  }) => Promise<void>;
  onUpdateListingDetails: (
    listing: ProduceListing,
    updates: {
      availableQty: number;
      status: 'active' | 'paused';
      description: string;
    }
  ) => Promise<void>;
  onSaveContactPrefs: (payload: {
    phone: string;
    defaultLandmark: string;
    smsOptIn: boolean;
  }) => Promise<void>;
  onSeedStarterHarvests: () => Promise<void>;
  onViewListingLive?: (listing?: ProduceListing) => void;
  farmerOrders?: ProduceOrder[];
  ledgerEntries?: FarmLedgerEntry[];
  onAddLedgerEntry?: (payload: {
    entryType: LedgerEntryType;
    category: string;
    description: string;
    entryDate: string;
    amountUsd: number;
    weightKg?: number;
    cropName?: string;
    orderCode?: string;
  }) => Promise<void>;
  onDeleteLedgerEntry?: (entryId: string) => Promise<void>;
}

const IMAGE_OPTIONS = [
  { key: 'tomatoes', label: 'Tomatoes / Vegetables Photo' },
  { key: 'maize', label: 'Maize / Grains Photo' },
  { key: 'avocados', label: 'Avocados / Fruits Photo' },
  { key: 'tubers', label: 'Onions & Tubers Photo' },
  { key: 'fresh_tilapia', label: 'Fresh Tilapia / Fish Photo' },
  { key: 'bulk_fish_crate', label: 'Bulk Fish Crate / Wholesale Photo' },
  { key: 'legumes', label: 'Lightweight Botanical Card (0 KB)' },
];

export const SellerDeskView: React.FC<SellerDeskViewProps> = ({
  currentUserId,
  defaultFarmerName,
  myListings,
  hasLiveListingsInDb,
  isOnline,
  quotaExceeded = false,
  userLocation = null,
  onUserLocationChange,
  savedPhone,
  savedLandmark,
  smsOptIn,
  onSignInRequest,
  onPublishListing,
  onUpdateListingDetails,
  onSaveContactPrefs,
  onSeedStarterHarvests,
  onViewListingLive,
  farmerOrders = [],
  ledgerEntries = [],
  onAddLedgerEntry,
  onDeleteLedgerEntry,
}) => {
  const { currency, rate, formatPrice } = useCurrency();
  const { t } = useLanguage();
  const [deskTab, setDeskTab] = useState<'inventory' | 'ledger' | 'trust'>('inventory');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProduceCategory>('Vegetables');
  const [unit, setUnit] = useState<ProduceUnit>('kg');
  const [pricePerUnit, setPricePerUnit] = useState(currency === 'KES' ? '320' : '2.50');
  const [availableQty, setAvailableQty] = useState('120');
  const [minOrderQty, setMinOrderQty] = useState('5');
  const [farmName, setFarmName] = useState('');
  const [districtPoint, setDistrictPoint] = useState<LocationPoint>(() =>
    userLocation?.label ? userLocation : { label: '', source: 'manual' }
  );
  const district = districtPoint.label;
  const [harvestLabel, setHarvestLabel] = useState('Harvested Today');
  const [deliveryModes, setDeliveryModes] = useState('Doorstep Delivery, Market Hub Drop-off, Farm Pickup');
  const [selectedHubId, setSelectedHubId] = useState('');
  const [pickupPointNote, setPickupPointNote] = useState('');
  const [shortcode, setShortcode] = useState('');
  const [imageKey, setImageKey] = useState('tomatoes');
  const [submitting, setSubmitting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [formMsg, setFormMsg] = useState('');
  const [formIsError, setFormIsError] = useState(false);

  const rankedHubs = getRecommendedHubs(
    district ? [district] : userLocation?.label ? [userLocation.label] : [],
    [category]
  );
  const activeHub = findHubById(selectedHubId);

  // Inline listing editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState<string>('0');
  const [editDesc, setEditDesc] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [phoneInput, setPhoneInput] = useState(savedPhone);
  const [landmarkInput, setLandmarkInput] = useState(savedLandmark);
  const [smsConsent, setSmsConsent] = useState(smsOptIn);
  const [contactSaved, setContactSaved] = useState(false);
  const [qrListing, setQrListing] = useState<ProduceListing | null>(null);

  if (!currentUserId) {
    return (
      <section className="bg-white border border-[#DCE3DA] rounded-2xl p-8 text-center max-w-xl mx-auto my-8">
        <h1 className="font-display text-2xl font-bold text-[#14281D]">
          Farmer &amp; Seller Desk
        </h1>
        <p className="mt-2 text-sm text-[#4B5B51] leading-relaxed">
          Sign in to describe your farm produce, manage stock quantities, and receive M-Pesa, Airtel Money, or SMS orders.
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

  const autoShortcode =
    shortcode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) ||
    `${title.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'FRM'}${Math.floor(1 + Math.random() * 8)}`;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg('');
    setFormIsError(false);
    const price = Number(pricePerUnit);
    const qty = Number(availableQty);
    const minQty = Number(minOrderQty);

    if (title.trim().length < 2 || farmName.trim().length < 2 || district.trim().length < 2) {
      setFormIsError(true);
      setFormMsg('Please enter produce name, farm name, and district.');
      return;
    }
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(qty) || qty < 0) {
      setFormIsError(true);
      setFormMsg('Enter valid positive price and stock quantity.');
      return;
    }

    setSubmitting(true);
    try {
      await onPublishListing({
        farmerName: defaultFarmerName || 'Local Farmer',
        farmName: farmName.trim().slice(0, BLUEPRINT_LIMITS.maxFarmNameLength),
        district: district.trim().slice(0, BLUEPRINT_LIMITS.maxDistrictLength),
        shortcode: autoShortcode.length >= 3 ? autoShortcode : `${autoShortcode}12`.slice(0, 4),
        title: title.trim().slice(0, BLUEPRINT_LIMITS.maxTitleLength),
        description: description.trim().slice(0, BLUEPRINT_LIMITS.maxDescriptionLength),
        category,
        unit,
        pricePerUnit: convertCurrencyToUsd(price, currency),
        availableQty: Math.round(qty),
        minOrderQty: Math.max(1, Math.round(minQty || 1)),
        harvestLabel: harvestLabel.trim().slice(0, BLUEPRINT_LIMITS.maxHarvestLabelLength) || 'Fresh Harvest',
        deliveryModes: deliveryModes.trim().slice(0, BLUEPRINT_LIMITS.maxDeliveryModesLength) || 'Farm Pickup',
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
        imageKey,
      });
      setTitle('');
      setDescription('');
      setShortcode('');
      setPickupPointNote('');
      setFormIsError(false);
      setFormMsg('Published live! Your listing now appears at the top of Marketplace, Buy Produce, and your Inventory below.');
    } catch (err) {
      setFormIsError(true);
      setFormMsg(formatFriendlyErrorMessage(err, 'Unable to publish harvest.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSaved(false);
    await onSaveContactPrefs({
      phone: phoneInput.trim(),
      defaultLandmark: landmarkInput.trim(),
      smsOptIn: smsConsent,
    });
    setContactSaved(true);
  };

  const startEditing = (item: ProduceListing) => {
    setEditingId(item.id);
    setEditQty(String(item.availableQty));
    setEditDesc(item.description || '');
  };

  const saveEdit = async (item: ProduceListing) => {
    const nextQty = Math.max(0, Math.round(Number(editQty) || 0));
    setSavingEdit(true);
    try {
      await onUpdateListingDetails(item, {
        availableQty: nextQty,
        status: item.status,
        description: editDesc.trim().slice(0, BLUEPRINT_LIMITS.maxDescriptionLength),
      });
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <section className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCE3DA] pb-5">
        <div>
          <p className="text-xs font-medium text-[#1B6B3A]">
            Inventory &amp; Harvest Publishing
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-[#14281D] tracking-tight">
            Farmer &amp; Co-op Seller Desk
          </h1>
        </div>

        {!hasLiveListingsInDb && isOnline && (
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await onSeedStarterHarvests();
              } finally {
                setSeeding(false);
              }
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#1B6B3A] text-[#1B6B3A] text-xs font-semibold hover:bg-[#EDF5F0] transition-colors inline-flex items-center gap-2 self-start whitespace-nowrap"
          >
            <Sprout className="w-4 h-4" />
            <span>
              {seeding ? 'Publishing...' : 'Publish Sample Harvests & Fish Lots'}
            </span>
          </button>
        )}
      </div>

      {/* Clean 3-tab Seller Desk Navigation */}
      <div
        role="tablist"
        aria-label="Seller Desk sections"
        className="flex items-center gap-1 p-1 bg-[#EDF2EC] rounded-xl w-full sm:w-fit overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={deskTab === 'inventory'}
          onClick={() => setDeskTab('inventory')}
          className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
            deskTab === 'inventory'
              ? 'bg-white text-[#14281D] shadow-xs'
              : 'text-[#4B5B51] hover:text-[#14281D]'
          }`}
        >
          Publish &amp; Inventory
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={deskTab === 'ledger'}
          onClick={() => setDeskTab('ledger')}
          className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
            deskTab === 'ledger'
              ? 'bg-white text-[#14281D] shadow-xs'
              : 'text-[#4B5B51] hover:text-[#14281D]'
          }`}
        >
          {t('ledgerTabTitle')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={deskTab === 'trust'}
          onClick={() => setDeskTab('trust')}
          className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
            deskTab === 'trust'
              ? 'bg-white text-[#14281D] shadow-xs'
              : 'text-[#4B5B51] hover:text-[#14281D]'
          }`}
        >
          My Trust Profile
        </button>
      </div>

      {deskTab === 'ledger' && onAddLedgerEntry && onDeleteLedgerEntry && (
        <FarmLedgerPanel
          farmerId={currentUserId}
          farmerName={defaultFarmerName}
          farmName={farmName || myListings[0]?.farmName || `${defaultFarmerName} Farm`}
          district={district || myListings[0]?.district || 'Kenya'}
          farmerOrders={farmerOrders}
          entries={ledgerEntries}
          isOnline={isOnline}
          onAddEntry={onAddLedgerEntry}
          onDeleteEntry={onDeleteLedgerEntry}
        />
      )}

      {deskTab === 'trust' && (
        <div className="max-w-xl bg-white border border-[#DCE3DA] rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-[#14281D]">
              Your Seller Trust Record
            </h2>
            <p className="text-xs text-[#4B5B51]">
              Bulk buyers and urban households see this record on your produce listings and orders. Complete deliveries on time with sealed QR lots to keep your claim rate low.
            </p>
          </div>
          <TrustProfileBadge
            variant="card"
            profile={computeSellerTrustProfile(
              currentUserId,
              farmName || myListings[0]?.farmName || `${defaultFarmerName} Farm`,
              defaultFarmerName,
              district || myListings[0]?.district || 'Kenya',
              farmerOrders
            )}
          />
          <p className="text-[11px] text-[#526058]">
            Delivered orders: <strong className="font-mono">{farmerOrders.filter((o) => o.status === 'delivered').length}</strong> · Active disputes: <strong className="font-mono">{farmerOrders.filter((o) => o.status === 'disputed').length}</strong>
          </p>
        </div>
      )}

      {deskTab === 'inventory' && (
      <>
      <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl px-4 py-3 text-xs text-[#14532D] leading-relaxed">
        <strong>Tip for reaching urban households:</strong> You can list smaller retail units (set unit to <span className="font-mono">kg</span>, <span className="font-mono">piece</span>, <span className="font-mono">bunch</span>, or <span className="font-mono">liter</span> with Minimum Order <span className="font-mono">1</span>) so shoppers automatically see them under the <strong>Small Packs</strong> filter alongside bulk crates, fish boxes, and sacks.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Publish Form */}
        <form
          onSubmit={handlePublish}
          className="lg:col-span-7 bg-white border border-[#DCE3DA] rounded-2xl p-5 md:p-6 space-y-4"
        >
          <h2 className="font-display text-xl font-bold text-[#14281D]">
            List Fresh Farm Produce
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Produce Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.maxTitleLength}
                placeholder="e.g., Fresh Sukuma Wiki (Kale)"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-[#35473D]">
                  Produce Description (Variety, Quality &amp; Packaging)
                </label>
                <span className="font-mono text-[11px] tabular-nums text-[#526058]">
                  {description.length}/{BLUEPRINT_LIMITS.maxDescriptionLength}
                </span>
              </div>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.maxDescriptionLength}
                placeholder="e.g., Grade 1 organic leaves tied in 1 kg bundles, harvested at dawn and packed in shaded crates."
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProduceCategory)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              >
                {PRODUCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Unit
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProduceUnit)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              >
                {PRODUCE_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Price per {unit} ({currency})
              </label>
              <input
                type="number"
                step={currency === 'KES' ? '1' : '0.1'}
                min={currency === 'KES' ? '1' : '0.1'}
                required
                value={pricePerUnit}
                onChange={(e) => setPricePerUnit(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
              {Number(pricePerUnit) > 0 && (
                <p className="mt-1 text-[11px] font-mono text-[#526058]">
                  ≈{' '}
                  {formatMoney(
                    convertCurrencyToUsd(Number(pricePerUnit), currency),
                    currency === 'KES' ? 'USD' : 'KES'
                  )}
                  /{unit} · Ref: 1 USD = {rate} KES
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Available Quantity in Stock ({unit})
              </label>
              <input
                type="number"
                min="0"
                required
                value={availableQty}
                onChange={(e) => setAvailableQty(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Farm / Co-op Name
              </label>
              <input
                type="text"
                required
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.maxFarmNameLength}
                placeholder="e.g., Green Valley Co-op"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div>
              <LocationPointInput
                id="seller-district-input"
                label="Selling Town / Market (GPS or Search Any Kenya Town)"
                placeholder="e.g., Makuyu Market, Keumbu Market, Keroka"
                value={districtPoint}
                onChange={(next) => {
                  setDistrictPoint(next);
                  if (next.source === 'gps' || next.source === 'places') {
                    onUserLocationChange?.(next);
                  }
                }}
                isOnline={isOnline}
                quotaExceeded={quotaExceeded}
                showGpsButton
                dotColor="green"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                SMS Shortcode (3–10 chars)
              </label>
              <input
                type="text"
                value={shortcode}
                onChange={(e) => setShortcode(e.target.value.toUpperCase())}
                maxLength={10}
                placeholder="Auto e.g. KAL4"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Minimum Order ({unit})
              </label>
              <input
                type="number"
                min="1"
                value={minOrderQty}
                onChange={(e) => setMinOrderQty(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Harvest Note
              </label>
              <input
                type="text"
                value={harvestLabel}
                onChange={(e) => setHarvestLabel(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.maxHarvestLabelLength}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Card Visual Mode
              </label>
              <select
                value={imageKey}
                onChange={(e) => setImageKey(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              >
                {IMAGE_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Delivery Options Supported
              </label>
              <input
                type="text"
                value={deliveryModes}
                onChange={(e) => setDeliveryModes(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.maxDeliveryModesLength}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div className="sm:col-span-2 bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 space-y-3">
              <div className="flex items-start gap-2">
                <Warehouse className="w-4 h-4 text-[#1B6B3A] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-[#14281D]">
                    Consolidated Bulk Aggregation Hub (Optional)
                  </p>
                  <p className="text-[11px] text-[#526058]">
                    Drop bulk lots at a shared depot so buyers &amp; lorries pick up multiple farms in one stop.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                    Aggregation Hub / Depot
                  </label>
                  <select
                    value={selectedHubId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedHubId(nextId);
                      const chosen = findHubById(nextId);
                      if (chosen && !pickupPointNote.trim()) {
                        setPickupPointNote(
                          `${chosen.addressHint} (${chosen.operatingHours})`.slice(
                            0,
                            BLUEPRINT_LIMITS.maxPickupPointNoteLength
                          )
                        );
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-1.5 text-xs bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                  >
                    <option value="">Direct Farm-Gate Pickup (No Hub)</option>
                    {rankedHubs.map((hub) => (
                      <option key={hub.id} value={hub.id}>
                        {formatHubOptionLabel(hub)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                    Specific Pickup Bay / Gate Note
                  </label>
                  <input
                    type="text"
                    value={pickupPointNote}
                    onChange={(e) => setPickupPointNote(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.maxPickupPointNoteLength}
                    placeholder="e.g., Gate B Weighbridge, Shed 2"
                    className="w-full min-h-[42px] px-3 py-1.5 text-xs bg-white border border-[#DCE3DA] rounded-lg text-[#14281D]"
                  />
                </div>
              </div>
              {activeHub && (
                <p className="text-[11px] text-[#35473D]">
                  Facilities: <strong>{activeHub.facilities.join(' · ')}</strong> · Hours: {activeHub.operatingHours}
                </p>
              )}
            </div>
          </div>

          {formMsg && (
            <div
              className={`text-xs font-medium rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border ${
                formIsError
                  ? 'text-[#B42318] bg-[#FEF3F2] border-[#FECDCA]'
                  : 'text-[#14532D] bg-[#EDF5F0] border-[#C7DEC9]'
              }`}
            >
              <span>{formMsg}</span>
              {!formIsError && onViewListingLive && (
                <button
                  type="button"
                  onClick={() => onViewListingLive()}
                  className="min-h-[32px] px-3 py-1 rounded-lg bg-[#1B6B3A] text-white text-[11px] font-semibold hover:bg-[#14532D] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>View in Marketplace</span>
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isOnline}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] disabled:opacity-50 transition-colors inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Publishing...' : 'Publish Farm Listing'}</span>
          </button>
        </form>

        {/* Right: My Harvest Inventory & Stock Tracking */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#DCE3DA] rounded-2xl p-5 md:p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#14281D]">
              Stock &amp; Product Inventory ({myListings.length})
            </h2>
            {myListings.length === 0 ? (
              <p className="text-sm text-[#526058]">
                You haven&apos;t published any produce yet. Use the form to list your harvest, add a description, and track stock levels.
              </p>
            ) : (
              <ul className="divide-y divide-[#E4EAE2]">
                {myListings.map((item) => {
                  const stock = getStockState(item.availableQty, item.minOrderQty);
                  const isEditing = editingId === item.id;
                  return (
                    <li key={item.id} className="py-4 first:pt-0 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#14281D] truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#526058] font-mono tabular-nums mt-0.5">
                            {item.shortcode} · {formatPrice(item.pricePerUnit)}/{item.unit} · {item.availableQty} {item.unit}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          {stock.state === 'in_stock' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B6B3A]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>In Stock</span>
                            </span>
                          )}
                          {stock.state === 'low_stock' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7A4100]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Low Stock</span>
                            </span>
                          )}
                          {stock.state === 'out_of_stock' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B42318]">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Out of Stock</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {item.description && !isEditing && (
                        <p className="text-xs text-[#4B5B51] line-clamp-2">
                          {item.description}
                        </p>
                      )}
                      {item.aggregationHubName && !isEditing && (
                        <p className="text-[11px] text-[#14532D] inline-flex items-center gap-1">
                          <Warehouse className="w-3 h-3 shrink-0" />
                          <span>
                            {item.aggregationHubName}
                            {item.pickupPointNote ? ` · ${item.pickupPointNote}` : ''}
                          </span>
                        </p>
                      )}

                      {isEditing ? (
                        <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3 space-y-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                              Quantity in Stock ({item.unit})
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={editQty}
                              onChange={(e) => setEditQty(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-[#DCE3DA] rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#35473D] mb-1">
                              Description
                            </label>
                            <textarea
                              rows={2}
                              maxLength={BLUEPRINT_LIMITS.maxDescriptionLength}
                              value={editDesc}
                              onChange={(e) => setEditDesc(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-white border border-[#DCE3DA] rounded-lg"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void saveEdit(item)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-semibold"
                            >
                              {savingEdit ? 'Saving...' : 'Save Stock & Details'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DCE3DA] text-xs font-medium text-[#4B5B51]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateListingDetails(item, {
                                availableQty: item.availableQty + 10,
                                status: item.status,
                                description: item.description,
                              })
                            }
                            className="min-h-[38px] px-3 py-1 rounded-lg border border-[#DCE3DA] text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7]"
                          >
                            +10 {item.unit}
                          </button>

                          {item.availableQty > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateListingDetails(item, {
                                  availableQty: 0,
                                  status: item.status,
                                  description: item.description,
                                })
                              }
                              className="min-h-[38px] px-3 py-1 rounded-lg border border-[#FECDCA] text-xs font-semibold text-[#B42318] hover:bg-[#FEF3F2]"
                            >
                              Mark Out of Stock
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => startEditing(item)}
                            className="min-h-[38px] px-3 py-1 rounded-lg border border-[#DCE3DA] text-xs font-semibold text-[#35473D] hover:bg-[#F8FAF7] inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setQrListing(item)}
                            className="min-h-[38px] px-3 py-1 rounded-lg border border-[#C7DEC9] bg-[#EDF5F0] text-xs font-semibold text-[#14532D] hover:bg-[#DCEBDD] inline-flex items-center gap-1"
                          >
                            <QrCode className="w-3.5 h-3.5 text-[#1B6B3A]" />
                            <span>Lot QR</span>
                          </button>

                          {item.status === 'active' && onViewListingLive && (
                            <button
                              type="button"
                              onClick={() => onViewListingLive(item)}
                              className="min-h-[38px] px-3 py-1 rounded-lg border border-[#DCE3DA] bg-white text-xs font-semibold text-[#1B6B3A] hover:bg-[#EDF5F0] inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>View Live</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateListingDetails(item, {
                                availableQty: item.availableQty,
                                status: item.status === 'active' ? 'paused' : 'active',
                                description: item.description,
                              })
                            }
                            className="min-h-[38px] px-3 py-1 rounded-lg border border-[#DCE3DA] text-xs font-semibold text-[#35473D] hover:bg-[#F8FAF7] inline-flex items-center gap-1"
                          >
                            {item.status === 'active' ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                <span>Activate</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <form
            onSubmit={handleSaveContact}
            className="bg-white border border-[#DCE3DA] rounded-2xl p-5 md:p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#1B6B3A]" />
              <h2 className="font-display text-lg font-bold text-[#14281D]">
                Private SMS &amp; Payment Contact
              </h2>
            </div>
            <p className="text-xs text-[#526058]">
              Stored privately in your encrypted user record—never exposed on public listings.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Mobile Number (M-Pesa / Airtel / SMS Alerts)
              </label>
              <input
                type="tel"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+254 712 345 678"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#35473D] mb-1">
                Default Pickup / Drop-off Landmark
              </label>
              <input
                type="text"
                required
                value={landmarkInput}
                onChange={(e) => setLandmarkInput(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.maxLandmarkLength}
                placeholder="e.g., Nakuru Market Gate 2"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#35473D] cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={smsConsent}
                onChange={(e) => setSmsConsent(e.target.checked)}
                className="w-4 h-4 accent-[#1B6B3A]"
              />
              <span>Receive order confirmations via low-data SMS fallback</span>
            </label>

            <div className="flex items-center justify-between gap-3">
              <button
                type="submit"
                disabled={!isOnline}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] disabled:opacity-50"
              >
                Save Private Contact
              </button>
              {contactSaved && (
                <span className="text-xs font-semibold text-[#1B6B3A] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Saved</span>
                </span>
              )}
            </div>
          </form>
        </div>
      </div>
      </>
      )}

      <SealedCrateTagsModal
        isOpen={Boolean(qrListing)}
        listing={qrListing}
        onClose={() => setQrListing(null)}
      />
    </section>
  );
};
