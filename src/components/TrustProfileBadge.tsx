import React, { useState } from 'react';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  MapPin,
  Calendar,
  Award,
} from 'lucide-react';
import type { TrustProfileMetrics } from '../types/marketplace';
import { useLanguage } from '../context/LanguageContext';

interface TrustProfileBadgeProps {
  profile: TrustProfileMetrics;
  variant?: 'inline' | 'card';
  className?: string;
}

export const TrustProfileBadge: React.FC<TrustProfileBadgeProps> = ({
  profile,
  variant = 'inline',
  className = '',
}) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  const isVerified = profile.verificationLevel === 'hub_verified';
  const lowClaims = profile.returnClaimRatePct <= 2.0;

  return (
    <>
      {variant === 'inline' ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors whitespace-nowrap ${
            isVerified
              ? 'bg-[#EDF5F0] border-[#C7DEC9] text-[#14532D] hover:bg-[#DCEBDD]'
              : 'bg-[#F8FAF7] border-[#DCE3DA] text-[#35473D] hover:bg-[#EDF2EC]'
          } ${className}`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
          <span>
            {profile.completedDeliveries > 0
              ? `${profile.onTimeRatePct.toFixed(0)}% on-time · ${profile.completedDeliveries} trips`
              : profile.verificationLabel}
          </span>
        </button>
      ) : (
        <div
          className={`bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3.5 space-y-2.5 ${className}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14281D]">
                <ShieldCheck className="w-4 h-4 text-[#1B6B3A] shrink-0" />
                <span>{profile.verificationLabel}</span>
              </p>
              <p className="text-[11px] text-[#526058] truncate mt-0.5">
                {profile.name} · {profile.memberSince}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DCE3DA] bg-white text-[11px] font-semibold text-[#1B6B3A] hover:bg-[#EDF5F0] whitespace-nowrap shrink-0"
            >
              View Record
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E4EAE2] text-xs">
            <div>
              <span className="text-[10px] text-[#526058] block">
                {t('trustCompleted')}
              </span>
              <span className="font-mono font-bold tabular-nums text-[#14281D]">
                {profile.completedDeliveries}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-[#526058] block">
                {t('trustOnTime')}
              </span>
              <span className="font-mono font-bold tabular-nums text-[#1B6B3A]">
                {profile.completedDeliveries > 0 ? `${profile.onTimeRatePct.toFixed(1)}%` : 'New'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-[#526058] block">
                {t('trustClaimRate')}
              </span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  lowClaims ? 'text-[#1B6B3A]' : 'text-[#7A4100]'
                }`}
              >
                {profile.completedDeliveries > 0
                  ? `${profile.returnClaimRatePct.toFixed(1)}%`
                  : '0.0%'}
              </span>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${profile.name} ${t('trustBadgeTitle')}`}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <div
            className="w-full max-w-md bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#14281D] text-white px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C7DEC9]">
                  <Award className="w-3.5 h-3.5" />
                  <span>{profile.verificationLabel}</span>
                </p>
                <h3 className="mt-1 font-display text-xl font-bold truncate">
                  {profile.name}
                </h3>
                <p className="text-xs text-[#D6E4D9] truncate">{profile.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close trust profile"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl p-3">
                  <p className="font-mono text-lg font-bold tabular-nums text-[#14281D]">
                    {profile.completedDeliveries}
                  </p>
                  <p className="text-[10px] text-[#526058] mt-0.5">
                    {t('trustCompleted')}
                  </p>
                </div>
                <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-3">
                  <p className="font-mono text-lg font-bold tabular-nums text-[#1B6B3A]">
                    {profile.completedDeliveries > 0
                      ? `${profile.onTimeRatePct.toFixed(1)}%`
                      : '—'}
                  </p>
                  <p className="text-[10px] text-[#14532D] mt-0.5">
                    {t('trustOnTime')}
                  </p>
                </div>
                <div
                  className={`border rounded-xl p-3 ${
                    lowClaims
                      ? 'bg-[#EDF5F0] border-[#C7DEC9]'
                      : 'bg-[#FEF6EC] border-[#F0D5B2]'
                  }`}
                >
                  <p
                    className={`font-mono text-lg font-bold tabular-nums ${
                      lowClaims ? 'text-[#1B6B3A]' : 'text-[#7A4100]'
                    }`}
                  >
                    {profile.returnClaimRatePct.toFixed(1)}%
                  </p>
                  <p
                    className={`text-[10px] mt-0.5 ${
                      lowClaims ? 'text-[#14532D]' : 'text-[#7A4100]'
                    }`}
                  >
                    {t('trustClaimRate')}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs text-[#35473D]">
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
                  <span>{profile.zone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
                  <span>{profile.responseHint}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
                  <span>Track record since {profile.memberSince}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E4EAE2] space-y-2">
                <p className="text-[11px] font-semibold text-[#14281D]">
                  Verified Reliability Highlights
                </p>
                <ul className="space-y-1.5 text-xs text-[#4B5B51]">
                  {profile.specialties.map((spec) => (
                    <li key={spec} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0" />
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {profile.liveOrdersCount > 0 ? (
                <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl px-3 py-2 text-[11px] text-[#4B5B51]">
                  Live account activity merged: <strong>{profile.liveDeliveredCount}</strong> delivered ·{' '}
                  <strong>{profile.liveDisputedCount}</strong> disputed orders on your account.
                </div>
              ) : (
                <div className="bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl px-3 py-2 text-[11px] text-[#526058] flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-[#1B6B3A] shrink-0 mt-0.5" />
                  <span>
                    Metrics combine verified HarvestLine hub track records with live completed order &amp; return-claim outcomes.
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-full min-h-[42px] rounded-xl bg-[#14281D] text-white text-xs font-semibold hover:bg-[#1B6B3A] transition-colors"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
