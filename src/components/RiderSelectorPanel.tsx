import React, { useMemo } from 'react';
import { Bike, Truck, MapPin, CheckCircle2, PhoneCall, AlertCircle } from 'lucide-react';
import type { DeliveryVehicleType, ProduceOrder, RiderProfile } from '../types/marketplace';
import {
  getMatchingRiders,
  recommendVehicles,
  type VehicleOptionQuote,
} from '../utils/riderMatching';
import { computeRiderTrustProfile } from '../data/trustProfiles';
import { TrustProfileBadge } from './TrustProfileBadge';
import { useCurrency } from '../context/CurrencyContext';

interface RiderSelectorPanelProps {
  originLabel: string;
  destinationLabel: string;
  weightKg: number;
  distanceKm: number;
  onDistanceChange: (nextKm: number) => void;
  selectedVehicle: DeliveryVehicleType;
  onSelectVehicle: (vehicle: DeliveryVehicleType) => void;
  selectedRider: RiderProfile | null;
  onSelectRider: (rider: RiderProfile) => void;
  orders?: ProduceOrder[];
}

function VehicleIcon({ type, className }: { type: DeliveryVehicleType; className?: string }) {
  if (type === 'motorcycle') return <Bike className={className} />;
  return <Truck className={className} />;
}

export const RiderSelectorPanel: React.FC<RiderSelectorPanelProps> = ({
  originLabel,
  destinationLabel,
  weightKg,
  distanceKm,
  onDistanceChange,
  selectedVehicle,
  onSelectVehicle,
  selectedRider,
  onSelectRider,
  orders = [],
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();

  const recommendation = useMemo(
    () => recommendVehicles(weightKg, distanceKm),
    [weightKg, distanceKm]
  );

  const activeVehicle: DeliveryVehicleType = useMemo(() => {
    const chosen = recommendation.options.find((o) => o.id === selectedVehicle);
    return chosen && chosen.eligible ? chosen.id : recommendation.recommendedType;
  }, [recommendation, selectedVehicle]);

  const matchingRiders = useMemo(
    () => getMatchingRiders(activeVehicle, originLabel, destinationLabel),
    [activeVehicle, originLabel, destinationLabel]
  );

  const currentRider =
    matchingRiders.find((r) => r.id === selectedRider?.id) || matchingRiders[0] || null;

  const handlePickVehicle = (opt: VehicleOptionQuote) => {
    if (!opt.eligible) return;
    onSelectVehicle(opt.id);
    const nextRiders = getMatchingRiders(opt.id, originLabel, destinationLabel);
    if (nextRiders[0]) onSelectRider(nextRiders[0]);
  };

  return (
    <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#14281D]">
            Rider &amp; Vehicle Matching
          </p>
          <p className="text-[11px] text-[#4B5B51] leading-snug">
            {recommendation.reason}
          </p>
        </div>
        <span className="text-[11px] font-mono font-semibold tabular-nums text-[#14532D] bg-[#EDF5F0] border border-[#C7DEC9] px-2 py-0.5 rounded-lg whitespace-nowrap">
          Est. {weightKg} kg
        </span>
      </div>

      {/* Route Distance Estimator & Manual Override */}
      <div className="bg-white border border-[#E4EAE2] rounded-lg px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
        <div className="flex items-start gap-1.5 text-[#35473D] min-w-0">
          <MapPin className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0 mt-0.5" />
          <span className="leading-snug truncate">
            {originLabel} &rarr; {destinationLabel || 'Drop-off point'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <label htmlFor="rider-distance-km" className="text-[#526058]">
            Distance:
          </label>
          <input
            id="rider-distance-km"
            type="number"
            min="1"
            max="1200"
            step="0.5"
            value={distanceKm}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (Number.isFinite(val) && val >= 1 && val <= 1200) {
                onDistanceChange(Number(val.toFixed(1)));
              }
            }}
            className="w-16 min-h-[30px] px-2 py-0.5 font-mono font-bold tabular-nums text-xs bg-[#F8FAF7] border border-[#DCE3DA] rounded-md text-[#14281D] text-right"
          />
          <span className="font-mono text-[#526058]">km</span>
        </div>
      </div>

      {/* 3 Vehicle Tier Cards */}
      <div className="grid grid-cols-1 gap-2">
        {recommendation.options.map((opt) => {
          const isSelected = activeVehicle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={!opt.eligible}
              onClick={() => handlePickVehicle(opt)}
              className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                !opt.eligible
                  ? 'border-[#E4EAE2] bg-[#F1F3F0] opacity-65 cursor-not-allowed'
                  : isSelected
                    ? 'border-[#1B6B3A] bg-[#EDF5F0] ring-1 ring-[#1B6B3A]'
                    : 'border-[#DCE3DA] bg-white hover:bg-[#FBFCFA]'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <VehicleIcon
                  type={opt.id}
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    isSelected ? 'text-[#1B6B3A]' : 'text-[#526058]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#14281D]">
                      {opt.label}
                    </span>
                    {opt.isRecommended && (
                      <span className="text-[10px] font-semibold text-[#14532D] bg-[#DCEBDD] px-1.5 py-0.5 rounded">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#526058] mt-0.5">
                    {opt.capacityLabel} · ETA {opt.etaLabel}
                  </p>
                  {opt.ineligibleReason ? (
                    <p className="text-[10px] font-medium text-[#B42318] mt-0.5 inline-flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{opt.ineligibleReason}</span>
                    </p>
                  ) : (
                    <p className="text-[10px] text-[#4B5B51] mt-0.5 leading-snug">
                      {opt.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="font-mono text-xs font-bold tabular-nums text-[#14281D] whitespace-nowrap">
                  {formatPrice(opt.estimatedFeeUsd)}
                </p>
                <p className="font-mono text-[10px] tabular-nums text-[#6A786E] whitespace-nowrap">
                  ≈ {formatAltPrice(opt.estimatedFeeUsd)}
                </p>
                {isSelected && opt.eligible && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6B3A] ml-auto mt-1" />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Nearest Available Rider Picker */}
      {matchingRiders.length > 0 && (
        <div className="space-y-2 pt-1 border-t border-[#E4EAE2]">
          <p className="text-[11px] font-semibold text-[#35473D]">
            Choose Available Rider / Driver
          </p>
          <div className="space-y-1.5">
            {matchingRiders.map((rider) => {
              const chosen = currentRider?.id === rider.id;
              const trustProfile = computeRiderTrustProfile(rider, orders);
              return (
                <div
                  key={rider.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectRider(rider)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRider(rider);
                    }
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer ${
                    chosen
                      ? 'border-[#1B6B3A] bg-white text-[#14281D]'
                      : 'border-[#E4EAE2] bg-white/70 text-[#4B5B51] hover:bg-white'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold text-[#14281D] truncate">
                      {rider.name}{' '}
                      <span className="font-mono text-[10px] font-normal text-[#526058]">
                        · {rider.plate}
                      </span>
                    </p>
                    <p className="text-[10px] text-[#526058] truncate">
                      {rider.vehicleLabel} · {rider.etaNote}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TrustProfileBadge profile={trustProfile} variant="inline" />
                      <span className="text-[10px] font-mono text-[#526058]">
                        {trustProfile.returnClaimRatePct.toFixed(1)}% claims
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                    {chosen ? (
                      <span className="text-[10px] font-semibold text-[#1B6B3A] inline-flex items-center gap-1 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Selected</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-[#526058] inline-flex items-center gap-1 whitespace-nowrap">
                        <PhoneCall className="w-3 h-3" />
                        <span>Pick</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-[#526058]">
            Rider phone unlocks on your Order card immediately after checkout for live call or SMS coordination.
          </p>
        </div>
      )}
    </div>
  );
};
