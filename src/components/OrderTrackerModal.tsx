import React, { useMemo, useState } from 'react';
import {
  X,
  Search,
  Truck,
  MessageSquare,
  ClipboardList,
  FileText,
  LogIn,
} from 'lucide-react';
import type { ProduceOrder } from '../types/marketplace';
import { OrderTrackingTimeline } from './OrderTrackingTimeline';
import { useCurrency } from '../context/CurrencyContext';

interface OrderTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: ProduceOrder[];
  isSignedIn: boolean;
  isOnline: boolean;
  onSignInRequest: () => void;
  onOpenOrdersView: (orderId?: string) => void;
  onOpenReceipt: (order: ProduceOrder) => void;
  onTrackViaSms: (command: string) => void;
}

export const OrderTrackerModal: React.FC<OrderTrackerModalProps> = ({
  isOpen,
  onClose,
  orders,
  isSignedIn,
  isOnline,
  onSignInRequest,
  onOpenOrdersView,
  onOpenReceipt,
  onTrackViaSms,
}) => {
  const { formatPrice, formatAltPrice } = useCurrency();
  const [queryCode, setQueryCode] = useState('');

  const normalizedQuery = queryCode
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/^HL-RCP-/, '');

  const matchedOrder = useMemo(() => {
    if (!normalizedQuery) return orders[0] ?? null;
    return (
      orders.find(
        (o) =>
          o.orderCode.toUpperCase() === normalizedQuery ||
          o.orderCode.toUpperCase().includes(normalizedQuery)
      ) ?? null
    );
  }, [normalizedQuery, orders]);

  if (!isOpen) return null;

  const canOpenReceipt =
    matchedOrder &&
    (matchedOrder.status === 'in_transit' || matchedOrder.status === 'delivered');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14281D]/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-tracker-modal-title"
    >
      <div className="bg-white border border-[#DCE3DA] rounded-2xl max-w-2xl w-full overflow-hidden my-auto">
        <div className="px-5 py-4 bg-[#F8FAF7] border-b border-[#DCE3DA] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#1B6B3A]" />
            <h2
              id="order-tracker-modal-title"
              className="font-display text-lg font-bold text-[#14281D]"
            >
              Track Delivery &amp; Order Status
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracker"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#DCE3DA] bg-white inline-flex items-center justify-center text-[#14281D] hover:bg-[#EDF2EC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 md:p-6 space-y-5">
          <div className="space-y-2">
            <label
              htmlFor="quick-track-input"
              className="block text-xs font-semibold text-[#35473D]"
            >
              Enter Order Code or Receipt No (e.g. HL-4821K or HL-RCP-HL-4821K)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="quick-track-input"
                type="text"
                value={queryCode}
                onChange={(e) => setQueryCode(e.target.value.toUpperCase())}
                placeholder="Type order code HL-..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm font-mono uppercase bg-[#F8FAF7] border border-[#DCE3DA] rounded-xl text-[#14281D] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
              />
            </div>
          </div>

          {orders.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[#526058] mr-1">Recent:</span>
              {orders.slice(0, 4).map((o) => {
                const active = matchedOrder?.id === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setQueryCode(o.orderCode)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border font-mono font-semibold transition-colors ${
                      active
                        ? 'border-[#1B6B3A] bg-[#EDF5F0] text-[#14532D]'
                        : 'border-[#DCE3DA] bg-white text-[#35473D] hover:bg-[#F8FAF7]'
                    }`}
                  >
                    {o.orderCode}
                  </button>
                );
              })}
            </div>
          )}

          {matchedOrder ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-bold text-sm text-[#14281D]">
                    {matchedOrder.orderCode}
                  </span>
                  <span aria-hidden="true" className="mx-1.5 text-[#526058]">
                    ·
                  </span>
                  <span className="text-[#4B5B51]">{matchedOrder.farmName}</span>
                  <p className="text-sm font-semibold text-[#14281D] mt-0.5">
                    {matchedOrder.summaryText}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-base font-bold tabular-nums text-[#14281D]">
                    {formatPrice(matchedOrder.totalAmount)}
                  </span>
                  <p className="text-[11px] font-mono text-[#526058]">
                    ≈ {formatAltPrice(matchedOrder.totalAmount)} · {matchedOrder.paymentMethod}
                  </p>
                </div>
              </div>

              <OrderTrackingTimeline order={matchedOrder} />

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E4EAE2]">
                <button
                  type="button"
                  onClick={() => {
                    onTrackViaSms(`TRACK ${matchedOrder.orderCode}`);
                    onClose();
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <MessageSquare className="w-4 h-4 text-[#1B6B3A]" />
                  <span>Check via SMS</span>
                </button>
                {canOpenReceipt && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenReceipt(matchedOrder);
                      onClose();
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DCE3DA] bg-white text-xs font-semibold text-[#14281D] hover:bg-[#F8FAF7] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4 text-[#1B6B3A]" />
                    <span>Save PDF / Receipt</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onOpenOrdersView(matchedOrder.id);
                    onClose();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-semibold hover:bg-[#14532D] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>Open Order &amp; Chat</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#F8FAF7] border border-[#E4EAE2] rounded-xl p-6 text-center space-y-3 text-xs">
              <p className="text-sm font-semibold text-[#14281D]">
                {normalizedQuery
                  ? `No local or synced order matched "${normalizedQuery}"`
                  : 'No orders loaded on this device yet'}
              </p>
              <p className="text-[#4B5B51] max-w-md mx-auto leading-relaxed">
                {!isSignedIn && isOnline
                  ? 'Sign in to load your cloud-synced doorstep and hub deliveries, or check status via SMS Desk.'
                  : 'Check the code format (e.g. HL-4821K) or send an offline SMS status check.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {!isSignedIn && isOnline && (
                  <button
                    type="button"
                    onClick={onSignInRequest}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#14281D] text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In to Sync Orders</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onTrackViaSms(`TRACK ${normalizedQuery || 'HL-1042'}`);
                    onClose();
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE3DA] bg-white text-[#14281D] font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#1B6B3A]" />
                  <span>Run SMS TRACK Command</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
