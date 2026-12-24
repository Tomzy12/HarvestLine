import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import type { ProduceOrder } from '../types/marketplace';
import { convertUsdToCurrency, USD_TO_KES_RATE } from '../utils/currency';
import { useLanguage } from '../context/LanguageContext';
import { formatFriendlyErrorMessage } from '../firebase';

interface MpesaStkPushModalProps {
  order: ProduceOrder | null;
  defaultPhone?: string;
  onClose: () => void;
  onEscrowConfirmed: (
    order: ProduceOrder,
    receiptCode: string,
    checkoutRequestId: string
  ) => Promise<void>;
}

type StkPhase = 'ready' | 'sending' | 'waiting' | 'confirmed' | 'cancelled' | 'error';

export const MpesaStkPushModal: React.FC<MpesaStkPushModalProps> = ({
  order,
  defaultPhone = '',
  onClose,
  onEscrowConfirmed,
}) => {
  const { language } = useLanguage();
  const isSw = language === 'sw';

  const [phone, setPhone] = useState(defaultPhone);
  const [phase, setPhase] = useState<StkPhase>('ready');
  const [mode, setMode] = useState<'live' | 'sandbox_demo'>('sandbox_demo');
  const [checkoutRequestId, setCheckoutRequestId] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [receiptCode, setReceiptCode] = useState('');
  const [phoneMasked, setPhoneMasked] = useState('');
  const [savingEscrow, setSavingEscrow] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const confirmedOnceRef = useRef(false);

  const clearPoll = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!order) {
      clearPoll();
      return;
    }
    setPhone(defaultPhone || '');
    setPhase('ready');
    setCheckoutRequestId('');
    setStatusMessage('');
    setReceiptCode('');
    setPhoneMasked('');
    confirmedOnceRef.current = false;

    let cancelled = false;
    fetch('/api/mpesa/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { mode?: 'live' | 'sandbox_demo' } | null) => {
        if (!cancelled && data?.mode) {
          setMode(data.mode);
        }
      })
      .catch(() => {
        if (!cancelled) setMode('sandbox_demo');
      });

    return () => {
      cancelled = true;
      clearPoll();
    };
  }, [order?.id, defaultPhone]);

  if (!order) return null;

  const amountKes = Math.max(1, convertUsdToCurrency(order.totalAmount, 'KES'));

  const handleConfirmResult = async (nextReceipt: string, nextCheckoutId: string) => {
    if (confirmedOnceRef.current) return;
    confirmedOnceRef.current = true;
    clearPoll();
    setReceiptCode(nextReceipt);
    setPhase('confirmed');
    setSavingEscrow(true);
    try {
      await onEscrowConfirmed(order, nextReceipt, nextCheckoutId);
      setStatusMessage(
        isSw
          ? `Risiti ${nextReceipt} imehifadhiwa katika Escrow. Pesa zitatumwa kwa mkulima baada ya kuthibitisha makabidhiano.`
          : `Receipt ${nextReceipt} confirmed. Funds are locked in HarvestLine Escrow until handover PIN / QR verification.`
      );
    } catch (err) {
      setPhase('error');
      setStatusMessage(
        formatFriendlyErrorMessage(
          err,
          isSw
            ? 'Imeshindwa kusasisha hali ya escrow.'
            : 'Payment succeeded but failed to update order escrow status.'
        )
      );
    } finally {
      setSavingEscrow(false);
    }
  };

  const queryStkStatus = async (
    targetCheckoutId: string,
    simulateAction?: 'approve' | 'cancel'
  ) => {
    try {
      const resp = await fetch('/api/mpesa/stk-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          checkoutRequestId: targetCheckoutId,
          ...(simulateAction ? { simulateAction } : {}),
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        status?: 'pending' | 'success' | 'cancelled' | 'failed';
        mpesaReceiptNumber?: string;
        resultDesc?: string;
        error?: string;
      };
      if (!resp.ok) {
        if (simulateAction) {
          setStatusMessage(data.error || 'Could not query payment status.');
        }
        return;
      }
      if (data.status === 'success' && data.mpesaReceiptNumber) {
        await handleConfirmResult(data.mpesaReceiptNumber, targetCheckoutId);
      } else if (data.status === 'cancelled') {
        clearPoll();
        setPhase('cancelled');
        setStatusMessage(
          data.resultDesc ||
            (isSw ? 'Ombi limeghairiwa.' : 'M-Pesa prompt was cancelled.')
        );
      } else if (data.status === 'failed') {
        clearPoll();
        setPhase('error');
        setStatusMessage(
          data.resultDesc ||
            (isSw ? 'Malipo hayakukamilika.' : 'Payment did not complete.')
        );
      } else if (data.resultDesc) {
        setStatusMessage(data.resultDesc);
      }
    } catch {
      // Keep polling silently on transient network blip
    }
  };

  const handleSendStk = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phone.trim();
    if (!cleaned) {
      setPhase('error');
      setStatusMessage(
        isSw
          ? 'Weka nambari yako ya simu ya M-Pesa (mf. 0712 345 678).'
          : 'Enter your M-Pesa phone number (e.g. 0712 345 678).'
      );
      return;
    }

    clearPoll();
    confirmedOnceRef.current = false;
    setPhase('sending');
    setStatusMessage('');

    try {
      const resp = await fetch('/api/mpesa/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleaned,
          amountKes,
          orderCode: order.orderCode,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        mode?: 'live' | 'sandbox_demo';
        checkoutRequestId?: string;
        phoneMasked?: string;
        customerMessage?: string;
        error?: string;
      };

      if (!resp.ok || !data.checkoutRequestId) {
        setPhase('error');
        setStatusMessage(
          data.error ||
            (isSw
              ? 'Imeshindwa kutuma ombi la M-Pesa.'
              : 'Could not send M-Pesa STK prompt.')
        );
        return;
      }

      const nextMode = data.mode || 'sandbox_demo';
      setMode(nextMode);
      setCheckoutRequestId(data.checkoutRequestId);
      setPhoneMasked(data.phoneMasked || cleaned);
      setStatusMessage(
        data.customerMessage ||
          (isSw
            ? 'Angalia simu yako na uweke PIN ya M-Pesa.'
            : 'Check your phone and enter your M-Pesa PIN.')
      );
      setPhase('waiting');

      // Auto-poll every 3s for Daraja callback/status (or sandbox auto-confirm)
      pollTimerRef.current = window.setInterval(() => {
        void queryStkStatus(data.checkoutRequestId!);
      }, 3000);
    } catch (err) {
      setPhase('error');
      setStatusMessage(
        err instanceof Error
          ? err.message
          : isSw
            ? 'Hitilafu ya mtandao. Jaribu tena.'
            : 'Network error sending M-Pesa prompt.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="M-Pesa STK Push Escrow Payment"
    >
      <div className="w-full max-w-md bg-white border border-[#DCE3DA] rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-[#E4EAE2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EDF5F0] border border-[#C7DEC9] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-[#1B6B3A]" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#14281D]">
                {isSw ? 'Malipo ya M-Pesa (Escrow)' : 'M-Pesa STK Push & Escrow'}
              </h2>
              <p className="text-[11px] font-mono text-[#526058]">
                {order.orderCode} ·{' '}
                {mode === 'live'
                  ? isSw
                    ? 'Daraja Halisi'
                    : 'Live Safaricom Daraja'
                  : isSw
                    ? 'Jaribio la Sandbox (Hakuna Malipo Halisi)'
                    : 'Sandbox Test Mode (No Real Charge)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              clearPoll();
              onClose();
            }}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#4B5B51] hover:bg-[#F1F5EF]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Amount & Escrow Guarantee Summary */}
          <div className="bg-[#EDF5F0] border border-[#C7DEC9] rounded-xl p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-[#14532D]">
                {isSw ? 'Jumla ya Kuweka Escrow' : 'Amount Held in Escrow'}
              </span>
              <span className="font-mono text-xl font-bold tabular-nums text-[#14281D]">
                KES {amountKes.toLocaleString('en-KE')}
              </span>
            </div>
            <p className="text-[11px] font-mono text-[#4B5B51] text-right tabular-nums">
              ≈ ${order.totalAmount.toFixed(2)} USD (1 USD = {USD_TO_KES_RATE} KES)
            </p>
            <div className="pt-2 border-t border-[#C7DEC9] flex items-start gap-2 text-xs text-[#14532D]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#1B6B3A]" />
              <span>
                {isSw
                  ? 'Pesa zako zinahifadhiwa salama na hazitumwi kwa mkulima hadi utakapokagua mzigo na kutoa QR / PIN yako ya tarakimu 4.'
                  : 'Your payment stays safely locked in escrow and releases to the farmer ONLY when you confirm receipt or they verify your 4-digit Handover PIN / QR.'}
              </span>
            </div>
          </div>

          {(phase === 'ready' || phase === 'error' || phase === 'cancelled') && (
            <form onSubmit={handleSendStk} className="space-y-3">
              <div>
                <label
                  htmlFor="stk-phone-input"
                  className="block text-xs font-semibold text-[#14281D] mb-1.5"
                >
                  {isSw ? 'Nambari ya Simu ya M-Pesa' : 'M-Pesa Mobile Number'}
                </label>
                <input
                  id="stk-phone-input"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] font-mono text-sm text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
                />
              </div>

              {(phase === 'error' || phase === 'cancelled') && statusMessage && (
                <div className="flex items-start gap-2 text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3.5 py-2.5">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{statusMessage}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1B6B3A] text-white text-sm font-semibold hover:bg-[#14532D] transition-colors inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {isSw
                    ? `Tuma Ombi la M-Pesa (KES ${amountKes.toLocaleString('en-KE')})`
                    : `Send M-Pesa Prompt (KES ${amountKes.toLocaleString('en-KE')})`}
                </span>
              </button>

              {mode === 'sandbox_demo' && (
                <p className="text-[11px] text-[#526058] text-center leading-snug">
                  {isSw
                    ? 'Funguo za Safaricom Daraja hazijawekwa bado — unaweza kujaribu mchakato kamili wa STK Push na Escrow bila kukatwa pesa halisi.'
                    : 'Safaricom Daraja credentials are not configured yet — running in Sandbox Test Mode so you can test the full STK Push & Escrow release flow with zero real charge.'}
                </p>
              )}
            </form>
          )}

          {phase === 'sending' && (
            <div className="py-6 text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-[#1B6B3A] mx-auto" />
              <p className="text-sm font-semibold text-[#14281D]">
                {isSw ? 'Inatuma ombi la M-Pesa...' : 'Sending STK prompt to phone...'}
              </p>
            </div>
          )}

          {phase === 'waiting' && (
            <div className="space-y-4">
              <div className="text-center space-y-2 py-2">
                <Loader2 className="w-7 h-7 animate-spin text-[#1B6B3A] mx-auto" />
                <p className="text-sm font-semibold text-[#14281D]">
                  {isSw
                    ? `Inasubiri PIN kwenye ${phoneMasked}`
                    : `Waiting for M-Pesa PIN on ${phoneMasked}`}
                </p>
                <p className="text-xs text-[#4B5B51] leading-relaxed">{statusMessage}</p>
              </div>

              {mode === 'sandbox_demo' && checkoutRequestId && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void queryStkStatus(checkoutRequestId, 'approve')}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D]"
                  >
                    {isSw ? 'Thibitisha (Jaribio)' : 'Approve PIN (Test)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void queryStkStatus(checkoutRequestId, 'cancel')}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-[#FECDCA] bg-white text-[#B42318] text-xs font-semibold hover:bg-[#FEF3F2]"
                  >
                    {isSw ? 'Ghairi (Jaribio)' : 'Cancel Prompt'}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (checkoutRequestId) void queryStkStatus(checkoutRequestId);
                }}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-[#F8FAF7] text-xs font-semibold text-[#14281D] hover:bg-[#EDF5F0]"
              >
                {isSw ? 'Angalia Hali ya Malipo Sasa' : 'Check Payment Status Now'}
              </button>
            </div>
          )}

          {phase === 'confirmed' && (
            <div className="space-y-4 text-center py-2">
              <CheckCircle2 className="w-10 h-10 text-[#1B6B3A] mx-auto" />
              <div className="space-y-1">
                <p className="text-base font-bold text-[#14281D]">
                  {isSw ? 'Malipo Yamehifadhiwa (Escrow)' : 'Payment Locked in Escrow'}
                </p>
                {receiptCode && (
                  <p className="font-mono text-sm font-semibold text-[#1B6B3A]">
                    Ref: {receiptCode}
                  </p>
                )}
                <p className="text-xs text-[#4B5B51] leading-relaxed">
                  {savingEscrow
                    ? isSw
                      ? 'Inasasisha oda yako...'
                      : 'Updating order escrow record...'
                    : statusMessage}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEscrow}
                onClick={() => {
                  clearPoll();
                  onClose();
                }}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#14281D] text-white text-sm font-semibold hover:bg-[#1B6B3A] disabled:opacity-60"
              >
                {isSw ? 'Sawa — Rudi kwenye Oda' : 'Done — View Escrowed Order'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
